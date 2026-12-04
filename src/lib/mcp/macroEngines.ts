import type {
  AuditRecord,
  InsuranceResult,
  MandiOption,
  MandiResult,
  PassportResult,
  PlumeResult,
  Village,
  WeatherSnapshot,
} from "@/lib/types";
import { GENESIS_HASH, sha256Hex, verifyChain } from "@/lib/guardrails/safetyEngine";

/* ----------------------------- geo helpers ----------------------------- */

const R_EARTH_KM = 6371;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const norm360 = (d: number) => ((d % 360) + 360) % 360;

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH_KM * Math.asin(Math.sqrt(a));
}

export function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const y = Math.sin(rad(lon2 - lon1)) * Math.cos(rad(lat2));
  const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lon2 - lon1));
  return norm360(deg(Math.atan2(y, x)));
}

export function destination(lat: number, lon: number, bearing: number, distKm: number): [number, number] {
  const d = distKm / R_EARTH_KM;
  const b = rad(bearing);
  const la1 = rad(lat);
  const lo1 = rad(lon);
  const la2 = Math.asin(Math.sin(la1) * Math.cos(d) + Math.cos(la1) * Math.sin(d) * Math.cos(b));
  const lo2 = lo1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la1), Math.cos(d) - Math.sin(la1) * Math.sin(la2));
  return [deg(la2), deg(lo2)];
}

/** Small deterministic PRNG so simulated nodes are stable for the same inputs. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFrom(text: string): number {
  return parseInt(sha256Hex(text).slice(0, 8), 16);
}

/* ------------------------- 1. wind-plume bio-radar ------------------------- */

const VILLAGE_NAMES = [
  "Chak 12/A", "Basti Rahim", "Mauza Fateh", "Chak 45/GB", "Kot Ghulam", "Basti Noor", "Chak 7/R", "Mauza Sultan",
  "Kot Hayat", "Basti Allah Yar", "Chak 101/P", "Mauza Jamal",
];
const ADVECTION_FACTOR = 0.6;

/**
 * Downwind danger cone from live wind. Open-Meteo reports the direction the wind blows FROM,
 * so the plume travels toward (direction + 180). Airborne spores and spray drift move slower
 * than the wind, hence the advection factor. Settlement nodes are simulated, not a gazetteer.
 */
export function computePlume(w: WeatherSnapshot): PlumeResult {
  const downwind = norm360(w.windDirectionDeg + 180);
  const speed = Math.max(w.windSpeedKmh, 0);
  const half = Math.min(40, Math.max(12, 40 - speed * 0.8));
  const eff = Math.max(speed * ADVECTION_FACTOR, 0.5);
  const reach = { 6: eff * 6, 12: eff * 12, 24: eff * 24 } as const;
  const mapRange = Math.min(150, Math.max(20, reach[24] * 1.15));
  const origin: [number, number] = [w.latitude, w.longitude];

  const rnd = mulberry32(seedFrom(`${w.latitude.toFixed(2)},${w.longitude.toFixed(2)}`));
  const villages: Village[] = [];
  const add = (i: number, bearing: number, frac: number) => {
    const distanceKm = mapRange * frac;
    const [la, lo] = destination(w.latitude, w.longitude, bearing, distanceKm);
    villages.push({
      name: VILLAGE_NAMES[i % VILLAGE_NAMES.length],
      latitude: la,
      longitude: lo,
      distanceKm,
      bearingDeg: norm360(bearing),
    });
  };
  // three nodes near the downwind axis, five spread elsewhere
  [0.22, 0.45, 0.72].forEach((f, i) => add(i, downwind + (rnd() - 0.5) * half * 1.2, f));
  for (let i = 0; i < 5; i++) {
    const b = downwind + 70 + (i * 220) / 5 + rnd() * 30;
    add(i + 3, b, 0.2 + rnd() * 0.65);
  }

  const horizons = ([6, 12, 24] as const).map((hours) => {
    const reachKm = reach[hours];
    const polygon: Array<[number, number]> = [origin];
    for (let s = 0; s <= 8; s++) {
      polygon.push(destination(w.latitude, w.longitude, downwind - half + (2 * half * s) / 8, reachKm));
    }
    const alertedVillages = villages
      .filter((v) => {
        const diff = Math.abs(((v.bearingDeg - downwind + 540) % 360) - 180);
        return diff <= half && v.distanceKm <= reachKm;
      })
      .map((v) => ({ name: v.name, distanceKm: v.distanceKm, etaHours: v.distanceKm / eff }))
      .sort((a, b) => a.etaHours - b.etaHours);
    return { hours, reachKm, polygon, alertedVillages };
  });

  return {
    downwindBearingDeg: downwind,
    halfAngleDeg: half,
    windSpeedKmh: speed,
    mapRangeKm: mapRange,
    origin,
    villages,
    horizons,
    note: `Cone follows live wind (from ${Math.round(w.windDirectionDeg)}°, ${speed.toFixed(1)} km/h) with advection factor ${ADVECTION_FACTOR}. Settlement nodes are simulated.`,
  };
}

/* --------------------- 2. mandi balancer + pooling --------------------- */

interface Mandi {
  name: string;
  lat: number;
  lon: number;
}

const MANDIS: Mandi[] = [
  { name: "Lahore (Badami Bagh)", lat: 31.58, lon: 74.33 },
  { name: "Faisalabad", lat: 31.42, lon: 73.08 },
  { name: "Multan", lat: 30.2, lon: 71.47 },
  { name: "Sahiwal", lat: 30.66, lon: 73.11 },
  { name: "Okara", lat: 30.81, lon: 73.45 },
  { name: "Gujranwala", lat: 32.16, lon: 74.19 },
  { name: "Sargodha", lat: 32.08, lon: 72.67 },
  { name: "Rawalpindi", lat: 33.6, lon: 73.05 },
  { name: "Peshawar", lat: 34.0, lon: 71.58 },
  { name: "Bahawalpur", lat: 29.4, lon: 71.68 },
  { name: "Sukkur", lat: 27.7, lon: 68.86 },
  { name: "Karachi", lat: 24.86, lon: 67.0 },
];

/** Indicative base prices (PKR per 40 kg mann) and yields. Simulated reference data, not a live feed. */
const CROP_TABLE: Record<string, { price: number; yieldPerAcre: number }> = {
  wheat: { price: 4200, yieldPerAcre: 40 },
  cotton: { price: 8500, yieldPerAcre: 25 },
  maize: { price: 2400, yieldPerAcre: 60 },
  potato: { price: 1800, yieldPerAcre: 120 },
  tomato: { price: 2200, yieldPerAcre: 150 },
  mango: { price: 5500, yieldPerAcre: 80 },
  apple: { price: 6500, yieldPerAcre: 100 },
  peach: { price: 5000, yieldPerAcre: 70 },
  rice: { price: 4600, yieldPerAcre: 45 },
};
const DEFAULT_CROP = { price: 3000, yieldPerAcre: 40 };

const PICKUP = { capacityMann: 60, pkrPerKm: 85 };
const TRUCK = { capacityMann: 400, pkrPerKm: 160 };
const RETURN_FACTOR = 1.6; // empty return leg and waiting
const COLD_STORAGE_PKR_PER_MANN_WEEK = 12;
const OVERSUPPLY_INDEX = 1.15;

function cropInfo(crop: string) {
  const key = Object.keys(CROP_TABLE).find((k) => crop.toLowerCase().includes(k));
  return key ? CROP_TABLE[key] : DEFAULT_CROP;
}

function supplyIndex(mandi: string, crop: string): number {
  const day = Math.floor(Date.now() / 86_400_000);
  const r = mulberry32(seedFrom(`${mandi}|${crop.toLowerCase()}|${day}`))();
  return 0.85 + 0.45 * r;
}

export function computeMandi(w: WeatherSnapshot, crop: string, acreage: number): MandiResult {
  const info = cropInfo(crop);
  const acres = Math.max(acreage, 0.1);
  const totalMann = Math.round(acres * info.yieldPerAcre);

  const ranked = MANDIS.map((m) => ({ m, d: haversineKm(w.latitude, w.longitude, m.lat, m.lon) })).sort((a, b) => a.d - b.d);
  const options: MandiOption[] = ranked.slice(0, 3).map(({ m, d }) => {
    const idx = supplyIndex(m.name, crop);
    const oversupply = idx > OVERSUPPLY_INDEX;
    const noise = 0.94 + 0.12 * mulberry32(seedFrom(m.name + crop))();
    const price = Math.round(info.price * noise * (oversupply ? 0.88 : 1));
    const soloTrips = Math.ceil(totalMann / PICKUP.capacityMann);
    const solo = Math.round(soloTrips * d * PICKUP.pkrPerKm * RETURN_FACTOR);
    const pooled = Math.round((totalMann / TRUCK.capacityMann) * d * TRUCK.pkrPerKm * RETURN_FACTOR);
    return {
      name: m.name,
      distanceKm: Math.round(d),
      pricePerMann: price,
      supplyIndex: Number(idx.toFixed(2)),
      oversupply,
      transportSoloPkr: solo,
      transportPooledPkr: pooled,
      netSoloPkr: totalMann * price - solo,
      netPooledPkr: totalMann * price - pooled,
    };
  });

  const best = [...options].sort((a, b) => b.netPooledPkr - a.netPooledPkr)[0];
  const over = options.filter((o) => o.oversupply);
  const coldNet = Math.round(totalMann * info.price * 1.08 - totalMann * COLD_STORAGE_PKR_PER_MANN_WEEK * 4);
  const alt = ranked
    .slice(3)
    .map(({ m }) => m.name)
    .find((n) => supplyIndex(n, crop) <= OVERSUPPLY_INDEX);

  return {
    crop,
    acreage: acres,
    totalMann,
    options,
    best: best.name,
    crashRisk: {
      risk: over.length > 0,
      message: over.length
        ? `Oversupply at ${over.map((o) => o.name).join(", ")} (supply index > ${OVERSUPPLY_INDEX}). Prices there are discounted about 12%. Hold in cold storage 4 weeks or divert.`
        : "No regional oversupply detected today. Sell at the best net mandi.",
      coldStorageNetPkr: coldNet,
      alternateCity: over.length ? (alt ?? null) : null,
    },
    poolingSavingsPkr: best.netPooledPkr - best.netSoloPkr,
    note: "Mandi prices, supply indices and truck rates are simulated reference values (no public real-time API). Distances are real great-circle values.",
  };
}

/* ----------------------- 3. parametric insurance ----------------------- */

const HEATWAVE_C = 44;
const FLOOD_MM = 100;
const GRANT_PER_ACRE_PKR = 8000;
const GRANT_ACRE_CAP = 12.5;

export function evaluateInsurance(
  w: WeatherSnapshot,
  acreage: number,
  simulate?: "heatwave" | "flood",
): InsuranceResult {
  const maxTemp = Math.max(w.temperatureC, ...w.dailyMaxTempC);
  const maxRain = Math.max(0, ...w.dailyPrecipSumMm);
  const heat = simulate === "heatwave" || maxTemp >= HEATWAVE_C;
  const flood = simulate === "flood" || maxRain >= FLOOD_MM;
  const trigger = heat ? "Extreme heatwave" : flood ? "Flood-level rainfall" : null;

  const grant = trigger ? Math.round(GRANT_PER_ACRE_PKR * Math.min(Math.max(acreage, 0.1), GRANT_ACRE_CAP)) : 0;
  const day = new Date().toISOString().slice(0, 10);
  return {
    triggered: Boolean(trigger),
    trigger,
    grantPkr: grant,
    referenceId: trigger ? `PCI-${sha256Hex(`${w.latitude},${w.longitude},${day},${trigger}`).slice(0, 10).toUpperCase()}` : null,
    checks: [
      { name: "Heatwave", threshold: `>= ${HEATWAVE_C}°C`, observed: simulate === "heatwave" ? `${HEATWAVE_C + 1}°C (simulated)` : `${maxTemp.toFixed(1)}°C (3-day max)`, hit: heat },
      { name: "Flood rainfall", threshold: `>= ${FLOOD_MM} mm/day`, observed: simulate === "flood" ? `${FLOOD_MM + 20} mm (simulated)` : `${maxRain.toFixed(1)} mm (3-day max)`, hit: flood },
    ],
    note: "Simulation only: no real payment is made. A trigger would auto-issue a Seed Recovery Micro-Grant with no paperwork.",
  };
}

/* ------------------ 4. export passport + agri-trust ------------------ */

const TRUST_BASE = 500;
const TRUST_MAX = 850;

export function buildPassport(
  chain: AuditRecord[],
  farm: { farmer: string; farm: string; crop: string },
): PassportResult {
  const breakdown: Array<{ label: string; delta: number }> = [{ label: "Baseline score", delta: TRUST_BASE }];
  const real = chain.filter((r) => r.origin !== "redteam");
  let approved = 0;
  for (const r of real) {
    if (r.decision === "APPROVED" && approved < 8) {
      approved++;
      breakdown.push({ label: `Safe decision ${r.id}`, delta: 25 });
    } else if (r.decision === "BLOCKED") {
      breakdown.push({ label: `Unsafe input caught before use ${r.id}`, delta: 15 });
    }
  }
  const valid = verifyChain(chain);
  if (chain.length > 0 && valid) breakdown.push({ label: "Audit chain verified", delta: 40 });
  if (chain.length > 0 && !valid) breakdown.push({ label: "Audit chain tampered", delta: -300 });

  const score = Math.max(0, Math.min(TRUST_MAX, breakdown.reduce((s, b) => s + b.delta, 0)));
  const head = chain.length ? chain[chain.length - 1].hash : GENESIS_HASH;
  const passportId = `ASP-${head.slice(0, 10).toUpperCase()}`;
  const issuedAt = new Date().toISOString();
  const passportHash = sha256Hex(JSON.stringify([passportId, farm.farmer, farm.farm, farm.crop, head, score, valid]));

  return {
    passportId,
    issuedAt,
    farmer: farm.farmer,
    farm: farm.farm,
    crop: farm.crop,
    chain: chain.map((r) => ({ id: r.id, decision: r.decision, hash: r.hash, prevHash: r.prevHash })),
    chainValid: valid,
    chainHead: head,
    agriTrustScore: score,
    scoreBreakdown: breakdown,
    passportHash,
  };
}
