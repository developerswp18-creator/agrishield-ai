"use client";

import { ACTS } from "@/lib/story";

interface Props {
  act: number;
  onSelect: (index: number) => void;
}

export default function ProgressDots({ act, onSelect }: Props) {
  return (
    <nav
      aria-label="Story progress"
      className="absolute left-3 top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-3 sm:left-6"
    >
      {ACTS.map((a, i) => {
        const on = i === act;
        return (
          <button
            key={a.id}
            type="button"
            onClick={() => onSelect(i)}
            aria-label={`Go to ${a.kicker}`}
            aria-current={on ? "step" : undefined}
            className="group flex h-6 w-6 items-center justify-center"
          >
            <span
              className={`block rounded-full transition-all duration-500 ${
                on
                  ? "h-7 w-1.5 bg-white shadow-[0_0_12px_rgba(255,255,255,0.7)]"
                  : i < act
                    ? "h-1.5 w-1.5 bg-white/70"
                    : "h-1.5 w-1.5 bg-white/30 group-hover:bg-white/60"
              }`}
            />
          </button>
        );
      })}
    </nav>
  );
}
