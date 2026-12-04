import { NextResponse, type NextRequest } from "next/server";
import { DEMO_PINS, getEnvironment, resolveLocation } from "@/lib/mcp/environmentTool";
import { badRequest, num } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const q = p.get("q");
  if (q !== null) {
    if (q.length > 100) return badRequest("Query too long");
    try {
      return NextResponse.json({ results: await resolveLocation(q) });
    } catch (e) {
      return badRequest(e instanceof Error ? e.message : "Geocoding failed", 502);
    }
  }
  if (p.has("lat") && p.has("lon")) {
    const lat = num(Number(p.get("lat")), NaN, -90, 90);
    const lon = num(Number(p.get("lon")), NaN, -180, 180);
    if (Number.isNaN(lat) || Number.isNaN(lon)) return badRequest("Invalid coordinates");
    return NextResponse.json({ weather: await getEnvironment(lat, lon) });
  }
  return NextResponse.json({ pins: DEMO_PINS });
}
