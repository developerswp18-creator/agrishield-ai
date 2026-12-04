import { NextResponse } from "next/server";

export const num = (v: unknown, d: number, lo = -Infinity, hi = Infinity): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

export const text = (v: unknown, d = "", max = 500): string =>
  typeof v === "string" ? v.slice(0, max) : d;

export async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await req.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const badRequest = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

/** Shared farm context parsing with bounds on every field. */
export function farmCtx(b: Record<string, unknown>) {
  return {
    latitude: num(b.latitude, 31.1187, -90, 90),
    longitude: num(b.longitude, 74.4467, -180, 180),
    daysToHarvest: Math.round(num(b.daysToHarvest, 30, 0, 365)),
    prevHash: /^[a-f0-9]{64}$/.test(text(b.prevHash, "", 64)) ? text(b.prevHash, "", 64) : undefined,
  };
}
