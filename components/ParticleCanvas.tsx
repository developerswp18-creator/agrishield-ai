"use client";

import { useEffect, useRef } from "react";

type Kind = "mote" | "rain" | "scan" | "flare";

const KIND_BY_ACT: Kind[] = ["mote", "rain", "scan", "flare", "flare"];
const TARGET: Record<Kind, number> = { mote: 70, rain: 150, scan: 60, flare: 60 };

interface Particle {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number;
  age: number;
  life: number;
  fade: number;
  phase: number;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function spawn(kind: Kind, w: number, h: number, scatter: boolean): Particle {
  const base = { kind, age: 0, fade: 1, phase: Math.random() * Math.PI * 2, a: 1 };
  switch (kind) {
    case "mote":
      return { ...base, x: rand(0, w), y: rand(0, h), vx: rand(4, 14), vy: rand(-12, -3), r: rand(1, 3.2), life: rand(8, 14), a: rand(0.35, 0.85) };
    case "rain":
      return { ...base, x: rand(0, w + 300), y: scatter ? rand(0, h) : -30, vx: -rand(180, 260), vy: rand(700, 1100), r: rand(14, 34), life: 10, a: rand(0.18, 0.4) };
    case "scan":
      return { ...base, x: rand(0, w), y: scatter ? rand(0, h) : h + 10, vx: rand(-8, 8), vy: -rand(25, 70), r: rand(1, 2.6), life: rand(6, 11), a: rand(0.4, 0.9) };
    case "flare":
      return { ...base, x: rand(0, w), y: scatter ? rand(0, h) : h + 10, vx: rand(8, 22), vy: -rand(8, 26), r: rand(1.2, 4), life: rand(8, 15), a: rand(0.3, 0.8) };
  }
}

export default function ParticleCanvas({ act }: { act: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const actRef = useRef(act);

  useEffect(() => {
    actRef.current = act;
  }, [act]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let w = 0;
    let h = 0;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };
    resize();
    window.addEventListener("resize", resize);

    const particles: Particle[] = [];
    let flare = 0;
    let wave = 0;
    let time = 0;
    let last = performance.now();
    let raf = 0;

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      time += dt;

      const kind = KIND_BY_ACT[actRef.current] ?? "mote";
      const counts: Record<Kind, number> = { mote: 0, rain: 0, scan: 0, flare: 0 };
      for (const p of particles) if (p.kind === kind && p.fade >= 1) counts[kind]++;

      const need = TARGET[kind] - counts[kind];
      const n = Math.min(need, 6);
      for (let i = 0; i < n; i++) particles.push(spawn(kind, w, h, need > TARGET[kind] * 0.5));

      flare += ((kind === "flare" ? 1 : 0) - flare) * Math.min(1, dt * 1.6);
      wave += ((kind === "scan" ? 1 : 0) - wave) * Math.min(1, dt * 2);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // golden flare
      if (flare > 0.01) {
        const pulse = 0.85 + Math.sin(time * 0.9) * 0.15;
        const g = ctx.createRadialGradient(w * 0.78, h * 0.22, 0, w * 0.78, h * 0.22, Math.max(w, h) * 0.55);
        g.addColorStop(0, `rgba(255,205,110,${0.4 * flare * pulse})`);
        g.addColorStop(0.35, `rgba(255,160,60,${0.14 * flare * pulse})`);
        g.addColorStop(1, "rgba(255,140,40,0)");
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }

      // emerald scan wave
      if (wave > 0.01) {
        const t = (time % 3.6) / 3.6;
        const x = -w * 0.2 + t * w * 1.4;
        const bandW = w * 0.22;
        const g = ctx.createLinearGradient(x - bandW, 0, x + bandW, 0);
        g.addColorStop(0, "rgba(52,245,164,0)");
        g.addColorStop(0.5, `rgba(52,245,164,${0.2 * wave})`);
        g.addColorStop(1, "rgba(52,245,164,0)");
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = g;
        ctx.fillRect(x - bandW, 0, bandW * 2, h);
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind !== kind) p.fade -= dt * 2.2;

        const dead =
          p.fade <= 0 ||
          (p.kind === "rain" ? p.y > h + 40 : p.age > p.life || p.y < -20 || p.x > w + 20);
        if (dead) {
          particles.splice(i, 1);
          continue;
        }

        const edge = p.kind === "rain" ? 1 : Math.min(1, p.age / 1.2, (p.life - p.age) / 1.2);
        const twinkle = p.kind === "rain" ? 1 : 0.7 + Math.sin(time * 2 + p.phase) * 0.3;
        const alpha = Math.max(0, p.a * edge * twinkle * Math.max(0, p.fade));

        if (p.kind === "rain") {
          ctx.globalCompositeOperation = "source-over";
          ctx.strokeStyle = `rgba(205,225,255,${alpha})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.03 * (p.r / 20), p.y - p.vy * 0.03 * (p.r / 20));
          ctx.stroke();
        } else {
          const rgb =
            p.kind === "scan" ? "52,245,164" : p.kind === "flare" ? "255,196,96" : "255,236,180";
          ctx.globalCompositeOperation = "lighter";
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
          g.addColorStop(0, `rgba(${rgb},${alpha})`);
          g.addColorStop(1, `rgba(${rgb},0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalCompositeOperation = "source-over";

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none absolute inset-0 z-10 h-full w-full"
    />
  );
}
