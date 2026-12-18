"use client";

import { HandsPraying } from "@phosphor-icons/react";
import { GrahaIcon, type GrahaId } from "@/components/celestial/graha-icon";
import { rituals } from "@/components/forecast/insights";
import { useLocale } from "@/context/locale-context";
import type { Forecast } from "@/lib/forecast-types";
import { Surface } from "@/components/ui/surface";

function weekdayGraha(day: string): GrahaId | null {
  const s = day.toLowerCase();
  if (s.includes("sun") || s.includes("ఆది") || s.includes("रवि")) return "Sun";
  if (s.includes("mon") || s.includes("సోమ") || s.includes("सोम")) return "Moon";
  if (s.includes("tue") || s.includes("మంగళ") || s.includes("मंगल")) return "Mars";
  if (s.includes("wed") || s.includes("బుధ") || s.includes("बुध")) return "Mercury";
  if (s.includes("thu") || s.includes("గురు") || s.includes("गुरु") || s.includes("बृह")) return "Jupiter";
  if (s.includes("fri") || s.includes("శుక్ర") || s.includes("शुक्र")) return "Venus";
  if (s.includes("sat") || s.includes("శని") || s.includes("शनि")) return "Saturn";
  return null;
}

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
        {items.map((r) => {
          const g = weekdayGraha(r.day);
          return (
            <li key={r.day + r.text} className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex min-w-[5.25rem] shrink-0 items-center gap-1.5 text-xs font-semibold text-gold-text">
                {g ? <GrahaIcon graha={g} size={16} decorative /> : null}
                <span>{r.day}</span>
              </span>
              <span className="t-body text-ink">{r.text}</span>
            </li>
          );
        })}
      </ul>
    </Surface>
  );
}
