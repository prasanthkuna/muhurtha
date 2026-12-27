/**
 * story1: one plan of three or four life themes, then You / Past / Forecast written from it.
 * Stored at content.v7.story. Old book and guide stay in place, so removing the key is a full rollback.
 * Trial gate: STORY_USERS (default one profile). STORY=off stops writes. STORY_USERS=all opens it later.
 * Never for a child chart. Works when birth time is not exact, without inventing rising-sign precision.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { areaPromises, AREA_NOUN, type Chart, YR } from "./vedic_core.ts";
import { chartForReading } from "./life_guide.ts";
import { call, type Ctx } from "./v7.ts";
import { TE_TAIL, voice, type VoiceLocale } from "./plain_voice.ts";

export const STORY_VERSION = "story1";
export const STORY_TRIAL_DEFAULT = "d03368e2-0e1a-4587-a540-0bc26c697893";
const OFF = new Set(["off", "0", "false", "no", "disabled"]);
const DAY = 86400000;

export type StoryLocale = VoiceLocale;
export type StoryCard = { id: string; title: string; text: string };
export type StoryPhase = { id: string; years: string; title: string; felt: string; left: string };
export type StoryArea = { id: string; title: string; months: string; text: string; action: string; practice: string };
export type StoryChart = {
  lagna: number | null; moon: number; star: number; pada: number;
  planets: { name: string; degree: number; house: number; sign: number; rules: number[]; aspects: number[]; dignity: string; retro: boolean }[];
};
export type Story = {
  version: typeof STORY_VERSION;
  locale: StoryLocale;
  exact: boolean;
  dates_exact: boolean;
  themes: { id: string; title: string; gist: string }[];
  you: { portrait: { title: string; paragraphs: string[] }; areas: StoryCard[] };
  past: { phases: StoryPhase[] };
  forecast: {
    now: { title: string; text: string; months: string };
    next: { title: string; text: string; months: string };
    areas: StoryArea[];
  };
  chart: StoryChart;
};

export function storyAllowed(profileId: string | null | undefined, env: (k: string) => string | undefined = (k) => Deno.env.get(k)): boolean {
  if (!profileId) return false;
  if (OFF.has((env("STORY") ?? "on").trim().toLowerCase())) return false;
  const raw = (env("STORY_USERS") ?? STORY_TRIAL_DEFAULT).trim();
  if (raw.toLowerCase() === "all") return true;
  return raw.split(/[,\s]+/).filter(Boolean).includes(profileId);
}

const AREA = AREA_NOUN;
const YOUNG: Record<number, [number, string]> = {
  10: [22, "standing with teachers and elders"],
  7: [18, "close friendships"],
  2: [18, "family talk at home"],
  11: [18, "friends and groups"],
  6: [18, "study routines and small health habits"],
  5: [16, "play, study and making things"],
};
const areaName = (h: number, age: number) => {
  const y = YOUNG[h];
  return y && age < y[0] ? y[1] : AREA[h - 1];
};
const stageOf = (a: number) => a < 5 ? "early childhood: home, care and play" : a < 15 ? "school years: home, learning, friends and play" : a < 22 ? "youth: studies and first choices" : a < 40 ? "building years: work, home and family" : a < 60 ? "middle years: responsibility" : "later years";
const yr = (t: number) => new Date(t).getUTCFullYear();
const yearsOf = (s: number, e: number) => { const a = yr(s), b = yr(Math.max(s, e - DAY)); return a === b ? `${a}` : `${a}–${b}`; };
const MON: Record<StoryLocale, string[]> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  te: ["జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జులై", "ఆగస్టు", "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్"],
  hi: ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"],
};
const monthsOf = (s: number, e: number, lang: StoryLocale = "en") => {
  const a = new Date(s), b = new Date(Math.max(s, e - DAY));
  const mon = MON[lang];
  const left = `${mon[a.getUTCMonth()]} ${a.getUTCFullYear()}`, right = `${mon[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
  return left === right ? left : `${left} – ${right}`;
};
const windowForHouse = (c: Chart, h: number, nowMs: number, yearEnd: number, lang: StoryLocale) => {
  const ads = c.mds.flatMap((m) => m.ads);
  const hit = ads.find((a) => a.e > nowMs && a.s < yearEnd && (c.planets[a.lord]?.house === h || (c.planets[a.lord]?.rules ?? []).includes(h)));
  return monthsOf(hit ? Math.max(hit.s, nowMs) : nowMs, hit ? Math.min(hit.e, yearEnd) : yearEnd, lang);
};
const toneOf = (score: number) => score >= 1.2 ? "easier" : score <= -0.4 ? "heavier" : "mixed";

export type PlanPhase = { id: string; years: string; ages: string; age: number; stage: string; tone: string; areas: string[]; start: number; end: number };
export type StoryPlan = {
  exact: boolean; datesExact: boolean; ageNow: number; moonBased: boolean;
  themes: { id: string; area: string; strength: string }[];
  youAreas: { id: string; area: string; strength: string }[];
  past: PlanPhase[];
  now: { months: string; areas: string[]; tone: string };
  next: { months: string; areas: string[]; tone: string };
  yearAreas: { id: string; area: string; months: string; tone: string }[];
};

function datesSettled(c: Chart) {
  if (c.exact) return true;
  const d = c.resolution?.window?.dasha;
  return d?.mdStable === true && d?.adStable === true && c.resolution?.state !== "conflict";
}

function rankHouses(c: Chart) {
  return areaPromises(c).slice().sort((a, b) => b.score - a.score || a.h - b.h);
}

function activeAreas(c: Chart, mainHouseHint: number, age: number, n: number) {
  const ranked = rankHouses(c);
  const pick = [mainHouseHint, ...ranked.map((x) => x.h)].filter((h, i, xs) => h >= 1 && h <= 12 && xs.indexOf(h) === i);
  return pick.slice(0, n).map((h) => areaName(h, age));
}

function mdScore(c: Chart, lord: string) {
  const x = c.planets[lord as keyof Chart["planets"]];
  if (!x) return 0;
  const h = [1, 4, 5, 7, 9, 10].includes(x.house) ? 1 : [6, 8, 12].includes(x.house) ? -1 : 0;
  return x.func + h;
}

/** Code plan: same chart in, same themes and windows out, in any language. No house numbers leave this function. */
export function buildStoryPlan(c: Chart, nowMs: number, lang: StoryLocale = "en"): StoryPlan {
  const ageNow = Math.max(0, Math.floor((nowMs - c.birth) / YR));
  const datesExact = datesSettled(c);
  const ranked = rankHouses(c);
  const themes = ranked.slice(0, 4).map((p) => ({ id: `t${p.h}`, area: areaName(p.h, ageNow), strength: p.strength }));
  const youIds = [1, 10, 2, 7, 4, 5, 11].filter((h, i, xs) => xs.indexOf(h) === i);
  const youAreas = youIds.slice(0, 5).map((h) => {
    const p = ranked.find((x) => x.h === h) ?? ranked[0];
    return { id: `y${h}`, area: areaName(h, ageNow), strength: p.strength };
  });
  const past: PlanPhase[] = [];
  if (datesExact) {
    for (const m of c.mds) {
      if (m.e > nowMs || m.e <= c.birth) continue;
      const s = Math.max(m.s, c.birth), age = Math.floor((s - c.birth) / YR);
      past.push({
        id: `p${yr(s)}`, years: yearsOf(s, m.e), ages: `${age}–${Math.floor((m.e - c.birth) / YR)}`,
        age, stage: stageOf(age), tone: toneOf(mdScore(c, m.lord)),
        areas: activeAreas(c, c.planets[m.lord]?.house ?? 1, age, 2), start: s, end: m.e,
      });
    }
    past.sort((a, b) => b.end - a.end);
  } else {
    const bands = [[0, 12], [12, 18], [18, 25], [25, 32], [32, 40], [40, 55], [55, 70]] as const;
    for (const [a0, a1] of bands) {
      if (ageNow < a0 + 1) continue;
      const endAge = Math.min(a1, ageNow);
      if (endAge <= a0) continue;
      const s = c.birth + a0 * YR, e = c.birth + endAge * YR;
      if (e > nowMs) continue;
      past.push({
        id: `p${yr(s)}`, years: yearsOf(s, e), ages: `${a0}–${endAge}`,
        age: a0, stage: stageOf(a0), tone: "mixed",
        areas: activeAreas(c, 1, a0, 2), start: s, end: e,
      });
    }
    past.sort((a, b) => b.end - a.end);
  }
  const ads = c.mds.flatMap((m) => m.ads.map((a) => ({ ...a, md: m.lord })));
  const cur = datesExact ? ads.find((a) => a.s <= nowMs && nowMs < a.e) : undefined;
  const nxt = cur ? ads.find((a) => a.s >= cur.e) : undefined;
  const yearEnd = nowMs + 365 * DAY;
  const nowMonths = datesExact && cur ? monthsOf(cur.s, cur.e, lang) : `${yr(nowMs)}`;
  const nextMonths = datesExact && nxt ? monthsOf(nxt.s, nxt.e, lang) : `${yr(nowMs)} – ${yr(nowMs) + 1}`;
  const yearAreas = ranked.slice(0, 3).map((p) => ({
    id: `f${p.h}`, area: areaName(p.h, ageNow),
    months: datesExact ? windowForHouse(c, p.h, nowMs, yearEnd, lang) : `${yr(nowMs)}–${yr(yearEnd)}`,
    tone: toneOf(p.score),
  }));
  return {
    exact: c.exact, datesExact, ageNow, moonBased: !c.exact,
    themes, youAreas, past: past.slice(0, 8),
    now: { months: nowMonths, areas: activeAreas(c, cur ? (c.planets[cur.lord]?.house ?? 1) : 1, ageNow, 2), tone: cur ? toneOf(mdScore(c, cur.lord)) : "mixed" },
    next: { months: nextMonths, areas: activeAreas(c, nxt ? (c.planets[nxt.lord]?.house ?? 1) : 1, ageNow, 2), tone: nxt ? toneOf(mdScore(c, nxt.lord)) : "mixed" },
    yearAreas,
  };
}

export function chartSnap(c: Chart): StoryChart {
  return {
    lagna: c.exact ? c.lagna : null, moon: c.moonSign, star: c.moonNak, pada: c.moonPada,
    planets: Object.values(c.planets).map((p) => ({
      name: p.p, degree: Math.floor(p.deg * 100) / 100, house: p.house, sign: p.sign,
      rules: p.rules, aspects: p.p === "Rahu" || p.p === "Ketu" ? [] : p.aspects, dignity: p.dignity, retro: p.retro,
    })),
  };
}

const JARGON: Record<StoryLocale, RegExp> = {
  en: /\b(jyotisha|kendra|trikona|dusthana|navamsa|ashtakavarga|dasha|mahadasha|antardasha|d9|d10|\d+(st|nd|rd|th)\s+house|house of|houses|saturn|jupiter|mars|venus|mercury|rahu|ketu|lagna|nakshatra)\b/i,
  te: /(([0-9౦-౯]+వ|ఒకటో|రెండో|మూడో|నాలుగో|ఐదో|అయిదో|ఆరో|ఏడో|ఎనిమిదో|తొమ్మిదో|పదో|పదకొండో|పన్నెండో)\s*(ఇంట|భావ|స్థాన)|కేంద్రం|త్రికోణం|నవాంశ|దశాంశ|అష్టకవర్గ|మహాదశ|అంతర్దశ|లగ్న|నక్షత్ర)/u,
  hi: /([0-9]+वें\s*भाव|केंद्र|त्रिकोण|नवांश|दशांश|अष्टकवर्ग|महादशा|अंतर्दशा|लग्न|नक्षत्र)/u,
};
const FOREIGN: Record<StoryLocale, RegExp> = {
  en: /(?!\p{Script=Latin})\p{L}/u,
  te: /(?![\u0c00-\u0c7f])\p{L}/u,
  hi: /(?![\u0900-\u097f])\p{L}/u,
};
const PAST_PRESENT: Record<StoryLocale, RegExp> = {
  en: /\b(you are|you're|you feel|you will|this year|right now)\b/i,
  te: /(ఉంటారు|చేస్తారు|అవుతారు|ఈ ఏడాది|ఇప్పుడు మీరు)/u,
  hi: /(आप हैं|आप करते|इस साल|अभी आप)/u,
};
const PAST_ADVICE: Record<StoryLocale, RegExp> = {
  en: /\b(should|try to|make sure|remember to|start doing)\b/i,
  te: /(చేయండి|చూడండి|పెట్టండి|రాసుకోండి)/u,
  hi: /(कीजिए|करें|कोशिश करें)/u,
};
const ADULT_CHILD: Record<StoryLocale, RegExp> = {
  en: /\b(career|salary|marriage|romance|invest|office politics)\b/i,
  te: /(ఉద్యోగం|జీతం|పెళ్లి|ప్రేమ వ్యవహారం|పెట్టుబడి)/u,
  hi: /(करियर|वेतन|शादी|निवेश)/u,
};

const norm = (s: string) => s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

export function textIssue(text: string, lang: StoryLocale, kind: "past" | "other", age?: number): string | null {
  const t = String(text ?? "").trim();
  if (!t) return "missing";
  if (FOREIGN[lang].test(t) || (lang === "te" && /[ఱఴ]/u.test(t))) return "script";
  if (JARGON[lang].test(t)) return "jargon";
  if (kind === "past") {
    if (PAST_PRESENT[lang].test(t)) return "tense";
    if (PAST_ADVICE[lang].test(t)) return "advice";
    if ((age ?? 99) < 16 && ADULT_CHILD[lang].test(t)) return "age";
  }
  return null;
}

export function storyChecks(story: Story): { at: string; reason: string }[] {
  const out: { at: string; reason: string }[] = [];
  const seen = new Set<string>();
  const walk = (at: string, text: string, kind: "past" | "other", age?: number) => {
    const issue = textIssue(text, story.locale, kind, age);
    if (issue) out.push({ at, reason: issue });
    const n = norm(text);
    if (n.length >= 28) {
      if (seen.has(n)) out.push({ at, reason: "repeat" });
      seen.add(n);
    }
  };
  walk("you.portrait.title", story.you.portrait.title, "other");
  story.you.portrait.paragraphs.forEach((p, i) => walk(`you.portrait.p${i}`, p, "other"));
  for (const a of story.you.areas) { walk(`you.${a.id}.title`, a.title, "other"); walk(`you.${a.id}.text`, a.text, "other"); }
  const yearSet = new Map<string, string>();
  for (const p of story.past.phases) {
    walk(`past.${p.id}.title`, p.title, "past");
    walk(`past.${p.id}.felt`, p.felt, "past");
    walk(`past.${p.id}.left`, p.left, "past");
    if (yearSet.has(p.years)) out.push({ at: `past.${p.id}`, reason: "overlap" });
    yearSet.set(p.years, p.id);
    const blob = `${p.title} ${p.felt} ${p.left}`.toLowerCase();
    if (/(breakthrough|easy years|సులువైన ఏళ్లు)/.test(blob) && /(harder stretch|heavy years|కష్టమైన)/.test(blob)) {
      out.push({ at: `past.${p.id}`, reason: "contradict" });
    }
  }
  walk("forecast.now.title", story.forecast.now.title, "other");
  walk("forecast.now.text", story.forecast.now.text, "other");
  walk("forecast.next.title", story.forecast.next.title, "other");
  walk("forecast.next.text", story.forecast.next.text, "other");
  for (const a of story.forecast.areas) {
    walk(`forecast.${a.id}.title`, a.title, "other");
    walk(`forecast.${a.id}.text`, a.text, "other");
    walk(`forecast.${a.id}.action`, a.action, "other");
    walk(`forecast.${a.id}.practice`, a.practice, "other");
  }
  return out;
}

export function storyReady(story: Story | null | undefined, locale: string): story is Story {
  return !!story && story.version === STORY_VERSION && story.locale === locale &&
    !!story.you?.portrait?.title && (story.you.portrait.paragraphs?.length ?? 0) >= 1 &&
    (story.you.areas?.length ?? 0) >= 4 && (story.past?.phases?.length ?? 0) >= 1 &&
    !!story.forecast?.now?.text && !!story.forecast?.next?.text && (story.forecast.areas?.length ?? 0) >= 2;
}

type Generate = (name: string, system: string, data: string, schema: Record<string, unknown>, budget: number) =>
  Promise<Record<string, unknown> | null>;

const obj = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const str = { type: "string" };
const arr = (items: unknown, min: number, max: number) => ({ type: "array", items, minItems: min, maxItems: max });

function writer(lang: StoryLocale, screen: string) {
  return [
    `You write the ${screen} of a private life reading. One shared voice across You, Past and Forecast.`,
    voice(lang),
    "Speak as someone who knows this person. Plain life themes only. Never explain planets, houses, signs or dashas. Never copy the example lines.",
    "Never invent a job, marriage, child, illness, purchase or past event. No scores, no ratings.",
    lang === "te" ? TE_TAIL : "",
    "Return only JSON matching the schema.",
  ].filter(Boolean).join("\n");
}

function planPayload(plan: StoryPlan) {
  return {
    age_now: plan.ageNow,
    birth_time: plan.exact ? "exact" : "not exact: read from the Moon, no rising-sign claims, no false precision",
    dates: plan.datesExact ? "month windows are usable" : "use years and broad stretches only, never exact months",
    themes: plan.themes,
    you_areas: plan.youAreas,
    past: plan.past.map(({ id, years, ages, stage, tone, areas }) => ({ id, years, ages, stage, tone, areas })),
    now: plan.now, next: plan.next, year_areas: plan.yearAreas,
  };
}

async function rewrite(generate: Generate, lang: StoryLocale, name: string, fields: Record<string, string>, issue: string) {
  const keys = Object.keys(fields);
  const sys = lang === "te"
    ? `ఈ వాక్యాలను అదే అర్థంతో తిరిగి రాయండి. సమస్య: ${issue}. సహజమైన ఆంధ్ర తెలుగు, మీరు/-ండి. JSON మాత్రమే.`
    : lang === "hi"
    ? `इन पंक्तियों को उसी अर्थ में फिर लिखें। समस्या: ${issue}। सरल, गर्मजोशी भरी हिंदी। केवल JSON।`
    : `Rewrite these lines with the same meaning. Problem to fix: ${issue}. Warm Indian English. JSON only.`;
  const out = await generate(name, sys, JSON.stringify({ fields }), obj(Object.fromEntries(keys.map((k) => [k, str]))), keys.length * 400);
  if (!out) return null;
  const next: Record<string, string> = {};
  for (const k of keys) {
    const v = String(out[k] ?? "").trim();
    if (!v) return null;
    next[k] = v;
  }
  return next;
}

export async function composeStory(c: Chart, lang: StoryLocale, generate: Generate, nowMs = Date.now()): Promise<Story | null> {
  if (c.resolution?.state === "conflict") return null;
  const plan = buildStoryPlan(c, nowMs, lang);
  if (plan.themes.length < 3 || plan.youAreas.length < 4) return null;
  const payload = JSON.stringify(planPayload(plan));

  const themeOut = await generate("story_themes", writer(lang, "shared theme plan"), payload, obj({
    themes: arr(obj({ id: str, title: str, gist: str }), 3, 4),
  }), 1800);
  const themes = (themeOut?.themes ?? []) as Story["themes"];
  if (themes.length < 3) return null;

  const youOut = await generate("story_you", writer(lang, "You screen: who this person is") + "\nPortrait: two short paragraphs. Then 4 or 5 life areas, each a different point. No weekly homework list.", JSON.stringify({ ...planPayload(plan), themes }), obj({
    portrait: obj({ title: str, paragraphs: arr(str, 2, 3) }),
    areas: arr(obj({ id: str, title: str, text: str }), 4, 5),
  }), 3200);

  const pastOut = await generate("story_past", writer(lang, "Past screen: what those years felt like") + "\nPast tense only. How it may have felt, and what it left. No advice. Age-appropriate. Newest first. Use the given years.", JSON.stringify({ ...planPayload(plan), themes }), obj({
    phases: arr(obj({ id: str, title: str, felt: str, left: str }), Math.max(1, plan.past.length), Math.max(1, plan.past.length)),
  }), 3600);

  const fcOut = await generate("story_forecast", writer(lang, "Forecast screen: what is coming and what to do") + "\nNow, next, then two or three areas that matter this year. Each area: the months, what is happening, one specific action, one personal practice. Practices must differ.", JSON.stringify({ ...planPayload(plan), themes }), obj({
    now: obj({ title: str, text: str }),
    next: obj({ title: str, text: str }),
    areas: arr(obj({ id: str, title: str, text: str, action: str, practice: str }), 2, 3),
  }), 3200);

  const portrait = (youOut?.portrait ?? null) as Story["you"]["portrait"] | null;
  let areas = ((youOut?.areas ?? []) as StoryCard[]).filter((a) => a?.id && a.title && a.text);
  if (!portrait?.title || !Array.isArray(portrait.paragraphs) || portrait.paragraphs.length < 1) return null;

  const repairText = async (name: string, fields: Record<string, string>, kind: "past" | "other", age?: number) => {
    const bad = Object.entries(fields).find(([, v]) => textIssue(v, lang, kind, age));
    if (!bad) return fields;
    const fixed = await rewrite(generate, lang, name, fields, textIssue(bad[1], lang, kind, age) ?? "rewrite");
    if (!fixed) return fields;
    return Object.values(fixed).some((v) => textIssue(v, lang, kind, age)) ? fields : fixed;
  };

  const pFix = await repairText("story_fix_portrait", { title: portrait.title, p0: portrait.paragraphs[0] ?? "", p1: portrait.paragraphs[1] ?? portrait.paragraphs[0] ?? "" }, "other");
  const youPortrait = { title: pFix.title, paragraphs: [pFix.p0, pFix.p1].filter(Boolean) };

  const keptAreas: StoryCard[] = [];
  for (const a of areas) {
    const fixed = await repairText("story_fix_" + a.id, { title: a.title, text: a.text }, "other");
    if (!textIssue(fixed.title, lang, "other") && !textIssue(fixed.text, lang, "other")) keptAreas.push({ id: a.id, title: fixed.title, text: fixed.text });
  }
  areas = keptAreas.slice(0, 5);
  if (areas.length < 4) return null;

  const pastDraft = ((pastOut?.phases ?? []) as { id: string; title: string; felt: string; left: string }[]);
  const phases: StoryPhase[] = [];
  for (const src of plan.past) {
    const d = pastDraft.find((x) => x.id === src.id) ?? pastDraft[phases.length];
    if (!d) continue;
    const fixed = await repairText("story_fix_" + src.id, { title: d.title, felt: d.felt, left: d.left }, "past", src.age);
    if (textIssue(fixed.felt, lang, "past", src.age) || textIssue(fixed.left, lang, "past", src.age)) continue;
    phases.push({ id: src.id, years: src.years, title: fixed.title, felt: fixed.felt, left: fixed.left });
  }
  if (!phases.length && plan.past.length) return null;

  const now = (fcOut?.now ?? { title: "", text: "" }) as { title: string; text: string };
  const next = (fcOut?.next ?? { title: "", text: "" }) as { title: string; text: string };
  const nowTitle = lang === "te" ? "ఇప్పుడు" : lang === "hi" ? "अभी" : "Now";
  const nextTitle = lang === "te" ? "తర్వాత" : lang === "hi" ? "आगे" : "Next";
  const nowFix = await repairText("story_fix_now", { title: now.title || nowTitle, text: now.text || plan.now.areas.join(", ") }, "other");
  const nextFix = await repairText("story_fix_next", { title: next.title || nextTitle, text: next.text || plan.next.areas.join(", ") }, "other");
  const fcAreas: StoryArea[] = [];
  const drafted = ((fcOut?.areas ?? []) as StoryArea[]);
  for (const src of plan.yearAreas) {
    const d = drafted.find((x) => x.id === src.id) ?? drafted[fcAreas.length];
    if (!d) continue;
    const fixed = await repairText("story_fix_" + src.id, { title: d.title, text: d.text, action: d.action, practice: d.practice }, "other");
    if (Object.values(fixed).some((v) => textIssue(v, lang, "other"))) continue;
    fcAreas.push({ id: src.id, title: fixed.title, months: src.months, text: fixed.text, action: fixed.action, practice: fixed.practice });
  }
  if (fcAreas.length < 2) return null;

  const story: Story = {
    version: STORY_VERSION, locale: lang, exact: plan.exact, dates_exact: plan.datesExact,
    themes: themes.slice(0, 4),
    you: { portrait: youPortrait, areas },
    past: { phases },
    forecast: {
      now: { title: nowFix.title, text: nowFix.text, months: plan.now.months },
      next: { title: nextFix.title, text: nextFix.text, months: plan.next.months },
      areas: fcAreas.slice(0, 3),
    },
    chart: chartSnap(c),
  };
  return storyReady(story, lang) && storyChecks(story).length === 0 ? story : null;
}

type Row = { id: string; profile_id: string; locale: StoryLocale; status: string; content: Record<string, unknown> | null; birth_input_id: string | null; updated_at: string; is_child?: boolean | null };

export async function writeStory(admin: SupabaseClient, readingIds: string[], opts: { dryRun?: boolean; now?: string } = {}) {
  const t0 = Date.now();
  const { data } = await admin.from("readings").select("id, profile_id, locale, status, content, birth_input_id, updated_at, is_child:facts->is_child").in("id", readingIds);
  const rows = ((data ?? []) as Row[]).filter((r) => r.status === "ready" && r.content && r.birth_input_id);
  if (!rows.length || rows.length !== readingIds.length) return { ok: false, error: "not_ready_or_missing" };
  if (new Set(rows.map((r) => r.profile_id)).size !== 1) return { ok: false, error: "mixed_profiles" };
  if (!storyAllowed(rows[0].profile_id)) return { ok: false, error: "story_trial_only" };
  if (rows.some((r) => r.is_child === true)) return { ok: false, error: "child_chart" };
  const nowMs = opts.now ? Date.parse(opts.now) : Date.now();
  const c = await chartForReading(admin, rows[0].birth_input_id!);
  if (!c) return { ok: false, error: "no_birth_input" };
  const results = [];
  for (const r of rows) {
    const tot = { cost: 0, calls: 0 };
    const ctx: Ctx = { admin, profileId: r.profile_id, readingId: r.id, L: r.locale, tot, ids: [] };
    const story = await composeStory(c, r.locale, async (name, system, payload, schema, limit) =>
      (await call({ ...ctx, ids: [] }, system, payload, name, schema, limit, "medium", { guard: false })).out
    );
    results.push({ r, story, flags: story ? storyChecks(story) : [{ at: "write", reason: "missing" }], cost: tot.cost, calls: tot.calls });
  }
  const summary = { total_ms: Date.now() - t0, exact: c.exact, locales: results.map((x) => x.r.locale) };
  if (opts.dryRun) return { ok: results.every((x) => x.story), dry_run: true, ...summary, preview: results.map((x) => x.story), flags: results.map((x) => x.flags) };
  const saved: string[] = [];
  for (const x of results) {
    if (!x.story) continue;
    let cur = { content: x.r.content!, updated_at: x.r.updated_at };
    for (let i = 0; i < 3; i++) {
      const v7 = (cur.content.v7 ?? {}) as Record<string, unknown>;
      const { data: upd } = await admin.from("readings").update({
        content: { ...cur.content, v7: { ...v7, story: x.story } },
        updated_at: new Date().toISOString(),
      }).eq("id", x.r.id).eq("updated_at", cur.updated_at).eq("status", "ready").select("id");
      if ((upd ?? []).length) { saved.push(x.r.id); break; }
      const { data: fresh } = await admin.from("readings").select("content, updated_at").eq("id", x.r.id).maybeSingle();
      if (!fresh) break;
      cur = fresh as { content: Record<string, unknown>; updated_at: string };
    }
  }
  return { ok: saved.length === results.length, saved, ...summary };
}

export async function removeStory(admin: SupabaseClient, readingId: string) {
  const { data } = await admin.from("readings").select("id, content, updated_at").eq("id", readingId).maybeSingle();
  const r = data as { id: string; content: Record<string, unknown> | null; updated_at: string } | null;
  const v7 = (r?.content?.v7 ?? null) as Record<string, unknown> | null;
  if (!r || !v7?.story) return { ok: false, error: "no_story" };
  const { story: _s, ...rest } = v7;
  const { data: upd } = await admin.from("readings").update({ content: { ...r.content, v7: rest }, updated_at: new Date().toISOString() }).eq("id", r.id).eq("updated_at", r.updated_at).select("id");
  return (upd ?? []).length ? { ok: true } : { ok: false, error: "concurrent_update" };
}
