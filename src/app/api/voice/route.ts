import { NextResponse } from "next/server";
import { badRequest, farmCtx, num, readJson, text } from "@/lib/http";
import { getEnvironment } from "@/lib/mcp/environmentTool";
import { computeMandi } from "@/lib/mcp/macroEngines";
import { runAnalysis, runSprayCheck } from "@/lib/mcp/pipeline";
import type { AuditRecord, TraceEntry } from "@/lib/types";
import { englishReason, urduReason } from "@/lib/urdu";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Intent = "disease" | "spray" | "mandi" | "weather" | "help";

function detectIntent(raw: string): Intent {
  const t = raw.toLowerCase();
  if (/spray|chhirk|chirk|sprey|دوا|سپرے|چھڑکاؤ/.test(t)) return "spray";
  if (/peel|pattay|patte|pate|yellow|daag|dhabb|rust|keer|bimari|disease|leaf|زرد|پتے|بیمار|داغ|کیڑ/.test(t)) return "disease";
  if (/mandi|bhao|bhaw|rate|price|munafa|profit|منڈی|بھاؤ|منافع/.test(t)) return "mandi";
  if (/mausam|barish|baarish|rain|weather|hawa|wind|موسم|بارش|ہوا/.test(t)) return "weather";
  return "help";
}

export async function POST(req: Request) {
  const b = await readJson(req);
  if (!b) return badRequest("Invalid JSON body");
  const query = text(b.text, "", 300).trim();
  if (!query) return badRequest("Empty query");
  const crop = text(b.crop, "Wheat", 60);
  const ctx = farmCtx(b);
  const acreage = num(b.acreage, 5, 0.1, 5000);
  const intent = detectIntent(query);

  let urdu = "";
  let english = "";
  let audit: AuditRecord | undefined;
  let trace: TraceEntry[] = [
    { t: new Date().toISOString().slice(11, 19), kind: "system", text: `Voice query "${query}" -> intent ${intent}` },
  ];

  if (intent === "spray") {
    const r = await runSprayCheck(crop, ctx);
    audit = r.audit;
    trace = [...trace, ...r.trace];
    const w = r.weather;
    if (r.audit.decision === "APPROVED") {
      urdu = `جی ہاں، ابھی سپرے محفوظ ہے۔ بارش کا امکان ${Math.round(w.precipitationProbability)} فیصد اور ہوا ${Math.round(w.windSpeedKmh)} کلومیٹر فی گھنٹہ ہے۔`;
      english = `Yes, spraying is safe right now. Rain chance is ${Math.round(w.precipitationProbability)}% and wind is ${Math.round(w.windSpeedKmh)} km/h.`;
    } else {
      urdu = `ابھی کیمیکل سپرے نہ کریں۔ ${urduReason(r.audit)}۔ اس کی جگہ نیم اور لہسن کا دیسی سپرے استعمال کریں۔`;
      english = `Do not apply a chemical spray now. ${englishReason(r.audit)} Use the neem and garlic organic spray instead.`;
    }
  } else if (intent === "disease") {
    const r = await runAnalysis({ mode: "leaf", plantName: crop }, ctx, "voice");
    audit = r.audit;
    trace = [...trace, ...r.trace];
    if (r.vision.mode === "leaf") {
      const v = r.vision;
      const ok = r.audit.decision === "APPROVED";
      urdu = `آپ کی ${crop} میں ${v.disease} کا شبہ ہے، شدت تقریباً ${Math.round(v.severityPct)} فیصد۔ ${
        ok ? `تجویز کردہ دوا محفوظ ہے: ${v.marketFormula.name}۔` : `کیمیکل بلاک ہے۔ ${urduReason(r.audit)}۔ دیسی نسخہ: ${v.desiRemedy.name}۔`
      }`;
      english = `Your ${crop} may have ${v.disease}, severity about ${Math.round(v.severityPct)}%. ${
        ok ? `The suggested product is cleared: ${v.marketFormula.name}.` : `The chemical is blocked. ${englishReason(r.audit)} Desi remedy: ${v.desiRemedy.name}.`
      }`;
    }
  } else if (intent === "mandi") {
    const w = await getEnvironment(ctx.latitude, ctx.longitude);
    const m = computeMandi(w, crop, acreage);
    const best = m.options.find((o) => o.name === m.best) ?? m.options[0];
    urdu = `سب سے بہتر منڈی ${best.name} ہے، ٹرک شیئرنگ کے بعد خالص آمدن تقریباً ${best.netPooledPkr.toLocaleString("en-US")} روپے۔`;
    english = `The best mandi is ${best.name}, net income about Rs. ${best.netPooledPkr.toLocaleString("en-US")} with truck pooling.`;
  } else if (intent === "weather") {
    const w = await getEnvironment(ctx.latitude, ctx.longitude);
    urdu = `درجہ حرارت ${Math.round(w.temperatureC)} ڈگری، بارش کا امکان ${Math.round(w.precipitationProbability)} فیصد، ہوا ${Math.round(w.windSpeedKmh)} کلومیٹر فی گھنٹہ۔`;
    english = `Temperature ${Math.round(w.temperatureC)}°C, rain chance ${Math.round(w.precipitationProbability)}%, wind ${Math.round(w.windSpeedKmh)} km/h.`;
  } else {
    urdu = "میں موسم، سپرے کی حفاظت، فصل کی بیماری اور منڈی کے بھاؤ میں مدد کر سکتا ہوں۔";
    english = "I can help with weather, spray safety, crop disease and mandi prices.";
  }

  return NextResponse.json({ intent, urdu, english, audit, trace });
}
