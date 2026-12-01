/** Decode v6 (MUH-12) shape as stored by the edge (content.decode6 → me_profile.decode6). */
export type Decode6Side = { headline: string; text: string; shows_in?: string };
/** v6.1: one `line` per topic. v6.0: headline/body/action. */
export type Decode6Topic = { topic_id: string; line?: string; headline?: string; body?: string; action?: string };
export const topicLine = (t: Decode6Topic) => t.line ?? t.body ?? "";
export type Decode6View = {
  version: string;
  locale: string;
  profile: {
    title: string;
    one_liner: string;
    why?: string;
    sides: { outer: Decode6Side; inner: Decode6Side; core: Decode6Side };
    misread: { seen_as: string; really: string };
    superpower: string;
    hidden_strength?: string;
    trap: string;
    trap_fix: string;
    week_lines: string[];
    chapter_line: string;
    share_line: string;
  };
  topics: Decode6Topic[];
  /** Most active topics first (order only, never shown as a score). */
  top: string[];
  topic_names: Record<string, string>;
};

export const DECODE6_TOPIC_ORDER = [
  "self", "money_family", "courage_siblings", "home_mother", "romance_children", "daily_work",
  "marriage_partners", "sudden_shared", "luck_mentors", "career", "gains_friends", "spending_letting_go",
];
/** Quick links so work, money and love are always one tap away. */
export const DECODE6_JUMPS: { key: string; topic: string }[] = [
  { key: "d6.jumpWork", topic: "career" },
  { key: "d6.jumpMoney", topic: "money_family" },
  { key: "d6.jumpLove", topic: "romance_children" },
];

/** Week index since a fixed Monday (changes every Monday, local time). */
export function weekIndex(now = new Date()): number {
  const monday = new Date(2024, 0, 1); // a Monday
  const days = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - monday.getTime()) / 86_400_000);
  return Math.floor(days / 7);
}
export function weekLine(lines: string[] | undefined, now = new Date()): string {
  const ls = (lines ?? []).filter((x) => typeof x === "string" && x.trim());
  return ls.length ? ls[((weekIndex(now) % ls.length) + ls.length) % ls.length] : "";
}

/** Top four open first, then the rest in life order; duplicates and unknown ids dropped. */
export function orderedTopics(d: Decode6View): { topic: Decode6Topic; open: boolean }[] {
  const byId = new Map(d.topics.map((t) => [t.topic_id, t]));
  const top = (d.top ?? []).filter((id) => byId.has(id)).slice(0, 4);
  const rest = DECODE6_TOPIC_ORDER.filter((id) => byId.has(id) && !top.includes(id));
  const extra = d.topics.map((t) => t.topic_id).filter((id) => !top.includes(id) && !rest.includes(id));
  return [...top.map((id) => ({ topic: byId.get(id)!, open: true })), ...[...rest, ...extra].map((id) => ({ topic: byId.get(id)!, open: false }))];
}
