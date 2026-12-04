import type { GeoPoint, WeatherSnapshot } from "@/lib/types";

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";

export interface DemoPin extends GeoPoint {
  id: string;
  crops: string;
  defaultCrop: string;
}

export const DEMO_PINS: DemoPin[] = [
  { id: "kasur", name: "Kasur Wheat Belt", region: "Punjab", country: "Pakistan", latitude: 31.1187, longitude: 74.4467, crops: "Wheat", defaultCrop: "Wheat" },
  { id: "multan", name: "Multan Cotton & Mango", region: "Punjab", country: "Pakistan", latitude: 30.1575, longitude: 71.5249, crops: "Cotton, Mango", defaultCrop: "Cotton" },
  { id: "sahiwal", name: "Sahiwal Potato & Maize", region: "Punjab", country: "Pakistan", latitude: 30.6682, longitude: 73.1114, crops: "Potato, Maize", defaultCrop: "Potato" },
  { id: "swat", name: "Swat Orchards", region: "Khyber Pakhtunkhwa", country: "Pakistan", latitude: 35.2227, longitude: 72.4258, crops: "Apple, Peach", defaultCrop: "Apple" },
];

/** Resolve any city or village, in Pakistan or globally, via Open-Meteo geocoding. */
export async function resolveLocation(query: string, count = 5): Promise<GeoPoint[]> {
  const q = query.trim();
  if (!q) return [];
  const pin = DEMO_PINS.find((p) => p.name.toLowerCase() === q.toLowerCase());
  if (pin) return [pin];
  const url = `${GEOCODE_URL}?name=${encodeURIComponent(q)}&count=${count}&language=en&format=json`;
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Geocoding failed (${res.status})`);
  const json = (await res.json()) as {
    results?: Array<{ name: string; admin1?: string; country?: string; latitude: number; longitude: number }>;
  };
  return (json.results ?? []).map((r) => ({
    name: r.name,
    region: r.admin1,
    country: r.country,
    latitude: r.latitude,
    longitude: r.longitude,
  }));
}

/** Map volumetric water content (m3/m3) onto a 0-100 scale (0.45 is treated as saturated). */
function soilPct(v: number): number {
  return Math.max(0, Math.min(100, Math.round((v / 0.45) * 100)));
}

/** Deterministic snapshot used only when Open-Meteo is unreachable. Always labelled as fallback. */
export function offlineWeather(latitude: number, longitude: number): WeatherSnapshot {
  return {
    latitude,
    longitude,
    timezone: "UTC",
    fetchedAt: new Date().toISOString(),
    source: "offline-fallback",
    temperatureC: 31,
    humidityPct: 58,
    precipitationProbability: 20,
    windSpeedKmh: 11,
    windDirectionDeg: 270,
    soilMoistureM3: 0.27,
    soilMoisturePct: soilPct(0.27),
    dailyMaxTempC: [33, 34, 33],
    dailyPrecipSumMm: [0, 0, 2],
  };
}

interface ForecastResponse {
  timezone: string;
  current?: {
    temperature_2m: number;
    relative_humidity_2m: number;
    wind_speed_10m: number;
    wind_direction_10m: number;
  };
  hourly?: {
    time: string[];
    precipitation_probability: Array<number | null>;
    soil_moisture_0_to_7cm: Array<number | null>;
  };
  daily?: {
    temperature_2m_max: Array<number | null>;
    precipitation_sum: Array<number | null>;
  };
}

const nums = (arr: Array<number | null> | undefined): number[] =>
  (arr ?? []).filter((v): v is number => typeof v === "number");

/** Real-time Environment MCP tool: live weather + soil moisture from the keyless Open-Meteo API. */
export async function getEnvironment(latitude: number, longitude: number): Promise<WeatherSnapshot> {
  const params = new URLSearchParams({
    latitude: latitude.toFixed(4),
    longitude: longitude.toFixed(4),
    current: "temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m",
    hourly: "precipitation_probability,soil_moisture_0_to_7cm",
    daily: "temperature_2m_max,precipitation_sum",
    forecast_hours: "24",
    forecast_days: "3",
    wind_speed_unit: "kmh",
    timezone: "auto",
  });
  try {
    const res = await fetch(`${FORECAST_URL}?${params.toString()}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
    const j = (await res.json()) as ForecastResponse;
    if (!j.current) throw new Error("Open-Meteo returned no current block");

    const precipNext6 = nums(j.hourly?.precipitation_probability?.slice(0, 6));
    const soil = nums(j.hourly?.soil_moisture_0_to_7cm?.slice(0, 1))[0] ?? 0.25;

    return {
      latitude,
      longitude,
      timezone: j.timezone,
      fetchedAt: new Date().toISOString(),
      source: "open-meteo-live",
      temperatureC: j.current.temperature_2m,
      humidityPct: j.current.relative_humidity_2m,
      precipitationProbability: precipNext6.length ? Math.max(...precipNext6) : 0,
      windSpeedKmh: j.current.wind_speed_10m,
      windDirectionDeg: j.current.wind_direction_10m,
      soilMoistureM3: soil,
      soilMoisturePct: soilPct(soil),
      dailyMaxTempC: nums(j.daily?.temperature_2m_max),
      dailyPrecipSumMm: nums(j.daily?.precipitation_sum),
    };
  } catch {
    return offlineWeather(latitude, longitude);
  }
}
