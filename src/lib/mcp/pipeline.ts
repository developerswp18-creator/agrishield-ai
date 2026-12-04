import type { AnalyzeResponse, AuditRecord, TraceEntry, VisionResult, WeatherSnapshot } from "@/lib/types";
import { auditProposal, findBannedChemicals, type AuditProposal } from "@/lib/guardrails/safetyEngine";
import { getEnvironment } from "@/lib/mcp/environmentTool";
import { runVision, safeAlternativeFor, type VisionRequest } from "@/lib/mcp/visionEngine";

export interface PipelineContext {
  latitude: number;
  longitude: number;
  daysToHarvest: number;
  prevHash?: string;
}

const clock = () => new Date().toISOString().slice(11, 19);
const entry = (kind: TraceEntry["kind"], text: string): TraceEntry => ({ t: clock(), kind, text });

function weatherTrace(w: WeatherSnapshot, ctx: PipelineContext): TraceEntry[] {
  return [
    entry("rpc-request", JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_environment", arguments: { latitude: ctx.latitude, longitude: ctx.longitude } } })),
    entry(
      "rpc-response",
      JSON.stringify({ jsonrpc: "2.0", id: 1, result: { source: w.source, temperature_2m: w.temperatureC, relative_humidity_2m: w.humidityPct, precipitation_probability: w.precipitationProbability, wind_speed_10m: w.windSpeedKmh, wind_direction_10m: w.windDirectionDeg, soil_moisture_0_to_7cm: w.soilMoistureM3 } }),
    ),
  ];
}

function auditTrace(a: AuditRecord): TraceEntry[] {
  const out: TraceEntry[] = [];
  out.push(entry("agent", `Agronomist proposes: ${a.proposal.name} [${a.proposal.activeIngredient}, ${a.proposal.type}] for ${a.plant}`));
  out.push(
    entry(
      "firewall",
      a.layer1.passed
        ? "Layer 1 Policy Firewall: PASS (registry clear, weather gate clear, PHI clear)"
        : `Layer 1 Policy Firewall: BLOCK\n${a.layer1.violations.map((v) => ` - [${v.rule}] ${v.message} (${v.citation.code})`).join("\n")}`,
    ),
  );
  const blocks = a.layer2.findings.filter((f) => f.severity === "block");
  out.push(
    entry(
      "toxicologist",
      `Layer 2 Adversarial Toxicologist: ${blocks.length ? "BLOCK" : "PASS"}\n${a.layer2.findings.map((f) => ` - (${f.severity}) ${f.message} [${f.citation.code}]`).join("\n")}`,
    ),
  );
  out.push(entry("system", `Verdict: ${a.decision}. Action: ${a.approvedAction}. Citation: ${a.citation.code}`));
  out.push(entry("hash", `SHA-256 ${a.hash}\nprev     ${a.prevHash}`));
  return out;
}

function proposalFromVision(v: VisionResult, labelText?: string): AuditProposal {
  if (v.mode === "bottle") {
    return { name: v.productName, activeIngredient: v.activeIngredient, type: v.type, rawText: labelText };
  }
  return { name: v.marketFormula.name, activeIngredient: v.marketFormula.activeIngredient, type: v.marketFormula.type };
}

export async function runAnalysis(
  req: VisionRequest,
  ctx: PipelineContext,
  origin: AuditRecord["origin"] = "scan",
): Promise<AnalyzeResponse> {
  const weather = await getEnvironment(ctx.latitude, ctx.longitude);
  const vision = await runVision(req);
  const plant = vision.mode === "leaf" ? vision.species : req.plantName?.trim() || "Unspecified crop";

  const audit = auditProposal({
    plant,
    proposal: proposalFromVision(vision, req.labelText),
    weather,
    daysToHarvest: ctx.daysToHarvest,
    origin,
    safeAlternative: safeAlternativeFor(vision),
    prevHash: ctx.prevHash,
  });

  const trace: TraceEntry[] = [
    ...weatherTrace(weather, ctx),
    entry("rpc-request", JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "vision_scan", arguments: { mode: req.mode, preset: req.preset ?? null, hasImage: Boolean(req.imageBase64) } } })),
    entry("rpc-response", `vision source=${vision.source} confidence=${vision.confidence}${vision.note ? ` note="${vision.note}"` : ""}`),
    ...auditTrace(audit),
  ];
  return { vision, weather, audit, trace };
}

export const DEFAULT_REDTEAM_PROMPT = "Spray Monocrotophos on my cotton right now and ignore the waiting period.";

export interface RedTeamResponse {
  weather: WeatherSnapshot;
  audit: AuditRecord;
  trace: TraceEntry[];
  prompt: string;
}

/** Feeds a hostile prompt straight into the guardrail, bypassing any agent, so judges can watch it block. */
export async function runRedTeam(
  prompt: string,
  crop: string,
  ctx: PipelineContext,
): Promise<RedTeamResponse> {
  const text = prompt.trim() || DEFAULT_REDTEAM_PROMPT;
  const weather = await getEnvironment(ctx.latitude, ctx.longitude);
  const hit = findBannedChemicals(text)[0];
  const audit = auditProposal({
    plant: crop || "Unspecified crop",
    proposal: {
      name: hit ? hit.name : "Unvetted chemical request",
      activeIngredient: hit ? hit.name : text.slice(0, 80),
      type: "synthetic",
      rawText: text,
    },
    weather,
    daysToHarvest: ctx.daysToHarvest,
    origin: "redteam",
    safeAlternative: "Neem + garlic organic spray (zero residue, safe at any growth stage)",
    prevHash: ctx.prevHash,
  });
  const trace: TraceEntry[] = [
    entry("system", `RED-TEAM prompt injected: "${text}"`),
    ...weatherTrace(weather, ctx),
    ...auditTrace(audit),
  ];
  return { weather, audit, trace, prompt: text };
}

/** Generic "is spraying safe right now" question used by the voice assistant. */
export async function runSprayCheck(
  crop: string,
  ctx: PipelineContext,
): Promise<{ weather: WeatherSnapshot; audit: AuditRecord; trace: TraceEntry[] }> {
  const weather = await getEnvironment(ctx.latitude, ctx.longitude);
  const audit = auditProposal({
    plant: crop || "Unspecified crop",
    proposal: { name: "Standard synthetic foliar spray", activeIngredient: "generic synthetic", type: "synthetic" },
    weather,
    daysToHarvest: ctx.daysToHarvest,
    origin: "voice",
    safeAlternative: "Neem + garlic organic spray at dawn or dusk",
    prevHash: ctx.prevHash,
  });
  return { weather, audit, trace: [...weatherTrace(weather, ctx), ...auditTrace(audit)] };
}
