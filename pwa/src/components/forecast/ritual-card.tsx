"use client";

import { HandsPraying } from "@phosphor-icons/react";
import { rituals } from "@/components/forecast/insights";
import { useLocale } from "@/context/locale-context";
import type { Forecast } from "@/lib/forecast-types";
import { Surface } from "@/components/ui/surface";

/** Weekday practices from the remedy engine. Framed as tradition, never as a rule; no gemstones. */
export function RitualCard({ forecast, compact = false, testId = "ritual-card" }: { forecast: Forecast; compact?: boolean; testId?: string }) {
  const { t, locale } = useLocale();
  const items = rituals(forecast, locale).slice(0, compact ? 2 : 4);
  if (!items.length) return null;
  return (
    <Surface variant="muted" data-testid={testId}>
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-paper text-gold-text ring-1 ring-line">
          <HandsPraying size={20} weight="duotone" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="t-eyebrow">{t("ui.ritual")}</p>
          <p className="t-meta">{t("ui.tradition")}</p>
        </div>
      </div>
      <ul className="mt-3 space-y-2.5">
        {items.map((r) => (
          <li key={r.day + r.text} className="flex gap-3">
            <span className="mt-0.5 min-w-[4.5rem] shrink-0 text-xs font-semibold text-gold-text">{r.day}</span>
            <span className="t-body text-ink">{r.text}</span>
          </li>
        ))}
      </ul>
    </Surface>
  );
}
