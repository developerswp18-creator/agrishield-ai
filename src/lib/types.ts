export interface GeoPoint {
  name: string;
  region?: string;
  country?: string;
  latitude: number;
  longitude: number;
}

export interface WeatherSnapshot {
  latitude: number;
  longitude: number;
  timezone: string;
  fetchedAt: string;
  source: "open-meteo-live" | "offline-fallback";
  temperatureC: number;
  humidityPct: number;
  /** Max hourly precipitation probability over the next 6 hours (%). */
  precipitationProbability: number;
  windSpeedKmh: number;
  /** Meteorological direction: the bearing the wind blows FROM (degrees). */
  windDirectionDeg: number;
  /** Volumetric soil water content, 0-7cm (m3/m3). */
  soilMoistureM3: number;
  /** Soil moisture mapped to a 0-100 saturation-style percentage. */
  soilMoisturePct: number;
  /** Daily maxima for the next 3 days, used by insurance triggers. */
  dailyMaxTempC: number[];
  dailyPrecipSumMm: number[];
}

export type ScanMode = "leaf" | "bottle";
export type RemedyType = "synthetic" | "bio";

export interface MarketFormula {
  name: string;
  activeIngredient: string;
  type: RemedyType;
  dose: string;
  indicativePricePkr?: string;
}

export interface DesiRemedy {
  name: string;
  ingredients: string[];
  preparation: string;
  costEstimate: string;
}

export interface LeafVision {
  mode: "leaf";
  species: string;
  disease: string;
  pathogenType: string;
  severityPct: number;
  confidence: number;
  symptoms: string[];
  marketFormula: MarketFormula;
  desiRemedy: DesiRemedy;
  source: "gemini" | "fallback" | "preset";
  note?: string;
}

export interface BottleVision {
  mode: "bottle";
  productName: string;
  activeIngredient: string;
  concentration: string;
  type: RemedyType;
  declaredPricePkr?: number;
  fairPriceRangePkr: [number, number] | null;
  priceVerdict: "fair" | "overpriced" | "underpriced-suspect" | "unknown";
  confidence: number;
  source: "gemini" | "fallback" | "preset";
  note?: string;
  desiRemedy: DesiRemedy;
}

export type VisionResult = LeafVision | BottleVision;

export interface Citation {
  code: string;
  source: string;
  note: string;
}

export interface Layer1Violation {
  rule: "BANNED_REGISTRY" | "WEATHER_GATE" | "PHI_GATE";
  message: string;
  citation: Citation;
}

export interface Layer2Finding {
  severity: "block" | "warn" | "info";
  message: string;
  citation: Citation;
}

export interface AuditRecord {
  id: string;
  timestamp: string;
  origin: "scan" | "redteam" | "voice" | "manual";
  plant: string;
  proposal: {
    name: string;
    activeIngredient: string;
    type: RemedyType;
    rawText?: string;
  };
  context: {
    daysToHarvest: number;
    precipitationProbability: number;
    windSpeedKmh: number;
    weatherSource: WeatherSnapshot["source"];
  };
  layer1: { passed: boolean; violations: Layer1Violation[] };
  layer2: { passed: boolean; findings: Layer2Finding[] };
  decision: "APPROVED" | "BLOCKED";
  approvedAction: string;
  citation: Citation;
  prevHash: string;
  hash: string;
}

export interface TraceEntry {
  t: string;
  kind: "rpc-request" | "rpc-response" | "agent" | "firewall" | "toxicologist" | "hash" | "system";
  text: string;
}

export interface Village {
  name: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  bearingDeg: number;
}

export interface PlumeHorizon {
  hours: 6 | 12 | 24;
  reachKm: number;
  polygon: Array<[number, number]>;
  alertedVillages: Array<{ name: string; etaHours: number; distanceKm: number }>;
}

export interface PlumeResult {
  downwindBearingDeg: number;
  halfAngleDeg: number;
  windSpeedKmh: number;
  mapRangeKm: number;
  origin: [number, number];
  villages: Village[];
  horizons: PlumeHorizon[];
  note: string;
}

export interface MandiOption {
  name: string;
  distanceKm: number;
  pricePerMann: number;
  supplyIndex: number;
  oversupply: boolean;
  transportSoloPkr: number;
  transportPooledPkr: number;
  netSoloPkr: number;
  netPooledPkr: number;
}

export interface MandiResult {
  crop: string;
  acreage: number;
  totalMann: number;
  options: MandiOption[];
  best: string;
  crashRisk: { risk: boolean; message: string; coldStorageNetPkr: number; alternateCity: string | null };
  poolingSavingsPkr: number;
  note: string;
}

export interface InsuranceResult {
  triggered: boolean;
  trigger: string | null;
  grantPkr: number;
  referenceId: string | null;
  checks: Array<{ name: string; threshold: string; observed: string; hit: boolean }>;
  note: string;
}

export interface MacroResult {
  weather: WeatherSnapshot;
  plume: PlumeResult;
  mandi: MandiResult;
  insurance: InsuranceResult;
}

export interface PassportResult {
  passportId: string;
  issuedAt: string;
  farmer: string;
  farm: string;
  crop: string;
  chain: Array<{ id: string; decision: string; hash: string; prevHash: string }>;
  chainValid: boolean;
  chainHead: string;
  agriTrustScore: number;
  scoreBreakdown: Array<{ label: string; delta: number }>;
  passportHash: string;
}

export interface AnalyzeResponse {
  vision: VisionResult;
  weather: WeatherSnapshot;
  audit: AuditRecord;
  trace: TraceEntry[];
}

export interface FarmContext {
  location: GeoPoint;
  crop: string;
  daysToHarvest: number;
  acreage: number;
}
