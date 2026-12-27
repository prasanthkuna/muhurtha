/**
 * deep1: calculated facts -> one interpretation and editorial plan -> native-language writing
 * -> one evidence-based review -> targeted repair of failing cards only.
 * Stored at content.v7.deep, beside content.v7.story, which is never touched. Owner trial only.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import { chartForReading } from "./life_guide.ts";
import { call, type Ctx } from "./v7.ts";
import { type Chart, type P } from "./vedic_core.ts";
import { GRAHA_KEYS } from "./grahas.ts";
import { chartSnap, STORY_TRIAL_DEFAULT, type StoryChart } from "./story.ts";
import { type VoiceLocale } from "./plain_voice.ts";
import { REMEDY_TABLE } from "./remedy_tables.ts";
import { buildFacts, CATEGORIES, type Category, DAY, type DeepFacts, type Fact, type Horizon, isoDay, type TimeWindow } from "./deep_facts.ts";
import { remedyOptions, RULES, starRules } from "./deep_rules.ts";

export const DEEP_VERSION = "deep1";
export type DeepLocale = VoiceLocale;
export const SCREENS = ["you", "past", "future", "calendar"] as const;
export type Screen = typeof SCREENS[number];
export type Depth = "lead" | "full" | "brief";
export type Insight = {
  id: string; category: Category; screen: Screen; depth: Depth; window: string;
  meaning: string; reasoning: string; facts: string[]; limitations: string; advice: string; remedy: string;
};
export type DeepPlan = { version: typeof DEEP_VERSION; now: string; insights: Insight[]; missing: string[] };
export type DeepCard = {
  id: string; category: Category; screen: Screen; depth: Depth; horizon: Horizon | "";
  title: string; body: string[]; advice: string; remedy: string;
  when: string; start: string; end: string;
};
export type DeepReading = {
  version: typeof DEEP_VERSION; locale: DeepLocale; now: string; exact: boolean; dates: DeepFacts["dates"];
  you: DeepCard[]; past: DeepCard[]; future: DeepCard[]; calendar: DeepCard[];
  chart: StoryChart;
};
export type Issue = { id: string; locale: DeepLocale; kind: string; issue: string };
export type Generate = (locale: DeepLocale, name: string, system: string, data: string, schema: Record<string, unknown>, budget: number) => Promise<Record<string, unknown> | null>;

export function deepAllowed(profileId: string | null | undefined, env: (k: string) => string | undefined = (k) => Deno.env.get(k)) {
  if ((env("DEEP") ?? "on").trim().toLowerCase() === "off") return false;
  return profileId === STORY_TRIAL_DEFAULT;
}

const obj = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const str = { type: "string" };
const en = (values: readonly string[]) => ({ type: "string", enum: [...values] });
const arr = (items: unknown, min: number, max: number) => ({ type: "array", items, minItems: min, maxItems: max });
const txt = (v: unknown) => typeof v === "string" ? v.trim() : "";

const HORIZONS: Record<Screen, Horizon[]> = { you: [], past: ["past"], future: ["month", "year", "chapter"], calendar: ["calendar"] };

// ------------------------------------------------------------------ dates
const MON: Record<DeepLocale, string[]> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  te: ["జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జులై", "ఆగస్టు", "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్"],
  hi: ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"],
};
export function whenLabel(w: TimeWindow, f: Pick<DeepFacts, "dates" | "zone">, L: DeepLocale) {
  const a = DateTime.fromMillis(w.s, { zone: f.zone }), b = DateTime.fromMillis(Math.max(w.s, w.e - DAY), { zone: f.zone });
  const m = MON[L];
  const near = w.horizon === "month" || w.horizon === "calendar" || w.horizon === "year";
  if (f.dates === "stage" && !near) {
    const r = w.age === w.ageEnd ? `${w.age}` : `${w.age}–${w.ageEnd}`;
    return L === "te" ? `${r} ఏళ్ల వయసులో` : L === "hi" ? `${r} साल की उम्र में` : `Around age ${r}`;
  }
  if (f.dates !== "month" && !near) {
    const r = a.year === b.year ? `${a.year}` : `${a.year}–${b.year}`;
    return L === "te" ? `సుమారు ${r}` : L === "hi" ? `लगभग ${r}` : `Around ${r}`;
  }
  if (f.dates === "month" && (w.horizon === "month" || w.horizon === "calendar")) {
    const left = a.year === b.year ? `${a.day} ${m[a.month - 1]}` : `${a.day} ${m[a.month - 1]} ${a.year}`;
    return `${left} – ${b.day} ${m[b.month - 1]} ${b.year}`;
  }
  const left = `${m[a.month - 1]} ${a.year}`, right = `${m[b.month - 1]} ${b.year}`;
  const r = left === right ? left : `${left} – ${right}`;
  if (f.dates !== "month") return L === "te" ? `సుమారు ${r}` : L === "hi" ? `लगभग ${r}` : `Around ${r}`;
  return r;
}

// ------------------------------------------------------------------ 2. interpretation and editorial plan
const MODE_LINE: Record<DeepFacts["mode"], string> = {
  exact: "Birth time is exact.",
  approximate: "Birth time is approximate. There is no Lagna; houses are from the Moon. Lean on certain facts and state limitations.",
  known_star: "Only the birth date and birth star are known. There is no Lagna; houses are from the Moon. Lean on certain facts and state limitations.",
  date_only: "Only the birth date is known. There is no Lagna. Build mainly on facts marked certain and say plainly where timing or detail is broad.",
};

export function interpretPrompt(f: DeepFacts) {
  return [
    "You are a knowledgeable, kind traditional Indian Jyotishi. Read this whole chart and plan one personal reading.",
    MODE_LINE[f.mode],
    "Find what is most distinctive about this person. Connect several facts for every insight and reconcile supporting and conflicting indicators, naming the contrast where two parts of the chart pull different ways. Use nakshatra, pada, D9 and D10 to refine.",
    "Do not use a fixed number of insights per category. Give the strongest combinations the most depth (lead, full) and keep weaker ones brief. Cover each of work, money, relationships, family, children, learning and travel on the you screen at least briefly.",
    "Screens: you = lifelong patterns, opening with the most distinctive combination or contrast; past = one insight for every past window, saying what changed from the one before and fitting the person's age then; future = what changes next, with at least one insight each for the coming month, the coming year and the major chapters ahead; calendar = a few actionable timing insights for specific purposes.",
    "Each insight belongs to one screen only. Never repeat the same idea elsewhere.",
    "meaning: the interpretation in plain English with no astrology terms, as possibilities rather than certainties. reasoning: the chart logic in one or two lines. facts: ids of the supporting facts. limitations: what weakens or qualifies it, or empty.",
    "advice: one specific practical step only when genuinely useful, else empty. Never on past. remedy: a planet from the remedy list only when a traditional practice truly fits that period or area, else none.",
    "window: the id of the timing window for past, future and calendar; empty for you.",
    "Do not invent life events, promise outcomes, or give medical or financial guarantees. Facts marked uncertain must not carry an insight.",
    "Traditional rules:\n" + RULES,
    "Nakshatras in this chart: " + starRules(f),
  ].join("\n\n");
}

function factLine(x: Fact) { return `${x.id}${x.certainty === "certain" ? "" : ` [${x.certainty}]`}: ${x.text}`; }

export function interpretPayload(f: DeepFacts) {
  return JSON.stringify({
    today: isoDay(f.now, f.zone), age: f.age, birth_details: f.mode, date_precision: f.dates,
    facts: f.facts.map(factLine),
    windows: f.windows.map((w) => `${w.id} | ${w.horizon} | ${whenLabel(w, f, "en")} | age ${w.age}-${w.ageEnd}${w.certainty === "certain" ? "" : ` | ${w.certainty}`} | ${w.facts.join(" ")}`),
    remedies: remedyOptions(),
  });
}

const PLAN_SCHEMA = obj({
  insights: arr(obj({
    category: en(CATEGORIES), screen: en(SCREENS), depth: en(["lead", "full", "brief"]), window: str,
    meaning: str, reasoning: str, facts: arr(str, 1, 10), limitations: str, advice: str, remedy: en(["none", ...GRAHA_KEYS]),
  }), 8, 48),
});

/** Keeps only insights that stand on real facts and real windows, then gives each a stable id. */
export function normalizePlan(raw: unknown, f: DeepFacts): DeepPlan {
  const byId = new Map(f.facts.map((x) => [x.id, x]));
  const wins = new Map(f.windows.map((w) => [w.id, w]));
  const items = Array.isArray((raw as { insights?: unknown })?.insights) ? (raw as { insights: Record<string, unknown>[] }).insights : [];
  const out: Insight[] = [];
  const count: Record<string, number> = {};
  const usedPast = new Set<string>();
  for (const it of items) {
    const category = txt(it.category) as Category, screen = txt(it.screen) as Screen;
    if (!CATEGORIES.includes(category) || !SCREENS.includes(screen)) continue;
    const meaning = txt(it.meaning);
    if (!meaning) continue;
    const facts = [...new Set((Array.isArray(it.facts) ? it.facts : []).map(txt))].filter((id) => byId.has(id) && byId.get(id)!.kind !== "category");
    if (!facts.length || facts.every((id) => byId.get(id)!.certainty === "uncertain")) continue;
    let window = "";
    if (screen !== "you") {
      const w = wins.get(txt(it.window));
      if (!w || !HORIZONS[screen].includes(w.horizon)) continue;
      if (screen === "past") { if (usedPast.has(w.id)) continue; usedPast.add(w.id); }
      window = w.id;
    }
    const depth = (["lead", "full", "brief"].includes(txt(it.depth)) ? txt(it.depth) : "full") as Depth;
    const remedy = screen !== "past" && (GRAHA_KEYS as readonly string[]).includes(txt(it.remedy)) ? txt(it.remedy) : "";
    const key = screen === "past" ? window : `${screen}_${category}${window ? "_" + window.split("_").pop() : ""}`;
    count[key] = (count[key] ?? 0) + 1;
    const id = screen === "past" ? key : `${key}_${count[key]}`;
    out.push({ id, category, screen, depth, window, meaning, reasoning: txt(it.reasoning), facts, limitations: txt(it.limitations), advice: screen === "past" ? "" : txt(it.advice), remedy });
  }
  const rank: Record<Depth, number> = { lead: 0, full: 1, brief: 2 };
  const ws = (i: Insight) => wins.get(i.window)?.s ?? 0;
  const hOrder: Record<string, number> = { month: 0, year: 1, chapter: 2, calendar: 3, past: 0 };
  out.sort((a, b) => {
    const d = SCREENS.indexOf(a.screen) - SCREENS.indexOf(b.screen);
    if (d) return d;
    if (a.screen === "you") return rank[a.depth] - rank[b.depth];
    if (a.screen === "past") return ws(b) - ws(a);
    return (hOrder[wins.get(a.window)!.horizon] - hOrder[wins.get(b.window)!.horizon]) || ws(a) - ws(b);
  });
  const missing: string[] = [];
  for (const c of CATEGORIES) if (c !== "self" && !out.some((i) => i.screen === "you" && i.category === c)) missing.push(`you.${c}`);
  for (const w of f.windows) if (w.horizon === "past" && !usedPast.has(w.id)) missing.push(w.id);
  for (const h of ["month", "year", "chapter"] as Horizon[]) if (f.windows.some((w) => w.horizon === h) && !out.some((i) => i.screen === "future" && wins.get(i.window)?.horizon === h)) missing.push(`future.${h}`);
  return { version: DEEP_VERSION, now: new Date(f.now).toISOString(), insights: out, missing };
}

export async function interpret(f: DeepFacts, gen: Generate): Promise<DeepPlan | null> {
  const raw = await gen("en", "deep_plan", interpretPrompt(f), interpretPayload(f), PLAN_SCHEMA, 24000);
  if (!raw) return null;
  const plan = normalizePlan(raw, f);
  return plan.insights.length ? plan : null;
}

// ------------------------------------------------------------------ 3. native-language writing
const VOICE: Record<DeepLocale, string> = {
  en: "Write in warm, natural Indian English, like a trusted elder talking to this person across the table. No corporate or self-help language.",
  te: "నేరుగా తెలుగులోనే ఆలోచించి రాయండి, ఇంగ్లీష్ నుంచి అనువదించకండి. విజయవాడ, గుంటూరు, గోదావరి, వైజాగ్ వైపు ఇంట్లో మాట్లాడే సహజమైన ఆంధ్ర తెలుగు వాడండి. ఎప్పుడూ గౌరవంగా మీరు, -ండి. ప్లాన్, ఆఫీస్, టైమ్, టెన్షన్ లాంటి రోజువారీ మాటలు వాడొచ్చు. గ్రాంథికం, బిగుసుకుపోయిన అనువాద పదాలు (యొక్క, మరియు, తద్వారా, ప్రణాళిక, కలదు) వద్దు. తెలుగు లిపి మాత్రమే. అంకెలు 2026 లాగా రాయండి.",
  hi: "सीधे हिंदी में सोचकर लिखें, अंग्रेज़ी से अनुवाद न करें। रोज़मर्रा की सहज, गर्मजोशी भरी हिंदी, आप के साथ। भारी संस्कृत शब्द नहीं। सिर्फ़ देवनागरी। अंक 2026 जैसे लिखें।",
};
const SCREEN_LINE: Record<Screen, string> = {
  you: "You screen: lifelong patterns. The first card is the opening and should feel strikingly personal.",
  past: "Past screen: look back on how those years may have felt for someone of that age. No advice. Do not end every card the same way.",
  future: "Future screen: what may change in this stretch compared with before. Speak of possibilities.",
  calendar: "Calendar: what this stretch is good for, or what to hold off on, for a specific purpose.",
};

export function writerPrompt(L: DeepLocale, screen: Screen) {
  return [
    "Write these approved insights for someone who knows nothing about astrology.",
    VOICE[L],
    SCREEN_LINE[screen],
    "Keep exactly the meaning given, including its limitations. Add no new claims or advice. Be concrete and specific to this person.",
    "No astrology terms. No forced metaphors, motivational filler, invented life events, guaranteed outcomes, or medical or financial promises. Honest uncertainty such as may or likely is welcome.",
    "Let depth decide length: lead and full cards can run to a couple of paragraphs, brief cards stay short. Titles are short and specific.",
    "Dates appear on the card already, so do not repeat them. Fill advice and remedy only when the insight supplies them, otherwise leave them empty.",
  ].join("\n");
}

function remedyFor(p: string, L: DeepLocale) {
  if (!p) return "";
  const r = REMEDY_TABLE[p as P];
  return `${r.weekday[L]} · ${r.deity[L]} · ${r.daana[L]} · ${r.seva[L]}`;
}

function writerItem(i: Insight, f: DeepFacts, L: DeepLocale) {
  const w = f.windows.find((x) => x.id === i.window);
  return {
    id: i.id, category: i.category, depth: i.depth, meaning: i.meaning, limitations: i.limitations,
    advice: i.advice, remedy: remedyFor(i.remedy, L),
    ...(w ? { when: whenLabel(w, f, L), horizon: w.horizon, age: `${w.age}-${w.ageEnd}` } : {}),
  };
}

const CARD_PROPS = { title: str, body: arr(str, 1, 4), advice: str, remedy: str };

function toCard(i: Insight, raw: Record<string, unknown> | undefined, f: DeepFacts, L: DeepLocale): DeepCard {
  const w = f.windows.find((x) => x.id === i.window);
  return {
    id: i.id, category: i.category, screen: i.screen, depth: i.depth, horizon: w?.horizon ?? "",
    title: txt(raw?.title), body: (Array.isArray(raw?.body) ? raw.body : []).map(txt).filter(Boolean),
    advice: i.advice ? txt(raw?.advice) : "", remedy: i.remedy ? txt(raw?.remedy) : "",
    when: w ? whenLabel(w, f, L) : "", start: w ? isoDay(w.s, f.zone) : "", end: w ? isoDay(w.e, f.zone) : "",
  };
}

export function cardsOf(r: DeepReading) { return SCREENS.flatMap((s) => r[s] ?? []); }

export async function writeReading(c: Chart, f: DeepFacts, plan: DeepPlan, L: DeepLocale, gen: Generate): Promise<DeepReading | null> {
  const parts = await Promise.all(SCREENS.map(async (s) => {
    const items = plan.insights.filter((i) => i.screen === s);
    if (!items.length) return [] as DeepCard[];
    const raw = await gen(L, `deep_write_${s}`, writerPrompt(L, s), JSON.stringify({ birth_details: f.mode, insights: items.map((i) => writerItem(i, f, L)) }),
      obj({ cards: arr(obj({ id: en(items.map((i) => i.id)), ...CARD_PROPS }), items.length, items.length) }), 14000);
    if (!raw) return null;
    const got = new Map(((raw.cards ?? []) as Record<string, unknown>[]).map((x) => [txt(x.id), x]));
    return items.map((i) => toCard(i, got.get(i.id), f, L));
  }));
  if (parts.some((p) => !p)) return null;
  const [you, past, future, calendar] = parts as DeepCard[][];
  return { version: DEEP_VERSION, locale: L, now: plan.now, exact: c.exact, dates: f.dates, you, past, future, calendar, chart: chartSnap(c) };
}

// ------------------------------------------------------------------ 4. checks and review
const FOREIGN: Record<DeepLocale, RegExp> = {
  en: /(?!\p{Script=Latin})\p{L}/u,
  te: /(?![\u0c00-\u0c7f])\p{L}/u,
  hi: /(?![\u0900-\u097f])\p{L}/u,
};
const JARGON: Record<DeepLocale, RegExp> = {
  en: /\b(jyotisha|kendra|trikona|dusthana|navamsa|dasamsa|ashtakavarga|dasha|mahadasha|antardasha|pratyantar\w*|d9|d10|\d+(st|nd|rd|th)\s+house|saturn|jupiter|mars|venus|mercury|rahu|ketu|lagna|ascendant|nakshatra|zodiac|sade sati|yogakaraka|atmakaraka|retrograde|combust|debilitated|exalted|(your|the) (sun|moon) (sign|in)|moon sign|sun sign|aries|taurus|gemini|leo|virgo|libra|scorpio|sagittarius|capricorn|aquarius|pisces)\b/i,
  te: /(([0-9]+వ|ఒకటో|రెండో|మూడో|నాలుగో|ఐదో|ఆరో|ఏడో|ఎనిమిదో|తొమ్మిదో|పదో|పదకొండో|పన్నెండో)\s*(భావ|స్థాన)|నవాంశ|దశాంశ|మహాదశ|అంతర్దశ|లగ్న|నక్షత్ర|రాహు|కేతు|కుజుడు|బుధుడు|శుక్రుడు|శని గ్రహ|గ్రహం|గ్రహాల|రాశి|ఏలినాటి|జాతకం)/u,
  hi: /([0-9]+वें\s*भाव|नवांश|दशांश|महादशा|अंतर्दशा|लग्न|नक्षत्र|राहु|केतु|ग्रह\s|राशि|साढ़ेसाती|कुंडली)/u,
};

export function cardIssues(card: DeepCard, L: DeepLocale, f?: DeepFacts, i?: Insight): Issue[] {
  const out: Issue[] = [];
  const push = (kind: string, issue: string) => out.push({ id: card.id, locale: L, kind, issue });
  if (!card.title || !Array.isArray(card.body) || !card.body.length) { push("structure", "Title or body is missing."); return out; }
  const all = [card.title, ...card.body, card.advice, card.remedy].filter(Boolean).join(" ");
  if (FOREIGN[L].test(all) || (L === "te" && /[ఱఴ౦-౯]/u.test(all))) push("script", "Contains letters from another script.");
  const j = all.match(JARGON[L]);
  if (j) push("jargon", `Uses the astrology term "${j[0]}".`);
  if (card.screen === "past" && (card.advice || card.remedy)) push("structure", "Past cards carry no advice.");
  if (card.start && card.end) {
    const y0 = Number(card.start.slice(0, 4)), y1 = Number(card.end.slice(0, 4));
    for (const m of all.matchAll(/\b(19|20)\d{2}\b/g)) {
      const y = Number(m[0]);
      if (y < y0 - 1 || y > y1 + 1) { push("timing", `Mentions ${y}, outside this card's dates ${card.start} to ${card.end}.`); break; }
    }
  }
  if (f && i) {
    const w = f.windows.find((x) => x.id === i.window);
    if (w ? card.start !== isoDay(w.s, f.zone) || card.end !== isoDay(w.e, f.zone) || card.when !== whenLabel(w, f, L) : card.start || card.end) push("timing", "Card dates do not match the calculated window.");
  }
  return out;
}

export function deepReady(r: DeepReading | null | undefined, L: string): r is DeepReading {
  if (!r || r.version !== DEEP_VERSION || r.locale !== L) return false;
  return SCREENS.every((s) => Array.isArray(r[s])) && r.you.length > 0 && r.past.length > 0 && r.future.length > 0;
}

export function deepChecks(r: DeepReading, f?: DeepFacts, plan?: DeepPlan): Issue[] {
  const out: Issue[] = [];
  const ins = new Map(plan?.insights.map((i) => [i.id, i]) ?? []);
  for (const s of SCREENS) for (const card of r[s] ?? []) {
    if (card.screen !== s) out.push({ id: card.id, locale: r.locale, kind: "structure", issue: "Card is on the wrong screen." });
    if (plan && !ins.has(card.id)) out.push({ id: card.id, locale: r.locale, kind: "structure", issue: "Card has no matching insight." });
    out.push(...cardIssues(card, r.locale, f, ins.get(card.id)));
  }
  if (plan) {
    const have = new Set(cardsOf(r).map((c) => c.id));
    for (const i of plan.insights) if (!have.has(i.id)) out.push({ id: i.id, locale: r.locale, kind: "structure", issue: "Card is missing." });
  }
  return out;
}

const REVIEW_KINDS = ["facts", "timing", "unsupported", "certainty", "repetition", "meaning", "language"] as const;
const REVIEW_PROMPT = [
  "Review this whole personal reading against its chart evidence. Report only real problems, one entry per failing card and language.",
  "facts: the card or its insight contradicts the cited chart facts or traditional rules.",
  "timing: wrong dates or age, or more precision than the birth details allow.",
  "unsupported: an invented life event or a claim the evidence does not support. certainty: a guaranteed outcome, or a medical or financial promise.",
  "repetition: the card repeats the idea of another card; flag the weaker one.",
  "meaning: this language version says something different from the approved insight or the other languages.",
  "language: unnatural, translated-sounding or jargon-filled wording.",
  "For each problem say exactly what is wrong and what to change. Return an empty list if the reading is sound.",
  "Traditional rules:\n" + RULES,
].join("\n");

function evidenceFor(i: Insight, f: DeepFacts) {
  const byId = new Map(f.facts.map((x) => [x.id, x]));
  const w = f.windows.find((x) => x.id === i.window);
  return {
    id: i.id, screen: i.screen, category: i.category, meaning: i.meaning, reasoning: i.reasoning, limitations: i.limitations,
    advice: i.advice, remedy: i.remedy ? remedyOptions()[i.remedy as P] : "",
    when: w ? `${whenLabel(w, f, "en")} (age ${w.age}-${w.ageEnd}, ${w.certainty})` : "",
    evidence: i.facts.map((id) => byId.get(id)).filter((x): x is Fact => !!x).map(factLine),
  };
}
const cardText = (c: DeepCard) => ({ title: c.title, body: c.body, advice: c.advice, remedy: c.remedy });

export async function review(f: DeepFacts, plan: DeepPlan, readings: DeepReading[], gen: Generate, only?: Set<string>): Promise<Issue[] | null> {
  const items = plan.insights.filter((i) => !only || readings.some((r) => only.has(`${r.locale}:${i.id}`)));
  if (!items.length) return [];
  const payload = {
    birth_details: f.mode, date_precision: f.dates, today: isoDay(f.now, f.zone),
    insights: items.map((i) => ({
      ...evidenceFor(i, f),
      written: Object.fromEntries(readings.map((r) => { const c = cardsOf(r).find((x) => x.id === i.id); return [r.locale, c ? cardText(c) : null]; })),
    })),
    ...(only ? { other_cards: plan.insights.filter((i) => !items.includes(i)).map((i) => `${i.id}: ${i.meaning}`) } : {}),
  };
  // A non-English context keeps quoted Telugu or Hindi from triggering the English-script retry.
  const raw = await gen(readings.find((r) => r.locale !== "en")?.locale ?? "en", only ? "deep_recheck" : "deep_review", REVIEW_PROMPT, JSON.stringify(payload),
    obj({ issues: arr(obj({ id: en(items.map((i) => i.id)), locale: en(readings.map((r) => r.locale)), kind: en(REVIEW_KINDS), issue: str }), 0, 40) }), 8000);
  if (!raw) return null;
  const ids = new Set(items.map((i) => i.id));
  return ((raw.issues ?? []) as Issue[]).filter((x) => ids.has(x.id) && readings.some((r) => r.locale === x.locale) && (!only || only.has(`${x.locale}:${x.id}`)));
}

// ------------------------------------------------------------------ 5. targeted repair
export async function repair(f: DeepFacts, plan: DeepPlan, readings: DeepReading[], issues: Issue[], gen: Generate) {
  const groups = new Map<string, Issue[]>();
  for (const x of issues) { const k = `${x.locale}:${x.id}`; groups.set(k, [...(groups.get(k) ?? []), x]); }
  const next = readings.map((r) => structuredClone(r));
  const fixed = new Set<string>();
  await Promise.all([...groups.entries()].map(async ([k, xs]) => {
    const { id, locale } = xs[0];
    const i = plan.insights.find((y) => y.id === id);
    const r = next.find((y) => y.locale === locale);
    if (!i || !r) return;
    const list = r[i.screen];
    const at = list.findIndex((c) => c.id === id);
    const raw = await gen(locale, "deep_repair",
      writerPrompt(locale, i.screen) + "\nRewrite only this one card to fix the listed problems. Stay within the cited evidence.",
      JSON.stringify({ insight: writerItem(i, f, locale), evidence: evidenceFor(i, f).evidence, reasoning: i.reasoning, current: at >= 0 ? cardText(list[at]) : null, problems: xs.map((x) => `${x.kind}: ${x.issue}`) }),
      obj(CARD_PROPS), 4000);
    if (!raw) return;
    const card = toCard(i, raw, f, locale);
    if (at >= 0) list[at] = card; else list.push(card);
    fixed.add(k);
  }));
  const again = fixed.size ? await review(f, plan, next, gen, fixed) : [];
  const remaining = [
    ...issues.filter((x) => !fixed.has(`${x.locale}:${x.id}`)),
    ...(again ?? [...fixed].map((k) => { const [locale, id] = k.split(":"); return { id, locale: locale as DeepLocale, kind: "recheck", issue: "Recheck did not run." }; })),
    ...next.flatMap((r) => deepChecks(r, f, plan)),
  ];
  return { readings: next, repaired: [...fixed], remaining };
}

/** Optional comparison with the earlier Telugu editing pass. Never applied automatically. */
export async function polishTelugu(r: DeepReading, gen: Generate): Promise<DeepReading | null> {
  const cards = cardsOf(r);
  const raw = await gen("te", "deep_te_polish",
    VOICE.te + "\nEdit each card so it sounds like natural spoken Andhra Telugu. Keep exactly the same meaning, advice and length. Return the same ids.",
    JSON.stringify({ cards: cards.map((c) => ({ id: c.id, ...cardText(c) })) }),
    obj({ cards: arr(obj({ id: en(cards.map((c) => c.id)), ...CARD_PROPS }), cards.length, cards.length) }), 16000);
  if (!raw) return null;
  const got = new Map(((raw.cards ?? []) as Record<string, unknown>[]).map((x) => [txt(x.id), x]));
  const out = structuredClone(r);
  for (const s of SCREENS) out[s] = out[s].map((c) => {
    const g = got.get(c.id);
    if (!g) return c;
    const n = { ...c, title: txt(g.title), body: (Array.isArray(g.body) ? g.body : []).map(txt).filter(Boolean), advice: c.advice ? txt(g.advice) : "", remedy: c.remedy ? txt(g.remedy) : "" };
    return cardIssues(n, "te").length ? c : n;
  });
  return out;
}

// ------------------------------------------------------------------ admin
type Row = { id: string; profile_id: string; locale: DeepLocale; status: string; content: Record<string, unknown> | null; birth_input_id: string | null; updated_at: string; is_child?: boolean | null };
export type DeepOpts = {
  dryRun?: boolean; now?: string; stage?: string; plan?: unknown; preview?: unknown; issues?: unknown; locales?: unknown;
};

export async function writeDeep(admin: SupabaseClient, readingIds: string[], opts: DeepOpts = {}) {
  const t0 = Date.now();
  const { data } = await admin.from("readings").select("id, profile_id, locale, status, content, birth_input_id, updated_at, is_child:facts->is_child").in("id", readingIds);
  const found = ((data ?? []) as Row[]).filter((r) => r.status === "ready" && r.content && r.birth_input_id);
  if (!found.length || found.length !== readingIds.length) return { ok: false, error: "not_ready_or_missing" };
  const rows = readingIds.map((id) => found.find((r) => r.id === id)!);
  if (new Set(rows.map((r) => r.profile_id)).size !== 1) return { ok: false, error: "mixed_profiles" };
  if (!deepAllowed(rows[0].profile_id)) return { ok: false, error: "deep_trial_only" };
  if (rows.some((r) => r.is_child === true)) return { ok: false, error: "child_chart" };
  const stage = opts.stage ?? "all";
  const given = opts.plan as DeepPlan | undefined;
  const preview = Array.isArray(opts.preview) ? opts.preview as DeepReading[] : null;
  const nowIso = opts.now ?? given?.now ?? preview?.[0]?.now;
  const nowMs = nowIso ? Date.parse(nowIso) : Date.now();
  if (!Number.isFinite(nowMs)) return { ok: false, error: "bad_now" };
  const c = await chartForReading(admin, rows[0].birth_input_id!);
  if (!c) return { ok: false, error: "no_birth_input" };
  if (c.resolution?.state === "conflict") return { ok: false, error: "birth_conflict" };
  const f = buildFacts(c, nowMs);
  const tot = { cost: 0, calls: 0 };
  const gen: Generate = async (L, name, system, payload, schema, budget) => {
    const ctx: Ctx = { admin, profileId: rows[0].profile_id, readingId: (rows.find((r) => r.locale === L) ?? rows[0]).id, L, tot, ids: [] };
    return (await call(ctx, system, payload, name, schema, budget, "medium", { guard: false })).out;
  };
  const meta = () => ({ total_ms: Date.now() - t0, calls: tot.calls, cost: Number(tot.cost.toFixed(4)) });
  const plan = given ? normalizePlan(given, f) : null;
  if (given && !plan?.insights.length) return { ok: false, error: "bad_plan" };

  if (stage === "facts") return { ok: true, dry_run: true, facts: f, ...meta() };
  if (stage === "plan") {
    const p = await interpret(f, gen);
    return { ok: !!p, dry_run: true, plan: p, ...meta() };
  }
  if (stage === "write") {
    if (!plan) return { ok: false, error: "plan_required" };
    const ls = (Array.isArray(opts.locales) ? opts.locales : rows.map((r) => r.locale)).filter((l): l is DeepLocale => l === "en" || l === "te" || l === "hi");
    const out = await Promise.all(ls.map((L) => writeReading(c, f, plan, L, gen)));
    return { ok: out.every(Boolean), dry_run: true, preview: out, checks: out.flatMap((r) => r ? deepChecks(r, f, plan) : []), ...meta() };
  }
  if (stage === "review" || stage === "repair" || stage === "polish_te") {
    if (!preview?.length || !preview.every((r) => deepReady(r, r?.locale))) return { ok: false, error: "preview_required" };
    if (stage === "polish_te") {
      const te = preview.find((r) => r.locale === "te");
      const p = te ? await polishTelugu(te, gen) : null;
      return { ok: !!p, dry_run: true, polished: p, ...meta() };
    }
    if (!plan) return { ok: false, error: "plan_required" };
    if (stage === "review") {
      const found2 = await review(f, plan, preview, gen);
      return { ok: !!found2, dry_run: true, issues: [...preview.flatMap((r) => deepChecks(r, f, plan)), ...(found2 ?? [])], ...meta() };
    }
    const res = await repair(f, plan, preview, Array.isArray(opts.issues) ? opts.issues as Issue[] : [], gen);
    return { ok: true, dry_run: true, preview: res.readings, repaired: res.repaired, remaining: res.remaining, ...meta() };
  }

  let readings: DeepReading[];
  let usedPlan = plan;
  let issues: Issue[] = [];
  if (preview) {
    readings = rows.map((r) => preview.find((p) => p?.locale === r.locale)!);
    if (readings.some((r, k) => !deepReady(r, rows[k].locale))) return { ok: false, error: "preview_rejected" };
    issues = readings.flatMap((r) => deepChecks(r, f, plan ?? undefined));
    if (issues.length) return { ok: false, error: "preview_rejected", issues };
  } else {
    usedPlan = plan ?? await interpret(f, gen);
    if (!usedPlan) return { ok: false, error: "plan_failed", ...meta() };
    const p = usedPlan;
    const out = await Promise.all(rows.map((r) => writeReading(c, f, p, r.locale, gen)));
    if (out.some((r) => !r)) return { ok: false, error: "write_failed", plan: p, ...meta() };
    readings = out as DeepReading[];
    const found2 = await review(f, p, readings, gen);
    if (!found2) return { ok: false, error: "review_failed", plan: p, preview: readings, ...meta() };
    issues = [...readings.flatMap((r) => deepChecks(r, f, p)), ...found2];
    if (issues.length) { const res = await repair(f, p, readings, issues, gen); readings = res.readings; issues = res.remaining; }
  }
  if (opts.dryRun !== false) return { ok: !issues.length, dry_run: true, plan: usedPlan, preview: readings, issues, ...meta() };
  if (issues.length) return { ok: false, error: "issues_remaining", plan: usedPlan, preview: readings, issues, ...meta() };

  const saved: string[] = [];
  for (let k = 0; k < rows.length; k++) {
    let cur = { content: rows[k].content!, updated_at: rows[k].updated_at };
    for (let n = 0; n < 3; n++) {
      const v7 = (cur.content.v7 ?? {}) as Record<string, unknown>;
      const { data: upd } = await admin.from("readings").update({ content: { ...cur.content, v7: { ...v7, deep: readings[k] } }, updated_at: new Date().toISOString() })
        .eq("id", rows[k].id).eq("updated_at", cur.updated_at).eq("status", "ready").select("id");
      if ((upd ?? []).length) { saved.push(rows[k].id); break; }
      const { data: fresh } = await admin.from("readings").select("content, updated_at").eq("id", rows[k].id).maybeSingle();
      if (!fresh) break;
      cur = fresh as typeof cur;
    }
  }
  return { ok: saved.length === rows.length, saved, ...meta() };
}

export async function removeDeep(admin: SupabaseClient, readingId: string) {
  const { data } = await admin.from("readings").select("id, profile_id, content, updated_at").eq("id", readingId).maybeSingle();
  const r = data as { id: string; profile_id: string; content: Record<string, unknown> | null; updated_at: string } | null;
  if (!r || !deepAllowed(r.profile_id)) return { ok: false, error: "deep_trial_only" };
  const v7 = (r.content?.v7 ?? null) as Record<string, unknown> | null;
  if (!v7?.deep) return { ok: false, error: "no_deep" };
  const { deep: _d, ...rest } = v7;
  const { data: upd } = await admin.from("readings").update({ content: { ...r.content, v7: rest }, updated_at: new Date().toISOString() }).eq("id", r.id).eq("updated_at", r.updated_at).select("id");
  return (upd ?? []).length ? { ok: true } : { ok: false, error: "concurrent_update" };
}
