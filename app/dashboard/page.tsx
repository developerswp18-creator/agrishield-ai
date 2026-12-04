import Link from "next/link";
import { ArrowLeft, Satellite } from "lucide-react";

export const metadata = { title: "Live Console | AgriShield AI" };

export default function DashboardPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-[#050805] px-6 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-400/30 bg-emerald-400/10">
        <Satellite className="h-8 w-8 text-emerald-300" />
      </div>
      <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
        AgriShield Live Console
      </h1>
      <p className="max-w-md text-white/60">
        Phase 2 placeholder. Live field telemetry, the advisor agent and guardrail
        audit log will appear here.
      </p>
      <Link
        href="/"
        className="inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-2.5 text-sm text-white/80 transition hover:bg-white/10"
      >
        <ArrowLeft className="h-4 w-4" /> Back to the story
      </Link>
    </main>
  );
}
