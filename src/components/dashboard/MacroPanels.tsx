"use client";

import { CloudLightning, Flame, Snowflake, Store, Truck, TriangleAlert } from "lucide-react";
import type { InsuranceResult, MandiResult } from "@/lib/types";

const pkr = (n: number) => `Rs. ${Math.round(n).toLocaleString("en-US")}`;

export function MandiPanel({ mandi }: { mandi: MandiResult | null }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl">
      <header className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
        <Store className="h-4 w-4 text-amber-400" />
        <h2 className="text-sm font-semibold tracking-wide">Mandi Balancer &amp; Truck Pooling</h2>
      </header>
      {!mandi ? (
        <p className="p-4 text-xs text-white/40">Calculating…</p>
      ) : (
        <div className="space-y-3 p-4 text-xs">
          <p className="text-white/50">
            {mandi.crop} · {mandi.acreage} acre → <b className="text-white">{mandi.totalMann} mann</b> expected
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left">
              <thead className="text-[10px] uppercase tracking-widest text-white/40">
                <tr>
                  <th className="py-1">Mandi</th>
                  <th>km</th>
                  <th>Rs/mann</th>
                  <th>Net solo</th>
                  <th>Net pooled</th>
                </tr>
              </thead>
              <tbody>
                {mandi.options.map((o) => (
                  <tr key={o.name} className={`border-t border-white/5 ${o.name === mandi.best ? "text-emerald-300" : "text-white/80"}`}>
                    <td className="py-1.5">
                      {o.name}
                      {o.name === mandi.best && <span className="ml-1 rounded bg-emerald-400/20 px-1 text-[9px]">BEST</span>}
                      {o.oversupply && <span className="ml-1 rounded bg-red-500/20 px-1 text-[9px] text-red-300">GLUT</span>}
                    </td>
                    <td>{o.distanceKm}</td>
                    <td>{o.pricePerMann.toLocaleString("en-US")}</td>
                    <td>{pkr(o.netSoloPkr)}</td>
                    <td className="font-semibold">{pkr(o.netPooledPkr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-sky-400/30 bg-sky-400/10 p-2 text-sky-200">
            <Truck className="h-4 w-4 shrink-0" />
            Shared-truck pooling saves <b>{pkr(mandi.poolingSavingsPkr)}</b> at {mandi.best}.
          </div>
          <div
            className={`flex gap-2 rounded-lg border p-2 ${
              mandi.crashRisk.risk ? "border-red-500/40 bg-red-500/10 text-red-200" : "border-white/10 text-white/60"
            }`}
          >
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p>{mandi.crashRisk.message}</p>
              {mandi.crashRisk.risk && (
                <p className="mt-1 text-white/70">
                  Cold storage (4 weeks) net: <b>{pkr(mandi.crashRisk.coldStorageNetPkr)}</b>
                  {mandi.crashRisk.alternateCity && <> · alternate city: <b>{mandi.crashRisk.alternateCity}</b></>}
                </p>
              )}
            </div>
          </div>
          <p className="text-[10px] text-white/30">{mandi.note}</p>
        </div>
      )}
    </section>
  );
}

export function InsurancePanel({
  insurance,
  onSimulate,
  simulating,
}: {
  insurance: InsuranceResult | null;
  onSimulate: (kind: "heatwave" | "flood" | undefined) => void;
  simulating: "heatwave" | "flood" | undefined;
}) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl">
      <header className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
        <CloudLightning className="h-4 w-4 text-sky-300" />
        <h2 className="text-sm font-semibold tracking-wide">Parametric Climate Auto-Insurance</h2>
      </header>
      {!insurance ? (
        <p className="p-4 text-xs text-white/40">Checking live thresholds…</p>
      ) : (
        <div className="space-y-3 p-4 text-xs">
          <ul className="space-y-1.5">
            {insurance.checks.map((c) => (
              <li key={c.name} className={`flex items-center justify-between rounded-lg border px-3 py-2 ${c.hit ? "border-red-500/40 bg-red-500/10 text-red-200" : "border-white/10 text-white/70"}`}>
                <span>{c.name} <span className="text-white/40">({c.threshold})</span></span>
                <span>{c.observed}</span>
              </li>
            ))}
          </ul>
          {insurance.triggered ? (
            <div className="rounded-xl border border-emerald-400/50 bg-emerald-400/10 p-3 text-emerald-200">
              <p className="text-sm font-bold">Trigger: {insurance.trigger}</p>
              <p>
                Seed Recovery Micro-Grant <b>{pkr(insurance.grantPkr)}</b> auto-approved. No paperwork.
              </p>
              <p className="font-mono text-[10px] text-emerald-300/70">{insurance.referenceId}</p>
            </div>
          ) : (
            <p className="text-white/50">No trigger today. Thresholds are monitored against live Open-Meteo data.</p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => onSimulate(simulating === "heatwave" ? undefined : "heatwave")} className={`flex flex-1 items-center justify-center gap-1 rounded-lg border px-2 py-1.5 ${simulating === "heatwave" ? "border-amber-400 bg-amber-400/20 text-amber-200" : "border-white/15 text-white/70 hover:bg-white/10"}`}>
              <Flame className="h-3.5 w-3.5" /> Simulate heatwave
            </button>
            <button type="button" onClick={() => onSimulate(simulating === "flood" ? undefined : "flood")} className={`flex flex-1 items-center justify-center gap-1 rounded-lg border px-2 py-1.5 ${simulating === "flood" ? "border-sky-400 bg-sky-400/20 text-sky-200" : "border-white/15 text-white/70 hover:bg-white/10"}`}>
              <Snowflake className="h-3.5 w-3.5" /> Simulate flood
            </button>
          </div>
          <p className="text-[10px] text-white/30">{insurance.note}</p>
        </div>
      )}
    </section>
  );
}
