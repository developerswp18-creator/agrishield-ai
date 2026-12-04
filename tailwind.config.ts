import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { emerald_glow: "#34f5a4" },
      keyframes: {
        ctaGlow: {
          "0%,100%": { boxShadow: "0 0 24px 2px rgba(52,245,164,.45)" },
          "50%": { boxShadow: "0 0 48px 8px rgba(52,245,164,.75)" },
        },
      },
      animation: { ctaGlow: "ctaGlow 2.4s ease-in-out infinite" },
    },
  },
  plugins: [],
};

export default config;
