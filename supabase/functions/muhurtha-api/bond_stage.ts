/**
 * Bond by stage: deterministic patterns, strengths, friction and timing from the two Moon stars
 * (ashtakoota stays the base). Works with stars from a birth date alone (no birth time needed).
 * Codes only; the PWA phrase bank writes them in en / te / hi. No LLM.
 */
import { DateTime } from "luxon";
import { ashtakoota, type MatchResult } from "./koota.ts";
import { type CalPlace, dayFacts, purposeMonth } from "./calendar.ts";

export const STAGES = ["single", "considering", "dating", "planning_marriage", "married"] as const;
export type Stage = (typeof STAGES)[number];
export const isStage = (x: unknown): x is Stage => STAGES.includes(x as Stage);

/** Which kootas each stage reads first (framing, not scoring). */
const STAGE_FOCUS: Record<Stage, string[]> = {
  single: ["graha_maitri", "gana", "yoni", "tara", "vashya", "varna", "bhakoot", "nadi"],
  considering: ["graha_maitri", "gana", "bhakoot", "tara", "yoni", "vashya", "nadi", "varna"],
  dating: ["graha_maitri", "yoni", "gana", "vashya", "tara", "bhakoot", "nadi", "varna"],
  planning_marriage: ["nadi", "bhakoot", "gana", "graha_maitri", "yoni", "tara", "vashya", "varna"],
  married: ["vashya", "graha_maitri", "yoni", "tara", "gana", "bhakoot", "nadi", "varna"],
};

export type StageInsight = {
  stage: Stage;
  total: number;
  band: MatchResult["band"];
  approximate: boolean;
  /** Emotional rhythm from the two ganas. */
  emotional: "same_rhythm" | "warm_and_steady" | "steady_and_intense" | "gentle_and_intense" | "both_intense";
  /** Communication from Moon-sign friendship (graha maitri). */
  communication: "natural" | "learnable" | "translate";
  strengths: string[];
  friction: { id: string; softened: boolean }[];
  focus: string[];
  timing: { kind: "self_days" | "talk_days" | "marriage_days" | "couple_days"; dates: string[] };
};

function emotionalOf(a: string, b: string): StageInsight["emotional"] {
  if (a === b) return a === "rakshasa" ? "both_intense" : "same_rhythm";
  const s = new Set([a, b]);
  if (s.has("deva") && s.has("manushya")) return "warm_and_steady";
  if (s.has("manushya")) return "steady_and_intense";
  return "gentle_and_intense";
}

export function stageInsight(
  a: { nak: number; pada: number },
  b: { nak: number; pada: number },
  stage: Stage,
  opts: { approximate?: boolean; aPlace?: CalPlace | null; bPlace?: CalPlace | null; today?: string } = {},
): StageInsight {
  const m = ashtakoota(a, b);
  const pct = (k: { points: number; max: number }) => k.points / k.max;
  const by = new Map(m.kootas.map((k) => [k.id as string, k]));
  const gm = by.get("graha_maitri");
  const communication: StageInsight["communication"] = !gm ? "learnable" : gm.points >= 4 ? "natural" : gm.points >= 1 ? "learnable" : "translate";
  const focus = STAGE_FOCUS[stage];
  const ordered = focus.map((id) => by.get(id)).filter((k): k is NonNullable<typeof k> => !!k);
  const strengths = ordered.filter((k) => pct(k) >= 0.75).slice(0, 3).map((k) => k.id as string);
  const friction = ordered
    .filter((k) => pct(k) < 0.4)
    .slice(0, 2)
    .map((k) => ({ id: k.id as string, softened: Boolean((k as { dosha_cancelled?: boolean }).dosha_cancelled) }));

  // Timing over the next 30 days, per stage (engine-only).
  const dates: string[] = [];
  let kind: StageInsight["timing"]["kind"] = "self_days";
  const today = opts.today ?? DateTime.now().setZone(opts.aPlace?.zone ?? "Asia/Kolkata").toISODate()!;
  const start = DateTime.fromISO(today);
  if (opts.aPlace) {
    if (stage === "planning_marriage" && opts.bPlace) {
      kind = "marriage_days";
      const months = [...new Set([0, 1, 2].map((i) => start.plus({ months: i }).toFormat("yyyy-MM")))];
      const end = start.plus({ days: 90 }).toISODate()!;
      const A = months.flatMap((mm) => purposeMonth(mm, [opts.aPlace!], "marriage"));
      const B = new Map(months.flatMap((mm) => purposeMonth(mm, [opts.bPlace!], "marriage")).map((d) => [d.date, d.tone]));
      for (const d of A) if (d.date > today && d.date <= end && d.tone === "favourable" && B.get(d.date) === "favourable") dates.push(d.date);
    } else {
      kind = stage === "single" || !opts.bPlace ? "self_days" : stage === "married" ? "couple_days" : "talk_days";
      for (let i = 1; i <= 30 && dates.length < 3; i++) {
        const iso = start.plus({ days: i }).toISODate()!;
        const qa = dayFacts(iso, opts.aPlace);
        if (!qa || (qa.taraSupport ?? 0) < 0 || qa.chandraHouse === 8) continue;
        if (kind === "self_days") {
          if ((qa.rank ?? 0) >= 2) dates.push(iso);
          continue;
        }
        const qb = dayFacts(iso, opts.bPlace!);
        if (!qb || (qb.taraSupport ?? 0) < 0 || qb.chandraHouse === 8) continue;
        if ((qa.rank ?? 0) + (qb.rank ?? 0) >= 3) dates.push(iso);
      }
    }
  }
  return {
    stage,
    total: m.total,
    band: m.band,
    approximate: Boolean(opts.approximate),
    emotional: emotionalOf(m.a.gana, m.b.gana),
    communication,
    strengths,
    friction,
    focus,
    timing: { kind, dates: dates.slice(0, 3) },
  };
}
