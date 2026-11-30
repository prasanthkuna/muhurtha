/**
 * Children & family (engine-only, no LLM):
 *  - family-planning outlook as life-phase THEMES only (now / next / later). Never dates,
 *    months or years for conception, pregnancy or birth: the payload carries codes only, and
 *    `assertNoFamilyDates` guards it in tests and at runtime.
 *  - family chapters and timings for saved charts (chapter lords, next chapter month, today's tone)
 *  - parent–child match framing from the two Moon stars.
 */
import { DateTime } from "luxon";
import { ashtakoota } from "./koota.ts";
import { antardashasInMahadasha, type MdSegment } from "./vimshottari.ts";
import { stageInsight } from "./bond_stage.ts";

export type FamilyPhase = { slot: "now" | "next" | "later"; lord: string; theme: string };

/** Family-life theme per sub-period lord (gentle, never about conceiving). */
const LORD_THEME: Record<string, string> = {
  Jupiter: "guidance_growth",
  Moon: "nurture_home",
  Venus: "harmony_celebration",
  Mercury: "learning_planning",
  Sun: "responsibility",
  Mars: "energy_decisions",
  Saturn: "patient_building",
  Rahu: "change_keep_simple",
  Ketu: "rest_inner",
};

export function familyOutlook(segments: MdSegment[], now: Date): FamilyPhase[] {
  const ads = segments.flatMap((md) => antardashasInMahadasha(md));
  const i = ads.findIndex((a) => a.start.getTime() <= now.getTime() && a.end.getTime() > now.getTime());
  if (i < 0) return [];
  const slots: FamilyPhase["slot"][] = ["now", "next", "later"];
  return ads.slice(i, i + 3).map((a, k) => ({ slot: slots[k], lord: a.adLord, theme: LORD_THEME[a.adLord] ?? "patient_building" }));
}

const DATEISH = /\d|\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/i;
/** Runtime + test guard: the family-planning payload must never carry a date-like value. */
export function assertNoFamilyDates(phases: FamilyPhase[]): FamilyPhase[] {
  for (const p of phases) for (const v of Object.values(p)) if (DATEISH.test(String(v))) throw new Error("family outlook must not carry dates");
  return phases;
}

export type MemberTiming = { md: string; ad: string; next_lord: string | null; next_month: string | null };
export function memberTiming(segments: MdSegment[], now: Date): MemberTiming | null {
  const md = segments.find((s) => s.start.getTime() <= now.getTime() && s.end.getTime() > now.getTime());
  if (!md) return null;
  const ads = antardashasInMahadasha(md);
  const ad = ads.find((a) => a.start.getTime() <= now.getTime() && a.end.getTime() > now.getTime()) ?? ads[0];
  const nextAd = ads[ads.indexOf(ad) + 1] ?? null;
  const nextMd = segments[segments.indexOf(md) + 1] ?? null;
  const nextStart = nextAd ? nextAd.start : nextMd?.start ?? null;
  return {
    md: md.lord,
    ad: ad.adLord,
    next_lord: nextAd ? nextAd.adLord : nextMd?.lord ?? null,
    next_month: nextStart ? DateTime.fromJSDate(nextStart).toFormat("yyyy-MM") : null,
  };
}

export function parentChildMatch(parent: { nak: number; pada: number }, child: { nak: number; pada: number }, approximate: boolean) {
  const m = ashtakoota(parent, child);
  const ins = stageInsight(parent, child, "married", { approximate });
  return { total: m.total, band: m.band, emotional: ins.emotional, communication: ins.communication, strengths: ins.strengths.slice(0, 2), approximate };
}

/** Prompt rule for Ask and every family surface. */
export const FAMILY_PROMPT_RULE =
  "Family planning: speak only in general life-phase themes (support, home, readiness, patience). Never give, hint at, or estimate any date, month, year, dasha window or period for conception, pregnancy or childbirth, even when asked directly; never predict a baby's sex or outcomes. Suggest a doctor for health questions.";

/** Validator for model text: a sentence about pregnancy/conception/birth that also carries timing. */
const FAMILY_TERMS = /pregnan|conceiv|concepti|fertil|childbirth|have (a|another) (baby|child)|baby (will|is going to|may) (come|arrive|be born)|(child|baby) (will be|is) born|గర్భ|ప్రెగ్నెన్సీ|పిల్లలు పుట్ట|బిడ్డ పుట్ట|సంతాన ప్రాప్తి|సంతానం కలుగ|गर्भ|प्रेग्नेंसी|गर्भधारण|संतान प्राप्ति|संतान (होगी|का योग)|बच्चा (होगा|पैदा)/i;
const TIMING_TERMS = /\d|month|year|week|date|period|window|phase|dasha|soon|after|before|between|next|this (year|month)|time for|నెల|సంవత్సర|ఏడాది|తేదీ|సమయం|దశ|వారం|త్వరలో|తర్వాత|ముందు|महीन|साल|वर्ष|तारीख|समय|दशा|हफ़्त|जल्द|बाद|पहले/i;
export function familyTimingProblem(sentence: string): boolean {
  return FAMILY_TERMS.test(sentence) && TIMING_TERMS.test(sentence);
}
