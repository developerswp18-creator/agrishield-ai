"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ArrowRight, ShieldAlert, ShieldCheck, Activity } from "lucide-react";
import { ACTS, type Tone } from "@/lib/story";

const TONE_TEXT: Record<Tone, string> = {
  neutral: "text-white",
  danger: "text-red-300",
  emerald: "text-emerald-300",
  gold: "text-amber-300",
};

const PANEL_GLOW: Record<Tone, string> = {
  neutral: "border-white/15 shadow-[0_10px_50px_rgba(0,0,0,0.5)]",
  danger: "shadow-[0_0_60px_rgba(239,68,68,0.35),0_10px_50px_rgba(0,0,0,0.5)] border-red-400/30",
  emerald: "shadow-[0_0_60px_rgba(52,245,164,0.35),0_10px_50px_rgba(0,0,0,0.5)] border-emerald-300/30",
  gold: "shadow-[0_0_60px_rgba(251,191,36,0.25),0_10px_50px_rgba(0,0,0,0.5)] border-amber-300/25",
};

/** Counts the first number in `value` up from zero while keeping the rest of the text. */
function Readout({ value, className }: { value: string; className: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const match = value.match(/\d[\d,]*(?:\.\d+)?/);
    if (!match || match.index === undefined) {
      el.textContent = value;
      return;
    }
    const target = parseFloat(match[0].replace(/,/g, ""));
    const decimals = match[0].includes(".") ? match[0].split(".")[1].length : 0;
    const useCommas = match[0].includes(",");
    const prefix = value.slice(0, match.index);
    const suffix = value.slice(match.index + match[0].length);
    const counter = { n: 0 };
    const tween = gsap.to(counter, {
      n: target,
      duration: 1.3,
      delay: 0.25,
      ease: "power3.out",
      onUpdate: () => {
        const num = counter.n.toFixed(decimals);
        const shown = useCommas
          ? Number(num).toLocaleString("en-US", {
              minimumFractionDigits: decimals,
              maximumFractionDigits: decimals,
            })
          : num;
        el.textContent = `${prefix}${shown}${suffix}`;
      },
      onComplete: () => {
        el.textContent = value;
      },
    });
    el.textContent = `${prefix}0${suffix}`;
    return () => {
      tween.kill();
    };
  }, [value]);

  return <span ref={ref} className={className} />;
}

export default function GlassHud({ act }: { act: number }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const data = ACTS[act];

  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".hud-row",
        { opacity: 0, y: 14, filter: "blur(6px)" },
        {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
          duration: 0.7,
          stagger: 0.14,
          ease: "power3.out",
          clearProps: "opacity,transform,filter",
        },
      );
      gsap.fromTo(
        ".hud-head",
        { opacity: 0 },
        { opacity: 1, duration: 0.5, ease: "power2.out" },
      );
    }, body);
    return () => ctx.revert();
  }, [act]);

  const isGuardrail = act === 2;

  return (
    <aside
      aria-live="polite"
      className={`pointer-events-none absolute inset-x-3 bottom-3 z-40 rounded-2xl border bg-black/45 p-4 backdrop-blur-xl transition-[box-shadow,border-color] duration-1000 ease-in-out sm:inset-x-auto sm:bottom-auto sm:right-6 sm:top-1/2 sm:w-[340px] sm:-translate-y-1/2 sm:p-5 ${PANEL_GLOW[data.tone]}`}
    >
      <div ref={bodyRef} key={act}>
        <div className="hud-head mb-3 flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.22em] text-white/55 sm:text-[11px]">
          <span className="flex items-center gap-2">
            <Activity
              className={`h-3.5 w-3.5 ${
                data.tone === "danger"
                  ? "animate-pulse text-red-400"
                  : data.tone === "emerald"
                    ? "animate-pulse text-emerald-300"
                    : "text-white/70"
              }`}
            />
            {data.hudTitle}
          </span>
          <span>{act + 1}/{ACTS.length}</span>
        </div>

        <ul className="space-y-2.5">
          {data.rows.map((row, i) => {
            const tone = row.tone ?? "neutral";
            const showArrow = isGuardrail && i >= 2;
            return (
              <li key={row.label} className="hud-row">
                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-white/45 sm:text-[11px]">
                  {showArrow && <ArrowRight className="h-3 w-3 text-white/40" />}
                  {isGuardrail && i === 2 && <ShieldAlert className="h-3 w-3 text-red-300" />}
                  {isGuardrail && i === 3 && <ShieldCheck className="h-3 w-3 text-emerald-300" />}
                  {row.label}
                </div>
                <Readout
                  value={row.value}
                  className={`block text-[15px] font-semibold leading-snug tabular-nums sm:text-lg ${TONE_TEXT[tone]}`}
                />
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
