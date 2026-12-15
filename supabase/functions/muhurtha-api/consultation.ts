/** A natal consultation is one edition. Never publish a subset of its chapters. */
import { NAK_EN, SIGN_EN, type Chart, type P } from "./vedic_core.ts";

export const BOOK_VERSION = "consultation1";
type Language = "en" | "te";
const topics = {
  portrait: "Open with your assessment. Weigh the dominant influences together. What apparent contradiction does this explain?",
  mind: "Moon, nakshatra and emotional life. Describe a private experience behind an outward trait.",
  authority: "Recognition, hierarchy and authority. Distinguish responsibility from control. Weigh relevant dignity exceptions.",
  work: "Professional strengths and craft. Compare work environments, not a list of job predictions.",
  wealth: "Distinguish earning, saving and financial obligations. No investment advice.",
  enterprise: "Compare employment and ownership if supported. Identify a practical tradeoff.",
  relationship: "Intimacy, commitment and a possible misunderstanding. Read only this person.",
  learning: "Learning, teachers, creativity or mentoring. No fertility claims.",
  home: "Home, family roles, and what may help this reader feel settled.",
  distance: "Travel, retreat, foreign connections or expenditure. Never promise relocation.",
  friction: "How a specific strength might become a liability under pressure.",
  patterns: "Weigh important combinations, what qualifies them, and what stands without disputed rules.",
  closing: "Return to the opening with a deeper personal conclusion. No recap list or generic homework.",
};
type Key = keyof typeof topics;
type Brief = { id: Key; angle: string; basis: string[] };
type Chapter = { id: Key; title: string; paragraphs: string[]; basis: string[] };
export type Consultation = {
  version: string;
  locale: Language;
  lagna: number;
  moon: number;
  star: number;
  pada: number;
  planets: { name: P; degree: number; house: number; sign: number; rules: number[]; aspects: number[] }[];
  chapters: Chapter[];
};

export function cycles(c: Chart) {
  const found = new Map<string, number[]>();
  for (let start = 1; start <= 12; start++) {
    const path: number[] = [];
    let n = start;
    while (!path.includes(n) && n >= 1 && n <= 12) {
      path.push(n);
      n = c.planets[c.lords[n]].house;
    }
    if (n !== start || path.length < 2) continue;
    const key = [...path].sort((a,b) => a-b).join("-");
    if (!found.has(key)) found.set(key, path);
  }
  return [...found.values()];
}

export function natalEvidence(c: Chart) {
  const facts: Record<string, unknown> = {
    lagna: SIGN_EN[c.lagna],
    star: { moon: SIGN_EN[c.moonSign], nakshatra: NAK_EN[c.moonNak], pada: c.moonPada },
  };
  for (const p of Object.values(c.planets)) {
    facts["p:" + p.p.toLowerCase()] = {
      sign: SIGN_EN[p.sign], house: p.house, rules: p.rules, dispositor: p.dispositor,
      dignity: p.dignity, cancellation: p.neechaBhanga, combust: p.combust,
      aspects: p.p === "Rahu" || p.p === "Ketu" ? [] : p.aspects,
      navamsa: SIGN_EN[p.d9],
    };
  }
  for (const [h, lord] of Object.entries(c.lords)) {
    facts["h" + h] = { lord, placed: c.planets[lord].house };
  }
  for (const path of cycles(c)) facts["cycle:" + path.join("-")] = path.concat(path[0]);
  for (const y of c.yogas) facts["y:" + y.key] = { name: y.name, rule: y.cond, qualification: y.weak || null };
  return facts;
}

const object = (properties: Record<string, unknown>) => ({
  type: "object", properties, required: Object.keys(properties), additionalProperties: false,
});
const str = { type: "string" };
const array = (items: unknown, minItems: number, maxItems: number) => ({ type: "array", items, minItems, maxItems });
const choice = (values: string[]) => ({ ...str, enum: values });
const id = choice(Object.keys(topics));

export function nativeText(value: unknown, lang: Language): value is string {
  if (typeof value !== "string" || !value.trim() || /https?:|[<>%]|\d{4}|[౦-౯]{4}/u.test(value)) return false;
  return lang === "te"
    ? /[\u0c00-\u0c7f]/u.test(value) && !/(?![\u0c00-\u0c7f])\p{L}/u.test(value)
    : /[a-z]/i.test(value) && !/(?!\p{Script=Latin})\p{L}/u.test(value);
}

export function validPlan(plan: Brief[], ids: string[]) {
  return Array.isArray(plan) && plan.length >= 8 && plan.length <= 12 &&
    plan[0]?.id === "portrait" && plan.at(-1)?.id === "closing" &&
    ["mind", "work", "wealth", "relationship", "patterns"].every(key => plan.some(x => x.id === key)) &&
    new Set(plan.map(x => x.id)).size === plan.length &&
    plan.every(x => Object.hasOwn(topics, x.id) && !!x.angle?.trim() &&
      Array.isArray(x.basis) && x.basis.length >= 2 && x.basis.length <= 6 &&
      new Set(x.basis).size === x.basis.length && x.basis.every(k => ids.includes(k)));
}

export function checkChapter(c: Chapter, brief: Brief, lang: Language, seen: Set<string>) {
  if (!c || c.id !== brief.id || !nativeText(c.title,lang) || !Array.isArray(c.paragraphs) ||
    c.paragraphs.length < 3 || c.paragraphs.length > 6 ||
    !Array.isArray(c.basis) || new Set(c.basis).size < 2 ||
    c.basis.some(k => !brief.basis.includes(k))) return false;
  const lines = new Set<string>();
  for (const text of [c.title, ...c.paragraphs]) {
    if (!nativeText(text, lang)) return false;
    for (const sentence of text.split(/[.!?।]+/u)) {
      const norm = sentence.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
      if (text !== c.title && norm.length < 28) continue;
      if (seen.has(norm) || lines.has(norm)) return false;
      lines.add(norm);
    }
  }
  if (c.paragraphs.join(" ").split(/\s+/).length < (lang === "te" ? 48 : 80)) return false;
  for (const line of lines) seen.add(line);
  return true;
}

type Generate = (name: string, system: string, data: string, schema: Record<string, unknown>, budget: number) =>
  Promise<Record<string, unknown> | null>;

const writer = `Write a private, in-depth Parashari Jyotisha consultation. Address the reader directly.
Begin with your considered assessment. Choose the influences that deserve weight and explain how they interact.
Develop the assigned question in connected paragraphs. Explain a house ruler's role, its placement and any
countervailing aspect or rule when relevant. Show how a second fact changes the interpretation.
Introduce Sanskrit names naturally and explain their significance for this person. Preserve the precise
qualification of every yoga you use. A shared sign does not establish closeness. Do not quantify strength.
Move from chart reasoning to a recognizable experience. Use hypothetical illustrations, never invented history.
Vary rhythm and length. Let the strongest sections breathe. No generic praise, generic advice, filler, forced
questions, motivational endings, formulas, markup or labels in prose. Never repeat an example or conclusion.
A repeated planet must explain a different consequence. Leave current periods, forecasts and dates to Life Map.
Never assume occupation, gender, partner, children, wealth or events. No health, legal, investment or fertility
predictions. Interpret traditional symbolism conditionally. Use only assigned evidence. No additional yogas.
Choose a heading that expresses this chapter's real argument or the reader's question. Do not use generic topic labels. For the opening, say which two to four influences carry the most weight and why. If a cancellation rule applies, the underlying sign placement remains unchanged. A disputed yoga is never the sole reason for a conclusion.
Use 3–6 substantial paragraphs per chapter, aiming for 180–300 English words or the natural Telugu equivalent.
Return only JSON matching the schema, in assignment order. Cite only the fact IDs actually used in basis.`;

export async function composeBook(c: Chart, lang: Language, generate: Generate): Promise<Consultation | null> {
  if (!c.exact || c.resolution?.state === "conflict") return null;
  const facts = natalEvidence(c);
  const ids = Object.keys(facts);
  const planned = await generate("book_outline",
    "Plan one coherent personal consultation in English. Choose 8–12 unique chapters. Begin with portrait, finish with closing. Include mind, work, wealth, relationship and patterns. Rank the middle by evidence. Give each a distinct interpretive angle that includes the conclusion, a different everyday illustration, and 2–6 unique supporting IDs. Build around the two to four most consequential relationships. Prefer converging independent factors. Prioritize links, exceptions and tensions without inventing contradictions. A house cycle and its dispositor cycle may be the same evidence. Include the Moon star for mind when appropriate. Return JSON only.",
    JSON.stringify({ topics, facts }), object({ plan: array(object({ id, angle: str, basis: array(choice(ids), 2, 6) }), 8, 12) }), 4000);
  const plan = planned?.plan as Brief[];
  if (!validPlan(plan, ids)) return null;
  const system = writer + (lang === "te"
    ? "\nనేరుగా తెలుగులో రాయండి. పాఠకుడిని ‘మీరు’ అని సంబోధించండి. జాతకం చూస్తూ ఎదురుగా కూర్చున్న వ్యక్తికి వివరించినట్లు సహజంగా రాయండి. గ్రహాల పేర్లు, భావాలు, యోగాల అర్థాలు సందర్భంలోనే చెప్పండి. అనువాద వాక్యాలు, ఆంగ్ల లిపి, అనవసర గ్రాంథిక భాష వద్దు. శీర్షికలు కూడా తెలుగులోనే రాయండి."
    : "\nWrite idiomatic, thoughtful English. Use Latin script, including for Jyotisha terms.");
  async function draft(group: Brief[], avoid: string[] = []) {
    const allowed = [...new Set(group.flatMap(b => b.basis))];
    const schema = object({ chapters: array(object({
      id: choice(group.map(b => b.id)), title: str, paragraphs: array(str, 3, 6), basis: array(choice(allowed), 2, 6),
    }), group.length, group.length) });
    const payload = { outline: plan.map(p => [p.id, p.angle]),
      assignments: group.map(p => ({ ...p, question: topics[p.id] })),
      facts: Object.fromEntries(allowed.map(k => [k, facts[k]])), avoid };
    const result = await generate("book_" + group[0].id, system, JSON.stringify(payload), schema, group.length * 3600);
    return (result?.chapters ?? []) as Chapter[];
  }
  const groups: Brief[][] = [];
  for (let i = 0; i < plan.length; i += 3) groups.push(plan.slice(i, i + 3));
  const drafts = (await Promise.all(groups.map(group => draft(group)))).flat();
  const seen = new Set<string>(), chapters: Chapter[] = [];
  let repairs = 0;
  for (const brief of plan) {
    let chapter = drafts.find(item => item.id === brief.id);
    if (!chapter || !checkChapter(chapter, brief, lang, seen)) {
      if (++repairs > 2) return null;
      [chapter] = await draft([brief], chapters.map(x => x.title));
      if (!chapter || !checkChapter(chapter, brief, lang, seen)) return null;
    }
    chapters.push(chapter);
  }
  return { version: BOOK_VERSION, locale: lang, lagna: c.lagna, moon: c.moonSign,
    star: c.moonNak, pada: c.moonPada, chapters,
    planets: Object.values(c.planets).map(p => ({ name: p.p, degree: Math.floor(p.deg * 100) / 100, house: p.house, sign: p.sign,
      rules: p.rules, aspects: ["Rahu","Ketu"].includes(p.p) ? [] : p.aspects })) };
}
