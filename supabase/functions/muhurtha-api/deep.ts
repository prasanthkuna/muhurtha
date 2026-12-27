/**
 * deep1: calculated facts -> one interpretation and editorial plan -> native-language writing
 * -> one evidence-based review -> targeted repair of failing cards only.
 * Stored at content.v7.deep, beside content.v7.story, which is never touched. Owner trial only.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import { chartForReading } from "./life_guide.ts";
import { deepRunner, digest, type LlmApi, parseJobs } from "./deep_llm.ts";
import { type Chart, type P, YR } from "./vedic_core.ts";
import { GRAHA_KEYS } from "./grahas.ts";
import { chartSnap, STORY_TRIAL_DEFAULT, type StoryChart } from "./story.ts";
import { TE_FIX_SYS, TE_TAIL, type VoiceLocale } from "./plain_voice.ts";
import { REMEDY_TABLE } from "./remedy_tables.ts";
import { buildFacts, CATEGORIES, type Category, DAY, type DeepFacts, type Fact, type Horizon, isoDay, lifeStage, type LifeStage, STAGE_EN, type TimeWindow } from "./deep_facts.ts";
import { remedyOptions, RULES, starRules } from "./deep_rules.ts";

export const DEEP_VERSION = "deep1";
export type DeepLocale = VoiceLocale;
export const SCREENS = ["you", "past", "future", "calendar"] as const;
export type Screen = typeof SCREENS[number];
export type Depth = "lead" | "full" | "brief";
export type Insight = {
  id: string; category: Category; screen: Screen; depth: Depth; window: string;
  /** Past only: the last consecutive past window this insight also covers. */
  through?: string;
  meaning: string; reasoning: string; facts: string[]; limitations: string; advice: string; remedy: string;
};
export type DeepPlan = { version: typeof DEEP_VERSION; now: string; source?: string; insights: Insight[]; missing: string[] };
export type DeepCard = {
  id: string; category: Category; screen: Screen; depth: Depth; horizon: Horizon | "";
  title: string; body: string[]; advice: string; remedy: string;
  when: string; start: string; end: string;
};
export type DeepReading = {
  version: typeof DEEP_VERSION; locale: DeepLocale; now: string; source?: string; exact: boolean; dates: DeepFacts["dates"];
  you: DeepCard[]; past: DeepCard[]; future: DeepCard[]; calendar: DeepCard[];
  chart: StoryChart;
};
export type Issue = { id: string; locale: DeepLocale; kind: string; issue: string; fix_insight?: boolean };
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
const STAGE_LABEL: Record<DeepLocale, Record<LifeStage, string>> = {
  en: { childhood: "Childhood", teens: "Teenage years", early_adult: "Early adulthood", settling: "Settling-down years", middle: "Middle years", later_middle: "Later middle years", later: "Later life" },
  te: { childhood: "చిన్నప్పుడు", teens: "టీనేజ్ రోజులు", early_adult: "యవ్వనం మొదలైన రోజులు", settling: "స్థిరపడే రోజులు", middle: "మధ్య వయసు", later_middle: "మధ్య వయసు దాటాక", later: "పెద్ద వయసులో" },
  hi: { childhood: "बचपन", teens: "किशोर उम्र", early_adult: "जवानी की शुरुआत", settling: "जमने के साल", middle: "मध्य उम्र", later_middle: "मध्य उम्र के बाद", later: "बड़ी उम्र में" },
};
const AHEAD: Record<DeepLocale, [string, string]> = {
  en: ["The next few years", "A few years after that"],
  te: ["రాబోయే కొన్నేళ్లు", "ఆ తర్వాత కొన్నేళ్లు"],
  hi: ["आने वाले कुछ साल", "उसके बाद के कुछ साल"],
};

/** Age wording that never claims more precision than the birth details allow. */
export function ageLabel(w: TimeWindow, f: Pick<DeepFacts, "dates" | "dateShiftDays">) {
  if (f.dates === "month") return `age ${w.age}-${w.ageEnd}`;
  if (f.dates === "year") return `roughly age ${w.age}-${w.ageEnd} (may shift by up to ${Math.max(1, Math.ceil(f.dateShiftDays / 365))} year(s))`;
  const a = STAGE_EN[lifeStage(w.age)], b = STAGE_EN[lifeStage(w.ageEnd)];
  return a === b ? a : `${a} to ${b}`;
}

export function whenLabel(w: TimeWindow, f: Pick<DeepFacts, "dates" | "zone"> & { now?: number }, L: DeepLocale) {
  const a = DateTime.fromMillis(w.s, { zone: f.zone }), b = DateTime.fromMillis(Math.max(w.s, w.e - DAY), { zone: f.zone });
  const m = MON[L];
  const near = w.horizon === "month" || w.horizon === "calendar" || w.horizon === "year";
  if (f.dates === "stage" && !near) {
    if (w.horizon === "chapter") return AHEAD[L][f.now != null && w.s > f.now + 2 * 365 * DAY ? 1 : 0];
    const s0 = lifeStage(w.age), s1 = lifeStage(w.ageEnd);
    return s0 === s1 ? STAGE_LABEL[L][s0] : `${STAGE_LABEL[L][s0]} – ${STAGE_LABEL[L][s1]}`;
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
  approximate: "Birth time is approximate. There is no Lagna; houses are from the Moon. Lean on certain facts and record any real uncertainty only in limitations.",
  known_star: "Only the birth date and birth star are known. There is no Lagna; houses are from the Moon. Lean on certain facts and record any real uncertainty only in limitations.",
  date_only: "Only the birth date is known. There is no Lagna. Build mainly on facts marked certain and record broad timing only in limitations.",
};

/** Shared standard for every insight, used by the plan and by insight corrections. */
const INSIGHT_RULES = [
  "Derive each insight from a combination, never one placement: the house and its lord's placement and strength, the occupants and aspects, the nakshatra and pada of the key planet, what D9 (and D10 for work and money) confirms or changes, and any yoga with its weakness or cancellation. Fold a weakness into the interpretation itself as a real tension or delay, not as a caveat.",
  "meaning: the finished interpretation in plain English with no astrology terms. Both language versions are written from it, so put every point you want the reader to get here. State it directly, as a description of this person: what they do, want, avoid or struggle with, in concrete everyday situations at work, at home, with money or with people. Do not hedge with may, might, could, perhaps or likely. Do not write abstract labels such as 'values stability' or 'a sense of growth' without the behaviour that shows them. Do not put advice, tips, disclaimers or comments about what the chart cannot tell into meaning.",
  "Depth decides how much meaning holds. lead: several distinct, connected points about the strongest combination, including how it plays out in more than one situation and where it pulls two ways. full: a clear pattern with its everyday behaviour and any tension. brief: one sharp point.",
  "reasoning: the chart logic that connects the facts, in one to three lines. facts: ids of every fact the reasoning relies on, including yoga ids and the natal facts of any period lord.",
  "limitations: an internal note for the reviewer only, naming a real chart weakness or uncertainty in the birth details, or empty. Never a disclaimer. The reader never sees it.",
  "advice: usually empty. Give one specific action only on future or calendar when this exact combination and timing call for it, and make it something only this reading would suggest. No generic habits such as keeping a budget, writing things down, communicating openly or reviewing priorities. Empty on you and past. remedy: a planet from the remedy list only when a traditional practice truly fits that period, else none.",
  "Describe patterns and tendencies, not invented events. Never claim a specific past event happened and never promise a certain outcome, a medical result or a financial gain. Directness comes from describing the pattern plainly, not from guaranteeing results.",
].join("\n");

export function interpretPrompt(f: DeepFacts) {
  return [
    "You are a knowledgeable, kind traditional Indian Jyotishi giving a detailed professional reading. Read this whole chart and plan one personal reading for an ordinary person who knows nothing about astrology.",
    MODE_LINE[f.mode],
    "Start by finding the strongest combinations in this chart: the dominant planets, the strongest or most telling yogas, and the clearest contrasts. Those combinations get the most depth and may take more than one insight when they show up differently in different parts of life. There is no fixed number of insights per category. Cover each of work, money, relationships, family, children, learning and travel on the you screen, keeping weak areas brief.",
    "Screens: you = lifelong patterns, opening with the most distinctive combination or contrast. This is where the reader should feel recognised, so make it specific enough that it could not describe just anyone. past = a continuous timeline covering every past window, saying what changed from the one before and fitting the person's life stage then. Give important turning points their own insight. Less important neighbouring periods may share one insight: set window to the earliest and through to the latest of up to three consecutive past windows. Keep the most recent past window on its own. future = what changes next, with at least one insight each for the coming month, the coming year and the major chapters ahead. calendar = a few timing insights for specific purposes.",
    "For every timed insight, read what the period lord and sub-period lord switch on in the birth chart, then how the transits sharpen or soften that. Name the life area that is actually active and what is different from the stretch before.",
    "Each insight belongs to one screen only and says something no other insight says. Do not reuse the same trait, such as responsibility or recognition, across several categories or periods.",
    INSIGHT_RULES,
    "window: the id of the timing window for past, future and calendar; empty for you. through: empty unless grouping past windows.",
    "Facts marked uncertain must not carry a lifelong insight. For timing windows whose dates are uncertain, still describe that stretch broadly and support it with the certain placements of the planets involved.",
    "Traditional rules:\n" + RULES,
    "Nakshatras in this chart (deity; symbol; nature; gana; themes; behaviour):\n" + starRules(f),
  ].join("\n\n");
}

function factLine(x: Fact) { return `${x.id}${x.certainty === "certain" ? "" : ` [${x.certainty}]`}: ${x.text}`; }

export function interpretPayload(f: DeepFacts) {
  const timed = (x: Fact) => TIMED_KINDS.has(x.kind);
  return JSON.stringify({
    today: isoDay(f.now, f.zone), age: f.age, birth_details: f.mode, date_precision: f.dates,
    yogas: f.facts.filter((x) => x.kind === "yoga").map(factLine),
    chart: f.facts.filter((x) => !timed(x) && x.kind !== "yoga" && x.kind !== "category").map(factLine),
    life_areas: f.facts.filter((x) => x.kind === "category").map(factLine),
    timing: f.facts.filter(timed).map(factLine),
    windows: f.windows.map((w) => `${w.id} | ${w.horizon} | ${whenLabel(w, f, "en")} | ${ageLabel(w, f)}${w.certainty === "certain" ? "" : ` | ${w.certainty}`} | ${w.facts.join(" ")}`),
    remedies: remedyOptions(),
  });
}

const PLAN_SCHEMA = obj({
  insights: arr(obj({
    category: en(CATEGORIES), screen: en(SCREENS), depth: en(["lead", "full", "brief"]), window: str, through: str,
    meaning: str, reasoning: str, facts: arr(str, 1, 14), limitations: str, advice: str, remedy: en(["none", ...GRAHA_KEYS]),
  }), 8, 44),
});

const TIMED_KINDS = new Set(["mahadasha", "antardasha", "pratyantar", "transit", "transit_event", "transit_window"]);
const MAX_GROUP = 3;

/** The window an insight covers, spanning grouped past windows. */
export function windowOf(i: Pick<Insight, "window" | "through">, f: DeepFacts): TimeWindow | undefined {
  const w = f.windows.find((x) => x.id === i.window);
  if (!w || !i.through) return w;
  const z = f.windows.find((x) => x.id === i.through);
  if (!z) return w;
  const span = f.windows.filter((x) => x.horizon === w.horizon && x.s >= w.s && x.e <= z.e);
  return { ...w, e: z.e, ageEnd: z.ageEnd, facts: [...new Set(span.flatMap((x) => x.facts))] };
}

/** Certain natal facts of the planets named in a window's timing facts. */
function anchors(ids: string[], byId: Map<string, Fact>) {
  const out: string[] = [];
  for (const id of ids) {
    const x = byId.get(id);
    if (!x) continue;
    for (const p of GRAHA_KEYS) {
      if (!new RegExp(`\\b${p}\\b`).test(x.text)) continue;
      const a = byId.get(`${p.toLowerCase()}.place`);
      if (a && a.certainty !== "uncertain" && !out.includes(a.id)) out.push(a.id);
    }
  }
  return out.slice(0, 3);
}

/** Keeps only insights that stand on real facts and real windows, then gives each a stable id. */
export function normalizePlan(raw: unknown, f: DeepFacts): DeepPlan {
  const byId = new Map(f.facts.map((x) => [x.id, x]));
  const wins = new Map(f.windows.map((w) => [w.id, w]));
  const pastWins = f.windows.filter((w) => w.horizon === "past").sort((a, b) => a.s - b.s);
  const items = Array.isArray((raw as { insights?: unknown })?.insights) ? (raw as { insights: Record<string, unknown>[] }).insights : [];
  const out: Insight[] = [];
  const count: Record<string, number> = {};
  const usedPast = new Set<string>();
  for (const it of items) {
    if (!it || typeof it !== "object") continue;
    const category = txt(it.category) as Category, screen = txt(it.screen) as Screen;
    if (!CATEGORIES.includes(category) || !SCREENS.includes(screen)) continue;
    const meaning = txt(it.meaning);
    if (!meaning) continue;
    let facts = [...new Set((Array.isArray(it.facts) ? it.facts : []).map(txt))].filter((id) => byId.has(id) && byId.get(id)!.kind !== "category");
    if (!facts.length) continue;
    let window = "", through = "";
    if (screen !== "you") {
      const w = wins.get(txt(it.window));
      if (!w || !HORIZONS[screen].includes(w.horizon)) continue;
      if (screen === "past") {
        if (usedPast.has(w.id)) continue;
        const at = pastWins.findIndex((x) => x.id === w.id);
        let end = pastWins.findIndex((x) => x.id === txt(it.through));
        if (end <= at) end = at;
        // The latest past window stays on its own.
        end = Math.min(end, at + MAX_GROUP - 1, Math.max(at, pastWins.length - 2));
        let k = at;
        while (k < end && !usedPast.has(pastWins[k + 1].id)) k++;
        for (let j = at; j <= k; j++) usedPast.add(pastWins[j].id);
        if (k > at) through = pastWins[k].id;
      }
      window = w.id;
    }
    let limitations = txt(it.limitations);
    if (facts.every((id) => byId.get(id)!.certainty === "uncertain")) {
      const w = window ? wins.get(window) : undefined;
      // A broadly timed stretch may rest on uncertain timing facts, anchored to certain natal placements.
      if (!w || f.dates === "month" || !facts.some((id) => TIMED_KINDS.has(byId.get(id)!.kind))) {
        if (screen === "past") { for (const x of pastWins) if (x.s >= w!.s && x.e <= (wins.get(through)?.e ?? w!.e)) usedPast.delete(x.id); }
        continue;
      }
      facts = [...facts, ...anchors([...facts, ...w.facts], byId)];
      if (!limitations) limitations = "Without an exact birth time this timing is broad.";
    }
    const depth = (["lead", "full", "brief"].includes(txt(it.depth)) ? txt(it.depth) : "full") as Depth;
    const remedy = screen !== "past" && screen !== "you" && (GRAHA_KEYS as readonly string[]).includes(txt(it.remedy)) ? txt(it.remedy) : "";
    const key = screen === "past" ? window : `${screen}_${category}${window ? "_" + window.split("_").pop() : ""}`;
    count[key] = (count[key] ?? 0) + 1;
    const id = screen === "past" ? key : `${key}_${count[key]}`;
    out.push({ id, category, screen, depth, window, ...(through ? { through } : {}), meaning, reasoning: txt(it.reasoning), facts, limitations, advice: screen === "past" || screen === "you" ? "" : txt(it.advice), remedy });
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
  for (const w of pastWins) if (!usedPast.has(w.id)) missing.push(w.id);
  for (const h of ["month", "year", "chapter"] as Horizon[]) if (f.windows.some((w) => w.horizon === h) && !out.some((i) => i.screen === "future" && wins.get(i.window)?.horizon === h)) missing.push(`future.${h}`);
  const source = txt((raw as { source?: unknown })?.source);
  return { version: DEEP_VERSION, now: new Date(f.now).toISOString(), ...(source ? { source } : {}), insights: out, missing };
}

export async function interpret(f: DeepFacts, gen: Generate): Promise<DeepPlan | null> {
  const raw = await gen("en", "deep_plan", interpretPrompt(f), interpretPayload(f), PLAN_SCHEMA, 32000);
  if (!raw) return null;
  let plan = normalizePlan(raw, f);
  if (!plan.insights.length) return null;
  const gaps = timelineGaps(plan);
  if (gaps.length) {
    const wins = gaps.map((g) => g.startsWith("future.") ? f.windows.find((w) => w.horizon === g.slice(7))! : f.windows.find((w) => w.id === g)!);
    const ids = new Set(wins.flatMap((w) => w.facts));
    const facts = f.facts.filter((x) => ids.has(x.id) || (!TIMED_KINDS.has(x.kind) && x.kind !== "category"));
    const more = await gen("en", "deep_plan_fill",
      interpretPrompt(f) + "\n\nThe rest of this reading is already planned. Add one insight for each listed window only, without repeating the planned insights.",
      JSON.stringify({
        today: isoDay(f.now, f.zone), age: f.age, birth_details: f.mode, date_precision: f.dates, facts: facts.map(factLine),
        windows: wins.map((w) => `${w.id} | ${w.horizon} | ${whenLabel(w, f, "en")} | ${ageLabel(w, f)} | ${w.facts.join(" ")}`),
        planned: plan.insights.map((i) => `${i.id}: ${i.meaning.slice(0, 160)}`),
      }),
      obj({ insights: arr(obj({
        category: en(CATEGORIES), screen: en(["past", "future"]), depth: en(["lead", "full", "brief"]), window: en(wins.map((w) => w.id)), through: str,
        meaning: str, reasoning: str, facts: arr(str, 1, 14), limitations: str, advice: str, remedy: en(["none", ...GRAHA_KEYS]),
      }), 1, Math.max(1, wins.length)) }), 8000);
    if (more && Array.isArray(more.insights)) plan = normalizePlan({ insights: [...plan.insights, ...more.insights] }, f);
  }
  return plan;
}

// ------------------------------------------------------------------ 3. native-language writing
const VOICE: Record<DeepLocale, string> = {
  en: "Write in warm, natural Indian English, like a trusted elder talking to this person across the table. Use plain everyday words and natural contractions. No corporate, productivity-blog or self-help language (no navigate, embrace, journey, momentum, follow-through, clarity, alignment, resilience, 'a sense of').",
  te: "TELUGU SCRIPT ONLY (U+0C00–U+0C7F) for every word. ZERO Tamil, Kannada, Malayalam, Devanagari or Latin letters. నేరుగా తెలుగులోనే ఆలోచించి రాయండి, ఇంగ్లీష్ నుంచి అనువదించకండి. విజయవాడ, గుంటూరు, గోదావరి, వైజాగ్ వైపు ఇంట్లో మాట్లాడే సహజమైన ఆంధ్ర తెలుగు వాడండి. ఎప్పుడూ గౌరవంగా మీరు, -ండి. ప్లాన్, ఆఫీస్, టైమ్, టెన్షన్, ఫ్యామిలీ లాంటి రోజువారీ మాటలు వాడొచ్చు. గ్రాంథికం, బిగుసుకుపోయిన అనువాద పదాలు (యొక్క, మరియు, తద్వారా, ప్రణాళిక, కలదు, ఆందోళన, తదుపరి, అధ్యాయం) వద్దు. అంకెలు 2026 లాగా రాయండి.",
  hi: "सीधे हिंदी में सोचकर लिखें, अंग्रेज़ी से अनुवाद न करें। रोज़मर्रा की सहज, गर्मजोशी भरी हिंदी, आप के साथ। भारी संस्कृत शब्द नहीं। सिर्फ़ देवनागरी। अंक 2026 जैसे लिखें।",
};
const STRAIGHT: Record<DeepLocale, string> = {
  en: "Say it straight. Describe the pattern plainly ('You take on the family's money matters yourself') instead of hedging with may, might, could, perhaps, likely or 'you may find'.",
  te: "సూటిగా చెప్పండి. 'బహుశా', 'కావచ్చు', 'ఉండొచ్చు', 'అనిపించొచ్చు' లాంటి సందేహపు మాటలు ప్రతి వాక్యంలో వాడకండి. 'మీరు ఇలా ఉంటారు', 'ఆ రోజుల్లో ఇలా జరిగేది' అన్నట్టు నేరుగా రాయండి.",
  hi: "सीधी बात कहें। शायद, हो सकता है, संभवतः जैसे शब्दों से हर वाक्य को कमज़ोर न करें।",
};
const SCREEN_LINE: Record<Screen, string> = {
  you: "You screen: who this person is. Show their habits and reactions in everyday situations so they feel recognised. The first card is the opening and should feel strikingly personal. No advice.",
  past: "Past screen: look back on what those years were like for someone of that age, in the past tense. Describe the pressures, moods and focus of that stretch, never an invented event. No advice. Vary how cards begin and end.",
  future: "Future screen: what changes in this stretch compared with before, and where it shows up in daily life. Describe the direction and the pressure clearly without guaranteeing any result.",
  calendar: "Calendar: what this stretch suits, or what to hold off on, for one specific purpose.",
};

export function writerPrompt(L: DeepLocale, screen: Screen) {
  return [
    "Write these approved insights for someone who knows nothing about astrology.",
    VOICE[L],
    SCREEN_LINE[screen],
    STRAIGHT[L],
    "The approved meaning is the whole content of the card. Express every point in it, in the same order of importance, so every language version says the same thing. Use the reasoning and chart facts only to understand that meaning. Do not add new claims, examples that change the point, or your own interpretation.",
    "Keep the body descriptive. No tips, suggestions or 'it helps to' lines in the body. No disclaimers or meta lines such as 'this does not mean', 'this is not a guarantee' or 'the chart cannot tell'. No astrology terms, forced metaphors, motivational filler, invented life events, guaranteed outcomes, or medical or financial promises. No ratings or scores.",
    "Let depth decide length: lead cards unfold every point fully, full cards cover each point with its everyday behaviour, brief cards stay short. Titles are short and specific to this card. Do not open or close cards with the same pattern.",
    "Dates appear on the card already, so do not repeat them. Fill advice and remedy only when the insight supplies them, keeping the same action, otherwise leave them empty.",
    L === "te" ? TE_TAIL : "",
  ].filter(Boolean).join("\n");
}

function remedyFor(p: string, L: DeepLocale) {
  if (!p) return "";
  const r = REMEDY_TABLE[p as P];
  return `${r.weekday[L]} · ${r.deity[L]} · ${r.daana[L]} · ${r.seva[L]}`;
}

const usable = (x: Fact | undefined): x is Fact => !!x && !x.text.includes("do not use");

/** Cited facts plus the timing facts of the insight's window. */
const FACT_MAPS = new WeakMap<DeepFacts, Map<string, Fact>>();
function factMap(f: DeepFacts) {
  let m = FACT_MAPS.get(f);
  if (!m) { m = new Map(f.facts.map((x) => [x.id, x])); FACT_MAPS.set(f, m); }
  return m;
}
export function evidenceLines(i: Insight, f: DeepFacts) {
  const byId = factMap(f);
  const w = windowOf(i, f);
  const cited = i.facts.map((id) => byId.get(id)).filter(usable).map(factLine);
  const timing = (w?.facts ?? []).filter((id) => !i.facts.includes(id)).map((id) => byId.get(id)).filter(usable).map(factLine);
  return { cited, timing };
}

function writerItem(i: Insight, f: DeepFacts, L: DeepLocale) {
  const w = windowOf(i, f);
  const ev = evidenceLines(i, f);
  return {
    id: i.id, category: i.category, depth: i.depth, meaning: i.meaning,
    reasoning: i.reasoning, facts: ev.cited,
    advice: i.advice, remedy: remedyFor(i.remedy, L),
    ...(w ? { when: whenLabel(w, f, L), horizon: w.horizon, age: ageLabel(w, f), timing: ev.timing } : {}),
  };
}

const CARD_PROPS = { title: str, body: arr(str, 1, 5), advice: str, remedy: str };

function toCard(i: Insight, raw: Record<string, unknown> | undefined, f: DeepFacts, L: DeepLocale): DeepCard {
  const w = windowOf(i, f);
  return {
    id: i.id, category: i.category, screen: i.screen, depth: i.depth, horizon: w?.horizon ?? "",
    title: txt(raw?.title), body: (Array.isArray(raw?.body) ? raw.body : []).map(txt).filter(Boolean),
    advice: i.advice ? txt(raw?.advice) : "", remedy: i.remedy ? txt(raw?.remedy) : "",
    when: w ? whenLabel(w, f, L) : "", start: w ? isoDay(w.s, f.zone) : "", end: w ? isoDay(w.e, f.zone) : "",
  };
}

export function cardsOf(r: DeepReading) { return SCREENS.flatMap((s) => r[s] ?? []); }

/** Runs tasks with at most n in flight, keeping order. */
export async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const k = next++; out[k] = await fn(items[k]); }
  }));
  return out;
}

const WRITE_CHUNK = 5;
const TE_CHUNK = 4;

const offScript = (t: string, L: DeepLocale) => FOREIGN[L].test(t) || (L === "te" && (/[\u0900-\u0bff\u0c80-\u0dff]/.test(t) || /[ఱఴ౦-౯]/u.test(t)));

/** One small call that rewrites only the Telugu lines that drifted into another script. Lines still drifted stay flagged. */
export async function fixScript(cards: DeepCard[], L: DeepLocale, gen: Generate): Promise<DeepCard[]> {
  if (L !== "te") return cards;
  const out = cards.map((c) => ({ ...c, body: [...c.body] }));
  const bad: { text: string; set: (t: string) => void }[] = [];
  for (const c of out) {
    for (const k of ["title", "advice", "remedy"] as const) if (c[k] && offScript(c[k], L)) bad.push({ text: c[k], set: (t) => { c[k] = t; } });
    c.body.forEach((b, n) => { if (offScript(b, L)) bad.push({ text: b, set: (t) => { c.body[n] = t; } }); });
  }
  if (!bad.length) return cards;
  const raw = await gen(L, "deep_script_fix", TE_FIX_SYS + "\n" + STRAIGHT.te + "\nReturn each index exactly once.",
    JSON.stringify({ lines: bad.map((b, i) => ({ i, text: b.text })) }),
    obj({ lines: arr(obj({ i: { type: "integer" }, text: str }), bad.length, bad.length) }), Math.min(12000, 1500 + bad.length * 900));
  for (const g of (Array.isArray(raw?.lines) ? raw.lines : []) as { i: number; text: string }[]) {
    const b = bad[g.i], t = txt(g.text);
    if (b && t && !offScript(t, L)) b.set(t);
  }
  return out;
}

export async function writeReading(c: Chart, f: DeepFacts, plan: DeepPlan, L: DeepLocale, gen: Generate): Promise<DeepReading | null> {
  const chunks: { s: Screen; items: Insight[] }[] = [];
  for (const s of SCREENS) {
    const items = plan.insights.filter((i) => i.screen === s);
    const size = L === "te" ? TE_CHUNK : WRITE_CHUNK;
    for (let k = 0; k < items.length; k += size) chunks.push({ s, items: items.slice(k, k + size) });
  }
  const parts = await pool(chunks, 4, async ({ s, items }) => {
    const others = plan.insights.filter((i) => i.screen === s && !items.includes(i)).map((i) => `${i.id}: ${i.meaning.slice(0, 160)}`);
    const raw = await gen(L, `deep_write_${s}`, writerPrompt(L, s) + "\nOther insights on this screen are listed only so you avoid repeating them.",
      JSON.stringify({ insights: items.map((i) => writerItem(i, f, L)), others }),
      obj({ cards: arr(obj({ id: en(items.map((i) => i.id)), ...CARD_PROPS }), items.length, items.length) }), 12000);
    if (!raw) return null;
    const got = new Map(((raw.cards ?? []) as Record<string, unknown>[]).map((x) => [txt(x.id), x]));
    return items.map((i) => toCard(i, got.get(i.id), f, L));
  });
  if (parts.some((p) => !p)) return null;
  const all = await fixScript((parts as DeepCard[][]).flat(), L, gen);
  const of = (s: Screen) => all.filter((x) => x.screen === s);
  return { version: DEEP_VERSION, locale: L, now: plan.now, ...(plan.source ? { source: plan.source } : {}), exact: c.exact, dates: f.dates, you: of("you"), past: of("past"), future: of("future"), calendar: of("calendar"), chart: chartSnap(c) };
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
  if (offScript(all, L)) push("script", "Contains letters from another script. Rewrite those lines in this language's own script.");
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
    const w = windowOf(i, f);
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

const REVIEW_KINDS = ["facts", "timing", "unsupported", "certainty", "repetition", "generic", "hedging", "disclaimer", "filler", "meaning", "language"] as const;
export const REVIEW_PROMPT = [
  "Review this whole personal reading against its chart evidence and the quality expected of a detailed professional reading written in plain everyday language. Report real problems, one entry per failing card and language, naming the most important problem.",
  "facts: the card or its insight contradicts the cited chart facts, the timing evidence or traditional rules.",
  "timing: wrong dates or age, or more precision than the birth details allow.",
  "unsupported: an invented life event or a claim the evidence does not support. certainty: a guaranteed outcome, or a medical or financial promise. A plainly stated pattern or tendency is not a certainty problem.",
  "repetition: the card repeats the idea of another card, or reuses the same phrasing pattern; flag the weaker one.",
  "generic: vague or abstract content that could fit almost anyone, or a card that drops the specific points of its insight or fails to reflect the combination in its evidence.",
  "hedging: the card keeps softening with may, might, could, perhaps, likely or their equivalents instead of stating the pattern directly.",
  "disclaimer: the card contains a disclaimer or a comment about what the reading cannot tell, such as 'this does not mean' or 'this is not a guarantee'.",
  "filler: advice or motivational lines inside the body, or advice that is generic and not tied to this combination and timing. When the supplied advice itself is generic, set fix_insight true so it can be replaced or removed.",
  "meaning: this language version says something different from the approved insight or the other languages, or leaves out one of its points.",
  "language: unnatural, translated-sounding, archaic, corporate or jargon-filled wording, or letters from another script.",
  "limitations is an internal note and must never appear in a card.",
  "Set fix_insight true when the approved insight itself is wrong, unsupported, generic, hedged, repetitive or carries filler advice; otherwise false.",
  "For each problem say exactly what is wrong and what to change. Return an empty list if the reading is sound.",
  "Traditional rules:\n" + RULES,
].join("\n");

function evidenceFor(i: Insight, f: DeepFacts) {
  const w = windowOf(i, f);
  const ev = evidenceLines(i, f);
  return {
    id: i.id, screen: i.screen, category: i.category, depth: i.depth, meaning: i.meaning, reasoning: i.reasoning, limitations: i.limitations,
    advice: i.advice, remedy: i.remedy ? remedyOptions()[i.remedy as P] : "",
    when: w ? `${whenLabel(w, f, "en")} (${ageLabel(w, f)}, ${w.certainty})` : "",
    evidence: ev.cited,
    ...(w ? { timing: ev.timing } : {}),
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
    obj({ issues: arr(obj({ id: en(items.map((i) => i.id)), locale: en(readings.map((r) => r.locale)), kind: en(REVIEW_KINDS), issue: str, fix_insight: { type: "boolean" } }), 0, 40) }), 14000);
  if (!raw) return null;
  const ids = new Set(items.map((i) => i.id));
  return ((raw.issues ?? []) as Issue[]).filter((x) => ids.has(x.id) && readings.some((r) => r.locale === x.locale) && (!only || only.has(`${x.locale}:${x.id}`)));
}

// ------------------------------------------------------------------ 5. targeted repair
const REPAIR_CONCURRENCY = 3;
const INSIGHT_KINDS = new Set(["facts", "timing", "unsupported", "certainty", "repetition", "generic", "hedging", "disclaimer", "filler"]);

/** Corrects one faulty insight from its own evidence and the natal chart, keeping its id, screen and window. */
async function fixInsight(f: DeepFacts, plan: DeepPlan, i: Insight, xs: Issue[], gen: Generate): Promise<Insight | null> {
  const natal = f.facts.filter((x) => !TIMED_KINDS.has(x.kind) && x.kind !== "category" && usable(x) && !i.facts.includes(x.id)).map(factLine);
  const raw = await gen("en", "deep_fix_insight", [
    "You are a knowledgeable traditional Indian Jyotishi. Correct this one insight so the listed problems are gone.",
    MODE_LINE[f.mode],
    "Keep the same life area, timing and depth. Do not repeat the other insights.",
    INSIGHT_RULES,
    "Traditional rules:\n" + RULES,
    "Nakshatras in this chart:\n" + starRules(f),
  ].join("\n"), JSON.stringify({
    insight: evidenceFor(i, f), problems: xs.map((x) => `${x.kind}: ${x.issue}`), other_facts: natal,
    other_insights: plan.insights.filter((y) => y.id !== i.id).map((y) => `${y.id}: ${y.meaning.slice(0, 160)}`),
  }), obj({ meaning: str, reasoning: str, facts: arr(str, 1, 14), limitations: str, advice: str, remedy: en(["none", ...GRAHA_KEYS]) }), 6000);
  if (!raw) return null;
  const one = normalizePlan({ insights: [{ ...i, ...raw, id: i.id, category: i.category, screen: i.screen, depth: i.depth, window: i.window, through: i.through ?? "" }] }, f).insights[0];
  return one ? { ...one, id: i.id } : null;
}

export async function repair(f: DeepFacts, plan: DeepPlan, readings: DeepReading[], issues: Issue[], gen: Generate, halted: () => boolean = () => false) {
  const nextPlan: DeepPlan = structuredClone(plan);
  const next = readings.map((r) => structuredClone(r));
  const valid = issues.filter((x) => x && plan.insights.some((i) => i.id === x.id) && readings.some((r) => r.locale === x.locale));
  const toFix = [...new Set(valid.filter((x) => x.fix_insight === true && INSIGHT_KINDS.has(x.kind)).map((x) => x.id))];
  const corrected: string[] = [];
  const fixes = await pool(toFix, REPAIR_CONCURRENCY, async (id) => {
    const i = plan.insights.find((y) => y.id === id)!;
    return fixInsight(f, plan, i, valid.filter((x) => x.id === id), gen);
  });
  if (halted()) return { plan, readings, repaired: [], corrected: [], remaining: issues };
  const groups = new Map<string, Issue[]>();
  const addG = (x: Issue) => { const k = `${x.locale}:${x.id}`; groups.set(k, [...(groups.get(k) ?? []), x]); };
  const failedFix = new Set<string>();
  toFix.forEach((id, n) => {
    const fx = fixes[n];
    if (!fx) { failedFix.add(id); return; }
    nextPlan.insights[nextPlan.insights.findIndex((y) => y.id === id)] = fx;
    corrected.push(id);
    const xs = valid.filter((x) => x.id === id);
    for (const r of next) for (const x of xs) addG({ ...x, locale: r.locale });
  });
  for (const x of valid) if (!toFix.includes(x.id)) addG(x);
  const fixed = new Set<string>();
  await pool([...groups.entries()], REPAIR_CONCURRENCY, async ([k, xs]) => {
    const { id, locale } = xs[0];
    const i = nextPlan.insights.find((y) => y.id === id)!;
    const r = next.find((y) => y.locale === locale)!;
    const list = r[i.screen];
    const at = list.findIndex((c) => c.id === id);
    const ev = evidenceLines(i, f);
    const raw = await gen(locale, "deep_repair",
      writerPrompt(locale, i.screen) + "\nRewrite only this one card to fix the listed problems. Stay within the approved meaning, the cited evidence and timing. Match the content of the other language versions when they are given.",
      JSON.stringify({ insight: writerItem(i, f, locale), evidence: [...ev.cited, ...ev.timing], reasoning: i.reasoning, current: at >= 0 ? cardText(list[at]) : null, problems: xs.map((x) => `${x.kind}: ${x.issue}`),
        other_languages: Object.fromEntries(readings.filter((o) => o.locale !== locale && !groups.has(`${o.locale}:${id}`)).map((o) => { const c = o[i.screen].find((y) => y.id === id); return [o.locale, c ? cardText(c) : null]; })) }),
      obj(CARD_PROPS), 5000);
    if (!raw) return;
    const [card] = await fixScript([toCard(i, raw, f, locale)], locale, gen);
    if (at >= 0) list[at] = card; else list.push(card);
    fixed.add(k);
  });
  // A corrected insight is kept only when every language was rewritten from it.
  for (const id of [...corrected]) {
    if (next.every((r) => fixed.has(`${r.locale}:${id}`))) continue;
    const at = nextPlan.insights.findIndex((y) => y.id === id);
    nextPlan.insights[at] = plan.insights[at];
    corrected.splice(corrected.indexOf(id), 1);
    failedFix.add(id);
    next.forEach((r, n) => {
      const s = plan.insights[at].screen;
      r[s] = [...r[s].filter((c) => c.id !== id), ...structuredClone(readings[n][s].filter((c) => c.id === id))];
      const order = new Map(plan.insights.map((y, q) => [y.id, q]));
      r[s].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
      fixed.delete(`${r.locale}:${id}`);
    });
  }
  if (halted()) return { plan, readings, repaired: [], corrected: [], remaining: issues };
  const again = fixed.size ? await review(f, nextPlan, next, gen, fixed) : [];
  const remaining = [
    ...valid.filter((x) => failedFix.has(x.id) || !fixed.has(`${x.locale}:${x.id}`)),
    ...(again ?? [...fixed].map((k) => { const [locale, id] = k.split(":"); return { id, locale: locale as DeepLocale, kind: "recheck", issue: "Recheck did not run." }; })),
    ...next.flatMap((r) => deepChecks(r, f, nextPlan)),
  ];
  return { plan: nextPlan, readings: next, repaired: [...fixed], corrected, remaining };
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
export const STAGES = ["facts", "plan", "write", "review", "repair", "polish_te", "save"] as const;
export type Stage = typeof STAGES[number];
export type DeepOpts = {
  dryRun?: boolean; now?: string; stage?: string; plan?: unknown; preview?: unknown; issues?: unknown; locales?: unknown; jobs?: unknown;
  /** Tests only. */
  llm?: LlmApi; budgetMs?: number;
};

/** Binds a plan and its previews to one birth input, chart and moment. */
export function sourceOf(birthInputId: string, c: Chart, now: number) {
  const planets = GRAHA_KEYS.map((p) => `${p}:${c.planets[p].lon.toFixed(3)}`).join(",");
  return digest(`${DEEP_VERSION}|${birthInputId}|${c.birth}|${c.exact}|${c.lagna}:${c.lagnaDeg.toFixed(3)}|${planets}|${now}`);
}

/** Uncovered past windows and missing future horizons. A reading with any of these is not saved. */
export function timelineGaps(plan: DeepPlan) {
  return plan.missing.filter((m) => m.startsWith("past_") || m.startsWith("future."));
}

/** Rebuilds a preview from the plan so ids, dates and chart come from code. */
export function canonical(r: DeepReading, c: Chart, f: DeepFacts, plan: DeepPlan): DeepReading {
  const got = new Map(cardsOf(r).map((x) => [x.id, x]));
  const of = (s: Screen) => plan.insights.filter((i) => i.screen === s).map((i) => toCard(i, got.get(i.id) as unknown as Record<string, unknown>, f, r.locale));
  return { version: DEEP_VERSION, locale: r.locale, now: plan.now, ...(plan.source ? { source: plan.source } : {}), exact: c.exact, dates: f.dates, you: of("you"), past: of("past"), future: of("future"), calendar: of("calendar"), chart: chartSnap(c) };
}

/** Chart horizon that still covers every transit and event the deep facts use. */
export function deepHorizon(birth: number, now: number) {
  return Math.min(90, Math.max(30, Math.ceil((now - birth) / YR) + 22));
}

export async function writeDeep(admin: SupabaseClient, readingIds: string[], opts: DeepOpts = {}) {
  const t0 = Date.now();
  const stage = opts.stage as Stage;
  if (!STAGES.includes(stage)) return { ok: false, error: "unknown_stage", stages: STAGES };
  if (new Set(readingIds).size !== readingIds.length) return { ok: false, error: "duplicate_readings" };
  const { data } = await admin.from("readings").select("id, profile_id, locale, status, content, birth_input_id, updated_at, is_child:facts->is_child").in("id", readingIds);
  const found = ((data ?? []) as Row[]).filter((r) => r.status === "ready" && r.content && r.birth_input_id);
  if (!found.length || found.length !== readingIds.length) return { ok: false, error: "not_ready_or_missing" };
  const rows = readingIds.map((id) => found.find((r) => r.id === id)!);
  if (new Set(rows.map((r) => r.profile_id)).size !== 1) return { ok: false, error: "mixed_profiles" };
  if (!deepAllowed(rows[0].profile_id)) return { ok: false, error: "deep_trial_only" };
  if (rows.some((r) => r.is_child === true)) return { ok: false, error: "child_chart" };
  const birthId = rows[0].birth_input_id!;
  if (rows.some((r) => r.birth_input_id !== birthId)) return { ok: false, error: "mixed_birth_inputs" };
  if (new Set(rows.map((r) => r.locale)).size !== rows.length) return { ok: false, error: "duplicate_locale" };
  const [{ data: bi, error: biErr }, { data: fam, error: famErr }] = await Promise.all([
    admin.from("birth_inputs").select("id, profile_id, source").eq("id", birthId).maybeSingle(),
    admin.from("chart_profiles").select("id").eq("birth_input_id", birthId).limit(1),
  ]);
  if (biErr || famErr) return { ok: false, error: "birth_lookup_failed" };
  const b = bi as { id: string; profile_id: string; source: string | null } | null;
  if (!b) return { ok: false, error: "no_birth_input" };
  if (b.profile_id !== rows[0].profile_id || b.source === "chart_profile" || (fam ?? []).length) return { ok: false, error: "family_chart" };

  const given = opts.plan as DeepPlan | undefined;
  const preview = Array.isArray(opts.preview) ? opts.preview as DeepReading[] : null;
  const jobs = parseJobs(opts.jobs);
  const nowIso = opts.now ?? given?.now ?? preview?.[0]?.now;
  if (!nowIso && Object.keys(jobs).length) return { ok: false, error: "now_required" };
  const nowMs = nowIso ? Date.parse(nowIso) : Date.now();
  if (!Number.isFinite(nowMs)) return { ok: false, error: "bad_now" };
  const now = new Date(nowMs).toISOString();
  const c = await chartForReading(admin, birthId, (birth) => deepHorizon(birth, nowMs));
  if (!c) return { ok: false, error: "no_birth_input" };
  if (c.resolution?.state === "conflict") return { ok: false, error: "birth_conflict" };
  const f = buildFacts(c, nowMs);
  const source = await sourceOf(birthId, c, nowMs);
  const runner = deepRunner({
    admin, profileId: rows[0].profile_id, readingFor: (L) => (rows.find((r) => r.locale === L) ?? rows[0]).id, source, jobs,
    deadline: (opts.llm ? opts.llm.clock() : t0) + (opts.budgetMs ?? 110_000), api: opts.llm,
  });
  const gen: Generate = runner.gen;
  const meta = () => ({ now, total_ms: Date.now() - t0, calls: runner.tot.calls, cost: Number(runner.tot.cost.toFixed(4)) });
  const finish = async (res: Record<string, unknown>) => {
    if (runner.pending()) return { ok: true, dry_run: true, pending: true, stage, jobs: runner.jobs, now, total_ms: Date.now() - t0 };
    await runner.flush();
    return { ...res, ...meta() };
  };

  if (stage === "facts") return { ok: true, dry_run: true, facts: f, ...meta() };
  if (stage === "plan") {
    const p = await interpret(f, gen);
    return finish({ ok: !!p, dry_run: true, plan: p ? { ...p, source } : null, ...(p ? {} : { error: "plan_failed" }) });
  }

  if (!given) return { ok: false, error: "plan_required" };
  if (given.source !== source || given.now !== now) return { ok: false, error: "plan_mismatch" };
  const plan = normalizePlan(given, f);
  if (!plan.insights.length) return { ok: false, error: "bad_plan" };

  if (stage === "write") {
    const ls = [...new Set((Array.isArray(opts.locales) ? opts.locales : rows.map((r) => r.locale)).filter((l): l is DeepLocale => l === "en" || l === "te" || l === "hi"))];
    if (!ls.length) return { ok: false, error: "bad_locales" };
    const out = await Promise.all(ls.map((L) => writeReading(c, f, plan, L, gen)));
    return finish({ ok: out.every(Boolean), dry_run: true, preview: out, checks: out.flatMap((r) => r ? deepChecks(r, f, plan) : []) });
  }

  if (!preview?.length || !preview.every((r) => deepReady(r, r?.locale))) return { ok: false, error: "preview_required" };
  if (preview.some((r) => r.source !== source || r.now !== now)) return { ok: false, error: "preview_mismatch" };
  if (new Set(preview.map((r) => r.locale)).size !== preview.length) return { ok: false, error: "duplicate_locale" };

  if (stage === "polish_te") {
    const te = preview.find((r) => r.locale === "te");
    const p = te ? await polishTelugu(te, gen) : null;
    return finish({ ok: !!p, dry_run: true, polished: p });
  }
  if (stage === "review") {
    const found2 = await review(f, plan, preview, gen);
    return finish({ ok: !!found2, dry_run: true, issues: [...preview.flatMap((r) => deepChecks(r, f, plan)), ...(found2 ?? [])] });
  }
  if (stage === "repair") {
    const res = await repair(f, plan, preview, Array.isArray(opts.issues) ? opts.issues as Issue[] : [], gen, runner.pending);
    return finish({ ok: true, dry_run: true, plan: res.plan, preview: res.readings, repaired: res.repaired, corrected: res.corrected, remaining: res.remaining });
  }

  // save
  const readings = rows.map((r) => preview.find((p) => p.locale === r.locale)!);
  if (readings.some((r) => !r)) return { ok: false, error: "preview_rejected" };
  const issues = readings.flatMap((r) => deepChecks(r, f, plan));
  if (issues.length) return { ok: false, error: "preview_rejected", issues };
  const gaps = timelineGaps(plan);
  if (gaps.length) return { ok: false, error: "timeline_incomplete", missing: gaps };
  const clean = readings.map((r) => canonical(r, c, f, plan));
  if (opts.dryRun !== false) return { ok: true, dry_run: true, plan, preview: clean, issues, ...meta() };

  const saved: string[] = [];
  for (let k = 0; k < rows.length; k++) {
    let cur = { content: rows[k].content!, updated_at: rows[k].updated_at, birth_input_id: birthId as string | null };
    for (let n = 0; n < 3; n++) {
      if (cur.birth_input_id !== birthId) break;
      const v7 = (cur.content.v7 ?? {}) as Record<string, unknown>;
      const { data: upd } = await admin.from("readings").update({ content: { ...cur.content, v7: { ...v7, deep: clean[k] } }, updated_at: new Date().toISOString() })
        .eq("id", rows[k].id).eq("updated_at", cur.updated_at).eq("status", "ready").eq("birth_input_id", birthId).select("id");
      if ((upd ?? []).length) { saved.push(rows[k].id); break; }
      const { data: fresh } = await admin.from("readings").select("content, updated_at, birth_input_id").eq("id", rows[k].id).maybeSingle();
      if (!fresh) break;
      cur = fresh as typeof cur;
    }
  }
  return { ok: saved.length === rows.length, saved, missing: plan.missing, ...meta() };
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
