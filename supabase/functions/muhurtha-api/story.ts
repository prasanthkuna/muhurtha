/**
 * story1: one plan of three or four life themes, then You / Past / Forecast written from it.
 * Stored at content.v7.story. Old book and guide stay in place, so removing the key is a full rollback.
 * Trial gate: STORY_USERS (default one profile). STORY=off stops writes. STORY_USERS=all opens it later.
 * Never for a child chart. Works when birth time is not exact, without inventing rising-sign precision.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { activation, areaPromises, AREA_NOUN, nth, stayAt, type Chart, type P, YR } from "./vedic_core.ts";
import { PLANET_HOUSE_HINT } from "./v7_meanings.ts";
import { chartForReading } from "./life_guide.ts";
import { call, type Ctx } from "./v7.ts";
import { type VoiceLocale } from "./plain_voice.ts";
import {
  ADULT_CATS, categoryPeriodNotes, categoryStrength, comingAdWindows, comingYearCats, helpFromPeriod, pastAdPhases, periodNotes, portraitNotes, previousAd, youCategoryNotes,
} from "./story_notes.ts";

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
const CHILD_LIFE: Record<number, [string, string, string]> = {
  1: [
    "how they came across at home, their pace, and whether they seemed older than their years",
    "how they came across at school, their pace, and whether they hung back or stepped forward",
    "how they came across to classmates, and whether they felt older or younger than their friends",
  ],
  2: [
    "family talk at home, meals, and the small things kept or given away",
    "family talk, pocket money, and the everyday habits around food and sharing",
    "family talk, small money habits, and whether they spoke up at home",
  ],
  3: [
    "first tries, small errands, and courage with brothers, sisters or cousins",
    "courage with siblings and classmates, and the first times they tried something alone",
    "speaking up, short trips, and the nerve to try a new skill",
  ],
  4: [
    "home, the people who cared for them, and whether evenings felt settled",
    "home, school-day evenings, and whether the house felt calm after class",
    "home, privacy, and whether they could rest properly after a long school day",
  ],
  5: [
    "play, songs, drawing, and the small things they made with their hands",
    "play, schoolwork, hobbies, and the things they were proud to finish",
    "study, hobbies, and the creative work that held their attention",
  ],
  6: [
    "daily care, small upsets, and the habits around food, rest and getting through the day",
    "school routines, small health habits, and everyday problems that needed sorting",
    "study routines, exams pressure, and the everyday problems they had to face",
  ],
  7: [
    "the first close playmates and learning whom they could trust",
    "close friendships and learning to trust someone outside the family",
    "close friendships, loyalty, and the first serious one-to-one bonds",
  ],
  8: [
    "sudden changes at home and how quickly they settled again afterwards",
    "sudden changes in the family routine and how quickly they recovered",
    "sudden changes, secrets, and how quickly they found their feet again",
  ],
  9: [
    "elders, family stories, and the people whose word felt safe",
    "teachers, elders, festivals, and the stories that guided them",
    "teachers, beliefs, and the longer hopes that started to form",
  ],
  10: [
    "the wish to do well in front of the grown-ups who watched them",
    "standing with teachers and the wish to be seen doing well",
    "standing with teachers, marks, and the wish to earn respect",
  ],
  11: [
    "small wishes, treats, and the children they liked to be around",
    "friends, groups, and the small wishes they hoped would come true",
    "friends, groups, gains, and the wishes they talked about with peers",
  ],
  12: [
    "sleep, rest, and whether nights felt quiet or unsettled",
    "sleep, rest, quiet time, and spending on small hopes",
    "sleep, rest, time alone, and spending on small hopes or faraway ideas",
  ],
};
const CHILD_OCC: Record<string, string> = {
  Sun: "a wish to be noticed and to do well in front of others sat close to the surface",
  Moon: "feelings showed easily, and the mood of the people caring for them changed the whole day",
  Mars: "energy ran high, and small clashes or a short fuse were never far away",
  Mercury: "questions, chatter and a quick mind filled a lot of the day",
  Jupiter: "stories, fairness and the word of a trusted elder carried extra weight",
  Venus: "play, pleasant company and small comforts mattered more than hurry",
  Saturn: "they often seemed older than their years, and waiting or duty felt heavy",
  Rahu: "big wishes and restless curiosity pulled them past the familiar",
  Ketu: "they often went quiet and inward, happier with less fuss around them",
};
const ADULT_LIFE: Record<number, string> = {
  1: "how they come across on an ordinary day, and how quickly they recover after a knock",
  2: "family talk, savings, and the way money is handled at home",
  3: "courage, siblings, and acting on their own initiative",
  4: "home, inner quiet, and what makes an ordinary evening feel settled",
  5: "learning, children, and the ideas they like to make",
  6: "daily work, routines, and the ordinary problems that need sorting",
  7: "close partnerships and the agreements they live by",
  8: "sudden change, shared money, and how they find their feet again",
  9: "teachers, faith, and the longer plans they hold",
  10: "work, responsibility, and whether their contribution is seen",
  11: "income, friends, and the people they count on",
  12: "rest, spending, and time away from the usual round",
};
const HELP_NOW: Record<number, string> = {
  1: "keep one promise to yourself this week and finish it before adding another duty",
  2: "sit once with the household numbers and decide what must be paid first",
  3: "say the one thing you have been holding back, calmly and in person",
  4: "protect one quiet evening at home and leave the phone aside for that hour",
  5: "give one unfinished piece of learning or creative work a real sitting",
  6: "pick the practical problem you keep postponing and take its next small step",
  7: "have one clear conversation with the person you share decisions with",
  8: "put a little aside for a sudden need, and do not rush a shared-money choice",
  9: "ask one trusted elder or teacher for a straight view on the longer plan",
  10: "put one useful piece of work in front of the person who needs to see it",
  11: "follow up with one friend or contact who can actually help the next step",
  12: "guard sleep on two nights this week and pause one unnecessary spend",
};
const STRETCH: Record<string, string> = {
  Sun: "a stretch when being seen, taking a lead, and standing by their own name come forward",
  Moon: "a stretch when mood, home, and the need for a settled rhythm come forward",
  Mars: "a stretch of push, hurry, and problems that ask to be faced directly",
  Mercury: "a stretch of talk, paperwork, study, and small decisions that add up",
  Jupiter: "a stretch when guidance, learning, and longer plans come forward",
  Venus: "a stretch when company, comfort, and the feel of ordinary days come forward",
  Saturn: "a slow, serious stretch when duty is heavier and results take time",
  Rahu: "a restless stretch of bigger wishes, unusual openings, and less patience for the familiar",
  Ketu: "a quieter stretch of letting go, finishing old threads, and needing more rest",
};
const PAST_STRETCH: Record<string, string> = {
  Sun: "those years put being seen, taking a lead, and standing by their own name in front",
  Moon: "those years pulled mood, home, and the need for a settled rhythm to the front",
  Mars: "those years asked for push, hurry, and problems faced directly",
  Mercury: "those years filled up with talk, paperwork, study, and small decisions",
  Jupiter: "those years brought guidance, learning, and longer plans forward",
  Venus: "those years made company, comfort, and the feel of ordinary days matter more",
  Saturn: "those years were slower and more serious, with heavier duty and later results",
  Rahu: "those years felt restless, with bigger wishes and less patience for the familiar",
  Ketu: "those years were quieter, with old threads finishing and a greater need for rest",
};
const CHILD_STRETCH: Record<string, string> = {
  Sun: "that childhood stretch put being seen and doing well in front of others closer to the surface",
  Moon: "that childhood stretch made mood, home, and a settled rhythm matter more",
  Mars: "that childhood stretch asked for push, hurry, and facing small problems directly",
  Mercury: "that childhood stretch filled up with talk, questions, and small daily decisions",
  Jupiter: "that childhood stretch brought teachers, stories, and longer hopes forward",
  Venus: "that childhood stretch made company, play, and ordinary comforts matter more",
  Saturn: "that childhood stretch felt slower and more serious, with more waiting and duty",
  Rahu: "that childhood stretch felt restless, with bigger wishes and less patience for the familiar",
  Ketu: "that childhood stretch was quieter, with more need for rest and less interest in fuss",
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

export type PlanNote = { id: string; area: string; strength: string; notes: string[]; claims: string[] };
export type PlanPhase = {
  id: string; years: string; ages: string; age: number; ageEnd: number; stage: string; tone: string;
  areas: string[]; notes: string[]; claims: string[]; start: number; end: number;
  facts?: {
    longer_chapter: string; sub_period: string; interaction: string; change: string; inner_shifts: string[];
    activated: { area: string; natal: string; tone: string }[];
  };
};
export type StoryPlan = {
  exact: boolean; datesExact: boolean; ageNow: number; moonBased: boolean;
  themes: PlanNote[];
  youAreas: PlanNote[];
  past: PlanPhase[];
  now: { months: string; areas: string[]; notes: string[]; claims: string[]; tone: string; change: boolean; until: string };
  next: { months: string; areas: string[]; notes: string[]; claims: string[]; tone: string; change: boolean; from: string };
  yearAreas: { id: string; area: string; months: string; tone: string; notes: string[]; claims: string[]; help: string; inner: boolean }[];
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

const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))];
const childBand = (age: number) => age < 5 ? 0 : age < 12 ? 1 : 2;
const dignityFeel = (d: string) =>
  ["exalted", "moolatrikona", "own"].includes(d) ? "this came more naturally and felt closer to hand"
    : d === "friendly" ? "this sat fairly comfortably, without much extra strain"
    : d === "enemy" || d === "debilitated" ? "this asked for more patience, and ease came later"
    : "this ran in an even way, neither easy nor especially hard";
const toneFeel = (tone: string, when: "past" | "ahead") =>
  tone === "easier" ? (when === "past" ? "those years made this part of life easier to handle" : "this coming stretch makes this part of life easier to move")
    : tone === "heavier" ? (when === "past" ? "those years made this part of life heavier and slower" : "this coming stretch makes this part of life heavier and slower")
    : (when === "past" ? "those years mixed some ease with extra effort" : "this coming stretch mixes some ease with extra effort");

function occupantsOf(c: Chart, h: number) {
  return (Object.values(c.planets) as Chart["planets"][P][]).filter((x) => x.house === h);
}

function transitFeel(c: Chart, h: number, t: number) {
  const sign = (c.lagna + h - 1) % 12;
  const jTouch = [1, 5, 7, 9].includes(nth(stayAt(c, "Jupiter", t), sign));
  const sTouch = [1, 3, 7, 10].includes(nth(stayAt(c, "Saturn", t), sign));
  if (jTouch && sTouch) return "help and extra duty arrive together in this stretch";
  if (jTouch) return "help and a sense of opening are easier to find in this stretch";
  if (sTouch) return "this stretch asks for patience, duty and a slower pace";
  return "";
}

function childNotesFor(c: Chart, h: number, age: number) {
  const p = areaPromises(c).find((x) => x.h === h);
  const life = CHILD_LIFE[h]?.[childBand(age)] ?? "home, school, play and everyday care";
  const notes = [life];
  if (p?.strength === "strong") notes.push("this part of those years felt more settled and more present than other parts");
  else if (p?.strength === "weak") notes.push("this part of those years asked more patience and felt less even");
  else notes.push("this part of those years had both settled days and days that asked more");
  for (const occ of occupantsOf(c, h).slice(0, 2)) {
    const bit = CHILD_OCC[occ.p];
    if (bit) notes.push(bit);
  }
  const lord = c.planets[c.lords[h]];
  if (lord && lord.house !== h) {
    const other = CHILD_LIFE[lord.house]?.[childBand(age)];
    if (other) notes.push(`this often showed up through ${other}`);
  } else if (lord) {
    notes.push(dignityFeel(lord.dignity));
  }
  return uniq(notes).slice(0, 4);
}

function adultNotesFor(c: Chart, h: number) {
  const p = areaPromises(c).find((x) => x.h === h);
  const notes: string[] = [];
  const promise = (p?.seeds ?? []).map(scrubStoryNote).find((s): s is string => !!s);
  if (promise) notes.push(promise);
  notes.push(ADULT_LIFE[h] ?? "ordinary weeks and how they handle pressure");
  for (const occ of occupantsOf(c, h).slice(0, 2)) {
    const hint = scrubStoryNote((PLANET_HOUSE_HINT[occ.p]?.[h - 1] ?? "").replace(/;/g, ","));
    if (hint) notes.push(hint);
    notes.push(dignityFeel(occ.dignity));
  }
  const lord = c.planets[c.lords[h]];
  if (lord && lord.house !== h) notes.push(`this often showed up through ${ADULT_LIFE[lord.house] ?? "another ordinary part of life"}`);
  else if (lord) notes.push(dignityFeel(lord.dignity));
  if (p?.strength === "weak") notes.push("progress here comes with patience, not a quick win");
  if (p?.strength === "strong") notes.push("this is one of the steadier supports in ordinary life");
  const clean = uniq(notes.map((n) => scrubStoryNote(n)).filter((n): n is string => !!n && n.length >= 18 && !/\d/.test(n)));
  return (clean.length ? clean : ["ordinary weeks and how they handle pressure"]).slice(0, 4);
}

function notesFor(c: Chart, h: number, age: number) {
  return age < 18 ? childNotesFor(c, h, age) : adultNotesFor(c, h);
}

function forecastNotesFor(c: Chart, h: number, age: number, tone: string, lord: P | undefined, at: number) {
  const base = notesFor(c, h, Math.max(age, 18));
  const extra = [
    toneFeel(tone, "ahead"),
    lord && STRETCH[lord] ? STRETCH[lord] : "a mixed coming stretch in ordinary life",
    transitFeel(c, h, at),
    `what is likely: ${base[0]}`,
    `what helps: ${HELP_NOW[h] ?? "take one realistic next step and finish it"}`,
  ];
  return uniq([...extra, ...base.slice(0, 2)]).slice(0, 5);
}

function noteFor(c: Chart, h: number, age: number): PlanNote {
  const p = areaPromises(c).find((x) => x.h === h) ?? rankHouses(c)[0];
  const notes = notesFor(c, h, age);
  return { id: `a${h}`, area: areaName(h, age), strength: p.strength, notes, claims: notes.slice(0, 2) };
}

function ageHouseBias(age: number) {
  if (age < 5) return [4, 12, 1, 2, 5, 3];
  if (age < 12) return [4, 5, 3, 6, 1, 11, 2, 9];
  if (age < 18) return [5, 3, 6, 9, 11, 4, 10, 7, 1];
  return null;
}

function housesFor(c: Chart, lord: P | undefined, age: number, n: number, avoid: number[] = []) {
  const ranked = rankHouses(c);
  const act = lord ? activation(c, lord) : {};
  const bias = ageHouseBias(age);
  const order = [...ranked].sort((a, b) => {
    if (bias) {
      const ia = bias.indexOf(a.h), ib = bias.indexOf(b.h);
      const pa = ia < 0 ? 50 : ia, pb = ib < 0 ? 50 : ib;
      if (pa !== pb) return pa - pb;
    }
    return (act[b.h] ?? 0) - (act[a.h] ?? 0) || b.score - a.score || a.h - b.h;
  });
  const pick: number[] = [];
  for (const row of order) {
    if (row.h < 1 || row.h > 12 || pick.includes(row.h)) continue;
    if (avoid.includes(row.h) && pick.length < n) continue;
    if (bias && !bias.includes(row.h) && pick.length < n && order.some((x) => bias.includes(x.h) && !pick.includes(x.h) && !avoid.includes(x.h))) continue;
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
  const drafts = pastAdPhases(c, nowMs, datesExact);
  const chrono = [...drafts].sort((a, b) => a.start - b.start);
  return drafts.map((piece) => {
    const mid = Math.round((piece.age + piece.ageEnd) / 2);
    const idx = chrono.findIndex((x) => x.id === piece.id);
    const prev = idx > 0 ? chrono[idx - 1] : undefined;
    const read = periodNotes(c, piece.md, piece.ad, mid, prev ? { md: prev.md, ad: prev.ad, age: Math.round((prev.age + prev.ageEnd) / 2) } : undefined, piece.spans);
    const tone = piece.md ? toneOf(mdScore(c, piece.ad ?? piece.md)) : "mixed";
    const notes = uniq([
      ...read.notes,
      toneFeel(tone, "past"),
    ]).slice(0, 12);
    const safe = piece.ageEnd < 18 ? notes.filter((n) => !ADULTISH.test(n) && !/romance|career|salary/i.test(n)) : notes;
    return {
      id: piece.id,
      years: yearsOf(piece.start, piece.end),
      ages: `${piece.age}–${piece.ageEnd}`,
      age: piece.age, ageEnd: piece.ageEnd,
      stage: stageSpan(piece.age, piece.ageEnd),
      tone,
      areas: read.areas.slice(0, 3),
      notes: (safe.length ? safe : read.notes).slice(0, 12),
      claims: read.areas.slice(0, 3),
      start: piece.start, end: piece.end,
      facts: {
        longer_chapter: read.facts.longer_chapter,
        sub_period: read.facts.sub_period,
        interaction: read.facts.interaction,
        change: read.facts.change,
        inner_shifts: read.facts.inner_shifts,
        activated: read.facts.activated,
      },
    };
  });
}

type Win = { s: number; e: number; lord?: P; md?: P; inner?: boolean; change?: boolean };

const AREA_PLAIN_CLAIM = (h: number) =>
  ["how they come across", "money", "courage", "home", "learning", "daily work", "close relationships", "shared money", "longer study", "work", "income", "travel"][h - 1] ?? "ordinary life";

function notePack(id: string, area: string, notes: string[], strength = "mixed"): PlanNote {
  return { id, area, strength, notes, claims: notes.slice(0, 3) };
}

/** Code plan: same chart in, same themes and windows out, in any language. No house numbers leave this function. */
export function buildStoryPlan(c: Chart, nowMs: number, lang: StoryLocale = "en"): StoryPlan {
  const ageNow = ageAt(c.birth, nowMs);
  const datesExact = datesSettled(c);
  const ranked = rankHouses(c);
  const portrait = portraitNotes(c);
  const youAreas = [
    notePack("y1", "how they come across", portrait, ranked.find((p) => p.h === 1)?.strength ?? "mixed"),
    ...ADULT_CATS.map((cat) => notePack(cat.id, cat.title, youCategoryNotes(c, cat.id), categoryStrength(c, cat))),
  ];
  const themes = youAreas.slice(1, 5).map((a, i) => ({ ...a, id: `t${i + 1}` }));
  const past = pastPhases(c, nowMs, datesExact);
  const win = comingAdWindows(c, nowMs, datesExact);
  const label = (s: number, e: number) => datesExact ? monthsOf(s, e, lang) : broadOf(s, e, lang);
  const monthName = (t: number) => datesExact ? `${MON[lang][new Date(t).getUTCMonth()]} ${new Date(t).getUTCFullYear()}` : broadOf(t, t + DAY, lang);
  const prev = datesExact ? previousAd(c, nowMs) : null;
  const nowRead = periodNotes(c, win.now.md, win.now.ad, ageNow, prev ? { md: prev.md, ad: prev.ad, age: ageAt(c.birth, prev.s) } : undefined);
  const nextRead = periodNotes(c, win.next.md, win.next.ad, ageNow, { md: win.now.md, ad: win.now.ad, age: ageNow });
  const nowTone = win.now.ad ? toneOf(mdScore(c, win.now.ad)) : "mixed";
  const nextTone = win.next.ad ? toneOf(mdScore(c, win.next.ad)) : "mixed";
  const nowHelp = helpFromPeriod(c, win.now.md, win.now.ad, ageNow);
  const nextHelp = helpFromPeriod(c, win.next.md, win.next.ad, ageNow);
  const until = monthName(win.now.e);
  const from = monthName(win.next.s);
  const nowCats = comingYearCats(c, win.now.md, win.now.ad, ageNow);
  const nextCats = comingYearCats(c, win.next.md, win.next.ad, ageNow);
  const yearCats = [
    nowCats[0] ?? ADULT_CATS[0],
    nowCats.find((cat) => cat.id !== (nowCats[0] ?? ADULT_CATS[0]).id) ?? nowCats[1] ?? ADULT_CATS[1],
    nextCats.find((cat) => cat.id !== (nowCats[0] ?? ADULT_CATS[0]).id) ?? nextCats[0] ?? ADULT_CATS[2],
  ];
  const innerSlot = win.slots.find((s) => s.inner);
  const yearAreas = yearCats.map((cat, i) => {
    const house = cat.primary;
    const slot = i === 2 ? win.next : win.now;
    const help = helpFromPeriod(c, slot.md, slot.ad, ageNow, cat.id);
    const inner = !!(innerSlot && i === 0 && !win.next.change);
    const read = periodNotes(c, slot.md, slot.ad, ageNow, i === 2 ? { md: win.now.md, ad: win.now.ad, age: ageNow } : prev ? { md: prev.md, ad: prev.ad, age: ageAt(c.birth, prev.s) } : undefined);
    return {
      id: `f${i + 1}`,
      area: cat.title,
      months: label(slot.s, slot.e),
      tone: slot.ad ? toneOf(mdScore(c, slot.ad)) : "mixed",
      notes: uniq([
        ...categoryPeriodNotes(c, cat, slot.md, slot.ad, ageNow, i === 2 ? { md: win.now.md, ad: win.now.ad, age: ageNow } : prev ? { md: prev.md, ad: prev.ad, age: ageAt(c.birth, prev.s) } : undefined),
        i === 2 && win.next.change
          ? `this card belongs to the following sub-period, after the change around ${from}`
          : `this card stays inside the current sub-period until ${until}; a later calendar month is not a new period`,
        inner ? "this is a shorter stretch inside the same sub-period, not a change of period" : "",
        read.facts.interaction,
        `what helps: ${help}`,
        i === 2 ? "advice belongs to the coming stretch, not to this week" : "advice belongs to the current stretch",
      ]).slice(0, 10),
      claims: [cat.title, AREA_PLAIN_CLAIM(house), read.facts.sub_period],
      help,
      inner,
    };
  });
  return {
    exact: c.exact, datesExact, ageNow, moonBased: !c.exact,
    themes, youAreas, past,
    now: {
      months: label(win.now.s, win.now.e),
      areas: nowRead.areas,
      notes: uniq([
        nowRead.facts.interaction,
        nowRead.facts.change,
        ...nowRead.notes.slice(0, 8),
        datesExact ? `this current sub-period continues until ${until}; a later calendar month is not a new period unless the notes say the sub-period changes` : "dates are broad because birth time is not exact",
        `what helps: ${nowHelp}`,
      ]),
      claims: nowRead.areas.slice(0, 3),
      tone: nowTone,
      change: false,
      until,
    },
    next: {
      months: label(win.next.s, win.next.e),
      areas: nextRead.areas,
      notes: uniq([
        nextRead.facts.interaction,
        nextRead.facts.change,
        ...nextRead.notes.slice(0, 8),
        win.next.change && datesExact ? `the sub-period changes around ${from}; until then the current emphasis continues` : "this is the following stretch",
        `what helps: ${nextHelp}`,
        "advice belongs to the coming stretch, not to this week",
      ]),
      claims: nextRead.areas.slice(0, 3),
      tone: nextTone,
      change: !!win.next.change,
      from,
    },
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
  en: /\b(may|might|perhaps|probably|likely|tends to|Maybe)\b|\bMay\b/,
  te: /(బహుశా|కావచ్చు|ఉండొచ్చు|ఉండవచ్చు|అనిపించొచ్చు)/u,
  hi: /(शायद|हो सकता है|संभवतः)/u,
};
const TE_STIFF = /(పనిమార్గ|ప్రణాళిక|సంరక్షణ|మార్గదర్శకత్వ|దీర్ఘకాలిక|కలదు|యొక్క|మరియు|తద్వారా)/u;
const SCREEN_LABEL: Record<StoryLocale, string[]> = {
  en: ["who you are", "how you carry yourself"],
  te: ["మీరు ఎలా ఉంటారు", "మీరు ఎలా కనిపిస్తారు"],
  hi: ["आप कैसे हैं"],
};
const YEAR_RE = /\b(?:19|20)\d{2}\b|[౦-౯]{4}/;
const MONTH_RE: Record<StoryLocale, RegExp> = {
  en: /\b(january|february|march|april|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\b/i,
  te: /(జనవరి|ఫిబ్రవరి|ఏప్రిల్|జూన్|జులై|ఆగస్టు|సెప్టెంబర్|అక్టోబర్|నవంబర్|డిసెంబర్|మార్చి(?=\s*(?:\d{4}|నెల|నుంచి|వరకు|నుండి|–|-)))/u,
  hi: /(जनवरी|फ़रवरी|मार्च|अप्रैल|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर)/u,
};
const AGE_RE: Record<StoryLocale, RegExp> = {
  en: /\bages?\s+\d|\bfrom\s+\d+\s+to\s+\d+/i,
  te: /(ఏళ్ల మధ్య|సంవత్సరాల మధ్య|\d+\s*వయసు|వయసు\s*\d+)/u,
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
  if (/\b(keep earning, savings and obligations|name the kinds of work|keep this card on|do not promise that joint money)\b/i.test(t)) return "label";
  if (HEDGE[lang].test(t)) return "hedge";
  if (lang === "en" && !(kind === "past" || kind === "left") && /\bcould\b/i.test(t)) return "hedge";
  if (lang === "te" && TE_STIFF.test(t)) return "stiff";
  if (kind === "title" && SCREEN_LABEL[lang].some((x) => norm(t) === norm(x))) return "label";
  if (kind === "you" && (YEAR_RE.test(t) || MONTH_RE[lang].test(t) || (lang === "en" && /\bMay\b/.test(t)))) return "dates";
  if ((kind === "past" || kind === "left") && (YEAR_RE.test(t) || MONTH_RE[lang].test(t) || AGE_RE[lang].test(t) || (lang === "en" && /\bMay\b/.test(t)))) return "dates";
  if (kind === "forecast" && (YEAR_RE.test(t) || AGE_RE[lang].test(t))) return "dates";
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
    const min = kind === "title" ? 8 : kind === "other" ? 24 : 48;
    if (kind !== "title" && String(text ?? "").trim().length < min) out.push({ at, reason: "short" });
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

const TOPIC_BAGS: { key: string; en: RegExp; te: RegExp }[] = [
  { key: "work", en: /\b(work|career|profession|job|duty|duties)\b/i, te: /(పని|ఉద్యోగం|వృత్తి|కెరీర్|బాధ్యత)/u },
  { key: "money", en: /\b(money|savings|income|earn|spend|dues)\b/i, te: /(డబ్బు|పొదుపు|సంపాదన|ఆదాయం|ఖర్చు|చెల్లింపు)/u },
  { key: "family", en: /\b(family|home|household)\b/i, te: /(కుటుంబ|ఇల్లు|ఇంటి|ఇంట్లో)/u },
  { key: "children", en: /\b(child|children|caregiv\w*|younger)\b/i, te: /(పిల్ల|చిన్నవాళ్ల|చిన్నవాళ్ళ|చిన్నపిల్ల|సంరక్షణ|చూసుకోవ)/u },
  { key: "learning", en: /\b(learn|learning|study|teacher|guidance)\b/i, te: /(చదువు|నేర్చు|విద్య|గురువు|టీచర్|సలహా)/u },
  { key: "travel", en: /\b(travel|journey|distance|away|retreat)\b/i, te: /(ప్రయాణ|దూరం|దూర ప్రయాణ|వేరే ఊరు|బయట గడ)/u },
  { key: "bond", en: /\b(partner|relationship|bond|trust|agreement)\b/i, te: /(భాగస్వామి|బంధం|నమ్మకం|ఒప్పంద)/u },
  { key: "friends", en: /\b(friend|friends|circle|people around)\b/i, te: /(స్నేహిత|పరిచయ|చుట్టూ ఉన్న)/u },
  { key: "rest", en: /\b(rest|sleep|quiet)\b/i, te: /(విశ్రాంతి|నిద్ర|నిశ్శబ్ద)/u },
];

const CARD_NEED: Record<string, string> = {
  ycareer: "work", ymoney: "money", yfamily: "family", ychild: "children",
  ylearn: "learning", ytravel: "travel", ybond: "bond",
};

function topicsIn(text: string, lang: "en" | "te") {
  return TOPIC_BAGS.filter((t) => (lang === "te" ? t.te : t.en).test(text)).map((t) => t.key);
}

function compareTopics(at: string, enText: string, teText: string, need?: string) {
  const out: { at: string; reason: string }[] = [];
  const enTopics = topicsIn(enText, "en");
  const teTopics = topicsIn(teText, "te");
  if (need && enTopics.includes(need) && !teTopics.includes(need)) out.push({ at, reason: "te_missing_topic" });
  if (need && !enTopics.includes(need) && teTopics.includes(need)) out.push({ at, reason: "te_extra_topic" });
  for (const key of ["money", "friends", "travel", "children", "work"] as const) {
    if (need === key) continue;
    const enHas = enTopics.includes(key);
    const teHas = teTopics.includes(key);
    if (enHas !== teHas) {
      if (enHas && !teHas) out.push({ at, reason: "te_missing_claim" });
      if (!enHas && teHas) out.push({ at, reason: "te_extra_claim" });
    }
  }
  return out;
}

/** Code check that English and Telugu keep the same card set, dates and life topics. */
export function meaningDrift(en: Story, other: Story): { at: string; reason: string }[] {
  const out: { at: string; reason: string }[] = [];
  if (en.you.areas.map((a) => a.id).join() !== other.you.areas.map((a) => a.id).join()) out.push({ at: "you.areas", reason: "ids" });
  if (en.past.phases.map((p) => p.id).join() !== other.past.phases.map((p) => p.id).join()) out.push({ at: "past.phases", reason: "dates" });
  if (en.past.phases.map((p) => p.years).join() !== other.past.phases.map((p) => p.years).join()) out.push({ at: "past.years", reason: "dates" });
  if (en.forecast.areas.map((a) => a.id).join() !== other.forecast.areas.map((a) => a.id).join()) out.push({ at: "forecast.areas", reason: "dates" });
  if (other.locale === "te" || other.locale === "hi") {
    if (other.locale === "te") {
      out.push(...compareTopics("you.portrait", en.you.portrait.paragraphs.join(" "), other.you.portrait.paragraphs.join(" ")));
      for (const card of en.you.areas) {
        const te = other.you.areas.find((a) => a.id === card.id);
        if (!te) continue;
        out.push(...compareTopics(`you.${card.id}`, `${card.title} ${card.text}`, `${te.title} ${te.text}`, CARD_NEED[card.id]));
      }
      for (const phase of en.past.phases) {
        const te = other.past.phases.find((p) => p.id === phase.id);
        if (!te) continue;
        out.push(...compareTopics(`past.${phase.id}`, `${phase.title} ${phase.felt} ${phase.left}`, `${te.title} ${te.felt} ${te.left}`));
      }
      out.push(...compareTopics("forecast.now", `${en.forecast.now.title} ${en.forecast.now.text}`, `${other.forecast.now.title} ${other.forecast.now.text}`));
      out.push(...compareTopics("forecast.next", `${en.forecast.next.title} ${en.forecast.next.text}`, `${other.forecast.next.title} ${other.forecast.next.text}`));
      for (const card of en.forecast.areas) {
        const te = other.forecast.areas.find((a) => a.id === card.id);
        if (!te) continue;
        out.push(...compareTopics(`forecast.${card.id}`, `${card.title} ${card.text} ${card.action}`, `${te.title} ${te.text} ${te.action}`));
      }
    }
    const enMoney = en.you.areas.find((a) => a.id === "ymoney");
    const teMoney = other.you.areas.find((a) => a.id === "ymoney");
    const enPromise = /\b(joint money will grow|shared money will grow|joint money grows|money held with others can grow)\b/i.test(`${enMoney?.title ?? ""} ${enMoney?.text ?? ""}`);
    const tePromise = /ఉమ్మడి డబ్బు పెరుగు|కలిసి ఉన్న డబ్బు పెరుగు/.test(`${teMoney?.title ?? ""} ${teMoney?.text ?? ""}`);
    if (other.locale === "te" && enPromise !== tePromise) out.push({ at: "meaning.money", reason: "promise_mismatch" });
  }
  return out;
}

export function meaningPayload(story: Story) {
  return {
    you: { portrait: story.you.portrait, areas: story.you.areas.map(({ id, title, text }) => ({ id, title, text })) },
    past: story.past.phases.map(({ id, years, title, felt, left }) => ({ id, years, title, felt, left })),
    forecast: story.forecast,
  };
}

type Generate = (name: string, system: string, data: string, schema: Record<string, unknown>, budget: number) =>
  Promise<Record<string, unknown> | null>;

const obj = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const str = { type: "string" };
const arr = (items: unknown, min: number, max: number) => ({ type: "array", items, minItems: min, maxItems: max });

const STORY_LANG: Record<StoryLocale, string> = {
  en: [
    "Write warm, grounded Indian English, like someone who knows this person well and is talking to them across a table.",
    "Natural sentences. Stay with the given notes. Do not invent a stock scene that the notes do not support.",
    "Each card is three to five sentences.",
    "Emotional recognition without inventing a job, marriage, child, illness, purchase or past event.",
    "Say it straight. No may, might, perhaps, probably, tends to, or likely. Could is only allowed in a past-tense line.",
    "No horoscope fog, no scores, no house numbers, no planet names, no emoji, no semicolons.",
    "No American corporate talk: no follow-through, bandwidth, alignment, momentum, or deliverables.",
    "Titles are natural specific phrases about this person, in sentence case. Never copy internal area names.",
  ].join("\n"),
  te: [
    "తెలుగు లిపిలోనే రాయండి. తమిళం, కన్నడ, దేవనాగరి, లాటిన్ అక్షరాలు వద్దు. వాక్యం చివర పుల్‌స్టాప్.",
    "ఇంగ్లీష్ నుంచి మక్కీకి మక్కీ అనువదించకండి. విజయవాడ, గుంటూరు, గోదావరి, వైజాగ్ వైపు ఇంట్లో మాట్లాడే ఆంధ్ర తెలుగులో నేరుగా రాయండి.",
    "సహజమైన, మర్యాదపూర్వక ఆంధ్ర తెలుగు. ఎప్పుడూ మీరు/-ండి. నువ్వు, నీకు వాడకండి.",
    "రోజువారీ మాటలు రాయండి. గ్రాంథికం, బిగుసుకుపోయిన అనువాదం వద్దు. ప్లాన్, ఫ్యామిలీ, టెన్షన్, టైమ్, ఫోన్, ఆఫీస్, పెండింగ్ లాంటి సహజ పదాలు సరిపోతే వాడొచ్చు.",
    "ఈ బిగుసు మాటలు వద్దు: పనిమార్గం, ప్రణాళిక, సంరక్షణ, మార్గదర్శకత్వం, దీర్ఘకాలిక, మరియు, యొక్క. వాటి బదులు ప్లాన్, చూసుకోవడం, మంచి మాట, ఇంట్లో గడిపిన టైమ్ లాంటి మాటలు వాడండి.",
    "ప్రతి కార్డు మూడు నుంచి ఐదు వాక్యాలు. ఇచ్చిన నోట్స్‌లో ఉన్న అర్థమే రాయండి. నోట్‌లో లేని స్టాక్ సన్నివేశం కల్పించకండి.",
    "ఏళ్లు, నెలలు, నిమిషాలు సాధారణ అంకెలతో రాయండి: 2026, 10. తెలుగు అంకెలు ౨౦౨౬ వాడకండి.",
    "బహుశా, కావచ్చు, ఉండొచ్చు వాడకండి. స్థిరత్వం లాంటి బిగుసు పదాల కంటే నిలకడ, ఓపిక లాంటి రోజువారీ మాటలు వాడండి.",
    "శీర్షికలు ఈ వ్యక్తి గురించి సహజమైన మాటలు. పైన ఉన్న లేబుల్‌ను మళ్లీ రాయకండి.",
  ].join("\n"),
  hi: [
    "रोज़मर्रा की गर्मजोशी भरी हिंदी लिखें, आप के साथ, जैसे कोई अपना सामने बैठकर बात कर रहा हो।",
    "साफ़ वाक्य। घर, काम, आराम जैसी आम बातें। हर कार्ड तीन से पाँच वाक्य, एक पहचानी हुई रोज़मर्रा की स्थिति के साथ। कोई नौकरी, शादी, बीमारी या पिछली घटना गढ़कर न लिखें।",
    "शायद, हो सकता है, संभवतः न लिखें। साल और गिनती साधारण अंकों में लिखें: 2026.",
    "शीर्षक इस व्यक्ति के बारे में सहज वाक्य हों। अंदरूनी नाम या स्क्रीन लेबल न दोहराएँ।",
  ].join("\n"),
};

const TONE: Record<StoryLocale, string> = {
  en: "Tone only: warm, plain, specific. Never copy a sample sentence from these instructions.",
  te: "శైలి మాత్రమే: వెచ్చగా, సూటిగా, ఈ వ్యక్తికి సరిపడేలా. ఈ సూచనల్లోని మాదిరి వాక్యాన్ని కాపీ చేయకండి.",
  hi: "सिर्फ़ लहजा: गर्म, साफ़, इसी व्यक्ति के हिसाब से। इन निर्देशों का कोई नमूना वाक्य कॉपी न करें।",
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

export function storyWriterBriefs(plan: StoryPlan, written?: { id: string; title: string; gist: string }[], meaning?: unknown) {
  const themes = plan.themes.map(({ id, notes, strength, claims }) => ({ id, notes, strength, claims }));
  const themeText = (written ?? plan.themes.map((t) => ({ id: t.id, title: t.area, gist: t.notes[0] ?? t.area }))).map(({ id, title, gist }) => ({ id, title, gist }));
  return {
    themes: { age_now: plan.ageNow, birth_time: birthLine(plan), themes },
    you: {
      age_now: plan.ageNow,
      birth_time: birthLine(plan),
      portrait_notes: plan.youAreas[0]?.notes ?? [],
      portrait_claims: plan.youAreas[0]?.claims ?? [],
      areas: plan.youAreas.slice(1).map(({ id, area, notes, strength, claims }) => ({
        id, topic: area, notes: notes.filter((n) => !/^(name the kinds|keep earning|speak of children|never promise|read only|this card is|family money and speech)/i.test(n)),
        strength, claims,
      })),
      meaning: meaning ?? null,
    },
    past: {
      birth_time: birthLine(plan),
      phases: plan.past.map(({ id, years, stage, tone, notes, claims, ageEnd, facts }) => ({
        id, years, stage, tone, notes, claims, facts, child: ageEnd < 16,
      })),
      meaning: meaning ?? null,
    },
    forecast: {
      birth_time: birthLine(plan),
      dates: plan.datesExact ? "month windows stay on the screen labels; prose may name the month when the sub-period itself changes" : "broad stretches stay on the screen labels",
      now: { notes: plan.now.notes, claims: plan.now.claims, tone: plan.now.tone, until: plan.now.until, change: plan.now.change },
      next: { notes: plan.next.notes, claims: plan.next.claims, tone: plan.next.tone, from: plan.next.from, change: plan.next.change },
      areas: plan.yearAreas.map(({ id, area, notes, claims, tone, help, inner, months }) => ({
        id, topic: area, notes: notes.filter((n) => !/^keep this card/i.test(n)), claims, tone, help, inner, months,
      })),
      meaning: meaning ?? null,
    },
    themeText,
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

export async function composeStory(c: Chart, lang: StoryLocale, generate: Generate, nowMs = Date.now(), meaning?: unknown): Promise<Story | null> {
  return (await composeStoryResult(c, lang, generate, nowMs, meaning)).story;
}

export async function composeStoryResult(c: Chart, lang: StoryLocale, generate: Generate, nowMs = Date.now(), meaning?: unknown): Promise<StoryResult> {
  const fail = (error: string, at?: string, flags?: StoryFail["flags"], story: Story | null = null): StoryResult => ({ story, fail: { error, at, flags } });
  if (c.resolution?.state === "conflict") return fail("birth_conflict");
  const plan = buildStoryPlan(c, nowMs, lang);
  const cardAreas = plan.youAreas.slice(1);
  if (plan.themes.length < 3 || cardAreas.length < 4 || plan.past.length < 1) return fail("plan_incomplete");
  const themes: Story["themes"] = plan.themes.map((t) => ({ id: t.id, title: t.area, gist: t.notes.filter((n) => n.length >= 24).slice(0, 2).join(" ") }));
  const briefs = storyWriterBriefs(plan, themes, meaning);
  const meaningLine = meaning ? " Keep the same claims as the English reading in meaning. Do not add a promise the English text does not make." : "";

  const [youOut, pastOut, fcOut] = await Promise.all([
    generate("story_you", writer(lang, "You screen: who this person is", "This screen is timeless. Portrait: two full paragraphs about temperament, distinct from the first card. Then exactly one card for every given id, each on its own topic: work, money, close relationships, family and home, children, learning, travel. Use the natal facts for that topic. Career must name the kinds of work the chart favours. Children is about care, younger people or creative responsibility, not a copy of the learning card. Learning is about teachers and study. Travel is about journeys, distance and time away; rest and spending are supporting points. Family follows the home reading, even when money is also mentioned. Strength labels are internal: do not call a mixed or weak area simply strong. Do not copy writer instructions into the reading. Do not drop money, family, children, learning or travel. Each card is three to five sentences. No past years, no ages, no coming months, no weekly homework. Portrait title must not repeat the screen label." + meaningLine), JSON.stringify(briefs.you), obj({
      portrait: obj({ title: str, paragraphs: arr(str, 2, 3) }),
      areas: arr(obj({ id: str, title: str, text: str }), cardAreas.length, cardAreas.length),
    }), 8200),
    generate("story_past", writer(lang, "Past screen: how earlier phases felt", "Describe how each stretch felt and what it left behind. Each felt line is four to six sentences. Interpret the longer chapter and the inner stretch from the given facts, including how the natal chart coloured those areas. Say what changed from the previous stretch. If inner_shifts lists more than one movement, say how the band itself changed. Vary the shape of the cards: do not force every card into shift, then support, then harder side. The felt line stays in past tense. The left line may say what that stretch still means now. No advice. Match the given life stage. Newest first. Keep every given id. The screen already shows the years, so do not restate years, ages or date ranges. Childhood stretches stay about home, school, play and care. The earliest band is about care and home, not teachers, unless the facts actually put teachers in front. Do not claim sleep, homework or private habits the chart cannot know. Do not reuse the same childhood sentence across phases. These are traditional readings, not guaranteed events." + meaningLine), JSON.stringify(briefs.past), obj({
      phases: arr(obj({ id: str, title: str, felt: str, left: str }), plan.past.length, plan.past.length),
    }), 12000),
    generate("story_forecast", writer(lang, "Forecast screen: what is ahead and what to do", "Write now, next, then exactly one card for every given id. Now is the current sub-period until it actually ends. Next is the following sub-period, and it must say what changes in the longer chapter and the inner stretch, not merely repeat that work brings respect. Interpret the sub-period itself and how it colours the main period and the natal chart. Do not reuse the You-card wording as the forecast. A later calendar month is not a new chapter unless change is true. Each area follows its own dated notes, action and practice. The third card belongs to the following sub-period when the notes say so, and its topic comes from that later stretch. Advice must follow that period's interpretation, not a generic productivity tip and not a this-week chore on a later card. Do not repeat the action sentence inside the main text. Practices must differ. Keep every given id. The screen already shows the month windows. You may name the change month when the notes say the sub-period changes. Do not reuse titles from a generic life-area list. These are traditional readings, not guaranteed events." + meaningLine), JSON.stringify(briefs.forecast), obj({
      now: obj({ title: str, text: str }),
      next: obj({ title: str, text: str }),
      areas: arr(obj({ id: str, title: str, text: str, action: str, practice: str }), plan.yearAreas.length, plan.yearAreas.length),
    }), 9800),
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
  for (const src of cardAreas) {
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
  story.themes = story.you.areas.slice(0, 4).map((a, i) => ({
    id: `t${i + 1}`,
    title: a.title,
    gist: a.text,
  }));

  const owns = (at: string, prefix: string) => at === prefix || at.startsWith(prefix + ".");
  const fieldsAt = (at: string): { fields: Record<string, string>; apply: (next: Record<string, string>) => void; ageEnd?: number; screen: string } | null => {
    if (owns(at, "you.portrait")) {
      return {
        fields: { title: story.you.portrait.title, p0: story.you.portrait.paragraphs[0] ?? "", p1: story.you.portrait.paragraphs[1] ?? "" },
        apply: (n) => { story.you.portrait = { title: n.title, paragraphs: [n.p0, n.p1].filter(Boolean) }; },
        screen: "You screen.",
      };
    }
    const theme = [...story.themes].sort((a, b) => b.id.length - a.id.length).find((t) => owns(at, `theme.${t.id}`));
    if (theme) return { fields: { title: theme.title, gist: theme.gist }, apply: (n) => { theme.title = n.title; theme.gist = n.gist; }, screen: "Theme notes." };
    const you = [...story.you.areas].sort((a, b) => b.id.length - a.id.length).find((a) => owns(at, `you.${a.id}`));
    if (you) return { fields: { title: you.title, text: you.text }, apply: (n) => { you.title = n.title; you.text = n.text; }, screen: "You screen." };
    const phase = [...story.past.phases].sort((a, b) => b.id.length - a.id.length).find((p) => owns(at, `past.${p.id}`));
    if (phase) {
      const src = plan.past.find((p) => p.id === phase.id);
      return { fields: { title: phase.title, felt: phase.felt, left: phase.left }, apply: (n) => { phase.title = n.title; phase.felt = n.felt; phase.left = n.left; }, ageEnd: src?.ageEnd, screen: "Past screen." };
    }
    if (owns(at, "forecast.now")) return { fields: { title: story.forecast.now.title, text: story.forecast.now.text }, apply: (n) => { story.forecast.now.title = n.title; story.forecast.now.text = n.text; }, screen: "Forecast screen." };
    if (owns(at, "forecast.next")) return { fields: { title: story.forecast.next.title, text: story.forecast.next.text }, apply: (n) => { story.forecast.next.title = n.title; story.forecast.next.text = n.text; }, screen: "Forecast screen." };
    const fa = [...story.forecast.areas].sort((a, b) => b.id.length - a.id.length).find((a) => owns(at, `forecast.${a.id}`));
    if (fa) return { fields: { title: fa.title, text: fa.text, action: fa.action, practice: fa.practice }, apply: (n) => { fa.title = n.title; fa.text = n.text; fa.action = n.action; fa.practice = n.practice; }, screen: "Forecast screen." };
    return null;
  };

  for (let round = 0; round < 3; round++) {
    const flags = storyChecks(story);
    if (!flags.length) break;
    const seenAt = new Set<string>();
    for (const flag of flags) {
      const key = flag.at.replace(/\.(title|text|felt|left|action|practice|p0|p1|gist)$/, "");
      if (seenAt.has(key)) continue;
      seenAt.add(key);
      const card = fieldsAt(flag.at);
      if (!card) continue;
      const rewritten = await rewrite(generate, lang, "story_fix_repeat_" + key.replace(/\W+/g, "_"), card.fields, flag.reason, card.screen);
      if (!rewritten) continue;
      const kindOf = (k: string) => k === "title" ? "title" as const : k === "felt" ? "past" as const : k === "left" ? "left" as const : k === "gist" || k === "p0" || k === "p1" || k === "text" && card.screen.startsWith("You") ? "you" as const : card.screen.startsWith("Forecast") && k === "text" ? "forecast" as const : card.screen.startsWith("Theme") && k === "gist" ? "you" as const : "other" as const;
      const bad = Object.entries(rewritten).some(([k, v]) => textIssue(v, lang, kindOf(k), card.ageEnd));
      if (!bad) card.apply(rewritten);
    }
  }
  story.themes = story.you.areas.slice(0, 4).map((a, i) => ({ id: `t${i + 1}`, title: a.title, gist: a.text }));

  if (lang === "te") {
    const pack: Record<string, string> = {
      "you.portrait.title": story.you.portrait.title,
      "you.portrait.p0": story.you.portrait.paragraphs[0] ?? "",
      "you.portrait.p1": story.you.portrait.paragraphs[1] ?? "",
    };
    for (const a of story.you.areas) { pack[`you.${a.id}.title`] = a.title; pack[`you.${a.id}.text`] = a.text; }
    for (const p of story.past.phases) { pack[`past.${p.id}.title`] = p.title; pack[`past.${p.id}.felt`] = p.felt; pack[`past.${p.id}.left`] = p.left; }
    pack["forecast.now.title"] = story.forecast.now.title;
    pack["forecast.now.text"] = story.forecast.now.text;
    pack["forecast.next.title"] = story.forecast.next.title;
    pack["forecast.next.text"] = story.forecast.next.text;
    for (const a of story.forecast.areas) {
      pack[`forecast.${a.id}.title`] = a.title;
      pack[`forecast.${a.id}.text`] = a.text;
      pack[`forecast.${a.id}.action`] = a.action;
      pack[`forecast.${a.id}.practice`] = a.practice;
    }
    const polished = await generate("story_te_polish", writer("te", "Telugu editing of the finished reading", "Rewrite every given field in natural spoken Andhra Telugu. Keep the same meaning, ids and sentence count where you can. Do not translate English word for word. Do not add Tamil, Latin or bookish words. Keep మీరు/-ండి. Return JSON with the same keys."), JSON.stringify({ fields: pack }), obj(Object.fromEntries(Object.keys(pack).map((k) => [k, str]))), 9000);
    if (polished) {
      const next = { ...pack };
      let ok = true;
      for (const k of Object.keys(pack)) {
        const v = String(polished[k] ?? "").trim();
        if (!v) { ok = false; break; }
        next[k] = v;
      }
      if (ok) {
        const trial: Story = {
          ...story,
          you: {
            portrait: { title: next["you.portrait.title"], paragraphs: [next["you.portrait.p0"], next["you.portrait.p1"]].filter(Boolean) },
            areas: story.you.areas.map((a) => ({ ...a, title: next[`you.${a.id}.title`], text: next[`you.${a.id}.text`] })),
          },
          past: { phases: story.past.phases.map((p) => ({ ...p, title: next[`past.${p.id}.title`], felt: next[`past.${p.id}.felt`], left: next[`past.${p.id}.left`] })) },
          forecast: {
            now: { ...story.forecast.now, title: next["forecast.now.title"], text: next["forecast.now.text"] },
            next: { ...story.forecast.next, title: next["forecast.next.title"], text: next["forecast.next.text"] },
            areas: story.forecast.areas.map((a) => ({ ...a, title: next[`forecast.${a.id}.title`], text: next[`forecast.${a.id}.text`], action: next[`forecast.${a.id}.action`], practice: next[`forecast.${a.id}.practice`] })),
          },
        };
        if (!storyChecks(trial).length) {
          story = trial;
          story.themes = story.you.areas.slice(0, 4).map((a, i) => ({ id: `t${i + 1}`, title: a.title, gist: a.text }));
        }
      }
    }
  }

  const flags = storyChecks(story);
  if (!storyReady(story, lang)) return fail("story_incomplete", undefined, flags, story);
  if (flags.length) return fail("checks_failed", flags[0]?.at, flags, story);
  return { story, fail: null };
}

type Row = { id: string; profile_id: string; locale: StoryLocale; status: string; content: Record<string, unknown> | null; birth_input_id: string | null; updated_at: string; is_child?: boolean | null };

function reviewedStory(raw: unknown, locale: string): Story | null {
  const story = raw as Story;
  if (!storyReady(story, locale) || storyChecks(story).length) return null;
  return story;
}

export async function writeStory(admin: SupabaseClient, readingIds: string[], opts: { dryRun?: boolean; now?: string; preview?: unknown; englishPreview?: unknown } = {}) {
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
    const english = opts.englishPreview ? reviewedStory(opts.englishPreview, "en") : preview.map((p, i) => rows[i].locale === "en" ? reviewedStory(p, "en") : null).find(Boolean) ?? null;
    for (let i = 0; i < rows.length; i++) {
      const story = reviewedStory(preview[i], rows[i].locale);
      let fail: StoryFail | null = story ? null : { error: "preview_rejected" };
      if (story && rows[i].locale === "te" && english) {
        const drift = meaningDrift(english, story);
        if (drift.length) fail = { error: "meaning_mismatch", at: drift[0]?.at, flags: drift };
      }
      results.push({ r: rows[i], story, fail, cost: 0, calls: 0 });
    }
  } else {
    const c = await chartForReading(admin, rows[0].birth_input_id!);
    if (!c) return { ok: false, error: "no_birth_input" };
    const ordered = [...rows].sort((a, b) => (a.locale === "en" ? 0 : 1) - (b.locale === "en" ? 0 : 1));
    let english: Story | null = opts.englishPreview ? reviewedStory(opts.englishPreview, "en") : null;
    for (const r of ordered) {
      const tot = { cost: 0, calls: 0 };
      const ctx: Ctx = { admin, profileId: r.profile_id, readingId: r.id, L: r.locale, tot, ids: [] };
      const made = await composeStoryResult(c, r.locale, async (name, system, payload, schema, limit) =>
        (await call({ ...ctx, ids: [] }, system, payload, name, schema, limit, "medium", { guard: false })).out
      , nowMs, r.locale === "en" ? undefined : english ? meaningPayload(english) : undefined);
      if (r.locale === "en" && made.story) english = made.story;
      results.push({ r, story: made.story, fail: made.fail, cost: tot.cost, calls: tot.calls });
    }
    const en = results.find((x) => x.r.locale === "en")?.story ?? english;
    const te = results.find((x) => x.r.locale === "te")?.story;
    if (en && te) {
      const drift = meaningDrift(en, te);
      if (drift.length) {
        const hit = results.find((x) => x.r.locale === "te");
        if (hit) hit.fail = { error: "meaning_mismatch", at: drift[0]?.at, flags: drift };
      }
    }
    results.sort((a, b) => readingIds.indexOf(a.r.id) - readingIds.indexOf(b.r.id));
  }
  const summary = {
    total_ms: Date.now() - t0,
    locales: results.map((x) => x.r.locale),
    failures: results.filter((x) => x.fail).map((x) => ({ locale: x.r.locale, ...x.fail })),
  };
  if (opts.dryRun) return { ok: results.every((x) => x.story && !x.fail), dry_run: true, ...summary, preview: results.map((x) => x.story), flags: results.map((x) => x.fail?.flags ?? []) };
  if (results.some((x) => !x.story || x.fail)) return { ok: false, error: "generate_failed", ...summary, preview: results.map((x) => x.story) };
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
