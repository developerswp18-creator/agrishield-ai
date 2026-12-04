"use client";

import { useRef, useState } from "react";
import { Camera, FlaskConical, Leaf, Loader2, ScanLine, Upload } from "lucide-react";
import type { AnalyzeResponse } from "@/lib/types";
import AuditBanner from "./AuditBanner";
import { analyze, imageFileToBase64, type AnalyzeBody } from "./client";

interface Props {
  latitude: number;
  longitude: number;
  daysToHarvest: number;
  crop: string;
  prevHash?: string;
  onResult: (r: AnalyzeResponse) => void;
}

type Tab = "leaf" | "bottle";

const PRESETS: Array<{ id: NonNullable<AnalyzeBody["preset"]>; label: string; tab: Tab; tone: string }> = [
  { id: "rust-leaf", label: "Sample 1: Fungal Rust Leaf", tab: "leaf", tone: "border-amber-400/40 text-amber-200" },
  { id: "monocrotophos-bottle", label: "Sample 2: Banned Monocrotophos Bottle", tab: "bottle", tone: "border-red-400/40 text-red-200" },
  { id: "bio-neem-label", label: "Sample 3: Safe Bio-Neem Label", tab: "bottle", tone: "border-emerald-400/40 text-emerald-200" },
];

export default function ScannerPanel({ latitude, longitude, daysToHarvest, crop, prevHash, onResult }: Props) {
  const [tab, setTab] = useState<Tab>("leaf");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [image, setImage] = useState<{ base64: string; mimeType: string } | null>(null);
  const [labelText, setLabelText] = useState("");
  const [price, setPrice] = useState("");
  const [drag, setDrag] = useState(false);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);

  const base = { latitude, longitude, daysToHarvest, prevHash };

  async function run(body: AnalyzeBody) {
    setBusy(true);
    setError(null);
    try {
      const r = await analyze(body);
      setResult(r);
      onResult(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Scan failed");
    } finally {
      setBusy(false);
    }
  }

  async function loadFile(file: File | undefined) {
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      setError("Please choose an image file.");
      return;
    }
    try {
      const out = await imageFileToBase64(file);
      setPreview(out.previewUrl);
      setImage({ base64: out.base64, mimeType: out.mimeType });
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load image");
    }
  }

  const analyzeUpload = () =>
    run({
      ...base,
      mode: tab,
      plantName: crop,
      labelText: tab === "bottle" ? labelText || undefined : undefined,
      declaredPricePkr: tab === "bottle" && Number(price) > 0 ? Number(price) : undefined,
      imageBase64: image?.base64,
      mimeType: image?.mimeType,
    });

  const runPreset = (p: (typeof PRESETS)[number]) => {
    setTab(p.tab);
    setPreview(p.id === "rust-leaf" ? "/story/scene-2-disease.png" : null);
    return run({ ...base, mode: p.tab, plantName: crop, preset: p.id });
  };

  const v = result?.vision;

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl">
      <header className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
        <ScanLine className="h-4 w-4 text-emerald-400" />
        <h2 className="text-sm font-semibold tracking-wide">Universal Vision &amp; Bottle Scanner</h2>
      </header>

      <div className="space-y-4 p-4">
        <div className="flex gap-2 text-xs">
          {([["leaf", "Leaf / Crop Disease", Leaf], ["bottle", "Pesticide Bottle Check", FlaskConical]] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 transition ${
                tab === id ? "border-emerald-400/60 bg-emerald-400/15 text-emerald-200" : "border-white/10 text-white/60 hover:bg-white/5"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            void loadFile(e.dataTransfer.files[0]);
          }}
          className={`flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-3 text-center text-xs transition ${
            drag ? "border-emerald-400 bg-emerald-400/10" : "border-white/20 bg-black/20"
          }`}
        >
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Scan preview" className="max-h-40 rounded-lg object-contain" />
          ) : (
            <>
              <Upload className="h-6 w-6 text-white/40" />
              <p className="text-white/60">Drag &amp; drop a {tab === "leaf" ? "plant or leaf" : "bottle label"} photo</p>
            </>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => fileRef.current?.click()} className="rounded-md border border-white/15 px-3 py-1.5 text-white/80 hover:bg-white/10">
              Choose file
            </button>
            <button type="button" onClick={() => camRef.current?.click()} className="flex items-center gap-1 rounded-md border border-white/15 px-3 py-1.5 text-white/80 hover:bg-white/10">
              <Camera className="h-3.5 w-3.5" /> Camera
            </button>
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void loadFile(e.target.files?.[0])} />
          <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void loadFile(e.target.files?.[0])} />
        </div>

        {tab === "bottle" && (
          <div className="grid grid-cols-3 gap-2 text-xs">
            <input
              value={labelText}
              onChange={(e) => setLabelText(e.target.value)}
              placeholder="Label text (optional)"
              maxLength={200}
              className="col-span-2 rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white placeholder:text-white/30"
            />
            <input
              value={price}
              onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="Price Rs."
              inputMode="numeric"
              className="rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white placeholder:text-white/30"
            />
          </div>
        )}

        <button
          type="button"
          onClick={analyzeUpload}
          disabled={busy || (!image && !labelText && tab === "bottle")}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-black transition hover:bg-emerald-400 disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />}
          {tab === "leaf" ? `Analyze ${crop || "plant"}` : "Verify bottle"}
        </button>

        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/40">Hall demo samples (1-click)</p>
          <div className="flex flex-col gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={busy}
                onClick={() => void runPreset(p)}
                className={`rounded-lg border bg-black/20 px-3 py-2 text-left text-xs transition hover:bg-white/10 disabled:opacity-40 ${p.tone}`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {error && <p className="rounded-lg border border-red-500/40 bg-red-500/10 p-2 text-xs text-red-300">{error}</p>}

        {result && v && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-widest text-white/40">
              <span className="rounded bg-white/10 px-1.5 py-0.5">{v.source}</span>
              <span>confidence {(v.confidence * 100).toFixed(0)}%</span>
            </div>
            {v.note && <p className="text-[11px] text-amber-300/80">{v.note}</p>}

            {v.mode === "leaf" ? (
              <div className="space-y-2 rounded-xl border border-white/10 bg-black/25 p-3 text-xs">
                <p className="text-sm font-semibold text-white">{v.species}</p>
                <p className="text-white/70">
                  {v.disease} <span className="text-white/40">· {v.pathogenType}</span>
                </p>
                <div>
                  <div className="mb-1 flex justify-between text-white/50">
                    <span>Severity</span>
                    <span>{Math.round(v.severityPct)}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-red-500 transition-all duration-700"
                      style={{ width: `${v.severityPct}%` }}
                    />
                  </div>
                </div>
                <ul className="list-disc space-y-0.5 pl-4 text-white/60">
                  {v.symptoms.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg border border-sky-400/30 bg-sky-400/5 p-2">
                    <p className="text-[10px] uppercase tracking-widest text-sky-300">Verified market generic</p>
                    <p className="font-medium text-white">{v.marketFormula.name}</p>
                    <p className="text-white/55">{v.marketFormula.dose}</p>
                    {v.marketFormula.indicativePricePkr && <p className="text-white/40">≈ Rs. {v.marketFormula.indicativePricePkr}</p>}
                  </div>
                  <div className="rounded-lg border border-emerald-400/30 bg-emerald-400/5 p-2">
                    <p className="text-[10px] uppercase tracking-widest text-emerald-300">Zero-cost desi bio-remedy</p>
                    <p className="font-medium text-white">{v.desiRemedy.name}</p>
                    <p className="text-white/55">{v.desiRemedy.preparation}</p>
                    <p className="text-white/40">{v.desiRemedy.costEstimate}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5 rounded-xl border border-white/10 bg-black/25 p-3 text-xs">
                <p className="text-sm font-semibold text-white">{v.productName}</p>
                <p className="text-white/70">
                  Active: <b>{v.activeIngredient}</b> <span className="text-white/40">{v.concentration}</span>
                </p>
                <p className="text-white/60">
                  Price check:{" "}
                  <b
                    className={
                      v.priceVerdict === "fair" ? "text-emerald-300" : v.priceVerdict === "unknown" ? "text-white/60" : "text-amber-300"
                    }
                  >
                    {v.priceVerdict}
                  </b>
                  {v.declaredPricePkr !== undefined && <> · declared Rs. {v.declaredPricePkr}</>}
                  {v.fairPriceRangePkr && <> · indicative fair range Rs. {v.fairPriceRangePkr[0]} to {v.fairPriceRangePkr[1]}</>}
                </p>
                <p className="text-[10px] text-white/35">Fair-price ranges are an indicative demo reference, not an official price list.</p>
              </div>
            )}
            <AuditBanner audit={result.audit} />
          </div>
        )}
      </div>
    </section>
  );
}
