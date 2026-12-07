/**
 * MUH-16 Life map "Vedic Guide" (t167u–t169u): the whole life laid out by Mahadasha flow, owner allowlist only.
 * Code decides every date, Mahadasha / Antardasha / Pratyantar, life-area name (house meaning, never a number),
 * what each planet is good at, where it sits and how strong it is, how it sits from the Moon (birth star),
 * how each sub-phase planet sits from the main-phase planet, today's Jupiter / Saturn walk from the Moon,
 * and the double-transit windows from the Pro engine. The model only writes titles, gists, stories and tips
 * (one structured call per language). Window rules by age: the last fifteen years are told in full, anything
 * older folds into "Early years" (one gist per Mahadasha), the current Mahadasha is told in full with the
 * current Antardasha opened into Pratyantar slices, the next Mahadasha keeps detail for sub-phases that start
 * within twelve years, and later ones (until about age 85) keep a gist only.
 * Stored as content.v7.life.guide (new key). Deleting the key falls back to life.pro / v7.2.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReadingLocale, V2Facts } from "./reading_v2.ts";
import type { Planet } from "./v7_cards.ts";
import { SIGNS } from "./v7_cards.ts";
import { buildPack, juAt, mi, saAt, toneOf, type Tone } from "./life_pro.ts";
import { call, type Ctx, type Flag, V7_LANG, v7Allowed } from "./v7.ts";

export const GUIDE_VERSION = "guide3";
const ORDER: Planet[] = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
const YEARS: Record<string, number> = { Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7, Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17 };
const YR = 365.2425 * 86400000;
const RECENT_YEARS = 15, NEAR_FUTURE_YEARS = 12, LAST_AGE = 85;
const NAKS = ["ashwini", "bharani", "krittika", "rohini", "mrigashira", "ardra", "punarvasu", "pushya", "ashlesha", "magha", "purva phalguni", "uttara phalguni", "hasta", "chitra", "swati", "vishakha", "anuradha", "jyeshtha", "mula", "purva ashadha", "uttara ashadha", "shravana", "dhanishta", "shatabhisha", "purva bhadrapada", "uttara bhadrapada", "revati"];
const NAK_ALIAS: Record<string, string> = { aswini: "ashwini", krithika: "krittika", kritika: "krittika", mrigasira: "mrigashira", arudra: "ardra", pushyami: "pushya", aslesha: "ashlesha", makha: "magha", chitta: "chitra", chithra: "chitra", swathi: "swati", visakha: "vishakha", jyestha: "jyeshtha", moola: "mula", sravana: "shravana", dhanista: "dhanishta", satabhisha: "shatabhisha" };

type Txt = Record<ReadingLocale, string>;
const T = (en: string, te = "", hi = ""): Txt => ({ en, te: te || en, hi: hi || en });
/** The twelve life areas (bhavas) in plain words, with their classical name. Index = house - 1, never shown as a number. */
export const AREAS: { name: Txt; vedic: string }[] = [
  { name: T("self, health & personality"), vedic: "Tanu bhava" },
  { name: T("family, speech & savings"), vedic: "Dhana bhava" },
  { name: T("courage, siblings & short trips"), vedic: "Sahaja bhava" },
  { name: T("home, mother & peace of mind"), vedic: "Sukha bhava" },
  { name: T("children, creativity & learning"), vedic: "Putra bhava" },
  { name: T("daily work, health & rivals"), vedic: "Shatru bhava" },
  { name: T("marriage & partnerships"), vedic: "Kalatra bhava" },
  { name: T("sudden changes & hidden matters"), vedic: "Ayur bhava" },
  { name: T("luck, teachers & long journeys"), vedic: "Bhagya bhava" },
  { name: T("career & reputation"), vedic: "Karma bhava" },
  { name: T("income, gains & friends"), vedic: "Labha bhava" },
  { name: T("rest, spending & foreign lands"), vedic: "Vyaya bhava" },
];
const GOOD_AT: Record<string, Txt> = {
  Sun: T("confidence, leadership, your father and dealings with authority"),
  Moon: T("the mind, emotions, your mother and a sense of comfort"),
  Mars: T("energy, courage, land and property, and siblings"),
  Mercury: T("thinking, speech, business, skills and learning"),
  Jupiter: T("wisdom, teachers, children, wealth and good advice"),
  Venus: T("love, marriage, comfort, art, vehicles and the good things of life"),
  Saturn: T("discipline, hard work, patience and results that last"),
  Rahu: T("big ambitions, foreign or unusual paths, technology and sudden rises"),
  Ketu: T("letting go, inner focus, research and spiritual pull"),
};
const DIGNITY: Record<string, Txt> = {
  exalted: T("very strong there (exalted)"), own: T("strong there, in its own sign"), friendly: T("comfortable there, in a friendly sign"),
  neutral: T("neutral there"), enemy: T("a little uneasy there, in an unfriendly sign"), debilitated: T("weak there (debilitated), so its gifts need care"),
};
const MOON_REL = (n: number): Txt => {
  if (n === 1) return T("It sits right beside your Moon, so it colours your mind and mood directly.");
  if (n === 2 || n === 11) return T("It sits in a gains position from your Moon, which supports earnings and a feeling of security.");
  if (n === 3) return T("It sits in an effort position from your Moon: results come when you push for them.");
  if (n === 5 || n === 9) return T("It sits in a lucky, friendly position from your Moon, so your mind feels backed.");
  if ([4, 7, 10].includes(n)) return T("It faces your Moon from a strong angle, so feelings and actions move together.");
  return T("It sits in a hidden or tiring position from your Moon, so the mind can feel strained and rest matters.");
};
const AD_REL = (md: string, ad: string, n: number): { tone: Tone; text: Txt } => {
  if (md === ad) return { tone: "support", text: T(`Its own sub-phase: ${md} speaks most clearly here.`) };
  if (n === 5 || n === 9) return { tone: "support", text: T(`Sits in a friendly position from ${md}, so the two work together.`) };
  if (n === 2 || n === 11) return { tone: "support", text: T(`Sits in a gains position from ${md}, which helps income and support.`) };
  if ([1, 4, 7, 10].includes(n)) return { tone: "mixed", text: T(`Sits side by side with ${md}: busy, active results.`) };
  if (n === 3) return { tone: "mixed", text: T(`Sits in an effort position from ${md}: results come by pushing.`) };
  return { tone: "cost", text: T(`Sits in a difficult position from ${md}, so the two pull apart and patience helps.`) };
};
const JU_WALK = (n: number) => [2, 5, 7, 9, 11].includes(n)
  ? "Jupiter's present walk sits well from your Moon sign, which brings help and good advice."
  : "Jupiter's present walk sits in a quieter spot from your Moon sign, so growth comes slowly and needs effort.";
const SA_WALK = (n: number) => [12, 1, 2].includes(n)
  ? "Saturn is crossing your Moon sign zone (Sade Sati, a seven-and-a-half-year test), so keep routines firm."
  : n === 4 || n === 8 ? "Saturn sits in a heavy spot from your Moon sign (Ashtama or Ardhashtama Shani), so go slow with big risks."
  : [3, 6, 11].includes(n) ? "Saturn's present walk sits well from your Moon sign, so regular work pays."
  : "Saturn's present walk faces your Moon sign, so partnerships and promises ask for give-and-take.";
const NATURE = (E: { func: Record<string, number>; lords: Record<number, Planet>; nat: Record<string, number> }, p: string): Txt => {
  if (p === "Rahu" || p === "Ketu") {
    const d = SIGN_LORD_OF[SIGNS[E.nat[p] ?? 0]] ?? "its sign lord";
    return T(`${p} acts through ${d} here (the ruler of the sign it sits in), so ${(E.func[p] ?? 0) < 0 ? "its gifts come with effort" : (E.func[p] ?? 0) > 0 ? "it leans helpful" : "it gives mixed results"}.`);
  }
  if ((E.func[p] ?? 0) >= 2) return T("Your chart's best helper (Yogakaraka): it rules both a lucky area and a strong area.");
  if (E.lords[1] === p) return T("Your chart's own guide (Lagna lord, ruler of the rising sign).");
  if ((E.func[p] ?? 0) > 0) return T("A helpful planet for your chart.");
  if ((E.func[p] ?? 0) < 0) return T("A demanding planet for your chart: it rules effort or loss areas, so its gifts come with work.");
  return T("A mixed planet for your chart: some areas flow, some take effort.");
};
const SIGN_LORD_OF: Record<string, string> = {
  aries: "Mars", taurus: "Venus", gemini: "Mercury", cancer: "Moon", leo: "Sun", virgo: "Mercury",
  libra: "Venus", scorpio: "Mars", sagittarius: "Jupiter", capricorn: "Saturn", aquarius: "Saturn", pisces: "Jupiter",
};
const AREA_PLAIN: Record<string, string> = {
  career: "work and career", money: "income and savings", partner: "partner and commitment", home: "home and property",
  children: "children or a creative project", move: "travel, moving or a big spend", health: "health and routine",
};
const stage = (age: number) => age < 12 ? "childhood" : age < 18 ? "school years" : age < 23 ? "college years" : age < 30 ? "first jobs and finding footing" : age < 45 ? "building years: work, home, family" : age < 60 ? "middle years" : "later years";
const nth = (a: number, b: number) => ((b - a + 12) % 12) + 1;
const iso = (t: number) => new Date(t).toISOString();
const monYr = (t: number) => new Date(t + 5.5 * 3600000).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

type Section = "early" | "recent" | "current" | "next" | "later";
type AdF = { id: string; planet: Planet; s: number; e: number; tense: string; detail: boolean; tone: Tone; rel: Txt; rules: number[]; sits: number; tp?: { area: string; peak: number; kind: string } };
type MdF = { id: string; planet: Planet; s: number; e: number; age0: number; age1: number; tense: string; section: Section; tone: Tone; rules: number[]; sits: number; dignity: string; moonN: number; ads: AdF[] };

export function buildGuide(f: V2Facts, nowMs = Date.now()) {
  const P = buildPack(f, nowMs);
  if (!P) return null;
  const E = P.E;
  const ageAt = (t: number) => Math.max(0, Math.floor((t - E.birth) / YR));
  const tense = (s: number, e: number) => (e <= nowMs ? "past" : s > nowMs ? "future" : "current");
  const rules = (p: string) => Object.entries(E.lords).filter(([, l]) => l === p).map(([h]) => Number(h)).sort((a, b) => a - b);
  // Mahadasha flow: anchor on the current Mahadasha's exact start, then walk the Vimshottari order both ways.
  const curCh = E.chs.find((x) => x.s <= nowMs && nowMs < x.e && x.kind !== "summary") ?? E.chs.find((x) => x.kind !== "summary")!;
  const anchorS = Math.min(...E.chs.filter((x) => x.md === curCh.md && x.kind !== "summary").map((x) => x.s));
  const flow: { p: Planet; s: number; e: number }[] = [];
  let i = ORDER.indexOf(curCh.md), s = anchorS;
  while (s > E.birth) { i = (i + 8) % 9; s -= YEARS[ORDER[i]] * YR; flow.unshift({ p: ORDER[i], s, e: s + YEARS[ORDER[i]] * YR }); }
  i = ORDER.indexOf(curCh.md); s = anchorS;
  while (s < E.birth + LAST_AGE * YR) { const p = ORDER[i]; flow.push({ p, s, e: s + YEARS[p] * YR }); s += YEARS[p] * YR; i = (i + 1) % 9; }
  const recentFrom = Math.max(E.birth, nowMs - RECENT_YEARS * YR);
  const nearUntil = nowMs + NEAR_FUTURE_YEARS * YR;
  const curIdx = flow.findIndex((m) => m.s <= nowMs && nowMs < m.e);
  const tps = P.tps;
  const mds: MdF[] = flow.map((m, k) => {
    const section: Section = k === curIdx ? "current" : m.e <= recentFrom ? "early" : m.e <= nowMs ? "recent" : k === curIdx + 1 ? "next" : "later";
    const j0 = ORDER.indexOf(m.p);
    let t = m.s;
    const ads: AdF[] = [];
    for (let q = 0; q < 9; q++) {
      const p = ORDER[(j0 + q) % 9], d = (YEARS[m.p] * YEARS[p] / 120) * YR;
      const as = Math.max(t, E.birth), ae = t + d; t += d;
      if (ae <= E.birth) continue;
      const exact = E.chs.find((x) => x.md === m.p && x.ad === p && x.kind !== "summary");
      const S = exact ? exact.s : as, Ee = exact ? exact.e : ae;
      const detail = section === "current" || (section === "recent" && Ee > recentFrom) || (section === "next" && S < nearUntil);
      const rel = AD_REL(m.p, p, nth(E.nat[m.p] ?? 0, E.nat[p] ?? 0));
      const tp = tps.find((x) => x.peak >= S && x.peak < Ee);
      ads.push({ id: `a_${m.p.toLowerCase()}_${p.toLowerCase()}`, planet: p, s: S, e: Ee, tense: tense(S, Ee), detail, tone: m.p === p ? rel.tone : toneOf(E, m.p, p), rel: rel.text, rules: rules(p), sits: E.house[p] ?? 1, tp: tp ? { area: tp.area, peak: tp.peak, kind: tp.kind } : undefined });
    }
    const md0 = P.mds.find((x) => x.md === m.p);
    const h = E.house[m.p] ?? 1, dg = E.c.planets[m.p]?.dignity ?? "";
    const tn = (E.func[m.p] ?? 0) + ([1, 4, 5, 7, 9, 10].includes(h) ? 1 : [6, 8, 12].includes(h) ? -1 : 0) + (dg === "exalted" || dg === "own" ? 1 : dg === "debilitated" ? -1 : 0);
    return { id: `m_${m.p.toLowerCase()}`, planet: m.p, s: Math.max(m.s, E.birth), e: m.e, age0: ageAt(Math.max(m.s, E.birth)), age1: ageAt(m.e), tense: tense(m.s, m.e), section, tone: md0?.tone ?? (tn > 0 ? "support" : tn < 0 ? "cost" : "mixed"), rules: rules(m.p), sits: h, dignity: dg, moonN: nth(E.nat.Moon ?? 0, E.nat[m.p] ?? 0), ads };
  });
  const cur = P.cur;
  const slices = P.slices.map((x) => ({ ...x, id: `x_${x.lord.toLowerCase()}`, rel: AD_REL(cur?.ad ?? "", x.lord, nth(E.nat[cur?.ad ?? "Sun"] ?? 0, E.nat[x.lord] ?? 0)) }));
  const nm = mi(nowMs), moon = E.nat.Moon ?? 0;
  const walk = { jupiter: JU_WALK(nth(moon, juAt(nm))), saturn: SA_WALK(nth(moon, saAt(nm))) };
  const nakRaw = String((f.natal as { nakshatra?: string } | undefined)?.nakshatra ?? "").toLowerCase().trim();
  const nakI = NAKS.indexOf(NAK_ALIAS[nakRaw] ?? nakRaw);
  const star = nakI >= 0 ? { name: (f.natal as { nakshatra?: string }).nakshatra ?? "", lord: ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"][nakI % 9] } : null;
  return { E, P, mds, slices, walk, star, lagna: SIGNS[E.lag], moonSign: SIGNS[moon], ageNow: ageAt(nowMs), nowMs };
}
type G = NonNullable<ReturnType<typeof buildGuide>>;
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const areaList = (hs: number[], L: ReadingLocale) => hs.map((h) => AREAS[h - 1].name[L]);

// ---------------------------------------------------------------- v3 presentation (t174u): code-written Mahadasha / Antardasha cards
/** Naisargika maitri: how the first planet regards the second. Rahu/Ketu use the common Saturn-like table. */
const FRIENDS: Record<string, { f: string[]; e: string[] }> = {
  Sun: { f: ["Moon", "Mars", "Jupiter"], e: ["Venus", "Saturn", "Rahu", "Ketu"] },
  Moon: { f: ["Sun", "Mercury"], e: ["Rahu", "Ketu"] },
  Mars: { f: ["Sun", "Moon", "Jupiter"], e: ["Mercury", "Rahu"] },
  Mercury: { f: ["Sun", "Venus", "Rahu"], e: ["Moon"] },
  Jupiter: { f: ["Sun", "Moon", "Mars"], e: ["Mercury", "Venus", "Rahu"] },
  Venus: { f: ["Mercury", "Saturn", "Rahu", "Ketu"], e: ["Sun", "Moon"] },
  Saturn: { f: ["Mercury", "Venus", "Rahu", "Ketu"], e: ["Sun", "Moon", "Mars"] },
  Rahu: { f: ["Mercury", "Venus", "Saturn"], e: ["Sun", "Moon", "Mars"] },
  Ketu: { f: ["Mars", "Venus", "Saturn"], e: ["Sun", "Moon"] },
};
export const friendOf = (a: string, b: string) => a === b ? "self" : FRIENDS[a]?.f.includes(b) ? "friend" : FRIENDS[a]?.e.includes(b) ? "enemy" : "neutral";

/** Monthly sidereal (Lahiri) sign of Jupiter / Saturn for 2061-2090, extending the Pro table (which ends Dec 2060). Checked against an ephemeris. */
const EXT_FROM_M = (2061 - 1990) * 12;
const EXT_JU = "2222222333333333333344444444444445555555555555666666666666677777777777778888888888888999999999999aaaaaaaaaaaabbbbb0000bbb00000111111111111222222222222233333333333334444444444444555555555555566666666666667777777777778888888888888999999999999aaaaabbbaaaaabbbb000000b000001111111111111222222222222333333333333344444444444445555555555555666666666666677777777777778";
const EXT_SA = "111111222222212222222222222222223333322233333333333333333444433333444444444444444444444444445555555555555555555555555566666666666666666666666666677666666677777777777777777777777777788888777888888888888888888888888888999999999999999999999999999aaaa99999aaaaaaaaaaaaaaaaaaaaaaaaaaabbbbbbbbbbbbbbbbbbbbbbbbbb00000bbb00000000000000000011100000111111111111111111211";
const juM = (m: number) => m < EXT_FROM_M ? juAt(m) : parseInt(EXT_JU[Math.min(EXT_JU.length - 1, m - EXT_FROM_M)], 12);
const saM = (m: number) => m < EXT_FROM_M ? saAt(m) : parseInt(EXT_SA[Math.min(EXT_SA.length - 1, m - EXT_FROM_M)], 12);
const mTime = (m: number) => Date.UTC(1990 + Math.floor(m / 12), m % 12, 15);
const monM = (m: number) => monYr(mTime(m));
const span = (a: number, b: number) => a === b ? monM(a) : `${monM(a)} – ${monM(b)}`;

/** One line per planet: its natural significations (karakatva). No banned words. */
const PLANET_LINE: Record<string, string> = {
  Sun: "The Sun stands for confidence, authority, your father and the way the world sees you.",
  Moon: "The Moon stands for the mind, feelings, your mother and the comfort you need to feel safe.",
  Mars: "Mars stands for drive, courage, property, siblings and the will to act.",
  Mercury: "Mercury stands for thinking, speech, trade, skills and learning.",
  Jupiter: "Jupiter stands for wisdom, teachers, children, wealth and good counsel.",
  Venus: "Venus stands for love, comfort, art, vehicles and the good things of life.",
  Saturn: "Saturn stands for duty, hard work, endurance and results that last.",
  Rahu: "Rahu stands for big hungers, foreign or unusual paths, technology and sudden rises.",
  Ketu: "Ketu stands for letting go, research, inner pull and a quiet kind of wisdom.",
};
/** Plain area words for model-facing facts (no banned words such as "journey"). Index = house - 1. */
const AREA_SHORT = ["your body, health and personality", "family, speech and savings", "courage, siblings and short trips", "home, mother and peace of mind", "children, creativity and study",
  "daily work, health upkeep and rivals", "partner and agreements", "sudden changes and shared money", "luck, teachers and long trips", "career and reputation", "income, gains and friends", "rest, spending and far places"];
/** How a planet's gifts arrive through each area it rules or sits in. */
const CHANNEL: string[][] = [["your own effort"], ["family", "savings"], ["effort"], ["home comforts"], ["learning", "creativity"], ["hard work"], ["partners"], ["sudden change"], ["mentors", "luck"], ["public work"], ["networks"], ["travel", "spending on learning"]];
const areaPlus = (hs: number[]) => hs.map((x) => AREA_SHORT[x - 1]).join(", plus ");
const SITS_WAY = (h: number) => [5, 9].includes(h) ? "Working from a luck area softens this and brings good timing."
  : [1, 4, 7, 10].includes(h) ? "Working from a power area makes its results visible to others."
  : [6, 8, 12].includes(h) ? "Working from a hidden or tiring area means results come after effort or delay."
  : [3, 11].includes(h) ? "Working from a growth area means it gets better with time and effort." : "Working from the family-and-savings area ties its results to money and speech.";
/** Theme words: what a period is ABOUT (never events). young = under fifteen. Index = house - 1. */
const AREA_THEMES: { young: string[]; adult: string[] }[] = [
  { young: ["how you saw yourself", "standing on your own feet"], adult: ["your health and daily rhythm", "how you carry yourself", "self-belief and personal goals", "a fresh personal start"] },
  { young: ["family life at home", "the way you spoke"], adult: ["family finances", "what you save and hold on to", "how you speak and are heard", "family ties"] },
  { young: ["siblings and cousins", "courage to try new things"], adult: ["initiative and courage", "siblings and close helpers", "short travel and messages", "skills you practise"] },
  { young: ["home and mother", "feeling safe at home"], adult: ["home and property", "your mother and inner peace", "vehicles and comforts", "where you live"] },
  { young: ["learning and play", "creative play"], adult: ["learning and higher skills", "creative work", "children or creative projects", "matters of the heart"] },
  { young: ["daily routine and discipline", "health in childhood"], adult: ["workload and service", "health upkeep", "competition and rivals", "debts and problem-solving"] },
  { young: ["friendships"], adult: ["partnership and commitment", "agreements and deals", "meeting others halfway", "business partners"] },
  { young: ["sudden changes at home"], adult: ["sudden changes", "shared money and in-laws", "research and hidden matters", "inner change"] },
  { young: ["elders and values", "your father's guidance"], adult: ["mentors and higher learning", "faith and values", "long trips", "father and elders"] },
  { young: ["duties and good conduct"], adult: ["career direction", "public reputation", "responsibility at work", "status and recognition"] },
  { young: ["friend circles", "wishes and rewards"], adult: ["income and gains", "networks and friends", "long-held wishes", "elder siblings"] },
  { young: ["rest and sleep", "time away from home"], adult: ["spending and investments", "foreign links and far places", "rest and retreat", "letting go of the old"] },
];
/** Sign position of b counted from a, in plain words (display only, never sent to the writer). */
const POS_PLAIN = (n: number) => n === 1 ? "sits together with" : [4, 7, 10].includes(n) ? "stands at an active angle (kendra) to" : n === 5 || n === 9 ? "sits in a lucky trine (trikona) to"
  : n === 2 || n === 11 ? "sits in a gains spot from" : n === 3 ? "sits in an effort spot from" : n === 6 ? "sits in a strained spot from" : n === 8 ? "sits in a hidden spot from" : "sits in a draining spot from";
const posGood = (n: number) => [2, 5, 9, 11].includes(n) ? 1 : [6, 8, 12].includes(n) ? -1 : 0;
/** Effect only (what the writer gets): friendship x sign position. */
const EFFECT = (fr: string, n: number) => {
  const p = posGood(n);
  if (fr === "self") return "its own themes run undiluted, at double strength";
  if (fr === "friend") return p > 0 ? "the two work smoothly: support and results flow" : p < 0 ? "goodwill is there, but results take effort or come late" : "willing and active: results show quickly";
  if (fr === "enemy") return p > 0 ? "results do come, but with some friction along the way" : p < 0 ? "the hardest mix: friction, delays and hard-won results" : "busy but at odds: results need extra push";
  return p > 0 ? "fair and useful: results come without much fuss" : p < 0 ? "lukewarm and tiring: results come slowly and ask for effort" : "workable: results depend on your own push";
};
const FR_WORD: Record<string, string> = { friend: "treats it as a natural friend", enemy: "treats it as a natural rival", neutral: "is neutral towards it", self: "" };
const EV_META: Record<string, { name: string; mean: string; prio: number; jup?: boolean }> = {
  sade_sati: { name: "Sade Sati (Saturn's seven-and-a-half-year crossing over your Moon sign)", mean: "A long test of duty and stamina: workload rises, and slow, honest effort is what gets rewarded.", prio: 5 },
  ashtama: { name: "Ashtama Shani (Saturn in the hidden spot from your Moon sign)", mean: "A heavier spell: results slow down, health and money need watching, and big risks are best avoided.", prio: 4 },
  j_return: { name: "Jupiter return (Jupiter back in its birth sign, right over your Moon)", mean: "A twelve-year reset of luck, learning and good counsel: a good window to begin long plans.", prio: 3, jup: true },
  s_return: { name: "Saturn return (Saturn back in its birth sign)", mean: "The thirty-year duty cycle comes round: you take stock and rebuild on firmer ground.", prio: 2 },
  ardhashtama: { name: "Ardhashtama Shani (Saturn in the home spot from your Moon sign)", mean: "Home, property and peace of mind need attention; inner pressure is higher than it looks.", prio: 1 },
};
type Ev = { k: string; s: number; e: number; m0: number; m1: number; short: string; when: string; name: string; mean: string; prio: number };
/** Slow-planet events read from the Moon sign (Gochara), month by month. Retrograde step-backs within six months stay inside one event
 *  and are named as breaks; a Jupiter event keeps a main window of about a year, and a later retrograde dip back is a "short revisit". */
function transitEvents(g: G): Ev[] {
  const E = g.E, moon = E.nat.Moon ?? 0;
  const m0 = Math.max(mi(E.birth), 0), m1 = Math.min(mi(Math.max(E.birth + LAST_AGE * YR, ...g.mds.map((x) => x.e))), (2090 - 1990) * 12 + 11);
  const out: Ev[] = [];
  const add = (k: string, test: (m: number) => boolean) => {
    const runs: [number, number][] = [];
    for (let m = m0; m <= m1; m++) if (test(m)) { const r = runs[runs.length - 1]; if (r && r[1] === m - 1) r[1] = m; else runs.push([m, m]); }
    const meta = EV_META[k];
    let grp: { runs: [number, number][]; revisit: [number, number][] } | null = null;
    const flush = () => {
      if (!grp) return;
      const a = grp.runs[0][0], b = grp.runs[grp.runs.length - 1][1];
      const breaks = grp.runs.slice(1).map((r, i) => span(grp!.runs[i][1] + 1, r[0] - 1));
      const who = meta.jup ? "Jupiter" : "Saturn";
      const notes = [breaks.length ? `${meta.jup ? "pauses" : "eases"} ${breaks.join(" and ")}` : "", grp.revisit.length ? `short revisit ${grp.revisit.map((r) => span(r[0], r[1])).join(", ")}` : ""].filter(Boolean);
      void who;
      out.push({ k, s: mTime(a), e: mTime(b), m0: a, m1: b, short: span(a, b), when: `${span(a, b)}${notes.length ? ` (${notes.join("; ")}: ${who} crosses the sign edge in retrograde)` : ""}`, name: meta.name, mean: meta.mean, prio: meta.prio });
      grp = null;
    };
    for (const r of runs) {
      if (grp) {
        const last = grp.revisit.length ? grp.revisit[grp.revisit.length - 1] : grp.runs[grp.runs.length - 1];
        if (r[0] - last[1] - 1 <= (meta.jup ? 6 : 8)) {
          if (meta.jup && r[0] - grp.runs[0][0] > 13) grp.revisit.push(r); else grp.runs.push(r);
          continue;
        }
        flush();
      }
      grp = { runs: [r], revisit: [] };
    }
    flush();
  };
  add("sade_sati", (m) => [12, 1, 2].includes(nth(moon, saM(m))));
  add("ashtama", (m) => nth(moon, saM(m)) === 8);
  add("ardhashtama", (m) => nth(moon, saM(m)) === 4);
  add("j_return", (m) => juM(m) === E.nat.Jupiter);
  add("s_return", (m) => saM(m) === E.nat.Saturn);
  return out.filter((x) => x.s > E.birth + YR / 2).sort((a, b) => a.s - b.s);
}
const YOGA_LINE: Record<string, string> = {
  gajakesari: "Gajakesari yoga (Jupiter together with the Moon): a good name, wise counsel and protection in hard times.",
  budha_aditya: "Budha-Aditya yoga (the Sun together with Mercury): a sharp mind and skill with words and ideas.",
  sasa: "Sasa yoga (a strong Saturn in its own sign at an angle): authority earned through persistence.",
  yogakaraka: "Yogakaraka (one planet ruling both a power area and a luck area): its themes bring special success.",
};
const YOGA_SHORT: Record<string, string> = { gajakesari: "Gajakesari yoga (wise counsel and a good name)", budha_aditya: "Budha-Aditya yoga (a sharp, articulate mind)", sasa: "Sasa yoga (authority through persistence)", yogakaraka: "Yogakaraka (the chart's best helper)" };
function yogasOf(g: G, p: string) {
  return g.E.c.yogas.filter((y) => y.planets.includes(p as Planet)).map((y) => {
    const k = y.id.replace(/^y:/, "").split(":")[0];
    return { k, line: YOGA_LINE[k] ?? y.hint, short: YOGA_SHORT[k] ?? y.hint };
  });
}
const PN = (p: string) => p === "Sun" || p === "Moon" ? `the ${p}` : p;
const PNc = (p: string) => cap(PN(p));
const signOf = (g: G, p: string) => cap(SIGNS[g.E.nat[p] ?? 0]);
const rulesOf = (g: G, p: string) => Object.entries(g.E.lords).filter(([, l]) => l === p).map(([h]) => Number(h)).sort((a, b) => a - b);
const andList = (xs: string[]) => xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
const dispOf = (g: G, p: string) => SIGN_LORD_OF[SIGNS[g.E.nat[p] ?? 0]] ?? "Saturn";

/** "Its job in your chart": ruled areas + the area it works from + what that combination means (functional nature for this Lagna).
 *  Childhood phases (ending by fifteen) say how that job showed up at home, in play and at school. */
function jobOf(g: G, p: string, young = false) {
  const E = g.E, lag = cap(g.lagna), h = E.house[p] ?? 1;
  const youngLine = (hs: number[]) => `In childhood that job showed up through ${[...new Set(hs.map((x) => AREA_THEMES[x - 1].young[0]))].join("; ")}.`;
  if (p === "Rahu" || p === "Ketu") {
    const d = dispOf(g, p), dr = rulesOf(g, d), fd = E.func[d] ?? 0;
    const s1 = `${p} owns no sign of its own: it works from ${AREA_SHORT[h - 1]} and carries out the jobs of ${PN(d)}, which looks after ${areaPlus(dr)} for ${lag} rising.`;
    const dn = fd > 0 ? "a helper for you" : fd < 0 ? "a demanding planet for you" : "mixed for you";
    const s2 = young ? `Because ${PN(d)} is ${dn}, its pull is ${fd < 0 ? "restless" : "useful"}. ${youngLine([...dr, h])}`
      : `Because ${PN(d)} is ${dn}, ${p}'s gifts come through ${andList([...new Set([...dr, h].flatMap((x) => CHANNEL[x - 1]))])}${fd < 0 ? ", not as free luck" : ""}. ${SITS_WAY(h)}`;
    return { full: `${s1} ${s2}`, short: `${p} works from ${AREA_SHORT[h - 1]} and acts for ${PN(d)} (${areaPlus(dr)}).`, meaning: s2 };
  }
  const r = rulesOf(g, p), f = E.func[p] ?? 0;
  const s1 = `For ${lag} rising, ${PN(p)} looks after ${areaPlus(r)}, and works from ${AREA_SHORT[h - 1]}.`;
  const ch = andList([...new Set(r.flatMap((x) => CHANNEL[x - 1]))]);
  const others = r.filter((x) => x !== 1);
  const cls = E.lords[1] === p ? "As ruler of your rising sign it is your Lagna lord (the chart's own guide)"
    : f >= 2 ? "Ruling both a power area and a luck area makes it your Yogakaraka (the chart's best helper)"
    : f > 0 ? "It is a functional benefic for you (a planet that helps this chart)"
    : f < 0 ? "Ruling only effort or loss areas makes it a functional malefic for you (a planet whose gifts cost effort)"
    : "It rules a mixed set of areas (a functional neutral for you)";
  const s2 = young ? `${cls}. ${youngLine([...r, h])}`
    : E.lords[1] === p ? `${cls}, so its phase is about you, your body and what you build by your own effort${others.length ? `, with ${andList(others.flatMap((x) => CHANNEL[x - 1]))} close behind` : ""}.`
    : f >= 2 ? `${cls}, so its gifts come through ${ch} and tend to open doors.`
    : f > 0 ? `${cls}, so its gifts come through ${ch}.`
    : f < 0 ? `${cls}, so its gifts come through ${ch}, not as free luck.`
    : `${cls}, so its results follow where it sits and whom it joins, through ${ch}.`;
  const meaning = young ? s2 : `${s2} ${SITS_WAY(h)}`;
  return { full: `${s1} ${meaning}`, short: `${PNc(p)} looks after ${areaPlus(r)} for you, working from ${AREA_SHORT[h - 1]}.`, meaning };
}
/** "How it's placed for you" rows: Comfort, With your Moon, Special combination. */
function placedOf(g: G, p: string) {
  const E = g.E, pc = E.c.planets[p], sg = signOf(g, p), lord = SIGN_LORD_OF[SIGNS[E.nat[p] ?? 0]] ?? "";
  let comfort = "", effect = "";
  if (p === "Rahu" || p === "Ketu") {
    const d = lord, dd = E.c.planets[d]?.dignity ?? "";
    comfort = `${p} sits in ${sg}, the sign of ${d}. It has no sign of its own, so it acts through ${d} (its dispositor, the lord of the sign it sits in), and ${d} is ${dd === "own" ? "strong in its own sign" : dd === "exalted" ? "at its peak" : dd === "debilitated" ? "weak (debilitated)" : dd === "enemy" ? "a little uneasy in an unfriendly sign" : dd === "friendly" ? "comfortable in a friendly sign" : "neutral where it sits"} in your chart.`;
    effect = ["own", "exalted", "friendly"].includes(dd) ? "So its results lean useful." : ["enemy", "debilitated"].includes(dd) ? "So its results carry the same friction and need effort." : "So its results are mixed.";
  } else {
    const dg = pc?.dignity ?? "neutral";
    const P = PNc(p);
    const why = dg === "own" ? `${P} sits in ${sg}, its own sign` : dg === "exalted" ? `${P} sits in ${sg}, the sign where it is exalted (at its peak)` : dg === "debilitated" ? `${P} sits in ${sg}, the sign of its fall (debilitated)`
      : dg === "friendly" ? `${P} sits in ${sg}, the sign of ${PN(lord)}, a friend` : dg === "enemy" ? `${P} sits in ${sg}, the sign of ${PN(lord)}, whom it treats as a rival` : `${P} sits in ${sg}, the sign of ${PN(lord)}, neither friend nor rival`;
    effect = dg === "own" ? "so it works at full strength and its results last." : dg === "exalted" ? "so its gifts come strongly and easily." : dg === "debilitated" ? "so its gifts arrive late and need proof and extra work."
      : dg === "friendly" ? "so it feels at home and gives freely." : dg === "enemy" ? "so it works with friction, and its results come late or through effort." : "so its results are fair: not boosted, not blocked.";
    comfort = `${why}, ${effect}`;
    effect = "";
  }
  const moon = E.nat.Moon ?? 0, n = nth(moon, E.nat[p] ?? 0), star = g.star;
  let withMoon = "";
  if (p === "Moon") withMoon = `This is your Moon itself, in ${sg}${star ? `; your birth star ${star.name} is ruled by the Moon, which is why life began in this phase` : ""}. It sets the mind's first patterns: comfort, mother and feelings.`;
  else {
    const where = n === 1 ? `${PNc(p)} sits right beside your Moon in ${sg}` : `${PNc(p)} ${n === 2 || n === 11 ? "sits in a gains spot" : n === 5 || n === 9 ? "sits in a lucky spot" : [4, 7, 10].includes(n) ? "faces your Moon from an active angle" : n === 3 ? "sits in an effort spot" : "sits in a hidden or tiring spot"}${[4, 7, 10].includes(n) ? "" : " from your Moon"}`;
    const fr = friendOf(p, "Moon"), eff = n === 1 ? "so it colours your mind and mood directly" : n === 2 || n === 11 ? "which supports earnings and a feeling of security" : n === 5 || n === 9 ? "so your mind feels backed" : [4, 7, 10].includes(n) ? "so feelings and actions move together" : n === 3 ? "so results come when you push for them" : "so the mind can feel strained and rest matters";
    withMoon = `${where}, ${eff}; it ${fr === "friend" ? "treats the Moon as a friend, so the two cooperate" : fr === "enemy" ? "treats the Moon as a rival, so mood and action can pull apart" : "is neutral towards the Moon"}.${star?.lord === p ? ` It also rules your birth star ${star.name}, so its phase feels personal.` : ""}`;
  }
  const ys = yogasOf(g, p);
  const rows = [{ k: "Comfort", v: effect ? `${comfort} ${effect}` : comfort }, { k: "With your Moon", v: withMoon }];
  if (ys.length) rows.push({ k: "Special combination", v: ys.map((y) => y.line).join(" ") });
  return rows;
}
/** Plain reasons for a Mahadasha tone (input to the verdict). */
function toneReasons(g: G, p: string) {
  const E = g.E, h = E.house[p] ?? 1, f = E.func[p] ?? 0, dg = E.c.planets[p]?.dignity ?? "";
  const out: string[] = [];
  if (p === "Rahu" || p === "Ketu") out.push(`acts through ${dispOf(g, p)}, ${(E.func[dispOf(g, p)] ?? 0) < 0 ? "a demanding planet for you" : (E.func[dispOf(g, p)] ?? 0) > 0 ? "a helper for you" : "mixed for you"}`);
  else out.push(E.lords[1] === p ? "your own guide (Lagna lord)" : f >= 2 ? "your best helper (Yogakaraka)" : f > 0 ? "a helper for your chart" : f < 0 ? "rules only effort or loss areas, so gifts cost effort" : "rules a mixed set of areas");
  if (dg) out.push(dg === "own" ? "strong in its own sign" : dg === "exalted" ? "at its peak (exalted)" : dg === "debilitated" ? "weak (debilitated)" : dg === "enemy" ? "uneasy in an unfriendly sign" : dg === "friendly" ? "comfortable in a friendly sign" : "neutral where it sits");
  out.push([5, 9].includes(h) ? "works from a luck area" : [1, 4, 7, 10].includes(h) ? "works from a power area" : [6, 8, 12].includes(h) ? "works from a hidden or tiring area" : "works from a growth area");
  for (const y of yogasOf(g, p)) out.push(y.short);
  return out;
}
const adScore = (g: G, md: string, ad: string) => {
  const E = g.E, n = nth(E.nat[md] ?? 0, E.nat[ad] ?? 0), fr = friendOf(md, ad), dg = E.c.planets[ad]?.dignity ?? "";
  const f = ad === "Rahu" || ad === "Ketu" ? Math.sign(E.func[dispOf(g, ad)] ?? 0) : Math.max(-1, Math.min(2, (E.func[ad] ?? 0) + (E.lords[1] === ad ? 1 : 0)));
  return f + (fr === "friend" ? 1 : fr === "enemy" ? -1 : 0) + (ad === md ? 0 : posGood(n)) + (dg === "own" || dg === "exalted" ? 1 : dg === "debilitated" ? -1 : dg === "enemy" ? -0.5 : 0);
};
const adWhy = (g: G, md: string, ad: string, good: boolean) => {
  const E = g.E, n = nth(E.nat[md] ?? 0, E.nat[ad] ?? 0), fr = friendOf(md, ad), dg = E.c.planets[ad]?.dignity ?? "", f = E.func[ad] ?? 0;
  const bits: string[] = [];
  if (good) {
    if (E.lords[1] === ad) bits.push("your Lagna lord (own guide)"); else if (f >= 2) bits.push("your Yogakaraka (best helper)"); else if (f > 0) bits.push("a helper for your chart");
    if (dg === "own" || dg === "exalted") bits.push("strong in its sign");
    if (ad !== md && fr === "friend") bits.push(`a natural friend of ${PN(md)}`);
    if (ad !== md && posGood(n) > 0) bits.push(`in a ${n === 5 || n === 9 ? "lucky trine" : "gains spot"} from ${PN(md)}`);
  } else {
    if (f < 0 || ((ad === "Rahu" || ad === "Ketu") && (E.func[dispOf(g, ad)] ?? 0) < 0)) bits.push("a demanding planet for you");
    if (dg === "debilitated") bits.push("weak (debilitated)"); else if (dg === "enemy") bits.push("uneasy in its sign");
    if (ad !== md && fr === "enemy") bits.push(`a natural rival of ${PN(md)}`);
    if (ad !== md && posGood(n) < 0) bits.push(`in a ${n === 6 ? "strained" : n === 8 ? "hidden" : "draining"} spot from ${PN(md)}`);
  }
  return bits.length ? bits.join(", ") : good ? "the most supportive mix in this phase" : "the most effortful mix in this phase";
};
const yrs = (s: number, e: number, birth = 0) => { const a = new Date(s).getUTCFullYear(), b = new Date(e).getUTCFullYear(); return s <= birth + 86400000 ? `from birth to ${b}` : a === b ? `${a}` : `${a}–${b}`; };
const CYCLE_TXT = (k: string, ev: Ev | undefined, peak: number) => {
  if (!ev) return "";
  const nm = k === "jret" ? "Jupiter's twelve-year return" : k === "sret" ? "Saturn's thirty-year return" : "Sade Sati (Saturn's seven-and-a-half-year test)";
  if (k === "sade_end") return `${nm} ends in ${monYr(ev.e)}`;
  return peak < ev.s ? `${nm} begins soon after, in ${monYr(ev.s)}` : peak <= ev.e ? `${nm} is under way (from ${monYr(ev.s)})` : `${nm} has just ended (${monYr(ev.e)})`;
};
const TP_WHY: Record<string, string> = { change: "a new sub-phase begins nearby", helper: "your chart's best helper or own guide is running", double: "Jupiter and Saturn together touch the area (double transit)" };

function cardFacts(g: G) {
  const E = g.E;
  const ev = transitEvents(g);
  const evStart = (s: number, e: number) => ev.filter((x) => x.s >= s && x.s < e);
  const top = (xs: Ev[]) => xs.slice().sort((a, b) => b.prio - a.prio)[0];
  const evLabel = (x: Ev) => `${x.name}, ${x.short}: ${x.mean}`;
  const used = new Set<string>();
  const themesFor = (hs: number[], age: number) => {
    const pick: string[] = [];
    for (let round = 0; round < 4 && pick.length < 2; round++) for (const h of hs) {
      const bank = age < 15 ? AREA_THEMES[h - 1].young : AREA_THEMES[h - 1].adult;
      const n = bank[round];
      if (n && !used.has(n) && pick.length < 2) { pick.push(n); used.add(n); }
    }
    return pick;
  };
  const winOf = (s: number, e: number) => {
    const tp = g.P.tps.find((x) => x.peak >= s && x.peak < e);
    if (!tp) return null;
    const why: string[] = [];
    for (const w of tp.why) {
      if (TP_WHY[w.k]) { if (!why.includes(TP_WHY[w.k])) why.push(TP_WHY[w.k]); continue; }
      const kind = w.k === "jret" ? "j_return" : w.k === "sret" ? "s_return" : w.k === "sade_end" ? "sade_sati" : "";
      if (!kind) continue;
      const near = ev.filter((x) => x.k === kind).sort((a, b) => Math.abs((kind === "sade_sati" ? a.e : a.s) - tp.peak) - Math.abs((kind === "sade_sati" ? b.e : b.s) - tp.peak))[0];
      if (near && Math.abs((kind === "sade_sati" ? near.e : near.s) - tp.peak) <= YR) why.push(CYCLE_TXT(w.k, near, tp.peak));
    }
    return { peak: tp.peak, when: monYr(tp.peak), area: AREA_PLAIN[tp.area] ?? tp.area, why };
  };
  const mds = g.mds.map((m) => {
    const job = jobOf(g, m.planet, m.age1 <= 15), placed = placedOf(g, m.planet), ys = yogasOf(g, m.planet);
    const scored = m.ads.map((a) => ({ a, sc: adScore(g, m.planet, a.planet) }));
    const best = scored.slice().sort((x, y) => y.sc - x.sc || x.a.s - y.a.s)[0], heavy = scored.slice().sort((x, y) => x.sc - y.sc || x.a.s - y.a.s)[0];
    const bestHeavy = best && heavy && best.a.id !== heavy.a.id
      ? `Best sub-phase: ${best.a.planet} (${yrs(best.a.s, best.a.e, E.birth)}), ${adWhy(g, m.planet, best.a.planet, true)}. Heaviest: ${heavy.a.planet} (${yrs(heavy.a.s, heavy.a.e, E.birth)}), ${adWhy(g, m.planet, heavy.a.planet, false)}.` : "";
    const mev = evStart(m.s, m.e);
    const sky = mev.map((x) => ({ k: x.k, when: x.when, event: x.name, meaning: x.mean, falls_in: m.ads.find((a) => x.s >= a.s && x.s < a.e)?.planet ?? m.planet, s: x.s }));
    const kev = m.section === "current" ? (mev.filter((x) => x.s > g.nowMs && x.prio >= 3).sort((x, y) => x.s - y.s)[0] ?? top(mev)) : top(mev);
    const age0 = m.age0;
    return {
      id: m.id, section: m.section, when: `${monYr(m.s)} to ${monYr(m.e)}`, ages: `${m.age0}-${m.age1}`, stage: stage(age0), tense: m.tense, tone: m.tone, planet: m.planet,
      one_line: PLANET_LINE[m.planet], job: job.full, job_meaning: job.meaning, placed, yogas: ys.map((y) => y.short), best_heavy: bestHeavy, sky,
      tone_reasons: toneReasons(g, m.planet), key_event: kev ? evLabel(kev) : null,
      ads: m.ads.map((a) => {
        const n = nth(E.nat[m.planet] ?? 0, E.nat[a.planet] ?? 0), fr = friendOf(m.planet, a.planet);
        const age = Math.max(0, Math.floor((a.s - E.birth) / YR));
        const aj = jobOf(g, a.planet);
        const along = a.planet === m.planet ? `Its own sub-phase: ${m.planet} runs both layers, so its themes come through at double strength.`
          : `${PNc(m.planet)} ${FR_WORD[fr]}, and ${PN(a.planet)} ${POS_PLAIN(n)} ${PN(m.planet)}, so ${EFFECT(fr, n)}.`;
        const aev = evStart(a.s, a.e), win = winOf(a.s, a.e), kv = top(aev);
        const focusH = [...new Set([...(a.planet === "Rahu" || a.planet === "Ketu" ? [] : rulesOf(g, a.planet)), E.house[a.planet] ?? 1])];
        return {
          id: a.id, detail: a.detail, when: `${monYr(a.s)} to ${monYr(a.e)}`, age, stage: stage(age), tense: a.tense, tone: a.tone, planet: a.planet,
          job: aj.short, along, along_effect: a.planet === m.planet ? EFFECT("self", 1) : EFFECT(fr, n),
          yogas: yogasOf(g, a.planet).map((y) => y.short),
          theme: a.detail ? themesFor(focusH, age) : [],
          sky: aev.map((x) => ({ k: x.k, when: x.when, event: x.name, meaning: x.mean })),
          window: win,
          key_moment: win ? `${win.when}: Jupiter and Saturn both touch ${win.area} (a double transit, a classic turning-point marker)` : kv ? evLabel(kv) : null,
        };
      }),
    };
  });
  const cur = g.P.cur;
  const curMd = cur?.md ?? "", curAd = cur?.ad ?? "";
  const slices = g.slices.map((x) => {
    const n = nth(E.nat[curAd] ?? 0, E.nat[x.lord] ?? 0), fr = friendOf(curAd, x.lord), sev = evStart(x.s, x.e), kv = top(sev);
    return {
      id: x.id, planet: x.lord, when: `${monYr(x.s)} to ${monYr(x.e)}`, tense: x.tense, tone: x.tone, job: jobOf(g, x.lord).short,
      along: x.lord === curAd ? `Its own slice: ${curAd} at double strength.` : `${PNc(curAd)} ${FR_WORD[fr]}, and ${PN(x.lord)} ${POS_PLAIN(n)} ${PN(curAd)}, so ${EFFECT(fr, n)}.`,
      along_effect: x.lord === curAd ? EFFECT("self", 1) : EFFECT(fr, n),
      sky: sev.map((y) => ({ k: y.k, when: y.when, event: y.name, meaning: y.mean })), key_moment: kv ? evLabel(kv) : null,
    };
  });
  return { mds, slices, events: ev, curMd };
}
export type CardFacts = ReturnType<typeof cardFacts>;

/** Generic phrases the writer must never use (t171u audit + t172u dry run). */
export const BANNED = ["conversation", "talk", "discussion", "sit-down", "check-in", "steady", "steadily", "quiet focus", "with care", "extra care", "patience", "brings you joy",
  "wider horizons", "the path", "journey", "chapter", "stretch", "energy", "focus on", "a sense of", "may have", "might have", "could have", "perhaps", "comes into focus", "in the picture",
  "position from", "shared focus", "around this time", "phone aside", "stretch your legs", "self-care", "growth", "blessing", "universe", "realm", "navigate", "embrace", "foster", "resilience", "thrive", "tapestry"];
const RELATION_WORDS = ["friend", "friendly", "rival", "enemy", "neutral", "trine", "angle", "kendra", "trikona", "gains link", "position", "placement", "dispositor", "double strength"];

function sys(L: ReadingLocale) {
  return [
    "You are a seasoned Vedic astrologer writing one person's Life map for a mobile app. Output JSON only, matching the schema.",
    "The app already prints, from code, every chart fact: what each planet stands for, its job in this chart, how it is placed, how each sub-phase planet gets along with the main one, and the sky-event tables. Never repeat those facts. Your words sit under them and say what it all means for this person's life, like a family astrologer who knows the chart well.",
    "WHAT YOU WRITE:",
    "- Mahadasha (main phase) verdict, shown under the heading 'So, this phase for you': one or two sentences. Use tone and tone_reasons to say WHY the phase is good, mixed or effortful, in everyday words. You may name one yoga or the key_event, with its gloss.",
    "- Antardasha (sub-phase) story: exactly two sentences. Sentence one: what the period is (past: was) about, built from its theme and the planet's job, coloured by along_effect. Sentence two: how it felt or what it changed (past), what is live now (current), or what may open (future). If key_moment is given, anchor sentence two on it with its month and year; if not, mention no sky event at all.",
    "- Pratyantar (small slice) line: exactly two short sentences in the same spirit, using its own along_effect and key_moment only. Pick ONE life area from its job; never list its areas. Past and current slices give no advice; a future slice may end with a short pointer.",
    "RULES:",
    "1. Titles 2-4 everyday words in sentence case, no planet names, never repeated. Never start two texts with the same three words (no run of 'This period may...'); never open with 'This period' or 'This time'. Never repeat a key noun across cards.",
    "2. Light Vedic terms only with a plain gloss in brackets on first use in that text: Mahadasha (main phase), Antardasha (sub-phase), Pratyantar (small slice), Lagna (rising sign), Yogakaraka, Gajakesari, Sasa, Budha-Aditya, Sade Sati, Ashtama Shani. Never house numbers, 'Nth house', 'lord of', degrees, scores or percentages.",
    `3. Never restate how planets relate; the app prints that line. Do not use these words: ${RELATION_WORDS.join(", ")}. Give only the effect in everyday words (smooth, some friction, hard-won, quick results).`,
    "4. PAST cards: confident past tense, no hedging, no advice; tip is an empty string. The theme is what that period was ABOUT, never something that happened: never invent specific events, objects, people or outcomes (no claims, raises, promotions, bills, visas, colleagues, deadlines, exams, moves, purchases). Describe the focus, the pressure and what it built in you.",
    "5. CURRENT card: present tense, one practical tip. now_suggestion: one gentle sentence for the current sub-phase on a different theme from its story and tip.",
    "6. FUTURE cards: may or can; one practical tip starting with a verb, tied to the card's own planet and theme, never generic wellness or phone advice.",
    "7. Sky events: at most one per text, and only the key_event or key_moment given for that card, with its dates exactly as given. Never mention transits that belong to other cards.",
    "8. Early years: speak of home, parents, play and, from about age five, school. Never teachers or school before age five; never career, money deals or partners before fifteen.",
    "9. Kind, honest, no fear, no guarantees; never assume gender, job, marriage or children as facts; the only numbers are the months and years given.",
    `10. HARD BAN. These words and phrases must not appear anywhere in your output, in any form or inflection (talked, talks, steadily, journeys and energetic count too): ${BANNED.join(", ")}. Before you answer, reread every title, verdict, story, tip, line and the suggestion; if any banned or relation word appears, rewrite that sentence before you output.`,
    V7_LANG[L],
  ].join("\n");
}
const S = { type: "string" };
const O = (props: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(props), properties: props });
const A = (item: Record<string, unknown>, ids: string[]) => ({ type: "array", minItems: ids.length, maxItems: ids.length, items: item });
const head = (g: G) => `PERSON: age now ${g.ageNow}. Lagna (rising sign) ${cap(g.lagna)}; Moon sign ${cap(g.moonSign)}${g.star ? `; birth star ${g.star.name}, ruled by ${g.star.lord}` : ""}. Today: ${monYr(g.nowMs)}.`;
const j = (x: unknown) => JSON.stringify(x);
/** What the writer sees per card: meaning-level facts only (no relation wording, no tables). */
const mdIn = (m: CardFacts["mds"][number]) => ({ id: m.id, section: m.section, when: m.when, ages: m.ages, stage: m.stage, tense: m.tense, tone: m.tone, planet: m.planet, stands_for: m.one_line, job_meaning: m.job_meaning, tone_reasons: m.tone_reasons, key_event: m.key_event });
const adIn = (a: CardFacts["mds"][number]["ads"][number]) => ({ id: a.id, when: a.when, age: a.age, stage: a.stage, tense: a.tense, tone: a.tone, planet: a.planet, job: a.job, along_effect: a.along_effect, yogas: a.yogas, theme: a.theme, key_moment: a.key_moment });
const slIn = (x: CardFacts["slices"][number]) => ({ id: x.id, planet: x.planet, when: x.when, tense: x.tense, tone: x.tone, job: x.job, along_effect: x.along_effect, key_moment: x.key_moment });
/** Batched writer requests (parallel): Mahadasha verdicts; one batch per Mahadasha with detailed sub-phases; current slices. */
export function buildRequests(g: G, L: ReadingLocale) {
  const F = cardFacts(g);
  const sysT = sys(L);
  const reqs: { name: string; system: string; user: string; schema: Record<string, unknown> }[] = [];
  const mdIds = F.mds.map((m) => m.id);
  reqs.push({ name: "mds", system: sysT, user: `${head(g)}\n\nTASK: write title and verdict for every Mahadasha card.\n\nCARDS:\n${F.mds.map((m) => j(mdIn(m))).join("\n")}`, schema: O({ mds: A(O({ id: { type: "string", enum: mdIds }, title: S, verdict: S }), mdIds) }) });
  for (const m of F.mds) {
    const ads = m.ads.filter((a) => a.detail);
    if (!ads.length) continue;
    const ids = ads.map((a) => a.id);
    const isCur = m.section === "current";
    reqs.push({ name: `ads_${m.id}`, system: sysT, user: `${head(g)}\n\nMAIN PHASE: ${m.planet}, ${m.when}, tone ${m.tone}.\n\nTASK: write title, story and tip for every Antardasha card below (in order).${isCur ? " Also write now_suggestion for the current one." : ""}\n\nCARDS:\n${ads.map((a) => j(adIn(a))).join("\n")}`,
      schema: O({ ads: A(O({ id: { type: "string", enum: ids }, title: S, story: S, tip: S }), ids), ...(isCur ? { now_suggestion: S } : {}) }) });
  }
  const sl = F.slices.map((x) => x.id);
  if (sl.length) {
    const curAd = F.mds.flatMap((m) => m.ads).find((a) => a.tense === "current");
    reqs.push({ name: "slices", system: sysT, user: `${head(g)}\n\nCURRENT ANTARDASHA: ${curAd ? `${curAd.planet}, ${curAd.when}` : ""}.\n\nTASK: write title and a two-sentence line for each Pratyantar (small slice) inside it.\n\nCARDS:\n${F.slices.map((x) => j(slIn(x))).join("\n")}`,
      schema: O({ slices: A(O({ id: { type: "string", enum: sl }, title: S, line: S }), sl) }) });
  }
  return { reqs, F };
}
/** Input-side guard (no output filtering): the facts sent to the writer must not themselves carry a banned word. */
export function bannedInFacts(reqs: { user: string }[]) {
  const hits: string[] = [];
  for (const q of reqs) { const body = q.user.toLowerCase(); for (const b of BANNED) if (new RegExp(`\\b${b.replace(/[-]/g, "\\-")}`).test(body)) hits.push(b); }
  return [...new Set(hits)];
}
function merge(outs: Record<string, unknown>[]) {
  const o: Record<string, unknown> = { mds: [], ads: [], slices: [], now_suggestion: "" };
  for (const x of outs) {
    if (Array.isArray(x.mds)) (o.mds as unknown[]).push(...x.mds);
    if (Array.isArray(x.ads)) (o.ads as unknown[]).push(...x.ads);
    if (Array.isArray(x.slices)) (o.slices as unknown[]).push(...x.slices);
    if (typeof x.now_suggestion === "string" && x.now_suggestion) o.now_suggestion = x.now_suggestion;
  }
  return o;
}
export function assemble(g: G, L: ReadingLocale, outs: Record<string, unknown>[], F?: CardFacts) {
  const o = merge(outs);
  F = F ?? cardFacts(g);
  const mt = new Map(((o.mds ?? []) as { id: string; title: string; verdict: string }[]).map((x) => [x.id, x]));
  const at = new Map(((o.ads ?? []) as { id: string; title: string; story: string; tip: string }[]).map((x) => [x.id, x]));
  const st = new Map(((o.slices ?? []) as { id: string; title: string; line: string }[]).map((x) => [x.id, x]));
  return {
    version: GUIDE_VERSION, locale: L, at: new Date().toISOString(), now_iso: iso(g.nowMs), age_now: g.ageNow,
    lagna: cap(g.lagna), moon_sign: cap(g.moonSign), star: g.star, walk: g.walk,
    areas: AREAS.map((a) => ({ name: a.name[L], vedic: a.vedic })),
    events: F.events.map((x) => ({ kind: x.k, when: x.when, event: x.name, meaning: x.mean, start_iso: iso(x.s), end_iso: iso(x.e) })),
    mds: g.mds.map((m, i) => {
      const fm = F!.mds[i];
      return {
        id: m.id, planet: m.planet, start_iso: iso(m.s), end_iso: iso(m.e), age_from: m.age0, age_to: m.age1, tense: m.tense, section: m.section, tone: m.tone,
        one_line: fm.one_line, job: fm.job, placed: fm.placed, best_heavy: fm.best_heavy, sky: fm.sky.map(({ s: _s, ...r }) => r),
        // kept for the current UI until it renders the new blocks
        good_at: GOOD_AT[m.planet][L], nature: NATURE(g.E, m.planet)[L], rules: areaList(m.rules, L), sits: AREAS[m.sits - 1].name[L], dignity: m.dignity ? DIGNITY[m.dignity]?.[L] ?? "" : "", moon: MOON_REL(m.moonN)[L], yogas: fm.yogas,
        title: mt.get(m.id)?.title ?? "", verdict: mt.get(m.id)?.verdict ?? "", gist: mt.get(m.id)?.verdict ?? "",
        ads: m.ads.map((a, k) => {
          const fa = fm.ads[k];
          return {
            id: a.id, planet: a.planet, start_iso: iso(a.s), end_iso: iso(a.e), tense: a.tense, detail: a.detail, tone: a.tone,
            job: fa.job, along: fa.along, sky: fa.sky, theme: fa.theme,
            window: fa.window ? { month_iso: iso(fa.window.peak), area: fa.window.area, kind: "", why: fa.window.why } : null,
            good_at: GOOD_AT[a.planet][L], nature: NATURE(g.E, a.planet)[L], rules: areaList(a.rules, L), sits: AREAS[a.sits - 1].name[L], relation: fa.along,
            title: at.get(a.id)?.title ?? "", story: at.get(a.id)?.story ?? "", tip: at.get(a.id)?.tip ?? "",
            ...(a.tense === "current" ? {
              suggestion: String(o.now_suggestion ?? ""),
              slices: g.slices.map((s2, q) => ({ id: s2.id, planet: s2.lord, start_iso: iso(s2.s), end_iso: iso(s2.e), tense: s2.tense, tone: s2.tone, job: F!.slices[q].job, relation: F!.slices[q].along, sky: F!.slices[q].sky, title: st.get(s2.id)?.title ?? "", line: st.get(s2.id)?.line ?? "" })),
            } : {}),
          };
        }),
      };
    }),
  };
}
export type LifeGuide = ReturnType<typeof assemble>;

type Row = { id: string; profile_id: string; locale: ReadingLocale; status: string; content: Record<string, unknown> | null; facts: V2Facts | null; updated_at: string };
export async function writeLifeGuide(admin: SupabaseClient, readingIds: string[], opts: { dryRun?: boolean; now?: string } = {}) {
  const t0 = Date.now();
  const { data } = await admin.from("readings").select("id, profile_id, locale, status, content, facts, updated_at").in("id", readingIds);
  const rows = ((data ?? []) as Row[]).filter((r) => r.status === "ready" && r.facts?.chart && r.content);
  if (!rows.length || rows.length !== readingIds.length) return { ok: false, error: "not_ready_or_missing" };
  if (new Set(rows.map((r) => r.profile_id)).size !== 1) return { ok: false, error: "mixed_profiles" };
  if (!v7Allowed(rows[0].profile_id)) return { ok: false, error: "not_allowlisted" };
  const nowMs = opts.now ? Date.parse(opts.now) : Date.now();
  const base = rows.find((r) => r.locale === "en") ?? rows[0];
  const g = buildGuide(base.facts!, nowMs);
  if (!g) return { ok: false, error: "no_engine" };
  const tot = { cost: 0, calls: 0 };
  const results = await Promise.all(rows.map(async (r) => {
    const ctx: Ctx = { admin, profileId: r.profile_id, readingId: r.id, L: r.locale, tot, ids: [] };
    const { reqs, F } = buildRequests(g, r.locale);
    const outs = await Promise.all(reqs.map((q) => call(ctx, q.system, q.user, `v7_guide_${q.name}`, q.schema, 12000, () => [], "medium", true)));
    if (outs.some((x) => !x.out)) return { r, guide: null, flags: [{ at: "write", reason: "missing" }] as Flag[] };
    return { r, guide: assemble(g, r.locale, outs.map((x) => x.out!), F), flags: [] as Flag[] };
  }));
  const summary = {
    total_ms: Date.now() - t0, cost_usd: Number(tot.cost.toFixed(5)), calls: tot.calls, age_now: g.ageNow,
    mds: g.mds.map((m) => `${m.planet}:${m.section}:${monYr(m.s)}-${monYr(m.e)}:detail=${m.ads.filter((a) => a.detail).length}`),
    per_locale: results.map((x) => ({ locale: x.r.locale, ok: !!x.guide, flags: x.flags.map((f) => `${f.at}:${f.reason}${f.hit ? `(${f.hit})` : ""}`) })),
  };
  if (opts.dryRun) return { ok: true, dry_run: true, ...summary, preview: results.map((x) => x.guide) };
  const saved: string[] = [];
  for (const x of results) {
    if (!x.guide) continue;
    let cur = { content: x.r.content!, updated_at: x.r.updated_at };
    for (let i = 0; i < 3; i++) {
      const v7 = (cur.content.v7 ?? {}) as Record<string, unknown>;
      const life = (v7.life ?? {}) as Record<string, unknown>;
      const { data: upd } = await admin.from("readings").update({ content: { ...cur.content, v7: { ...v7, life: { ...life, guide: x.guide } } }, updated_at: new Date().toISOString() }).eq("id", x.r.id).eq("updated_at", cur.updated_at).eq("status", "ready").select("id");
      if ((upd ?? []).length) { saved.push(x.r.id); break; }
      const { data: fresh } = await admin.from("readings").select("content, updated_at").eq("id", x.r.id).maybeSingle();
      if (!fresh) break;
      cur = fresh as { content: Record<string, unknown>; updated_at: string };
    }
  }
  return { ok: saved.length === results.length, saved, ...summary };
}

/** Rollback: drop content.v7.life.guide (life.pro or the v7.2 map shows again). */
export async function removeLifeGuide(admin: SupabaseClient, readingId: string) {
  const { data } = await admin.from("readings").select("id, content, updated_at").eq("id", readingId).maybeSingle();
  const r = data as { id: string; content: Record<string, unknown> | null; updated_at: string } | null;
  const v7 = (r?.content?.v7 ?? null) as Record<string, unknown> | null;
  const life = (v7?.life ?? null) as Record<string, unknown> | null;
  if (!r || !life?.guide) return { ok: false, error: "no_guide" };
  const { guide: _g, ...rest } = life;
  const { data: upd } = await admin.from("readings").update({ content: { ...r.content, v7: { ...v7, life: rest } }, updated_at: new Date().toISOString() }).eq("id", r.id).eq("updated_at", r.updated_at).select("id");
  return (upd ?? []).length ? { ok: true } : { ok: false, error: "concurrent_update" };
}
