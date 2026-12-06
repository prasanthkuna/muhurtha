/**
 * MUH-16 Life map Pro (t163u): a rule-driven life timeline, owner allowlist only.
 * Code decides every date, phase, tone, turning point and "why"; the model only writes words.
 * Rules (sources in notes/muh16/lifemap_pro_design_v2.md): period lord linked to the area's house
 * (owns / sits / aspects / joins its lord), sub lord 6/8/12 from the main lord = cost, functional
 * nature by rising sign, Jupiter + Saturn double transit on the house or its lord, Jupiter and Saturn
 * returns, the end of the seven-and-a-half-year Saturn stretch, sub-sub periods inside the current one.
 * One English planning call is shared by every language; each language then gets two writer calls.
 * Stored as content.v7.life.pro (new key): deleting the key is a full rollback to the v7.2 map.
 * No user input of any kind: everything comes from the chart.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReadingLocale, V2Facts } from "./reading_v2.ts";
import { buildCards, type Cards, type Planet, SIGNS } from "./v7_cards.ts";
import { BLOCKING, call, checkLine, type Ctx, type Flag, V7_LANG, v7Allowed } from "./v7.ts";

export const PRO_VERSION = "pro1";
const SLOW_SA = "88899988888999999999999999999999999999aaaaaaaaaaaaaaaaaaaaaaaaaaabbaaaaaaabbbbbbbbbbbbbbbbbbbbbbbbbb000000000000000000000000011111111111111111111111111222221112222222222222222233332222233333333333333333443333333444444444444444444444444455555555555555555555555555666666655666666666666666666666666666777777777777777777777777777888887777888888888888888888888888888999999999999999999999999999aa9999999aaaaaaaaaaaaaaaaaaaaaaaaaabbbbbbbbbbbbbbbbbbbbbbbbbb00000bbbb000000000000000001100000001111111111111111111111111222222222222222222222222233333333333333333333333333444444444444444444444444445555544455555555555555555555555555566666666666666666666666666777777766777777777777777777777777777888888888888888888888888888999988888999999999999999999999999999aaaaaaaaaaaaaaaaaaaaaaaaaabbbbaaaaabbbbbbbbbbbbbbbbbbbbbbbbbb000000000000000000000000001111111111111111111";
const SLOW_JU = "222222233333333333344444444444445555555555555666666666666677777777777778888888888888999999999999aaaaabbbaaaabbbbb00000000000011111111111112222222222223333333333333444444444444455555555555556666666666666777777777777788888888888899999aaa99999aaaabbbbbbabbbbb00000000000001111111111112222222222222333333333333444444444444455555555555556666666666666777777877777788888999888889999aaaaa999aaaabbbbbbbbbbbbb00000000000011111111111122222232222223333344433333444445554444455555666555556666677766666777778887777788889999988899999aaaaaaaaaaaabbbbbbbbbbbb00000000000011111222111112222233332223333344444333444445555544455555666665556666677777666777778888887888888999999999999aaaaaaaaaaaabbbbbbbbbbbbb0000010000001111222221112222233333323333334444444444444555555555555566666666666667777777777778888888888888999999999999aaaaaaaaaaaaabbbbbbbbbbbb0000011110001111122222";

const SLOW_FROM = 1990;
const SIGN_LORD: Record<string, Planet> = {
  aries: "Mars", taurus: "Venus", gemini: "Mercury", cancer: "Moon", leo: "Sun", virgo: "Mercury",
  libra: "Venus", scorpio: "Mars", sagittarius: "Jupiter", capricorn: "Saturn", aquarius: "Saturn", pisces: "Jupiter",
};
const ORDER: Planet[] = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
const YEARS: Record<string, number> = { Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7, Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17 };
const YR = 365.2425 * 86400000;
const MON = YR / 12;

export type Tone = "support" | "cost" | "mixed";
export type AreaKey = "career" | "money" | "partner" | "home" | "children" | "move" | "health";
const AREA_HOUSES: Record<AreaKey, number[]> = { career: [10], money: [2, 11], partner: [7], home: [4], children: [5], move: [12], health: [1, 6] };
const EVENT_AREAS: AreaKey[] = ["career", "partner", "home", "children", "money", "move"];
const AREA_MIN_AGE: Record<AreaKey, number> = { career: 18, money: 20, partner: 22, home: 22, children: 25, move: 18, health: 18 };
export const TRACKS: { key: string; areas: AreaKey[] }[] = [
  { key: "career", areas: ["career"] }, { key: "money", areas: ["money"] }, { key: "love", areas: ["partner"] },
  { key: "family", areas: ["home", "children"] }, { key: "health", areas: ["health"] },
];
const HOUSE_PLAIN: Record<number, string> = {
  1: "self, body, how they show up", 2: "money, family, speech", 3: "effort, courage, siblings, messages, short trips",
  4: "home, mother, property, peace of mind", 5: "children, romance, learning, creativity", 6: "daily work, routines, health, rivals, loans",
  7: "partner, marriage, business deals", 8: "sudden change, shared money, hidden matters", 9: "beliefs, father, mentors, higher study, long trips",
  10: "career, status, public role", 11: "income, gains, friends, networks", 12: "spending, far places, rest, letting go",
};
const KARAKA: Record<string, string> = {
  Sun: "self-respect, authority, father", Moon: "feelings, mother, comfort", Mars: "drive, property, quarrels, courage",
  Mercury: "skills, words, trade, learning", Jupiter: "growth, guidance, children, wisdom", Venus: "love, comfort, money, art, vehicles",
  Saturn: "duty, hard work, delays, long effort", Rahu: "big hungers, foreign or unusual paths", Ketu: "detachment, letting go, inner pull",
};
const AREA_PLAIN: Record<AreaKey, string> = {
  career: "work and career step", money: "income and savings", partner: "partner and commitment", home: "home, house or property",
  children: "children, a child or a creative project", move: "moving, travel far or a big spend", health: "body, routine and health",
};

// ---------------------------------------------------------------- chart helpers
type Ch = { chapter_id: number; md: Planet; ad: Planet; s: number; e: number; kind: string; tense: string; age_from: number };
type Eng = {
  c: Cards; lag: number; nat: Record<string, number>; house: Record<string, number>; birth: number; now: number;
  chs: Ch[]; lords: Record<number, Planet>; func: Record<string, number>; role: Record<string, string>;
};
const sgn = (s: string | null | undefined) => Math.max(0, SIGNS.indexOf(String(s ?? "").toLowerCase()));
export const mi = (t: number) => { const d = new Date(t + 5.5 * 3600000); return (d.getUTCFullYear() - SLOW_FROM) * 12 + d.getUTCMonth(); };
const miTime = (m: number) => Date.UTC(SLOW_FROM + Math.floor(m / 12), m % 12, 15);
const slowAt = (tbl: string, m: number) => parseInt(tbl[Math.max(0, Math.min(tbl.length - 1, m))], 12);
export const juAt = (m: number) => slowAt(SLOW_JU, m);
export const saAt = (m: number) => slowAt(SLOW_SA, m);
const juTouch = (s: number, t: number) => [0, 4, 6, 8].some((k) => (s + k) % 12 === t);
const saTouch = (s: number, t: number) => [0, 2, 6, 9].some((k) => (s + k) % 12 === t);
const ASPECTS: Record<string, number[]> = { Mars: [4, 7, 8], Jupiter: [5, 7, 9], Saturn: [3, 7, 10] };
const nthFrom = (from: number, to: number) => ((to - from + 12) % 12) + 1;

function engine(f: V2Facts, nowMs: number): Eng | null {
  const c = buildCards(f);
  if (!c.lagna_sign) return null;
  const lag = sgn(c.lagna_sign);
  const nat: Record<string, number> = {}, house: Record<string, number> = {};
  for (const [p, pc] of Object.entries(c.planets)) { nat[p] = sgn(pc.sign); house[p] = nthFrom(lag, nat[p]); }
  if (nat.Rahu != null && nat.Ketu == null) { nat.Ketu = (nat.Rahu + 6) % 12; house.Ketu = nthFrom(lag, nat.Ketu); }
  const raw = ((f.chapters ?? []) as unknown as { chapter_id: number; md: string; ad?: string; start_iso?: string; end_iso?: string; kind?: string; tense?: string; age_from?: number }[]);
  const chs: Ch[] = raw.filter((x) => x.start_iso && x.end_iso && YEARS[x.md]).map((x) => ({
    chapter_id: x.chapter_id, md: x.md as Planet, ad: (x.ad && YEARS[x.ad] ? x.ad : x.md) as Planet, s: Date.parse(x.start_iso!), e: Date.parse(x.end_iso!),
    kind: x.kind ?? "detail", tense: x.tense ?? "", age_from: Number(x.age_from ?? 0),
  })).sort((a, b) => a.s - b.s);
  if (!chs.length) return null;
  const ref = chs.find((x) => x.age_from === 0) ?? chs[0];
  const birth = ref.s - ref.age_from * YR;
  const lords: Record<number, Planet> = {};
  for (let h = 1; h <= 12; h++) lords[h] = SIGN_LORD[SIGNS[(lag + h - 1) % 12]];
  const rules = (p: string) => Object.entries(lords).filter(([, l]) => l === p).map(([h]) => Number(h));
  const func: Record<string, number> = {}, role: Record<string, string> = {};
  for (const p of ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]) {
    const r = rules(p);
    const kendra = r.some((h) => [4, 7, 10].includes(h)), trikona = r.some((h) => [5, 9].includes(h));
    if (kendra && trikona) { func[p] = 2; role[p] = "the chart's strongest helper"; }
    else if (r.includes(1)) { func[p] = 1; role[p] = "the person's own guiding force"; }
    else if (trikona) { func[p] = 1; role[p] = "a helper"; }
    else if (r.some((h) => [3, 6, 11].includes(h))) { func[p] = -1; role[p] = "a demanding force"; }
    else if (r.includes(8) && !["Sun", "Moon"].includes(p)) { func[p] = -1; role[p] = "a demanding force"; }
    else if (kendra && ["Mars", "Saturn", "Sun"].includes(p)) { func[p] = 1; role[p] = "a steady helper"; }
    else { func[p] = 0; role[p] = "a mixed force"; }
  }
  for (const n of ["Rahu", "Ketu"]) { const d = SIGN_LORD[SIGNS[nat[n] ?? 0]]; func[n] = func[d] ?? 0; role[n] = `${role[d] ?? "a mixed force"} working through a hungry, unusual pull`; }
  return { c, lag, nat, house, birth, now: nowMs, chs, lords, func, role };
}
const rulesOf = (E: Eng, p: string) => Object.entries(E.lords).filter(([, l]) => l === p).map(([h]) => Number(h));
function link(E: Eng, p: Planet, H: number, depth = 0): number {
  let s = 0;
  if (rulesOf(E, p).includes(H)) s += 1.2;
  if (E.house[p] === H) s += 1;
  if ((ASPECTS[p] ?? [7]).some((k) => ((E.house[p] - 1 + k - 1) % 12) + 1 === H)) s += 0.6;
  const lord = E.lords[H];
  if (lord !== p && E.house[lord] === E.house[p]) s += 0.5;
  if ((p === "Rahu" || p === "Ketu") && depth === 0) s += 0.6 * link(E, SIGN_LORD[SIGNS[E.nat[p] ?? 0]], H, 1);
  return Math.min(3, s);
}
function relCost(E: Eng, a: Planet, b: Planet) { return [6, 8, 12].includes(nthFrom(E.house[a] ?? 1, E.house[b] ?? 1)); }
export function toneOf(E: Eng, outer: Planet, inner: Planet): Tone {
  const t = (E.func[inner] ?? 0) + (relCost(E, outer, inner) ? -1.5 : 0.5);
  return t > 0.6 ? "support" : t < -0.4 ? "cost" : "mixed";
}
const doubleOn = (E: Eng, H: number, m: number) => {
  const tg = [(E.lag + H - 1) % 12, E.nat[E.lords[H]] ?? -1];
  const j = juAt(m), s = saAt(m);
  return tg.some((t) => juTouch(j, t)) && tg.some((t) => saTouch(s, t));
};
const dashaAt = (E: Eng, t: number) => E.chs.find((x) => x.s <= t && t < x.e) ?? null;
function slowCycles(E: Eng, m: number): string[] {
  const out: string[] = [];
  if (juAt(m) === E.nat.Jupiter && juAt(m - 1) !== E.nat.Jupiter) out.push("jret");
  if (saAt(m) === E.nat.Saturn && saAt(m - 1) !== E.nat.Saturn) out.push("sret");
  const moon = E.nat.Moon;
  if (moon != null && saAt(m - 1) === (moon + 1) % 12 && saAt(m) === (moon + 2) % 12) out.push("sade_end");
  return out;
}
function areaMonth(E: Eng, a: AreaKey, m: number) {
  const t = miTime(m); const d = dashaAt(E, t);
  if (!d) return { lin: 0, dt: false, score: 0, d: null as Ch | null, H: AREA_HOUSES[a][0] };
  let best = 0, bh = AREA_HOUSES[a][0];
  for (const H of AREA_HOUSES[a]) { const l = Math.min(3, link(E, d.ad, H) + 0.5 * link(E, d.md, H)); if (l > best) { best = l; bh = H; } }
  const dt = AREA_HOUSES[a].some((H) => doubleOn(E, H, m));
  let cyc = 0;
  for (let k = -6; k <= 6 && !cyc; k++) if (slowCycles(E, m + k).length) cyc = 0.5;
  return { lin: best, dt, score: best >= 1 && dt ? best + 2 + cyc : 0, d, H: bh };
}

// ---------------------------------------------------------------- turning points
export type Why = { k: string; a?: string };
type Win = { area: AreaKey; m0: number; m1: number; peak: number; score: number; why: Why[]; d: Ch };
function windows(E: Eng, a: AreaKey, from: number, to: number): Win[] {
  const out: Win[] = [];
  let cur: Win | null = null;
  const tops = new Map<Win, number[]>();
  for (let m = from; m <= to; m++) {
    const x = areaMonth(E, a, m);
    if (x.score > 0 && x.d) {
      if (cur && m - cur.m1 <= 2) {
        cur.m1 = m;
        if (x.score > cur.score + 1e-9) { cur.score = x.score; cur.d = x.d; tops.set(cur, [m]); }
        else if (Math.abs(x.score - cur.score) < 1e-9) tops.get(cur)!.push(m);
      } else { cur = { area: a, m0: m, m1: m, peak: m, score: x.score, why: [], d: x.d }; out.push(cur); tops.set(cur, [m]); }
    }
  }
  for (const w of out) { const t = tops.get(w)!; w.peak = t[Math.floor(t.length / 2)]; w.d = dashaAt(E, miTime(w.peak)) ?? w.d; }
  for (const w of out) {
    const H = AREA_HOUSES[a];
    w.why.push({ k: "timing", a }, { k: "double", a });
    const t0 = miTime(w.m0 - 6), t1 = miTime(w.m1 + 6);
    const ch = E.chs.find((x) => x.s > t0 && x.s < t1 && H.some((h) => link(E, x.ad, h) >= 1));
    if (ch) { w.score += 1; w.why.push({ k: "change" }); }
    const ll = E.lords[1];
    if ([w.d.ad, w.d.md].some((p) => (E.func[p] === 2 || p === ll) && H.some((h) => link(E, p, h) >= 1))) { w.score += 1; w.why.push({ k: "helper" }); }
    const cyc = new Set<string>();
    for (let m = w.m0 - 6; m <= w.m1 + 6; m++) for (const k of slowCycles(E, m)) cyc.add(k);
    if (cyc.size) { w.score += 0.5; for (const k of cyc) w.why.push({ k }); }
  }
  return out;
}
function pick(ws: Win[], n: number, gap: number): Win[] {
  const got: Win[] = [];
  const pool = [...ws];
  while (got.length < n && pool.length) {
    let bi = -1, bs = -1e9;
    pool.forEach((w, i) => {
      if (got.some((g) => Math.abs(g.peak - w.peak) < gap)) return;
      const s = w.score - 1.2 * got.filter((g) => g.area === w.area).length;
      if (s > bs) { bs = s; bi = i; }
    });
    if (bi < 0) break;
    got.push(pool.splice(bi, 1)[0]);
  }
  return got.sort((a, b) => a.peak - b.peak);
}
function turningPoints(E: Eng) {
  const nowM = mi(E.now);
  const adultM = mi(E.birth + 18 * YR);
  const past: Win[] = [], fut: Win[] = [];
  for (const a of EVENT_AREAS) {
    const minM = mi(E.birth + AREA_MIN_AGE[a] * YR);
    past.push(...windows(E, a, Math.max(adultM, minM, 0), nowM - 3).filter((w) => w.m1 < nowM - 2));
    fut.push(...windows(E, a, nowM + 1, nowM + 120).filter((w) => w.m0 > nowM));
  }
  return { past: pick(past, 3, 18), next: pick(fut, 3, 10) };
}

// ---------------------------------------------------------------- sub-sub periods of the current chapter
function slicesOf(ch: Ch): { lord: Planet; s: number; e: number }[] {
  const i0 = ORDER.indexOf(ch.ad);
  const len = ch.e - ch.s;
  let t = ch.s;
  return Array.from({ length: 9 }, (_, k) => {
    const p = ORDER[(i0 + k) % 9];
    const d = (len * YEARS[p]) / 120;
    const x = { lord: p, s: t, e: t + d };
    t += d;
    return x;
  });
}

// ---------------------------------------------------------------- plain "why" chips (code-written, per language)
const AREA_NAME: Record<ReadingLocale, Record<string, string>> = {
  en: { career: "work", money: "money", partner: "partner", home: "home", children: "children", move: "moving", health: "health", love: "love", family: "family" },
  te: { career: "పని", money: "డబ్బు", partner: "జోడీ", home: "ఇల్లు", children: "పిల్లలు", move: "ఊరు మార్పు", health: "ఆరోగ్యం", love: "ప్రేమ", family: "కుటుంబం" },
  hi: { career: "काम", money: "पैसा", partner: "जीवनसाथी", home: "घर", children: "बच्चे", move: "जगह बदलना", health: "सेहत", love: "प्यार", family: "परिवार" },
};
const WHY: Record<ReadingLocale, Record<string, string>> = {
  en: {
    timing_p: "Your life's timing pointed at {a} that year.", timing_f: "Your life's timing points at {a} then.",
    double_p: "Two slow sky cycles touched your {a} side together.", double_f: "Two slow sky cycles touch your {a} side together.",
    jret: "A twelve-year cycle of growth comes full circle here.", sret: "The thirty-year cycle of duty comes round here.",
    sade_end: "A long seven-year testing stretch was ending.", change: "A new stretch of life begins around then.",
    helper: "Your strongest helper force is running.", support: "This stretch works with you, not against you.",
    cost: "This stretch asks for more effort than usual.", mixed: "This stretch mixes easy parts and hard parts.",
    focus: "It puts the spotlight on {a}.", rub: "This short stretch rubs against the bigger one.", flow: "This short stretch flows with the bigger one.",
    track: "Highlighted where your timing and the slow sky cycles agree on {a}.",
  },
  te: {
    timing_p: "ఆ ఏడాది మీ టైమ్ {a} వైపు చూపింది.", timing_f: "అప్పుడు మీ టైమ్ {a} వైపు చూపుతుంది.",
    double_p: "నెమ్మదిగా తిరిగే రెండు పెద్ద చక్రాలు ఒకేసారి మీ {a} వైపు తాకాయి.", double_f: "నెమ్మదిగా తిరిగే రెండు పెద్ద చక్రాలు ఒకేసారి మీ {a} వైపు తాకుతాయి.",
    jret: "పన్నెండేళ్ల ఎదుగుదల చక్రం ఇక్కడ మళ్లీ మొదటికి వస్తుంది.", sret: "ముప్పై ఏళ్ల బాధ్యతల చక్రం ఇక్కడ మళ్లీ తిరిగొస్తుంది.",
    sade_end: "ఏడేళ్ల పెద్ద పరీక్ష అప్పుడే ముగుస్తూ ఉంది.", change: "అప్పుడే జీవితంలో కొత్త మలుపు మొదలవుతుంది.",
    helper: "మీకు బాగా కలిసొచ్చే బలం అప్పుడు నడుస్తుంది.", support: "ఈ సమయం మీకు తోడుగా ఉంటుంది.",
    cost: "ఈ సమయం మామూలు కన్నా ఎక్కువ కష్టం అడుగుతుంది.", mixed: "ఈ సమయంలో సులువూ ఉంటుంది, కష్టమూ ఉంటుంది.",
    focus: "ఇది {a} మీద వెలుగు పెడుతుంది.", rub: "ఈ కొద్ది రోజులు పెద్ద సమయంతో అంతగా కలవవు.", flow: "ఈ కొద్ది రోజులు పెద్ద సమయంతో బాగా కలుస్తాయి.",
    track: "మీ టైమ్, నెమ్మదిగా తిరిగే చక్రాలు రెండూ {a} వైపు కలిసిన చోట్లు ఇవి.",
  },
  hi: {
    timing_p: "उस साल आपका समय {a} की ओर इशारा कर रहा था।", timing_f: "तब आपका समय {a} की ओर इशारा करता है।",
    double_p: "दो धीमे आसमानी चक्र एक साथ आपके {a} वाले हिस्से को छू रहे थे।", double_f: "दो धीमे आसमानी चक्र एक साथ आपके {a} वाले हिस्से को छूते हैं।",
    jret: "बारह साल का बढ़त का चक्र यहाँ पूरा होता है।", sret: "तीस साल का ज़िम्मेदारी का चक्र यहाँ लौटता है।",
    sade_end: "सात साल की लंबी परीक्षा तब ख़त्म हो रही थी।", change: "तभी ज़िंदगी का नया हिस्सा शुरू होता है।",
    helper: "आपकी सबसे मददगार ताक़त तब चल रही होती है।", support: "यह समय आपके साथ चलता है।",
    cost: "यह समय आम से ज़्यादा मेहनत माँगता है।", mixed: "इस समय में आसान और मुश्किल दोनों हिस्से हैं।",
    focus: "यह {a} पर रोशनी डालता है।", rub: "ये कुछ दिन बड़े समय से मेल नहीं खाते।", flow: "ये कुछ दिन बड़े समय के साथ बहते हैं।",
    track: "जहाँ आपका समय और धीमे चक्र {a} पर मिलते हैं, वहाँ निशान है।",
  },
};
function whyText(L: ReadingLocale, w: Why[], future: boolean): string[] {
  const T = WHY[L], A = AREA_NAME[L];
  const out = w.map((x) => {
    const key = x.k === "timing" || x.k === "double" ? `${x.k}_${future ? "f" : "p"}` : x.k;
    return (T[key] ?? "").replace("{a}", x.a ? (A[x.a] ?? x.a) : "");
  }).filter(Boolean);
  return [...new Set(out)].slice(0, 4);
}

// ---------------------------------------------------------------- fact pack
const plainForce = (E: Eng, p: Planet) => {
  const pc = E.c.planets[p];
  const r = rulesOf(E, p);
  const strong = pc?.dignity === "exalted" || pc?.dignity === "own" ? ", strong" : pc?.dignity === "debilitated" ? ", weak" : "";
  return `[${KARAKA[p]}] ${r.length ? `runs their ${r.map((h) => HOUSE_PLAIN[h]).join(" + ")}; ` : ""}sits in their ${HOUSE_PLAIN[E.house[p]] ?? "?"}${strong}; ${E.role[p]}`;
};
const yearOf = (t: number) => new Date(t + 5.5 * 3600000).getUTCFullYear();
const monYr = (t: number) => new Date(t + 5.5 * 3600000).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const tenseAt = (E: Eng, s: number, e: number) => (e <= E.now ? "past" : s > E.now ? "future" : "current");
const ageAt = (E: Eng, t: number) => Math.floor((t - E.birth) / YR);
const stage = (age: number) => age < 20 ? "teen years and school" : age < 26 ? "college and first work" : age < 36 ? "building years (work, partner, home)" : age < 50 ? "middle years" : "later years";
function phaseAreas(E: Eng, ch: Ch): AreaKey[] {
  const sc = (["career", "money", "partner", "home", "children", "health", "move"] as AreaKey[]).map((a) => ({ a, s: Math.max(...AREA_HOUSES[a].map((H) => link(E, ch.ad, H) + 0.4 * link(E, ch.md, H))) * (a === "health" ? 0.6 : 1) }));
  return sc.sort((x, y) => y.s - x.s).filter((x) => x.s >= 1).slice(0, 2).map((x) => x.a);
}

export type ProPack = ReturnType<typeof buildPack>;
export function buildPack(f: V2Facts, nowMs = Date.now()) {
  const E = engine(f, nowMs);
  if (!E) return null;
  const adult = E.birth + 18 * YR;
  const phases = E.chs.filter((x) => x.kind !== "summary" && x.e > adult && x.s < E.now + 7 * YR).map((x) => {
    const tense = tenseAt(E, x.s, x.e);
    const areas = phaseAreas(E, x);
    const tone = toneOf(E, x.md, x.ad);
    const why: Why[] = [{ k: tone }, ...(areas.length ? [{ k: "focus", a: areas[0] }] : [])];
    if (E.func[x.ad] === 2 || x.ad === E.lords[1]) why.push({ k: "helper" });
    return { id: `p${x.chapter_id}`, chapter_id: x.chapter_id, s: x.s, e: x.e, tense, tone, areas, md: x.md, ad: x.ad, age: ageAt(E, x.s), why };
  });
  const cur = E.chs.find((x) => x.s <= E.now && E.now < x.e && x.kind !== "summary") ?? null;
  const slices = cur ? slicesOf(cur).map((s, i) => {
    const rub = relCost(E, cur.ad, s.lord) || (E.func[s.lord] ?? 0) < 0;
    return { id: `s${i}`, s: s.s, e: s.e, lord: s.lord, tense: tenseAt(E, s.s, s.e), tone: (rub ? "cost" : (E.func[s.lord] ?? 0) > 0 ? "support" : "mixed") as Tone, why: [{ k: rub ? "rub" : "flow" }] as Why[] };
  }) : [];
  const tp = turningPoints(E);
  const tps = [...tp.past.map((w, i) => ({ w, id: `tp${i}`, kind: "past" as const })), ...tp.next.map((w, i) => ({ w, id: `tn${i}`, kind: "next" as const }))].map(({ w, id, kind }) => ({
    id, kind, area: w.area, from: miTime(w.m0), to: miTime(w.m1), peak: miTime(w.peak), md: w.d.md, ad: w.d.ad, score: Number(w.score.toFixed(2)), why: w.why,
  }));
  const span0 = phases[0]?.s ?? E.now, span1 = phases[phases.length - 1]?.e ?? E.now;
  const tracks = TRACKS.map((t) => {
    const wins: { s: number; e: number; strength: number }[] = [];
    for (let m = mi(span0); m <= mi(span1); m++) {
      const sc = Math.max(...t.areas.map((a) => areaMonth(E, a, m).score));
      if (sc >= 3) {
        const last = wins[wins.length - 1];
        if (last && miTime(m) - last.e < 3 * MON) { last.e = miTime(m) + MON / 2; last.strength = Math.max(last.strength, sc); }
        else wins.push({ s: miTime(m) - MON / 2, e: miTime(m) + MON / 2, strength: sc });
      }
    }
    const next = wins.find((w) => w.e > E.now) ?? null;
    return { id: t.key, areas: t.areas, windows: wins.map((w) => ({ ...w, strength: Number((w.strength / 5).toFixed(2)) })), next, now: wins.some((w) => w.s <= E.now && E.now < w.e) };
  });
  const mds = [...new Set(E.chs.map((x) => x.md))].map((md) => {
    const xs = E.chs.filter((x) => x.md === md);
    const h = E.house[md] ?? 1, dg = E.c.planets[md]?.dignity ?? "";
    const t = (E.func[md] ?? 0) + ([1, 4, 5, 7, 9, 10].includes(h) ? 1 : [6, 8, 12].includes(h) ? -1 : 0) + (dg === "exalted" || dg === "own" ? 1 : dg === "debilitated" ? -1 : 0);
    return { id: `m_${md.toLowerCase()}`, md, s: xs[0].s, e: xs[xs.length - 1].e, tone: (t > 0 ? "support" : t < 0 ? "cost" : "mixed") as Tone };
  });
  const arcWrite = mds.filter((m) => m.e > (phases[0]?.s ?? 0) && m.s < span1);
  return { E, phases, slices, cur, tps, tracks, mds, arcWrite };
}

const TW: Record<Tone, string> = { support: "easy flow", cost: "effortful (friction, not money)", mixed: "mixed" };
function factLines(P: NonNullable<ProPack>): string {
  const E = P.E;
  const L: string[] = [];
  L.push(`RISING-SIGN ROLES: each force's job in this chart is given in brackets; never name the forces.`);
  L.push("LONG STRETCHES (write a short title for each):");
  for (const m of P.arcWrite) L.push(`- ${m.id}: ${yearOf(m.s)}-${yearOf(m.e)}, ${TW[m.tone]}; main force ${plainForce(E, m.md)}`);
  L.push("PHASES (chapters of life):");
  for (const p of P.phases) L.push(`- ${p.id}: ${p.tense.toUpperCase()}, ${monYr(p.s)} to ${monYr(p.e)}, age ${p.age} (${stage(p.age)}), tone ${TW[p.tone]}; focus: ${p.areas.map((a) => AREA_PLAIN[a]).join("; ") || "inner life"}. Sub force ${plainForce(E, p.ad)}. Main force ${plainForce(E, p.md)}.${relCost(E, p.md, p.ad) ? " The sub force sits awkwardly from the main force (friction)." : " The sub force sits well from the main force."}`);
  L.push("TURNING POINTS (code found these where period, promise and slow-cycle trigger agree):");
  for (const t of P.tps) {
    const w = t.why.map((x) => x.k).filter((k) => ["jret", "sret", "sade_end", "change", "helper"].includes(k));
    const extra = w.map((k) => ({ jret: "twelve-year growth cycle returns", sret: "thirty-year duty cycle returns", sade_end: "a long seven-year testing stretch ends", change: "a new phase starts", helper: "the strongest helper force is involved" } as Record<string, string>)[k]).join("; ");
    L.push(`- ${t.id}: ${t.kind === "past" ? "PAST" : "FUTURE"}, ${t.kind === "past" ? yearOf(t.peak) : monYr(t.from)}, area: ${AREA_PLAIN[t.area]}. Running sub force ${plainForce(E, t.ad)}.${extra ? ` Also: ${extra}.` : ""}`);
  }
  if (P.cur) {
    L.push(`NOW: inside phase p${P.cur.chapter_id} until ${monYr(P.cur.e)}.`);
    L.push("SLICES of the current phase (short sub-stretches, in order):");
    for (const s of P.slices) L.push(`- ${s.id}: ${s.tense.toUpperCase()}${s.tense === "current" ? " (YOU ARE HERE)" : ""}, ${monYr(s.s)} to ${monYr(s.e)}, ${TW[s.tone]}; force ${plainForce(E, s.lord)}`);
  }
  L.push("LIFE TRACKS (one line each about the next highlighted window, or the current one):");
  for (const t of P.tracks) L.push(`- ${t.id}: ${t.areas.map((a) => AREA_PLAIN[a]).join(" / ")}; ${t.now ? "highlighted NOW" : t.next ? `next highlight from ${monYr(t.next.s)}` : "no strong highlight soon, steady"}`);
  return L.join("\n");
}

// ---------------------------------------------------------------- prompts
const S = () => ({ type: "string" });
const E_ = (ids: string[]) => (ids.length ? { type: "string", enum: ids } : S());
const O = (props: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(props), properties: props });
const A = (item: Record<string, unknown>, n: number) => ({ type: "array", minItems: n, maxItems: n, items: item });

const PLAN_SYS = [
  "You plan the Life map of a personal-insight app built on the reader's own birth chart. Output JSON only.",
  "For every item, write a BEAT in English: one concrete everyday scene or situation (8-18 words) that this item is about for THIS person, built only from the facts given. A beat names a real thing (a job switch, a lease signed, a late-night call with a sibling, a loan paid off, a course started), never an abstract word.",
  "Each beat names a concrete object, place or person role (offer letter, appraisal, lease, landlord, wedding talk, hospital visit, laptop, course fee, team lead, cousin). Across all beats at most four may be about money or spending; 'effortful' means friction or extra effort, never money by itself.",
  "RULES: grounded in the facts only; fit the life stage; no planet names, signs, houses, periods or chart words; no two beats share the same image or key noun; past items describe what that time was like, the current item what is active, future items what may come. For FUTURE turning points also give a tip_beat: one specific practical action for then.",
].join("\n");
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);
function planSchema(P: NonNullable<ProPack>) {
  const it = (xs: { id: string }[]) => O({ id: E_(ids(xs)), beat: S() });
  return O({
    arc: A(it(P.arcWrite), P.arcWrite.length), phases: A(it(P.phases), P.phases.length),
    tps: A(O({ id: E_(ids(P.tps)), beat: S(), tip_beat: S() }), P.tps.length), now: O({ beat: S(), nudge: S() }),
    slices: A(it(P.slices), P.slices.length), tracks: A(it(P.tracks), P.tracks.length),
  });
}
const TONE: Record<ReadingLocale, string> = {
  en: "STYLE EXAMPLES (style only, never copy): 'That year your work got a real upgrade. You took on more and it showed.' 'Money talk at home gets a little tense now. Keep one evening a week for sorting bills together.' 'A course or a writing task may land on your desk. Block two quiet mornings for it.'",
  te: "STYLE EXAMPLES (style only, never copy): 'ఆ ఏడాది పనిలో పెద్ద అడుగు పడింది. బాధ్యత పెరిగింది, అది అందరికీ కనిపించింది.' 'ఇంట్లో డబ్బు మాటలు కాస్త వేడెక్కుతాయి. వారానికి ఒక సాయంత్రం లెక్కలకు పెట్టుకోండి.' 'రాసే పని లేదా కొత్త కోర్సు మీ చేతికి రావొచ్చు. దానికి రెండు ప్రశాంతమైన పొద్దుట్లు ఉంచుకోండి.'",
  hi: "",
};
function writerSys(L: ReadingLocale) {
  return [
    "You write the Life map screen of a personal-insight app built on the reader's own birth chart. Output JSON only, matching the schema.",
    "RULES:",
    "1. Grounded: write each item from its PLAN BEAT and its facts; never invent names, places or numbers.",
    "2. Relatable: what THIS person did, does or will meet in everyday life, a concrete scene, not abstract words (no journey, path, doors, season, chapter, growth, blessings, energy, universe).",
    "3. Plain: no planet names, signs, stars, houses, periods, chart words or their Telugu/Hindi words. No digits, years, months, ages or numbers in any text (dates are shown by the app).",
    "4. Two full sentences in every text and more field (about six to fourteen words each), never a fragment, no semicolons. Titles are 2-4 word phrases. Tips are one short sentence starting with a verb.",
    "5. Each line adds a new idea; never reuse a key word or image from another line.",
    "6. TENSE: PAST items reflect only, in the past tense, confident and warm ('That year...'): what it was like and what it changed. No advice, no 'may have', no questions. CURRENT items: what is active now, then one gentle suggestion. FUTURE items: use may or can, and give one practical tip.",
    "7. Kind, no fear, no guarantees; never assume gender, job, marital status or children beyond the beat (say 'a child or a creative project').",
    "8. Keep the beat's concrete thing (an object, place or person role) in the text; no vague lines like 'things became clearer'.",
    "9b. Never write 'new phase', 'a phase', 'stretch' or 'period' in any text. A far trip or a large expense may appear in at most two lines of the whole screen; other lines use a different concrete thing (a rented room, a hospital visit, a course fee, a sibling's call, a promotion talk, a house chore). Past lines never say may/might/could: state what happened.",
    "9. Variety across the whole screen: money words (money, spending, budget, costs, savings, expense) in at most four lines in total; never the same tip twice.",
    L === "te" ? "10. Never write కెరీర్, ప్లాన్, టెన్షన్, బడ్జెట్, ఆఫీస్ (say పని, ఆలోచన, ఒత్తిడి, ఖర్చుల లెక్క, పని చోటు)." : "",
    V7_LANG[L], TONE[L],
  ].filter(Boolean).join("\n");
}
type Plan = { arc: { id: string; beat: string }[]; phases: { id: string; beat: string }[]; tps: { id: string; beat: string; tip_beat: string }[]; now: { beat: string; nudge: string }; slices: { id: string; beat: string }[]; tracks: { id: string; beat: string }[] };
const beatOf = (xs: { id: string; beat: string }[], id: string) => xs.find((x) => x.id === id)?.beat ?? "";
function writerUserA(P: NonNullable<ProPack>, plan: Plan) {
  return [
    "TASK: write the long-stretch titles and every phase card as JSON.",
    "- arc: for each long stretch, a 2-4 word title naming what that stretch of life is about.",
    "- phases: for each phase: title (2-4 words), text (two sentences, the heart of that phase, in its tense), more (two sentences that go deeper: PAST = what it taught or changed; CURRENT = what helps now; FUTURE = what to get ready for).",
    "ITEMS (id | tense | beat):",
    ...P.arcWrite.map((m) => `- ${m.id} | stretch | ${beatOf(plan.arc, m.id)}`),
    ...P.phases.map((p) => `- ${p.id} | ${p.tense.toUpperCase()} | ${beatOf(plan.phases, p.id)}`),
    "", "FACTS:", factLines(P),
  ].join("\n");
}
function writerUserB(P: NonNullable<ProPack>, plan: Plan) {
  return [
    "TASK: write the turning points, the now card, the slices of the current phase and the life tracks as JSON.",
    "- tps: title (2-4 words) and text (two sentences). PAST turning points: confident, reflective, past tense, what turned that year; tip is an empty string. FUTURE turning points: text says what may come (may/can, a concrete scene); tip is one practical action sentence.",
    "- now: title (2-4 words) and text (two sentences: what is active now, then one gentle suggestion).",
    "- slices: title (2-4 words) and text (two sentences) for each short stretch, in its tense (PAST reflects, CURRENT active plus a gentle suggestion, FUTURE may/can plus a tip).",
    "- tracks: text (two sentences) for each life track about its current or next highlighted window, or steadiness if none.",
    "ITEMS (id | tense | beat):",
    ...P.tps.map((t) => `- ${t.id} | ${t.kind === "past" ? "PAST" : "FUTURE"} | ${beatOf(plan.tps, t.id)}${t.kind === "next" ? ` | tip: ${plan.tps.find((x) => x.id === t.id)?.tip_beat ?? ""}` : ""}`),
    `- now | CURRENT | ${plan.now.beat} | nudge: ${plan.now.nudge}`,
    ...P.slices.map((s) => `- ${s.id} | ${s.tense.toUpperCase()} | ${beatOf(plan.slices, s.id)}`),
    ...P.tracks.map((t) => `- ${t.id} | ${t.now ? "CURRENT" : "FUTURE"} | ${beatOf(plan.tracks, t.id)}`),
    "", "FACTS:", factLines(P),
  ].join("\n");
}
const schemaA = (P: NonNullable<ProPack>) => O({ arc: A(O({ id: E_(ids(P.arcWrite)), title: S() }), P.arcWrite.length), phases: A(O({ id: E_(ids(P.phases)), title: S(), text: S(), more: S() }), P.phases.length) });
const schemaB = (P: NonNullable<ProPack>) => O({
  tps: A(O({ id: E_(ids(P.tps)), title: S(), text: S(), tip: S() }), P.tps.length), now: O({ title: S(), text: S() }),
  slices: A(O({ id: E_(ids(P.slices)), title: S(), text: S() }), P.slices.length), tracks: A(O({ id: E_(ids(P.tracks)), text: S() }), P.tracks.length),
});

// ---------------------------------------------------------------- checks (logged, never re-asked)
const PAST_BAD: Record<ReadingLocale, RegExp> = { en: /\b(may have|might have|should|try|make sure|will)\b|\?/i, te: /(ండి[.!]|ండి$|\?)/, hi: /(एँ[।.]|िए[।.]|\?)/ };
const FUT_OK: Record<ReadingLocale, RegExp> = { en: /\b(may|can|could|might)\b/i, te: /(చ్చు|గలరు|గలుగుతారు|అవకాశం)/, hi: /(सकत|शायद)/ };
function proFlags(P: NonNullable<ProPack>, A1: Record<string, unknown> | null, B1: Record<string, unknown> | null, L: ReadingLocale): Flag[] {
  const out: Flag[] = [];
  const tense = (at: string, t: string, ten: string) => {
    if (ten === "past" && PAST_BAD[L].test(t)) out.push({ at, reason: "tense_past" });
    if (ten === "future" && !FUT_OK[L].test(t)) out.push({ at, reason: "tense_future" });
  };
  const a = (A1 ?? {}) as { arc?: { id: string; title: string }[]; phases?: { id: string; title: string; text: string; more: string }[] };
  for (const m of a.arc ?? []) checkLine(out, `arc.${m.id}`, m.title, L, 4, "head");
  for (const p of P.phases) {
    const g = (a.phases ?? []).find((x) => x.id === p.id);
    if (!g) { out.push({ at: `phase.${p.id}`, reason: "missing" }); continue; }
    checkLine(out, `phase.${p.id}.title`, g.title, L, 4, "head"); checkLine(out, `phase.${p.id}`, g.text, L, 24); checkLine(out, `phase.${p.id}.more`, g.more, L, 24);
    tense(`phase.${p.id}`, `${g.text} ${g.more}`, p.tense);
  }
  const b = (B1 ?? {}) as { tps?: { id: string; title: string; text: string; tip: string }[]; now?: { title: string; text: string }; slices?: { id: string; title: string; text: string }[]; tracks?: { id: string; text: string }[] };
  for (const t of P.tps) {
    const g = (b.tps ?? []).find((x) => x.id === t.id);
    if (!g) { out.push({ at: `tp.${t.id}`, reason: "missing" }); continue; }
    checkLine(out, `tp.${t.id}.title`, g.title, L, 4, "head"); checkLine(out, `tp.${t.id}`, g.text, L, 24);
    if (t.kind === "next") checkLine(out, `tp.${t.id}.tip`, g.tip, L, 14, "one");
    tense(`tp.${t.id}`, g.text, t.kind === "past" ? "past" : "future");
  }
  if (b.now) { checkLine(out, "now.title", b.now.title, L, 4, "head"); checkLine(out, "now", b.now.text, L, 24); } else out.push({ at: "now", reason: "missing" });
  for (const s of P.slices) {
    const g = (b.slices ?? []).find((x) => x.id === s.id);
    if (!g) { out.push({ at: `slice.${s.id}`, reason: "missing" }); continue; }
    checkLine(out, `slice.${s.id}.title`, g.title, L, 4, "head"); checkLine(out, `slice.${s.id}`, g.text, L, 24); tense(`slice.${s.id}`, g.text, s.tense);
  }
  for (const t of P.tracks) { const g = (b.tracks ?? []).find((x) => x.id === t.id); if (!g) out.push({ at: `track.${t.id}`, reason: "missing" }); else checkLine(out, `track.${t.id}`, g.text, L, 24); }
  return out;
}

// ---------------------------------------------------------------- stored shape
const iso = (t: number) => new Date(t).toISOString();
export type LifePro = ReturnType<typeof assemble>;
function assemble(P: NonNullable<ProPack>, L: ReadingLocale, A1: Record<string, unknown>, B1: Record<string, unknown>, flags: Flag[]) {
  const a = A1 as { arc: { id: string; title: string }[]; phases: { id: string; title: string; text: string; more: string }[] };
  const b = B1 as { tps: { id: string; title: string; text: string; tip: string }[]; now: { title: string; text: string }; slices: { id: string; title: string; text: string }[]; tracks: { id: string; text: string }[] };
  const AN = AREA_NAME[L];
  return {
    version: PRO_VERSION, locale: L, at: new Date().toISOString(), now_iso: iso(P.E.now),
    arc: P.mds.map((m) => ({ id: m.id, start_iso: iso(m.s), end_iso: iso(m.e), tone: m.tone, title: a.arc.find((x) => x.id === m.id)?.title ?? "" })),
    phases: P.phases.map((p) => {
      const g = a.phases.find((x) => x.id === p.id);
      return { id: p.id, chapter_id: p.chapter_id, start_iso: iso(p.s), end_iso: iso(p.e), tense: p.tense, tone: p.tone, areas: p.areas, area_names: p.areas.map((x) => AN[x]), title: g?.title ?? "", text: g?.text ?? "", more: g?.more ?? "", why: whyText(L, p.why, p.tense !== "past") };
    }),
    turning_points: P.tps.map((t) => {
      const g = b.tps.find((x) => x.id === t.id);
      return { id: t.id, kind: t.kind, area: t.area, area_name: AN[t.area], from_iso: iso(t.from), to_iso: iso(t.to), peak_iso: iso(t.peak), title: g?.title ?? "", text: g?.text ?? "", tip: t.kind === "next" ? g?.tip ?? "" : "", why: whyText(L, t.why, t.kind === "next") };
    }),
    now: P.cur ? { chapter_id: P.cur.chapter_id, start_iso: iso(P.cur.s), end_iso: iso(P.cur.e), title: b.now?.title ?? "", text: b.now?.text ?? "" } : null,
    slices: P.slices.map((s) => {
      const g = b.slices.find((x) => x.id === s.id);
      return { id: s.id, start_iso: iso(s.s), end_iso: iso(s.e), tense: s.tense, tone: s.tone, title: g?.title ?? "", text: g?.text ?? "", why: whyText(L, s.why, true) };
    }),
    tracks: P.tracks.map((t) => ({ id: t.id, name: AN[t.id], windows: t.windows.map((w) => ({ start_iso: iso(w.s), end_iso: iso(w.e), strength: w.strength })), now: t.now, text: b.tracks.find((x) => x.id === t.id)?.text ?? "", why: [WHY[L].track.replace("{a}", AN[t.id])] })),
    stats: { flags: flags.map((x) => `${x.at}:${x.reason}${x.hit ? `(${x.hit})` : ""}`), blocking: flags.filter((x) => BLOCKING.has(x.reason)).length },
  };
}

/** Ids come back exactly (schema enum); if one is still off, fall back to the item's position. */
function fixIds(o: Record<string, unknown>, key: string, want: string[]) {
  const xs = (o[key] ?? []) as { id: string }[];
  const clean = (x: string) => String(x ?? "").replace(/^[-\s]+/, "").split(/[\s|]/)[0];
  xs.forEach((x, i) => { const c = clean(x.id); x.id = want.includes(c) ? c : want[i] ?? c; });
}
// ---------------------------------------------------------------- runner
type Row = { id: string; profile_id: string; locale: ReadingLocale; status: string; content: Record<string, unknown> | null; facts: V2Facts | null; updated_at: string };
export async function writeLifePro(admin: SupabaseClient, readingIds: string[], opts: { dryRun?: boolean; now?: string } = {}) {
  const t0 = Date.now();
  const { data } = await admin.from("readings").select("id, profile_id, locale, status, content, facts, updated_at").in("id", readingIds);
  const rows = ((data ?? []) as Row[]).filter((r) => r.status === "ready" && r.facts?.chart && r.content);
  if (!rows.length || rows.length !== readingIds.length) return { ok: false, error: "not_ready_or_missing" };
  if (new Set(rows.map((r) => r.profile_id)).size !== 1) return { ok: false, error: "mixed_profiles" };
  if (!v7Allowed(rows[0].profile_id)) return { ok: false, error: "not_allowlisted" };
  if (rows.some((r) => r.facts!.is_child)) return { ok: false, error: "child_chart" };
  const nowMs = opts.now ? Date.parse(opts.now) : Date.now();
  const base = rows.find((r) => r.locale === "en") ?? rows[0];
  const P = buildPack(base.facts!, nowMs);
  if (!P) return { ok: false, error: "no_engine" };
  const tot = { cost: 0, calls: 0 };
  const ctxOf = (r: Row, L: ReadingLocale): Ctx => ({ admin, profileId: r.profile_id, readingId: r.id, L, tot, ids: [] });
  const timings: Record<string, number> = {};
  const tp = Date.now();
  const plan = await call(ctxOf(base, "en"), PLAN_SYS, `TASK: plan every item below.\n\n${factLines(P)}`, "v7_pro_plan", planSchema(P), 12000, () => [], "medium");
  timings.plan = Date.now() - tp;
  if (!plan.out) return { ok: false, error: "plan_failed", cost_usd: tot.cost, calls: tot.calls };
  const pl = plan.out as unknown as Plan;
  const results = await Promise.all(rows.map(async (r) => {
    const L = r.locale, ctx = ctxOf(r, L), tw = Date.now();
    const [a, b] = await Promise.all([
      call(ctx, writerSys(L), writerUserA(P, pl), "v7_pro_a", schemaA(P), 14000, () => [], "low"),
      call(ctx, writerSys(L), writerUserB(P, pl), "v7_pro_b", schemaB(P), 14000, () => [], "low"),
    ]);
    timings[`write_${L}`] = Date.now() - tw;
    if (!a.out || !b.out) return { r, L, pro: null, flags: [{ at: "write", reason: "missing" }] as Flag[] };
    fixIds(a.out, "arc", ids(P.arcWrite)); fixIds(a.out, "phases", ids(P.phases));
    fixIds(b.out, "tps", ids(P.tps)); fixIds(b.out, "slices", ids(P.slices)); fixIds(b.out, "tracks", ids(P.tracks));
    const flags = proFlags(P, a.out, b.out, L);
    return { r, L, pro: assemble(P, L, a.out, b.out, flags), flags };
  }));
  const summary = {
    timings, total_ms: Date.now() - t0, cost_usd: Number(tot.cost.toFixed(5)), calls: tot.calls,
    turning_points: P.tps.map((t) => ({ id: t.id, kind: t.kind, area: t.area, year: yearOf(t.peak), from: monYr(t.from), score: t.score, why: t.why.map((w) => w.k) })),
    phases: P.phases.map((p) => `${p.id}:${p.tense}:${p.tone}:${p.areas.join("+")}`),
    slices: P.slices.map((s) => `${s.id}:${s.tense}:${s.tone}:${monYr(s.s)}`),
    per_locale: results.map((x) => ({ locale: x.L, ok: !!x.pro, flags: x.flags.map((f) => `${f.at}:${f.reason}${f.hit ? `(${f.hit})` : ""}`) })),
  };
  if (opts.dryRun) return { ok: true, dry_run: true, ...summary, preview: results.map((x) => x.pro) };
  const saved: string[] = [];
  for (const x of results) {
    if (!x.pro) continue;
    let cur = { content: x.r.content!, updated_at: x.r.updated_at };
    for (let i = 0; i < 3; i++) {
      const v7 = (cur.content.v7 ?? {}) as Record<string, unknown>;
      const life = (v7.life ?? {}) as Record<string, unknown>;
      const { data: upd } = await admin.from("readings").update({ content: { ...cur.content, v7: { ...v7, life: { ...life, pro: x.pro } } }, updated_at: new Date().toISOString() }).eq("id", x.r.id).eq("updated_at", cur.updated_at).eq("status", "ready").select("id");
      if ((upd ?? []).length) { saved.push(x.r.id); break; }
      const { data: fresh } = await admin.from("readings").select("content, updated_at").eq("id", x.r.id).maybeSingle();
      if (!fresh) break;
      cur = fresh as { content: Record<string, unknown>; updated_at: string };
    }
  }
  return { ok: saved.length === results.length, saved, ...summary };
}

/** Rollback: drop content.v7.life.pro (the v7.2 Life map shows again). */
export async function removeLifePro(admin: SupabaseClient, readingId: string) {
  const { data } = await admin.from("readings").select("id, content, updated_at").eq("id", readingId).maybeSingle();
  const r = data as { id: string; content: Record<string, unknown> | null; updated_at: string } | null;
  const v7 = (r?.content?.v7 ?? null) as Record<string, unknown> | null;
  const life = (v7?.life ?? null) as Record<string, unknown> | null;
  if (!r || !life?.pro) return { ok: false, error: "no_pro" };
  const { pro: _p, ...rest } = life;
  const { data: upd } = await admin.from("readings").update({ content: { ...r.content, v7: { ...v7, life: rest } }, updated_at: new Date().toISOString() }).eq("id", r.id).eq("updated_at", r.updated_at).select("id");
  return (upd ?? []).length ? { ok: true } : { ok: false, error: "concurrent_update" };
}
