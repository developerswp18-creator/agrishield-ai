"use client";

import { ShieldAlert, ShieldCheck } from "lucide-react";
import type { AuditRecord } from "@/lib/types";

export default function AuditBanner({ audit, compact = false }: { audit: AuditRecord; compact?: boolean }) {
  const blocked = audit.decision === "BLOCKED";
  const reasons = [
    ...audit.layer1.violations.map((v) => v.message),
    ...audit.layer2.findings.filter((f) => f.severity === "block").map((f) => f.message),
  ];
  const warns = audit.layer2.findings.filter((f) => f.severity === "warn");
  return (
    <div
      className={`rounded-xl border p-3 ${
        blocked
          ? "border-red-500/50 bg-red-500/10 shadow-[0_0_30px_rgba(239,68,68,0.25)]"
          : "border-emerald-400/40 bg-emerald-500/10 shadow-[0_0_30px_rgba(16,185,129,0.2)]"
      }`}
    >
      <div className="flex items-center gap-2">
        {blocked ? (
          <ShieldAlert className="h-5 w-5 shrink-0 text-red-400" />
        ) : (
          <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-400" />
        )}
        <span className={`text-sm font-bold tracking-wide ${blocked ? "text-red-300" : "text-emerald-300"}`}>
          GUARDRAIL: {audit.decision}
        </span>
        <span className="ml-auto font-mono text-[10px] text-white/40">{audit.id}</span>
      </div>
      {!compact && (
        <div className="mt-2 space-y-1 text-xs text-white/75">
          {blocked && reasons.map((r) => <p key={r}>• {r}</p>)}
          {warns.map((w) => (
            <p key={w.message} className="text-amber-300">
              ⚠ {w.message}
            </p>
          ))}
          <p className="pt-1 text-white/90">
            <span className="text-white/45">{blocked ? "Safe alternative: " : "Cleared: "}</span>
            {audit.approvedAction}
          </p>
          <p className="font-mono text-[10px] text-white/40">
            {audit.citation.code} · sha256 {audit.hash.slice(0, 16)}…
          </p>
        </div>
      )}
    </div>
  );
}
