"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight, ChevronDown, ShieldCheck } from "lucide-react";
import { ACTS, ACT_COUNT, type Tone } from "@/lib/story";
import GlassHud from "@/components/GlassHud";
import SceneOverlay from "@/components/SceneOverlays";
import Captions from "@/components/Captions";
import ProgressDots from "@/components/ProgressDots";
import ParticleCanvas from "@/components/ParticleCanvas";

gsap.registerPlugin(ScrollTrigger);

/** Slow Ken Burns drift per scene: [fromScale, toScale, x%, y%, seconds]. */
const KEN_BURNS: Array<[number, number, number, number, number]> = [
  [1.05, 1.17, -1.6, 0.8, 20],
  [1.16, 1.06, 1.4, -0.8, 18],
  [1.05, 1.15, 1.2, -0.6, 22],
  [1.14, 1.05, -1.4, 0.6, 19],
  [1.05, 1.16, -1.5, -0.5, 21],
];

const TINT: Record<Tone, string> = {
  neutral: "rgba(0,0,0,0)",
  danger: "radial-gradient(ellipse at 70% 50%, rgba(120,0,0,0.28), rgba(0,0,0,0) 70%)",
  emerald: "radial-gradient(ellipse at 50% 60%, rgba(0,90,60,0.22), rgba(0,0,0,0) 70%)",
  gold: "radial-gradient(ellipse at 80% 20%, rgba(180,100,0,0.2), rgba(0,0,0,0) 70%)",
};

export default function StoryStage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [act, setAct] = useState(0);
  const [ctaVisible, setCtaVisible] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const ctx = gsap.context(() => {
      const fades = gsap.utils.toArray<HTMLElement>(".scene-fade");
      const kbs = gsap.utils.toArray<HTMLElement>(".scene-kb");

      // Continuous Ken Burns, independent of scroll, so no scene is ever static.
      if (!reduceMotion) {
        kbs.forEach((el, i) => {
          const [s0, s1, x, y, dur] = KEN_BURNS[i % KEN_BURNS.length];
          gsap.fromTo(
            el,
            { scale: s0, xPercent: -x / 2, yPercent: -y / 2 },
            {
              scale: s1,
              xPercent: x / 2,
              yPercent: y / 2,
              duration: dur,
              ease: "sine.inOut",
              repeat: -1,
              yoyo: true,
              force3D: true,
            },
          );
        });
      }

      // Scroll-scrubbed cross-dissolves. Timeline length = 5 units (one per act).
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: container,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.8,
          onUpdate: (self) => {
            const p = self.progress;
            const next = Math.min(ACT_COUNT - 1, Math.floor(p * ACT_COUNT));
            setAct((prev) => (prev === next ? prev : next));
            const showCta = p >= 0.9;
            setCtaVisible((prev) => (prev === showCta ? prev : showCta));
          },
        },
      });
      // Outgoing scene fades + settles back while the incoming one fades + settles in.
      fades.forEach((el, i) => {
        if (i === 0) return;
        const at = i - 0.2;
        tl.fromTo(
          el,
          { opacity: 0, scale: 1.06 },
          { opacity: 1, scale: 1, duration: 0.4, ease: "power2.inOut" },
          at,
        );
        tl.to(
          fades[i - 1],
          { opacity: 0, scale: 0.97, duration: 0.4, ease: "power2.inOut" },
          at,
        );
      });
      tl.to({}, { duration: 0.0001 }, ACT_COUNT - 0.0001);
    }, container);

    return () => ctx.revert();
  }, []);

  const goToAct = useCallback((index: number) => {
    const container = containerRef.current;
    if (!container) return;
    const total = container.offsetHeight - window.innerHeight;
    const top = container.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + total * (index / ACT_COUNT + 0.02), behavior: "smooth" });
  }, []);

  const current = ACTS[act];

  return (
    <div ref={containerRef} className="relative h-[500vh] bg-black">
      <div className="sticky top-0 h-screen w-screen overflow-hidden bg-black">
        {/* Scenes */}
        {ACTS.map((a, i) => (
          <div
            key={a.id}
            className="scene-fade absolute inset-0"
            style={{ opacity: i === 0 ? 1 : 0 }}
          >
            <div className="scene-kb absolute inset-0 will-change-transform">
              <div className="absolute left-1/2 top-1/2 h-[max(100vh,56.25vw)] w-[max(100vw,177.78vh)] -translate-x-1/2 -translate-y-1/2">
                <Image
                  src={a.image}
                  alt={a.alt}
                  fill
                  priority={i < 2}
                  sizes="100vw"
                  className="select-none object-fill"
                  draggable={false}
                />
                <SceneOverlay act={i} active={act === i} />
              </div>
            </div>
          </div>
        ))}

        {/* Grade + legibility */}
        <div
          className="pointer-events-none absolute inset-0 z-[5] transition-opacity duration-1000"
          style={{ background: TINT[current.tone] }}
        />
        <div className="pointer-events-none absolute inset-0 z-[6] bg-[linear-gradient(to_bottom,rgba(0,0,0,0.45)_0%,rgba(0,0,0,0)_22%)]" />
        {/* Left text vignette */}
        <div className="pointer-events-none absolute bottom-0 left-0 z-[7] h-[65%] w-full bg-gradient-to-t from-black/75 via-black/30 to-transparent [mask-image:linear-gradient(to_right,black_55%,transparent)] sm:w-[75%]" />

        <ParticleCanvas act={act} />

        {/* Brand */}
        <div className="absolute left-4 top-4 z-30 flex items-center gap-2 rounded-full border border-white/15 bg-black/40 py-1.5 pl-2 pr-4 backdrop-blur-xl sm:left-6 sm:top-6">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-400/20">
            <ShieldCheck className="h-4 w-4 text-emerald-300" />
          </span>
          <span className="text-sm font-semibold tracking-tight">AgriShield AI</span>
        </div>

        <ProgressDots act={act} onSelect={goToAct} />
        <Captions act={act} />
        <GlassHud act={act} />

        {/* Scroll hint */}
        <div
          className={`pointer-events-none absolute bottom-4 left-1/2 z-20 hidden -translate-x-1/2 flex-col items-center gap-1 text-[10px] uppercase tracking-[0.3em] text-white/60 transition-opacity duration-500 sm:flex ${
            act === 0 ? "opacity-100" : "opacity-0"
          }`}
        >
          Scroll
          <ChevronDown className="h-4 w-4 animate-bounce" />
        </div>

        {/* Final CTA */}
        <div
          className={`absolute bottom-[11.5rem] left-1/2 z-40 -translate-x-1/2 transition-all duration-700 sm:bottom-8 sm:left-auto sm:right-6 sm:translate-x-0 ${
            ctaVisible
              ? "translate-y-0 opacity-100"
              : "pointer-events-none translate-y-4 opacity-0"
          }`}
        >
          <Link
            href="/dashboard"
            tabIndex={ctaVisible ? 0 : -1}
            className="group flex animate-ctaGlow items-center gap-3 whitespace-nowrap rounded-full border border-emerald-300/60 bg-emerald-400 px-6 py-3.5 text-sm font-semibold text-black transition-transform hover:scale-[1.04] sm:px-7 sm:text-base"
          >
            Open Live AgriShield Console
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
    </div>
  );
}
