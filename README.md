# AgriShield AI

Phase 1: cinematic scrollytelling landing page (`/`). Phase 2: Autonomous Agritech Command Center (`/dashboard`).

## Setup

Install dependencies, copy `.env.example` to `.env.local`, and add `GEMINI_API_KEY` (optional; the offline fallback works without it). Then start the Next.js dev server.

## Phase 2 architecture

| Area | Path |
| --- | --- |
| Open-Meteo environment + geocoding tool, demo pins | `src/lib/mcp/environmentTool.ts` |
| Gemini vision engine (leaf + bottle) with deterministic fallback | `src/lib/mcp/visionEngine.ts` |
| Layer 1 policy firewall + Layer 2 toxicologist + SHA-256 chain | `src/lib/guardrails/safetyEngine.ts` |
| Wind plume, mandi balancer, parametric insurance, passport | `src/lib/mcp/macroEngines.ts` |
| MCP server (JSON-RPC 2.0 over HTTP) | `src/lib/mcp/server.ts`, `POST /api/mcp` |
| API routes | `/api/analyze`, `/api/redteam`, `/api/environment`, `/api/macro`, `/api/voice`, `/api/passport`, `/api/mcp` |
| UI | `src/components/dashboard/*` |

## Data honesty

- Weather and soil moisture are live from Open-Meteo. If it is unreachable the API returns a snapshot labelled `offline-fallback`.
- Mandi prices, supply indices, truck rates, settlement nodes in the wind radar, and fair-price ranges are simulated reference data, not live feeds.
- Insurance payouts are simulated. Nothing is sent over WhatsApp or SMS; the phone view is a preview.
- Preset scans (Sample 1 to 3) are scripted lab samples. Without `GEMINI_API_KEY`, uploaded images are not analysed.
- Hazard citation codes point to public classification sources (WHO hazard classes, Stockholm and Rotterdam Conventions). Confirm local legal status with the national regulator.
