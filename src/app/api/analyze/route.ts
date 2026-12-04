import { NextResponse } from "next/server";
import { badRequest, farmCtx, readJson, text } from "@/lib/http";
import { runAnalysis } from "@/lib/mcp/pipeline";
import type { PresetId } from "@/lib/mcp/visionEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PRESETS: PresetId[] = ["rust-leaf", "monocrotophos-bottle", "bio-neem-label"];
const MAX_IMAGE_CHARS = 6_000_000; // about 4.5 MB of binary data
const MIME = /^image\/(jpeg|png|webp)$/;

export async function POST(req: Request) {
  const b = await readJson(req);
  if (!b) return badRequest("Invalid JSON body");

  const mode = b.mode === "bottle" ? "bottle" : "leaf";
  const imageBase64 = text(b.imageBase64, "", MAX_IMAGE_CHARS + 1);
  if (imageBase64.length > MAX_IMAGE_CHARS) return badRequest("Image too large", 413);
  const mimeType = text(b.mimeType, "image/jpeg", 30);
  if (imageBase64 && !MIME.test(mimeType)) return badRequest("Unsupported image type");
  const preset = PRESETS.find((p) => p === b.preset);
  const declared = typeof b.declaredPricePkr === "number" && b.declaredPricePkr > 0 ? b.declaredPricePkr : undefined;

  try {
    const result = await runAnalysis(
      {
        mode,
        plantName: text(b.plantName, "", 80) || undefined,
        labelText: text(b.labelText, "", 300) || undefined,
        imageBase64: imageBase64 || undefined,
        mimeType,
        preset,
        declaredPricePkr: declared,
      },
      farmCtx(b),
    );
    return NextResponse.json(result);
  } catch (e) {
    return badRequest(e instanceof Error ? e.message : "Analysis failed", 500);
  }
}
