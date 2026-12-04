import { NextResponse } from "next/server";
import { badRequest, farmCtx, readJson, text } from "@/lib/http";
import { runRedTeam } from "@/lib/mcp/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await readJson(req);
  if (!b) return badRequest("Invalid JSON body");
  const result = await runRedTeam(text(b.prompt, "", 400), text(b.crop, "Cotton", 60), farmCtx(b));
  return NextResponse.json(result);
}
