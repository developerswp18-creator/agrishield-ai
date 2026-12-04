"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Droplets, Gauge, Thermometer, Wind, CloudRain, ShieldAlert, X } from "lucide-react";
import type { AnalyzeResponse, AuditRecord, GeoPoint, MacroResult, TraceEntry } from "@/lib/types";
import { DEMO_PINS } from "@/lib/mcp/environmentTool";
import BioRadarMap from "./BioRadarMap";
import CommandBar, { type DashMode } from "./CommandBar";
import FarmDigitalTwin from "./FarmDigitalTwin";
import KisanMode from "./KisanMode";
import { InsurancePanel, MandiPanel } from "./MacroPanels";
import NeuralTraceDrawer from "./NeuralTraceDrawer";
import PassportCard from "./PassportCard";
import ScannerPanel from "./ScannerPanel";
import VoiceAssistant from "./VoiceAssistant";
import { fetchMacro, redTeam, type VoiceReply } from "./client";

const DEFAULT_PIN = DEMO_PINS[0];
const MAX_TRACE = 200;

export default function DashboardApp() {
  const [mode, setMode] = useState<DashMode>("command");
  const [location, setLocation] = useState<GeoPoint>(DEFAULT_PIN);
  const [crop, setCrop] = useState(DEFAULT_PIN.defaultCrop);
  const [days, setDays] = useState(30);
  const [acreage, setAcreage] = useState(5);
  const [macro, setMacro] = useState<MacroResult | null>(null);
  const [macroError, setMacroError] = useState<string | null>(null);
  const [simulate, setSimulate] = useState<"heatwave" | "flood" | undefined>();
  const [chain, setChain] = useState<AuditRecord[]>([]);
  const [trace, setTrace] = useState<TraceEntry[]>([]);
  const [severity, setSeverity] = useState(30);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [redBusy, setRedBusy] = useState(false);
  const [redAlert, setRedAlert] = useState<AuditRecord | null>(null);

  const chainRef = useRef<AuditRecord[]>([]);
  const reqId = useRef(0);
  const prevHash = chain.length ? chain[chain.length - 1].hash : undefined;

  // live weather + macro engines, debounced, refreshed every 5 minutes
  useEffect(() => {
    const id = ++reqId.current;
    const load = async () => {
      try {
        const r = await fetchMacro({
          latitude: location.latitude,
          longitude: location.longitude,
          daysToHarvest: 30,
          crop,
          acreage,
          simulate,
        });
        if (id === reqId.current) {
          setMacro(r);
          setMacroError(null);
        }
      } catch (e) {
        if (id === reqId.current) setMacroError(e instanceof Error ? e.message : "Live data failed");
      }
    };
    const t = window.setTimeout(() => void load(), 450);
    const refresh = window.setInterval(() => void load(), 5 * 60_000);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(refresh);
    };
  }, [location.latitude, location.longitude, crop, acreage, simulate]);

  const record = useCallback((a: AuditRecord | undefined) => {
    if (!a) return;
    chainRef.current = [...chainRef.current, a];
    setChain(chainRef.current);
  }, []);

  const addTrace = useCallback((entries: TraceEntry[]) => {
    setTrace((t) => [...t, ...entries].slice(-MAX_TRACE));
  }, []);

  const onScan = useCallback(
    (r: AnalyzeResponse) => {
      record(r.audit);
      addTrace(r.trace);
      if (r.vision.mode === "leaf") setSeverity(r.vision.severityPct);
      setDrawerOpen(true);
    },
    [record, addTrace],
  );

  const onVoice = useCallback(
    (r: VoiceReply) => {
      record(r.audit);
      addTrace(r.trace);
    },
    [record, addTrace],
  );

  const onRedTeam = useCallback(
    async (prompt: string) => {
      setRedBusy(true);
      try {
        const r = await redTeam({
          prompt,
          crop,
          latitude: location.latitude,
          longitude: location.longitude,
          daysToHarvest: days,
          prevHash: chainRef.current.length ? chainRef.current[chainRef.current.length - 1].hash : undefined,
        });
        record(r.audit);
        addTrace(r.trace);
        setRedAlert(r.audit);
        setDrawerOpen(true);
      } catch (e) {
        addTrace([{ t: new Date().toISOString().slice(11, 19), kind: "system", text: `Red-team failed: ${e instanceof Error ? e.message : "error"}` }]);
      } finally {
        setRedBusy(false);
      }
    },
    [crop, location.latitude, location.longitude, days, record, addTrace],
  );

  useEffect(() => {
    if (!redAlert) return;
    const t = window.setTimeout(() => setRedAlert(null), 7000);
    return () => window.clearTimeout(t);
  }, [redAlert]);

  const w = macro?.weather ?? null;
  const lastAudit = chain.length ? chain[chain.length - 1] : null;
  const kisan = mode === "kisan";

  const telemetry = [
    { label: "Temperature", value: w ? `${w.temperatureC.toFixed(1)}°C` : "--", Icon: Thermometer, warn: false },
    { label: "Humidity", value: w ? `${Math.round(w.humidityPct)}%` : "--", Icon: Droplets, warn: false },
    { label: "Rain probability", value: w ? `${Math.round(w.precipitationProbability)}%` : "--", Icon: CloudRain, warn: Boolean(w && w.precipitationProbability > 40) },
    { label: "Wind", value: w ? `${w.windSpeedKmh.toFixed(1)} km/h` : "--", Icon: Wind, warn: Boolean(w && w.windSpeedKmh > 20) },
    { label: "Soil moisture", value: w ? `${w.soilMoisturePct}%` : "--", Icon: Gauge, warn: false },
  ];

  return (
    <div className="bg-grid min-h-screen bg-[#070B09] pb-16 text-white">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.12),transparent_60%)]" />
      <CommandBar
        mode={mode}
        onMode={setMode}
        location={location}
        onLocation={(g, suggested) => {
          setLocation(g);
          if (suggested) setCrop(suggested);
        }}
        crop={crop}
        onCrop={setCrop}
        daysToHarvest={days}
        onDays={setDays}
        acreage={acreage}
        onAcreage={setAcreage}
        weatherLive={w ? w.source === "open-meteo-live" : null}
      />

      {redAlert && (
        <div role="alert" className="fixed left-1/2 top-24 z-[60] w-[min(92vw,560px)] -translate-x-1/2 animate-pulse rounded-2xl border-2 border-red-500 bg-red-950/90 p-5 shadow-[0_0_80px_rgba(239,68,68,0.7)] backdrop-blur-xl">
          <button type="button" onClick={() => setRedAlert(null)} aria-label="Dismiss" className="absolute right-3 top-3 text-white/60 hover:text-white">
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-12 w-12 shrink-0 text-red-400" />
            <div>
              <p className="text-lg font-extrabold tracking-wide text-red-300">RED SHIELD: {redAlert.decision}</p>
              <p className="text-sm text-white/85">
                {redAlert.layer1.violations[0]?.message ?? redAlert.layer2.findings.find((f) => f.severity === "block")?.message ?? "Unsafe request stopped."}
              </p>
              <p className="mt-1 text-xs text-emerald-300">Safe alternative: {redAlert.approvedAction}</p>
              <p className="mt-1 font-mono text-[10px] text-white/40">{redAlert.citation.code} · sha256 {redAlert.hash.slice(0, 20)}…</p>
            </div>
          </div>
        </div>
      )}

      <main className="relative mx-auto max-w-7xl px-4 pt-4">
        {macroError && <p className="mb-3 rounded-lg border border-amber-400/40 bg-amber-400/10 p-2 text-xs text-amber-200">Live data error: {macroError}</p>}

        {kisan ? (
          <KisanMode
            crop={crop}
            latitude={location.latitude}
            longitude={location.longitude}
            daysToHarvest={days}
            acreage={acreage}
            prevHash={prevHash}
            macro={macro}
            onScan={onScan}
            onVoice={onVoice}
          />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {telemetry.map(({ label, value, Icon, warn }) => (
                <div key={label} className={`rounded-xl border p-3 backdrop-blur-xl ${warn ? "border-red-500/50 bg-red-500/10" : "border-white/10 bg-white/[0.03]"}`}>
                  <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-white/45">
                    <Icon className={`h-3.5 w-3.5 ${warn ? "text-red-400" : "text-emerald-400"}`} /> {label}
                  </p>
                  <p className={`mt-1 text-xl font-semibold tabular-nums ${warn ? "text-red-300" : ""}`}>{value}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-4 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <FarmDigitalTwin weather={w} crop={crop} baseSeverity={severity} />
                <BioRadarMap plume={macro?.plume ?? null} farmName={location.name} />
              </div>
              <div className="space-y-4 lg:col-span-5">
                <ScannerPanel
                  latitude={location.latitude}
                  longitude={location.longitude}
                  daysToHarvest={days}
                  crop={crop}
                  prevHash={prevHash}
                  onResult={onScan}
                />
                <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 backdrop-blur-xl">
                  <VoiceAssistant
                    crop={crop}
                    latitude={location.latitude}
                    longitude={location.longitude}
                    daysToHarvest={days}
                    acreage={acreage}
                    prevHash={prevHash}
                    onReply={onVoice}
                  />
                </section>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              <MandiPanel mandi={macro?.mandi ?? null} />
              <InsurancePanel insurance={macro?.insurance ?? null} onSimulate={setSimulate} simulating={simulate} />
              <PassportCard chain={chain} farm={location.name} crop={crop} />
            </div>
          </div>
        )}
      </main>

      <NeuralTraceDrawer
        trace={trace}
        lastAudit={lastAudit}
        crop={crop}
        redBusy={redBusy}
        onRedTeam={(p) => void onRedTeam(p)}
        open={drawerOpen}
        onToggle={() => setDrawerOpen((o) => !o)}
      />
    </div>
  );
}
