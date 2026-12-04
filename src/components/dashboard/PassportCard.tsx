"use client";

import { useState } from "react";
import { BadgeCheck, Loader2, ShieldQuestion, Stamp } from "lucide-react";
import type { AuditRecord, PassportResult } from "@/lib/types";
import { buildPassportRemote } from "./client";
import HashGlyph from "./HashGlyph";

interface Props {
  chain: AuditRecord[];
  farm: string;
  crop: string;
}

export default function PassportCard({ chain, farm, crop }: Props) {
  const [passport, setPassport] = useState<PassportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tampered, setTampered] = useState(false);

  async function generate(tamper: boolean) {
    setBusy(true);
    setError(null);
    setTampered(tamper);
    try {
      // Tamper test edits one decision client-side; the server's hash recomputation must catch it.
      const payload = tamper && chain.length
        ? chain.map((r, i) => (i === 0 ? { ...r, decision: r.decision === "APPROVED" ? ("BLOCKED" as const) : ("APPROVED" as const) } : r))
        : chain;
      setPassport(await buildPassportRemote({ chain: payload, farmer: "Registered Kisan", farm, crop }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Passport failed");
    } finally {
      setBusy(false);
    }
  }

  const score = passport?.agriTrustScore ?? 0;
  const pct = score / 850;
  const circ = 2 * Math.PI * 42;

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl">
      <header className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
        <Stamp className="h-4 w-4 text-emerald-400" />
        <h2 className="text-sm font-semibold tracking-wide">Safe-Harvest Export Passport &amp; Agri-Trust</h2>
      </header>
      <div className="space-y-3 p-4 text-xs">
        <p className="text-white/50">
          Audit chain: <b className="text-white">{chain.length}</b> signed decision{chain.length === 1 ? "" : "s"} this session. Run a scan or red-team test first.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy || chain.length === 0} onClick={() => void generate(false)} className="flex items-center gap-2 rounded-lg bg-emerald-500 px-3 py-2 font-semibold text-black disabled:opacity-40">
            {busy && !tampered ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />}
            Generate passport
          </button>
          <button type="button" disabled={busy || chain.length === 0} onClick={() => void generate(true)} className="flex items-center gap-2 rounded-lg border border-red-400/40 px-3 py-2 text-red-200 hover:bg-red-500/10 disabled:opacity-40">
            <ShieldQuestion className="h-4 w-4" /> Tamper test
          </button>
        </div>
        {error && <p className="text-red-300">{error}</p>}

        {passport && (
          <div className="rounded-xl border border-white/15 bg-gradient-to-br from-emerald-500/10 via-black/30 to-amber-500/10 p-4">
            <div className="flex items-center gap-4">
              <div className="relative h-24 w-24 shrink-0">
                <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                  <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="8" />
                  <circle
                    cx="50" cy="50" r="42" fill="none"
                    stroke={passport.chainValid ? "#10B981" : "#EF4444"}
                    strokeWidth="8" strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={circ * (1 - pct)}
                    style={{ transition: "stroke-dashoffset 1s ease" }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xl font-bold">{score}</span>
                  <span className="text-[9px] text-white/40">/ 850</span>
                </div>
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="font-mono text-sm font-bold text-emerald-300">{passport.passportId}</p>
                <p className="text-white/70">{passport.farm} · {passport.crop}</p>
                <p className={passport.chainValid ? "text-emerald-300" : "font-bold text-red-400"}>
                  {passport.chainValid ? "✔ Audit chain verified" : "✖ CHAIN TAMPERED: passport invalid"}
                </p>
                <p className="text-white/40">Agri-Trust Credit Score</p>
              </div>
              <HashGlyph hash={passport.passportHash} />
            </div>
            <p className="mt-3 break-all font-mono text-[10px] text-white/40">passport sha256 {passport.passportHash}</p>
            <p className="break-all font-mono text-[10px] text-white/40">chain head {passport.chainHead}</p>
            <ul className="mt-2 space-y-0.5 text-[11px] text-white/60">
              {passport.scoreBreakdown.map((b) => (
                <li key={b.label} className="flex justify-between">
                  <span>{b.label}</span>
                  <span className={b.delta < 0 ? "text-red-300" : "text-emerald-300"}>{b.delta > 0 ? "+" : ""}{b.delta}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
