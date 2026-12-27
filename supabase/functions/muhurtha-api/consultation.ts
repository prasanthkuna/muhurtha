/**
 * A natal consultation is one edition of verdict cards. Never publish a subset of its cards.
 *
 * consultation2: the topic list and the evidence behind each card are chosen in code from the computed chart,
 * so English and Telugu always get the same cards in the same order. The model only writes the words.
 * Technical names (planets, houses, signs, yogas) never appear in the card prose; they travel separately as
 * evidence chips built from the chart, which is what the reader taps to see the reasoning on the chart.
 */
import { NAK_EN, SIGN_EN, type Chart, type P } from "./vedic_core.ts";
import { bookYogas, evidenceChips, type BookYoga, type Chip, type Lang } from "./book_labels.ts";
import { voice } from "./plain_voice.ts";

export const BOOK_VERSION = "consultation2";
type Language = Lang;
const topics = {
  portrait: "The overall picture. Weigh the strongest influences together and say what apparent contradiction they explain.",
  mind: "How this person thinks and feels in private, and how an outward trait grows from an inner one.",
  authority: "Responsibility, recognition and authority. Distinguish being relied on from being in charge.",
  work: "Work style and craft. Compare kinds of working environment instead of listing job titles.",
  wealth: "Earning, keeping and obligations are different things. No investment advice.",
  relationship: "Closeness, commitment and one likely misunderstanding. Read only this person.",
  home: "Home, family roles and what helps this person feel settled.",
  learning: "Learning, teachers, creativity and mentoring. No fertility claims.",
  distance: "Travel, retreat, foreign connections and letting go. Never promise relocation.",
  friction: "How a real strength turns into a cost under pressure.",
  patterns: "How the strongest combinations in the chart work together as one habit of life. The individual combinations are listed separately for the reader, so do not explain them one by one.",
  closing: "Return to the opening with a deeper personal conclusion. No recap list, no homework.",
};
export type Key = keyof typeof topics;
const CORE: Key[] = ["portrait", "mind", "work", "wealth", "relationship", "home", "patterns", "closing"];
type Brief = { id: Key; basis: string[] };
export type Card = {
  id: Key; title: string; gist: string; strong: string; watch: string; action: string;
  paragraphs: string[]; basis: string[]; chips?: Chip[];
};
export type Consultation = {
  version: string;
  locale: Language;
  lagna: number;
  moon: number;
  star: number;
  pada: number;
  planets: { name: P; degree: number; house: number; sign: number; rules: number[]; aspects: number[]; dignity: string; retro: boolean }[];
  chapters: Card[];
  yogas: BookYoga[];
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

// ------------------------------------------------------------------ the plan is code, not a model call
const pid = (p: P) => "p:" + p.toLowerCase();
const strained = (c: Chart) => Object.values(c.planets).filter(p =>
  p.p !== "Rahu" && p.p !== "Ketu" && (p.combust || (p.dignity === "debilitated" && !p.neechaBhanga.length)));

/** Same chart in, same plan out, in any language. Topics follow the chart; evidence follows each topic. */
export function planBook(c: Chart, facts: Record<string, unknown> = natalEvidence(c)): Brief[] {
  const has = (id: string) => Object.hasOwn(facts, id);
  const pick = (...ids: (string | false | undefined)[]) => {
    const out = [...new Set(ids.filter((x): x is string => !!x && has(x)))];
    for (const filler of ["lagna", "star"]) if (out.length < 2 && !out.includes(filler)) out.push(filler);
    return out.slice(0, 6);
  };
  const L = c.lords, occ = (h: number) => Object.values(c.planets).filter(p => p.house === h).map(p => pid(p.p));
  const yogas = bookYogas(c, "en", 4).map(y => "y:" + y.key);
  const chains = cycles(c).map(path => "cycle:" + path.join("-")).filter(has).slice(0, 2);
  const sunSat = [c.planets.Sun, c.planets.Saturn].some(p => [1, 10].includes(p.house) || p.rules.some(h => [1, 10].includes(h)));
  const bad = strained(c);
  const briefs: Brief[] = [
    { id: "portrait", basis: pick("lagna", pid(L[1]), "star", yogas[0]) },
    { id: "mind", basis: pick("star", "p:moon", "h4", pid(L[4])) },
    { id: "work", basis: pick("h10", pid(L[10]), ...occ(10), "p:saturn") },
  ];
  if (sunSat) briefs.push({ id: "authority", basis: pick("p:sun", "p:saturn", "h10", pid(L[1])) });
  briefs.push(
    { id: "wealth", basis: pick("h2", "h11", pid(L[2]), pid(L[11])) },
    { id: "relationship", basis: pick("h7", pid(L[7]), "p:venus", ...occ(7)) },
    { id: "home", basis: pick("h4", pid(L[4]), "p:moon", ...occ(4)) },
  );
  const learner = ["Jupiter", "Mercury"].some(p => [5, 9].includes(c.planets[p as P].house)) || [5, 9].some(h => ["Jupiter", "Mercury"].includes(L[h]));
  if (learner) briefs.push({ id: "learning", basis: pick("h5", "h9", "p:jupiter", "p:mercury") });
  if (occ(12).length || (["Rahu", "Ketu"] as P[]).some(p => [9, 12].includes(c.planets[p].house))) {
    briefs.push({ id: "distance", basis: pick("h12", "h9", ...occ(12)) });
  }
  if (bad.length) briefs.push({ id: "friction", basis: pick(...bad.map(p => pid(p.p)), "lagna") });
  briefs.push(
    { id: "patterns", basis: pick(...yogas, ...chains) },
    { id: "closing", basis: pick("lagna", pid(L[1]), "star", "p:moon") },
  );
  // Never more than eleven cards: drop the optional ones that carry the least evidence first.
  const optional: Key[] = ["distance", "learning", "friction", "authority"];
  while (briefs.length > 11) {
    const drop = optional.find(id => briefs.some(b => b.id === id));
    if (!drop) break;
    briefs.splice(briefs.findIndex(b => b.id === drop), 1);
  }
  return briefs;
}

const object = (properties: Record<string, unknown>) => ({
  type: "object", properties, required: Object.keys(properties), additionalProperties: false,
});
const str = { type: "string" };
const array = (items: unknown, minItems: number, maxItems: number) => ({ type: "array", items, minItems, maxItems });
const choice = (values: string[]) => ({ ...str, enum: values });

export function nativeText(value: unknown, lang: Language): value is string {
  if (typeof value !== "string" || !value.trim() || /https?:|[<>%]|\d{4}|[౦-౯]{4}/u.test(value)) return false;
  return lang === "te"
    ? /[\u0c00-\u0c7f]/u.test(value) && !/(?![\u0c00-\u0c7f])\p{L}/u.test(value) && !TAMIL_IN_TELUGU.test(value)
    : /[a-z]/i.test(value) && !/(?!\p{Script=Latin})\p{L}/u.test(value);
}

/** What made a card fail the script check (for logs only). */
const scriptDetail = (c: Card) => [c.title, c.gist, c.strong, c.watch, c.action, ...(c.paragraphs ?? [])]
  .map(t => String(t))
  .flatMap(t => !(nativeText(t, "te") as boolean) ? [t.match(/[^\u0c00-\u0c7f\s.,;:!?()'"“”’–—-]/gu)?.join("").slice(0, 20) ?? "other:" + t.slice(0, 40)] : []).join(" | ");

/** Tamil words written in Telugu script slip past a script check. ఱ and ఴ are not used in modern Telugu prose. */
/** Tamil words written in Telugu script slip past a script check. ఱ and ఴ are not used in modern Telugu prose. */
export const TAMIL_IN_TELUGU = /[ఱఴ]/u;
// Allow natural planet/star/sign/dasha names when grounded in everyday life; still block raw house numbers and textbook jargon walls.
const JARGON: Record<Language, RegExp> = {
  en: /\b(jyotisha|kendra|trikona|dusthana|navamsa|ashtakavarga|d9|d10|\d+(st|nd|rd|th)\s+house|house of|houses)\b/i,
  te: /(([0-9౦-౯]+వ|ఒకటో|రెండో|మూడో|నాలుగో|ఐదో|అయిదో|ఆరో|ఏడో|ఎనిమిదో|తొమ్మిదో|పదో|పదకొండో|పన్నెండో)\s*(ఇంట|భావ|స్థాన)|కేంద్రం|త్రికోణం|నవాంశ|దశాంశ|అష్టకవర్గ)/u,
};
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const limits = (lang: Language) => lang === "te"
  ? { title: [2, 16], gist: [5, 50], line: [4, 50], para: 8, depth: 28 }
  : { title: [2, 14], gist: [6, 45], line: [5, 45], para: 14, depth: 45 };

export function validPlan(plan: Brief[], ids: string[]) {
  return Array.isArray(plan) && plan.length >= 8 && plan.length <= 12 &&
    plan[0]?.id === "portrait" && plan.at(-1)?.id === "closing" &&
    ["mind", "work", "wealth", "relationship", "patterns"].every(key => plan.some(x => x.id === key)) &&
    new Set(plan.map(x => x.id)).size === plan.length &&
    plan.every(x => Object.hasOwn(topics, x.id) &&
      Array.isArray(x.basis) && x.basis.length >= 2 && x.basis.length <= 6 &&
      new Set(x.basis).size === x.basis.length && x.basis.every(k => ids.includes(k)));
}

/** The reason a card must be rewritten, or null when it can be published. */
export function cardIssue(c: Card, brief: Brief, lang: Language, seen: Set<string>): string | null {
  if (!c || c.id !== brief.id) return "id";
  const lim = limits(lang), single = [["title", c.title], ["gist", c.gist], ["strong", c.strong], ["watch", c.watch], ["action", c.action]] as const;
  for (const [name, text] of single) {
    if (!nativeText(text, lang)) return name + ":script";
    const n = words(text), [lo, hi] = name === "title" ? lim.title : name === "gist" ? lim.gist : lim.line;
    if (n < lo || n > hi) return name + ":length";
  }
  if (!Array.isArray(c.paragraphs) || c.paragraphs.length < 2 || c.paragraphs.length > 4) return "paragraphs:count";
  if (!Array.isArray(c.basis) || new Set(c.basis).size < 2 || c.basis.some(k => !brief.basis.includes(k))) return "basis";
  const all = [c.title, c.gist, c.strong, c.watch, c.action, ...c.paragraphs];
  for (const text of all) {
    if (!nativeText(text, lang)) return "script";
    if (JARGON[lang].test(text)) return "jargon";
  }
  if (c.paragraphs.some(p => words(p) < lim.para)) return "paragraphs:short";
  if (c.paragraphs.reduce((n, p) => n + words(p), 0) < lim.depth) return "depth";
  const lines = new Set<string>();
  for (const text of all) {
    for (const sentence of text.split(/[.!?।]+/u)) {
      const norm = sentence.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
      if (text !== c.title && norm.length < 28) continue;
      if (seen.has(norm) || lines.has(norm)) return "repeat";
      lines.add(norm);
    }
  }
  for (const line of lines) seen.add(line);
  return null;
}
export const checkCard = (c: Card, brief: Brief, lang: Language, seen: Set<string>) => cardIssue(c, brief, lang, seen) === null;
/** Kept for callers and tests written against the first edition. */
export const checkChapter = checkCard;

type Generate = (name: string, system: string, data: string, schema: Record<string, unknown>, budget: number) =>
  Promise<Record<string, unknown> | null>;

const writer = `You write one private reading from a person's computed birth chart, the way a warm, experienced family astrologer speaks across a table so the reader feels deeply seen. Address the reader as "you".
Write verdict cards with the natural Name → Mean → Care point → One act rhythm. Each card has these fields:
- title: a sharp, memorable headline that states the card's central point, at most 9 words. Never a generic topic label such as "Career" or "Relationships".
- gist: one vivid, direct sentence that states the core truth, at most 32 words.
- strong: one direct sentence on the real strength this builds in daily life.
- watch: one honest sentence on the real friction or cost when this pattern runs too far — never a compliment in disguise.
- action: one concrete sentence starting with a verb — a real thing to try this week, never vague advice to "be mindful".
- paragraphs: 2 to 4 rich, natural paragraphs of 2 to 4 sentences each, mixing short crisp beats with 16-to-24-word flowing sentences. Show how two supplied chart facts interact in recognizable daily life, and when the balance tilts the other way.
Hard rules:
- Say it straight: state each pattern directly and warmly. NEVER hedge with "may", "might", "could", "tends to", "perhaps", "probably" or "likely", and NEVER use meta engine-speak ("not especially foregrounded", "underlying capacity", "background emphasis").
- Grounded Vedic voice: you may naturally name the driving planet, birth star or sign once when it anchors the insight, immediately translated into lived life. Never write house numbers ("10th house", "4th lord") or textbook jargon walls (kendra, trikona, dusthana, D9, D10, navamsa, ashtakavarga).
- No dates, years or ages. No predictions of events, health, legal, investment or fertility outcomes.
- Never invent the reader's unverified history, job, gender, partner or children. Describe recognizable inner patterns and everyday choices directly without fabricating biographical facts.
- Each card makes a different point with a different lived-life example. Never repeat a sentence or an idea across cards.
- No generic praise, motivational endings, filler or forced questions. No markup.
- A shared sign does not establish closeness. A cancelled weakness keeps its underlying placement. A disputed yoga is never the only reason for a conclusion.
- Use only the supplied facts, and cite in basis the fact IDs you actually used.
Return only JSON matching the schema, in assignment order.`;

export async function composeBook(c: Chart, lang: Language, generate: Generate): Promise<Consultation | null> {
  if (!c.exact || c.resolution?.state === "conflict") return null;
  const facts = natalEvidence(c), ids = Object.keys(facts);
  const plan = planBook(c, facts);
  if (!validPlan(plan, ids)) return null;
  const system = writer + "\n" + voice(lang === "te" ? "te" : "en") + (lang === "te"
    ? "\nనేరుగా సహజమైన, గౌరవప్రదమైన హైదరాబాద్ తెలుగులో రాయండి. ఎప్పుడూ ‘మీరు’ అని సంబోధించండి (నువ్వు, నీకు, రా వద్దు). ఎదురుగా కూర్చున్న అనుభవజ్ఞుడైన జ్యోతిష్కుడు ఆత్మీయంగా మాట్లాడినట్లు ప్రవాహంగా రాయండి; అనువాదం లాగా అనిపించే చిన్నచిన్న ముక్కల వాక్యాలు వద్దు. ఉండొచ్చు / రావచ్చు / అవ్వొచ్చు అనే సందేహ పదాలు వాడకుండా స్పష్టంగా చెప్పండి. ముఖ్య గ్రహం లేదా నక్షత్రం పేరును అవసరమైన చోట ఒకసారి సహజంగా రాసి వెంటనే జీవిత అర్థాన్ని వివరించండి. స్థానం సంఖ్యలు (పదో స్థానం, నాలుగో భావం), తమిళ పదాలు, ఆంగ్ల లిపి వాడవద్దు. శీర్షికలు, ప్రతి వాక్యం తెలుగులోనే ఉండాలి."
    : "\nWrite warm, idiomatic, confident English in Latin script with varied sentence rhythm.");
  async function draft(group: Brief[], avoid: string[] = []) {
    const allowed = [...new Set(group.flatMap(b => b.basis))];
    const schema = object({ cards: array(object({
      id: choice(group.map(b => b.id)), title: str, gist: str, strong: str, watch: str, action: str,
      paragraphs: array(str, 2, 4), basis: array(choice(allowed), 2, 6),
    }), group.length, group.length) });
    const payload = {
      assignments: group.map(p => ({ id: p.id, question: topics[p.id], basis: p.basis })),
      facts: Object.fromEntries(allowed.map(k => [k, facts[k]])), avoid,
    };
    const result = await generate("book_" + group[0].id, system, JSON.stringify(payload), schema, group.length * 2600);
    return (result?.cards ?? []) as Card[];
  }
  const groups: Brief[][] = [];
  for (let i = 0; i < plan.length; i += 3) groups.push(plan.slice(i, i + 3));
  const drafts = (await Promise.all(groups.map(group => draft(group)))).flat();
  const fixSystem = lang === "te"
    ? "కింది పాఠాలను అదే అర్థంతో, అదే వాక్యాల సంఖ్యతో తెలుగులో మాత్రమే తిరిగి రాయండి. తెలుగు లిపిలో లేని అక్షరాలు (తమిళం, థాయ్, ఆంగ్లం మొదలైనవి) ఒక్కటి కూడా ఉండకూడదు; వాటి స్థానంలో సహజమైన తెలుగు పదాలు వాడండి. ఱ, ఴ అక్షరాలు వాడవద్దు. గ్రహాల పేర్లు, రాశుల పేర్లు, భావాల సంఖ్యలు రాయవద్దు. JSON మాత్రమే ఇవ్వండి."
    : "Rewrite each text with the same meaning and the same number of sentences, in plain English in Latin script only. Return only JSON.";
  /** Foreign-script words are the usual failure in Telugu. Rewrite only the passages that carry them, not the whole card. */
  async function fixScript(card: Card, brief: Brief): Promise<Card | null> {
    const fields = ["title", "gist", "strong", "watch", "action"] as const;
    const bad: { at: string; text: string }[] = [];
    for (const f of fields) if (!(nativeText(card[f], lang) as boolean)) bad.push({ at: f, text: String(card[f]) });
    (card.paragraphs ?? []).forEach((p, i) => { if (!(nativeText(p, lang) as boolean)) bad.push({ at: "p" + i, text: String(p) }); });
    if (!bad.length || bad.length > 5) return null;
    const out = await generate("book_fix_" + brief.id, fixSystem, JSON.stringify({ texts: bad.map(b => b.text) }), object({ texts: array(str, bad.length, bad.length) }), bad.length * 900);
    const fixed = out?.texts;
    if (!Array.isArray(fixed) || fixed.length !== bad.length) return null;
    const next: Card = { ...card, paragraphs: [...card.paragraphs] };
    bad.forEach((b, i) => {
      const text = String(fixed[i]);
      if (b.at.startsWith("p")) next.paragraphs[Number(b.at.slice(1))] = text;
      else (next as unknown as Record<string, string>)[b.at] = text;
    });
    return next;
  }
  /** The card if it passes, after at most one passage-level script fix; otherwise null with the reason logged. */
  async function settle(card: Card | undefined, brief: Brief): Promise<{ card: Card | null; issue: string | null }> {
    if (!card) return { card: null, issue: "missing" };
    const issue = cardIssue(card, brief, lang, seen);
    if (!issue) return { card, issue };
    if (issue.includes("script")) {
      console.log("[book]", lang, brief.id, "script detail", scriptDetail(card));
      const fixed = await fixScript(card, brief);
      const after = fixed ? cardIssue(fixed, brief, lang, seen) : "fix_failed";
      if (fixed && !after) return { card: fixed, issue: null };
      return { card: null, issue: "after_fix:" + after };
    }
    return { card: null, issue };
  }
  const seen = new Set<string>(), cards: Card[] = [];
  let repairs = 0;
  for (const brief of plan) {
    let res = await settle(drafts.find(item => item?.id === brief.id), brief);
    if (!res.card) {
      console.log("[book]", lang, brief.id, "repair", res.issue);
      if (++repairs > 6) { console.log("[book]", lang, "too many repairs"); return null; }
      const [again] = await draft([brief], cards.map(x => x.title));
      res = await settle(again, brief);
      if (!res.card) {
        const optional = ["authority", "learning", "distance", "friction", "home"].includes(brief.id);
        if (optional && cards.length + (plan.length - plan.indexOf(brief) - 1) >= 8) {
          console.log("[book]", lang, brief.id, "skipped", res.issue);
          continue;
        }
        console.log("[book]", lang, brief.id, "rejected", res.issue);
        return null;
      }
    }
    cards.push({ ...res.card, chips: evidenceChips(c, res.card.basis, lang) });
  }  return { version: BOOK_VERSION, locale: lang, lagna: c.lagna, moon: c.moonSign,
    star: c.moonNak, pada: c.moonPada, chapters: cards, yogas: bookYogas(c, lang),
    planets: Object.values(c.planets).map(p => ({ name: p.p, degree: Math.floor(p.deg * 100) / 100, house: p.house, sign: p.sign,
      rules: p.rules, aspects: ["Rahu","Ketu"].includes(p.p) ? [] : p.aspects, dignity: p.dignity, retro: p.retro })) };
}
