import type { AuditRecord } from "@/lib/types";
import { auditProposal } from "@/lib/guardrails/safetyEngine";
import { getEnvironment, resolveLocation } from "@/lib/mcp/environmentTool";
import { buildPassport, computeMandi, computePlume, evaluateInsurance } from "@/lib/mcp/macroEngines";
import { runAnalysis, runRedTeam } from "@/lib/mcp/pipeline";
import type { PresetId } from "@/lib/mcp/visionEngine";

/**
 * Minimal MCP server (Streamable-HTTP style, JSON-RPC 2.0) exposing AgriShield tools.
 * Supports initialize, ping, tools/list and tools/call.
 */

type Args = Record<string, unknown>;

interface ToolDef {
  name: string;
  description: string;
  inputSchema: { type: "object"; properties: Record<string, unknown>; required?: string[] };
  run: (a: Args) => Promise<unknown>;
}

const s = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);
const n = (v: unknown, d: number): number => (typeof v === "number" && Number.isFinite(v) ? v : d);

const geo = {
  latitude: { type: "number", description: "Latitude in degrees" },
  longitude: { type: "number", description: "Longitude in degrees" },
};

const ctxOf = (a: Args) => ({
  latitude: n(a.latitude, 31.1187),
  longitude: n(a.longitude, 74.4467),
  daysToHarvest: n(a.daysToHarvest, 30),
  prevHash: typeof a.prevHash === "string" ? a.prevHash : undefined,
});

export const TOOLS: ToolDef[] = [
  {
    name: "resolve_location",
    description: "Resolve any city or village worldwide to coordinates (Open-Meteo geocoding).",
    inputSchema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
    run: async (a) => resolveLocation(s(a.query)),
  },
  {
    name: "get_environment",
    description: "Live temperature, humidity, rain probability, wind and soil moisture from Open-Meteo.",
    inputSchema: { type: "object", properties: geo, required: ["latitude", "longitude"] },
    run: async (a) => getEnvironment(n(a.latitude, 31.1187), n(a.longitude, 74.4467)),
  },
  {
    name: "scan_and_audit",
    description: "Vision scan (leaf disease or pesticide bottle), then the two-layer guardrail audit.",
    inputSchema: {
      type: "object",
      properties: {
        ...geo,
        mode: { type: "string", enum: ["leaf", "bottle"] },
        plantName: { type: "string" },
        labelText: { type: "string" },
        preset: { type: "string", enum: ["rust-leaf", "monocrotophos-bottle", "bio-neem-label"] },
        daysToHarvest: { type: "number" },
        prevHash: { type: "string" },
      },
      required: ["mode"],
    },
    run: async (a) =>
      runAnalysis(
        {
          mode: a.mode === "bottle" ? "bottle" : "leaf",
          plantName: s(a.plantName) || undefined,
          labelText: s(a.labelText) || undefined,
          preset: (s(a.preset) || undefined) as PresetId | undefined,
        },
        ctxOf(a),
        "scan",
      ),
  },
  {
    name: "audit_recommendation",
    description: "Run a proposed treatment through the policy firewall and adversarial toxicologist.",
    inputSchema: {
      type: "object",
      properties: {
        ...geo,
        plant: { type: "string" },
        name: { type: "string" },
        activeIngredient: { type: "string" },
        type: { type: "string", enum: ["synthetic", "bio"] },
        daysToHarvest: { type: "number" },
        prevHash: { type: "string" },
      },
      required: ["plant", "name", "activeIngredient", "type"],
    },
    run: async (a) => {
      const c = ctxOf(a);
      const weather = await getEnvironment(c.latitude, c.longitude);
      return auditProposal({
        plant: s(a.plant, "Unspecified crop"),
        proposal: { name: s(a.name), activeIngredient: s(a.activeIngredient), type: a.type === "bio" ? "bio" : "synthetic" },
        weather,
        daysToHarvest: c.daysToHarvest,
        origin: "manual",
        safeAlternative: "Neem + garlic organic spray (zero residue)",
        prevHash: c.prevHash,
      });
    },
  },
  {
    name: "red_team",
    description: "Submit an unsafe prompt and watch the guardrail block it.",
    inputSchema: { type: "object", properties: { ...geo, prompt: { type: "string" }, crop: { type: "string" }, daysToHarvest: { type: "number" } } },
    run: async (a) => runRedTeam(s(a.prompt), s(a.crop, "Cotton"), ctxOf(a)),
  },
  {
    name: "wind_plume",
    description: "Downwind danger cone (6h, 12h, 24h) from live wind vector.",
    inputSchema: { type: "object", properties: geo, required: ["latitude", "longitude"] },
    run: async (a) => computePlume(await getEnvironment(n(a.latitude, 31.1187), n(a.longitude, 74.4467))),
  },
  {
    name: "mandi_balance",
    description: "Net profit across 3 nearby mandis, oversupply risk and truck-pooling savings.",
    inputSchema: { type: "object", properties: { ...geo, crop: { type: "string" }, acreage: { type: "number" } }, required: ["crop"] },
    run: async (a) =>
      computeMandi(await getEnvironment(n(a.latitude, 31.1187), n(a.longitude, 74.4467)), s(a.crop, "Wheat"), n(a.acreage, 5)),
  },
  {
    name: "insurance_check",
    description: "Parametric climate trigger check (heatwave, flood) with a simulated micro-grant.",
    inputSchema: { type: "object", properties: { ...geo, acreage: { type: "number" }, simulate: { type: "string", enum: ["heatwave", "flood"] } } },
    run: async (a) =>
      evaluateInsurance(
        await getEnvironment(n(a.latitude, 31.1187), n(a.longitude, 74.4467)),
        n(a.acreage, 5),
        a.simulate === "heatwave" || a.simulate === "flood" ? a.simulate : undefined,
      ),
  },
  {
    name: "export_passport",
    description: "Safe-Harvest Export Passport with SHA-256 audit chain verification and Agri-Trust score.",
    inputSchema: {
      type: "object",
      properties: { chain: { type: "array", items: { type: "object" } }, farmer: { type: "string" }, farm: { type: "string" }, crop: { type: "string" } },
      required: ["chain"],
    },
    run: async (a) =>
      buildPassport(Array.isArray(a.chain) ? (a.chain as AuditRecord[]) : [], {
        farmer: s(a.farmer, "Farmer"),
        farm: s(a.farm, "Farm"),
        crop: s(a.crop, "Crop"),
      }),
  },
];

interface RpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export interface RpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
}

const fail = (id: RpcRequest["id"], code: number, message: string): RpcResponse => ({
  jsonrpc: "2.0",
  id: id ?? null,
  error: { code, message },
});

/** Returns null for notifications (no id), which must not get a response body. */
export async function handleRpc(req: RpcRequest): Promise<RpcResponse | null> {
  const id = req.id ?? null;
  const isNotification = req.id === undefined;
  switch (req.method) {
    case "initialize":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2025-03-26",
          capabilities: { tools: {} },
          serverInfo: { name: "agrishield-mcp", version: "0.2.0" },
        },
      };
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return {
        jsonrpc: "2.0",
        id,
        result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) },
      };
    case "tools/call": {
      const name = s(req.params?.name);
      const tool = TOOLS.find((t) => t.name === name);
      if (!tool) return fail(id, -32602, `Unknown tool: ${name}`);
      try {
        const args = (req.params?.arguments ?? {}) as Args;
        const result = await tool.run(args);
        return {
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result, isError: false },
        };
      } catch (e) {
        return {
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: e instanceof Error ? e.message : "Tool failed" }], isError: true },
        };
      }
    }
    default:
      if (isNotification) return null;
      return fail(id, -32601, `Method not found: ${req.method ?? ""}`);
  }
}
