"use client";

import { useLocale } from "@/context/locale-context";
import { formatDisplayDate } from "@/lib/format-date";
import { pick, type Cell, type FcLine, type Tri } from "@/lib/forecast-types";
import type { AppLocale } from "@/lib/locale";
import { StatusBadge, type StatusTone } from "@/components/ui/pill";
import { WhyChip } from "@/components/forecast/why-chip";

export function L({ tri }: { tri: Tri }) {
  const { locale } = useLocale();
  return <>{pick(tri, locale)}</>;
}

export function When({ from, to }: { from?: string; to?: string }) {
  const { locale } = useLocale();
  if (!from) return null;
  const a = formatDisplayDate(from, locale as AppLocale, { weekday: false });
  const b = to && to !== from ? formatDisplayDate(to, locale as AppLocale, { weekday: false }) : "";
  return <span className="text-ink-tertiary">{b ? a + " – " + b : a}</span>;
}

const TONE: Record<FcLine["strength"], StatusTone> = {
  strong: "good",
  likely: "accent",
  watch: "mixed",
  avoid: "care",
};

export function Statement({ line, locked }: { line: FcLine; locked?: boolean }) {
  const { t } = useLocale();
  return (
    <div className="border-t border-line py-3.5 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={TONE[line.strength]}>{t("fc." + line.strength)}</StatusBadge>
        {locked ? null : <span className="text-xs"><When from={line.from} to={line.to} /></span>}
      </div>
      <p className="t-body mt-2"><L tri={line.text} /></p>
      {line.why ? <div className="mt-2"><WhyChip why={line.why} title={t("fc." + line.strength)} /></div> : null}
    </div>
  );
}

export const CELL: Record<Cell, string> = {
  strong: "bg-success-wash text-success-ink",
  good: "bg-gold-wash text-gold-text",
  mixed: "bg-sunken text-ink-secondary",
  careful: "bg-danger-wash text-danger-ink",
};
