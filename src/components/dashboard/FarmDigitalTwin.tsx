"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Droplets, Pause, Play, Wind } from "lucide-react";
import type { WeatherSnapshot } from "@/lib/types";

const N = 9;
const MAX_DAY = 7;

type SimMode = "without" | "with";

interface Props {
  weather: WeatherSnapshot | null;
  crop: string;
  /** Disease severity from the latest scan (0-100). Seeds the outbreak size. */
  baseSeverity: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const noise = (i: number, j: number) => {
  const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Compass bearing -> grid direction. Grid: i grows south, j grows east. */
const gridDir = (bearingDeg: number): [number, number] => {
  const r = (bearingDeg * Math.PI) / 180;
  return [-Math.cos(r), Math.sin(r)];
};

interface SimState {
  weather: WeatherSnapshot | null;
  day: number;
  mode: SimMode;
  baseSeverity: number;
}

function severityAt(i: number, j: number, s: SimState): number {
  const origin = (N - 1) / 2;
  const di = i - origin;
  const dj = j - origin;
  const dist = Math.hypot(di, dj);
  let bias = 0;
  if (s.weather && dist > 0) {
    // wind blows FROM windDirectionDeg, so spores travel toward +180
    const [wi, wj] = gridDir(s.weather.windDirectionDeg + 180);
    const cos = (di * wi + dj * wj) / dist;
    bias = cos * Math.min(1, s.weather.windSpeedKmh / 25) * 1.6;
  }
  const thr = dist + noise(i, j) * 1.2 - bias;
  const ext0 = 0.5 + s.baseSeverity / 50;
  const d = s.day;
  const extent =
    s.mode === "without"
      ? ext0 + d * 0.85
      : d <= 2
        ? ext0 + d * 0.5
        : Math.max(0, ext0 + 1 - (d - 2) * 0.6);
  return clamp01((extent - thr) / 1.5);
}

export default function FarmDigitalTwin({ weather, crop, baseSeverity }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [day, setDay] = useState(0);
  const [mode, setMode] = useState<SimMode>("without");
  const [playing, setPlaying] = useState(false);
  const sim = useRef<SimState>({ weather, day, mode, baseSeverity });
  useEffect(() => {
    sim.current = { weather, day, mode, baseSeverity };
  }, [weather, day, mode, baseSeverity]);

  const stats = useMemo(() => {
    const state: SimState = { weather, day, mode, baseSeverity };
    let infected = 0;
    let total = 0;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const sv = severityAt(i, j, state);
        if (sv > 0.3) infected++;
        total += sv;
      }
    }
    return { infectedPct: Math.round((infected / (N * N)) * 100), lossPct: Math.round((total / (N * N)) * 70) };
  }, [weather, day, mode, baseSeverity]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setDay((d) => {
        if (d >= MAX_DAY) {
          setPlaying(false);
          return d;
        }
        return d + 1;
      });
    }, 800);
    return () => window.clearInterval(id);
  }, [playing]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let W = 0;
    let H = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = wrap.clientWidth;
      H = wrap.clientHeight;
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    interface Streak { x: number; y: number; life: number }
    const streaks: Streak[] = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), life: Math.random() }));
    const rain: Streak[] = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), life: 0 }));
    let last = performance.now();
    let raf = 0;

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const t = now / 1000;
      const s = sim.current;
      const w = s.weather;

      const tw = Math.min((W * 0.96) / N, ((H - 70) / N) * 2);
      const th = tw / 2;
      const cx = W / 2;
      const cy = (H - N * th) / 2 + 22;
      const px = (i: number, j: number): [number, number] => [cx + ((i - j) * tw) / 2, cy + ((i + j) * th) / 2];

      ctx.clearRect(0, 0, W, H);
      const moisture = w ? w.soilMoisturePct / 100 : 0.5;

      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
          const [x, y] = px(i, j);
          const sv = severityAt(i, j, s);
          const light = 44 - moisture * 28;
          const sat = 36 + moisture * 6;
          const depth = 7;

          ctx.beginPath();
          ctx.moveTo(x - tw / 2, y + th / 2);
          ctx.lineTo(x, y + th);
          ctx.lineTo(x, y + th + depth);
          ctx.lineTo(x - tw / 2, y + th / 2 + depth);
          ctx.closePath();
          ctx.fillStyle = `hsl(26 ${sat}% ${light - 12}%)`;
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(x + tw / 2, y + th / 2);
          ctx.lineTo(x, y + th);
          ctx.lineTo(x, y + th + depth);
          ctx.lineTo(x + tw / 2, y + th / 2 + depth);
          ctx.closePath();
          ctx.fillStyle = `hsl(26 ${sat}% ${light - 18}%)`;
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + tw / 2, y + th / 2);
          ctx.lineTo(x, y + th);
          ctx.lineTo(x - tw / 2, y + th / 2);
          ctx.closePath();
          ctx.fillStyle = `hsl(28 ${sat}% ${light}%)`;
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.05)";
          ctx.stroke();

          // crop blades: healthy green -> rust orange -> withered
          const hue = 125 - sv * 95;
          const lightC = 40 - sv * 8;
          const sway = (w ? Math.min(w.windSpeedKmh, 35) / 35 : 0.2) * 3.5;
          const h = (14 + noise(j, i) * 6) * (1 - sv * 0.35);
          ctx.strokeStyle = `hsl(${hue} 62% ${lightC}%)`;
          ctx.lineWidth = Math.max(1.2, tw / 26);
          ctx.lineCap = "round";
          for (let k = 0; k < 3; k++) {
            const ox = (k - 1) * tw * 0.16;
            const oy = th / 2 + (k % 2 === 0 ? -2 : 3);
            const bx = x + ox;
            const by = y + oy;
            const tip = Math.sin(t * 1.7 + i * 0.7 + j * 0.9 + k) * sway;
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.quadraticCurveTo(bx + tip * 0.4, by - h * 0.6, bx + tip, by - h);
            ctx.stroke();
          }
          if (sv > 0.45) {
            ctx.fillStyle = "rgba(239,120,40,0.9)";
            ctx.beginPath();
            ctx.arc(x + tw * 0.08, y + th / 2 - h * 0.5, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
          // healed sparkle under AgriShield
          if (s.mode === "with" && s.day > 2 && sv < 0.12) {
            const thrDist = Math.hypot(i - (N - 1) / 2, j - (N - 1) / 2);
            if (thrDist < 2.8) {
              ctx.fillStyle = `rgba(52,245,164,${0.35 + 0.25 * Math.sin(t * 3 + i + j)})`;
              ctx.beginPath();
              ctx.arc(x, y + th / 2 + 2, 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }

      // wind particles in the exact real wind direction (projected onto the iso grid)
      if (w) {
        const [wi, wj] = gridDir(w.windDirectionDeg + 180);
        const vx = ((wi - wj) * tw) / 2;
        const vy = ((wi + wj) * th) / 2;
        const len = Math.hypot(vx, vy) || 1;
        const ux = vx / len;
        const uy = vy / len;
        const speed = 25 + w.windSpeedKmh * 6;
        ctx.lineWidth = 1.2;
        for (const p of streaks) {
          p.x += ((ux * speed * dt) / W);
          p.y += ((uy * speed * dt) / H);
          p.life -= dt * 0.25;
          if (p.life <= 0 || p.x < -0.05 || p.x > 1.05 || p.y < -0.05 || p.y > 1.05) {
            // respawn on the upwind edge
            const fromLeft = ux > 0;
            p.x = Math.abs(ux) > Math.abs(uy) ? (fromLeft ? 0 : 1) : Math.random();
            p.y = Math.abs(ux) > Math.abs(uy) ? Math.random() : uy > 0 ? 0 : 1;
            p.life = 0.6 + Math.random() * 0.6;
          }
          const sx = p.x * W;
          const sy = p.y * H;
          ctx.strokeStyle = `rgba(190,235,255,${Math.min(0.45, p.life * 0.5)})`;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx - ux * (8 + w.windSpeedKmh), sy - uy * (8 + w.windSpeedKmh));
          ctx.stroke();
        }
        if (w.precipitationProbability > 40) {
          ctx.strokeStyle = "rgba(120,170,255,0.35)";
          const n = Math.floor((w.precipitationProbability / 100) * rain.length);
          for (let r = 0; r < n; r++) {
            const p = rain[r];
            p.y += dt * 1.1;
            p.x -= dt * 0.15;
            if (p.y > 1.02) {
              p.y = -0.02;
              p.x = Math.random() * 1.2;
            }
            ctx.beginPath();
            ctx.moveTo(p.x * W, p.y * H);
            ctx.lineTo(p.x * W - 4, p.y * H + 12);
            ctx.stroke();
          }
        }
        // compass: north points up-left on this grid
        const [nx, ny] = [(-1 * tw) / 2, (-1 * th) / 2];
        const nl = Math.hypot(nx, ny);
        ctx.strokeStyle = "rgba(255,255,255,0.6)";
        ctx.fillStyle = "rgba(255,255,255,0.8)";
        ctx.font = "10px ui-monospace, monospace";
        ctx.beginPath();
        ctx.moveTo(34, H - 28);
        ctx.lineTo(34 + (nx / nl) * 18, H - 28 + (ny / nl) * 18);
        ctx.stroke();
        ctx.fillText("N", 34 + (nx / nl) * 24 - 3, H - 28 + (ny / nl) * 24 + 3);
      }

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl">
      <header className="flex flex-wrap items-center gap-3 border-b border-white/10 px-4 py-3">
        <h2 className="text-sm font-semibold tracking-wide text-white">Live Farm Digital Twin</h2>
        <span className="text-xs text-white/50">{crop || "Crop"} · 2.5D field</span>
        <div className="ml-auto flex items-center gap-3 text-xs text-white/70">
          <span className="flex items-center gap-1">
            <Droplets className="h-3.5 w-3.5 text-sky-300" />
            Soil {weather ? `${weather.soilMoisturePct}%` : "--"}
          </span>
          <span className="flex items-center gap-1">
            <Wind className="h-3.5 w-3.5 text-cyan-300" />
            {weather ? `${weather.windSpeedKmh.toFixed(0)} km/h from ${Math.round(weather.windDirectionDeg)}°` : "--"}
          </span>
        </div>
      </header>

      <div ref={wrapRef} className="relative h-[340px] w-full sm:h-[400px]">
        <canvas ref={canvasRef} className="absolute inset-0" aria-label="Isometric farm digital twin" />
        <div className="pointer-events-none absolute right-3 top-3 rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs backdrop-blur-md">
          <p className="text-white/50">Day {day} of {MAX_DAY}</p>
          <p className={mode === "without" ? "text-red-300" : "text-emerald-300"}>
            Infected: <b>{stats.infectedPct}%</b>
          </p>
          <p className="text-white/70">Est. yield loss: <b>{stats.lossPct}%</b></p>
        </div>
      </div>

      <footer className="space-y-3 border-t border-white/10 px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold uppercase tracking-widest text-white/50">7-Day Future Simulator</span>
          <div className="flex overflow-hidden rounded-full border border-white/15 text-xs">
            <button
              type="button"
              onClick={() => setMode("without")}
              className={`px-3 py-1.5 transition ${mode === "without" ? "bg-red-500/80 text-white" : "text-white/60 hover:bg-white/10"}`}
            >
              Without AgriShield
            </button>
            <button
              type="button"
              onClick={() => setMode("with")}
              className={`px-3 py-1.5 transition ${mode === "with" ? "bg-emerald-500/80 text-white" : "text-white/60 hover:bg-white/10"}`}
            >
              With AgriShield
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              if (day >= MAX_DAY) setDay(0);
              setPlaying((p) => !p);
            }}
            className="ml-auto flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? "Pause" : "Play"}
          </button>
        </div>
        <input
          type="range"
          min={0}
          max={MAX_DAY}
          step={1}
          value={day}
          onChange={(e) => {
            setPlaying(false);
            setDay(Number(e.target.value));
          }}
          aria-label="Days into the future"
          className="w-full accent-emerald-400"
        />
      </footer>
    </section>
  );
}
