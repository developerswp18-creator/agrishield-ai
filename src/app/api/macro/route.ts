import { NextResponse } from "next/server";
import { badRequest, farmCtx, num, readJson, text } from "@/lib/http";
import { getEnvironment } from "@/lib/mcp/environmentTool";
import { computeMandi, computePlume, evaluateInsurance } from "@/lib/mcp/macroEngines";
import type { MacroResult } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await readJson(req);
  if (!b) return badRequest("Invalid JSON body");
  const c = farmCtx(b);
  const acreage = num(b.acreage, 5, 0.1, 5000);
  const crop = text(b.crop, "Wheat", 60);
  const simulate = b.simulate === "heatwave" || b.simulate === "flood" ? b.simulate : undefined;

  const weather = await getEnvironment(c.latitude, c.longitude);
  const result: MacroResult = {
    weather,
    plume: computePlume(weather),
    mandi: computeMandi(weather, crop, acreage),
    insurance: evaluateInsurance(weather, acreage, simulate),
  };
  return NextResponse.json(result);
}
