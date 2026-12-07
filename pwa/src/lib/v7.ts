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
/** MUH-16 Life map Pro (content.v7.life.pro): code-made dates and tones, model-written words. */
export type V7LifePro = {
  version: string; locale: string; at: string; now_iso: string;
  arc: { id: string; start_iso: string; end_iso: string; tone: V7ProTone; title: string }[];
  phases: { id: string; chapter_id: number; start_iso: string; end_iso: string; tense: string; tone: V7ProTone; areas: string[]; area_names: string[]; title: string; text: string; more: string; why: string[] }[];
  turning_points: { id: string; kind: "past" | "next"; area: string; area_name: string; from_iso: string; to_iso: string; peak_iso: string; title: string; text: string; tip: string; why: string[] }[];
  now: { chapter_id: number; start_iso: string; end_iso: string; title: string; text: string } | null;
  slices: { id: string; start_iso: string; end_iso: string; tense: string; tone: V7ProTone; title: string; text: string; why: string[] }[];
  tracks: { id: string; name: string; windows: { start_iso: string; end_iso: string; strength: number }[]; now: boolean; text: string; why: string[] }[];
};
/** MUH-16 Life map Vedic Guide (content.v7.life.guide): Mahadasha flow from code, words from the model. */
export type V7GuideAd = {
  id: string; planet: string; start_iso: string; end_iso: string; tense: string; detail: boolean; tone: V7ProTone;
  good_at: string; nature: string; rules: string[]; sits: string; relation: string;
  window: { month_iso: string; area: string; kind: string } | null;
  title: string; story: string; tip: string; suggestion?: string;
  slices?: { id: string; planet: string; start_iso: string; end_iso: string; tense: string; tone: V7ProTone; relation: string; title: string; line: string; job?: string; sky?: V7GuideSky[] }[];
  /** guide3 (t174u): code-written short card */
  job?: string; along?: string; sky?: V7GuideSky[]; theme?: string[];
};
export type V7GuideSky = { k: string; when: string; event: string; meaning: string; falls_in?: string };
export type V7GuideMd = {
  id: string; planet: string; start_iso: string; end_iso: string; age_from: number; age_to: number; tense: string;
  section: "early" | "recent" | "current" | "next" | "later"; tone: V7ProTone;
  good_at: string; nature: string; rules: string[]; sits: string; dignity: string; moon: string; title: string; gist: string; ads: V7GuideAd[];
  /** guide3 (t174u): code-written Mahadasha card + model verdict */
  one_line?: string; job?: string; placed?: { k: string; v: string }[]; verdict?: string; best_heavy?: string; sky?: V7GuideSky[];
};
export type V7LifeGuide = {
  version: string; locale: string; at: string; now_iso: string; age_now: number; lagna: string; moon_sign: string;
  star: { name: string; lord: string } | null; walk: { jupiter: string; saturn: string };
  areas: { name: string; vedic: string }[]; mds: V7GuideMd[];
};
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
  life?: { guide?: V7LifeGuide; pro?: V7LifePro; chapters: V7Chapter[]; moves: V7Topic[]; current_chapter_id: number | null; stages?: { key: string; label: string; age_from: number; age_to: number; chapter_ids: number[] }[] };
  today?: { days: V7Day[]; period: V7Line; weeks?: V7Line[] };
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
