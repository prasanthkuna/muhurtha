/**
 * One birth-details context for every screen and for Ask: what is confirmed, what is likely
 * (with a share), and what is unknown. Deterministic; no LLM.
 *  - time: exact | range (a rough window) | unknown ("Don't know my time" or nothing)
 *  - star: confirmed (exact time, or the user entered it) | likely (sampled from the range)
 *  - time-dependent parts (lagna houses, Navamsa, Arudha) only when the time is exact.
 */
import { DateTime } from "luxon";
import { estimateTimeline } from "./timeline_estimate.ts";
import { moonSiderealLongitudeDeg, nakshatraMetaFromSiderealLon } from "./ephemeris.ts";
import { NAKSHATRAS, nakshatraIndex } from "./vimshottari.ts";

export const LIKELY_SHOW_BOTH_BELOW = 0.7;

export type BirthCertaintyInput = {
  date_of_birth: string | null;
  exact_birth_time: string | null;
  time_bucket: string | null;
  janma_nakshatra: string | null;
  nakshatra_pada?: number | null;
  birth_timezone?: string | null;
};

export type StarOption = { nakshatra: string; pada: number | null; share: number };

export type BirthCertainty = {
  time: "exact" | "range" | "unknown";
  star_status: "confirmed" | "likely" | "unknown";
  star: StarOption | null;
  /** Below 70%: the runner-up too, so screens show both. */
  alt: StarOption | null;
  show_both: boolean;
  /** Lagna-house content, Navamsa and Arudha need the exact time. */
  time_dependent_ok: boolean;
  /** Ask the user to confirm or add details. */
  nudge: boolean;
};

export function birthCertainty(bi: BirthCertaintyInput | null, zoneFallback = "Asia/Kolkata"): BirthCertainty {
  const none: BirthCertainty = { time: "unknown", star_status: "unknown", star: null, alt: null, show_both: false, time_dependent_ok: false, nudge: true };
  if (!bi?.date_of_birth) return none;
  const zone = bi.birth_timezone || zoneFallback;
  const bucket = bi.time_bucket && bi.time_bucket !== "unknown" ? bi.time_bucket : null;
  const time: BirthCertainty["time"] = bi.exact_birth_time ? "exact" : bucket ? "range" : "unknown";
  const userStar = nakshatraIndex(bi.janma_nakshatra);
  if (bi.exact_birth_time) {
    let t = String(bi.exact_birth_time).trim();
    if (/^\d{1,2}:\d{2}$/.test(t)) t += ":00";
    const dt = DateTime.fromISO(`${String(bi.date_of_birth).slice(0, 10)}T${t}`, { zone });
    const meta = dt.isValid ? nakshatraMetaFromSiderealLon(moonSiderealLongitudeDeg(dt.toUTC().toJSDate())) : null;
    const star = userStar != null
      ? { nakshatra: NAKSHATRAS[userStar], pada: bi.nakshatra_pada ?? meta?.pada ?? null, share: 1 }
      : meta ? { nakshatra: NAKSHATRAS[meta.idx], pada: meta.pada, share: 1 } : null;
    return { time, star_status: star ? "confirmed" : "unknown", star, alt: null, show_both: false, time_dependent_ok: true, nudge: false };
  }
  if (userStar != null) {
    return {
      time, star_status: "confirmed", star: { nakshatra: NAKSHATRAS[userStar], pada: bi.nakshatra_pada ?? null, share: 1 },
      alt: null, show_both: false, time_dependent_ok: false, nudge: false,
    };
  }
  const est = estimateTimeline(String(bi.date_of_birth).slice(0, 10), zone, bucket);
  if (!est) return { ...none, time };
  const e = est.estimate;
  const star = { nakshatra: NAKSHATRAS[e.nak], pada: e.pada, share: e.star_share };
  const alt = e.second_nak != null && e.second_share > 0 ? { nakshatra: NAKSHATRAS[e.second_nak], pada: null, share: e.second_share } : null;
  const showBoth = e.star_share < LIKELY_SHOW_BOTH_BELOW && alt != null;
  return { time, star_status: "likely", star, alt: showBoth ? alt : null, show_both: showBoth, time_dependent_ok: false, nudge: true };
}

/** Candidate stars to evaluate (one when confirmed; the likely star plus the runner-up below 70%). */
export function candidateStars(c: BirthCertainty): string[] {
  if (!c.star) return [];
  return c.show_both && c.alt ? [c.star.nakshatra, c.alt.nakshatra] : [c.star.nakshatra];
}

/** One plain English line for prompts (Ask, readings): never states a likely star as fact. */
export function certaintyPromptLine(c: BirthCertainty): string {
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const time = c.time === "exact" ? "Birth time: exact." : c.time === "range" ? "Birth time: a rough window only (not exact)." : "Birth time: unknown.";
  const star = c.star_status === "confirmed" && c.star
    ? `Birth star: ${c.star.nakshatra} (confirmed).`
    : c.star_status === "likely" && c.star
    ? c.show_both && c.alt
      ? `Birth star: not confirmed; likely ${c.star.nakshatra} (${pct(c.star.share)}) or ${c.alt.nakshatra} (${pct(c.alt.share)}). Say "likely", never state it as fact.`
      : `Birth star: not confirmed; likely ${c.star.nakshatra} (${pct(c.star.share)}). Say "likely", never state it as fact.`
    : "Birth star: unknown.";
  const td = c.time_dependent_ok ? "" : " Do not mention rising sign (lagna), houses from lagna, Navamsa or Arudha: they need the exact birth time.";
  return `${time} ${star}${td}`;
}
