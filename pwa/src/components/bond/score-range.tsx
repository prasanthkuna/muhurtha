"use client";

import { useLocale } from "@/context/locale-context";
import type { MatchFull } from "@/lib/bond";
import { fill } from "@/lib/messages-bond";
import { StatBar } from "@/components/ui/stat-bar";

/** The honest low–high band under the score ring; renders only when the range is real. */
export function scoreRangeOf(m: Pick<MatchFull, "total_range">): [number, number] | null {
  const r = m.total_range;
  if (!Array.isArray(r) || r.length !== 2 || !Number.isFinite(r[0]) || !Number.isFinite(r[1]) || r[0] === r[1]) return null;
  return [Math.min(r[0], r[1]), Math.max(r[0], r[1])];
}

export function ScoreRange({ match, className }: { match: Pick<MatchFull, "total_range" | "scenarios" | "max">; className?: string }) {
  const { t } = useLocale();
  const range = scoreRangeOf(match);
  if (!range) return null;
  const [lo, hi] = range;
  const max = match.max || 36;
  return (
    <div className={className} data-testid="score-range">
      <StatBar
        label={t("bond.range.title")}
        range={[lo / max, hi / max]}
        valueLabel={fill(t("bond.range.value"), { lo, hi })}
        tone="gold"
      />
      <p className="mt-1.5 text-xs leading-relaxed text-ink-tertiary">{fill(t("bond.range.line"), { lo, hi, n: match.scenarios ?? 2 })}</p>
    </div>
  );
}
