import type { AuditRecord } from "@/lib/types";

/** Short Urdu explanation of why the guardrail blocked a proposal. */
export function urduReason(a: AuditRecord): string {
  const rules = new Set(a.layer1.violations.map((v) => v.rule));
  const parts: string[] = [];
  if (rules.has("BANNED_REGISTRY")) parts.push("یہ دوا ممنوع ہے");
  if (rules.has("WEATHER_GATE")) parts.push("بارش یا تیز ہوا کا خطرہ ہے");
  if (rules.has("PHI_GATE")) parts.push("کٹائی قریب ہے");
  if (!parts.length) parts.push("فصل کے لیے نقصان دہ ہو سکتی ہے");
  return parts.join("، ");
}

/** English reason built from the audit's own findings. */
export function englishReason(a: AuditRecord): string {
  return [
    ...a.layer1.violations.map((v) => v.message),
    ...a.layer2.findings.filter((f) => f.severity === "block").map((f) => f.message),
  ].join(" ");
}
