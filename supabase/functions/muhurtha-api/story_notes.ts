/**
 * Chart-supported interpretation notes for the trial story reading.
 * Code chooses what to say from natal promise, dasha activation and period boundaries.
 * The writer only turns these notes into plain language. No planet names or house numbers leave this file.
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
};

export const ADULT_CATS: LifeCat[] = [
  { id: "ycareer", title: "work", houses: [10, 6] },
  { id: "ymoney", title: "money", houses: [2, 11, 8] },
  { id: "ybond", title: "close relationships", houses: [7] },
  { id: "yfamily", title: "family and home", houses: [4, 2] },
  { id: "ychild", title: "children", houses: [5] },
  { id: "ylearn", title: "learning", houses: [5, 9] },
  { id: "ytravel", title: "travel and distance", houses: [9, 12, 3] },
];

const AREA_PLAIN = [
  "how they come across and recover after a setback",
  "savings, speech and family money",
  "courage, siblings and acting on their own",
  "home, property and peace of mind",
  "children, study and creative work",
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

export function portraitNotes(c: Chart): string[] {
  const notes = [
    promiseText(c, 1) || "confidence comes in waves, and steadiness returns after a knock",
    "the portrait is about temperament and how they recover, not a repeat of the work card",
  ];
  const moon = c.planets.Moon;
  if (moon) notes.push(`the inner mood leans on ${AREA_PLAIN[moon.house - 1]}`);
  const lagnaLord = c.planets[c.lords[1]];
  if (lagnaLord && lagnaLord.house !== 1) notes.push(`how they come across is coloured by ${AREA_PLAIN[lagnaLord.house - 1]}`);
  for (const occ of occupants(c, 1).slice(0, 2)) {
    if (WORK_CRAFT[occ.p]) notes.push(`their presence carries ${WORK_CRAFT[occ.p]}`);
  }
  const challenge = areaPromises(c).find((x) => x.h === 1)?.strength === "weak"
    ? "confidence is built slowly, by practice, rather than arriving all at once"
    : "under pressure they can go quiet or hold back before they steady again";
  notes.push(challenge);
  return uniq(notes).slice(0, 6);
}

export function careerNotes(c: Chart): string[] {
  const lordH = c.planets[c.lords[10]]?.house ?? 10;
  const notes = [
    `the chart favours ${WORK_KIND[lordH] ?? WORK_KIND[10]}`,
    promiseText(c, 10),
    promiseText(c, 6),
  ];
  const crafts = uniq([
    ...occupants(c, 10).map((x) => WORK_CRAFT[x.p]),
    WORK_CRAFT[c.lords[10]],
    c.d10 ? WORK_CRAFT[c.d10.lord10] : "",
  ]);
  if (crafts[0]) notes.push(`another route is ${crafts[0]}`);
  if (crafts[1] && crafts[1] !== crafts[0]) notes.push(`working with people who can use that skill opens another route: ${crafts[1]}`);
  const tenth = areaPromises(c).find((x) => x.h === 10);
  if (tenth?.strength === "weak") notes.push("recognition at work comes later, through persistence, and then it stays");
  else if (tenth?.strength === "strong") notes.push("what they build at work is easier for others to notice");
  else notes.push("work moves in steps, with stretches of waiting between them");
  notes.push("name the kinds of work this chart supports, not a wish for credit");
  return uniq(notes).slice(0, 7);
}

export function moneyNotes(c: Chart): string[] {
  const notes = [
    promiseText(c, 2),
    promiseText(c, 11),
    lordRoute(c, 2, false),
    lordRoute(c, 11, false),
  ];
  const shared = areaPromises(c).find((x) => x.h === 8);
  if (shared?.strength === "strong") notes.push("money held with others can grow, but only with clear terms");
  else if (shared?.strength === "weak") notes.push("sudden turns hit harder without a cushion, so some savings need to stay aside");
  else notes.push("shared money needs clear terms; do not promise that joint money will grow");
  notes.push("keep earning, keeping and obligations as separate points");
  return uniq(notes).slice(0, 6);
}

export function bondNotes(c: Chart): string[] {
  return uniq([
    promiseText(c, 7),
    lordRoute(c, 7, false),
    "read only this person; never invent a partner's feelings or a marriage event",
    areaPromises(c).find((x) => x.h === 7)?.strength === "weak"
      ? "trust in close bonds builds slowly and needs clear words"
      : "close bonds hold better when talk stays plain",
  ]).slice(0, 6);
}

export function familyNotes(c: Chart): string[] {
  return uniq([
    promiseText(c, 4),
    promiseText(c, 2),
    lordRoute(c, 4, false),
    occupants(c, 4)[0] ? `home life is coloured by ${WORK_CRAFT[occupants(c, 4)[0].p] ?? "ordinary care"}` : "",
    areaPromises(c).find((x) => x.h === 4)?.strength === "weak"
      ? "peace at home needs conscious work and small regular fixes"
      : "home is a real anchor, though evenings still need protecting",
  ]).slice(0, 6);
}

export function childNotes(c: Chart): string[] {
  return uniq([
    promiseText(c, 5),
    lordRoute(c, 5, false),
    "speak of children, caregiving or creative responsibility without fertility claims or invented births",
    areaPromises(c).find((x) => x.h === 5)?.strength === "weak"
      ? "this part of life asks for patience and a clear method"
      : "ideas and care for younger people come more readily here",
  ]).slice(0, 5);
}

export function learnNotes(c: Chart): string[] {
  return uniq([
    promiseText(c, 5),
    promiseText(c, 9),
    lordRoute(c, 9, false),
    WORK_CRAFT[c.lords[5]] ? `study is helped by ${WORK_CRAFT[c.lords[5]]}` : "",
    areaPromises(c).find((x) => x.h === 9)?.strength === "weak"
      ? "beliefs get tested before they settle, and their own experience becomes the guide"
      : "the right teacher or longer study makes a clear difference",
  ]).slice(0, 6);
}

export function travelNotes(c: Chart): string[] {
  return uniq([
    promiseText(c, 12),
    promiseText(c, 9),
    lordRoute(c, 12, false),
    "never promise relocation; speak of distance, retreat, rest and spending",
    areaPromises(c).find((x) => x.h === 12)?.strength === "weak"
      ? "spending leaks easily, and rest has to be protected"
      : "time away and quieter stretches restore them",
  ]).slice(0, 6);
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
  const youngGate = (h: number) => age < 16 && [7, 8, 10, 11].includes(h) ? 0.3 : age < 18 && h === 5 ? 0.6 : 1;
  const cand: { h: number; w: number }[] = [];
  for (let h = 1; h <= 12; h++) {
    const w = (wS[h] ?? 0) + 0.5 * (wM[h] ?? 0);
    if (!w) continue;
    cand.push({ h, w: w * (1 + 0.25 * Math.abs(prom[h - 1].score)) * youngGate(h) });
  }
  return cand.sort((a, b) => b.w - a.w || a.h - b.h).slice(0, n).map((x) => x.h);
}

function houseTone(c: Chart, h: number) {
  const s = areaPromises(c).find((x) => x.h === h)?.strength ?? "mixed";
  return s === "strong" ? "support" : s === "weak" ? "challenge" : "mixed";
}

export function periodNotes(c: Chart, md: P | undefined, ad: P | undefined, age: number, prev?: { md?: P; ad?: P; age: number }) {
  const child = age < 16;
  const houses = md && ad ? rankPeriodHouses(c, md, ad, age, 3) : [4, 5, 1];
  const names = houses.map((h) => areaName(h, child));
  const support = houses.filter((h) => houseTone(c, h) === "support").map((h) => areaName(h, child));
  const challenge = houses.filter((h) => houseTone(c, h) !== "support").map((h) => areaName(h, child));
  const notes = [
    `this stretch puts ${names.slice(0, 2).join(" and ")} in front`,
    support.length ? `support shows more readily around ${support.join(" and ")}` : `help here is mixed, not a free run`,
    challenge.length ? `the harder side is ${challenge.join(" and ")}` : `even the easier side still asks for ordinary care`,
  ];
  if (prev?.md && prev.ad && md && ad) {
    const before = rankPeriodHouses(c, prev.md, prev.ad, prev.age, 2).map((h) => areaName(h, prev.age < 16));
    notes.push(`unlike the previous stretch, which leaned on ${before.join(" and ")}, this one changes the emphasis toward ${names[0]}`);
  } else if (age >= 16) {
    notes.push("compare this stretch with the years just before it, not with childhood");
  } else {
    notes.push("this is an early stretch, so compare it with home and care rather than adult work");
  }
  if (child) {
    notes.push("stay with home, school, play and care; do not claim sleep, homework marks or private habits the chart cannot know");
  }
  for (const h of houses.slice(0, 2)) {
    if (!child) notes.push(promiseText(c, h));
    notes.push(lordRoute(c, h, child));
  }
  return { houses, areas: names, notes: uniq(notes).slice(0, 8) };
}

export function helpFromPeriod(c: Chart, md: P | undefined, ad: P | undefined, age: number) {
  const houses = md && ad ? rankPeriodHouses(c, md, ad, age, 2) : [4];
  const h = houses[0] ?? 4;
  const help: Record<number, string> = {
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
    12: "guard rest on two nights this week and pause one unnecessary spend",
  };
  return help[h] ?? help[4];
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

type PhaseDraft = {
  id: string; start: number; end: number; age: number; ageEnd: number;
  md?: P; ad?: P; child: boolean;
};

function draftFromSpan(c: Chart, s: number, e: number, md?: P, ad?: P): PhaseDraft {
  const age = ageAt(c.birth, s), ageEnd = Math.max(age, ageAt(c.birth, e - DAY));
  const tag = ad ? `_${ad.toLowerCase()}` : "";
  return { id: `p${new Date(s).getUTCFullYear()}_${age}${tag}`, start: s, end: e, age, ageEnd, md, ad, child: ageEnd < 16 };
}

export function pastAdPhases(c: Chart, nowMs: number, datesExact: boolean): PhaseDraft[] {
  if (!datesExact) {
    const bands: [number, number][] = [[0, 5], [5, 12], [12, 18], [18, 25], [25, 40], [40, 60], [60, 100]];
    return bands.flatMap(([a0, a1]) => {
      const s = c.birth + a0 * YR, e = Math.min(c.birth + a1 * YR, nowMs);
      if (e - s < 120 * DAY) return [];
      return [draftFromSpan(c, s, e)];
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
    const mid = (s + e) / 2;
    const hit = ads.find((a) => a.s <= mid && mid < a.e) ?? ads.find((a) => a.e > s && a.s < e);
    child.push(draftFromSpan(c, s, e, hit?.md, hit?.ad));
  }
  const adult = ads
    .filter((a) => ageAt(c.birth, a.e - DAY) >= 16)
    .map((a) => draftFromSpan(c, Math.max(a.s, c.birth + 16 * YR), a.e, a.md, a.ad))
    .filter((p) => p.end - p.start >= 80 * DAY);
  const recentCut = nowMs - 12 * YEAR;
  const recent = adult.filter((p) => p.end >= recentCut).sort((a, b) => b.end - a.end);
  const older = adult.filter((p) => p.end < recentCut).sort((a, b) => a.start - b.start);
  const groupedOlder: PhaseDraft[] = [];
  if (older.length) {
    const mid = Math.ceil(older.length / 2);
    for (const chunk of [older.slice(0, mid), older.slice(mid)].filter((xs) => xs.length)) {
      const first = chunk[0], last = chunk[chunk.length - 1];
      groupedOlder.push({ ...first, end: last.end, ageEnd: last.ageEnd, id: first.id });
    }
  }
  return [...recent.slice(0, 7), ...groupedOlder, ...child].sort((a, b) => b.end - a.end);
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
