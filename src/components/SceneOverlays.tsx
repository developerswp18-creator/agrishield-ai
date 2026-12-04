"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { MapPin, Navigation, ScanLine } from "lucide-react";

/**
 * Overlays live inside each scene's "cover box" (same aspect as the image),
 * so percentage coordinates stay locked to the artwork, including during
 * Ken Burns motion and on any viewport size.
 */

interface SceneOverlayProps {
  act: number;
  active: boolean;
}

const RUST_BOXES = [
  { x: 2, y: 31, w: 38, h: 57, label: "Leaf Rust: 92% Confidence" },
  { x: 45, y: 53, w: 17, h: 47, label: "Leaf Rust: 88% Confidence" },
  { x: 63, y: 52, w: 20, h: 48, label: "Leaf Rust: 85% Confidence" },
];

const PHONE = { x: 55, y: 58 };

function useOverlayAnimation(
  active: boolean,
  build: (root: HTMLDivElement) => void,
) {
  const rootRef = useRef<HTMLDivElement>(null);
  const buildRef = useRef(build);

  useEffect(() => {
    buildRef.current = build;
  });

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (!active) {
      gsap.to(root, { opacity: 0, duration: 0.4, overwrite: true });
      return;
    }
    const ctx = gsap.context(() => buildRef.current(root), root);
    return () => {
      ctx.kill();
      gsap.to(root, { opacity: 0, duration: 0.4, overwrite: true });
    };
  }, [active]);

  return rootRef;
}

function RustDetection({ active }: { active: boolean }) {
  const rootRef = useOverlayAnimation(active, (root) => {
    gsap.set(root, { opacity: 1 });
    gsap.fromTo(
      ".bb",
      { opacity: 0, scale: 1.14 },
      {
        opacity: 1,
        scale: 1,
        duration: 0.7,
        stagger: 0.28,
        delay: 0.35,
        ease: "power3.out",
      },
    );
    gsap.fromTo(
      ".bb-label",
      { opacity: 0, y: 6 },
      { opacity: 1, y: 0, duration: 0.5, stagger: 0.28, delay: 0.8 },
    );
    gsap.fromTo(
      ".bb-scan",
      { top: "0%" },
      {
        top: "100%",
        duration: 1.9,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
        stagger: 0.3,
      },
    );
    gsap.to(".bb-box", {
      boxShadow: "0 0 28px 2px rgba(255,70,70,0.55), inset 0 0 22px rgba(255,70,70,0.18)",
      duration: 1.1,
      repeat: -1,
      yoyo: true,
      ease: "sine.inOut",
      stagger: 0.2,
    });
  });

  return (
    <div
      ref={rootRef}
      className="pointer-events-none absolute inset-0"
      style={{ opacity: 0 }}
      aria-hidden
    >
      {RUST_BOXES.map((b) => (
        <div
          key={b.label}
          className="bb absolute"
          style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%` }}
        >
          <div className="bb-box absolute inset-0 overflow-hidden rounded-md border border-red-400/80 bg-red-500/[0.07]">
            <div className="bb-scan absolute left-0 right-0 h-px bg-gradient-to-r from-transparent via-red-300 to-transparent" />
          </div>
          {/* corner brackets */}
          <span className="absolute -left-0.5 -top-0.5 h-3 w-3 border-l-2 border-t-2 border-red-300" />
          <span className="absolute -right-0.5 -top-0.5 h-3 w-3 border-r-2 border-t-2 border-red-300" />
          <span className="absolute -bottom-0.5 -left-0.5 h-3 w-3 border-b-2 border-l-2 border-red-300" />
          <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 border-b-2 border-r-2 border-red-300" />
          <div className="bb-label absolute -top-7 left-0 whitespace-nowrap rounded-md bg-red-600/90 px-2 py-1 text-[10px] font-semibold tracking-wide text-white shadow-lg sm:text-xs">
            {b.label}
          </div>
        </div>
      ))}
    </div>
  );
}

function PhoneScan({ active }: { active: boolean }) {
  const rootRef = useOverlayAnimation(active, (root) => {
    gsap.set(root, { opacity: 1 });
    gsap.fromTo(
      ".ring",
      { scale: 0.2, opacity: 0.9 },
      {
        scale: 11,
        opacity: 0,
        duration: 3,
        repeat: -1,
        stagger: 0.75,
        ease: "power2.out",
      },
    );
    gsap.fromTo(
      ".scan-core",
      { scale: 0.8, opacity: 0.6 },
      { scale: 1.3, opacity: 1, duration: 0.9, repeat: -1, yoyo: true, ease: "sine.inOut" },
    );
    gsap.fromTo(
      ".scan-chip",
      { opacity: 0, x: -10 },
      { opacity: 1, x: 0, duration: 0.7, delay: 0.5, ease: "power3.out" },
    );
  });

  return (
    <div
      ref={rootRef}
      className="pointer-events-none absolute inset-0"
      style={{ opacity: 0 }}
      aria-hidden
    >
      <div
        className="absolute"
        style={{ left: `${PHONE.x}%`, top: `${PHONE.y}%` }}
      >
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="ring absolute left-0 top-0 aspect-square w-[5vmin] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-emerald-300/80 bg-emerald-400/[0.06] shadow-[0_0_30px_rgba(52,245,164,0.5)]"
          />
        ))}
        <div className="scan-core absolute left-0 top-0 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-300 shadow-[0_0_18px_6px_rgba(52,245,164,0.8)]" />
        <div className="scan-chip absolute left-6 top-4 flex items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-300/40 bg-black/55 px-3 py-1 text-[10px] font-medium text-emerald-200 backdrop-blur-md sm:text-xs">
          <ScanLine className="h-3.5 w-3.5" />
          Scanning field · Zone A-4
        </div>
      </div>
    </div>
  );
}

function RoutePill({ active }: { active: boolean }) {
  const rootRef = useOverlayAnimation(active, (root) => {
    gsap.set(root, { opacity: 1 });
    gsap.fromTo(
      ".pill",
      { opacity: 0, y: 24, scale: 0.92 },
      { opacity: 1, y: 0, scale: 1, duration: 0.9, delay: 0.5, ease: "power3.out" },
    );
    gsap.fromTo(
      ".pill-line",
      { scaleY: 0 },
      { scaleY: 1, duration: 0.6, delay: 0.9, ease: "power2.out", transformOrigin: "top center" },
    );
    gsap.to(".pill-float", {
      y: -7,
      duration: 2.2,
      repeat: -1,
      yoyo: true,
      ease: "sine.inOut",
    });
    gsap.fromTo(
      ".pill-dot",
      { scale: 1, opacity: 0.9 },
      { scale: 3, opacity: 0, duration: 1.6, repeat: -1, ease: "power1.out" },
    );
  });

  return (
    <div
      ref={rootRef}
      className="pointer-events-none absolute inset-0"
      style={{ opacity: 0 }}
      aria-hidden
    >
      <div className="absolute left-[52%] top-[9%] -translate-x-1/2">
        <div className="pill-float flex flex-col items-center">
          <div className="pill flex items-center gap-2 whitespace-nowrap rounded-full border border-white/20 bg-black/55 px-3.5 py-2 text-[10px] font-medium text-white shadow-[0_8px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl sm:text-sm">
            <Navigation className="h-3.5 w-3.5 text-amber-300 sm:h-4 sm:w-4" />
            <span>
              Route: Lahore Grain Mandi
              <span className="mx-2 text-white/40">|</span>
              <span className="text-amber-300">Optimal Price Window</span>
            </span>
          </div>
          <div className="pill-line h-[7vmin] w-px bg-gradient-to-b from-amber-300/80 to-transparent" />
          <div className="relative -mt-0.5 flex h-3 w-3 items-center justify-center">
            <span className="pill-dot absolute h-3 w-3 rounded-full bg-amber-300/70" />
            <MapPin className="relative h-4 w-4 text-amber-300" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SceneOverlay({ act, active }: SceneOverlayProps) {
  if (act === 1) return <RustDetection active={active} />;
  if (act === 2) return <PhoneScan active={active} />;
  if (act === 4) return <RoutePill active={active} />;
  return null;
}
