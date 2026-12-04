import type { Metadata } from "next";
import DashboardApp from "@/components/dashboard/DashboardApp";

export const metadata: Metadata = {
  title: "Command Center | AgriShield AI",
  description: "Live autonomous agritech command center: real weather, vision scans, zero-trust guardrails and macro intelligence.",
};

export default function DashboardPage() {
  return <DashboardApp />;
}
