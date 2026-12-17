import type { AreaId, Cell, Forecast } from "@/lib/forecast-types";

const SCORE: Record<Cell, number> = { strong: 1, good: 0.72, mixed: 0.45, careful: 0.2 };

export type AreaStrength = { id: AreaId; value: number; tone: "good" | "gold" | "mixed" | "care" };

/** Average strength per life area over the months the reader can see (0..1). Pure; no dates leak. */
export function areaStrengths(f: Forecast, months: Forecast["months"]): AreaStrength[] {
  const ids: AreaId[] = ["career", "money", "relationship", "children", "health"];
  return ids
    .filter((id) => f.areas.some((a) => a.id === id))
    .map((id) => {
      const vals = months.map((m) => SCORE[m.cells[id]] ?? 0.45);
      const value = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0.45;
      const tone = value >= 0.8 ? "good" : value >= 0.55 ? "gold" : value >= 0.35 ? "mixed" : "care";
      return { id, value, tone };
    });
}

/** The weekday practices for the reader's language (engine sends one set per language; no gemstones). */
export function rituals(f: Forecast, locale: string) {
  const own = (f.remedies ?? []).filter((r) => r.kind === locale);
  const seen = new Set<string>();
  return own.filter((r) => {
    const k = r.day + "|" + r.text;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
