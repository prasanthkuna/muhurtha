"use client";

import { L } from "@/components/forecast/bits";
import { areaStrengths } from "@/components/forecast/insights";
import { useLocale } from "@/context/locale-context";
import type { Forecast } from "@/lib/forecast-types";
import { StatBar } from "@/components/ui/stat-bar";
import { Surface, SectionHeader } from "@/components/ui/surface";

const CELL_KEY = (v: number) => (v >= 0.8 ? "fc.strong" : v >= 0.55 ? "fc.good" : v >= 0.35 ? "fc.mixed" : "fc.careful");

/** Life-area strength bars, computed from the month grid the reader is allowed to see. */
export function LifeAreas({ forecast, months, testId = "life-areas" }: { forecast: Forecast; months: Forecast["months"]; testId?: string }) {
  const { t } = useLocale();
  const rows = areaStrengths(forecast, months);
  if (!rows.length || !months.length) return null;
  return (
    <Surface data-testid={testId} className="space-y-4">
      <SectionHeader eyebrow={t("ui.lifeAreas")} />
      <div className="space-y-3.5">
        {rows.map((r) => {
          const area = forecast.areas.find((a) => a.id === r.id);
          return (
            <StatBar
              key={r.id}
              label={area ? <L tri={area.title} /> : r.id}
              value={r.value}
              tone={r.tone}
              valueLabel={t(CELL_KEY(r.value))}
            />
          );
        })}
      </div>
    </Surface>
  );
}
