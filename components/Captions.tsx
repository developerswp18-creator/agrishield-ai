"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ACTS } from "@/lib/story";

export default function Captions({ act }: { act: number }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>(".caption").forEach((el, i) => {
        const on = i === act;
        gsap.to(el, {
          autoAlpha: on ? 1 : 0,
          y: on ? 0 : -12,
          duration: on ? 0.8 : 0.35,
          delay: on ? 0.25 : 0,
          ease: on ? "power3.out" : "power2.in",
          overwrite: true,
        });
      });
    }, root);
    return () => ctx.kill();
  }, [act]);

  return (
    <div
      ref={rootRef}
      className="pointer-events-none absolute left-14 right-4 top-20 z-20 sm:bottom-10 sm:left-20 sm:right-auto sm:top-auto sm:max-w-md lg:max-w-xl"
    >
      <div className="relative min-h-[8rem]">
        {ACTS.map((a, i) => (
          <div
            key={a.id}
            className="caption absolute bottom-0 left-0 w-full sm:bottom-0"
            style={{ opacity: 0, visibility: "hidden", transform: i === 0 ? undefined : "translateY(12px)" }}
          >
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.28em] text-white/70 sm:text-xs">
              {a.kicker}
            </p>
            <h2 className="text-2xl font-semibold leading-tight tracking-tight text-white drop-shadow-[0_2px_18px_rgba(0,0,0,0.65)] sm:text-4xl lg:text-5xl">
              {a.title}
            </h2>
            <p className="mt-2 text-sm italic text-amber-200/90 drop-shadow-[0_2px_12px_rgba(0,0,0,0.7)] sm:text-lg">
              {a.urdu}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
