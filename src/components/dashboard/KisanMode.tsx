"use client";

import { useRef, useState } from "react";
import { Camera, CheckCircle2, Loader2, SprayCan, Store, XCircle } from "lucide-react";
import type { AnalyzeResponse, MacroResult } from "@/lib/types";
import { urduReason } from "@/lib/urdu";
import { analyze, imageFileToBase64, voiceQuery, type VoiceReply } from "./client";
import VoiceAssistant from "./VoiceAssistant";

interface Props {
  crop: string;
  latitude: number;
  longitude: number;
  daysToHarvest: number;
  acreage: number;
  prevHash?: string;
  macro: MacroResult | null;
  onScan: (r: AnalyzeResponse) => void;
  onVoice: (r: VoiceReply) => void;
}

interface Answer {
  tone: "ok" | "bad" | "info";
  urdu: string;
  english: string;
}

export default function KisanMode(p: Props) {
  const [busy, setBusy] = useState<"scan" | "spray" | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const camRef = useRef<HTMLInputElement>(null);

  const base = { latitude: p.latitude, longitude: p.longitude, daysToHarvest: p.daysToHarvest, prevHash: p.prevHash };

  async function scanFile(file: File | undefined) {
    if (!file) return;
    setBusy("scan");
    setError(null);
    try {
      const img = await imageFileToBase64(file);
      const r = await analyze({ ...base, mode: "leaf", plantName: p.crop, imageBase64: img.base64, mimeType: img.mimeType });
      p.onScan(r);
      if (r.vision.mode === "leaf") {
        const v = r.vision;
        const ok = r.audit.decision === "APPROVED";
        setAnswer({
          tone: ok ? "ok" : "bad",
          urdu: `${v.disease} کا شبہ ہے، شدت ${Math.round(v.severityPct)} فیصد۔ ${ok ? `${v.marketFormula.name} محفوظ ہے۔` : `کیمیکل بلاک ہے: ${urduReason(r.audit)}۔ دیسی نسخہ: ${v.desiRemedy.name}۔`}`,
          english: `${v.disease}, severity ${Math.round(v.severityPct)}%. ${ok ? `${v.marketFormula.name} is cleared.` : `Chemical blocked. Desi remedy: ${v.desiRemedy.name}.`}`,
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Scan failed");
    } finally {
      setBusy(null);
    }
  }

  async function spray() {
    setBusy("spray");
    setError(null);
    try {
      const r = await voiceQuery({ ...base, text: "Kya aaj spray karna safe hai?", crop: p.crop, acreage: p.acreage });
      p.onVoice(r);
      setAnswer({ tone: r.audit?.decision === "APPROVED" ? "ok" : "bad", urdu: r.urdu, english: r.english });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Check failed");
    } finally {
      setBusy(null);
    }
  }

  function mandi() {
    const m = p.macro?.mandi;
    if (!m) {
      setAnswer({ tone: "info", urdu: "ابھی ڈیٹا آ رہا ہے، چند سیکنڈ بعد دوبارہ دبائیں۔", english: "Data is still loading. Press again in a few seconds." });
      return;
    }
    const best = m.options.find((o) => o.name === m.best) ?? m.options[0];
    setAnswer({
      tone: m.crashRisk.risk ? "bad" : "ok",
      urdu: `سب سے بہتر منڈی ${best.name} ہے۔ ${best.pricePerMann.toLocaleString("en-US")} روپے فی من۔ ٹرک شیئرنگ سے ${m.poolingSavingsPkr.toLocaleString("en-US")} روپے بچت۔${m.crashRisk.risk ? " کچھ منڈیوں میں مال زیادہ ہے، فروخت میں جلدی نہ کریں۔" : ""}`,
      english: `Best mandi: ${best.name} at Rs. ${best.pricePerMann.toLocaleString("en-US")}/mann. Truck pooling saves Rs. ${m.poolingSavingsPkr.toLocaleString("en-US")}.${m.crashRisk.risk ? " Some mandis are oversupplied: avoid rushing to sell." : ""}`,
    });
  }

  const cards = [
    { key: "scan", urdu: "فصل چیک کریں", roman: "Fasal check karein", Icon: Camera, color: "from-emerald-500/30 to-emerald-900/20 border-emerald-400/50", run: () => camRef.current?.click() },
    { key: "spray", urdu: "کیا سپرے محفوظ ہے؟", roman: "Kya spray safe hai?", Icon: SprayCan, color: "from-sky-500/30 to-sky-900/20 border-sky-400/50", run: () => void spray() },
    { key: "mandi", urdu: "منڈی کا بھاؤ", roman: "Mandi ka bhao", Icon: Store, color: "from-amber-500/30 to-amber-900/20 border-amber-400/50", run: mandi },
  ] as const;

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8">
      <div className="text-center">
        <h1 className="font-urdu text-4xl leading-loose sm:text-5xl">السلام علیکم، کسان بھائی</h1>
        <p className="text-white/50">{p.crop || "Fasal"} · {p.acreage} acre</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map(({ key, urdu, roman, Icon, color, run }) => (
          <button
            key={key}
            type="button"
            onClick={run}
            disabled={busy !== null}
            className={`flex min-h-[220px] flex-col items-center justify-center gap-4 rounded-3xl border bg-gradient-to-br p-6 text-center transition hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 ${color}`}
          >
            {busy === key ? <Loader2 className="h-20 w-20 animate-spin" /> : <Icon className="h-20 w-20" strokeWidth={1.5} />}
            <span className="font-urdu text-3xl leading-loose">{urdu}</span>
            <span className="text-sm text-white/60">{roman}</span>
          </button>
        ))}
      </div>
      <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void scanFile(e.target.files?.[0])} />

      {error && <p className="text-center text-red-300">{error}</p>}

      {answer && (
        <div
          className={`rounded-3xl border-2 p-6 text-center ${
            answer.tone === "ok" ? "border-emerald-400 bg-emerald-500/10" : answer.tone === "bad" ? "border-red-400 bg-red-500/10" : "border-white/20 bg-white/5"
          }`}
        >
          {answer.tone === "ok" && <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-400" />}
          {answer.tone === "bad" && <XCircle className="mx-auto h-16 w-16 text-red-400" />}
          <p dir="rtl" className="font-urdu text-3xl leading-[2.6rem]">{answer.urdu}</p>
          <p className="mt-2 text-white/60">{answer.english}</p>
        </div>
      )}

      <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-6">
        <VoiceAssistant
          variant="giant"
          crop={p.crop}
          latitude={p.latitude}
          longitude={p.longitude}
          daysToHarvest={p.daysToHarvest}
          acreage={p.acreage}
          prevHash={p.prevHash}
          onReply={p.onVoice}
        />
      </div>
    </div>
  );
}
