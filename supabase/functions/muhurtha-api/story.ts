/**
 * story1: one plan of three or four life themes, then You / Past / Forecast written from it.
 * Stored at content.v7.story. Old book and guide stay in place, so removing the key is a full rollback.
 * Trial gate: STORY_USERS (default one profile). STORY=off stops writes. STORY_USERS=all opens it later.
 * Never for a child chart. Works when birth time is not exact, without inventing rising-sign precision.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { activation, areaPromises, AREA_NOUN, type Chart, type P, YR } from "./vedic_core.ts";
import { chartForReading } from "./life_guide.ts";
import { call, type Ctx } from "./v7.ts";
import { type VoiceLocale } from "./plain_voice.ts";

export const STORY_VERSION = "story1";
export const STORY_TRIAL_DEFAULT = "d03368e2-0e1a-4587-a540-0bc26c697893";
const OFF = new Set(["off", "0", "false", "no", "disabled"]);
const DAY = 86400000;
const YEAR = 365 * DAY;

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
export type StoryFail = { error: string; at?: string; flags?: { at: string; reason: string }[] };
export type StoryResult = { story: Story | null; fail: StoryFail | null };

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
const CHILD_NOTE: Record<number, string> = {
  1: "how they come across, their pace, and whether they seem older than their years",
  2: "family talk at home and small everyday money habits",
  3: "courage with siblings, classmates and first tries",
  4: "home, care, and whether evenings felt settled",
  5: "play, schoolwork and making things",
  6: "study routines, small health habits and everyday problems",
  7: "close friendships and learning to trust",
  8: "sudden changes at home and how quickly they recovered",
  9: "teachers, elders and the stories that guided them",
  10: "standing with teachers and the wish to do well",
  11: "friends, groups and small wishes",
  12: "sleep, rest and spending on small hopes",
};
const areaName = (h: number, age: number) => {
  const y = YOUNG[h];
  return y && age < y[0] ? y[1] : AREA[h - 1];
};
const BANDS: [number, number, string][] = [
  [0, 5, "early childhood: home, care and play"],
  [5, 12, "later childhood: home, school and play"],
  [12, 18, "school years: learning, friends and growing responsibility"],
  [18, 25, "youth: studies, first work and first choices"],
  [25, 40, "building years: work, home and family"],
  [40, 60, "middle years: responsibility"],
  [60, 100, "later years"],
];
const stageSpan = (age0: number, age1: number) => {
  const hit = BANDS.filter(([a, b]) => age0 < b && (age1 > a || age0 === age1)).map((b) => b[2]);
  return hit.length ? hit.join(", then ") : BANDS[BANDS.length - 1][2];
};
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
const broadOf = (s: number, e: number, lang: StoryLocale) => {
  const y0 = yr(s), y1 = yr(Math.max(s, e - DAY));
  const mid = new Date((s + e) / 2).getUTCMonth();
  const part = lang === "te" ? (mid < 4 ? "మొదటి భాగం" : mid < 8 ? "మధ్య భాగం" : "చివరి భాగం")
    : lang === "hi" ? (mid < 4 ? "शुरुआती हिस्सा" : mid < 8 ? "बीच का हिस्सा" : "आखिरी हिस्सा")
    : (mid < 4 ? "early" : mid < 8 ? "middle" : "later");
  return y0 === y1 ? `${part} ${y0}` : `${y0}–${y1}`;
};
const toneOf = (score: number) => score >= 1.2 ? "easier" : score <= -0.4 ? "heavier" : "mixed";
const PLANETISH = /\b(sun|moon|mars|mercury|jupiter|venus|saturn|rahu|ketu|yoga|force|lagna|nakshatra|dasha|house)\b/i;
const HEALTHISH = /\b(overwork|inflammation|chronic strain|illness|disease|diagnos\w*|symptom|inflammation)\b/i;
const WARNISH = /\b(watch for|must guard|guard health|must protect|must avoid|take strain)\b/i;
const ENGINEISH = /\b(this side of you|this force|often shows up through|mixed tone|underlying capacity|not especially foregrounded)\b/i;
const LABELISH = /\b(how you carry yourself|family and savings|courage, siblings and your own initiative|home and inner peace|learning, children and creative ideas|daily work, routines and health|sudden change and shared money|teachers, faith and luck|work and reputation|income and friendships|rest, spending and far places)\b/i;
const ADULTISH = /\b(career|salary|marriage|romance|invest|office|partner|reputation|shared money|joint money|public role|status|workplace)\b/i;

export type PlanNote = { id: string; area: string; strength: string; notes: string[] };
export type PlanPhase = {
  id: string; years: string; ages: string; age: number; ageEnd: number; stage: string; tone: string;
  areas: string[]; notes: string[]; start: number; end: number;
};
export type StoryPlan = {
  exact: boolean; datesExact: boolean; ageNow: number; moonBased: boolean;
  themes: PlanNote[];
  youAreas: PlanNote[];
  past: PlanPhase[];
  now: { months: string; areas: string[]; notes: string[]; tone: string };
  next: { months: string; areas: string[]; notes: string[]; tone: string };
  yearAreas: { id: string; area: string; months: string; tone: string; notes: string[] }[];
};

function datesSettled(c: Chart) {
  if (c.exact) return true;
  const d = c.resolution?.window?.dasha;
  return d?.mdStable === true && d?.adStable === true && c.resolution?.state !== "conflict";
}

function rankHouses(c: Chart) {
  return areaPromises(c).slice().sort((a, b) => b.score - a.score || a.h - b.h);
}

export function scrubStoryNote(raw: string): string | null {
  let t = String(raw ?? "").trim();
  if (!t) return null;
  t = t.replace(/,?\s*and this side of you is [^,.]+/gi, "");
  t = t.replace(/\bthis force is\b[^.]*\.?/gi, "");
  const parts = t.split(/[;:]/).map((x) => x.trim()).filter(Boolean)
    .filter((p) => p.length >= 12 && !HEALTHISH.test(p) && !WARNISH.test(p) && !ENGINEISH.test(p) && !LABELISH.test(p) && !PLANETISH.test(p) && !/\d/.test(p) && !/\b(special success|its themes)\b/i.test(p));
  t = parts.join(", ").replace(/\s+/g, " ").trim();
  if (!t || t.length < 18) return null;
  return t;
}

function childNotes(h: number, age = 10) {
  if (age < 5) return [h === 4 ? CHILD_NOTE[4] : h === 12 ? CHILD_NOTE[12] : "home, care, sleep and play"];
  return [CHILD_NOTE[h] ?? "home, school and everyday care"];
}

function notesFor(c: Chart, h: number, age: number) {
  if (age < 18) return childNotes(h, age);
  const p = areaPromises(c).find((x) => x.h === h);
  const adult = (p?.seeds ?? []).map(scrubStoryNote).filter((s): s is string => !!s).slice(0, 3);
  return adult.length ? adult : ["ordinary weeks and how they handle pressure"];
}

function noteFor(c: Chart, h: number, age: number): PlanNote {
  const p = areaPromises(c).find((x) => x.h === h) ?? rankHouses(c)[0];
  return { id: `a${h}`, area: areaName(h, age), strength: p.strength, notes: notesFor(c, h, age) };
}

function housesFor(c: Chart, lord: P | undefined, age: number, n: number, avoid: number[] = []) {
  const ranked = rankHouses(c);
  const act = lord ? activation(c, lord) : {};
  const order = [...ranked].sort((a, b) => (act[b.h] ?? 0) - (act[a.h] ?? 0) || b.score - a.score || a.h - b.h);
  const pick: number[] = [];
  for (const row of order) {
    if (row.h < 1 || row.h > 12 || pick.includes(row.h)) continue;
    if (avoid.includes(row.h) && pick.length < n) continue;
    pick.push(row.h);
    if (pick.length >= n) break;
  }
  for (const row of ranked) {
    if (pick.length >= n) break;
    if (!pick.includes(row.h)) pick.push(row.h);
  }
  return pick.slice(0, n).map((h) => ({ h, name: areaName(h, age), notes: notesFor(c, h, age) }));
}

function mdScore(c: Chart, lord: string) {
  const x = c.planets[lord as P];
  if (!x) return 0;
  const h = [1, 4, 5, 7, 9, 10].includes(x.house) ? 1 : [6, 8, 12].includes(x.house) ? -1 : 0;
  return x.func + h;
}

function ageAt(birth: number, t: number) {
  return Math.max(0, Math.floor((t - birth) / YR));
}

function splitByStage(birth: number, start: number, end: number) {
  const cuts = [start];
  for (const [a] of BANDS) {
    const t = birth + a * YR;
    if (t > start + YEAR && t < end - YEAR) cuts.push(t);
  }
  cuts.push(end);
  const out: { s: number; e: number }[] = [];
  for (let i = 0; i < cuts.length - 1; i++) if (cuts[i + 1] - cuts[i] >= YEAR) out.push({ s: cuts[i], e: cuts[i + 1] });
  if (out.length) return out;
  return end - start >= 120 * DAY ? [{ s: start, e: end }] : [];
}

function mergePhase(a: PlanPhase, b: PlanPhase): PlanPhase {
  const start = Math.min(a.start, b.start), end = Math.max(a.end, b.end);
  const age = Math.min(a.age, b.age), ageEnd = Math.max(a.ageEnd, b.ageEnd);
  return {
    ...a,
    id: `p${yr(start)}_${age}`,
    years: yearsOf(start, end),
    ages: `${age}–${ageEnd}`,
    age, ageEnd,
    stage: stageSpan(age, ageEnd),
    areas: [...new Set([...a.areas, ...b.areas])].slice(0, 2),
    notes: [...new Set([...a.notes, ...b.notes])].slice(0, 3),
    start, end,
    tone: a.tone === b.tone ? a.tone : "mixed",
  };
}

function mergeShortPhases(phases: PlanPhase[]): PlanPhase[] {
  if (phases.length <= 1) return phases;
  const chrono = [...phases].sort((a, b) => a.start - b.start);
  const out: PlanPhase[] = [];
  for (const p of chrono) {
    const prev = out[out.length - 1];
    if (prev && (p.end - p.start < YEAR || prev.end - prev.start < YEAR)) out[out.length - 1] = mergePhase(prev, p);
    else out.push(p);
  }
  if (out.length >= 2 && out[0].end - out[0].start < YEAR) {
    out[1] = mergePhase(out[0], out[1]);
    out.shift();
  }
  return out.sort((a, b) => b.end - a.end);
}

function pastPhases(c: Chart, nowMs: number, datesExact: boolean): PlanPhase[] {
  const raw: { s: number; e: number; lord?: P; tone: string }[] = [];
  if (datesExact) {
    for (const m of c.mds) {
      const s = Math.max(m.s, c.birth), e = Math.min(m.e, nowMs);
      if (e - s < 120 * DAY) continue;
      raw.push({ s, e, lord: m.lord, tone: toneOf(mdScore(c, m.lord)) });
    }
  } else {
    for (const [a0, a1] of BANDS) {
      const s = c.birth + a0 * YR, e = Math.min(c.birth + a1 * YR, nowMs);
      if (e - s < 120 * DAY) continue;
      raw.push({ s, e, tone: "mixed" });
    }
  }
  const phases: PlanPhase[] = [];
  let prevSecond = -1;
  for (const span of raw) {
    for (const piece of splitByStage(c.birth, span.s, span.e)) {
      const age = ageAt(c.birth, piece.s), ageEnd = Math.max(age, ageAt(c.birth, piece.e - DAY));
      const mid = Math.round((age + ageEnd) / 2);
      const picked = housesFor(c, span.lord, mid, 2, prevSecond >= 0 ? [prevSecond] : []);
      prevSecond = picked[1]?.h ?? picked[0]?.h ?? -1;
      phases.push({
        id: `p${yr(piece.s)}_${age}`,
        years: yearsOf(piece.s, piece.e),
        ages: `${age}–${ageEnd}`,
        age, ageEnd,
        stage: stageSpan(age, ageEnd),
        tone: span.tone,
        areas: picked.map((x) => x.name),
        notes: picked.flatMap((x) => x.notes).slice(0, 3),
        start: piece.s, end: piece.e,
      });
    }
  }
  phases.sort((a, b) => b.end - a.end);
  let kept = phases;
  if (kept.length > 8) {
    const keep = kept.slice(0, 7);
    const rest = kept.slice(7);
    const oldest = rest[rest.length - 1], newestRest = rest[0];
    keep.push({
      ...oldest,
      id: `p${yr(oldest.start)}_${oldest.age}`,
      years: yearsOf(oldest.start, newestRest.end),
      ages: `${oldest.age}–${newestRest.ageEnd}`,
      ageEnd: newestRest.ageEnd,
      stage: stageSpan(oldest.age, newestRest.ageEnd),
      notes: oldest.ageEnd < 18 ? childNotes(1, oldest.age) : oldest.notes,
      end: newestRest.end,
    });
    kept = keep;
  }
  return mergeShortPhases(kept).map((p) => {
    if (p.ageEnd >= 18) return p;
    const safe = p.notes.filter((n) => !ADULTISH.test(n) && !/romance|naturally|career/i.test(n));
    return { ...p, notes: (safe.length ? safe : ["home, school, play and everyday care"]).slice(0, 3) };
  });
}

type Win = { s: number; e: number; lord?: P };
function comingWindows(c: Chart, nowMs: number, datesExact: boolean): { now: Win; next: Win; slots: Win[] } {
  const horizon = nowMs + 365 * DAY;
  if (!datesExact) {
    const a = nowMs + 122 * DAY, b = nowMs + 243 * DAY;
    return { now: { s: nowMs, e: a }, next: { s: a, e: b }, slots: [{ s: nowMs, e: a }, { s: a, e: b }, { s: b, e: horizon }] };
  }
  const ads = c.mds.flatMap((m) => m.ads.map((ad) => ({ s: ad.s, e: ad.e, lord: ad.lord })))
    .filter((a) => a.e > nowMs && a.s < horizon)
    .sort((a, b) => a.s - b.s);
  const cur = ads[0];
  const nowEnd = Math.min(horizon, nowMs + 120 * DAY, cur && cur.e > nowMs + 45 * DAY ? cur.e : nowMs + 120 * DAY);
  const nextStart = nowEnd;
  const later = ads.find((a) => a.s >= nextStart - DAY) ?? ads.find((a) => a.e > nextStart);
  const nextEnd = Math.min(horizon, Math.max(nextStart + 60 * DAY, later ? Math.min(later.e, nextStart + 150 * DAY) : nextStart + 120 * DAY));
  const slots: Win[] = [];
  for (const ad of ads) {
    const s = Math.max(ad.s, nowMs), e = Math.min(ad.e, horizon);
    if (e - s >= 40 * DAY) slots.push({ s, e, lord: ad.lord });
  }
  const split: Win[] = [];
  for (const slot of slots.length ? slots : [{ s: nowMs, e: horizon }]) {
    if (slot.e - slot.s <= 150 * DAY) split.push(slot);
    else {
      const mid = slot.s + Math.floor((slot.e - slot.s) / 2);
      split.push({ s: slot.s, e: mid, lord: slot.lord }, { s: mid, e: slot.e, lord: slot.lord });
    }
  }
  slots.length = 0;
  slots.push(...split);
  if (slots.length < 3) {
    const cuts = [nowMs, nowMs + 122 * DAY, nowMs + 243 * DAY, horizon];
    for (let i = 0; i < 3; i++) if (!slots.some((w) => Math.abs(w.s - cuts[i]) < 20 * DAY)) slots.push({ s: cuts[i], e: cuts[i + 1] });
  }
  slots.sort((a, b) => a.s - b.s);
  return { now: { s: nowMs, e: nowEnd, lord: cur?.lord }, next: { s: nextStart, e: Math.min(nextEnd, horizon), lord: later?.lord ?? cur?.lord }, slots };
}

/** Code plan: same chart in, same themes and windows out, in any language. No house numbers leave this function. */
export function buildStoryPlan(c: Chart, nowMs: number, lang: StoryLocale = "en"): StoryPlan {
  const ageNow = ageAt(c.birth, nowMs);
  const datesExact = datesSettled(c);
  const ranked = rankHouses(c);
  const themes = ranked.slice(0, 4).map((p) => ({ ...noteFor(c, p.h, ageNow), id: `t${p.h}` }));
  const youPick = ranked.filter((p) => p.h !== 1).slice(0, 4);
  if (youPick.length < 4) for (const p of ranked) if (!youPick.some((x) => x.h === p.h) && youPick.length < 4) youPick.push(p);
  const youAreas = [ranked.find((p) => p.h === 1) ?? ranked[0], ...youPick].slice(0, 5).map((p) => ({ ...noteFor(c, p.h, ageNow), id: `y${p.h}` }));
  const past = pastPhases(c, nowMs, datesExact);
  const win = comingWindows(c, nowMs, datesExact);
  const label = (s: number, e: number) => datesExact ? monthsOf(s, e, lang) : broadOf(s, e, lang);
  const nowAreas = housesFor(c, win.now.lord, ageNow, 2);
  const nextAreas = housesFor(c, win.next.lord, ageNow, 2, nowAreas.map((x) => x.h));
  const used = new Set<string>();
  const yearAreas = ranked.slice(0, 3).map((p) => {
    const slot = win.slots.find((w) => {
      const key = `${w.s}-${w.e}`;
      if (used.has(key)) return false;
      if (!w.lord) return true;
      const act = activation(c, w.lord);
      return (act[p.h] ?? 0) >= 1;
    }) ?? win.slots.find((w) => !used.has(`${w.s}-${w.e}`)) ?? win.slots[0];
    used.add(`${slot.s}-${slot.e}`);
    return { id: `f${p.h}`, area: areaName(p.h, ageNow), months: label(slot.s, slot.e), tone: toneOf(p.score), notes: notesFor(c, p.h, ageNow) };
  });
  return {
    exact: c.exact, datesExact, ageNow, moonBased: !c.exact,
    themes, youAreas, past,
    now: { months: label(win.now.s, win.now.e), areas: nowAreas.map((x) => x.name), notes: nowAreas.flatMap((x) => x.notes).slice(0, 3), tone: win.now.lord ? toneOf(mdScore(c, win.now.lord)) : "mixed" },
    next: { months: label(win.next.s, win.next.e), areas: nextAreas.map((x) => x.name), notes: nextAreas.flatMap((x) => x.notes).slice(0, 3), tone: win.next.lord ? toneOf(mdScore(c, win.next.lord)) : "mixed" },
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
const HEALTH_COPY: Record<StoryLocale, RegExp> = {
  en: /\b(overwork|inflammation|chronic strain|watch for overwork)\b/i,
  te: /(ఇన్ఫ్లమేషన్|ఓవర్‌వర్క్|ఎక్కువ పని వల్ల వాపు)/u,
  hi: /(सूजन|ओवरवर्क|इंफ्लेमेशन)/u,
};
const ENGINE_COPY: Record<StoryLocale, RegExp> = {
  en: /\b(mixed tone|this side of you|this force|often shows up through|how you carry yourself|sudden change and shared money)\b/i,
  te: /(మిశ్రమ స్వరం|ఈ వైపు మీలో)/u,
  hi: /(मिश्रित स्वर)/u,
};
const HEDGE: Record<StoryLocale, RegExp> = {
  en: /\b(may|might|could|perhaps|probably|likely|tends to|Maybe|May)\b/,
  te: /(బహుశా|కావచ్చు|ఉండొచ్చు|ఉండవచ్చు|అనిపించొచ్చు)/u,
  hi: /(शायद|हो सकता है|संभवतः)/u,
};
const SCREEN_LABEL: Record<StoryLocale, string[]> = {
  en: ["who you are", "how you carry yourself"],
  te: ["మీరు ఎలా ఉంటారు", "మీరు ఎలా కనిపిస్తారు"],
  hi: ["आप कैसे हैं"],
};
const YEAR_RE = /\b(?:19|20)\d{2}\b|[౦-౯]{4}/;
const MONTH_RE: Record<StoryLocale, RegExp> = {
  en: /\b(january|february|march|april|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\b/i,
  te: /(జనవరి|ఫిబ్రవరి|మార్చి|ఏప్రిల్|జూన్|జులై|ఆగస్టు|సెప్టెంబర్|అక్టోబర్|నవంబర్|డిసెంబర్)/u,
  hi: /(जनवरी|फ़रवरी|मार्च|अप्रैल|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर)/u,
};
const AGE_RE: Record<StoryLocale, RegExp> = {
  en: /\bages?\s+\d|\bfrom\s+\d+\s+to\s+\d+/i,
  te: /(ఏళ్ల మధ్య|సంవత్సరాల మధ్య|వయసు)/u,
  hi: /(साल की उम्र|वर्ष की आयु)/u,
};

const norm = (s: string) => s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

export function textIssue(text: string, lang: StoryLocale, kind: "past" | "left" | "other" | "you" | "forecast" | "title", ageEnd?: number): string | null {
  const t = String(text ?? "").trim();
  if (!t) return "missing";
  if (FOREIGN[lang].test(t) || (lang === "te" && /[ఱఴ]/u.test(t))) return "script";
  if (lang === "te" && /[౦-౯]/.test(t)) return "digits";
  if (JARGON[lang].test(t)) return "jargon";
  if (HEALTH_COPY[lang].test(t)) return "health";
  if (ENGINE_COPY[lang].test(t) || LABELISH.test(t)) return "label";
  if (HEDGE[lang].test(t)) return "hedge";
  if (kind === "title" && SCREEN_LABEL[lang].some((x) => norm(t) === norm(x))) return "label";
  if (kind === "you" && (YEAR_RE.test(t) || MONTH_RE[lang].test(t) || (lang === "en" && /\bMay\b/.test(t)))) return "dates";
  if ((kind === "past" || kind === "left" || kind === "forecast") && (YEAR_RE.test(t) || MONTH_RE[lang].test(t) || AGE_RE[lang].test(t) || (lang === "en" && /\bMay\b/.test(t)))) return "dates";
  if (kind === "past" || kind === "left") {
    if (kind === "past" && PAST_PRESENT[lang].test(t)) return "tense";
    if (PAST_ADVICE[lang].test(t)) return "advice";
    if ((ageEnd ?? 99) < 16 && ADULT_CHILD[lang].test(t)) return "age";
  }
  return null;
}

export function storyChecks(story: Story): { at: string; reason: string }[] {
  const out: { at: string; reason: string }[] = [];
  const seen = new Set<string>();
  const titles = new Set<string>();
  const walk = (at: string, text: string, kind: "past" | "left" | "other" | "you" | "forecast" | "title", ageEnd?: number) => {
    const issue = textIssue(text, story.locale, kind, ageEnd);
    if (issue) out.push({ at, reason: issue });
    const n = norm(text);
    if (kind === "title") {
      if (n && titles.has(n)) out.push({ at, reason: "repeat" });
      if (n) titles.add(n);
    }
    if (n.length >= 28) {
      if (seen.has(n)) out.push({ at, reason: "repeat" });
      seen.add(n);
    }
  };
  for (const t of story.themes) { walk(`theme.${t.id}.title`, t.title, "title"); walk(`theme.${t.id}.gist`, t.gist, "you"); }
  walk("you.portrait.title", story.you.portrait.title, "title");
  story.you.portrait.paragraphs.forEach((p, i) => walk(`you.portrait.p${i}`, p, "you"));
  for (const a of story.you.areas) { walk(`you.${a.id}.title`, a.title, "title"); walk(`you.${a.id}.text`, a.text, "you"); }
  const yearSet = new Map<string, string>();
  for (const p of story.past.phases) {
    walk(`past.${p.id}.title`, p.title, "title");
    walk(`past.${p.id}.felt`, p.felt, "past");
    walk(`past.${p.id}.left`, p.left, "left");
    if (yearSet.has(p.years)) out.push({ at: `past.${p.id}`, reason: "overlap" });
    yearSet.set(p.years, p.id);
    const blob = `${p.title} ${p.felt} ${p.left}`.toLowerCase();
    if (/(breakthrough|easy years|సులువైన ఏళ్లు)/.test(blob) && /(harder stretch|heavy years|కష్టమైన)/.test(blob)) {
      out.push({ at: `past.${p.id}`, reason: "contradict" });
    }
  }
  walk("forecast.now.title", story.forecast.now.title, "title");
  walk("forecast.now.text", story.forecast.now.text, "forecast");
  walk("forecast.next.title", story.forecast.next.title, "title");
  walk("forecast.next.text", story.forecast.next.text, "forecast");
  for (const a of story.forecast.areas) {
    walk(`forecast.${a.id}.title`, a.title, "title");
    walk(`forecast.${a.id}.text`, a.text, "forecast");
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

const STORY_LANG: Record<StoryLocale, string> = {
  en: [
    "Write warm, grounded Indian English, like someone who knows this person well and is talking to them across a table.",
    "Short natural sentences. Concrete everyday situations. Emotional recognition without inventing a job, marriage, child, illness, purchase or past event.",
    "Say it straight. No may, might, could, perhaps, probably, tends to, or likely, unless birth time is not exact.",
    "No horoscope fog, no scores, no house numbers, no planet names, no emoji, no semicolons.",
    "Titles are natural specific phrases about this person, in sentence case. Never copy internal area names.",
  ].join("\n"),
  te: [
    "తెలుగు లిపిలోనే రాయండి. తమిళం, కన్నడ, దేవనాగరి, లాటిన్ అక్షరాలు వద్దు. వాక్యం చివర పుల్‌స్టాప్.",
    "సహజమైన, మర్యాదపూర్వక ఆంధ్ర తెలుగు. ఎప్పుడూ మీరు/-ండి. నువ్వు, నీకు వాడకండి.",
    "రోజువారీ మాటలు రాయండి. గ్రాంథికం, బిగుసుకుపోయిన అనువాదం వద్దు. ప్లాన్, ఫ్యామిలీ, టెన్షన్, టైమ్, ఫోన్, ఆఫీస్ లాంటి సహజ పదాలు సరిపోతే వాడొచ్చు.",
    "ఏళ్లు, నెలలు, నిమిషాలు సాధారణ అంకెలతో రాయండి: 2026, 10. తెలుగు అంకెలు ౨౦౨౬ వాడకండి.",
    "బహుశా, కావచ్చు, ఉండొచ్చు వాడకండి. స్థిరత్వం లాంటి బిగుసు పదాల కంటే నిలకడ, ఓపిక లాంటి రోజువారీ మాటలు వాడండి.",
    "శీర్షికలు ఈ వ్యక్తి గురించి సహజమైన మాటలు. పైన ఉన్న లేబుల్‌ను మళ్లీ రాయకండి.",
  ].join("\n"),
  hi: [
    "रोज़मर्रा की गर्मजोशी भरी हिंदी लिखें, आप के साथ, जैसे कोई अपना सामने बैठकर बात कर रहा हो।",
    "छोटे साफ़ वाक्य। घर, काम, आराम जैसी आम बातें। कोई नौकरी, शादी, बीमारी या पिछली घटना गढ़कर न लिखें।",
    "शायद, हो सकता है, संभवतः न लिखें। साल और गिनती साधारण अंकों में लिखें: 2026.",
    "शीर्षक इस व्यक्ति के बारे में सहज वाक्य हों। अंदरूनी नाम या स्क्रीन लेबल न दोहराएँ।",
  ].join("\n"),
};

const TONE: Record<StoryLocale, string> = {
  en: "Tone only, never copy: People often take you for a quiet, serious person at first. Later they find out how much you notice and how reliably you get things done.",
  te: "శైలి మాత్రమే, కాపీ చేయకండి: మిమ్మల్ని మొదట చూసినవాళ్లు మీరు కాస్త సీరియస్‌గా ఉంటారనుకుంటారు. దగ్గరైన తర్వాతే మీరు ఎంత గమనిస్తారో, ఎంత నమ్మకంగా పని చేస్తారో వాళ్లకు తెలుస్తుంది.",
  hi: "सिर्फ़ लहजा, कॉपी न करें: पहले लोग आपको शांत और गंभीर समझते हैं। पास आने पर पता चलता है कि आप कितना ध्यान रखते हैं और काम कितनी भरोसे से पूरा करते हैं।",
};

function writer(lang: StoryLocale, screen: string, extra: string) {
  return [
    `You write the ${screen} of a private life reading.`,
    STORY_LANG[lang],
    TONE[lang],
    extra,
    "Use the plain notes given. Never explain planets, houses, signs or dashas. Never copy the example lines.",
    "Never invent a job, marriage, child, illness, purchase or past event. No scores, no ratings. No medical warnings.",
    "Return only JSON matching the schema.",
  ].filter(Boolean).join("\n");
}

function birthLine(plan: StoryPlan) {
  return plan.exact ? "exact" : "not exact: read from the Moon, no rising-sign claims, no false precision";
}

export function storyWriterBriefs(plan: StoryPlan) {
  const themes = plan.themes.map(({ id, notes, strength }) => ({ id, notes, strength }));
  return {
    themes: { age_now: plan.ageNow, birth_time: birthLine(plan), themes },
    you: {
      age_now: plan.ageNow,
      birth_time: birthLine(plan),
      portrait_notes: plan.youAreas[0]?.notes ?? [],
      areas: plan.youAreas.map(({ id, notes, strength }) => ({ id, notes, strength })),
    },
    past: {
      birth_time: birthLine(plan),
      phases: plan.past.map(({ id, stage, tone, notes, ageEnd }) => ({ id, stage, tone, notes, child: ageEnd < 16 })),
    },
    forecast: {
      birth_time: birthLine(plan),
      dates: plan.datesExact ? "month windows stay on the screen labels" : "broad stretches stay on the screen labels",
      now: { notes: plan.now.notes, tone: plan.now.tone },
      next: { notes: plan.next.notes, tone: plan.next.tone },
      areas: plan.yearAreas.map(({ id, notes, tone }) => ({ id, notes, tone })),
    },
  };
}

async function rewrite(generate: Generate, lang: StoryLocale, name: string, fields: Record<string, string>, issue: string, screen: string) {
  const keys = Object.keys(fields);
  const sys = writer(lang, "repair of one card", `${screen} Problem to fix: ${issue}. Keep the same meaning. Do not repeat another card. Do not restate years, ages or month labels.`) ;
  const out = await generate(name, sys, JSON.stringify({ fields }), obj(Object.fromEntries(keys.map((k) => [k, str]))), Math.max(1800, keys.length * 900));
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
  return (await composeStoryResult(c, lang, generate, nowMs)).story;
}

export async function composeStoryResult(c: Chart, lang: StoryLocale, generate: Generate, nowMs = Date.now()): Promise<StoryResult> {
  const fail = (error: string, at?: string, flags?: StoryFail["flags"]): StoryResult => ({ story: null, fail: { error, at, flags } });
  if (c.resolution?.state === "conflict") return fail("birth_conflict");
  const plan = buildStoryPlan(c, nowMs, lang);
  if (plan.themes.length < 3 || plan.youAreas.length < 4 || plan.past.length < 1) return fail("plan_incomplete");
  const briefs = storyWriterBriefs(plan);

  const themeOut = await generate("story_themes", writer(lang, "private theme notes", "Write 3 or 4 short character themes. No years, no ages, no month windows, no advice list. Keep every given id."), JSON.stringify(briefs.themes), obj({
    themes: arr(obj({ id: str, title: str, gist: str }), 3, 4),
  }), 3200);
  const themes = (themeOut?.themes ?? []) as Story["themes"];
  if (themes.length < 3 || themes.some((t) => !t?.id || !t.title || !t.gist)) return fail("themes_missing");

  const [youOut, pastOut, fcOut] = await Promise.all([
    generate("story_you", writer(lang, "You screen: who this person is", "This screen is timeless. Describe who they are in ordinary life. Portrait: two short paragraphs, then exactly one card for every given id. No past years, no ages, no coming months, no weekly homework. Portrait title must not repeat the screen label."), JSON.stringify(briefs.you), obj({
      portrait: obj({ title: str, paragraphs: arr(str, 2, 3) }),
      areas: arr(obj({ id: str, title: str, text: str }), plan.youAreas.length, plan.youAreas.length),
    }), 5200),
    generate("story_past", writer(lang, "Past screen: how earlier phases felt", "Describe how each stretch felt and what it left behind. The felt line stays in past tense. The left line may say what that stretch still means now. No advice. Match the given life stage. Newest first. Keep every given id. The screen already shows the years, so do not restate years, ages or date ranges. Childhood stretches stay about home, school, play and care."), JSON.stringify(briefs.past), obj({
      phases: arr(obj({ id: str, title: str, felt: str, left: str }), plan.past.length, plan.past.length),
    }), 6400),
    generate("story_forecast", writer(lang, "Forecast screen: what is ahead and what to do", "Write now, next, then exactly one card for every given id. Each area: what is ahead, one specific action, one personal practice. Practices must differ. Keep every given id. The screen already shows the month windows, so do not restate months or years in the prose. Do not reuse titles from a generic life-area list."), JSON.stringify(briefs.forecast), obj({
      now: obj({ title: str, text: str }),
      next: obj({ title: str, text: str }),
      areas: arr(obj({ id: str, title: str, text: str, action: str, practice: str }), plan.yearAreas.length, plan.yearAreas.length),
    }), 5200),
  ]);

  const portrait = (youOut?.portrait ?? null) as Story["you"]["portrait"] | null;
  if (!portrait?.title || !Array.isArray(portrait.paragraphs) || portrait.paragraphs.length < 1) return fail("you_missing", "you");

  const repairText = async (name: string, fields: Record<string, string>, kindFor: (k: string) => "past" | "left" | "other" | "you" | "forecast" | "title", ageEnd: number | undefined, screen: string) => {
    const bad = Object.entries(fields).find(([k, v]) => textIssue(v, lang, kindFor(k), ageEnd));
    if (!bad) return fields;
    const issue = textIssue(bad[1], lang, kindFor(bad[0]), ageEnd) ?? "rewrite";
    const fixed = await rewrite(generate, lang, name, fields, issue, screen);
    if (!fixed) return fields;
    return Object.entries(fixed).some(([k, v]) => textIssue(v, lang, kindFor(k), ageEnd)) ? fields : fixed;
  };

  const pFix = await repairText("story_fix_portrait", { title: portrait.title, p0: portrait.paragraphs[0] ?? "", p1: portrait.paragraphs[1] ?? portrait.paragraphs[0] ?? "" }, (k) => k === "title" ? "title" : "you", undefined, "You screen.");
  if (textIssue(pFix.title, lang, "title") || textIssue(pFix.p0, lang, "you") || textIssue(pFix.p1, lang, "you")) return fail("you_portrait_failed", "you.portrait");
  const youPortrait = { title: pFix.title, paragraphs: [pFix.p0, pFix.p1].filter(Boolean) };

  const draftedYou = ((youOut?.areas ?? []) as StoryCard[]);
  const areas: StoryCard[] = [];
  for (const src of plan.youAreas) {
    const d = draftedYou.find((x) => x.id === src.id);
    if (!d?.title || !d.text) return fail("you_area_missing", src.id);
    const fixed = await repairText("story_fix_" + src.id, { title: d.title, text: d.text }, (k) => k === "title" ? "title" : "you", undefined, "You screen.");
    if (textIssue(fixed.title, lang, "title") || textIssue(fixed.text, lang, "you")) return fail("you_area_failed", src.id);
    areas.push({ id: src.id, title: fixed.title, text: fixed.text });
  }

  const pastDraft = ((pastOut?.phases ?? []) as { id: string; title: string; felt: string; left: string }[]);
  const phases: StoryPhase[] = [];
  for (const src of plan.past) {
    const d = pastDraft.find((x) => x.id === src.id);
    if (!d?.title || !d.felt || !d.left) return fail("past_phase_missing", src.id);
    const fixed = await repairText("story_fix_" + src.id, { title: d.title, felt: d.felt, left: d.left }, (k) => k === "title" ? "title" : k === "left" ? "left" : "past", src.ageEnd, "Past screen.");
    if (textIssue(fixed.title, lang, "title") || textIssue(fixed.felt, lang, "past", src.ageEnd) || textIssue(fixed.left, lang, "left", src.ageEnd)) {
      return fail("past_phase_failed", src.id);
    }
    phases.push({ id: src.id, years: src.years, title: fixed.title, felt: fixed.felt, left: fixed.left });
  }

  const now = fcOut?.now as { title?: string; text?: string } | undefined;
  const next = fcOut?.next as { title?: string; text?: string } | undefined;
  if (!now?.title || !now.text || !next?.title || !next.text) return fail("forecast_missing", "forecast");
  const nowFix = await repairText("story_fix_now", { title: now.title, text: now.text }, (k) => k === "title" ? "title" : "forecast", undefined, "Forecast screen.");
  const nextFix = await repairText("story_fix_next", { title: next.title, text: next.text }, (k) => k === "title" ? "title" : "forecast", undefined, "Forecast screen.");
  if (textIssue(nowFix.title, lang, "title") || textIssue(nowFix.text, lang, "forecast")) return fail("forecast_now_failed", "forecast.now");
  if (textIssue(nextFix.title, lang, "title") || textIssue(nextFix.text, lang, "forecast")) return fail("forecast_next_failed", "forecast.next");

  const drafted = ((fcOut?.areas ?? []) as StoryArea[]);
  const fcAreas: StoryArea[] = [];
  for (const src of plan.yearAreas) {
    const d = drafted.find((x) => x.id === src.id);
    if (!d?.title || !d.text || !d.action || !d.practice) return fail("forecast_area_missing", src.id);
    const fixed = await repairText("story_fix_" + src.id, { title: d.title, text: d.text, action: d.action, practice: d.practice }, (k) => k === "title" ? "title" : k === "text" ? "forecast" : "other", undefined, "Forecast screen.");
    if (textIssue(fixed.title, lang, "title") || textIssue(fixed.text, lang, "forecast") || textIssue(fixed.action, lang, "other") || textIssue(fixed.practice, lang, "other")) return fail("forecast_area_failed", src.id);
    fcAreas.push({ id: src.id, title: fixed.title, months: src.months, text: fixed.text, action: fixed.action, practice: fixed.practice });
  }
  if (fcAreas.length < 2) return fail("forecast_areas_short", "forecast");

  let story: Story = {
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

  const fieldsAt = (at: string): { fields: Record<string, string>; apply: (next: Record<string, string>) => void; ageEnd?: number; screen: string } | null => {
    if (at.startsWith("you.portrait")) {
      return {
        fields: { title: story.you.portrait.title, p0: story.you.portrait.paragraphs[0] ?? "", p1: story.you.portrait.paragraphs[1] ?? "" },
        apply: (n) => { story.you.portrait = { title: n.title, paragraphs: [n.p0, n.p1].filter(Boolean) }; },
        screen: "You screen.",
      };
    }
    const you = story.you.areas.find((a) => at.startsWith(`you.${a.id}`));
    if (you) return { fields: { title: you.title, text: you.text }, apply: (n) => { you.title = n.title; you.text = n.text; }, screen: "You screen." };
    const phase = story.past.phases.find((p) => at.startsWith(`past.${p.id}`));
    if (phase) {
      const src = plan.past.find((p) => p.id === phase.id);
      return { fields: { title: phase.title, felt: phase.felt, left: phase.left }, apply: (n) => { phase.title = n.title; phase.felt = n.felt; phase.left = n.left; }, ageEnd: src?.ageEnd, screen: "Past screen." };
    }
    if (at.startsWith("forecast.now")) return { fields: { title: story.forecast.now.title, text: story.forecast.now.text }, apply: (n) => { story.forecast.now.title = n.title; story.forecast.now.text = n.text; }, screen: "Forecast screen." };
    if (at.startsWith("forecast.next")) return { fields: { title: story.forecast.next.title, text: story.forecast.next.text }, apply: (n) => { story.forecast.next.title = n.title; story.forecast.next.text = n.text; }, screen: "Forecast screen." };
    const fa = story.forecast.areas.find((a) => at.startsWith(`forecast.${a.id}`));
    if (fa) return { fields: { title: fa.title, text: fa.text, action: fa.action, practice: fa.practice }, apply: (n) => { fa.title = n.title; fa.text = n.text; fa.action = n.action; fa.practice = n.practice; }, screen: "Forecast screen." };
    return null;
  };

  for (let round = 0; round < 3; round++) {
    const flags = storyChecks(story);
    if (!flags.length) break;
    const seenAt = new Set<string>();
    for (const flag of flags) {
      const key = flag.at.replace(/\.(title|text|felt|left|action|practice|p0|p1)$/, "");
      if (seenAt.has(key)) continue;
      seenAt.add(key);
      const card = fieldsAt(flag.at);
      if (!card) continue;
      const rewritten = await rewrite(generate, lang, "story_fix_repeat_" + key.replace(/\W+/g, "_"), card.fields, flag.reason, card.screen);
      if (!rewritten) continue;
      const bad = Object.entries(rewritten).some(([k, v]) => textIssue(v, lang, k === "title" ? "title" : k === "felt" ? "past" : k === "left" ? "left" : card.screen.startsWith("You") ? (k === "p0" || k === "p1" || k === "text" ? "you" : "other") : card.screen.startsWith("Forecast") && k === "text" ? "forecast" : "other", card.ageEnd));
      if (!bad) card.apply(rewritten);
    }
  }

  const flags = storyChecks(story);
  if (!storyReady(story, lang)) return fail("story_incomplete", undefined, flags);
  if (flags.length) return fail("checks_failed", flags[0]?.at, flags);
  return { story, fail: null };
}

type Row = { id: string; profile_id: string; locale: StoryLocale; status: string; content: Record<string, unknown> | null; birth_input_id: string | null; updated_at: string; is_child?: boolean | null };

function reviewedStory(raw: unknown, locale: string): Story | null {
  const story = raw as Story;
  if (!storyReady(story, locale) || storyChecks(story).length) return null;
  return story;
}

export async function writeStory(admin: SupabaseClient, readingIds: string[], opts: { dryRun?: boolean; now?: string; preview?: unknown } = {}) {
  const t0 = Date.now();
  const { data } = await admin.from("readings").select("id, profile_id, locale, status, content, birth_input_id, updated_at, is_child:facts->is_child").in("id", readingIds);
  const rows = ((data ?? []) as Row[]).filter((r) => r.status === "ready" && r.content && r.birth_input_id);
  if (!rows.length || rows.length !== readingIds.length) return { ok: false, error: "not_ready_or_missing" };
  if (new Set(rows.map((r) => r.profile_id)).size !== 1) return { ok: false, error: "mixed_profiles" };
  if (!storyAllowed(rows[0].profile_id)) return { ok: false, error: "story_trial_only" };
  if (rows.some((r) => r.is_child === true)) return { ok: false, error: "child_chart" };
  const nowMs = opts.now ? Date.parse(opts.now) : Date.now();
  const preview = Array.isArray(opts.preview) ? opts.preview : null;
  const results: { r: Row; story: Story | null; fail: StoryFail | null; cost: number; calls: number }[] = [];
  if (preview) {
    if (preview.length !== rows.length) return { ok: false, error: "preview_count_mismatch" };
    for (let i = 0; i < rows.length; i++) {
      const story = reviewedStory(preview[i], rows[i].locale);
      results.push({ r: rows[i], story, fail: story ? null : { error: "preview_rejected" }, cost: 0, calls: 0 });
    }
  } else {
    const c = await chartForReading(admin, rows[0].birth_input_id!);
    if (!c) return { ok: false, error: "no_birth_input" };
    for (const r of rows) {
      const tot = { cost: 0, calls: 0 };
      const ctx: Ctx = { admin, profileId: r.profile_id, readingId: r.id, L: r.locale, tot, ids: [] };
      const made = await composeStoryResult(c, r.locale, async (name, system, payload, schema, limit) =>
        (await call({ ...ctx, ids: [] }, system, payload, name, schema, limit, "medium", { guard: false })).out
      , nowMs);
      results.push({ r, story: made.story, fail: made.fail, cost: tot.cost, calls: tot.calls });
    }
  }
  const summary = {
    total_ms: Date.now() - t0,
    locales: results.map((x) => x.r.locale),
    failures: results.filter((x) => x.fail).map((x) => ({ locale: x.r.locale, ...x.fail })),
  };
  if (opts.dryRun) return { ok: results.every((x) => x.story), dry_run: true, ...summary, preview: results.map((x) => x.story), flags: results.map((x) => x.fail?.flags ?? []) };
  if (results.some((x) => !x.story)) return { ok: false, error: "generate_failed", ...summary };
  const saved: string[] = [];
  for (const x of results) {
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
