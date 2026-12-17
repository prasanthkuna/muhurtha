"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "./cn";

export type BarTone = "gold" | "good" | "mixed" | "care";

const FILL: Record<BarTone, string> = {
  gold: "bg-gold-accent",
  good: "bg-success-ink",
  mixed: "bg-warning-ink",
  care: "bg-danger-ink",
};

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/**
 * Strength bar (0..1). Pass `range` instead of a single value to draw an honest band
 * (for example a Bond score when the birth time allows several star pairs).
 */
export function StatBar({
  label, value, range, tone = "gold", valueLabel, className, testId,
}: {
  label: ReactNode;
  value?: number;
  range?: [number, number];
  tone?: BarTone;
  valueLabel?: ReactNode;
  className?: string;
  testId?: string;
}) {
  const lo = range ? clamp(Math.min(range[0], range[1])) : 0;
  const hi = range ? clamp(Math.max(range[0], range[1])) : clamp(value ?? 0);
  return (
    <div className={cn("space-y-1.5", className)} data-testid={testId}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-ink">{label}</span>
        {valueLabel != null ? <span className="text-xs tabular-nums text-ink-secondary">{valueLabel}</span> : null}
      </div>
      <div className="relative h-2 overflow-hidden rounded-full bg-sunken" aria-hidden>
        <motion.div
          className={cn("absolute inset-y-0 rounded-full", FILL[tone], range ? "opacity-80" : "")}
          initial={{ left: (lo * 100) + "%", width: 0 }}
          animate={{ left: (lo * 100) + "%", width: ((hi - lo) * 100) + "%" }}
          transition={{ type: "spring", stiffness: 160, damping: 26 }}
        />
      </div>
    </div>
  );
}
