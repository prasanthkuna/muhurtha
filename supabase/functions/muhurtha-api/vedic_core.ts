/**
 * MUH-16 guide4 (t180u): ONE chart-generic Vedic fact engine. Works for any Lagna and any chart; nothing here
 * knows about a particular person. Input = sidereal (Lahiri) natal positions from grahas.ts (MEAN node) plus
 * the birth instant; output = every fact the Life map shows. The writer (life_guide.ts) only turns these
 * facts into plain words. Conventions (documented in RULES below and in notes/muh16/guide4/RULES.md):
 *  - Whole-sign houses from the Lagna; Moon chart when the birth time is not exact.
 *  - Natural friendship (naisargika maitri, BPHS). Rahu behaves like Saturn and Ketu like Mars
 *    ("Shanivat Rahu, Kujavat Ketu"): their own friendships copy those planets, and other planets regard
 *    them as they regard Saturn / Mars.
 *  - Graha drishti: every planet the 7th; Mars also 4th and 8th; Jupiter 5th and 9th; Saturn 3rd and 10th;
 *    Rahu and Ketu 5th, 7th and 9th (the common Jupiter-like convention).
 *  - Functional nature per Lagna (BPHS ch. 34 summary): Lagna lord good; lord of a kendra AND a trikona =
 *    Yogakaraka; trikona lords good; lords of 3/6/11 demanding; 8th lord demanding except Sun/Moon;
 *    natural benefics owning only kendras turn neutral (kendradhipati dosha); natural malefics owning only
 *    kendras turn helpful; 2nd/12th lords neutral (take the colour of their other house).
 *  - Combustion orbs (Surya Siddhanta): Moon 12°, Mars 17°, Mercury 14° (12° retro), Jupiter 11°,
 *    Venus 10° (8° retro), Saturn 15°.
 *  - Atmakaraka: 7-karaka Jaimini scheme (Sun..Saturn; highest degree within its sign).
 *  - Ashtakavarga: BPHS benefic-point tables (totals Sun 48, Moon 49, Mars 39, Mercury 54, Jupiter 56,
 *    Venus 52, Saturn 39; SAV 337). A Saturn/Jupiter transit sign with 0-3 points in the planet's own
 *    Bhinnashtakavarga is graded hard, 4 mixed, 5-8 soft.
 *  - Vimshottari from the Moon's longitude, 365.2425-day years.
 *  - Excluded on purpose: longevity, maraka.
 */
import { GRAHA_KEYS, type GrahaKey, siderealLon } from "./grahas.ts";

export type P = GrahaKey;
export const SIGN_EN = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
export const LORD: P[] = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
export const NAK_EN = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"];
export const DASHA_ORDER: P[] = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
export const DASHA_YEARS: Record<P, number> = { Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7, Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17 };
export const YR = 365.2425 * 86400000;
const SEVEN: P[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];
const EXALT: Partial<Record<P, number>> = { Sun: 0, Moon: 1, Mars: 9, Mercury: 5, Jupiter: 3, Venus: 11, Saturn: 6 };
const EXALT_UPTO: Partial<Record<P, number>> = { Moon: 3, Mercury: 15 };
const MOOLA: Partial<Record<P, [number, number, number]>> = { Sun: [4, 0, 20], Moon: [1, 3, 30], Mars: [0, 0, 12], Mercury: [5, 15, 20], Jupiter: [8, 0, 10], Venus: [6, 0, 15], Saturn: [10, 0, 20] };
const NAT_BENEFIC = new Set<P>(["Jupiter", "Venus", "Mercury", "Moon"]);
const COMBUST: Partial<Record<P, [number, number]>> = { Moon: [12, 12], Mars: [17, 17], Mercury: [14, 12], Jupiter: [11, 11], Venus: [10, 8], Saturn: [15, 15] };
const KENDRA = [1, 4, 7, 10], TRIKONA = [1, 5, 9], DUSTHANA = [6, 8, 12];

// ---------------------------------------------------------------- friendship
const NF: Record<string, { f: P[]; e: P[] }> = {
  Sun: { f: ["Moon", "Mars", "Jupiter"], e: ["Venus", "Saturn"] },
  Moon: { f: ["Sun", "Mercury"], e: [] },
  Mars: { f: ["Sun", "Moon", "Jupiter"], e: ["Mercury"] },
  Mercury: { f: ["Sun", "Venus"], e: ["Moon"] },
  Jupiter: { f: ["Sun", "Moon", "Mars"], e: ["Mercury", "Venus"] },
  Venus: { f: ["Mercury", "Saturn"], e: ["Sun", "Moon"] },
  Saturn: { f: ["Mercury", "Venus"], e: ["Sun", "Moon", "Mars"] },
};
/** Rahu behaves like Saturn, Ketu like Mars (both as viewer and as viewed). */
const proxy = (p: P): P => p === "Rahu" ? "Saturn" : p === "Ketu" ? "Mars" : p;
export type Friend = "self" | "friend" | "neutral" | "enemy";
export function natFriend(viewer: P, other: P): Friend {
  if (viewer === other) return "self";
  const a = proxy(viewer), b = proxy(other);
  if (a === b) return "friend";
  return NF[a].f.includes(b) ? "friend" : NF[a].e.includes(b) ? "enemy" : "neutral";
}

// ---------------------------------------------------------------- small helpers
const norm = (d: number) => ((d % 360) + 360) % 360;
export const nth = (from: number, to: number) => ((to - from + 12) % 12) + 1;
export type Dignity = "exalted" | "moolatrikona" | "own" | "friendly" | "neutral" | "enemy" | "debilitated" | "";
export function dignity(p: P, lon: number): Dignity {
  if (p === "Rahu" || p === "Ketu") return "";
  const s = Math.floor(norm(lon) / 30), d = norm(lon) % 30, ex = EXALT[p]!;
  if (s === ex && d < (EXALT_UPTO[p] ?? 30)) return "exalted";
  if (s === (ex + 6) % 12) return "debilitated";
  const m = MOOLA[p]!;
  if (s === m[0] && d >= m[1] && d < m[2]) return "moolatrikona";
  if (LORD[s] === p) return "own";
  const r = natFriend(p, LORD[s]);
  return r === "friend" ? "friendly" : r === "enemy" ? "enemy" : "neutral";
}
const strongDig = (d: Dignity) => d === "exalted" || d === "moolatrikona" || d === "own";
export const navamsa = (lon: number) => Math.floor(norm(lon) / (30 / 9)) % 12;
export function dasamsa(lon: number) {
  const s = Math.floor(norm(lon) / 30), part = Math.floor((norm(lon) % 30) / 3);
  return (s % 2 === 0 ? s + part : s + 8 + part) % 12;
}
export type Varga = "D1" | "D2" | "D3" | "D4" | "D7" | "D9" | "D10" | "D12";
/**
 * Divisional sign (0 = Aries) by the standard Parashari rules (BPHS):
 * D2 hora: odd signs Sun's Leo then Moon's Cancer, even signs the reverse (15 degrees each).
 * D3 drekkana: 10-degree parts go to the sign itself, the 5th and the 9th from it.
 * D4 chaturthamsa: 7.5-degree parts go to the sign, the 4th, the 7th and the 10th.
 * D7 saptamsa: odd signs count from the sign, even signs from the 7th.
 * D9 navamsa: fire signs from Aries, earth from Capricorn, air from Libra, water from Cancer.
 * D10 dasamsa: odd signs count from the sign, even signs from the 9th.
 * D12 dwadasamsa: 2.5-degree parts counted from the sign itself.
 */
export function vargaSign(lon: number, v: Varga): number {
  const l = norm(lon), s = Math.floor(l / 30), d = l % 30, odd = s % 2 === 0;
  switch (v) {
    case "D1": return s;
    case "D2": return odd === (d < 15) ? 4 : 3;
    case "D3": return (s + Math.floor(d / 10) * 4) % 12;
    case "D4": return (s + Math.floor(d / 7.5) * 3) % 12;
    case "D7": return ((odd ? s : s + 6) + Math.floor(d / (30 / 7))) % 12;
    case "D9": return navamsa(l);
    case "D10": return dasamsa(l);
    case "D12": return (s + Math.floor(d / 2.5)) % 12;
  }
}
/** Houses (counted from the planet) it aspects by graha drishti. */
export const ASPECT_N: Record<P, number[]> = { Sun: [7], Moon: [7], Mercury: [7], Venus: [7], Mars: [4, 7, 8], Jupiter: [5, 7, 9], Saturn: [3, 7, 10], Rahu: [5, 7, 9], Ketu: [5, 7, 9] };
const aspectsSign = (p: P, from: number, sign: number) => ASPECT_N[p].includes(nth(from, sign));

// ---------------------------------------------------------------- ashtakavarga (BPHS)
const REFS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Lagna"] as const;
const BAV_T: Record<string, number[][]> = {
  Sun: [[1, 2, 4, 7, 8, 9, 10, 11], [3, 6, 10, 11], [1, 2, 4, 7, 8, 9, 10, 11], [3, 5, 6, 9, 10, 11, 12], [5, 6, 9, 11], [6, 7, 12], [1, 2, 4, 7, 8, 9, 10, 11], [3, 4, 6, 10, 11, 12]],
  Moon: [[3, 6, 7, 8, 10, 11], [1, 3, 6, 7, 10, 11], [2, 3, 5, 6, 9, 10, 11], [1, 3, 4, 5, 7, 8, 10, 11], [1, 4, 7, 8, 10, 11, 12], [3, 4, 5, 7, 9, 10, 11], [3, 5, 6, 11], [3, 6, 10, 11]],
  Mars: [[3, 5, 6, 10, 11], [3, 6, 11], [1, 2, 4, 7, 8, 10, 11], [3, 5, 6, 11], [6, 10, 11, 12], [6, 8, 11, 12], [1, 4, 7, 8, 9, 10, 11], [1, 3, 6, 10, 11]],
  Mercury: [[5, 6, 9, 11, 12], [2, 4, 6, 8, 10, 11], [1, 2, 4, 7, 8, 9, 10, 11], [1, 3, 5, 6, 9, 10, 11, 12], [6, 8, 11, 12], [1, 2, 3, 4, 5, 8, 9, 11], [1, 2, 4, 7, 8, 9, 10, 11], [1, 2, 4, 6, 8, 10, 11]],
  Jupiter: [[1, 2, 3, 4, 7, 8, 9, 10, 11], [2, 5, 7, 9, 11], [1, 2, 4, 7, 8, 10, 11], [1, 2, 4, 5, 6, 9, 10, 11], [1, 2, 3, 4, 7, 8, 10, 11], [2, 5, 6, 9, 10, 11], [3, 5, 6, 12], [1, 2, 4, 5, 6, 7, 9, 10, 11]],
  Venus: [[8, 11, 12], [1, 2, 3, 4, 5, 8, 9, 11, 12], [3, 5, 6, 9, 11, 12], [3, 5, 6, 9, 11], [5, 8, 9, 10, 11], [1, 2, 3, 4, 5, 8, 9, 10, 11], [3, 4, 5, 8, 9, 10, 11], [1, 2, 3, 4, 5, 8, 9, 11]],
  Saturn: [[1, 2, 4, 7, 8, 10, 11], [3, 6, 11], [3, 5, 6, 10, 11, 12], [6, 8, 9, 10, 11, 12], [5, 6, 11, 12], [6, 11, 12], [3, 5, 6, 11], [1, 3, 4, 6, 10, 11]],
};

// ---------------------------------------------------------------- types
export type PlanetFacts = {
  p: P; lon: number; sign: number; deg: number; house: number; retro: boolean; dignity: Dignity; combust: boolean;
  nak: number; nakLord: P; pada: number; d9: number; d9Dig: "exalted" | "debilitated" | "own" | ""; vargottama: boolean; d10: number;
  edge: "start" | "end" | ""; rules: number[]; func: number; funcRule: string; aspects: number[]; aspectedBy: P[]; fromMoon: number; moonFriend: Friend;
  dispositor: P; neechaBhanga: string[];
};
export type Yoga = { key: string; name: string; planets: P[]; houses: number[]; cond: string; weak: string };
export type Seg = { lord: P; s: number; e: number };
export type Md = Seg & { ads: (Seg & { pds: Seg[] })[] };
export type Stay = { s: number; e: number };
export type TEvent = { k: "sade_sati" | "ashtama" | "ardhashtama" | "s_return" | "j_return"; who: "Saturn" | "Jupiter"; s: number; e: number; breaks: Stay[]; revisit: Stay | null; signs: number[]; bindus: number[]; grade: "hard" | "mixed" | "soft" };
export type Chart = {
  exact: boolean; lagna: number; lagnaDeg: number; ref: "lagna" | "moon"; birth: number; planets: Record<P, PlanetFacts>; lords: Record<number, P>;
  moonSign: number; moonNak: number; moonPada: number; yogas: Yoga[]; atmakaraka: P; amatyakaraka: P;
  bav: Record<string, number[]>; sav: number[]; mds: Md[]; stays: Record<"Jupiter" | "Saturn", { sign: number; s: number; e: number }[]>; events: TEvent[];
  d10: { lord10: P; sign: number; dig: string } | null;
};

// ---------------------------------------------------------------- functional nature
function funcOf(p: P, rules: number[]): { v: number; rule: string } {
  if (p === "Rahu" || p === "Ketu") return { v: 0, rule: "node" };
  const k = rules.some((h) => [4, 7, 10].includes(h)), t = rules.some((h) => [5, 9].includes(h));
  if (rules.includes(1)) return { v: 1, rule: "lagna" };
  if (k && t) return { v: 2, rule: "yogakaraka" };
  if (t) return { v: 1, rule: "trikona" };
  if (rules.some((h) => [3, 6, 11].includes(h))) return { v: -1, rule: "trishadaya" };
  if (rules.includes(8) && p !== "Sun" && p !== "Moon") return { v: -1, rule: "eighth" };
  if (rules.includes(8)) return { v: 0, rule: "eighth_exempt" };
  if (k) return NAT_BENEFIC.has(p) ? { v: 0, rule: "kendra_benefic" } : { v: 1, rule: "kendra_malefic" };
  return { v: 0, rule: "neutral" };
}

// ---------------------------------------------------------------- transits (ingress-precise, any chart)
function signAt(p: "Jupiter" | "Saturn", t: number) { return Math.floor(siderealLon(p, new Date(t)) / 30); }
export function staysOf(p: "Jupiter" | "Saturn", from: number, to: number) {
  const step = 5 * 86400000, out: { sign: number; s: number; e: number }[] = [];
  let t = from, cur = signAt(p, t), s0 = from;
  while (t < to) {
    const t2 = Math.min(to, t + step), s2 = signAt(p, t2);
    if (s2 !== cur) {
      let a = t, b = t2;
      while (b - a > 3600000) { const m = (a + b) / 2; if (signAt(p, m) === cur) a = m; else b = m; }
      out.push({ sign: cur, s: s0, e: b }); s0 = b; cur = s2;
    }
    t = t2;
  }
  out.push({ sign: cur, s: s0, e: to });
  return out;
}
const MO = 30.44 * 86400000;
function groupRuns(stays: { sign: number; s: number; e: number }[], inSet: (s: number) => boolean, gapMonths: number) {
  const runs: Stay[] = [];
  for (const x of stays) {
    if (!inSet(x.sign)) continue;
    const last = runs[runs.length - 1];
    if (last && Math.abs(x.s - last.e) < 86400000) last.e = x.e; else runs.push({ s: x.s, e: x.e });
  }
  const groups: Stay[][] = [];
  for (const r of runs) {
    const g = groups[groups.length - 1];
    if (g && r.s - g[g.length - 1].e <= gapMonths * MO) g.push(r); else groups.push([r]);
  }
  return groups;
}

// ---------------------------------------------------------------- main
export type NatalIn = { grahas: Record<P, { lon: number; retro: boolean }>; lagnaLon: number | null; exact: boolean; birth: number };
const NB_TXT = (code: string): string => {
  const [k, q] = code.split(":");
  return k === "lord_kendra" ? `${q}, the lord of its sign, in a kendra` : k === "exlord_kendra" ? `${q}, the lord of its exaltation sign, in a kendra`
    : k === "exalted_here_kendra" ? `${q}, which is exalted in that sign, in a kendra` : k === "exchange" ? `a sign exchange with ${q}`
    : k === "aspected_by_lord" ? `the aspect of ${q}, its sign lord` : k === "exalted_d9" ? "exaltation in the navamsa (D9)" : k;
};
export function buildChart(n: NatalIn, horizonAge = 90): Chart {
  const L = n.grahas, exact = n.exact && n.lagnaLon != null;
  const moonSign = Math.floor(L.Moon.lon / 30);
  const lag = exact ? Math.floor(n.lagnaLon! / 30) : moonSign;
  const lords: Record<number, P> = {};
  for (let h = 1; h <= 12; h++) lords[h] = LORD[(lag + h - 1) % 12];
  const rulesOf = (p: P) => Object.entries(lords).filter(([, l]) => l === p).map(([h]) => Number(h));
  const planets = {} as Record<P, PlanetFacts>;
  const sun = L.Sun.lon;
  for (const p of GRAHA_KEYS) {
    const lon = norm(L[p].lon), sign = Math.floor(lon / 30), deg = lon % 30, rules = rulesOf(p), f = funcOf(p, rules);
    const nk = Math.floor(lon / (360 / 27)), d9 = navamsa(lon);
    const ex = EXALT[p];
    const d9Dig = ex == null ? "" : d9 === ex ? "exalted" : d9 === (ex + 6) % 12 ? "debilitated" : LORD[d9] === p ? "own" : "";
    let comb = false;
    const orb = COMBUST[p];
    if (orb) { let dd = Math.abs(lon - sun); if (dd > 180) dd = 360 - dd; comb = dd <= (L[p].retro ? orb[1] : orb[0]); }
    const house = nth(lag, sign);
    planets[p] = {
      p, lon, sign, deg, house, retro: L[p].retro, dignity: dignity(p, lon), combust: comb, nak: nk, nakLord: DASHA_ORDER[nk % 9], pada: Math.floor((lon % (360 / 27)) / (360 / 108)) + 1,
      d9, d9Dig, vargottama: d9 === sign, d10: dasamsa(lon), edge: deg < 1 ? "start" : deg > 29 ? "end" : "", rules, func: f.v, funcRule: f.rule,
      aspects: ASPECT_N[p].map((k) => ((house - 1 + k - 1) % 12) + 1), aspectedBy: [], fromMoon: nth(moonSign, sign), moonFriend: natFriend(p, "Moon"), dispositor: LORD[sign], neechaBhanga: [],
    };
  }
  for (const p of GRAHA_KEYS) for (const q of GRAHA_KEYS) if (p !== q && aspectsSign(q, planets[q].sign, planets[p].sign)) planets[p].aspectedBy.push(q);
  // Rahu/Ketu functional colour = their dispositor's.
  for (const p of ["Rahu", "Ketu"] as P[]) { planets[p].func = Math.sign(planets[planets[p].dispositor].func); planets[p].funcRule = "node"; }
  // Neecha Bhanga (any one condition cancels the debility).
  const kendraOf = (s: number) => KENDRA.includes(nth(lag, s)) || KENDRA.includes(nth(moonSign, s));
  for (const p of SEVEN) {
    const x = planets[p];
    if (x.dignity !== "debilitated") continue;
    const nb: string[] = [];
    const dl = LORD[x.sign], exLord = LORD[EXALT[p]!];
    const exHere = SEVEN.find((q) => EXALT[q] === x.sign);
    if (kendraOf(planets[dl].sign)) nb.push(`lord_kendra:${dl}`);
    if (exLord !== dl && kendraOf(planets[exLord].sign)) nb.push(`exlord_kendra:${exLord}`);
    if (exHere && exHere !== p && kendraOf(planets[exHere].sign)) nb.push(`exalted_here_kendra:${exHere}`);
    if (LORD[planets[dl].sign] === p) nb.push(`exchange:${dl}`);
    if (planets[p].aspectedBy.includes(dl)) nb.push(`aspected_by_lord:${dl}`);
    if (x.d9Dig === "exalted") nb.push("exalted_d9");
    x.neechaBhanga = nb;
  }
  const yogas = scanYogas(planets, lords, lag, moonSign, exact);
  // Atmakaraka (7-karaka): highest degree in sign.
  const kar = SEVEN.slice().sort((a, b) => planets[b].deg - planets[a].deg);
  // Ashtakavarga
  const refSign = (r: string) => r === "Lagna" ? lag : planets[r as P].sign;
  const bav: Record<string, number[]> = {};
  const sav = Array(12).fill(0);
  for (const p of SEVEN) {
    const row = Array(12).fill(0);
    REFS.forEach((r, i) => { for (const k of BAV_T[p][i]) row[(refSign(r) + k - 1) % 12]++; });
    bav[p] = row; row.forEach((v, i) => sav[i] += v);
  }
  // Vimshottari
  const span = 360 / 27, el = (L.Moon.lon % span) / span, nk0 = Math.floor(L.Moon.lon / span);
  const first = DASHA_ORDER[nk0 % 9];
  let t = n.birth - el * DASHA_YEARS[first] * YR;
  const mds: Md[] = [];
  const endAge = n.birth + horizonAge * YR;
  for (let k = 0; t < endAge - 5 * YR && k < 12; k++) {
    const lord = DASHA_ORDER[(DASHA_ORDER.indexOf(first) + k) % 9], len = DASHA_YEARS[lord] * YR;
    const md: Md = { lord, s: t, e: t + len, ads: [] };
    let ta = t;
    for (let j = 0; j < 9; j++) {
      const al = DASHA_ORDER[(DASHA_ORDER.indexOf(lord) + j) % 9], alen = len * DASHA_YEARS[al] / 120;
      const ad = { lord: al, s: ta, e: ta + alen, pds: [] as Seg[] };
      let tp = ta;
      for (let q = 0; q < 9; q++) { const pl = DASHA_ORDER[(DASHA_ORDER.indexOf(al) + q) % 9], plen = alen * DASHA_YEARS[pl] / 120; ad.pds.push({ lord: pl, s: tp, e: tp + plen }); tp += plen; }
      md.ads.push(ad); ta += alen;
    }
    mds.push(md); t += len;
  }
  const horizon = mds[mds.length - 1].e;
  const stays = { Jupiter: staysOf("Jupiter", n.birth, horizon), Saturn: staysOf("Saturn", n.birth, horizon) };
  const events = transitEvents(stays, planets, moonSign, bav, n.birth);
  const lord10 = lords[10];
  const d10 = exact ? { lord10, sign: planets[lord10].d10, dig: d10Dig(lord10, planets[lord10].d10) } : null;
  return { exact, lagna: lag, lagnaDeg: exact ? n.lagnaLon! % 30 : 0, ref: exact ? "lagna" : "moon", birth: n.birth, planets, lords, moonSign, moonNak: nk0, moonPada: planets.Moon.pada, yogas, atmakaraka: kar[0], amatyakaraka: kar[1], bav, sav, mds, stays, events, d10 };
}
function d10Dig(p: P, s: number) {
  const ex = EXALT[p];
  if (ex == null) return "";
  return s === ex ? "exalted" : s === (ex + 6) % 12 ? "debilitated" : LORD[s] === p ? "own" : natFriend(p, LORD[s]) === "friend" ? "friendly" : natFriend(p, LORD[s]) === "enemy" ? "enemy" : "neutral";
}

function transitEvents(stays: Chart["stays"], pl: Record<P, PlanetFacts>, moon: number, bav: Record<string, number[]>, birth: number): TEvent[] {
  const out: TEvent[] = [];
  const grade = (b: number[]) => { const m = Math.min(...b); return m <= 3 ? "hard" : m === 4 ? "mixed" : "soft"; };
  const sat = (k: TEvent["k"], signs: number[]) => {
    for (const g of groupRuns(stays.Saturn, (s) => signs.includes(s), 8)) {
      if (g[0].s <= birth + 86400000) continue; // already running at birth: not an event that "starts"
      const breaks = g.slice(1).map((r, i) => ({ s: g[i].e, e: r.s }));
      out.push({ k, who: "Saturn", s: g[0].s, e: g[g.length - 1].e, breaks, revisit: null, signs, bindus: signs.map((s) => bav.Saturn[s]), grade: grade(signs.map((s) => bav.Saturn[s])) });
    }
  };
  sat("sade_sati", [(moon + 11) % 12, moon, (moon + 1) % 12]);
  sat("ashtama", [(moon + 7) % 12]);
  sat("ardhashtama", [(moon + 3) % 12]);
  sat("s_return", [pl.Saturn.sign]);
  for (const g of groupRuns(stays.Jupiter, (s) => s === pl.Jupiter.sign, 8)) {
    if (g[0].s <= birth + 86400000) continue;
    const start = g[0].s, main = g.filter((r) => r.s <= start + 13 * MO), rest = g.filter((r) => r.s > start + 13 * MO);
    const breaks = main.slice(1).map((r, i) => ({ s: main[i].e, e: r.s }));
    out.push({ k: "j_return", who: "Jupiter", s: start, e: main[main.length - 1].e, breaks, revisit: rest.length ? { s: rest[0].s, e: rest[rest.length - 1].e } : null, signs: [pl.Jupiter.sign], bindus: [bav.Jupiter[pl.Jupiter.sign]], grade: grade([bav.Jupiter[pl.Jupiter.sign]]) });
  }
  return out.sort((a, b) => a.s - b.s);
}

/** Sign of Jupiter/Saturn at time t from the precomputed stays. */
export function stayAt(c: Chart, who: "Jupiter" | "Saturn", t: number) { return (c.stays[who].find((x) => x.s <= t && t < x.e) ?? c.stays[who][c.stays[who].length - 1]).sign; }
/** Double transit: Jupiter (1/5/7/9) and Saturn (1/3/7/10) both touch house H's sign or its lord's natal sign. */
export function doubleOn(c: Chart, H: number, t: number) {
  const tg = [(c.lagna + H - 1) % 12, c.planets[c.lords[H]].sign];
  const j = stayAt(c, "Jupiter", t), s = stayAt(c, "Saturn", t);
  return tg.some((x) => [1, 5, 7, 9].includes(nth(j, x))) && tg.some((x) => [1, 3, 7, 10].includes(nth(s, x)));
}
/** How strongly a planet is tied to house H: rules it, sits in it, or aspects it. */
export function link(c: Chart, p: P, H: number) {
  const x = c.planets[p];
  return (x.rules.includes(H) ? 1 : 0) + (x.house === H ? 1 : 0) + (x.aspects.includes(H) ? 0.5 : 0) + ((p === "Rahu" || p === "Ketu") && c.planets[x.dispositor].rules.includes(H) ? 0.5 : 0);
}

// ---------------------------------------------------------------- yogas (classical conditions in `cond`)
function scanYogas(pl: Record<P, PlanetFacts>, lords: Record<number, P>, lag: number, moon: number, exact: boolean): Yoga[] {
  const Y: Yoga[] = [];
  const add = (key: string, name: string, planets: P[], cond: string, weak = "") => { if (!Y.some((y) => y.key === key)) Y.push({ key, name, planets, houses: planets.map((p) => pl[p].house), cond, weak }); };
  const together = (a: P, b: P) => pl[a].sign === pl[b].sign;
  const mutual = (a: P, b: P) => aspectsSign(a, pl[a].sign, pl[b].sign) && aspectsSign(b, pl[b].sign, pl[a].sign);
  const exch = (a: P, b: P) => LORD[pl[a].sign] === b && LORD[pl[b].sign] === a;
  const linked = (a: P, b: P) => a !== b && (together(a, b) ? "together" : exch(a, b) ? "exchange" : mutual(a, b) ? "mutual aspect" : "");
  const weakOf = (p: P) => [pl[p].dignity === "debilitated" && !pl[p].neechaBhanga.length ? "debilitated" : "", pl[p].combust ? "combust" : ""].filter(Boolean).join(", ");
  // Gajakesari: Jupiter in a kendra (1/4/7/10) from the Moon.
  if (KENDRA.includes(nth(moon, pl.Jupiter.sign))) add("gajakesari", "Gajakesari", ["Jupiter", "Moon"], `Jupiter is ${nth(moon, pl.Jupiter.sign) === 1 ? "with" : "in a kendra from"} the Moon`, [weakOf("Jupiter"), pl.Jupiter.dignity === "enemy" ? "Jupiter in an unfriendly sign" : ""].filter(Boolean).join(", "));
  // Budha-Aditya: Sun and Mercury in one sign; weak when Mercury is combust or the Sun debilitated.
  if (together("Sun", "Mercury")) add("budha_aditya", "Budha-Aditya", ["Sun", "Mercury"], "the Sun and Mercury share a sign", [pl.Mercury.combust ? "Mercury combust" : "", pl.Sun.dignity === "debilitated" && !pl.Sun.neechaBhanga.length ? "Sun debilitated" : ""].filter(Boolean).join(", "));
  if (together("Moon", "Mars") || mutual("Moon", "Mars")) add("chandra_mangala", "Chandra-Mangala", ["Moon", "Mars"], "the Moon and Mars are together or face each other");
  if (exact) {
    // Pancha Mahapurusha: Mars/Mercury/Jupiter/Venus/Saturn in own, moolatrikona or exaltation sign AND in a kendra from the Lagna.
    const MP: Partial<Record<P, string>> = { Mars: "Ruchaka", Mercury: "Bhadra", Jupiter: "Hamsa", Venus: "Malavya", Saturn: "Sasa" };
    for (const [p, nm] of Object.entries(MP) as [P, string][]) if (strongDig(pl[p].dignity) && KENDRA.includes(pl[p].house)) add(`mahapurusha:${p}`, nm!, [p], `${p} is in its own or exaltation sign in a kendra from the Lagna`, weakOf(p));
    // Yogakaraka: one planet rules a kendra (4/7/10) and a trikona (5/9).
    for (const p of SEVEN) if (pl[p].funcRule === "yogakaraka") add(`yogakaraka:${p}`, "Yogakaraka", [p], `${p} rules both a kendra and a trikona`);
    // Parashari Raja yoga: a kendra lord (4/7/10) and a trikona lord (5/9), different planets, linked.
    const kl = [...new Set([4, 7, 10].map((h) => lords[h]))], tl = [...new Set([5, 9].map((h) => lords[h]))];
    for (const k of kl) for (const t of tl) { const how = linked(k, t); if (how) add(`raja:${[k, t].sort().join("-")}`, "Raja yoga", [k, t], `a kendra lord (${k}) and a trikona lord (${t}) are linked by ${how}`, [weakOf(k), weakOf(t)].filter(Boolean).join(", ")); }
    // Dhana yoga: a wealth lord (2nd/11th) linked with the Lagna or a trikona lord (1/5/9).
    const wl = [...new Set([2, 11].map((h) => lords[h]))], gl = [...new Set([1, 5, 9].map((h) => lords[h]))];
    for (const w of wl) for (const g of gl) { const how = linked(w, g); if (how) add(`dhana:${[w, g].sort().join("-")}`, "Dhana yoga", [w, g], `a wealth lord (${w}) and a Lagna/trikona lord (${g}) are linked by ${how}`, [weakOf(w), weakOf(g)].filter(Boolean).join(", ")); }
    // Vipareeta Raja yoga: the lord of 6, 8 or 12 placed in 6, 8 or 12 (Harsha / Sarala / Vimala).
    const VN: Record<number, string> = { 6: "Harsha", 8: "Sarala", 12: "Vimala" };
    for (const h of DUSTHANA) { const l = lords[h]; if (DUSTHANA.includes(pl[l].house) && !pl[l].rules.includes(1)) add(`vipareeta:${h}`, `Vipareeta Raja (${VN[h]})`, [l], `${l}, lord of a difficult house, sits in another difficult house`); }
    // Parivartana: two planets in each other's signs.
    for (const a of SEVEN) for (const b of SEVEN) if (a < b && exch(a, b)) add(`parivartana:${a}-${b}`, "Parivartana", [a, b], `${a} and ${b} sit in each other's signs`);
  }
  // Neecha Bhanga Raja yoga: a debilitated planet whose debility is cancelled.
  for (const p of SEVEN) if (pl[p].neechaBhanga.length) add(`neecha_bhanga:${p}`, "Neecha Bhanga Raja", [p], `${p} is debilitated, but the weakness is cancelled by: ${pl[p].neechaBhanga.map(NB_TXT).join("; ")}`);
  // Kemadruma: no planet (other than the Sun and nodes) with or beside the Moon; cancelled by a planet in a kendra from the Moon.
  const near = SEVEN.filter((p) => p !== "Moon" && p !== "Sun" && [1, 2, 12].includes(nth(moon, pl[p].sign)));
  const cancel = SEVEN.some((p) => p !== "Moon" && p !== "Sun" && KENDRA.includes(nth(moon, pl[p].sign)));
  if (!near.length && !cancel) add("kemadruma", "Kemadruma", ["Moon"], "no planet sits with or beside the Moon, and none is in a kendra from it");
  return Y;
}

// ================================================================ guide5: natal promise -> dasha activation -> transit timing
// Parashari chain: the birth chart promises (per life area), a dasha lord can only switch on what is promised for the
// areas it rules / occupies / aspects / signifies, and transits only sharpen or soften an area that is already on.
// Code does every rule lookup and writes plain meanings; the writer only phrases and connects them.
import { DIGNITY_HINT, PLANET_HOUSE_HINT, YOGA_HINT } from "./v7_meanings.ts";

/** Natural significators (karakatva) per house. */
export const KARAKA_HOUSES: Record<number, P[]> = { 1: ["Sun"], 2: ["Jupiter"], 3: ["Mars"], 4: ["Moon", "Venus"], 5: ["Jupiter"], 6: ["Mars", "Saturn"], 7: ["Venus"], 8: ["Saturn"], 9: ["Jupiter", "Sun"], 10: ["Sun", "Mercury", "Saturn"], 11: ["Jupiter"], 12: ["Saturn", "Ketu"] };
const UPACHAYA = [3, 6, 10, 11];
/** Plain promise sentence per house (index = house - 1) for strong / mixed / weak. */
export const AREA_PROMISE: Record<"strong" | "mixed" | "weak", string[]> = {
  strong: ["you carry yourself with a natural steadiness and bounce back well", "money builds and tends to stay; people at home listen to you", "you act on ideas without waiting; your courage grows each time you try", "home is a real anchor; comfort and property come your way", "learning, ideas and creative work come naturally", "you beat problems by facing them; work and routines reward you", "partnerships tend to back you; agreements hold", "you recover well from shocks; joint money can grow", "good guidance finds you; faith and long plans pay off", "work brings visible respect; what you build gets noticed", "gains arrive through people; wishes have a way of coming true", "rest and distance restore you; spending goes to things that matter"],
  mixed: ["confidence comes in waves; some days you lead, some days you hold back", "money comes in and goes out; savings need a habit", "courage shows when it has to; siblings are a mix of help and friction", "home life has both comfort and pressure", "ideas come, but finishing them needs structure", "work is steady but asks for routine and care of health", "partnerships give and ask in equal measure", "change arrives in bursts; shared money needs clear terms", "luck comes through steady trying and the right mentor", "career moves in steps, with stretches of waiting", "gains depend on the circle you keep", "spending and rest need a balance"],
  weak: ["confidence is built slowly and by practice", "money needs a firm plan before it settles", "starting things takes a push; you find your nerve over time", "peace at home needs conscious work", "study and creative work ask for patience and a method", "daily problems and health need regular attention", "partnerships need patience and clear words", "sudden turns are better met with a buffer", "beliefs get tested before they settle", "recognition at work comes late and through persistence", "gains come slowly; choose the circle with care", "spending leaks easily; rest has to be protected"],
};
/** Plain nouns per house for "this area is tied to that area" (ruler placement). */
export const AREA_NOUN = ["how you carry yourself", "family and savings", "courage, siblings and your own initiative", "home and inner peace", "learning, children and creative ideas", "daily work, routines and health", "partnerships", "sudden change and shared money", "teachers, faith and luck", "work and reputation", "income and friendships", "rest, spending and far places"];
export type AreaPromise = { h: number; score: number; strength: "strong" | "mixed" | "weak"; why: string[]; seeds: string[]; carriers: P[] };
const digVal = (x: PlanetFacts) => ["exalted", "moolatrikona", "own"].includes(x.dignity) ? 2 : x.dignity === "friendly" ? 1 : x.dignity === "enemy" ? -1 : x.dignity === "debilitated" ? (x.neechaBhanga.length ? 0.5 : -2) : 0;
const MALEFIC = new Set<P>(["Sun", "Mars", "Saturn", "Rahu", "Ketu"]);

/** Natal promise per house from lord, occupants, aspects, karaka, SAV, yogas, D9 and (10th) D10. Chart-generic. */
export function areaPromises(c: Chart): AreaPromise[] {
  const out: AreaPromise[] = [];
  for (let h = 1; h <= 12; h++) {
    const sign = (c.lagna + h - 1) % 12, L = c.lords[h], lx = c.planets[L];
    let s = 0; const why: string[] = [];
    // lord: dignity, placement, combustion, D9
    s += digVal(lx); if (digVal(lx) >= 1) why.push(`its ruler ${L} is comfortable`); if (digVal(lx) <= -1) why.push(`its ruler ${L} is uneasy`);
    if (KENDRA.includes(lx.house) || TRIKONA.includes(lx.house)) { s += 1; why.push(`its ruler sits in a strong area`); }
    else if (DUSTHANA.includes(lx.house)) { if (DUSTHANA.includes(h)) { s += 1; why.push("its ruler sits in a hidden area, which turns trouble around (vipareeta)"); } else { s -= 1; why.push("its ruler sits in a hidden area"); } }
    if (lx.combust) s -= 1;
    if (lx.d9Dig === "own" || lx.d9Dig === "exalted") s += 0.5; else if (lx.d9Dig === "debilitated") s -= 0.5;
    if (lx.vargottama) s += 0.5;
    // occupants (malefics help the growth areas 3/6/10/11)
    const occ = (Object.values(c.planets) as PlanetFacts[]).filter((x) => x.house === h);
    for (const x of occ) {
      if (MALEFIC.has(x.p)) s += UPACHAYA.includes(h) ? 0.5 : digVal(x) >= 1 ? 0.5 : -0.5;
      else s += digVal(x) <= -1 ? 0 : 1;
    }
    // aspects on the house
    for (const x of Object.values(c.planets) as PlanetFacts[]) {
      if (!x.aspects.includes(h)) continue;
      if (x.p === "Jupiter") { s += 1; why.push("Jupiter watches over it"); }
      else if (x.p === "Venus") s += 0.5;
      else if ((x.p === "Saturn" || x.p === "Mars") && !UPACHAYA.includes(h)) s -= 0.5;
    }
    // natural significator
    for (const k of KARAKA_HOUSES[h]) { const d = digVal(c.planets[k]); if (d >= 1) s += 0.5; else if (d <= -1) s -= 0.5; }
    // Ashtakavarga of the house sign
    if (c.sav[sign] >= 30) { s += 1; why.push("the sign holds many support points"); } else if (c.sav[sign] <= 24) { s -= 1; why.push("the sign holds few support points"); }
    // yogas touching the house, and the career chart for the 10th
    for (const y of c.yogas) if (y.houses.includes(h) && !/^kemadruma/.test(y.key)) { s += y.weak ? 0.5 : 1; why.push(`${/yoga$/i.test(y.name) ? y.name : y.name + " yoga"} touches it`); }
    if (h === 10 && c.d10) s += ["own", "exalted", "moolatrikona"].includes(c.d10.dig) ? 1 : c.d10.dig === "debilitated" ? -1 : 0;
    const strength = s >= 2 ? "strong" : s <= -1 ? "weak" : "mixed";
    // plain meanings, strongest first: promise sentence, occupant habits, ruler placement, yoga hints
    const seeds = [AREA_PROMISE[strength][h - 1]];
    for (const x of occ.sort((a, b) => digVal(b) - digVal(a))) { const t = PLANET_HOUSE_HINT[x.p]?.[h - 1]; if (t) seeds.push(`${x.p} here: ${t}` + (DIGNITY_HINT[x.dignity] ? ` (${DIGNITY_HINT[x.dignity].replace(/^This force is /, "").replace(/\.$/, "")})` : "")); }
    if (lx.house !== h) seeds.push(`${AREA_NOUN[h - 1]} often shows up through ${AREA_NOUN[lx.house - 1]}`);
    for (const y of c.yogas) if (y.houses.includes(h)) { const t = YOGA_HINT[y.key.split(":")[0]] ?? YOGA_HINT[(y.name || "").toLowerCase()]; if (t) seeds.push(t); }
    out.push({ h, score: Math.round(s * 4) / 4, strength, why: [...new Set(why)], seeds: [...new Set(seeds)].slice(0, 4), carriers: [L, ...occ.map((x) => x.p)].filter((v, i, a) => a.indexOf(v) === i) });
  }
  return out;
}

/** How strongly a dasha lord switches each house on: rules 1, occupies 1, aspects 0.5, signifies 0.5, star lord's rule 0.25; nodes act for their sign lord. */
export function activation(c: Chart, p: P): Record<number, number> {
  const x = c.planets[p], w: Record<number, number> = {};
  const add = (h: number, v: number) => { w[h] = (w[h] ?? 0) + v; };
  for (const h of x.rules) add(h, 1);
  if (p === "Rahu" || p === "Ketu") for (const h of c.planets[x.dispositor].rules) add(h, 0.75);
  add(x.house, 1);
  for (const h of x.aspects) add(h, 0.5);
  for (const [h, ks] of Object.entries(KARAKA_HOUSES)) if (ks.includes(p)) add(Number(h), 0.5);
  if (x.nakLord !== p) for (const h of c.planets[x.nakLord].rules) add(h, 0.25);
  return w;
}

/** Natal houses a transit event touches (whole sign from the Lagna/Moon reference). */
export function eventHouses(c: Chart, e: TEvent): number[] {
  const hs = (s: number) => nth(c.lagna, ((s % 12) + 12) % 12);
  return [...new Set(e.signs.map(hs))];
}
