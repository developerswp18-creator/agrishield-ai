import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AgriShield AI",
  description:
    "From a single leaf to the mandi: AI that detects crop disease, audits advice with guardrails, and protects farmer profit.",
};

export const viewport: Viewport = {
  themeColor: "#050805",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
