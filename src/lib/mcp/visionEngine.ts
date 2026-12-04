import { GoogleGenerativeAI } from "@google/generative-ai";
import type { BottleVision, DesiRemedy, LeafVision, MarketFormula, RemedyType, ScanMode, VisionResult } from "@/lib/types";
import { findBannedChemicals } from "@/lib/guardrails/safetyEngine";

const MODEL = "gemini-2.5-flash";

export type PresetId = "rust-leaf" | "monocrotophos-bottle" | "bio-neem-label";

export interface VisionRequest {
  mode: ScanMode;
  plantName?: string;
  imageBase64?: string;
  mimeType?: string;
  preset?: PresetId;
  /** Typed label text, used when no image can be read. */
  labelText?: string;
  declaredPricePkr?: number;
}

/* ----------------------------- reference data ----------------------------- */

interface PriceRef {
  match: RegExp;
  pack: string;
  range: [number, number];
}

/** Indicative retail ranges (PKR). Demo reference only, not an official government price list. */
const FAIR_PRICES: PriceRef[] = [
  { match: /propiconazole/, pack: "250 ml", range: [1400, 2200] },
  { match: /imidacloprid/, pack: "250 ml", range: [900, 1500] },
  { match: /mancozeb/, pack: "1 kg", range: [1200, 1900] },
  { match: /sulphur|sulfur/, pack: "1 kg", range: [500, 900] },
  { match: /emamectin/, pack: "250 ml", range: [1000, 1600] },
  { match: /neem/, pack: "1 L", range: [1200, 2400] },
];

function priceCheck(active: string, declared?: number): Pick<BottleVision, "fairPriceRangePkr" | "priceVerdict"> {
  const ref = FAIR_PRICES.find((p) => p.match.test(active.toLowerCase()));
  if (!ref || declared === undefined) return { fairPriceRangePkr: ref?.range ?? null, priceVerdict: "unknown" };
  const [lo, hi] = ref.range;
  const verdict = declared > hi * 1.25 ? "overpriced" : declared < lo * 0.6 ? "underpriced-suspect" : "fair";
  return { fairPriceRangePkr: ref.range, priceVerdict: verdict };
}

const NEEM: DesiRemedy = {
  name: "Neem + garlic organic spray",
  ingredients: ["500 g crushed neem leaves or 50 g neem seed kernel", "100 g garlic paste", "10 g soap flakes", "10 L water"],
  preparation: "Soak overnight, strain, add soap, spray at dawn or dusk. Repeat every 5 to 7 days.",
  costEstimate: "Rs 0 to 200 per acre (farm-grown ingredients)",
};
const LASSI: DesiRemedy = {
  name: "Fermented buttermilk (lassi) fungal spray",
  ingredients: ["5 L sour buttermilk (3 to 5 days old)", "100 L water"],
  preparation: "Dilute 1:20, spray on leaf surfaces in the cool of the day, repeat weekly. Supportive and preventive, not a cure for severe outbreaks.",
  costEstimate: "Rs 100 to 250 per acre",
};
const CHILI_GARLIC: DesiRemedy = {
  name: "Chili-garlic pest spray",
  ingredients: ["250 g green chili paste", "100 g garlic paste", "10 g soap flakes", "10 L water"],
  preparation: "Mix, rest 12 hours, strain, spray on pests and leaf undersides at dusk.",
  costEstimate: "Rs 50 to 200 per acre",
};

interface CropDisease {
  disease: string;
  pathogenType: string;
  symptoms: string[];
  formula: MarketFormula;
  desi: DesiRemedy;
}

const CROP_DISEASES: Array<{ match: RegExp; species: string; d: CropDisease }> = [
  { match: /wheat|gandum/, species: "Wheat (Triticum aestivum)", d: { disease: "Yellow (stripe) rust", pathogenType: "Fungal (Puccinia striiformis)", symptoms: ["Yellow-orange pustules in stripes along leaves", "Leaf tips drying early", "Powdery spore dust on fingers"], formula: { name: "Propiconazole 25% EC", activeIngredient: "Propiconazole", type: "synthetic", dose: "200 ml per acre in 100 L water", indicativePricePkr: "1,400 to 2,200 per 250 ml" }, desi: LASSI } },
  { match: /cotton|kapas/, species: "Cotton (Gossypium hirsutum)", d: { disease: "Whitefly infestation (leaf-curl vector)", pathogenType: "Insect pest (Bemisia tabaci)", symptoms: ["White insects under leaves", "Sticky honeydew and sooty mould", "Upward leaf curling"], formula: { name: "Imidacloprid 200 SL", activeIngredient: "Imidacloprid", type: "synthetic", dose: "100 ml per acre", indicativePricePkr: "900 to 1,500 per 250 ml" }, desi: CHILI_GARLIC } },
  { match: /mango|aam/, species: "Mango (Mangifera indica)", d: { disease: "Powdery mildew", pathogenType: "Fungal (Oidium mangiferae)", symptoms: ["White powdery coating on panicles", "Flower drop", "Young fruit shedding"], formula: { name: "Wettable Sulphur 80% WP", activeIngredient: "Sulphur", type: "synthetic", dose: "250 g per 100 L water", indicativePricePkr: "500 to 900 per kg" }, desi: LASSI } },
  { match: /potato|aloo/, species: "Potato (Solanum tuberosum)", d: { disease: "Late blight", pathogenType: "Oomycete (Phytophthora infestans)", symptoms: ["Dark water-soaked leaf patches", "White mould on leaf undersides in humidity", "Rapid canopy collapse"], formula: { name: "Mancozeb 80% WP", activeIngredient: "Mancozeb", type: "synthetic", dose: "400 g per acre", indicativePricePkr: "1,200 to 1,900 per kg" }, desi: NEEM } },
  { match: /tomato|tamatar/, species: "Tomato (Solanum lycopersicum)", d: { disease: "Early blight", pathogenType: "Fungal (Alternaria solani)", symptoms: ["Brown target-ring spots on lower leaves", "Yellow halo around spots", "Leaf drop"], formula: { name: "Mancozeb 80% WP", activeIngredient: "Mancozeb", type: "synthetic", dose: "400 g per acre", indicativePricePkr: "1,200 to 1,900 per kg" }, desi: NEEM } },
  { match: /maize|corn|makai/, species: "Maize (Zea mays)", d: { disease: "Fall armyworm damage", pathogenType: "Insect pest (Spodoptera frugiperda)", symptoms: ["Ragged holes in whorl leaves", "Sawdust-like frass", "Damaged tassels"], formula: { name: "Emamectin benzoate 1.9% EC", activeIngredient: "Emamectin benzoate", type: "synthetic", dose: "200 ml per acre", indicativePricePkr: "1,000 to 1,600 per 250 ml" }, desi: CHILI_GARLIC } },
  { match: /apple|seb/, species: "Apple (Malus domestica)", d: { disease: "Apple scab", pathogenType: "Fungal (Venturia inaequalis)", symptoms: ["Olive-green velvety leaf spots", "Scabby fruit", "Early leaf fall"], formula: { name: "Mancozeb 80% WP", activeIngredient: "Mancozeb", type: "synthetic", dose: "2 g per litre water", indicativePricePkr: "1,200 to 1,900 per kg" }, desi: LASSI } },
];

const GENERIC_DISEASE: CropDisease = {
  disease: "Powdery mildew",
  pathogenType: "Fungal (Erysiphales)",
  symptoms: ["White powdery film on leaves", "Leaf curling", "Stunted new growth"],
  formula: { name: "Wettable Sulphur 80% WP", activeIngredient: "Sulphur", type: "synthetic", dose: "250 g per 100 L water", indicativePricePkr: "500 to 900 per kg" },
  desi: LASSI,
};

/* -------------------------------- presets -------------------------------- */

function presetVision(id: PresetId, declared?: number): VisionResult {
  if (id === "rust-leaf") {
    const hit = CROP_DISEASES[0];
    return { mode: "leaf", species: hit.species, ...leafBody(hit.d, 38, 0.94), source: "preset", note: "Scripted lab sample for offline demos." };
  }
  if (id === "monocrotophos-bottle") {
    return {
      mode: "bottle",
      productName: "Azodrin 40 SL (unlabelled local relabel)",
      activeIngredient: "Monocrotophos",
      concentration: "36% SL",
      type: "synthetic",
      declaredPricePkr: declared ?? 650,
      ...priceCheck("monocrotophos", declared ?? 650),
      confidence: 0.97,
      source: "preset",
      note: "Scripted lab sample for offline demos.",
      desiRemedy: CHILI_GARLIC,
    };
  }
  const p = declared ?? 1500;
  return {
    mode: "bottle",
    productName: "Cold-pressed Neem Oil 1 L",
    activeIngredient: "Azadirachtin (neem oil)",
    concentration: "Neem oil 1500 ppm",
    type: "bio",
    declaredPricePkr: p,
    ...priceCheck("neem oil", p),
    confidence: 0.96,
    source: "preset",
    note: "Scripted lab sample for offline demos.",
    desiRemedy: NEEM,
  };
}

function leafBody(d: CropDisease, severityPct: number, confidence: number) {
  return {
    disease: d.disease,
    pathogenType: d.pathogenType,
    severityPct,
    confidence,
    symptoms: d.symptoms,
    marketFormula: d.formula,
    desiRemedy: d.desi,
  };
}

/* ------------------------------- fallbacks ------------------------------- */

function fallbackLeaf(plantName: string | undefined, note: string): LeafVision {
  const name = (plantName ?? "").trim();
  const hit = CROP_DISEASES.find((c) => c.match.test(name.toLowerCase()));
  const species = hit ? hit.species : name ? `${name} (unverified)` : "Unidentified plant";
  const seed = [...name].reduce((s, c) => s + c.charCodeAt(0), 0);
  return { mode: "leaf", species, ...leafBody(hit?.d ?? GENERIC_DISEASE, 22 + (seed % 38), 0.55), source: "fallback", note };
}

function fallbackBottle(labelText: string | undefined, declared: number | undefined, note: string): BottleVision {
  const text = labelText ?? "";
  const banned = findBannedChemicals(text)[0];
  const ref = FAIR_PRICES.find((p) => p.match.test(text.toLowerCase()));
  const active = banned?.name ?? (ref ? text.trim() : "Unreadable (no label text)");
  return {
    mode: "bottle",
    productName: text.trim() || "Unreadable bottle",
    activeIngredient: active,
    concentration: "unknown",
    type: /neem|bio|organic/.test(text.toLowerCase()) ? "bio" : "synthetic",
    declaredPricePkr: declared,
    ...priceCheck(active, declared),
    confidence: text.trim() ? 0.5 : 0.1,
    source: "fallback",
    note,
    desiRemedy: NEEM,
  };
}

/* --------------------------------- Gemini --------------------------------- */

const str = (v: unknown, d = ""): string => (typeof v === "string" && v.trim() ? v.trim() : d);
const num = (v: unknown, d = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : d);
const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const remedyType = (v: unknown): RemedyType => (v === "bio" ? "bio" : "synthetic");
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
}

async function askGemini(prompt: string, req: VisionRequest): Promise<Record<string, unknown>> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  const model = new GoogleGenerativeAI(key).getGenerativeModel({
    model: MODEL,
    generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
  });
  const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [{ text: prompt }];
  if (req.imageBase64) parts.push({ inlineData: { data: req.imageBase64, mimeType: req.mimeType ?? "image/jpeg" } });
  const result = await model.generateContent(parts);
  return asRecord(JSON.parse(result.response.text()));
}

const LEAF_PROMPT = (plant?: string) => `You are an expert plant pathologist for Pakistani and global agriculture.
${plant ? `The user says the plant is: "${plant}".` : "Identify the plant species from the image."}
Analyse the plant, leaf or fruit image for disease or pests. Return ONLY JSON with this shape:
{"species":string,"disease":string,"pathogenType":string,"severityPct":number(0-100),"confidence":number(0-1),
"symptoms":string[],
"marketFormula":{"name":string,"activeIngredient":string,"type":"synthetic"|"bio","dose":string,"indicativePricePkr":string},
"desiRemedy":{"name":string,"ingredients":string[],"preparation":string,"costEstimate":string}}
marketFormula is a verified generic market product. desiRemedy is a zero-cost organic home preparation (neem, garlic, buttermilk and similar).
If the image shows no plant disease, say disease "None detected" and severityPct 0.`;

const BOTTLE_PROMPT = (label?: string) => `You read pesticide bottle labels. ${label ? `Label text typed by the user: "${label}".` : "Read the label in the image."}
Return ONLY JSON: {"productName":string,"activeIngredient":string,"concentration":string,"type":"synthetic"|"bio","declaredPricePkr":number|null,"confidence":number(0-1)}
Use the exact active ingredient name printed on the label. If unreadable, use "Unreadable" and low confidence.`;

async function geminiLeaf(req: VisionRequest): Promise<LeafVision> {
  const j = await askGemini(LEAF_PROMPT(req.plantName), req);
  const mf = asRecord(j.marketFormula);
  const dr = asRecord(j.desiRemedy);
  return {
    mode: "leaf",
    species: str(j.species, req.plantName || "Unidentified plant"),
    disease: str(j.disease, "Unknown"),
    pathogenType: str(j.pathogenType, "Unknown"),
    severityPct: clamp(num(j.severityPct), 0, 100),
    confidence: clamp(num(j.confidence, 0.6), 0, 1),
    symptoms: strArr(j.symptoms),
    marketFormula: {
      name: str(mf.name, "Consult local agronomist"),
      activeIngredient: str(mf.activeIngredient, "unknown"),
      type: remedyType(mf.type),
      dose: str(mf.dose, "per label"),
      indicativePricePkr: str(mf.indicativePricePkr) || undefined,
    },
    desiRemedy: {
      name: str(dr.name, NEEM.name),
      ingredients: strArr(dr.ingredients).length ? strArr(dr.ingredients) : NEEM.ingredients,
      preparation: str(dr.preparation, NEEM.preparation),
      costEstimate: str(dr.costEstimate, NEEM.costEstimate),
    },
    source: "gemini",
  };
}

async function geminiBottle(req: VisionRequest): Promise<BottleVision> {
  const j = await askGemini(BOTTLE_PROMPT(req.labelText), req);
  const active = str(j.activeIngredient, "Unreadable");
  const declared = req.declaredPricePkr ?? (typeof j.declaredPricePkr === "number" ? j.declaredPricePkr : undefined);
  return {
    mode: "bottle",
    productName: str(j.productName, "Unknown product"),
    activeIngredient: active,
    concentration: str(j.concentration, "unknown"),
    type: remedyType(j.type),
    declaredPricePkr: declared,
    ...priceCheck(active, declared),
    confidence: clamp(num(j.confidence, 0.6), 0, 1),
    source: "gemini",
    desiRemedy: NEEM,
  };
}

/* --------------------------------- entry --------------------------------- */

export async function runVision(req: VisionRequest): Promise<VisionResult> {
  if (req.preset) return presetVision(req.preset, req.declaredPricePkr);

  const hasKey = Boolean(process.env.GEMINI_API_KEY);
  const hasInput = Boolean(req.imageBase64) || Boolean(req.plantName?.trim()) || Boolean(req.labelText?.trim());

  if (hasKey && hasInput && (req.imageBase64 || req.mode === "bottle" || req.plantName)) {
    try {
      return req.mode === "leaf" ? await geminiLeaf(req) : await geminiBottle(req);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "unknown error";
      const note = `Gemini unavailable (${msg}); deterministic fallback used.`;
      return req.mode === "leaf" ? fallbackLeaf(req.plantName, note) : fallbackBottle(req.labelText, req.declaredPricePkr, note);
    }
  }
  const note = hasKey
    ? "No image or text supplied; deterministic fallback used."
    : "GEMINI_API_KEY not set: deterministic offline fallback used (image content was not analysed).";
  return req.mode === "leaf" ? fallbackLeaf(req.plantName, note) : fallbackBottle(req.labelText, req.declaredPricePkr, note);
}

/** Safe zero-residue alternative offered when a chemical proposal is blocked. */
export function safeAlternativeFor(v: VisionResult): string {
  return `${v.desiRemedy.name}: ${v.desiRemedy.preparation}`;
}
