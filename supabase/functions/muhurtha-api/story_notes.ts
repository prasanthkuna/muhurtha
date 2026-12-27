/**
 * Chart-supported interpretation facts for the trial story reading.
 * Code chooses natal promise, dasha activation and period boundaries.
 * The writer receives structured facts and established interpretations, then writes.
 * No planet names or house numbers leave this file.
 */
import { PROMISE } from "./guide_text.ts";
import {
  activation, areaPromises, type Chart, type P, YR,
} from "./vedic_core.ts";

const DAY = 86400000;
const YEAR = 365 * DAY;

export type LifeCat = {
  id: string;
  title: string;
  houses: number[];
  primary: number;
};

export const ADULT_CATS: LifeCat[] = [
  { id: "ycareer", title: "work", houses: [10, 6], primary: 10 },
  { id: "ymoney", title: "money", houses: [2, 11, 8], primary: 2 },
  { id: "ybond", title: "close relationships", houses: [7], primary: 7 },
  { id: "yfamily", title: "family and home", houses: [4, 2], primary: 4 },
  { id: "ychild", title: "children", houses: [5], primary: 5 },
  { id: "ylearn", title: "learning", houses: [9, 5], primary: 9 },
  { id: "ytravel", title: "travel and distance", houses: [12, 9, 3], primary: 12 },
];

const AREA_PLAIN = [
  "how they come across and recover after a setback",
  "savings, speech and family money",
  "courage, siblings and acting on their own",
  "home, property and peace of mind",
  "children, caregiving and creative responsibility",
  "daily work, routines and ordinary problems",
  "partnership and one-to-one agreements",
  "sudden change and money held with others",
  "teachers, longer study and longer journeys",
  "profession, responsibility and public work",
  "income, friends and gains through people",
  "rest, spending and time away from the usual round",
];

const WORK_KIND: Record<number, string> = {
  1: "work that stands on their own name and initiative",
  2: "work tied to speech, careful money handling, or a family livelihood",
  3: "work that uses writing, selling, courage or short travel",
  4: "work tied to home, property, vehicles or looking after people",
  5: "work where learning, teaching or making something original is itself the point",
  6: "work that solves daily problems, serves others or handles practical rivals",
  7: "work done with clients, partners and one-to-one agreements",
  8: "work that handles research, other people's resources or sudden change",
  9: "work guided by teaching, ethics, long study or longer journeys",
  10: "public, responsible work that is judged in the open",
  11: "work that grows through networks, groups and steady gains",
  12: "work done behind the scenes, in institutions, or far from the usual place",
};

const WORK_CRAFT: Record<string, string> = {
  Sun: "roles where responsibility and a visible name sit together",
  Moon: "roles that need care for people and a settled daily rhythm",
  Mars: "roles that need drive, tools, land or direct problem-solving",
  Mercury: "roles that need analysis, trade, writing or explaining a difficult subject",
  Jupiter: "roles that need teaching, counsel, ethics or guiding others",
  Venus: "roles that need taste, people skills, design or comfortable dealings",
  Saturn: "roles built slowly through duty, systems and lasting craft",
  Rahu: "roles on unusual or foreign paths, with a hunger to rise",
  Ketu: "roles done for the work itself, often quietly or in research",
};

const LEARN_STYLE: Record<string, string> = {
  Sun: "study that asks them to take a lead and stand by their own understanding",
  Moon: "study that settles better with a calm rhythm and patient repetition",
  Mars: "study that moves when they practise, compete or solve a hard problem",
  Mercury: "study that uses analysis, language, trade or clear explanation",
  Jupiter: "study guided by a teacher, ethics or a longer course of learning",
  Venus: "study that uses taste, design, people skills or careful presentation",
  Saturn: "study built slowly through duty, method and repeated practice",
  Rahu: "study on an unusual path, with a hunger to master something new",
  Ketu: "study done quietly, often for its own sake rather than display",
};

const LORD_NATURE: Record<P, string> = {
  Sun: "visibility, authority and standing by one's own name",
  Moon: "mood, care and the need for a settled daily rhythm",
  Mars: "push, courage and problems that ask to be faced directly",
  Mercury: "study, speech, trade, writing and practical decisions",
  Jupiter: "guidance, learning, ethics and longer plans",
  Venus: "company, comfort, agreements and the feel of ordinary days",
  Saturn: "duty, patience, slower results and lasting responsibility",
  Rahu: "ambition, unusual openings and less patience for the familiar",
  Ketu: "letting go, finishing old threads and quieter inward work",
};

const LORD_HELP: Record<P, string> = {
  Sun: "finish one visible piece of work properly and let the right person see it",
  Moon: "protect one settled evening and speak plainly about what the household needs",
  Mars: "pick the practical problem already in front of you and take its next direct step",
  Mercury: "write the next practical step and tell the person who needs the update",
  Jupiter: "ask one trusted teacher or elder for a straight view, then take the next study step",
  Venus: "have one clear, calm conversation with the person you share decisions with",
  Saturn: "choose one duty, finish it properly, and do not add another until it is done",
  Rahu: "test one new opening in a small way before you commit the whole plan",
  Ketu: "close one unfinished thread and leave room for rest before starting another",
};

const CAT_HELP: Record<string, string> = {
  ycareer: "take the next useful work step that belongs to this stretch, then show it to the person who needs it",
  ymoney: "sit with earning, savings and dues as separate lines, and settle the first due that belongs to this stretch",
  ybond: "say one plain thing to the person you share decisions with, without guessing their feelings",
  yfamily: "protect one ordinary evening at home and deal with the household matter that is actually pending",
  ychild: "give one sitting to the care, teaching or creative responsibility already in your hands",
  ylearn: "ask for one clear piece of guidance, then give the study in front of you a real sitting",
  ytravel: "before a longer plan or time away, check the cost and leave room for rest",
};

const CHILD_AREA = [
  "how they came across at home and school",
  "family talk, meals and small things kept or shared",
  "courage with siblings, classmates and first tries",
  "home, care and whether evenings felt settled",
  "play, schoolwork and things they liked to make",
  "daily care, school routines and small problems to sort",
  "close playmates and learning whom they could trust",
  "sudden changes at home and how quickly they settled again",
  "teachers, elders and the stories that guided them",
  "standing with teachers and the wish to do well",
  "friends, groups and small wishes",
  "rest, quiet time and spending on small hopes",
];

const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))];
const ageAt = (birth: number, t: number) => Math.max(0, Math.floor((t - birth) / YR));

function occupants(c: Chart, h: number) {
  return (Object.values(c.planets) as Chart["planets"][P][]).filter((x) => x.house === h);
}

function stripHealth(text: string) {
  return text.split(/(?<=\.)\s+/).filter((s) => !/\b(health|illness|disease)\b/i.test(s)).join(" ").trim();
}

function promiseText(c: Chart, h: number) {
  const strength = areaPromises(c).find((x) => x.h === h)?.strength ?? "mixed";
  let text = stripHealth(PROMISE[strength][h - 1]?.en ?? "");
  if (h === 8) text = text.replace(/\s*Joint money grows\.?/i, " Shared money still needs clear terms.");
  if (h === 5) {
    text = text
      .replace(/Learning and creative work come naturally\.\s*/i, "Care for younger people and creative responsibility come more readily. ")
      .replace(/Ideas come easily, but finishing them needs structure\.\s*/i, "Care, teaching or creative responsibility needs a clear method. ")
      .replace(/Study and creative work ask for patience\.\s*/i, "Care and creative responsibility ask for patience. ");
  }
  if (h === 12) {
    text = text
      .replace(/Rest and distance restore you\.\s*/i, "Time away and quieter stretches restore them. ")
      .replace(/Spending and rest need a balance\.\s*/i, "Journeys and time away need a balance of cost and rest. ")
      .replace(/Money leaks out easily on spending\.\s*/i, "On journeys and time away, spending can run ahead of the plan. ");
  }
  return text.trim();
}

function areaName(h: number, child: boolean) {
  return child ? CHILD_AREA[h - 1] : AREA_PLAIN[h - 1];
}

function lordRoute(c: Chart, h: number, child: boolean) {
  const lord = c.planets[c.lords[h]];
  if (!lord || lord.house === h) return "";
  return `${areaName(h, child)} often comes through ${areaName(lord.house, child)}`;
}

function strengthOf(c: Chart, h: number) {
  return areaPromises(c).find((x) => x.h === h)?.strength ?? "mixed";
}

export function categoryStrength(c: Chart, cat: LifeCat) {
  const primary = strengthOf(c, cat.primary);
  const others = cat.houses.filter((h) => h !== cat.primary).map((h) => strengthOf(c, h));
  if (primary === "weak") return "weak";
  if (primary === "mixed") return "mixed";
  if (others.includes("weak") || others.includes("mixed")) return "mixed";
  return "strong";
}

function dignityLine(d: string) {
  if (["exalted", "moolatrikona", "own"].includes(d)) return "this comes more naturally and sits closer to hand";
  if (d === "friendly") return "this sits fairly comfortably, without much extra strain";
  if (d === "enemy" || d === "debilitated") return "this asks for more patience, and ease comes later";
  return "this runs in an even way, neither easy nor especially hard";
}

export function portraitNotes(c: Chart): string[] {
  const notes = [
    promiseText(c, 1) || "confidence comes in waves, and steadiness returns after a knock",
    "the portrait is temperament and recovery, distinct from the work card",
  ];
  const moon = c.planets.Moon;
  if (moon) notes.push(`the inner mood leans on ${AREA_PLAIN[moon.house - 1]}`);
  const lagnaLord = c.planets[c.lords[1]];
  if (lagnaLord && lagnaLord.house !== 1) notes.push(`how they come across is coloured by ${AREA_PLAIN[lagnaLord.house - 1]}`);
  if (lagnaLord) notes.push(dignityLine(lagnaLord.dignity));
  for (const occ of occupants(c, 1).slice(0, 2)) {
    notes.push(`their presence carries ${LORD_NATURE[occ.p]}`);
    notes.push(dignityLine(occ.dignity));
  }
  notes.push(strengthOf(c, 1) === "weak"
    ? "confidence is built slowly, by practice, rather than arriving all at once"
    : "under pressure they can go quiet or hold back before they steady again");
  return uniq(notes).slice(0, 7);
}

export function careerNotes(c: Chart): string[] {
  const lordH = c.planets[c.lords[10]]?.house ?? 10;
  const notes = [
    `the chart favours ${WORK_KIND[lordH] ?? WORK_KIND[10]}`,
    promiseText(c, 10),
    promiseText(c, 6),
    lordRoute(c, 10, false),
  ];
  const crafts = uniq([
    ...occupants(c, 10).map((x) => WORK_CRAFT[x.p]),
    WORK_CRAFT[c.lords[10]],
    c.d10 ? WORK_CRAFT[c.d10.lord10] : "",
  ]);
  if (crafts[0]) notes.push(`a fitting craft is ${crafts[0]}`);
  if (crafts[1] && crafts[1] !== crafts[0]) notes.push(`another fitting craft is ${crafts[1]}`);
  const tenth = strengthOf(c, 10);
  if (tenth === "weak") notes.push("recognition at work comes later, through persistence, and then it stays");
  else if (tenth === "strong") notes.push("what they build at work is easier for others to notice");
  else notes.push("work moves in steps, with stretches of waiting between them");
  notes.push("name the kinds of work this chart supports");
  return uniq(notes).slice(0, 8);
}

export function moneyNotes(c: Chart): string[] {
  const notes = [
    promiseText(c, 2),
    promiseText(c, 11),
    lordRoute(c, 2, false),
    lordRoute(c, 11, false),
    "keep earning, savings and obligations as separate points in the reading",
  ];
  const shared = strengthOf(c, 8);
  if (shared === "strong") notes.push("money held with others can grow, but only with clear terms");
  else if (shared === "weak") notes.push("sudden turns hit harder without a cushion, so some savings need to stay aside");
  else notes.push("shared money needs clear terms; do not promise that joint money will grow");
  return uniq(notes).slice(0, 7);
}

export function bondNotes(c: Chart): string[] {
  return uniq([
    promiseText(c, 7),
    lordRoute(c, 7, false),
    "read only this person; never invent a partner's feelings or a marriage event",
    strengthOf(c, 7) === "weak"
      ? "trust in close bonds builds slowly and needs clear words"
      : "close bonds hold better when talk stays plain",
  ]).slice(0, 6);
}

export function familyNotes(c: Chart): string[] {
  const home = strengthOf(c, 4);
  return uniq([
    promiseText(c, 4),
    "family money and speech at home are background, not the whole of this card",
    promiseText(c, 2),
    lordRoute(c, 4, false),
    occupants(c, 4)[0] ? `home life is coloured by ${LORD_NATURE[occupants(c, 4)[0].p]}` : "",
    home === "weak"
      ? "peace at home needs conscious work and small regular fixes"
      : home === "mixed"
      ? "home gives both comfort and pressure, so peace there takes some work"
      : "home is a real anchor, though evenings still need protecting",
  ]).slice(0, 7);
}

export function childNotes(c: Chart): string[] {
  return uniq([
    "this card is about children, caregiving, teaching younger people, or creative responsibility",
    promiseText(c, 5),
    lordRoute(c, 5, false),
    occupants(c, 5)[0] ? `this part of life is coloured by ${LORD_NATURE[occupants(c, 5)[0].p]}` : "",
    "speak of children, caregiving or creative responsibility without fertility claims or invented births",
    strengthOf(c, 5) === "weak"
      ? "this part of life asks for patience and a clear method"
      : strengthOf(c, 5) === "mixed"
      ? "care and creative responsibility come with both ease and a need for method"
      : "care for younger people and creative responsibility come more readily here",
  ]).slice(0, 7);
}

export function learnNotes(c: Chart): string[] {
  return uniq([
    "this card is about learning, teachers and longer study, not a repeat of the children card",
    promiseText(c, 9),
    strengthOf(c, 5) === "mixed"
      ? "study still needs a simple routine if ideas are to be finished"
      : promiseText(c, 5),
    lordRoute(c, 9, false),
    LEARN_STYLE[c.lords[9]] ? `learning is helped by ${LEARN_STYLE[c.lords[9]]}` : "",
    LEARN_STYLE[c.lords[5]] ? `practice is helped by ${LEARN_STYLE[c.lords[5]]}` : "",
    strengthOf(c, 9) === "weak"
      ? "beliefs get tested before they settle, and their own experience becomes the guide"
      : "the right teacher or longer study makes a clear difference",
  ]).slice(0, 7);
}

export function travelNotes(c: Chart): string[] {
  const far = strengthOf(c, 12);
  return uniq([
    "this card is about journeys, distance, retreat and time away from the usual round",
    promiseText(c, 9),
    promiseText(c, 12),
    lordRoute(c, 12, false),
    lordRoute(c, 9, false),
    "never promise relocation; speak of distance, retreat, rest and the cost of being away",
    far === "weak"
      ? "time away asks for protected rest, and spending can run ahead of the plan"
      : far === "mixed"
      ? "time away can restore them if cost and rest stay in balance"
      : "time away and quieter stretches restore them",
  ]).slice(0, 7);
}

const CAT_NOTES: Record<string, (c: Chart) => string[]> = {
  ycareer: careerNotes, ymoney: moneyNotes, ybond: bondNotes, yfamily: familyNotes,
  ychild: childNotes, ylearn: learnNotes, ytravel: travelNotes,
};

export function youCategoryNotes(c: Chart, id: string) {
  return (CAT_NOTES[id] ?? portraitNotes)(c);
}

function rankPeriodHouses(c: Chart, md: P, ad: P, age: number, n: number) {
  const prom = areaPromises(c);
  const wS = activation(c, ad), wM = md === ad ? {} as Record<number, number> : activation(c, md);
  const youngGate = (h: number) => {
    if (age < 5) return [4, 12, 1, 2, 5].includes(h) ? 1.6 : [9, 10, 7, 8, 11].includes(h) ? 0.25 : 0.7;
    if (age < 12) return [4, 5, 3, 6, 1].includes(h) ? 1.3 : [7, 8, 10, 11].includes(h) ? 0.3 : 0.8;
    if (age < 16) return [7, 8, 10, 11].includes(h) ? 0.3 : age < 18 && h === 5 ? 0.6 : 1;
    return 1;
  };
  const cand: { h: number; w: number }[] = [];
  for (let h = 1; h <= 12; h++) {
    const w = (wS[h] ?? 0) + 0.5 * (wM[h] ?? 0);
    if (!w) continue;
    cand.push({ h, w: w * (1 + 0.25 * Math.abs(prom[h - 1].score)) * youngGate(h) });
  }
  return cand.sort((a, b) => b.w - a.w || a.h - b.h).slice(0, n).map((x) => x.h);
}

function houseTone(c: Chart, h: number) {
  const s = strengthOf(c, h);
  return s === "strong" ? "support" : s === "weak" ? "challenge" : "mixed";
}

function lordHouses(c: Chart, lord: P, child: boolean) {
  const x = c.planets[lord];
  const houses = uniq([
    String(x.house),
    ...x.rules.map(String),
    ...x.aspects.slice(0, 3).map(String),
  ]).map(Number).filter((h) => h >= 1 && h <= 12);
  return houses.slice(0, 4).map((h) => areaName(h, child));
}

export type PeriodSpan = { md: P; ad: P; s: number; e: number };

export type PeriodRead = {
  houses: number[];
  areas: string[];
  notes: string[];
  facts: {
    longer_chapter: string;
    sub_period: string;
    md_areas: string[];
    ad_areas: string[];
    activated: { area: string; natal: string; tone: string }[];
    interaction: string;
    change: string;
    inner_shifts: string[];
    advice: string;
  };
};

function spanLine(c: Chart, span: PeriodSpan, age: number) {
  const child = age < 16;
  const houses = rankPeriodHouses(c, span.md, span.ad, age, 2).map((h) => areaName(h, child));
  return `${LORD_NATURE[span.ad]} brought ${houses.join(" and ")} forward`;
}

export function periodAdvice(c: Chart, md: P | undefined, ad: P | undefined, age: number, catId?: string) {
  if (catId && CAT_HELP[catId] && age >= 18) {
    const lordBit = ad ? LORD_HELP[ad] : "";
    return uniq([CAT_HELP[catId], lordBit]).join(". ");
  }
  if (ad) return LORD_HELP[ad];
  if (md) return LORD_HELP[md];
  return CAT_HELP.yfamily;
}

export function periodNotes(
  c: Chart,
  md: P | undefined,
  ad: P | undefined,
  age: number,
  prev?: { md?: P; ad?: P; age: number },
  spans?: PeriodSpan[],
): PeriodRead {
  const child = age < 16;
  const houses = md && ad ? rankPeriodHouses(c, md, ad, age, 3) : [4, 5, 1];
  const names = houses.map((h) => areaName(h, child));
  const activated = houses.map((h) => ({
    area: areaName(h, child),
    natal: child ? areaName(h, true) : promiseText(c, h),
    tone: houseTone(c, h),
  }));
  const mdNature = md ? LORD_NATURE[md] : "ordinary life";
  const adNature = ad ? LORD_NATURE[ad] : mdNature;
  const mdAreas = md ? lordHouses(c, md, child) : names;
  const adAreas = ad ? lordHouses(c, ad, child) : names;
  const interaction = md && ad && md !== ad
    ? `the longer chapter is ${mdNature}; this inner stretch colours it with ${adNature}`
    : `this stretch is coloured throughout by ${adNature}`;
  let change = "";
  if (prev?.md && prev.ad && md && ad) {
    const before = rankPeriodHouses(c, prev.md, prev.ad, prev.age, 2).map((h) => areaName(h, prev.age < 16));
    const sameMd = prev.md === md;
    change = sameMd
      ? `the longer chapter stays ${LORD_NATURE[md]}; the inner emphasis moves from ${LORD_NATURE[prev.ad]} toward ${adNature}, and from ${before.join(" and ")} toward ${names[0]}`
      : `the longer chapter itself changes from ${LORD_NATURE[prev.md]} to ${mdNature}, and the inner emphasis moves toward ${names[0]}`;
  } else if (age >= 16) {
    change = "compare this stretch with the years just before it, not with childhood";
  } else {
    change = "this is an early stretch, so stay with home, care, play and school rather than adult work";
  }
  const inner = (spans ?? []).filter((s) => s.e - s.s >= 80 * DAY).map((s) => spanLine(c, s, age));
  const notes = [
    interaction,
    `this stretch puts ${names.slice(0, 2).join(" and ")} in front`,
    ...activated.map((a) => `${a.area}: natal reading is ${a.tone}; ${a.natal}`),
    `the main-period lord works through ${mdAreas.slice(0, 3).join(", ")}`,
    `the sub-period lord works through ${adAreas.slice(0, 3).join(", ")}`,
    change,
  ];
  if (inner.length > 1) notes.push(`inside this band the emphasis moved: ${inner.join("; ")}`);
  if (child) notes.push("stay with home, school, play and care; do not claim sleep, homework marks or private habits the chart cannot know");
  for (const h of houses.slice(0, 2)) notes.push(lordRoute(c, h, child));
  const advice = periodAdvice(c, md, ad, age);
  return {
    houses,
    areas: names,
    notes: uniq(notes).slice(0, 12),
    facts: {
      longer_chapter: mdNature,
      sub_period: adNature,
      md_areas: mdAreas,
      ad_areas: adAreas,
      activated,
      interaction,
      change,
      inner_shifts: inner,
      advice,
    },
  };
}

export function helpFromPeriod(c: Chart, md: P | undefined, ad: P | undefined, age: number, catId?: string) {
  return periodAdvice(c, md, ad, age, catId);
}

export function categoryPeriodNotes(c: Chart, cat: LifeCat, md: P | undefined, ad: P | undefined, age: number, prev?: { md?: P; ad?: P; age: number }) {
  const natal = youCategoryNotes(c, cat.id).filter((n) => !/^(this card is|name the kinds|keep earning|speak of children|never promise|read only|family money)/i.test(n));
  const read = periodNotes(c, md, ad, age, prev);
  const touched = cat.houses.filter((h) => read.houses.includes(h) || (ad && (c.planets[ad].house === h || c.planets[ad].rules.includes(h) || c.planets[ad].aspects.includes(h))));
  const periodBit = touched.length
    ? `in this stretch, ${cat.title} is touched through ${touched.map((h) => areaName(h, false)).join(" and ")}`
    : `in this stretch, ${cat.title} stays in the background of ${read.areas[0] ?? "ordinary life"}`;
  return uniq([
    periodBit,
    read.facts.interaction,
    read.facts.change,
    ...natal.slice(0, 3),
    ...touched.slice(0, 2).map((h) => promiseText(c, h)),
    `advice for this card: ${periodAdvice(c, md, ad, age, cat.id)}`,
  ]).slice(0, 8);
}

export type AdSpan = { md: P; ad: P; s: number; e: number };

export function antardashas(c: Chart): AdSpan[] {
  return c.mds.flatMap((m) => m.ads.map((ad) => ({ md: m.lord, ad: ad.lord, s: ad.s, e: ad.e })))
    .sort((a, b) => a.s - b.s);
}

export function currentAd(c: Chart, nowMs: number) {
  return antardashas(c).find((a) => a.s <= nowMs && nowMs < a.e) ?? null;
}

export function previousAd(c: Chart, nowMs: number) {
  const ads = antardashas(c);
  const i = ads.findIndex((a) => a.s <= nowMs && nowMs < a.e);
  return i > 0 ? ads[i - 1] : null;
}

export function nextAd(c: Chart, nowMs: number) {
  return antardashas(c).find((a) => a.s >= nowMs - DAY && a.s > nowMs) ?? antardashas(c).find((a) => a.s > nowMs) ?? null;
}

export type PhaseDraft = {
  id: string; start: number; end: number; age: number; ageEnd: number;
  md?: P; ad?: P; child: boolean; spans: PeriodSpan[];
};

function draftFromSpan(c: Chart, s: number, e: number, md?: P, ad?: P, spans: PeriodSpan[] = []): PhaseDraft {
  const age = ageAt(c.birth, s), ageEnd = Math.max(age, ageAt(c.birth, e - DAY));
  const tag = ad ? `_${ad.toLowerCase()}` : "";
  return { id: `p${new Date(s).getUTCFullYear()}_${age}${tag}`, start: s, end: e, age, ageEnd, md, ad, child: ageEnd < 16, spans };
}

function overlappingAds(c: Chart, s: number, e: number): PeriodSpan[] {
  return antardashas(c)
    .map((a) => ({ md: a.md, ad: a.ad, s: Math.max(a.s, s), e: Math.min(a.e, e) }))
    .filter((a) => a.e - a.s >= 40 * DAY);
}

export function pastAdPhases(c: Chart, nowMs: number, datesExact: boolean): PhaseDraft[] {
  if (!datesExact) {
    const bands: [number, number][] = [[0, 5], [5, 12], [12, 18], [18, 25], [25, 40], [40, 60], [60, 100]];
    return bands.flatMap(([a0, a1]) => {
      const s = c.birth + a0 * YR, e = Math.min(c.birth + a1 * YR, nowMs);
      if (e - s < 120 * DAY) return [];
      return [draftFromSpan(c, s, e, undefined, undefined, overlappingAds(c, s, e))];
    }).reverse();
  }
  const ads = antardashas(c)
    .map((a) => ({ ...a, s: Math.max(a.s, c.birth), e: Math.min(a.e, nowMs) }))
    .filter((a) => a.e - a.s >= 80 * DAY);
  const childBands: [number, number][] = [[0, 5], [5, 12], [12, 16]];
  const child: PhaseDraft[] = [];
  for (const [a0, a1] of childBands) {
    const s = c.birth + a0 * YR, e = Math.min(c.birth + a1 * YR, nowMs);
    if (e - s < 120 * DAY) continue;
    const spans = overlappingAds(c, s, e);
    const mid = (s + e) / 2;
    const hit = spans.find((a) => a.s <= mid && mid < a.e) ?? spans[0];
    child.push(draftFromSpan(c, s, e, hit?.md, hit?.ad, spans));
  }
  const adultStart = c.birth + 16 * YR;
  const adult = ads
    .filter((a) => ageAt(c.birth, a.e - DAY) >= 16)
    .map((a) => {
      const s = Math.max(a.s, adultStart);
      return draftFromSpan(c, s, a.e, a.md, a.ad, [{ md: a.md, ad: a.ad, s, e: a.e }]);
    })
    .filter((p) => p.end - p.start >= 80 * DAY)
    .sort((a, b) => a.start - b.start);
  const recentCut = nowMs - 12 * YEAR;
  const recent = adult.filter((p) => p.end >= recentCut);
  const older = adult.filter((p) => p.end < recentCut);
  const groupedOlder: PhaseDraft[] = [];
  const keepOlderWhole = child.length + recent.length + older.length <= 16;
  if (keepOlderWhole) groupedOlder.push(...older);
  else if (older.length) {
    let chunk: PhaseDraft[] = [];
    const flush = () => {
      if (!chunk.length) return;
      const first = chunk[0], last = chunk[chunk.length - 1];
      const spans = chunk.flatMap((p) => p.spans);
      groupedOlder.push({
        ...first,
        end: last.end,
        ageEnd: last.ageEnd,
        id: first.id,
        spans,
      });
      chunk = [];
    };
    for (const p of older) {
      if (chunk.length && (p.md !== chunk[0].md || lastEnd(chunk) + 2 * DAY < p.start)) flush();
      chunk.push(p);
    }
    flush();
  }
  const all = [...recent, ...groupedOlder, ...child].sort((a, b) => a.start - b.start);
  const filled: PhaseDraft[] = [];
  for (const p of all) {
    const prev = filled[filled.length - 1];
    if (prev && p.start > prev.end + DAY) prev.end = p.start;
    filled.push({ ...p });
  }
  if (filled.length) {
    filled[0].start = Math.min(filled[0].start, c.birth);
    filled[filled.length - 1].end = Math.max(filled[filled.length - 1].end, nowMs);
  }
  return filled.sort((a, b) => b.end - a.end);
}

function lastEnd(chunk: PhaseDraft[]) {
  return chunk[chunk.length - 1]?.end ?? 0;
}

export function pastTimelineGaps(phases: { start: number; end: number }[], birth: number, nowMs: number) {
  const chrono = [...phases].sort((a, b) => a.start - b.start);
  const gaps: { after: number; before: number }[] = [];
  if (!chrono.length) return [{ after: birth, before: nowMs }];
  if (chrono[0].start > birth + 2 * DAY) gaps.push({ after: birth, before: chrono[0].start });
  for (let i = 0; i < chrono.length - 1; i++) {
    if (chrono[i + 1].start > chrono[i].end + 2 * DAY) gaps.push({ after: chrono[i].end, before: chrono[i + 1].start });
  }
  if (chrono[chrono.length - 1].end < nowMs - 2 * DAY) gaps.push({ after: chrono[chrono.length - 1].end, before: nowMs });
  return gaps;
}

export function comingAdWindows(c: Chart, nowMs: number, datesExact: boolean) {
  const horizon = nowMs + 400 * DAY;
  if (!datesExact) {
    const a = nowMs + 122 * DAY, b = nowMs + 243 * DAY;
    return {
      now: { s: nowMs, e: a, md: undefined as P | undefined, ad: undefined as P | undefined, change: false },
      next: { s: a, e: b, md: undefined as P | undefined, ad: undefined as P | undefined, change: false },
      slots: [
        { s: nowMs, e: a, md: undefined as P | undefined, ad: undefined as P | undefined, inner: false },
        { s: a, e: b, md: undefined as P | undefined, ad: undefined as P | undefined, inner: false },
        { s: b, e: nowMs + 365 * DAY, md: undefined as P | undefined, ad: undefined as P | undefined, inner: false },
      ],
    };
  }
  const cur = currentAd(c, nowMs);
  const nxt = nextAd(c, nowMs);
  const now = {
    s: nowMs,
    e: cur ? cur.e : nowMs + 120 * DAY,
    md: cur?.md, ad: cur?.ad, change: false,
  };
  const next = nxt
    ? { s: nxt.s, e: nxt.e, md: nxt.md, ad: nxt.ad, change: true }
    : { s: now.e, e: Math.min(horizon, now.e + 120 * DAY), md: cur?.md, ad: cur?.ad, change: false };
  const slots: { s: number; e: number; md?: P; ad?: P; inner: boolean }[] = [];
  if (cur) {
    const remain = Math.min(cur.e, horizon) - nowMs;
    if (remain > 180 * DAY) {
      const mid = nowMs + Math.floor(remain / 2);
      slots.push({ s: nowMs, e: mid, md: cur.md, ad: cur.ad, inner: true });
      slots.push({ s: mid, e: Math.min(cur.e, horizon), md: cur.md, ad: cur.ad, inner: true });
    } else {
      slots.push({ s: Math.max(cur.s, nowMs), e: Math.min(cur.e, horizon), md: cur.md, ad: cur.ad, inner: false });
    }
  }
  if (nxt && nxt.s < horizon) {
    slots.push({ s: nxt.s, e: Math.min(nxt.e, horizon), md: nxt.md, ad: nxt.ad, inner: false });
  }
  if (slots.length < 2 && nxt) slots.push({ s: nxt.s, e: Math.min(nxt.e, nxt.s + 180 * DAY), md: nxt.md, ad: nxt.ad, inner: false });
  return { now, next, slots: slots.slice(0, 3) };
}

export function comingYearCats(c: Chart, md: P | undefined, ad: P | undefined, age: number) {
  const ranked = md && ad ? rankPeriodHouses(c, md, ad, age, 8) : [10, 2, 4, 7, 5, 9, 12];
  const picked: LifeCat[] = [];
  for (const h of ranked) {
    const cat = ADULT_CATS.find((x) => x.houses.includes(h) && !picked.some((p) => p.id === x.id));
    if (cat) picked.push(cat);
    if (picked.length >= 3) break;
  }
  for (const cat of ADULT_CATS) {
    if (picked.length >= 3) break;
    if (!picked.some((p) => p.id === cat.id)) picked.push(cat);
  }
  return picked.slice(0, 3);
}
