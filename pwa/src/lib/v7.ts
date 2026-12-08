/** MUH-16 v7: chart-grounded screens (owner allowlist only; other users never get v7 content). */
export const V7_USERS = new Set(["c8b27487-fd8e-4039-a4d1-d6a6764c401f", "20d5024d-c00c-4382-8d2c-c7d54e395a4d"]);
export const v7User = (uid: string | null | undefined) => !!uid && V7_USERS.has(uid);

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
export type V7GPlanet = { planet: string; one_line: string; job: string; nature: string; rows: { k: string; v: string }[]; gist: string; func: number };
export type V7GArea = { id: string; h: number; outcome: "comes easily" | "mixed" | "needs work" | string };
export type V7GLifeArea = { id: string; h: number; strength: "strong" | "mixed" | "weak" | string; promise: string; windows: { start_iso: string; end_iso: string; outcome: string; md: string; ad: string; tense: string }[] };
export type V7GSlice = { id: string; planet: string; start_iso: string; end_iso: string; tense: string; tone: V7ProTone; along: string; sky: V7GSky[]; title: string; line: string };
export type V7GAd = {
  id: string; planet: string; start_iso: string; end_iso: string; tense: string; tone: V7ProTone; along: string; sky: V7GSky[];
  title: string; story: string; tip: string; suggestion: string; slices: V7GSlice[]; areas?: V7GArea[];
};
export type V7GMd = {
  id: string; planet: string; start_iso: string; end_iso: string; ages: string; age_from: number; tense: string;
  section: "early" | "recent" | "current" | "next" | "later"; tone: V7ProTone; title: string; gist: string; best_heavy: string;
  best: string | null; heavy: string | null; beats: { k: "opening" | "turning" | "ending"; when: string; text: string }[]; ads: V7GAd[]; areas?: V7GArea[];
};
export type V7Guide4 = {
  version: "guide4" | "guide5"; locale: string; at: string; now_iso: string; age_now: number; exact: boolean;
  lagna: string; moon_sign: string; star: string; pada: number; atmakaraka: string;
  planets: V7GPlanet[]; yogas: { key: string; planets: string[]; name: string; gloss: string; cond: string; weak: string }[]; d10: string | null;
  timeline: { planet: string; start_iso: string; end_iso: string; tone: V7ProTone; current: boolean }[]; mds: V7GMd[]; life_areas?: V7GLifeArea[];
};
/** MUH-16 pro1 (owner-only keys; screens render them only when present). */
export type V7ProDay = { date: string; star: string; star_name: string; tara: string; tara_good: boolean; from_moon: number; chandra_good: boolean; h: number; on: boolean; best: boolean; low: boolean };
export type V7TodayPro = { version: string; locale: string; md: string; ad: string; areas: { h: number; strength: string; on: string | null; cards: { h: number; variant: number; title: string; text: string; tip: string }[] }[]; tara: Record<string, string> };
export type V7CalendarPro = { version: string; locale: string; days: V7ProDay[]; months: { key: string; gist: string; best: string[]; best_on: string[] }[] };
export type V7BondPro = { version: string; locale: string; headline: string; needs: string; click: { label: string; text: string }[]; rub: { label: string; text: string; fix: string } | null; rows: { h: number; strength: string; on: string | null; line: string; next: { start_iso: string; end_iso: string; outcome: string; md: string; ad: string }[] }[] };
export type V7View = {
  version: string;
  locale: "en" | "te" | "hi";
  decode?: {
    title: V7Line; hook: V7Line;
    sides: Record<"outer" | "inner" | "core", { headline: string; text: string; basis: string[]; why?: string[] }>;
    misread: { seen_as: string; really: string; basis: string[]; why?: string[] };
    forces: V7Force[]; gift: V7Line; trap: V7Line & { fix: string }; share: V7Line;
    topics: V7Topic[]; top: string[]; lucky: V7Lucky;
  };
  life?: { guide?: V7Guide4 | { version?: string }; chapters: V7Chapter[]; moves: V7Topic[]; current_chapter_id: number | null; stages?: { key: string; label: string; age_from: number; age_to: number; chapter_ids: number[] }[] };
  today?: { days: V7Day[]; period: V7Line; weeks?: V7Line[] };
  today_pro?: V7TodayPro; calendar_pro?: V7CalendarPro; bond_pro?: V7BondPro;
  calendar?: { days: { date: string; house: number; from_moon: number }[]; purposes: Record<string, { icon: string; label: string }>; months: { key: string; text: string; runs?: { house: number; from: number; to: number }[] }[] };
  bond?: { headline: V7Line; needs: V7Line; click: (V7Line & { label: string })[]; rub: V7Line & { label: string; fix: string } };
};

export const TOPIC_ICON: Record<string, string> = {
  self: "🌿", money_family: "💰", courage_siblings: "📣", home_mother: "🏠", romance_children: "💞", daily_work: "🛠️",
  marriage_partners: "🤝", sudden_shared: "🌀", luck_mentors: "🧭", career: "🏛️", gains_friends: "🌐", spending_letting_go: "🌙",
};

/** The Moon-house entry for a date (YYYY-MM-DD) from the precomputed calendar. */
export function v7DayFor(v: V7View, date: string): { date: string; house: number; from_moon: number } | null {
  return v.calendar?.days.find((d) => d.date === date) ?? null;
}

/** Plain names for the life-stretch forces (no planet names on v7 screens). */
export const FORCE_NAME: Record<string, { en: string; te: string; icon: string }> = {
  sun: { en: "Self-respect", te: "ఆత్మగౌరవం", icon: "☀️" }, moon: { en: "Heart and mind", te: "మనసు", icon: "🌙" },
  mars: { en: "Drive", te: "దూకుడు", icon: "🔥" }, mercury: { en: "Sharp mind", te: "బుర్ర, మాట", icon: "💬" },
  jupiter: { en: "Wisdom and luck", te: "తెలివి, అదృష్టం", icon: "🧭" }, venus: { en: "Love and pleasures", te: "ప్రేమ, సరదాలు", icon: "💞" },
  saturn: { en: "Patience and grit", te: "ఓర్పు, కష్టం", icon: "⛰️" }, rahu: { en: "Big hungers", te: "పెద్ద ఆశలు", icon: "🌀" },
  ketu: { en: "Letting go", te: "వదిలేసే గుణం", icon: "🍃" },
};
export const forceName = (lord: string, locale: string) => {
  const f = FORCE_NAME[(lord ?? "").toLowerCase()];
  return f ? (locale === "te" ? f.te : f.en) : "";
};

/** Owner-only Telugu tab names (no borrowed English): మీరు / జీవిత పటం / రోజులు / బంధం / ఈరోజు. */
const NAV_TE: Record<string, string> = { "nav.decode": "మీరు", "nav.life": "జీవిత పటం", "nav.calendar": "రోజులు", "nav.bond": "బంధం", "nav.today": "ఈరోజు" };
export function v7NavLabel(key: string, locale: string, uid: string | null | undefined, fallback: string): string {
  return v7User(uid) && locale === "te" && NAV_TE[key] ? NAV_TE[key] : fallback;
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
