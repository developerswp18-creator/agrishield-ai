export type Tone = "neutral" | "danger" | "emerald" | "gold";

export interface HudRow {
  label: string;
  value: string;
  tone?: Tone;
}

export interface Act {
  id: number;
  image: string;
  alt: string;
  kicker: string;
  title: string;
  urdu: string;
  tone: Tone;
  hudTitle: string;
  rows: HudRow[];
}

export const ACTS: Act[] = [
  {
    id: 0,
    image: "/story/scene-1-healthy.png",
    alt: "Healthy green wheat field at sunrise",
    kicker: "Act I · Baseline",
    title: "Every harvest begins with a promise.",
    urdu: "Har fasal ek wada hai.",
    tone: "neutral",
    hudTitle: "Field Telemetry",
    rows: [
      { label: "Crop Health", value: "95%", tone: "emerald" },
      { label: "Soil Moisture", value: "62%" },
      { label: "Status", value: "Normal Monitoring" },
    ],
  },
  {
    id: 1,
    image: "/story/scene-2-disease.png",
    alt: "Wheat leaves infected with fungal rust under storm clouds",
    kicker: "Act II · The Threat",
    title: "Then rust spreads, and a storm closes in.",
    urdu: "Phir zang lagta hai, aur toofan qareeb aata hai.",
    tone: "danger",
    hudTitle: "Threat Detected",
    rows: [
      { label: "Alert", value: "Fungal Rust Detected", tone: "danger" },
      { label: "Weather MCP", value: "Storm in 4h", tone: "danger" },
      { label: "Projected Loss", value: "-Rs. 140,000", tone: "danger" },
    ],
  },
  {
    id: 2,
    image: "/story/scene-3-farmer-scan.png",
    alt: "Pakistani farmer checking a smartphone in a wheat field",
    kicker: "Act III · AI & Guardrail",
    title: "One scan. Three data streams. One safe decision.",
    urdu: "Ek scan, teen data, ek mehfooz faisla.",
    tone: "emerald",
    hudTitle: "Agent Console",
    rows: [
      { label: "MCP Sync", value: "Weather + Soil + Mandi", tone: "emerald" },
      { label: "Advisor Agent", value: "Suggests Chemical X" },
      {
        label: "Guardrail Audit",
        value: "BLOCKED (Pre-rain runoff risk)",
        tone: "danger",
      },
      { label: "Approved", value: "Safe Bio-Spray Y", tone: "emerald" },
    ],
  },
  {
    id: 3,
    image: "/story/scene-4-harvest.png",
    alt: "Joyful farmer with a combine harvester in golden wheat",
    kicker: "Act IV · Recovery",
    title: "The crop is saved. The harvest is golden.",
    urdu: "Fasal bach gayi, aur katai sunehri hui.",
    tone: "gold",
    hudTitle: "Harvest Report",
    rows: [
      { label: "Crop Saved", value: "94%", tone: "emerald" },
      { label: "Yield Quality", value: "Grade-A", tone: "gold" },
    ],
  },
  {
    id: 4,
    image: "/story/scene-5-mandi-truck.png",
    alt: "Decorated Pakistani truck loaded with wheat sacks heading to market",
    kicker: "Act V · Market Profit",
    title: "Right grain, right mandi, right moment.",
    urdu: "Sahi anaj, sahi mandi, sahi waqt.",
    tone: "gold",
    hudTitle: "Market Intelligence",
    rows: [
      { label: "Mandi Rate", value: "Rs. 4,200/40kg", tone: "gold" },
      { label: "Net Profit Gain", value: "+Rs. 210,000", tone: "emerald" },
    ],
  },
];

export const ACT_COUNT = ACTS.length;
