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

export const GUIDE_VERSION = "guide2";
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
  ? "Saturn is crossing your Moon sign zone (Sade Sati, a seven-and-a-half-year test), so keep routines steady."
  : n === 4 || n === 8 ? "Saturn sits in a heavy spot from your Moon sign (Ashtama or Ardhashtama Shani), so go slow with big risks."
  : [3, 6, 11].includes(n) ? "Saturn's present walk sits well from your Moon sign, so steady work pays."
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

// ---------------------------------------------------------------- v2 fact sheet (t172u): richer, card-level facts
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
/** Sign position of b counted from a, in plain words (no numbers). */
export const posWord = (n: number, a: string) =>
  n === 1 ? `sits in the same sign as ${a} (together)` : [4, 7, 10].includes(n) ? `stands at a strong angle from ${a} (kendra: active, visible results)`
  : n === 5 || n === 9 ? `sits in a friendly trine from ${a} (trikona: the two help each other)` : n === 2 || n === 11 ? `sits in a gains position from ${a} (money and support flow)`
  : n === 3 ? `sits in an effort position from ${a} (results come by pushing)` : n === 6 ? `sits in a strained position from ${a} (sixth-type: work, rivals, health upkeep)`
  : n === 8 ? `sits in a hidden position from ${a} (eighth-type: sudden turns, slow results)` : `sits in a draining position from ${a} (twelfth-type: spending, distance, rest)`;
const FRIEND_WORD: Record<string, string> = { friend: "a natural friend", enemy: "a natural rival", neutral: "neutral", self: "itself" };
/** Short strengths per planet, by life area it is aimed at (context-aware "what it brings"). */
const SHORT_KARAKA: Record<string, string> = {
  Sun: "confidence and standing", Moon: "feelings and care", Mars: "drive and courage", Mercury: "skill, words and trade", Jupiter: "wisdom and good counsel",
  Venus: "comfort, love and reward", Saturn: "discipline and lasting results", Rahu: "ambition and unusual openings", Ketu: "detachment and deep focus",
};
const AREA_SHORT = ["your body and habits", "family money and speech", "courage, siblings and short trips", "home and peace of mind", "children, creativity and study",
  "daily work and health", "partner and agreements", "sudden changes and shared money", "luck, teachers and long journeys", "career and reputation", "income and friends", "rest, spending and far places"];
/** Concrete nouns per life area (word bank). Each card gets two unused ones from its own areas. */
const AREA_NOUNS: string[][] = [
  ["a fitness habit", "a new look", "sleep timing", "a health check"], ["a family meal", "a savings account", "a careful word at home", "a gold purchase"],
  ["a sibling's call", "a short road trip", "a bold message", "a new skill class"], ["a house repair", "your mother's health", "a vehicle", "a property paper"],
  ["a course or exam", "a child's milestone", "a creative project", "a mentor's book"], ["a deadline", "a difficult colleague", "a loan instalment", "a clinic visit"],
  ["a partner's plans", "a contract", "a business tie-up", "a family match talk"], ["an insurance claim", "a sudden change", "in-laws' money", "a private worry"],
  ["a teacher", "a pilgrimage", "a long-distance trip", "a father's advice"], ["a promotion", "a new role", "a public post", "a boss's review"],
  ["a raise", "a friend's referral", "an elder sibling", "a wish list"], ["a foreign visa", "a hospital bill", "a quiet retreat", "a big purchase"],
];
const PLANET_VERB: Record<string, string> = {
  Sun: "puts you in front", Moon: "makes it personal", Mars: "pushes you to act", Mercury: "makes you think and talk it through", Jupiter: "widens and guides",
  Venus: "rewards and softens", Saturn: "slows down and makes it solid", Rahu: "magnifies and pulls you outward", Ketu: "strips back and turns you inward",
};
/** Generic phrases the writer must never use (from the t171u audit). */
export const BANNED = ["conversation", "talk", "discussion", "sit-down", "check-in", "steady", "steadily", "quiet focus", "with care", "patience", "brings you joy",
  "wider horizons", "the path", "journey", "chapter", "stretch", "energy", "focus on", "a sense of", "may have", "might have", "could have", "comes into focus", "in the picture",
  "position from", "shared focus", "around this time", "phone aside", "stretch your legs", "self-care", "growth", "blessing", "universe"];
const TP_WHY: Record<string, string> = {
  jret: "Jupiter returns to its birth sign (twelve-year cycle)", sret: "Saturn returns to its birth sign (thirty-year cycle)", sade_end: "the seven-and-a-half-year Saturn test (Sade Sati) ends",
  change: "a new Antardasha begins nearby", helper: "your chart's best helper or own guide is running", double: "Jupiter and Saturn together touch the area (double transit)",
};

/** Dated slow-planet events from the monthly table, read from the Moon sign (Gochara), merged across retrograde flicker. */
function transitEvents(g: G) {
  const E = g.E, moon = E.nat.Moon ?? 0;
  const out: { k: string; label: string; s: number; e: number }[] = [];
  const m0 = Math.max(mi(E.birth), 0), m1 = Math.min(mi(E.birth + LAST_AGE * YR), 70 * 12 - 1);
  const push = (k: string, label: string, test: (m: number) => boolean) => {
    let cur: { s: number; e: number } | null = null;
    for (let m = m0; m <= m1; m++) {
      if (test(m)) { if (cur && m - cur.e <= 8) cur.e = m; else { cur = { s: m, e: m }; out.push({ k, label, s: Date.UTC(1990 + Math.floor(m / 12), m % 12, 1), e: 0, _c: cur } as never); } }
    }
  };
  push("sade_sati", "Sade Sati: Saturn crosses your Moon-sign zone (a seven-and-a-half-year test of duty and endurance)", (m) => [12, 1, 2].includes(nth(moon, saAt(m))));
  push("ashtama", "Ashtama Shani: Saturn walks the hidden spot from your Moon (slow results, health and money need care)", (m) => nth(moon, saAt(m)) === 8);
  push("ardhashtama", "Ardhashtama Shani: Saturn walks the home spot from your Moon (home and peace of mind need care)", (m) => nth(moon, saAt(m)) === 4);
  push("j_return", "Jupiter returns to its birth sign, over your Moon too (a twelve-year reset of luck and learning)", (m) => juAt(m) === E.nat.Jupiter);
  push("s_return", "Saturn returns to its birth sign (the thirty-year duty cycle comes round)", (m) => saAt(m) === E.nat.Saturn);
  for (const x of out as unknown as { s: number; e: number; _c: { s: number; e: number } }[]) { const c = x._c; x.s = Date.UTC(1990 + Math.floor(c.s / 12), c.s % 12, 1); x.e = Date.UTC(1990 + Math.floor(c.e / 12), c.e % 12, 28); delete (x as { _c?: unknown })._c; }
  return out.filter((x) => x.s > E.birth + YR / 2).sort((a, b) => a.s - b.s);
}
function yogasOf(g: G, p: string) {
  const c = g.E.c;
  const out: string[] = [];
  for (const y of c.yogas) if (y.planets.includes(p as Planet)) {
    const k = y.id.replace(/^y:/, "").split(":")[0];
    out.push(k === "gajakesari" ? "Gajakesari yoga (Jupiter with the Moon: good name, wise counsel, protection)"
      : k === "budha_aditya" ? "Budha-Aditya yoga (Sun with Mercury: sharp mind, skill with words)"
      : k === "sasa" ? "Sasa yoga (strong Saturn in its own sign at an angle: authority through discipline)"
      : k === "yogakaraka" ? "Yogakaraka (it rules both a lucky area and a strong area, so it lifts career and children/creativity together)"
      : y.hint);
  }
  return out;
}
function cardFacts(g: G) {
  const E = g.E, moon = E.nat.Moon ?? 0;
  const ev = transitEvents(g);
  const used = new Set<string>();
  const nounsFor = (hs: number[]) => {
    const pick: string[] = [];
    for (let round = 0; round < 4 && pick.length < 2; round++) for (const h of hs) { const n = AREA_NOUNS[h - 1]?.[round]; if (n && !used.has(n) && pick.length < 2) { pick.push(n); used.add(n); } }
    return pick;
  };
  const evIn = (s: number, e: number) => ev.filter((x) => x.s < e && x.e > s).map((x) => ({ k: x.k, label: x.label, from: monYr(x.s), to: monYr(x.e), s: x.s, e: x.e }));
  const pFacts = (p: string) => {
    const pc = E.c.planets[p];
    const r = Object.entries(E.lords).filter(([, l]) => l === p).map(([h]) => Number(h));
    return {
      planet: p, good_at: GOOD_AT[p].en, rules: r.map((h) => AREAS[h - 1].name.en), sits: AREAS[(E.house[p] ?? 1) - 1].name.en,
      strength: pc?.dignity ? DIGNITY[pc.dignity]?.en ?? "" : "", with: (pc?.with ?? []).join(" & "), yogas: yogasOf(g, p), nature: NATURE(E, p).en,
      from_moon: MOON_REL(nth(moon, E.nat[p] ?? 0)).en, star_lord: g.star?.lord === p, acts: PLANET_VERB[p],
    };
  };
  const mds = g.mds.map((m) => ({
    id: m.id, section: m.section, when: `${monYr(m.s)} to ${monYr(m.e)}`, ages: `${m.age0}-${m.age1}`, stage: stage(m.age0), tense: m.tense, tone: m.tone,
    ...pFacts(m.planet), events: evIn(m.s, m.e).map((x) => `${x.label}: ${x.from} to ${x.to}`),
    ads: m.ads.map((a) => {
      const n = nth(E.nat[m.planet] ?? 0, E.nat[a.planet] ?? 0);
      const mdRules = Object.entries(E.lords).filter(([, l]) => l === m.planet).map(([h]) => Number(h));
      const shared = a.rules.filter((h) => mdRules.includes(h) || h === m.sits).map((h) => AREAS[h - 1].name.en);
      const tp = g.P.tps.find((x) => x.peak >= a.s && x.peak < a.e);
      const focusH = [...new Set([...a.rules, a.sits])];
      return {
        id: a.id, detail: a.detail, when: `${monYr(a.s)} to ${monYr(a.e)}`, age: Math.max(0, Math.floor((a.s - E.birth) / YR)), stage: stage(Math.max(0, Math.floor((a.s - E.birth) / YR))), tense: a.tense, tone: a.tone,
        ...pFacts(a.planet),
        with_main: a.planet === m.planet ? `Its own sub-phase: ${m.planet} acts at double strength here, its themes undiluted.` : `${a.planet} ${posWord(n, m.planet)}; ${m.planet} treats ${a.planet} as ${FRIEND_WORD[friendOf(m.planet, a.planet)]}.`,
        shared_areas: shared, brings_here: `${a.planet} brings ${SHORT_KARAKA[a.planet]}, aimed here at ${focusH.map((h) => AREA_SHORT[h - 1]).slice(0, 2).join(" and ")}, inside ${m.planet}'s phase.`,
        theme: a.detail ? nounsFor(focusH) : [],
        window: tp ? { when: monYr(tp.peak), area: AREA_PLAIN[tp.area] ?? tp.area, why: tp.why.map((w) => TP_WHY[w.k]).filter(Boolean) } : null,
        events: evIn(a.s, a.e).map((x) => `${x.label}: ${x.from} to ${x.to}`),
        pos: n, friend: friendOf(m.planet, a.planet),
      };
    }),
  }));
  const cur = g.P.cur;
  const slices = g.slices.map((x) => ({
    id: x.id, planet: x.lord, when: `${monYr(x.s)} to ${monYr(x.e)}`, tense: x.tense, tone: x.tone,
    rules: Object.entries(E.lords).filter(([, l]) => l === x.lord).map(([h]) => AREAS[Number(h) - 1].name.en), sits: AREAS[(E.house[x.lord] ?? 1) - 1].name.en,
    with_sub: x.lord === cur?.ad ? `Its own slice: ${x.lord} at double strength.` : `${x.lord} ${posWord(nth(E.nat[cur?.ad ?? "Sun"] ?? 0, E.nat[x.lord] ?? 0), cur?.ad ?? "")}; ${cur?.ad} treats it as ${FRIEND_WORD[friendOf(cur?.ad ?? "", x.lord)]}.`,
    acts: PLANET_VERB[x.lord], events: evIn(x.s, x.e).map((y) => `${y.label}: ${y.from} to ${y.to}`),
  }));
  return { mds, slices, events: ev.map((x) => ({ ...x, from: monYr(x.s), to: monYr(x.e) })) };
}
export type CardFacts = ReturnType<typeof cardFacts>;

function sys(L: ReadingLocale) {
  return [
    "You are a seasoned Vedic astrologer writing one person's Life map for a mobile app. Output JSON only, matching the schema.",
    "Each card comes with a FACT SHEET computed from the birth chart. The app already prints the dates, the life-area chips, the strength, the yogas and the transit chips beside your words; your job is to explain what those facts MEAN for this person's life, like a family astrologer who knows the chart well.",
    "HOW TO READ A CARD:",
    "- Mahadasha (main phase): the planet's life areas (what it rules for this chart), where it sits, how strong it is, its yogas and how it sits from the Moon decide the whole phase. Say WHY, using one or two of those facts by name in plain words.",
    "- Antardasha (sub-phase): read the sub-phase planet through its own life areas, then through with_main (its sign position from the main planet and whether the main planet treats it as friend, rival or neutral), and shared_areas. A friendly trine or gains position with a friend = smooth; a strained, hidden or draining position or a rival = friction. Name that dynamic in plain words once.",
    "- A window (Jupiter and Saturn together) or a dated transit event inside the card is the concrete event of the card: name it with its month and year as given.",
    "- theme: build the card's everyday scene around these concrete things (you may use one or both). This keeps every card different.",
    "RULES:",
    "1. Exactly two full sentences per story, slice line and Mahadasha gist (gists may have three). Titles: 2-4 words, no planet names.",
    "2. Planet names welcome. Light Vedic terms allowed with a short plain gloss in brackets the first time on that card: Mahadasha (main phase), Antardasha (sub-phase), Pratyantar (small slice), Lagna (rising sign), Yogakaraka, Gajakesari, Sasa, Budha-Aditya, Sade Sati, Ashtama Shani. Never house numbers, 'Nth house', 'lord of', degrees, scores or percentages.",
    "3. TENSE: past cards reflect with confidence, past tense, as what the chart shows that time was about and what it changed; never hedge (no may have, might have, could have, perhaps), never advise. The current card is present tense. Future cards use may or can.",
    "4. tip: empty string for past cards; one practical sentence starting with a verb for current and future cards, tied to the card's own planet and theme (never generic wellness or phone advice).",
    "5. now_suggestion: one gentle sentence for the current Antardasha that uses a different theme from its story and tip.",
    "6. Early years (childhood ages): speak of home, school, parents and play, never jobs, money deals or partners.",
    "7. Never repeat a title, an opening of three words, or a key noun across cards; every card uses its own planet's way of acting (acts) and its own theme.",
    "8. Kind, honest, no fear, no guarantees, never assume gender, job, marriage or children as facts; numbers only as the months and years given.",
    `9. BANNED words and phrases (never write them): ${BANNED.join(", ")}.`,
    V7_LANG[L],
  ].join("\n");
}
const S = { type: "string" };
const O = (props: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(props), properties: props });
const A = (item: Record<string, unknown>, ids: string[]) => ({ type: "array", minItems: ids.length, maxItems: ids.length, items: item });
const head = (g: G) => `PERSON: age now ${g.ageNow}. Lagna (rising sign) ${cap(g.lagna)}; Moon sign ${cap(g.moonSign)}${g.star ? `; birth star ${g.star.name}, ruled by ${g.star.lord}` : ""}. Today: ${monYr(g.nowMs)}.\nTRANSITS NOW: ${g.walk.jupiter} ${g.walk.saturn}`;
const j = (x: unknown) => JSON.stringify(x);
const strip = (m: CardFacts["mds"][number]) => { const { ads: _a, ...rest } = m; return rest; };
const stripAd = (a: CardFacts["mds"][number]["ads"][number]) => { const { detail: _d, pos: _p, friend: _f, ...rest } = a; return rest; };
/** Batched writer requests (parallel): Mahadasha gists; one batch per Mahadasha with detailed sub-phases; current slices + suggestion. */
export function buildRequests(g: G, L: ReadingLocale) {
  const F = cardFacts(g);
  const sysT = sys(L);
  const reqs: { name: string; system: string; user: string; schema: Record<string, unknown> }[] = [];
  const mdIds = F.mds.map((m) => m.id);
  reqs.push({ name: "mds", system: sysT, user: `${head(g)}\n\nTASK: write title and gist for every Mahadasha card.\n\nCARDS:\n${F.mds.map((m) => j(strip(m))).join("\n")}`, schema: O({ mds: A(O({ id: { type: "string", enum: mdIds }, title: S, gist: S }), mdIds) }) });
  for (const m of F.mds) {
    const ads = m.ads.filter((a) => a.detail);
    if (!ads.length) continue;
    const ids = ads.map((a) => a.id);
    const isCur = m.section === "current";
    reqs.push({ name: `ads_${m.id}`, system: sysT, user: `${head(g)}\n\nMAIN PHASE: ${j(strip(m))}\n\nTASK: write title, story and tip for every Antardasha card below (in order).${isCur ? " Also write now_suggestion for the current one." : ""}\n\nCARDS:\n${ads.map((a) => j(stripAd(a))).join("\n")}`,
      schema: O({ ads: A(O({ id: { type: "string", enum: ids }, title: S, story: S, tip: S }), ids), ...(isCur ? { now_suggestion: S } : {}) }) });
  }
  const sl = F.slices.map((x) => x.id);
  if (sl.length) {
    const curAd = F.mds.flatMap((m) => m.ads).find((a) => a.tense === "current");
    reqs.push({ name: "slices", system: sysT, user: `${head(g)}\n\nCURRENT ANTARDASHA: ${j(curAd ? stripAd(curAd) : {})}\n\nTASK: write title and a two-sentence line for each Pratyantar (small slice) inside it.\n\nCARDS:\n${F.slices.map((x) => j(x)).join("\n")}`,
      schema: O({ slices: A(O({ id: { type: "string", enum: sl }, title: S, line: S }), sl) }) });
  }
  return { reqs, F };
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
  const mt = new Map(((o.mds ?? []) as { id: string; title: string; gist: string }[]).map((x) => [x.id, x]));
  const at = new Map(((o.ads ?? []) as { id: string; title: string; story: string; tip: string }[]).map((x) => [x.id, x]));
  const st = new Map(((o.slices ?? []) as { id: string; title: string; line: string }[]).map((x) => [x.id, x]));
  return {
    version: GUIDE_VERSION, locale: L, at: new Date().toISOString(), now_iso: iso(g.nowMs), age_now: g.ageNow,
    lagna: cap(g.lagna), moon_sign: cap(g.moonSign), star: g.star, walk: g.walk,
    areas: AREAS.map((a) => ({ name: a.name[L], vedic: a.vedic })),
    events: F.events.map((x) => ({ kind: x.k, label: x.label, start_iso: iso(x.s), end_iso: iso(x.e) })),
    mds: g.mds.map((m, i) => {
      const fm = F!.mds[i];
      return {
        id: m.id, planet: m.planet, start_iso: iso(m.s), end_iso: iso(m.e), age_from: m.age0, age_to: m.age1, tense: m.tense, section: m.section, tone: m.tone,
        good_at: GOOD_AT[m.planet][L], nature: NATURE(g.E, m.planet)[L], rules: areaList(m.rules, L), sits: AREAS[m.sits - 1].name[L], dignity: m.dignity ? DIGNITY[m.dignity]?.[L] ?? "" : "", moon: MOON_REL(m.moonN)[L],
        yogas: fm.yogas, events: fm.events,
        title: mt.get(m.id)?.title ?? "", gist: mt.get(m.id)?.gist ?? "",
        ads: m.ads.map((a, k) => {
          const fa = fm.ads[k];
          return {
            id: a.id, planet: a.planet, start_iso: iso(a.s), end_iso: iso(a.e), tense: a.tense, detail: a.detail, tone: a.tone,
            good_at: fa.brings_here, nature: NATURE(g.E, a.planet)[L], rules: areaList(a.rules, L), sits: AREAS[a.sits - 1].name[L], relation: fa.with_main,
            yogas: fa.yogas, events: fa.events, theme: fa.theme,
            window: fa.window ? { month_iso: iso(g.P.tps.find((x) => x.peak >= a.s && x.peak < a.e)!.peak), area: fa.window.area, kind: "", why: fa.window.why } : null,
            title: at.get(a.id)?.title ?? "", story: at.get(a.id)?.story ?? "", tip: at.get(a.id)?.tip ?? "",
            ...(a.tense === "current" ? {
              suggestion: String(o.now_suggestion ?? ""),
              slices: g.slices.map((s2, q) => ({ id: s2.id, planet: s2.lord, start_iso: iso(s2.s), end_iso: iso(s2.e), tense: s2.tense, tone: s2.tone, relation: F!.slices[q].with_sub, title: st.get(s2.id)?.title ?? "", line: st.get(s2.id)?.line ?? "" })),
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
