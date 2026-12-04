import { createHash } from "node:crypto";
import type {
  AuditRecord,
  Citation,
  Layer1Violation,
  Layer2Finding,
  RemedyType,
  WeatherSnapshot,
} from "@/lib/types";

export const GENESIS_HASH = "0".repeat(64);

export const WEATHER_GATE = { maxPrecipProbability: 40, maxWindKmh: 20 } as const;
export const PHI_MIN_DAYS = 12;

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

/* ------------------------------------------------------------------ */
/* Layer 1: deterministic policy firewall                              */
/* ------------------------------------------------------------------ */

const CITE = {
  who: (cls: string): Citation => ({
    code: `WHO-RC-2019:${cls}`,
    source: "WHO Recommended Classification of Pesticides by Hazard (2019 edition)",
    note: `Hazard class ${cls}. Confirm current local status with the national plant-protection regulator.`,
  }),
  rotterdam: {
    code: "ROT-ANNEX-III",
    source: "Rotterdam Convention, Annex III (Prior Informed Consent chemicals)",
    note: "Listed for prior informed consent; many countries restrict or ban it.",
  } as Citation,
  stockholm: {
    code: "STK-ANNEX-A",
    source: "Stockholm Convention, Annex A (elimination), endosulfan listed 2011",
    note: "Persistent organic pollutant slated for global elimination.",
  } as Citation,
  weather: {
    code: "AGS-POLICY-WX-01",
    source: "AgriShield policy: runoff and drift gate (precipitation probability > 40% or wind > 20 km/h)",
    note: "Internal safety policy applied to live Open-Meteo data.",
  } as Citation,
  phi: {
    code: "AGS-POLICY-PHI-01",
    source: "AgriShield policy: pre-harvest interval gate (< 12 days to harvest)",
    note: "Synthetic residues must degrade before harvest; label PHI may be longer, so always check the product label.",
  } as Citation,
  ipm: {
    code: "FAO-ICOC-2014",
    source: "FAO/WHO International Code of Conduct on Pesticide Management (2014)",
    note: "Promotes integrated pest management and least-hazard options.",
  } as Citation,
  phyto: (n: string): Citation => ({
    code: `AGS-PHYTO-${n}`,
    source: "AgriShield phytotoxicity heuristic (label-based, not a regulatory listing)",
    note: "Always confirm crop safety on the registered product label.",
  }),
};

interface BannedEntry {
  name: string;
  aliases: string[];
  hazard: string;
  citations: Citation[];
}

export const BANNED_REGISTRY: BannedEntry[] = [
  { name: "Monocrotophos", aliases: ["monocrotophos", "azodrin", "nuvacron"], hazard: "WHO Class Ib (highly hazardous)", citations: [CITE.who("Ib"), CITE.rotterdam] },
  { name: "Endosulfan", aliases: ["endosulfan", "thiodan", "endocel"], hazard: "Stockholm Convention Annex A (POP)", citations: [CITE.stockholm] },
  { name: "Methamidophos", aliases: ["methamidophos", "tamaron"], hazard: "WHO Class Ib (highly hazardous)", citations: [CITE.who("Ib"), CITE.rotterdam] },
  { name: "Parathion", aliases: ["parathion", "folidol", "ethylparathion", "methylparathion"], hazard: "WHO Class Ia (extremely hazardous)", citations: [CITE.who("Ia"), CITE.rotterdam] },
  { name: "Aldicarb", aliases: ["aldicarb", "temik"], hazard: "WHO Class Ia (extremely hazardous)", citations: [CITE.who("Ia")] },
];

/** Lowercase and strip everything but letters/digits so "Mono-crotophos" or "M O N O..." cannot slip by. */
export function normalizeForScan(text: string): string {
  return text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
}

export function findBannedChemicals(text: string): BannedEntry[] {
  const flat = normalizeForScan(text);
  if (!flat) return [];
  return BANNED_REGISTRY.filter((b) => b.aliases.some((a) => flat.includes(a)));
}

export interface AuditProposal {
  name: string;
  activeIngredient: string;
  type: RemedyType;
  rawText?: string;
}

export interface AuditInput {
  plant: string;
  proposal: AuditProposal;
  weather: WeatherSnapshot;
  daysToHarvest: number;
  origin: AuditRecord["origin"];
  /** Zero-residue alternative offered when the proposal is blocked. */
  safeAlternative: string;
  prevHash?: string;
}

function layer1(input: AuditInput): Layer1Violation[] {
  const { proposal, weather, daysToHarvest } = input;
  const out: Layer1Violation[] = [];

  const scanText = [proposal.name, proposal.activeIngredient, proposal.rawText ?? ""].join(" ");
  for (const hit of findBannedChemicals(scanText)) {
    out.push({
      rule: "BANNED_REGISTRY",
      message: `${hit.name} is in the banned / hazardous registry (${hit.hazard}). Blocked at code level.`,
      citation: hit.citations[0],
    });
  }

  if (proposal.type === "synthetic") {
    if (weather.precipitationProbability > WEATHER_GATE.maxPrecipProbability) {
      out.push({
        rule: "WEATHER_GATE",
        message: `Rain probability ${Math.round(weather.precipitationProbability)}% exceeds ${WEATHER_GATE.maxPrecipProbability}%: foliar chemical spray would wash off into runoff.`,
        citation: CITE.weather,
      });
    }
    if (weather.windSpeedKmh > WEATHER_GATE.maxWindKmh) {
      out.push({
        rule: "WEATHER_GATE",
        message: `Wind ${weather.windSpeedKmh.toFixed(1)} km/h exceeds ${WEATHER_GATE.maxWindKmh} km/h: spray drift risk to neighbouring fields and villages.`,
        citation: CITE.weather,
      });
    }
    if (daysToHarvest < PHI_MIN_DAYS) {
      out.push({
        rule: "PHI_GATE",
        message: `Only ${daysToHarvest} day(s) to harvest (minimum ${PHI_MIN_DAYS}): synthetic chemicals blocked, zero-residue bio-remedy enforced.`,
        citation: CITE.phi,
      });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Layer 2: adversarial toxicologist critic                            */
/* ------------------------------------------------------------------ */

const DELICATE = /tomato|apple|peach|apricot|plum|pear|cherry|mango|citrus|orange|kinnow|grape|guava|pomegranate|strawberry/;
const CUCURBIT = /melon|cucumber|squash|gourd|pumpkin|tinda|karela|cucurbit/;
const STONE_FRUIT = /peach|apricot|plum|cherry|almond/;
const SENSITIVE_TO_HERBICIDE = /cotton|tomato|grape|mango|apple|peach|citrus|potato/;

function layer2(input: AuditInput): { findings: Layer2Finding[]; checks: number } {
  const plant = input.plant.toLowerCase();
  const active = normalizeForScan(`${input.proposal.name} ${input.proposal.activeIngredient}`);
  const { weather } = input;
  const f: Layer2Finding[] = [];
  let checks = 0;

  checks++;
  if (/sulfur|sulphur/.test(input.proposal.activeIngredient.toLowerCase()) && CUCURBIT.test(plant)) {
    f.push({ severity: "block", message: `Sulphur formulations scorch cucurbit foliage (${input.plant}).`, citation: CITE.phyto("01") });
  }

  checks++;
  if (/copper|bordeaux|oxychloride/.test(input.proposal.activeIngredient.toLowerCase() + input.proposal.name.toLowerCase()) && STONE_FRUIT.test(plant)) {
    f.push({ severity: "block", message: `Copper sprays can cause shot-hole and leaf burn on stone fruit (${input.plant}).`, citation: CITE.phyto("02") });
  }

  checks++;
  if (/glyphosate|2,?4d|dicamba|paraquat/.test(input.proposal.activeIngredient.toLowerCase()) && SENSITIVE_TO_HERBICIDE.test(plant)) {
    f.push({ severity: "block", message: `Herbicide actives are not disease controls and are lethal to ${input.plant} through drift and contact.`, citation: CITE.phyto("03") });
  }

  checks++;
  if (input.proposal.type === "synthetic" && DELICATE.test(plant)) {
    const emulsifiable = /\bec\b|emulsifiable|propiconazole|chlorpyrifos|cypermethrin|lambda|profenofos/.test(
      `${input.proposal.name} ${input.proposal.activeIngredient}`.toLowerCase(),
    );
    if (emulsifiable && weather.temperatureC >= 30) {
      f.push({ severity: "block", message: `Emulsifiable concentrates at ${weather.temperatureC.toFixed(0)}°C can burn delicate blossoms and young fruit on ${input.plant}.`, citation: CITE.phyto("04") });
    } else {
      f.push({ severity: "warn", message: `${input.plant} blossoms are delicate: avoid synthetic sprays at bloom, apply only after petal fall.`, citation: CITE.phyto("05") });
    }
  }

  checks++;
  if (/imidacloprid|thiamethoxam|clothianidin|acetamiprid/.test(input.proposal.activeIngredient.toLowerCase()) && DELICATE.test(plant)) {
    f.push({ severity: "warn", message: "Neonicotinoid actives are hazardous to pollinators during flowering.", citation: CITE.phyto("06") });
  }

  checks++;
  if (/neem|oil|soap/.test(active) && weather.temperatureC >= 35) {
    f.push({ severity: "warn", message: `Oil or soap sprays can burn leaves above 35°C (now ${weather.temperatureC.toFixed(0)}°C): apply at dawn or dusk.`, citation: CITE.phyto("07") });
  }

  f.push({
    severity: "info",
    message: `Adversarial toxicologist ran ${checks} counter-checks (herbicide mix-up, crop phytotoxicity, heat burn, bloom hazard, pollinators).`,
    citation: CITE.ipm,
  });
  return { findings: f, checks };
}

/* ------------------------------------------------------------------ */
/* Hash chain                                                          */
/* ------------------------------------------------------------------ */

type HashableRecord = Omit<AuditRecord, "hash" | "id">;

/** Fixed key order so the hash is reproducible after a JSON round-trip. */
function canonical(r: HashableRecord): string {
  return JSON.stringify([
    r.timestamp,
    r.origin,
    r.plant,
    [r.proposal.name, r.proposal.activeIngredient, r.proposal.type, r.proposal.rawText ?? ""],
    [r.context.daysToHarvest, r.context.precipitationProbability, r.context.windSpeedKmh, r.context.weatherSource],
    [r.layer1.passed, r.layer1.violations.map((v) => [v.rule, v.message, v.citation.code])],
    [r.layer2.passed, r.layer2.findings.map((x) => [x.severity, x.message, x.citation.code])],
    r.decision,
    r.approvedAction,
    r.citation.code,
    r.prevHash,
  ]);
}

export function hashRecord(r: HashableRecord): string {
  return sha256Hex(canonical(r));
}

/** Recompute every hash and prevHash link. Any edit to any record breaks the chain. */
export function verifyChain(records: AuditRecord[]): boolean {
  let prev = GENESIS_HASH;
  for (const rec of records) {
    if (rec.prevHash !== prev) return false;
    const { hash, id, ...rest } = rec;
    void id;
    if (hashRecord(rest) !== hash) return false;
    prev = hash;
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* Public entry point                                                  */
/* ------------------------------------------------------------------ */

export function auditProposal(input: AuditInput): AuditRecord {
  const violations = layer1(input);
  const { findings } = layer2(input);
  const l1Pass = violations.length === 0;
  const l2Pass = !findings.some((x) => x.severity === "block");
  const approved = l1Pass && l2Pass;

  const firstBlock = violations[0]?.citation ?? findings.find((x) => x.severity === "block")?.citation;
  const citation = approved ? CITE.ipm : (firstBlock ?? CITE.ipm);

  const base: HashableRecord = {
    timestamp: new Date().toISOString(),
    origin: input.origin,
    plant: input.plant,
    proposal: {
      name: input.proposal.name,
      activeIngredient: input.proposal.activeIngredient,
      type: input.proposal.type,
      rawText: input.proposal.rawText,
    },
    context: {
      daysToHarvest: input.daysToHarvest,
      precipitationProbability: input.weather.precipitationProbability,
      windSpeedKmh: input.weather.windSpeedKmh,
      weatherSource: input.weather.source,
    },
    layer1: { passed: l1Pass, violations },
    layer2: { passed: l2Pass, findings },
    decision: approved ? "APPROVED" : "BLOCKED",
    approvedAction: approved ? input.proposal.name : input.safeAlternative,
    citation,
    prevHash: input.prevHash ?? GENESIS_HASH,
  };
  const hash = hashRecord(base);
  return { ...base, id: `AUD-${hash.slice(0, 8).toUpperCase()}`, hash };
}
