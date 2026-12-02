/** MUH-16 v7: chart-grounded screens (owner allowlist only; other users never get v7 content). */
export const V7_USERS = new Set(["c8b27487-fd8e-4039-a4d1-d6a6764c401f", "20d5024d-c00c-4382-8d2c-c7d54e395a4d"]);
export const v7User = (uid: string | null | undefined) => !!uid && V7_USERS.has(uid);

export type V7Line = { text: string; basis: string[]; why?: string[] };
export type V7Force = { planet: string; name: string; icon: string; text: string; basis: string[]; topic_id: string; why?: string[] };
export type V7Topic = { topic_id: string; name: string; text: string; basis: string[]; why?: string[] };
export type V7Lucky = { days: string[]; colours: { name: string; hex: string }[]; numbers: number[]; why: string };
export type V7Day = { house: number; title: string; text: string; do: string[]; avoid: string; basis: string[]; why?: string[] };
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
  life?: { chapters: { chapter_id: number; text: string; basis: string[]; why?: string[] }[]; moves: V7Topic[]; current_chapter_id: number | null };
  today?: { days: V7Day[]; period: V7Line };
  calendar?: { days: { date: string; house: number; from_moon: number }[]; purposes: Record<string, { icon: string; label: string }>; months: { key: string; text: string }[] };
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
