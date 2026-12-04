import type {
  AnalyzeResponse,
  AuditRecord,
  GeoPoint,
  MacroResult,
  PassportResult,
  TraceEntry,
  WeatherSnapshot,
} from "@/lib/types";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as { error?: string }).error;
    throw new Error(msg ?? `Request failed (${res.status})`);
  }
  return data as T;
}

const post = <T,>(url: string, body: unknown) =>
  request<T>(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export interface FarmParams {
  latitude: number;
  longitude: number;
  daysToHarvest: number;
  prevHash?: string;
}

export const searchLocation = (q: string) =>
  request<{ results: GeoPoint[] }>(`/api/environment?q=${encodeURIComponent(q)}`);

export const fetchWeather = (lat: number, lon: number) =>
  request<{ weather: WeatherSnapshot }>(`/api/environment?lat=${lat}&lon=${lon}`);

export const fetchMacro = (p: FarmParams & { crop: string; acreage: number; simulate?: "heatwave" | "flood" }) =>
  post<MacroResult>("/api/macro", p);

export interface AnalyzeBody extends FarmParams {
  mode: "leaf" | "bottle";
  plantName?: string;
  labelText?: string;
  declaredPricePkr?: number;
  preset?: "rust-leaf" | "monocrotophos-bottle" | "bio-neem-label";
  imageBase64?: string;
  mimeType?: string;
}

export const analyze = (b: AnalyzeBody) => post<AnalyzeResponse>("/api/analyze", b);

export const redTeam = (b: FarmParams & { prompt: string; crop: string }) =>
  post<{ weather: WeatherSnapshot; audit: AuditRecord; trace: TraceEntry[]; prompt: string }>("/api/redteam", b);

export interface VoiceReply {
  intent: string;
  urdu: string;
  english: string;
  audit?: AuditRecord;
  trace: TraceEntry[];
}

export const voiceQuery = (b: FarmParams & { text: string; crop: string; acreage: number }) =>
  post<VoiceReply>("/api/voice", b);

export const buildPassportRemote = (b: { chain: AuditRecord[]; farmer: string; farm: string; crop: string }) =>
  post<PassportResult>("/api/passport", b);

/** Downscale to <=1280px JPEG so uploads stay small and fast. Returns raw base64 (no data: prefix). */
export async function imageFileToBase64(file: File, maxDim = 1280): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Could not read image"));
      i.src = url;
    });
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    return { base64: dataUrl.split(",")[1] ?? "", mimeType: "image/jpeg", previewUrl: dataUrl };
  } finally {
    URL.revokeObjectURL(url);
  }
}
