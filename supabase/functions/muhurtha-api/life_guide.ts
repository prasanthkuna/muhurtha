/**
 * MUH-16 Life map "Vedic Guide", guide4 (t180u). One pipeline:
 *   birth input -> vedic_core.buildChart (every Vedic fact, chart-generic)
 *   -> buildGuide (per-card fact sheets in plain words, code-written)
 *   -> buildRequests (gpt-6-luna writes titles, gists, chapter lines, stories, tips; raw, no post-filter)
 *   -> assemble (stored at content.v7.life.guide, version "guide4") -> app renders.
 * Telugu: the code-written fact lines are rendered into Telugu by one faithful-translation call; the
 * stories are written natively in Telugu. Owner allowlist only (v7Allowed). Rollback: v7_life_guide_remove.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReadingLocale } from "./reading_v2.ts";
import { type BioRow, natalChartFor } from "./engine.ts";
import { call, type Ctx, type Flag, v7Allowed } from "./v7.ts";
import { buildChart, type Chart, DASHA_ORDER, doubleOn, link, type Md, NAK_EN, natFriend, nth, type P, type Seg, SIGN_EN, type TEvent, YR } from "./vedic_core.ts";

export const GUIDE_VERSION = "guide4";
const DAY = 86400000;
export type Tone = "support" | "mixed" | "cost";

// ---------------------------------------------------------------- plain words
const PN = (p: string) => p === "Sun" || p === "Moon" ? `the ${p}` : p;
const PNc = (p: string) => p === "Sun" || p === "Moon" ? `The ${p}` : p;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Areas already contain commas, so a list of areas is split with semicolons to stay readable. */
const areaList = (hs: number[]) => { const xs = hs.map((h) => AREA[h - 1]); return xs.length <= 1 ? (xs[0] ?? "") : xs.length === 2 ? `${xs[0]}, as well as ${xs[1]}` : `${xs.slice(0, -1).join("; ")}; and ${xs[xs.length - 1]}`; };
const andList = (xs: string[]) => xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
export const AREA = ["your body, health and personality", "family, speech and savings", "courage, siblings and short trips", "home, mother and peace of mind", "children, creativity and study",
  "daily work, health upkeep and rivals", "partner and agreements", "sudden changes and shared money", "luck, teachers and long trips", "career and reputation", "income, gains and friends", "rest, spending and far places"];
const AREA_TITLE = ["Self", "Family and savings", "Courage and siblings", "Home and mother", "Children and study", "Daily work and health", "Partner", "Sudden changes", "Luck and teachers", "Career", "Income and friends", "Rest and far places"];
const KARAKA: Record<P, string> = {
  Sun: "The Sun stands for confidence, authority, your father and how the world sees you.",
  Moon: "The Moon stands for the mind, feelings, your mother and the comfort you need to feel safe.",
  Mars: "Mars stands for drive, courage, property, siblings and the will to act.",
  Mercury: "Mercury stands for thinking, speech, trade, skills and learning.",
  Jupiter: "Jupiter stands for wisdom, teachers, children, wealth and good counsel.",
  Venus: "Venus stands for love, comfort, art, vehicles and the good things of life.",
  Saturn: "Saturn stands for duty, hard work, endurance and results that last.",
  Rahu: "Rahu stands for big hungers, foreign or unusual paths, technology and sudden rises.",
  Ketu: "Ketu stands for letting go, research, inner pull and a quiet kind of wisdom.",
};
const THEMES: { young: string[]; adult: string[] }[] = [
  { young: ["how you saw yourself", "standing on your own feet"], adult: ["your health and daily rhythm", "how you carry yourself", "personal goals", "a fresh personal start"] },
  { young: ["family life at home", "the way you spoke"], adult: ["family finances", "what you save", "how you speak and are heard", "family ties"] },
  { young: ["siblings and cousins", "courage to try new things"], adult: ["initiative and courage", "siblings and close helpers", "short travel and messages", "skills you practise"] },
  { young: ["home and mother", "feeling safe at home"], adult: ["home and property", "your mother and inner peace", "vehicles and comforts", "where you live"] },
  { young: ["learning and play", "creative play"], adult: ["learning and higher skills", "creative work", "children or creative projects", "matters of the heart"] },
  { young: ["daily routine", "health in childhood"], adult: ["workload and service", "health upkeep", "competition", "debts and problem-solving"] },
  { young: ["friendships"], adult: ["partnership and commitment", "agreements and deals", "meeting others halfway", "business partners"] },
  { young: ["sudden changes at home"], adult: ["sudden changes", "shared money and in-laws", "research and hidden matters", "inner change"] },
  { young: ["elders and values", "your father's guidance"], adult: ["mentors and higher learning", "faith and values", "long trips", "father and elders"] },
  { young: ["duties and good conduct"], adult: ["career direction", "public reputation", "responsibility at work", "recognition"] },
  { young: ["friend circles", "wishes and rewards"], adult: ["income and gains", "networks and friends", "long-held wishes", "elder siblings"] },
  { young: ["rest and sleep", "time away from home"], adult: ["spending and investments", "foreign links and far places", "rest and retreat", "letting go of the old"] },
];
const DIG_LINE = (p: P, c: Chart) => {
  const x = c.planets[p], lord = c.lords ? x.dispositor : x.dispositor;
  switch (x.dignity) {
    case "exalted": return "This is its sign of exaltation, where it is at its strongest.";
    case "moolatrikona": return "This is its moolatrikona sign (its own office), so it works with full authority.";
    case "own": return "It is in its own sign, so it works at full strength and its results last.";
    case "friendly": return `The sign belongs to ${PN(lord)}, a friend, so it feels at home and gives freely.`;
    case "neutral": return `The sign belongs to ${PN(lord)}, which is neutral to it, so it works in an even way.`;
    case "enemy": return `The sign belongs to ${PN(lord)}, a natural rival, so it works with friction and its results come late or through effort.`;
    case "debilitated": return x.neechaBhanga.length ? `This is its sign of debilitation (its weakest sign), but the weakness is cancelled (Neecha Bhanga) because ${andList(x.neechaBhanga.map(nbWhy))}.` : "This is its sign of debilitation (its weakest sign), so its gifts need conscious care.";
    default: return `It has no sign of its own, so it acts through ${PN(lord)}, the lord of the sign it sits in.`;
  }
};
function nbWhy(code: string) {
  const [k, q] = code.split(":");
  return k === "lord_kendra" ? `${PN(q)}, the lord of that sign, stands in a pillar spot (kendra)`
    : k === "exlord_kendra" ? `${PN(q)}, the lord of its exaltation sign, stands in a pillar spot (kendra)`
    : k === "exalted_here_kendra" ? `${PN(q)}, which is exalted in that sign, stands in a pillar spot (kendra)`
    : k === "exchange" ? `it has swapped signs with ${PN(q)}` : k === "aspected_by_lord" ? `${PN(q)}, the lord of that sign, looks at it` : "it is exalted in the navamsa (D9)";
}
const POS_FROM = (n: number) => n === 1 ? "sits together with" : [4, 7, 10].includes(n) ? "stands at an active angle (kendra) from" : n === 5 || n === 9 ? "sits in a lucky trine (trikona) from"
  : n === 2 ? "sits in the savings spot from" : n === 11 ? "sits in the gains spot from" : n === 3 ? "sits in the effort spot from" : n === 6 ? "sits in the strained spot from" : n === 8 ? "sits in the hidden spot from" : "sits in the draining spot from";
const posScore = (n: number) => n === 5 || n === 9 ? 1 : n === 2 || n === 11 || [4, 7, 10].includes(n) ? 0.5 : [6, 8, 12].includes(n) ? -1 : 0;
const digScore = (c: Chart, p: P) => { const x = c.planets[p]; return ["exalted", "moolatrikona", "own"].includes(x.dignity) ? 1 : x.dignity === "debilitated" ? (x.neechaBhanga.length ? 0 : -1) : x.dignity === "enemy" ? -0.5 : x.dignity === "friendly" ? 0.25 : 0; };
const FR_TXT: Record<string, string> = { friend: "treats it as a natural friend", enemy: "treats it as a natural rival", neutral: "is neutral towards it" };
const NATURE_SHORT = (c: Chart, p: P) => { const f = c.planets[p].func, r = c.planets[p].funcRule; return r === "lagna" ? "your Lagna lord (the chart's own guide)" : f >= 2 ? "your Yogakaraka (the chart's best helper)" : f > 0 ? "a helper for your chart" : f < 0 ? "a demanding planet for you" : "a mixed planet for you"; };
const toneOfScore = (s: number): Tone => s >= 1.5 ? "support" : s <= -0.5 ? "cost" : "mixed";
const RESULT: Record<Tone, string> = { support: "so overall this flows well: help arrives and results come more easily", mixed: "so overall it is a mix: some help, some push needed", cost: "so overall it asks for effort: results come later or through hard work" };

/** One combined score drives the badge, the "gets along" line and the best / heaviest picks. */
export function relScore(c: Chart, main: P, sub: P) {
  const f = c.planets[sub].func, d = digScore(c, sub);
  if (main === sub) return { score: f + d + 0.5, fr: "self" as const, n: 1 };
  const fr = natFriend(main, sub), n = nth(c.planets[main].sign, c.planets[sub].sign);
  return { score: f + (fr === "friend" ? 1 : fr === "enemy" ? -1 : 0) + posScore(n) + d, fr, n };
}
function alongText(c: Chart, main: P, sub: P) {
  const r = relScore(c, main, sub), t = toneOfScore(r.score);
  const nat = NATURE_SHORT(c, sub), x = c.planets[sub];
  const dg = ["exalted", "moolatrikona", "own"].includes(x.dignity) ? ", strong in its sign" : x.dignity === "debilitated" && !x.neechaBhanga.length ? ", weak in its sign" : x.dignity === "enemy" ? ", uneasy in its sign" : "";
  const text = main === sub
    ? `Its own sub-phase: ${PN(sub)} runs both layers and is ${nat}${dg}, ${RESULT[t]}.`
    : `${PNc(main)} ${FR_TXT[r.fr]}, ${PN(sub)} ${POS_FROM(r.n)} ${PN(main)}, and ${PN(sub)} is ${nat}${dg}, ${RESULT[t]}.`;
  return { tone: t, score: r.score, text, effect: RESULT[t].replace(/^so overall /, "") };
}
function mdTone(c: Chart, p: P) {
  const x = c.planets[p];
  const h = [1, 4, 5, 7, 9, 10].includes(x.house) ? 1 : [6, 8, 12].includes(x.house) ? -1 : 0;
  const yg = c.yogas.some((y) => y.planets.includes(p) && !y.weak && /^(raja|mahapurusha|yogakaraka|gajakesari|neecha_bhanga|dhana)/.test(y.key)) ? 0.5 : 0;
  const s = x.func + h + digScore(c, p) + yg;
  return s >= 1.5 ? "support" : s <= -0.5 ? "cost" : "mixed" as Tone;
}

// ---------------------------------------------------------------- dates
const MON_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];
const MON_TE = ["జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జులై", "ఆగస్టు", "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్"];
const ist = (t: number) => new Date(t + 5.5 * 3600000);
export const monYr = (t: number, L: ReadingLocale = "en") => { const d = ist(t); return `${(L === "te" ? MON_TE : MON_EN)[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const yr = (t: number) => ist(t).getUTCFullYear();
const span = (a: number, b: number, L: ReadingLocale = "en") => monYr(a, L) === monYr(b, L) ? monYr(a, L) : `${monYr(a, L)} – ${monYr(b, L)}`;
const iso = (t: number) => new Date(t).toISOString();

// ---------------------------------------------------------------- sky events
const EV: Record<TEvent["k"], { name: string; te: string; mean: string; mean_te: string; prio: number }> = {
  sade_sati: { name: "Sade Sati (Saturn's seven-and-a-half-year crossing over your Moon sign)", te: "ఏలినాటి శని (మీ చంద్ర రాశి మీదుగా శని ఏడున్నరేళ్ల ప్రయాణం)", mean: "A long test of duty and stamina: workload rises, and slow, honest effort is what gets rewarded.", mean_te: "బాధ్యతలు, ఓపిక రెండూ పరీక్షకు వచ్చే కాలం. పని బరువు పెరుగుతుంది, నెమ్మదిగా నిజాయితీగా చేసే కష్టానికే ఫలం వస్తుంది.", prio: 5 },
  ashtama: { name: "Ashtama Shani (Saturn in the hidden spot from your Moon sign)", te: "అష్టమ శని (మీ చంద్ర రాశి నుంచి ఎనిమిదో ఇంట్లో శని)", mean: "A heavier spell: results slow down, health and money need watching, and big risks are best avoided.", mean_te: "కొంచెం బరువైన కాలం. ఫలితాలు నెమ్మదిస్తాయి, ఆరోగ్యం, డబ్బు మీద కన్నేసి ఉంచండి, పెద్ద సాహసాలు వద్దు.", prio: 4 },
  ardhashtama: { name: "Ardhashtama Shani (Saturn in the home spot from your Moon sign)", te: "అర్ధాష్టమ శని (మీ చంద్ర రాశి నుంచి నాలుగో ఇంట్లో శని)", mean: "Home, property and peace of mind need attention; inner pressure is higher than it looks.", mean_te: "ఇల్లు, ఆస్తి, మనశ్శాంతి మీద దృష్టి కావాలి. బయటికి కనిపించేదానికంటే లోపలి ఒత్తిడి ఎక్కువ ఉంటుంది.", prio: 2 },
  s_return: { name: "Saturn return (Saturn back in its birth sign)", te: "శని తిరిగి జన్మ రాశికి", mean: "The thirty-year duty cycle comes round: you take stock and rebuild on firmer ground.", mean_te: "ముప్పై ఏళ్ల బాధ్యతల చక్రం మళ్లీ తిరిగి వస్తుంది. ఆగి లెక్క చూసుకుని, గట్టి పునాది మీద మళ్లీ కట్టుకునే టైమ్.", prio: 3 },
  j_return: { name: "Jupiter return (Jupiter back in its birth sign)", te: "గురుడు తిరిగి జన్మ రాశికి", mean: "A twelve-year reset of luck, learning and good counsel: a good window to begin long plans.", mean_te: "పన్నెండేళ్లకోసారి అదృష్టం, చదువు, మంచి సలహా మళ్లీ కొత్తగా మొదలవుతాయి. పెద్ద పనులు మొదలుపెట్టడానికి మంచి టైమ్.", prio: 3 },
};
const GRADE: Record<string, { en: string; te: string }> = {
  hard: { en: "Your chart gives this sign few support points (Ashtakavarga), so this one is likely harder than usual.", te: "మీ జాతకంలో ఈ రాశికి అష్టకవర్గ బలం తక్కువ, కాబట్టి ఇది మామూలు కంటే కొంచెం గట్టిగా ఉండొచ్చు." },
  mixed: { en: "Your chart gives this sign average support points (Ashtakavarga), so expect a mixed run.", te: "మీ జాతకంలో ఈ రాశికి అష్టకవర్గ బలం మధ్యస్థం, కాబట్టి కలగలుపుగా ఉంటుంది." },
  soft: { en: "Your chart gives this sign plenty of support points (Ashtakavarga), so this one is likely softer than usual.", te: "మీ జాతకంలో ఈ రాశికి అష్టకవర్గ బలం ఎక్కువ, కాబట్టి ఇది మామూలు కంటే మెత్తగా గడుస్తుంది." },
};
function evWhen(x: TEvent, L: ReadingLocale) {
  const b = x.breaks.map((r) => span(r.s, r.e, L));
  let s = span(x.s, x.e, L);
  if (L === "te") {
    if (b.length) s += ` (మధ్యలో ${b.join(", ")} కొంచెం విరామం)`;
    if (x.revisit) s += `; మళ్లీ కొద్దిగా ${span(x.revisit.s, x.revisit.e, L)}`;
  } else {
    if (b.length) s += ` (pauses ${andList(b)} while ${x.who} crosses back over the sign edge)`;
    if (x.revisit) s += `; short revisit ${span(x.revisit.s, x.revisit.e, L)}`;
  }
  return s;
}
type Sky = { k: string; s: number; when: string; event: string; meaning: string; grade: string; prio: number; area?: string };
const DT_AREAS: { key: string; H: number[]; minAge: number; name: string; te: string }[] = [
  { key: "career", H: [10], minAge: 18, name: "career and reputation", te: "ఉద్యోగం, పేరు" },
  { key: "money", H: [2, 11], minAge: 20, name: "income and savings", te: "సంపాదన, పొదుపు" },
  { key: "partner", H: [7], minAge: 22, name: "partner and commitment", te: "జీవిత భాగస్వామి, ఒప్పందాలు" },
  { key: "home", H: [4], minAge: 22, name: "home and property", te: "ఇల్లు, ఆస్తి" },
  { key: "children", H: [5], minAge: 25, name: "children or a creative project", te: "పిల్లలు లేదా సృజనాత్మక పని" },
];

// ---------------------------------------------------------------- fact sheets
export type Guide = ReturnType<typeof buildGuide>;
export function buildGuide(c: Chart, nowMs: number) {
  const age = (t: number) => Math.floor((t - c.birth) / YR);
  const ageNow = age(nowMs);
  const tense = (s: number, e: number) => e <= nowMs ? "past" : s > nowMs ? "future" : "current";
  // planets section
  const planets = DASHA_ORDER.slice().sort((a, b) => ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"].indexOf(a) - ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"].indexOf(b)).map((p) => planetSheet(c, p));
  const yogas = c.yogas.map((y) => ({ key: y.key, name: y.name, planets: y.planets, gloss: YOGA_GLOSS[y.key.split(":")[0]] ?? "", cond: cap(y.cond) + ".", weak: y.weak ? `Weakened: ${y.weak}.` : "" }));
  // events per card
  const evs: Sky[] = c.events.map((x) => ({ k: x.k, s: x.s, when: evWhen(x, "en"), when_te: evWhen(x, "te"), event: EV[x.k].name, meaning: EV[x.k].mean, grade: x.grade, prio: EV[x.k].prio } as Sky & { when_te: string }));
  const usedThemes = new Set<string>();
  const themeOf = (p: P, a: number, mdUsed: Set<string>) => {
    const hs = [...new Set([...c.planets[p].rules, c.planets[p].house, ...((p === "Rahu" || p === "Ketu") ? c.planets[c.planets[p].dispositor].rules : [])])];
    const pick: string[] = [];
    for (let round = 0; round < 4 && pick.length < 2; round++) for (const h of hs) {
      const bank = a < 15 ? THEMES[h - 1].young : THEMES[h - 1].adult, t = bank[round];
      if (t && !mdUsed.has(t) && pick.length < 2) { pick.push(t); mdUsed.add(t); }
    }
    void usedThemes;
    return pick;
  };
  const curMd = c.mds.find((m) => m.s <= nowMs && nowMs < m.e)!;
  const lastAge = 85;
  const mds = c.mds.filter((m) => m.e > c.birth && age(m.s) < lastAge).map((m, i, arr) => {
    const t = tense(m.s, m.e), s0 = Math.max(m.s, c.birth);
    const section = t === "current" ? "current" : t === "future" ? (arr[i - 1] === curMd ? "next" : "later") : (m.e < nowMs - 15 * YR ? "early" : "recent");
    const mdUsed = new Set<string>();
    const ads = m.ads.filter((a) => a.e > c.birth).map((a) => {
      const as = Math.max(a.s, c.birth), al = alongText(c, m.lord, a.lord), ta = tense(as, a.e), ag = age(as);
      const sky: Sky[] = evs.filter((x) => x.s >= as && x.s < a.e);
      // one double-transit window per sub-phase (dasha-linked, age-gated)
      let win: Sky | null = null;
      for (const ar of DT_AREAS) {
        if (win) break;
        const lk = Math.max(...ar.H.map((H) => link(c, a.lord, H) + 0.5 * link(c, m.lord, H)));
        if (lk < 1) continue;
        for (let tt = as + 15 * DAY; tt < a.e; tt += 30 * DAY) {
          if (age(tt) < ar.minAge) continue;
          if (ar.H.some((H) => doubleOn(c, H, tt))) { win = { k: "double", s: tt, when: monYr(tt), event: `Double transit on ${ar.name} (Jupiter and Saturn both touch this area)`, meaning: "A classic turning-point marker: matters of this area tend to move forward.", grade: "", prio: 2, area: ar.key, when_te: monYr(tt, "te"), event_te: `${ar.te} మీద గురుడు, శని ఇద్దరి గోచారం`, meaning_te: "ఈ విషయాల్లో పనులు ముందుకు కదిలే మలుపు టైమ్ అని శాస్త్రం చెబుతుంది." } as Sky; break; }
        }
      }
      const cardSky = [...sky, ...(win ? [win] : [])];
      const key = cardSky.slice().sort((x, y) => y.prio - x.prio || x.s - y.s)[0] ?? null;
      const pds = ta === "current" ? a.pds.map((x) => {
        const r = alongText(c, a.lord, x.lord), tp = tense(x.s, x.e);
        const sk = evs.filter((v) => v.s >= x.s && v.s < x.e);
        return { id: `x_${x.lord.toLowerCase()}`, planet: x.lord, s: x.s, e: x.e, when: span(x.s, x.e), tense: tp, tone: r.tone, along: r.text, effect: r.effect, theme: themeOf(x.lord, age(x.s), new Set()), sky: sk, key: sk[0] ? `${sk[0].when}: ${sk[0].event}` : null };
      }) : [];
      return { id: `a_${m.lord.toLowerCase()}_${a.lord.toLowerCase()}`, planet: a.lord, s: as, e: a.e, when: span(as, a.e), tense: ta, age: ag, stage: stage(ag), tone: al.tone, score: al.score, along: al.text, effect: al.effect, theme: themeOf(a.lord, ag, mdUsed), sky: cardSky, key: key ? `${key.when}: ${key.event}` : null, pds };
    });
    const sc = ads.slice();
    const best = sc.slice().sort((x, y) => y.score - x.score || x.s - y.s)[0], heavy = sc.slice().sort((x, y) => x.score - y.score || x.s - y.s)[0];
    // Wording follows the same badges: no "hardest" when every sub-phase is supportive, no "easiest" when all ask for effort.
    const bh = !best || !heavy || best.id === heavy.id ? ""
      : heavy.tone === "support" ? `Easiest sub-phase: ${best.planet} (${yrsTxt(best.s, best.e)}). Every sub-phase in this main phase leans supportive.`
      : best.tone === "cost" ? `Every sub-phase in this main phase asks for effort; the lightest is ${best.planet} (${yrsTxt(best.s, best.e)}) and the heaviest ${heavy.planet} (${yrsTxt(heavy.s, heavy.e)}).`
      : `Easiest sub-phase: ${best.planet} (${yrsTxt(best.s, best.e)}). Hardest: ${heavy.planet} (${yrsTxt(heavy.s, heavy.e)}).`;
    // chapter beats
    const allSky = ads.flatMap((a) => a.sky.map((k) => ({ ...k, ad: a.planet })));
    const tp = (t === "current" ? allSky.filter((k) => k.s > nowMs).sort((x, y) => y.prio - x.prio || x.s - y.s)[0] : undefined) ?? allSky.slice().sort((x, y) => y.prio - x.prio || x.s - y.s)[0] ?? null;
    const next = arr[i + 1]?.lord ?? null;
    const tone = mdTone(c, m.lord);
    return {
      id: `m_${m.lord.toLowerCase()}`, planet: m.lord, s: s0, e: m.e, when: span(s0, m.e), ages: `${age(s0)}–${age(m.e)}`, age0: age(s0), stage: stage(age(s0)), tense: t, section, tone,
      reasons: mdReasons(c, m.lord), best_heavy: bh, best: best?.planet ?? null, heavy: heavy?.planet ?? null,
      opening: { when: monYr(s0), fact: `${PNc(ads[0].planet)} sub-phase opens the main phase (${ads[0].tone === "support" ? "an easy start" : ads[0].tone === "cost" ? "an effortful start" : "a mixed start"}); first themes: ${ads[0].theme.join("; ")}.` },
      turning: tp ? { when: tp.when, when_te: (tp as Sky & { when_te?: string }).when_te ?? tp.when, fact: `${tp.when}: ${tp.event}, in the ${tp.ad} sub-phase. ${tp.meaning}` } : { when: monYr(heavy?.s ?? s0), when_te: monYr(heavy?.s ?? s0, "te"), fact: `The ${heavy?.planet} sub-phase (${yrsTxt(heavy?.s ?? s0, heavy?.e ?? m.e)}) is the turning point: ${heavy?.effect}.` },
      ending: { when: monYr(m.e), fact: `${PNc(ads[ads.length - 1].planet)} sub-phase closes the main phase${next ? `, handing over to ${PN(next)}, ${NATURE_SHORT(c, next).replace(/ \(.*\)$/, "")}` : ""}.` },
      ads,
    };
  });
  const timeline = mds.map((m) => ({ planet: m.planet, s: m.s, e: m.e, tone: m.tone, current: m.tense === "current" }));
  return {
    c, ageNow, nowMs, lagna: SIGN_EN[c.lagna], moon_sign: SIGN_EN[c.moonSign], star: NAK_EN[c.moonNak], pada: c.moonPada, atmakaraka: c.atmakaraka, amatyakaraka: c.amatyakaraka,
    exact: c.exact, planets, yogas, timeline, mds, d10: d10Line(c),
  };
}
const stage = (a: number) => a < 5 ? "early childhood: home, care and play only" : a < 15 ? "school-age years: home, learning, friends and play" : a < 22 ? "youth: studies, first choices" : a < 40 ? "building years: work, home, family" : a < 60 ? "middle years: responsibility and harvest" : "later years: wisdom, health and legacy";
const yrsTxt = (s: number, e: number) => { const a = yr(s), b = yr(e); return a === b ? `${a}` : `${a}–${b}`; };
const YOGA_GLOSS: Record<string, string> = {
  gajakesari: "Jupiter and the Moon together in strength: a good name, wise counsel and protection in hard times.",
  budha_aditya: "The Sun and Mercury together: a sharp mind and skill with words and ideas.",
  chandra_mangala: "The Moon and Mars linked: enterprise and earning through effort.",
  mahapurusha: "One of the five great-person yogas: that planet's best qualities stand out in your life.",
  yogakaraka: "One planet rules both a pillar area and a luck area, so its periods lift the whole chart.",
  raja: "A pillar-area lord meets a luck-area lord: rise through effort and support.",
  dhana: "A wealth lord meets a luck or self lord: wealth built over time.",
  vipareeta: "Trouble cancels trouble: difficulties turn into gains, often late.",
  parivartana: "Two planets swap signs, so the areas they rule work together.",
  neecha_bhanga: "A weak planet's weakness is cancelled: struggle turns into strength.",
  kemadruma: "The Moon stands alone: feelings need conscious support.",
};
function mdReasons(c: Chart, p: P) {
  const x = c.planets[p], out: string[] = [NATURE_SHORT(c, p)];
  if (x.dignity) out.push(x.dignity === "debilitated" ? (x.neechaBhanga.length ? "weak sign but the weakness is cancelled" : "weak in its sign") : ["exalted", "moolatrikona", "own"].includes(x.dignity) ? "strong in its sign" : x.dignity === "enemy" ? "uneasy in its sign" : x.dignity === "friendly" ? "comfortable in its sign" : "neutral in its sign");
  out.push([5, 9].includes(x.house) ? "works from a luck area" : [1, 4, 7, 10].includes(x.house) ? "works from a power area" : [6, 8, 12].includes(x.house) ? "works from a hidden or tiring area" : "works from a growth area");
  for (const y of c.yogas.filter((y) => y.planets.includes(p))) out.push(`${y.name} yoga${y.weak ? " (weakened)" : ""}`);
  return out;
}
function natureLine(c: Chart, p: P) {
  const x = c.planets[p], L = SIGN_EN[c.lagna];
  const ar = (hs: number[]) => areaList(hs);
  switch (x.funcRule) {
    case "lagna": return `As ruler of your rising sign it is your Lagna lord (the chart's own guide), so its periods are about you and what you build by your own effort.`;
    case "yogakaraka": return `Ruling both a pillar area (kendra) and a luck area (trikona) makes it your Yogakaraka, the chart's best helper.`;
    case "trikona": return `Ruling a luck area (trikona: ${ar(x.rules.filter((h) => [5, 9].includes(h)))}) makes it a functional benefic for you.`;
    case "trishadaya": {
      const bad = x.rules.filter((h) => [3, 6, 11].includes(h)), soft = x.rules.filter((h) => [4, 7, 10].includes(h));
      return `Its rule over ${ar(bad)} (areas of effort, rivalry and desire, called trishadaya) makes it a functional malefic for ${L} rising: its gifts come through effort.${soft.length ? ` Its rule over ${ar(soft)} softens this.` : ""}`;
    }
    case "eighth": return "Ruling the area of sudden changes makes it a demanding planet for you.";
    case "eighth_exempt": return `It rules the area of sudden changes, but ${PN(p)} carries no blame for that, so it stays neutral for you.`;
    case "kendra_benefic": return "A natural benefic that rules only pillar areas (kendra) turns neutral for you (kendradhipati dosha).";
    case "kendra_malefic": return "A natural malefic that rules a pillar area (kendra) turns helpful for you.";
    case "node": { const d = x.dispositor, f = c.planets[d].func; return `It owns no sign, so it acts for ${PN(d)}, the lord of the sign it sits in, and carries ${PN(d)}'s nature for you (${f > 0 ? "a helper" : f < 0 ? "demanding" : "mixed"}).`; }
    default: return `It rules ${ar(x.rules)}, which leaves it neutral for you; it gives the results of where it sits.`;
  }
}
function moonLine(c: Chart, p: P) {
  const x = c.planets[p];
  if (p === "Moon") return `This is your Moon itself, in ${SIGN_EN[x.sign]}, in the star ${NAK_EN[x.nak]} ruled by ${PN(x.nakLord)}; that star decided which period your life began in.`;
  const n = x.fromMoon, fr = x.moonFriend;
  const pos = n === 1 ? "sits right beside your Moon, so it colours your mind and mood directly" : [4, 7, 10].includes(n) ? "faces your Moon from an active angle (kendra), so feelings and actions move together" : n === 5 || n === 9 ? "sits in a lucky trine (trikona) from your Moon, so your mind feels backed"
    : n === 2 ? "sits in the savings spot from your Moon, which ties feelings to money and family" : n === 11 ? "sits in the gains spot from your Moon, which supports earnings" : n === 3 ? "sits in the effort spot from your Moon, so courage grows with practice" : n === 6 ? "sits in the strained spot from your Moon, so it can stir worry" : n === 8 ? "sits in the hidden spot from your Moon, so its effects run deep and private" : "sits in the draining spot from your Moon, so it can tire the mind";
  return `${PNc(p)} ${pos}; it treats the Moon as ${fr === "friend" ? "a friend, so the two cooperate" : fr === "enemy" ? "a rival, so mood and action can pull apart" : "neither friend nor rival"}.`;
}
function planetSheet(c: Chart, p: P) {
  const x = c.planets[p], rows: { k: string; v: string }[] = [];
  const edge = x.edge ? ` It sits right at the ${x.edge === "end" ? "end" : "start"} of the sign (within one degree), so some astrologers read it in the ${x.edge === "end" ? "next" : "previous"} sign.` : "";
  const job = p === "Rahu" || p === "Ketu"
    ? `It works from ${AREA[x.house - 1]} and carries out the jobs of ${PN(x.dispositor)} (${areaList(c.planets[x.dispositor].rules)}).`
    : `For ${SIGN_EN[c.lagna]} rising, ${PN(p)} rules ${areaList(x.rules)}, and works from ${AREA[x.house - 1]}.`;
  rows.push({ k: "Comfort", v: `${PNc(p)} sits in ${SIGN_EN[x.sign]}. ${DIG_LINE(p, c)}${edge}` });
  rows.push({ k: "Star", v: `It is in the star (nakshatra) ${NAK_EN[x.nak]}, ruled by ${PN(x.nakLord)}, so ${PN(x.nakLord)}'s periods also switch on its results.` });
  const d9 = x.vargottama ? "It holds the same sign in the navamsa (D9, the inner-strength chart), called vargottama, which makes it dependable." : x.d9Dig === "exalted" ? "It is exalted in the navamsa (D9, the inner-strength chart), so its deeper strength is high." : x.d9Dig === "debilitated" ? "It is weak in the navamsa (D9, the inner-strength chart), so its deeper strength needs care." : x.d9Dig === "own" ? "It is in its own sign in the navamsa (D9, the inner-strength chart), which adds steady strength." : "";
  if (d9) rows.push({ k: "Inner strength", v: d9 });
  const notes = [x.combust ? "It is close to the Sun (combust), so its own signals are muted and need conscious use." : "", x.retro && p !== "Rahu" && p !== "Ketu" ? "It was moving backwards (retrograde) at birth, so its results tend to come through review and second tries." : ""].filter(Boolean).join(" ");
  if (notes) rows.push({ k: "Notes", v: notes });
  rows.push({ k: "Looks at", v: `It casts its look (drishti) on ${areaList(x.aspects)}.` });
  rows.push({ k: "With your Moon", v: moonLine(c, p) });
  const ys = c.yogas.filter((y) => y.planets.includes(p));
  if (ys.length) rows.push({ k: "Special combination", v: ys.map((y) => `${y.name} yoga (${y.cond}${y.weak ? `; weakened: ${y.weak}` : ""}).`).join(" ") });
  if (p === c.atmakaraka) rows.push({ k: "Soul planet", v: "It is your Atmakaraka (soul planet, the highest-degree planet in the Jaimini system), so its lessons run through your whole life." });
  return { p, one_line: KARAKA[p], job, nature: natureLine(c, p), rows, func: x.func };
}
function d10Line(c: Chart) {
  if (!c.d10) return null;
  const { lord10, sign, dig } = c.d10;
  const w = dig === "exalted" ? "exalted, a strong career signature" : dig === "debilitated" ? "weak, so career gains need patience and skill" : dig === "own" ? "in its own sign, a steady career signature" : dig === "friendly" ? "in a friendly sign, a comfortable career signature" : dig === "enemy" ? "in an unfriendly sign, so career moves take extra effort" : "in a neutral sign";
  return `In your career chart (D10), ${PN(lord10)}, the lord of your career area, sits in ${SIGN_EN[sign]}: ${w}.`;
}

// ---------------------------------------------------------------- writer
const BANNED = ["conversation", "talk", "discussion", "sit-down", "check-in", "steady", "steadily", "quiet focus", "with care", "extra care", "extra effort", "patience", "brings you joy", "wider horizons", "the path", "journey", "chapter", "stretch", "energy", "focus on", "a sense of", "may have", "might have", "could have", "perhaps", "comes into focus", "in the picture", "around this time", "self-care", "growth", "blessing", "universe", "realm", "navigate", "embrace", "foster", "resilience", "thrive", "tapestry", "act", "plot", "scene", "logline", "twist"];
const TE_RULES = "LANGUAGE: Telugu script only, natural Hyderabad Telugu the way a polite friend talks. Always మీరు with polite spoken endings (-ండి, ఉంటారు, అనిపిస్తుంది); never నువ్వు, రా or రేయ్. The only English loanwords allowed are ఫోన్ and టైమ్; every other word is Telugu, written in Telugu letters. Never use Tamil, Kannada, Latin or any other script. No bookish words (కలదు, యొక్క, మరియు, తద్వారా, వ్యక్తి, ప్రణాళిక, విశ్వాసం, ఆందోళన, తెలియజేయ, కేటాయించ, శ్రద్ధగా). Vedic terms in their common Telugu forms: మహాదశ, అంతర్దశ, లగ్నం, రాశి, నక్షత్రం, యోగం, ఏలినాటి శని, అష్టమ శని, అర్ధాష్టమ శని; planets సూర్యుడు, చంద్రుడు, కుజుడు, బుధుడు, గురుడు, శుక్రుడు, శని, రాహువు, కేతువు. Month names in Telugu; years as digits.";
function sys(L: ReadingLocale) {
  return [
    "You are a seasoned Vedic astrologer writing one person's Life map for a mobile app, like a family astrologer who knows this chart well. Output JSON only, matching the schema.",
    "The app already prints every chart fact from code (each planet's role, placement, the sub-phase relations and the sky events). Never repeat or recite those facts; say what they MEAN for this person's life.",
    "HARD RULES:",
    "1. Every text field is EXACTLY two complete sentences, eight to twenty words each, no semicolons, no lists. Tips are ONE short sentence.",
    "2. Titles: two to four words in sentence case: capitalise ONLY the first word and planet or yoga names (right: 'Home and gains', 'Mercury\'s wise years'; wrong: 'Home and Gains', 'Mercury\'s Wise Years'). Never start two texts with the same three words. Never open with 'This period', 'This time', 'During' or 'These years'.",
    "3. Tense: past = simple past, reflect only: no advice, no hedging words (may, might, could, can, perhaps, probably). current = present tense, direct, no hedging, no advice inside the story (the one gentle suggestion goes ONLY in now_suggestion). future = 'may' or 'can', plus one tip in the tip field.",
    "4. Never invent events. Do not claim school, college, jobs, promotions, marriage, children, moves, illness, travel or any happening. Write what the period was ABOUT (its theme words) and how it felt, in general terms. Mention a sky event or month only when it is given as key or turning fact, with its month and year exactly as given.",
    "5. Use the effect wording only: never recite friendship, rival, trine, angle, kendra, Ashtakavarga or points; never write house numbers, scores or digits other than years given to you.",
    "6. Age-appropriate: under five = home, care, play and family warmth only; five to fourteen = home, learning, friends and play; no career, money or romance before eighteen.",
    "7. Plain, warm, grade-seven words. Light Vedic terms only when given (Mahadasha = main phase, Antardasha = sub-phase), always with their plain meaning.",
    `8. Never use these words or phrases: ${BANNED.join(", ")}.`,
    L === "te" ? TE_RULES : "LANGUAGE: English, warm and clear, like a trusted family astrologer.",
  ].join("\n");
}
const Sx = { type: "string" };
const O = (props: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(props), properties: props });
const A = (item: Record<string, unknown>) => ({ type: "array", items: item });
const head = (g: Guide) => `PERSON: ${SIGN_EN[g.c.lagna]} rising, Moon in ${g.moon_sign}, birth star ${g.star}; age now ${g.ageNow}; today ${monYr(g.nowMs)}.`;
export function buildRequests(g: Guide, L: ReadingLocale) {
  const reqs: { name: string; system: string; user: string; schema: Record<string, unknown> }[] = [];
  const S = sys(L);
  reqs.push({
    name: "planets", system: S,
    user: `${head(g)}\n\nTASK: for each planet write gist (keep the planet field exactly as given, in English, e.g. \"Sun\"): two sentences on what this planet means in this person's everyday life, from its facts. Present tense; no advice.\n\nPLANETS:\n${g.planets.map((p) => JSON.stringify({ planet: p.p, stands_for: p.one_line, job: p.job, nature: p.nature, placement: p.rows.map((r) => r.v).join(" ") })).join("\n")}`,
    schema: O({ planets: A(O({ planet: { type: "string", enum: g.planets.map((p) => p.p) }, gist: Sx })) }),
  });
  for (const m of g.mds) {
    const cur = m.tense === "current";
    reqs.push({
      name: `md_${m.planet.toLowerCase()}`, system: S,
      user: `${head(g)}\n\nMAIN PHASE (Mahadasha): ${m.planet}, ${m.when}, ages ${m.ages}, ${m.stage}, tense ${m.tense}, tone ${m.tone}.\nWHY THE TONE: ${m.reasons.join("; ")}.\nOPENING FACT (${m.opening.when}): ${m.opening.fact}\nTURNING FACT (${m.turning.when}): ${m.turning.fact}\nENDING FACT (${m.ending.when}): ${m.ending.fact}\n\nTASK: write title; gist (why this main phase is the way it is, from the tone reasons); opening, turning and ending (each two sentences, each anchored on its fact; past chapters reflect, the current one is present, future uses may/can). Then, for EVERY sub-phase card below in order: title, story (two sentences: sentence one = what the sub-phase is about from its theme words, coloured by its effect; sentence two = how it felt (past), what is live now (current) or what may open (future), anchored on key if given), tip (future only, one sentence; empty string for past and current).${cur ? " Also write now_suggestion: one gentle suggestion sentence for the current sub-phase." : " now_suggestion = empty string."}\n\nSUB-PHASES:\n${m.ads.map((a) => JSON.stringify({ id: a.id, planet: a.planet, when: a.when, age: a.age, stage: a.stage, tense: a.tense, tone: a.tone, effect: a.effect, theme: a.theme, key: a.key })).join("\n")}`,
      schema: O({ title: Sx, gist: Sx, opening: Sx, turning: Sx, ending: Sx, now_suggestion: Sx, ads: A(O({ id: Sx, title: Sx, story: Sx, tip: Sx })) }),
    });
  }
  const ca = g.mds.flatMap((m) => m.ads).find((a) => a.tense === "current");
  if (ca?.pds.length) {
    reqs.push({
      name: "slices", system: S,
      user: `${head(g)}\n\nCURRENT SUB-PHASE: ${ca.planet}, ${ca.when}.\nTASK: for each slice (Pratyantar) write title and line: two short sentences on ONE life area from its theme, coloured by its effect. Past and current slices give NO advice; a future slice may end its second sentence with a short pointer using may or can. Mention a sky event only if key is given.\n\nSLICES:\n${ca.pds.map((x) => JSON.stringify({ id: x.id, planet: x.planet, when: x.when, tense: x.tense, effect: x.effect, theme: x.theme, key: x.key })).join("\n")}`,
      schema: O({ slices: A(O({ id: Sx, title: Sx, line: Sx })) }),
    });
  }
  return reqs;
}
/** Code-written strings that need Telugu (faithful translation, one call). */
function codeStrings(g: Guide) {
  const m: Record<string, string> = {};
  g.planets.forEach((p) => { m[`p.${p.p}.one`] = p.one_line; m[`p.${p.p}.job`] = p.job; m[`p.${p.p}.nat`] = p.nature; p.rows.forEach((r, i) => { m[`p.${p.p}.r${i}`] = r.v; }); });
  g.yogas.forEach((y, i) => { m[`y.${i}.name`] = `${y.name} yoga`; m[`y.${i}.gloss`] = y.gloss; m[`y.${i}.cond`] = y.cond; if (y.weak) m[`y.${i}.weak`] = y.weak; });
  if (g.d10) m["d10"] = g.d10;
  g.mds.forEach((md) => { if (md.best_heavy) m[`${md.id}.bh`] = md.best_heavy; md.ads.forEach((a) => { m[`${a.id}.along`] = a.along; a.pds.forEach((x) => { m[`${a.id}.${x.id}.along`] = x.along; }); }); });
  return m;
}
function translateReqs(g: Guide) {
  const all = Object.entries(codeStrings(g)), half = Math.ceil(all.length / 2);
  return [all.slice(0, half), all.slice(half)].map((part, i) => ({
    name: `te_facts_${i}`,
    system: ["You translate fixed chart facts for a Telugu astrology app. Output JSON only.", "Translate each English line into Telugu faithfully: same meaning, nothing added or dropped, same number of sentences. Do not soften or embellish.", TE_RULES, "Keep Vedic terms in brackets as their common Telugu forms (for example కేంద్రం, త్రికోణం, నవాంశ, దృష్టి, నీచ భంగం, ఆత్మకారకుడు, యోగకారకుడు)."].join("\n"),
    user: `LINES (id: English):\n${part.map(([k, v]) => `${k}: ${v}`).join("\n")}`,
    schema: O({ items: A(O({ id: Sx, te: Sx })) }),
  }));
}

// ---------------------------------------------------------------- assemble
type Out = Record<string, unknown>;
export function assemble(g: Guide, L: ReadingLocale, outs: Out[], te: Record<string, string> = {}) {
  const T = (id: string, en: string) => L === "te" ? (te[id] ?? en) : en;
  const pl = new Map(((outs.find((o) => o.planets)?.planets ?? []) as { planet: string; gist: string }[]).map((x) => [x.planet, x.gist]));
  const sl = new Map(((outs.find((o) => o.slices)?.slices ?? []) as { id: string; title: string; line: string }[]).map((x) => [x.id, x]));
  const evOut = (x: Sky) => {
    const y = x as Sky & { when_te?: string; event_te?: string; meaning_te?: string };
    const k = x.k as TEvent["k"];
    return { k: x.k, when: L === "te" ? (y.when_te ?? x.when) : x.when, event: L === "te" ? (EV[k]?.te ?? y.event_te ?? x.event) : x.event, meaning: L === "te" ? (EV[k]?.mean_te ?? y.meaning_te ?? x.meaning) : x.meaning, grade: x.grade ? GRADE[x.grade][L === "te" ? "te" : "en"] : "", start_iso: iso(x.s) };
  };
  return {
    version: GUIDE_VERSION, locale: L, at: new Date().toISOString(), now_iso: iso(g.nowMs), age_now: g.ageNow, exact: g.exact,
    lagna: g.lagna, moon_sign: g.moon_sign, star: g.star, pada: g.pada, atmakaraka: g.atmakaraka,
    planets: g.planets.map((p) => ({ planet: p.p, one_line: T(`p.${p.p}.one`, p.one_line), job: T(`p.${p.p}.job`, p.job), nature: T(`p.${p.p}.nat`, p.nature), rows: p.rows.map((r, i) => ({ k: r.k, v: T(`p.${p.p}.r${i}`, r.v) })), gist: pl.get(p.p) ?? "", func: p.func })),
    yogas: g.yogas.map((y, i) => ({ key: y.key, planets: y.planets, name: T(`y.${i}.name`, `${y.name} yoga`), gloss: T(`y.${i}.gloss`, y.gloss), cond: T(`y.${i}.cond`, y.cond), weak: y.weak ? T(`y.${i}.weak`, y.weak) : "" })),
    d10: g.d10 ? T("d10", g.d10) : null,
    timeline: g.timeline.map((x) => ({ planet: x.planet, start_iso: iso(x.s), end_iso: iso(x.e), tone: x.tone, current: x.current })),
    mds: g.mds.map((m) => {
      const o = (outs.find((x) => x.__name === `md_${m.planet.toLowerCase()}`) ?? {}) as { title?: string; gist?: string; opening?: string; turning?: string; ending?: string; now_suggestion?: string; ads?: { id: string; title: string; story: string; tip: string }[] };
      const at = new Map((o.ads ?? []).map((x) => [x.id, x]));
      return {
        id: m.id, planet: m.planet, start_iso: iso(m.s), end_iso: iso(m.e), ages: m.ages, age_from: m.age0, tense: m.tense, section: m.section, tone: m.tone,
        title: o.title ?? "", gist: o.gist ?? "", best_heavy: m.best_heavy ? T(`${m.id}.bh`, m.best_heavy) : "", best: m.best, heavy: m.heavy,
        beats: [{ k: "opening", when: L === "te" ? monYr(Date.parse(iso(m.s)), "te") : m.opening.when, text: o.opening ?? "" }, { k: "turning", when: L === "te" ? m.turning.when_te : m.turning.when, text: o.turning ?? "" }, { k: "ending", when: L === "te" ? monYr(m.e, "te") : m.ending.when, text: o.ending ?? "" }],
        ads: m.ads.map((a) => {
          const w = at.get(a.id);
          return {
            id: a.id, planet: a.planet, start_iso: iso(a.s), end_iso: iso(a.e), tense: a.tense, tone: a.tone, along: T(`${a.id}.along`, a.along), sky: a.sky.map(evOut),
            title: w?.title ?? "", story: w?.story ?? "", tip: a.tense === "future" ? (w?.tip ?? "") : "", suggestion: a.tense === "current" ? (o.now_suggestion ?? "") : "",
            slices: a.pds.map((x) => ({ id: x.id, planet: x.planet, start_iso: iso(x.s), end_iso: iso(x.e), tense: x.tense, tone: x.tone, along: T(`${a.id}.${x.id}.along`, x.along), sky: x.sky.map(evOut), title: sl.get(x.id)?.title ?? "", line: sl.get(x.id)?.line ?? "" })),
          };
        }),
      };
    }),
  };
}
export type LifeGuide = ReturnType<typeof assemble>;

// ---------------------------------------------------------------- run
type Row = { id: string; profile_id: string; locale: ReadingLocale; status: string; content: Record<string, unknown> | null; birth_input_id: string | null; updated_at: string };
export async function chartForReading(admin: SupabaseClient, birthInputId: string) {
  const { data: bi } = await admin.from("birth_inputs").select("*").eq("id", birthInputId).maybeSingle();
  if (!bi) return null;
  const n = natalChartFor(bi as BioRow, (bi as BioRow).birth_timezone ?? "Asia/Kolkata");
  return buildChart({ grahas: n.grahas, lagnaLon: n.lagna?.lon ?? null, exact: n.exact, birth: Date.parse(n.at) });
}
export async function writeLifeGuide(admin: SupabaseClient, readingIds: string[], opts: { dryRun?: boolean; now?: string } = {}) {
  const t0 = Date.now();
  const { data } = await admin.from("readings").select("id, profile_id, locale, status, content, birth_input_id, updated_at").in("id", readingIds);
  const rows = ((data ?? []) as Row[]).filter((r) => r.status === "ready" && r.content && r.birth_input_id);
  if (!rows.length || rows.length !== readingIds.length) return { ok: false, error: "not_ready_or_missing" };
  if (new Set(rows.map((r) => r.profile_id)).size !== 1) return { ok: false, error: "mixed_profiles" };
  if (!v7Allowed(rows[0].profile_id)) return { ok: false, error: "not_allowlisted" };
  const nowMs = opts.now ? Date.parse(opts.now) : Date.now();
  const c = await chartForReading(admin, rows[0].birth_input_id!);
  if (!c) return { ok: false, error: "no_birth_input" };
  const g = buildGuide(c, nowMs);
  const per: { locale: string; ms: number; calls: number; cost: number; in: number; out: number; ok: boolean }[] = [];
  const results = [];
  for (const r of rows) {
    const tot = { cost: 0, calls: 0 }, t1 = Date.now();
    const ctx: Ctx = { admin, profileId: r.profile_id, readingId: r.id, L: r.locale, tot, ids: [] };
    const reqs = buildRequests(g, r.locale);
    const tr = r.locale === "te" ? translateReqs(g) : [];
    const outs = await Promise.all([...reqs, ...tr].map(async (q) => { const x = await call(ctx, q.system, q.user, `v7_guide4_${q.name}`, q.schema, 16000, () => [], "medium", true); return x.out ? ({ ...x.out, __name: q.name } as Out) : null; }));
    const te: Record<string, string> = {};
    for (const o of outs) if (o && String(o.__name).startsWith("te_facts")) for (const it of ((o as Out).items as { id: string; te: string }[] ?? [])) te[it.id] = it.te;
    const ok = outs.every(Boolean);
    per.push({ locale: r.locale, ms: Date.now() - t1, calls: tot.calls, cost: Number(tot.cost.toFixed(5)), in: 0, out: 0, ok });
    results.push({ r, guide: ok ? assemble(g, r.locale, outs as Out[], te) : null, flags: ok ? [] : [{ at: "write", reason: "missing" }] as Flag[] });
  }
  const summary = { total_ms: Date.now() - t0, age_now: g.ageNow, per_locale: per, yogas: c.yogas.map((y) => y.key), mds: g.mds.map((m) => `${m.planet}:${m.section}:${m.when}`) };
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

/** Rollback: drop content.v7.life.guide (the v7.2 map shows again). */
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
export type { Md, Seg };
