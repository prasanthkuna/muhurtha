import { featureOn } from "./features";
/** MUH-16 v7: chart-grounded screens, on for every signed-in user (features.ts V7, t199u). Screens use v7 content only when the reading has it. */
export const v7User = (uid: string | null | undefined) => !!uid && featureOn("V7");

export type V7Line = { text: string; basis: string[]; why?: string[] };
export type V7Force = { planet: string; name: string; icon: string; text: string; basis: string[]; topic_id: string; why?: string[] };
export type V7Topic = { topic_id: string; name: string; text: string; basis: string[]; why?: string[] };
export type V7Lucky = { days: string[]; colours: { name: string; hex: string }[]; numbers: number[]; why: string; planets?: string[] };
export type V7Day = { house: number; variant?: number; title: string; text: string; do: string[]; avoid: string; basis: string[]; why?: string[] };
export type V7Sheet = { story: string; helps: string[]; pinches: string[]; try: string; basis: string[]; why?: string[] };
export type V7Chapter = {
  chapter_id: number; title?: string; text: string; basis: string[]; why?: string[]; tense?: string; kind?: string;
  age_from?: number; age_to?: number; start_iso?: string; end_iso?: string; md?: string; ad?: string; topics?: string[]; sheet?: V7Sheet;
};
export type V7ProTone = "support" | "cost" | "mixed";
/** MUH-16 Life map guide4/guide5 (content.v7.life.guide, version "guide4" | "guide5"; guide5 adds life areas): every chart fact from the shared Vedic engine, words from the model. */
export type V7GSky = { k: string; when: string; event: string; meaning: string; grade: string; start_iso: string };
export type V7GPlanet = { planet: string; sign?: string | null; house?: number | null; one_line: string; job: string; nature: string; rows: { k: string; v: string }[]; gist: string; func: number };
export type V7GArea = { id: string; h: number; outcome: "comes easily" | "mixed" | "needs work" | string };
export type V7GLifeArea = { id: string; h: number; strength: "strong" | "mixed" | "weak" | string; promise?: string; windows: { start_iso: string; end_iso: string; outcome: string; md: string; ad: string; tense: string }[] };
export type V7GSlice = { id: string; planet: string; start_iso: string; end_iso: string; tense: string; tone: V7ProTone; along: string; sky: V7GSky[]; title: string; line: string };
export type V7GAd = {
  id: string; planet: string; start_iso: string; end_iso: string; tense: string; tone: V7ProTone; along?: string; sky: V7GSky[];
  title: string; story: string; tip: string; suggestion: string; slices: V7GSlice[]; areas?: V7GArea[];
};
export type V7GMd = {
  id: string; planet: string; start_iso: string; end_iso: string; ages: string; age_from: number; tense: string;
  section: "early" | "recent" | "current" | "next" | "later"; tone: V7ProTone; title: string; gist: string; best_heavy: string;
  best: string | null; heavy: string | null; beats: { k: "opening" | "turning" | "ending"; when: string; text: string }[]; ads: V7GAd[]; areas?: V7GArea[];
};
export type V7RemedyItem = { planet: string; category: string; kind: string; text: string; why: string; day: string };
export type V7Balance = { lifelong: V7RemedyItem[]; phase: V7RemedyItem[]; daily: V7RemedyItem; stone: { planet: string; text: string } | null; stone_note: string; version: string };
export type V7Phase = { key: "previous" | "current" | "next"; ad_id: string; md: string; ad: string; start_iso: string; end_iso: string; geo: string; open: { start_iso: string; end_iso: string; label: string } | null; heavy: { start_iso: string; end_iso: string; label: string } | null; remedies: V7RemedyItem[] };
export type V7Guide4 = {
  version: "guide4" | "guide5"; locale: string; at: string; now_iso: string; age_now: number; exact: boolean;
  /** null when the birth time/place is unknown (audit P0: never a guessed rising sign). */
  lagna: string | null; moon_sign: string; star: string; pada: number | null; atmakaraka: string | null; lagna_known?: boolean; birth_state?: string | null;
  planets: V7GPlanet[]; yogas: { key: string; planets: string[]; name: string; gloss: string; cond?: string; weak: string | null }[]; d10: string | null;
  timeline: { planet: string; start_iso: string; end_iso: string; tone: V7ProTone; current: boolean }[]; mds: V7GMd[]; life_areas?: V7GLifeArea[]; phases?: V7Phase[];
};
/** MUH-16 pro1 (owner-only keys; screens render them only when present). */
export type V7ProDay = { date: string; star: string; star_name: string; tara: string; tara_good: boolean; from_moon: number; chandra_good: boolean; h: number; on: boolean; best: boolean; low: boolean };
export type V7TodayPro = { version: string; locale: string; md: string; ad: string; areas: { h: number; strength: string; on: string | null; cards: { h: number; variant: number; title: string; text: string; tip: string }[] }[]; tara: Record<string, string> };
export type V7CalendarPro = { version: string; locale: string; days: V7ProDay[]; months: { key: string; gist: string; best: string[]; best_on: string[] }[] };
export type V7BondPro = { version: string; locale: string; rows: { h: number; strength: string; on: string | null; line: string; next: { start_iso: string; end_iso: string; outcome: string; md: string; ad: string }[] }[] };
export type V7View = {
  book?: import("./consultation").Consultation;
  story?: import("./story").StoryView;
  deep?: import("./deep").DeepView;
  version: string;
  locale: "en" | "te" | "hi";
  decode?: {
    title: V7Line; hook: V7Line;
    sides: Record<"outer" | "inner" | "core", { headline: string; text: string; basis: string[]; why?: string[] }>;
    misread: { seen_as: string; really: string; basis: string[]; why?: string[] };
    forces: V7Force[]; gift: V7Line; trap: V7Line & { fix: string }; share: V7Line;
    topics: V7Topic[]; top: string[]; lucky: V7Lucky; balance?: V7Balance;
  };
  life?: { guide?: V7Guide4 | { version?: string }; chapters: V7Chapter[]; moves: V7Topic[]; current_chapter_id: number | null; stages?: { key: string; label: string; age_from: number; age_to: number; chapter_ids: number[] }[] };
  today?: { days: V7Day[]; period: V7Line; weeks?: V7Line[] };
  today_pro?: V7TodayPro; calendar_pro?: V7CalendarPro; bond_pro?: V7BondPro;
  calendar?: { days: { date: string; house: number; from_moon: number }[]; purposes: Record<string, { icon: string; label: string }>; months: { key: string; text: string; runs?: { house: number; from: number; to: number }[] }[] };
  bond?: { headline: V7Line; needs: V7Line; click: (V7Line & { label: string })[]; rub: V7Line & { label: string; fix: string } };
};


/** The Moon-house entry for a date (YYYY-MM-DD) from the precomputed calendar. */
export function v7DayFor(v: V7View, date: string): { date: string; house: number; from_moon: number } | null {
  return v.calendar?.days.find((d) => d.date === date) ?? null;
}

/** Plain names for the life-stretch forces (no planet names on v7 screens). */
export const FORCE_NAME: Record<string, { en: string; te: string }> = {
  sun: { en: "Self-respect", te: "ఆత్మగౌరవం" }, moon: { en: "Heart and mind", te: "మనసు" },
  mars: { en: "Drive", te: "దూకుడు" }, mercury: { en: "Sharp mind", te: "బుర్ర, మాట" },
  jupiter: { en: "Wisdom and luck", te: "తెలివి, అదృష్టం" }, venus: { en: "Love and pleasures", te: "ప్రేమ, సరదాలు" },
  saturn: { en: "Patience and grit", te: "ఓర్పు, కష్టం" }, rahu: { en: "Big hungers", te: "పెద్ద ఆశలు" },
  ketu: { en: "Letting go", te: "వదిలేసే గుణం" },
};
export const forceName = (lord: string, locale: string) => {
  const f = FORCE_NAME[(lord ?? "").toLowerCase()];
  return f ? (locale === "te" ? f.te : f.en) : "";
};

const NAV_TE: Record<string, string> = { "nav.decode": "జాతకం", "nav.life": "దశలు", "nav.calendar": "క్యాలెండర్", "nav.bond": "బంధం", "nav.today": "ఈరోజు", "nav.ask": "అడగండి" };
const NAV_EN: Record<string, string> = { "nav.decode": "Reading", "nav.life": "Life map", "nav.calendar": "Calendar", "nav.today": "Today", "nav.ask": "Ask" };
export function v7NavLabel(key: string, locale: string, uid: string | null | undefined, fallback: string): string {
  if (!v7User(uid)) return fallback;
  return (locale === "te" ? NAV_TE[key] : locale === "en" ? NAV_EN[key] : undefined) ?? fallback;
}

const addDays = (d: string, n: number) => {
  const t = new Date(`${d}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
/** The Today card for a date: variant 1 when the same life area also had yesterday (so two days in a row never read the same). */
export function v7CardFor(v: V7View, date: string): V7Day | null {
  const day = v7DayFor(v, date);
  if (!day || !v.today) return null;
  let run = 0;
  for (let i = 1; i < 4; i++) { const p = v7DayFor(v, addDays(date, -i)); if (p?.house === day.house) run++; else break; }
  const want = run % 2;
  return v.today.days.find((x) => x.house === day.house && (x.variant ?? 0) === want) ?? v.today.days.find((x) => x.house === day.house) ?? null;
}
export const v7AddDays = addDays;
/** This week's line for the current chapter (four per month). */
export function v7WeekLine(v: V7View, date: string): V7Line | null {
  const ws = v.today?.weeks;
  if (!ws?.length) return v.today?.period ?? null;
  return ws[Math.min(ws.length - 1, Math.floor((Number(date.slice(8, 10)) - 1) / 7))];
}
const WEEKDAY_PLANET = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];
export function v7LuckyDay(v: V7View, date: string): boolean {
  const ps = v.decode?.lucky?.planets ?? [];
  return ps.includes(WEEKDAY_PLANET[new Date(`${date}T12:00:00Z`).getUTCDay()]);
}
export function v7MonthYear(iso: string | undefined, locale: string): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString(locale === "te" ? "te-IN" : "en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

/** One day, one reading across Today, Ask and Share. Stored cards can arrive out of order. */
export function readingForDate(v: V7View, date: string) {
  const days = v.calendar_pro?.days;
  const day = days?.find(d => d.date === date);
  if (day && days && v.calendar_pro?.locale === v.locale && v.today_pro?.locale === v.locale) {
    const cards = v.today_pro.areas.find(a => a.h === day.h)?.cards.filter(c => c?.text && c?.title) ?? [];
    if (cards.length) {
      let run = 0;
      while (run < 3 && days.some(d => d.date === addDays(date, -run - 1) && d.h === day.h)) run++;
      const ordered = [...cards].sort((a,b) => a.variant - b.variant);
      return ordered[run % ordered.length];
    }
  }
  const base = v7CardFor(v,date);
  return base ? { title: base.title, text: base.text, tip: base.do?.[0] } : null;
}

export function currentPeriod(v?: V7View | null, now = Date.now()) {
  const guide = v?.life?.guide;
  if (!guide || !("mds" in guide)) return;
  const live = (x: { start_iso: string; end_iso: string }) => Date.parse(x.start_iso) <= now && now < Date.parse(x.end_iso);
  const md = guide.mds.find(live);
  const ad = md?.ads.find(live);
  if (md && ad) return { md, ad };
}
