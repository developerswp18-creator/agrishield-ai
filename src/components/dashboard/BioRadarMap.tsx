"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Map as MapIcon, Radar, Wind } from "lucide-react";
import type { PlumeResult } from "@/lib/types";

const LeafletMap = dynamic(() => import("./LeafletMap"), {
  ssr: false,
  loading: () => <div className="flex h-[360px] items-center justify-center text-xs text-white/40">Loading map…</div>,
});

const C = 200;
const R = 170;

const FILL = { 6: "rgba(239,68,68,0.38)", 12: "rgba(245,158,11,0.24)", 24: "rgba(250,204,21,0.12)" } as const;
const STROKE = { 6: "#EF4444", 12: "#F59E0B", 24: "#FACC15" } as const;

interface Props {
  plume: PlumeResult | null;
  farmName: string;
}

export default function BioRadarMap({ plume, farmName }: Props) {
  const [view, setView] = useState<"radar" | "map">("radar");

  const toPx = (lat: number, lon: number): [number, number] => {
    if (!plume) return [C, C];
    const [lat0, lon0] = plume.origin;
    const dx = (lon - lon0) * Math.cos((lat0 * Math.PI) / 180) * 111.32;
    const dy = (lat - lat0) * 110.57;
    return [C + (dx / plume.mapRangeKm) * R, C - (dy / plume.mapRangeKm) * R];
  };

  const alerted = new Set((plume?.horizons ?? []).flatMap((h) => h.alertedVillages.map((v) => v.name)));
  const alerts = plume
    ? plume.villages
        .map((v) => {
          const h = plume.horizons.find((hz) => hz.alertedVillages.some((a) => a.name === v.name));
          const a = h?.alertedVillages.find((x) => x.name === v.name);
          return h && a ? { name: v.name, hours: h.hours, eta: a.etaHours, km: a.distanceKm } : null;
        })
        .filter((x): x is { name: string; hours: 6 | 12 | 24; eta: number; km: number } => x !== null)
        .sort((a, b) => a.eta - b.eta)
    : [];

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl">
      <header className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
        <Wind className="h-4 w-4 text-amber-400" />
        <h2 className="text-sm font-semibold tracking-wide">Wind-Plume Bio-Radar</h2>
        <div className="ml-auto flex overflow-hidden rounded-full border border-white/15 text-xs">
          <button type="button" onClick={() => setView("radar")} className={`flex items-center gap-1 px-3 py-1.5 ${view === "radar" ? "bg-white/15 text-white" : "text-white/60"}`}>
            <Radar className="h-3.5 w-3.5" /> Radar
          </button>
          <button type="button" onClick={() => setView("map")} className={`flex items-center gap-1 px-3 py-1.5 ${view === "map" ? "bg-white/15 text-white" : "text-white/60"}`}>
            <MapIcon className="h-3.5 w-3.5" /> Live map
          </button>
        </div>
      </header>

      <div className="grid gap-4 p-4 lg:grid-cols-[1fr_220px]">
        <div className="overflow-hidden rounded-xl bg-[#070B09]">
          {!plume ? (
            <div className="flex h-[360px] items-center justify-center text-xs text-white/40">Waiting for live wind data…</div>
          ) : view === "map" ? (
            <LeafletMap plume={plume} farmName={farmName} />
          ) : (
            <svg viewBox="0 0 400 400" className="mx-auto block h-auto max-h-[420px] w-full" role="img" aria-label="Wind plume radar">
              <defs>
                <clipPath id="radar-clip">
                  <circle cx={C} cy={C} r={R} />
                </clipPath>
                <radialGradient id="radar-bg">
                  <stop offset="0%" stopColor="#0d1a14" />
                  <stop offset="100%" stopColor="#070B09" />
                </radialGradient>
              </defs>
              <circle cx={C} cy={C} r={R} fill="url(#radar-bg)" />
              {[1 / 3, 2 / 3, 1].map((f) => (
                <g key={f}>
                  <circle cx={C} cy={C} r={R * f} fill="none" stroke="rgba(255,255,255,0.1)" strokeDasharray="3 4" />
                  <text x={C + 4} y={C - R * f + 11} fontSize="8" fill="rgba(255,255,255,0.35)">
                    {Math.round(plume.mapRangeKm * f)} km
                  </text>
                </g>
              ))}
              <line x1={C - R} y1={C} x2={C + R} y2={C} stroke="rgba(255,255,255,0.06)" />
              <line x1={C} y1={C - R} x2={C} y2={C + R} stroke="rgba(255,255,255,0.06)" />
              <text x={C - 3} y={C - R - 6} fontSize="10" fill="#fff">N</text>

              <g clipPath="url(#radar-clip)">
                {[...plume.horizons].reverse().map((h) => (
                  <polygon
                    key={h.hours}
                    points={h.polygon.map(([la, lo]) => toPx(la, lo).join(",")).join(" ")}
                    fill={FILL[h.hours]}
                    stroke={STROKE[h.hours]}
                    strokeWidth={1.2}
                  />
                ))}
              </g>

              {plume.villages.map((v) => {
                const [x, y] = toPx(v.latitude, v.longitude);
                const hot = alerted.has(v.name);
                return (
                  <g key={v.name}>
                    {hot && (
                      <circle cx={x} cy={y} r={5} fill="none" stroke="#EF4444" strokeWidth={1.5}>
                        <animate attributeName="r" values="5;14" dur="1.8s" repeatCount="indefinite" />
                        <animate attributeName="opacity" values="0.9;0" dur="1.8s" repeatCount="indefinite" />
                      </circle>
                    )}
                    <circle cx={x} cy={y} r={hot ? 4 : 3} fill={hot ? "#EF4444" : "#94A3B8"} />
                    <text x={x + 6} y={y + 3} fontSize="8" fill={hot ? "#fca5a5" : "rgba(255,255,255,0.45)"}>
                      {v.name}
                    </text>
                  </g>
                );
              })}

              <circle cx={C} cy={C} r={7} fill="#10B981" />
              <circle cx={C} cy={C} r={7} fill="none" stroke="#10B981" strokeWidth={2}>
                <animate attributeName="r" values="7;18" dur="2s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.8;0" dur="2s" repeatCount="indefinite" />
              </circle>
              <text x={C + 10} y={C + 14} fontSize="9" fill="#6ee7b7">{farmName}</text>
            </svg>
          )}
        </div>

        <div className="space-y-3 text-xs">
          <div className="space-y-1">
            {([6, 12, 24] as const).map((h) => (
              <p key={h} className="flex items-center gap-2 text-white/70">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: STROKE[h] }} />
                {h}h cone {plume ? `· ${plume.horizons.find((x) => x.hours === h)?.reachKm.toFixed(0)} km` : ""}
              </p>
            ))}
          </div>
          {plume && (
            <p className="text-white/50">
              Downwind bearing <b className="text-white">{Math.round(plume.downwindBearingDeg)}°</b> · wind {plume.windSpeedKmh.toFixed(1)} km/h
            </p>
          )}
          <div>
            <p className="mb-1 text-[10px] uppercase tracking-widest text-red-300">Village alerts</p>
            {alerts.length === 0 ? (
              <p className="text-white/40">No settlements inside the danger cone.</p>
            ) : (
              <ul className="space-y-1">
                {alerts.map((a) => (
                  <li key={a.name} className="rounded-md border border-red-500/30 bg-red-500/10 px-2 py-1 text-red-200">
                    {a.name}: ETA {a.eta.toFixed(1)}h ({a.km.toFixed(0)} km) · {a.hours}h cone
                  </li>
                ))}
              </ul>
            )}
          </div>
          {plume && <p className="text-[10px] leading-snug text-white/30">{plume.note}</p>}
        </div>
      </div>
    </section>
  );
}
