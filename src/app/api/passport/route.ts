import { NextResponse } from "next/server";
import { badRequest, readJson, text } from "@/lib/http";
import { buildPassport } from "@/lib/mcp/macroEngines";
import type { AuditRecord } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await readJson(req);
  if (!b) return badRequest("Invalid JSON body");
  const chain = Array.isArray(b.chain) ? (b.chain.slice(-50) as AuditRecord[]) : [];
  const passport = buildPassport(chain, {
    farmer: text(b.farmer, "Farmer", 60),
    farm: text(b.farm, "Farm", 80),
    crop: text(b.crop, "Crop", 60),
  });
  return NextResponse.json(passport);
}
