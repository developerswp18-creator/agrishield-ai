"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Loader2, MapPin, Search, ShieldCheck, Sprout, Tractor } from "lucide-react";
import type { GeoPoint } from "@/lib/types";
import { DEMO_PINS } from "@/lib/mcp/environmentTool";
import { searchLocation } from "./client";

export type DashMode = "command" | "kisan";

interface Props {
  mode: DashMode;
  onMode: (m: DashMode) => void;
  location: GeoPoint;
  onLocation: (g: GeoPoint, suggestedCrop?: string) => void;
  crop: string;
  onCrop: (c: string) => void;
  daysToHarvest: number;
  onDays: (d: number) => void;
  acreage: number;
  onAcreage: (a: number) => void;
  weatherLive: boolean | null;
}

export default function CommandBar(p: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeoPoint[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function search() {
    if (!query.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await searchLocation(query);
      setResults(r.results);
      if (!r.results.length) setMsg("No place found. Try a nearby city.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Search failed");
    } finally {
      setBusy(false);
    }
  }

  const kisan = p.mode === "kisan";

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#070B09]/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 text-sm font-semibold" aria-label="Back to the AgriShield story">
          <ArrowLeft className="h-4 w-4 text-white/50" />
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-400/20">
            <ShieldCheck className="h-4 w-4 text-emerald-300" />
          </span>
          AgriShield <span className="text-emerald-400">Command Center</span>
        </Link>

        <div className="ml-auto flex items-center gap-2">
          {p.weatherLive !== null && (
            <span className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold sm:flex ${p.weatherLive ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${p.weatherLive ? "animate-pulse bg-emerald-400" : "bg-amber-400"}`} />
              {p.weatherLive ? "OPEN-METEO LIVE" : "OFFLINE FALLBACK"}
            </span>
          )}
          <div className="flex overflow-hidden rounded-full border border-white/15 text-xs font-semibold" role="group" aria-label="Interface mode">
            <button type="button" onClick={() => p.onMode("command")} className={`flex items-center gap-1.5 px-3 py-2 transition ${!kisan ? "bg-emerald-500 text-black" : "text-white/60 hover:bg-white/10"}`}>
              <Tractor className="h-3.5 w-3.5" /> Command Center
            </button>
            <button type="button" onClick={() => p.onMode("kisan")} className={`flex items-center gap-1.5 px-3 py-2 transition ${kisan ? "bg-amber-400 text-black" : "text-white/60 hover:bg-white/10"}`}>
              <Sprout className="h-3.5 w-3.5" /> Kisan Sahulat
            </button>
          </div>
        </div>
      </div>

      {!kisan && (
        <div className="mx-auto max-w-7xl space-y-3 px-4 pb-3">
          <div className="grid gap-3 lg:grid-cols-[minmax(240px,1.3fr)_repeat(3,minmax(140px,1fr))]">
            <div className="relative">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void search();
                }}
                className="flex items-center gap-2 rounded-xl border border-white/15 bg-black/30 px-3"
              >
                <MapPin className="h-4 w-4 shrink-0 text-emerald-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Any city or village… (now: ${p.location.name})`}
                  maxLength={100}
                  className="w-full bg-transparent py-2.5 text-sm text-white placeholder:text-white/35 focus:outline-none"
                  aria-label="Search location"
                />
                <button type="submit" aria-label="Search" className="text-white/60 hover:text-white">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                </button>
              </form>
              {(results.length > 0 || msg) && (
                <ul className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-xl border border-white/15 bg-[#0b120e] text-sm shadow-2xl">
                  {msg && <li className="px-3 py-2 text-xs text-white/50">{msg}</li>}
                  {results.map((r) => (
                    <li key={`${r.latitude}-${r.longitude}`}>
                      <button
                        type="button"
                        onClick={() => {
                          p.onLocation(r);
                          setResults([]);
                          setQuery("");
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-white/10"
                      >
                        {r.name} <span className="text-xs text-white/40">{[r.region, r.country].filter(Boolean).join(", ")}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <label className="flex items-center gap-2 rounded-xl border border-white/15 bg-black/30 px-3 text-sm">
              <Sprout className="h-4 w-4 shrink-0 text-amber-400" />
              <input
                value={p.crop}
                onChange={(e) => p.onCrop(e.target.value)}
                placeholder="Crop / plant (any)"
                maxLength={60}
                className="w-full bg-transparent py-2.5 text-white placeholder:text-white/35 focus:outline-none"
                aria-label="Crop or plant name"
              />
            </label>

            <label className="rounded-xl border border-white/15 bg-black/30 px-3 py-1.5 text-xs text-white/60">
              Days to harvest: <b className={p.daysToHarvest < 12 ? "text-red-300" : "text-white"}>{p.daysToHarvest}</b>
              <input
                type="range"
                min={0}
                max={120}
                value={p.daysToHarvest}
                onChange={(e) => p.onDays(Number(e.target.value))}
                className="w-full accent-emerald-400"
                aria-label="Days to harvest"
              />
            </label>

            <label className="flex items-center gap-2 rounded-xl border border-white/15 bg-black/30 px-3 text-sm">
              <span className="text-xs text-white/50">Acres</span>
              <input
                type="number"
                min={0.5}
                max={5000}
                step={0.5}
                value={p.acreage}
                onChange={(e) => p.onAcreage(Math.max(0.5, Math.min(5000, Number(e.target.value) || 0.5)))}
                className="w-full bg-transparent py-2.5 text-white focus:outline-none"
                aria-label="Acreage"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-white/40">Demo pins:</span>
            {DEMO_PINS.map((pin) => (
              <button
                key={pin.id}
                type="button"
                onClick={() => p.onLocation(pin, pin.defaultCrop)}
                className={`rounded-full border px-3 py-1 transition ${p.location.name === pin.name ? "border-emerald-400 bg-emerald-400/15 text-emerald-200" : "border-white/15 text-white/70 hover:bg-white/10"}`}
              >
                {pin.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
