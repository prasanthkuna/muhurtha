import { DateTime } from "luxon";
/**
 * MUH-16 Life map "Vedic Guide", guide5 (t183u; guide4 rules + natal promise -> dasha activation -> transit timing). One pipeline:
 *   birth input -> vedic_core.buildChart (every Vedic fact, chart-generic)
 *   -> buildGuide (per-card fact sheets in plain words, code-written)
 *   -> buildRequests (gpt-6-luna writes titles, gists, chapter lines, stories, tips; raw, no post-filter)
 *   -> assemble (stored at content.v7.life.guide, version "guide4") -> app renders.
 * Telugu (MUH-25): every code-written line is written natively in both languages (guide_text.ts), so there is no
 * translation call; the stories are written natively in Telugu. On for every user (features.ts LIFE_GUIDE); never for a child chart. Rollback: v7_life_guide_remove.
 */
import { resolveBirth } from "./birth_resolution.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReadingLocale } from "./reading_v2.ts";
import { type BioRow, natalChartFor } from "./engine.ts";
import { call, editorialEnglish, localizeEditorial, type Ctx, type Flag } from "./v7.ts";
import { featureOn } from "./features.ts";
import { yogaMeaning } from "./book_labels.ts";
import { alongLine, AREA_SHORT, type Bi, bestHeavyLine, comfortText, doubleMean, EV_TEXT, gradeText, jobLine, KARAKA, natureText, notesText, PLANET_TE, PROMISE, SOUL, workLine, YOGA } from "./guide_text.ts";
import { AVOID as AVOID_WORDS, LANG, TE_TAIL as TAIL } from "./plain_voice.ts";
import { heroFacts, stretchRead } from "./classical.ts";
import { buildSpine, spineText } from "./spine.ts";
import { stretchRemedies } from "./remedy_engine.ts";
import { activation, AREA_PROMISE, areaPromises, buildChart, type Chart, DASHA_ORDER, doubleOn, eventHouses, link, type Md, NAK_EN, natFriend, nth, type P, type Seg, SIGN_EN, type TEvent, YR } from "./vedic_core.ts";

export const GUIDE_VERSION = "guide5";
export const GUIDE_CONTENT_REVISION = "editorial1";
const DAY = 86400000;
export type Tone = "support" | "mixed" | "cost";

// ---------------------------------------------------------------- plain words
const PN = (p: string) => p === "Sun" || p === "Moon" ? `the ${p}` : p;
const PNc = (p: string) => p === "Sun" || p === "Moon" ? `The ${p}` : p;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Short area names joined plainly (no semicolons). */
const areaList = (hs: number[]) => andList(hs.map((h) => AREA_SHORT[h - 1].en));
const andList = (xs: string[]) => xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
export const AREA = ["your body, health and personality", "family, speech and savings", "courage, siblings and short trips", "home, mother and peace of mind", "children, creativity and study",
  "daily work, health upkeep and rivals", "partner and agreements", "sudden changes and shared money", "luck, teachers and long trips", "career and reputation", "income, gains and friends", "rest, spending and far places"];
const AREA_TITLE = ["Self", "Family and savings", "Courage and siblings", "Home and mother", "Children and study", "Daily work and health", "Partner", "Sudden changes", "Luck and teachers", "Career", "Income and friends", "Rest and far places"];
const posScore = (n: number) => n === 5 || n === 9 ? 1 : n === 2 || n === 11 || [4, 7, 10].includes(n) ? 0.5 : [6, 8, 12].includes(n) ? -1 : 0;
const digScore = (c: Chart, p: P) => { const x = c.planets[p]; return ["exalted", "moolatrikona", "own"].includes(x.dignity) ? 1 : x.dignity === "debilitated" ? (x.neechaBhanga.length ? 0 : -1) : x.dignity === "enemy" ? -0.5 : x.dignity === "friendly" ? 0.25 : 0; };
const NATURE_SHORT = (c: Chart, p: P) => { const f = c.planets[p].func, r = c.planets[p].funcRule; return r === "lagna" ? "the chart's own guide" : f >= 2 ? "the chart's best helper" : f > 0 ? "a helper for this chart" : f < 0 ? "a tougher planet for this chart" : "a mixed planet for this chart"; };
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
  const b = alongLine(r.fr, t, `${main}${sub}`);
  return { tone: t, score: r.score, text: b.en, text_te: b.te, effect: RESULT[t].replace(/^so overall /, "") };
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
const MON_HI = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];
const MON_TE = ["జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జులై", "ఆగస్టు", "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్"];
// Audit P1 #97: month labels in the chart's own zone (the birth / user zone), not a hardcoded IST offset.
let GUIDE_ZONE = "Asia/Kolkata";
export const setGuideZone = (z: string | null | undefined) => { GUIDE_ZONE = z && DateTime.local().setZone(z).isValid ? z : "Asia/Kolkata"; };
const ist = (t: number) => { const d = DateTime.fromMillis(t, { zone: GUIDE_ZONE }); return new Date(Date.UTC(d.year, d.month - 1, d.day, d.hour, d.minute)); };
export const monYr = (t: number, L: ReadingLocale = "en") => { const d = ist(t); return `${(L === "te" ? MON_TE : (L as string) === "hi" ? MON_HI : MON_EN)[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const yr = (t: number) => ist(t).getUTCFullYear();
const span = (a: number, b: number, L: ReadingLocale = "en") => monYr(a, L) === monYr(b, L) ? monYr(a, L) : `${monYr(a, L)} – ${monYr(b, L)}`;
const iso = (t: number) => new Date(t).toISOString();

// ---------------------------------------------------------------- sky events
const EV: Record<TEvent["k"], { name: string; te: string; mean: string; mean_te: string; prio: number }> = Object.fromEntries(Object.entries(EV_TEXT).map(([k, v]) => [k, { name: v.name.en, te: v.name.te, mean: v.mean.en, mean_te: v.mean.te, prio: v.prio }])) as never;
function evWhen(x: TEvent, L: ReadingLocale) {
  const b = x.breaks.map((r) => span(r.s, r.e, L));
  let s = span(x.s, x.e, L);
  if (L === "te") {
    if (b.length) s += `, మధ్యలో ${b.join(", ")} కొంచెం విరామం`;
    if (x.revisit) s += `, మళ్లీ కొద్దిగా ${span(x.revisit.s, x.revisit.e, L)}`;
  } else {
    if (b.length) s += `, with a break in ${andList(b)}`;
    if (x.revisit) s += `, and a short return in ${span(x.revisit.s, x.revisit.e, L)}`;
  }
  return s;
}
type Sky = { k: string; s: number; e?: number; window?: TEvent; when: string; event: string; meaning: string; grade: string; prio: number; area?: string };
/** Intersect the source event (including pauses) with the chapter showing it. */
export function clipChapterTransit(w: TEvent, start: number, end: number): TEvent | null {
  const s = Math.max(w.s, start), e = Math.min(w.e, end);
  if (s >= e) return null;
  const clip = (v: { s: number; e: number }) => {
    const a = Math.max(v.s, s), b = Math.min(v.e, e);
    return a < b ? { s: a, e: b } : null;
  };
  return { ...w, s, e, breaks: w.breaks.flatMap((b) => clip(b) ?? []), revisit: w.revisit ? clip(w.revisit) : null };
}
function boundedSky(k: Sky, start: number, end: number): Sky[] {
  if (!k.window) return k.s >= start && k.s < end ? [k] : [];
  const w = clipChapterTransit(k.window, start, end);
  return w ? [{ ...k, s: w.s, e: w.e, when: evWhen(w, "en"), when_te: evWhen(w, "te") } as Sky] : [];
}
const DT_AREAS: { key: string; H: number[]; minAge: number; name: string; te: string }[] = [
  { key: "career", H: [10], minAge: 18, name: "career and reputation", te: "ఉద్యోగం, పేరు" },
  { key: "money", H: [2, 11], minAge: 20, name: "income and savings", te: "సంపాదన, పొదుపు" },
  { key: "partner", H: [7], minAge: 22, name: "partner and commitment", te: "జీవిత భాగస్వామి, ఒప్పందాలు" },
  { key: "home", H: [4], minAge: 22, name: "home and property", te: "ఇల్లు, ఆస్తి" },
  { key: "children", H: [5], minAge: 25, name: "children or a creative project", te: "పిల్లలు లేదా సృజనాత్మక పని" },
];

// ---------------------------------------------------------------- fact sheets
/** V2: Previous / Current / Next sub-period around now (Life map 3-phase switcher), each with its classical read + remedies. */
function phasesOf(c: Chart, mds: { ads: { id: string; planet: P; md: P; s: number; e: number; cl: ReturnType<typeof stretchRead> }[] }[], nowMs: number) {
  const ads = mds.flatMap((m) => m.ads);
  const i = ads.findIndex((a) => a.s <= nowMs && nowMs < a.e);
  if (i < 0) return [];
  return [ads[i - 1], ads[i], ads[i + 1]].map((a, k) => a ? { key: (["previous", "current", "next"] as const)[k], ad_id: a.id, md: a.md, ad: a.planet, s: a.s, e: a.e, cl: a.cl,
    remedies: { en: stretchRemedies(c, a.md, a.planet, "en"), te: stretchRemedies(c, a.md, a.planet, "te"), hi: stretchRemedies(c, a.md, a.planet, "hi") } } : null).filter((x) => x !== null);
}
export type Guide = ReturnType<typeof buildGuide>;
export function buildGuide(c: Chart, nowMs: number) {
  const age = (t: number) => Math.floor((t - c.birth) / YR);
  const ageNow = age(nowMs);
  const tense = (s: number, e: number) => e <= nowMs ? "past" : s > nowMs ? "future" : "current";
  // planets section
  const planets = DASHA_ORDER.slice().sort((a, b) => ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"].indexOf(a) - ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"].indexOf(b)).map((p) => planetSheet(c, p));
  const yogas = c.yogas.filter(y => YOGA[y.key.split(":")[0]]).map(y => {
    const kind = y.key.split(":")[0];
    const names: Record<string, string> = {
      gajakesari: "గజకేసరి యోగం", budha_aditya: "బుధాదిత్య యోగం", chandra_mangala: "చంద్రమంగళ యోగం",
      mahapurusha: ({ Saturn: "శశ", Jupiter: "హంస", Mercury: "భద్ర", Venus: "మాలవ్య", Mars: "రుచక" } as Record<string,string>)[y.planets[0]] + " యోగం",
      yogakaraka: "యోగకారక గ్రహం", raja: "రాజయోగం", dhana: "ధనయోగం", vipareeta: "విపరీత రాజయోగం",
      parivartana: "పరివర్తన యోగం", neecha_bhanga: "నీచభంగం", kemadruma: "కేమద్రుమ యోగం",
    };
    const te: Record<string, string> = {
      gajakesari: c.planets.Jupiter.sign === c.moonSign ? "చంద్రుడు, గురుడు ఒకే రాశిలో ఉన్నారు." : "చంద్రుని నుంచి గురుడు కేంద్ర స్థానంలో ఉన్నాడు.",
      budha_aditya: "సూర్యుడు, బుధుడు ఒకే రాశిలో ఉన్నారు. వారి మధ్య దూరం కూడా పరిశీలించాలి.",
      chandra_mangala: "చంద్రుడు, కుజుడు ఒకే రాశిలో ఉన్నారు లేదా ఒకరినొకరు చూస్తున్నారు.",
      mahapurusha: "లగ్నం నుంచి కేంద్ర స్థానంలో ఈ గ్రహం స్వరాశిలో లేదా ఉచ్చ రాశిలో ఉంది.",
      yogakaraka: "ఈ గ్రహానికి ఒక కేంద్ర స్థానంపైనా, ఒక త్రికోణ స్థానంపైనా ఆధిపత్యం ఉంది.",
      raja: "కేంద్ర, త్రికోణ స్థానాల అధిపతుల మధ్య సంబంధం ఉంది.",
      dhana: "ఆదాయం, పొదుపుతో సంబంధం ఉన్న భావాల అధిపతుల మధ్య సంబంధం ఉంది.",
      parivartana: "ఈ రెండు గ్రహాలు ఒకదాని రాశిలో మరొకటి ఉన్నాయి.",
      neecha_bhanga: "నీచస్థితి ప్రభావాన్ని తగ్గించే నియమం వర్తిస్తుంది. గ్రహం ఉన్న రాశి మారదు.",
      vipareeta: "దుఃస్థానాధిపతి మరో దుఃస్థానంలో ఉన్నాడు.",
      kemadruma: "చంద్రునికి ఇరువైపులా ఉన్న రాశుల్లో సహాయక గ్రహాలు లేవు.",
    };
    const strict = y.key === "gajakesari" && y.weak.includes("unfriendly");
    return { key: y.key, name: y.name, planets: y.planets, title: { en: y.name, te: names[kind] },
      cond: { en: y.cond, te: te[kind] },
      weak: !y.weak ? null : strict
        ? { en: "Jupiter occupies an unfriendly sign. The broader rule applies, but the stricter definition excludes this combination.",
            te: "గురుడు శత్రురాశిలో ఉన్నందున సాధారణ నియమం సరిపోతుంది. కఠినమైన నిర్వచనం ప్రకారం ఈ యోగం ఏర్పడదు." }
        : { en: "Interpret with care given the following condition — " + y.weak + ".",
            te: "గ్రహస్థితిలో పరిమితులు ఉన్నాయి. యోగం ఏర్పడినంత మాత్రాన పూర్తి ఫలితం వస్తుందని చెప్పలేం." } };
  });
  // events per card
  // Audit P0 #43: Moon-sign-based sky events and double-transit windows only when the Moon sign is settled.
  const moonSure = c.exact || (c.resolution?.plausibleSigns.length ?? 1) === 1;
  const evs: Sky[] = (moonSure ? c.events : []).map((x) => ({ k: x.k, s: x.s, e: x.e, window: x, when: evWhen(x, "en"), when_te: evWhen(x, "te"), event: EV[x.k].name, meaning: EV[x.k].mean, grade: x.grade, prio: EV[x.k].prio } as Sky & { when_te: string }));
  // guide5: natal promise per area -> dasha activation -> transit timing; top areas only, plain meanings from code.
  const prom = areaPromises(c);
  const seedIx: Record<number, number> = {};
  const nextSeed = (h: number, used: Set<string>) => {
    const a = prom[h - 1];
    for (let k = 0; k < a.seeds.length; k++) { const i = seedIx[h] ?? 0; seedIx[h] = i + 1; const t = a.seeds[i % a.seeds.length]; if (!used.has(t)) { used.add(t); return t; } }
    return a.seeds[0];
  };
  const youngGate = (h: number, ag: number) => ag < 16 && [7, 8, 10, 11].includes(h) ? 0.3 : ag < 18 && h === 5 ? 0.6 : 1;
  const OUTC = (v: number) => v >= 1.25 ? "comes easily" : v <= -0.5 ? "needs work" : "mixed";
  const rankAreas = (main: P, sub: P, n: number, ag: number) => {
    const wS = activation(c, sub), wM = main === sub ? {} as Record<number, number> : activation(c, main);
    const cand: { h: number; w: number }[] = [];
    for (let h = 1; h <= 12; h++) {
      const w = (wS[h] ?? 0) + 0.5 * (wM[h] ?? 0);
      if (!w) continue;
      const yb = c.yogas.some((y) => y.planets.includes(sub) && y.houses.includes(h)) ? 0.5 : 0;
      cand.push({ h, w: (w * (1 + 0.25 * Math.abs(prom[h - 1].score)) + yb) * youngGate(h, ag) });
    }
    const rel = relScore(c, main, sub).score;
    return cand.sort((a, b) => b.w - a.w || a.h - b.h).slice(0, n).map(({ h }) => ({ h, v: 0.5 * prom[h - 1].score + 0.5 * rel }));
  };
  const evUsed = new Set<string>();
  const periodAreas = (main: P, sub: P, s: number, e: number, n: number, ag: number, used = new Set<string>()) => rankAreas(main, sub, n, ag).map(({ h, v }) => {
    // a transit is named once (on the first period it touches), so the same sky event is not repeated card after card
    const ev = c.events.find((x) => x.s < e && x.e > s && !evUsed.has(`${x.k}${x.s}`) && eventHouses(c, x).includes(h));
    if (ev) evUsed.add(`${ev.k}${ev.s}`);
    return { id: `h${h}`, h, area: AREA[h - 1], title: AREA_TITLE[h - 1], promise: prom[h - 1].strength, outcome: OUTC(v), meaning: nextSeed(h, used),
      timing: ev ? `${EV[ev.k].name}, ${span(Math.max(ev.s, s), Math.min(ev.e, e))}, ${ev.grade === "soft" ? "gives this area a lift" : "puts extra pressure on this area"}` : "" };
  });
  const curMd = c.mds.find((m) => m.s <= nowMs && nowMs < m.e)!;
  const lastAge = 85;
  const mds = c.mds.filter((m) => m.e > c.birth && age(m.s) < lastAge).map((m, i, arr) => {
    const t = tense(m.s, m.e), s0 = Math.max(m.s, c.birth);
    const section = t === "current" ? "current" : t === "future" ? (arr[i - 1] === curMd ? "next" : "later") : (m.e < nowMs - 15 * YR ? "early" : "recent");
    const ads = m.ads.filter((a) => a.e > c.birth).map((a) => {
      const as = Math.max(a.s, c.birth), al = alongText(c, m.lord, a.lord), ta = tense(as, a.e), ag = age(as);
      const sky: Sky[] = evs.filter((x) => x.s >= as && x.s < a.e).flatMap((x) => boundedSky(x, as, a.e));
      // one double-transit window per sub-phase (dasha-linked, age-gated)
      let win: Sky | null = null;
      for (const ar of DT_AREAS) {
        if (win) break;
        const lk = Math.max(...ar.H.map((H) => link(c, a.lord, H) + 0.5 * link(c, m.lord, H)));
        if (lk < 1 || !moonSure) continue;
        for (let tt = as + 15 * DAY; tt < a.e; tt += 30 * DAY) {
          if (age(tt) < ar.minAge) continue;
          if (ar.H.some((H) => doubleOn(c, H, tt))) { win = { k: "double", s: tt, when: monYr(tt), event: `Big push on ${ar.name}`, meaning: doubleMean(`${ar.key}|${tt}`).en, grade: "", prio: 2, area: ar.key, when_te: monYr(tt, "te"), event_te: `${ar.te} మీద పెద్ద కదలిక`, meaning_te: doubleMean(`${ar.key}|${tt}`).te } as Sky; break; }
        }
      }
      const cardSky = [...sky, ...(win ? [win] : [])];
      const key = cardSky.slice().sort((x, y) => y.prio - x.prio || x.s - y.s)[0] ?? null;
      const pds = ta === "current" ? a.pds.map((x) => {
        const r = alongText(c, a.lord, x.lord), tp = tense(x.s, x.e);
        const sk = evs.filter((v) => v.s >= x.s && v.s < x.e).flatMap((v) => boundedSky(v, x.s, x.e));
        return { id: `x_${x.lord.toLowerCase()}`, planet: x.lord, s: x.s, e: x.e, when: span(x.s, x.e), tense: tp, tone: r.tone, along: r.text, along_te: r.text_te, effect: r.effect, areas: periodAreas(a.lord, x.lord, x.s, x.e, 1, age(x.s)), sky: sk, key: sk[0] ? `${sk[0].when}: ${sk[0].event}` : null };
      }) : [];
      const cl = stretchRead(c, m.lord, a.lord, as, a.e, nowMs);
      return { cl, md: m.lord, id: `a_${m.lord.toLowerCase()}_${a.lord.toLowerCase()}`, planet: a.lord, s: as, e: a.e, when: span(as, a.e), tense: ta, age: ag, stage: stage(ag), tone: al.tone, score: al.score, along: al.text, along_te: al.text_te, effect: al.effect, areas: periodAreas(m.lord, a.lord, as, a.e, 2, ag), sky: cardSky, key: key ? `${key.when}: ${key.event}` : null, pds };
    });
    const sc = ads.slice();
    const best = sc.slice().sort((x, y) => y.score - x.score || x.s - y.s)[0], heavy = sc.slice().sort((x, y) => x.score - y.score || x.s - y.s)[0];
    // Wording follows the same badges: no "hardest" when every sub-phase is supportive, no "easiest" when all ask for effort.
    const bhB = !best || !heavy || best.id === heavy.id ? null
      : bestHeavyLine(heavy.tone === "support" ? "all_easy" : best.tone === "cost" ? "all_hard" : "normal", best.planet, yrsTxt(best.s, best.e), heavy.planet, yrsTxt(heavy.s, heavy.e));
    const bh = bhB?.en ?? "", bh_te = bhB?.te ?? "";
    // chapter beats
    const allSky = ads.flatMap((a) => a.sky.map((k) => ({ ...k, ad: a.planet })));
    const pickedTurn = (t === "current" ? allSky.filter((k) => k.s > nowMs).sort((x, y) => y.prio - x.prio || x.s - y.s)[0] : undefined) ?? allSky.slice().sort((x, y) => y.prio - x.prio || x.s - y.s)[0] ?? null;
    const tp = pickedTurn ? boundedSky(pickedTurn, s0, m.e)[0] ?? null : null;
    const next = arr[i + 1]?.lord ?? null;
    const tone = mdTone(c, m.lord);
    return {
      id: `m_${m.lord.toLowerCase()}`, planet: m.lord, s: s0, e: m.e, when: span(s0, m.e), ages: `${age(s0)}–${age(m.e)}`, age0: age(s0), stage: stage(age(s0)), tense: t, section, tone,
      reasons: mdReasons(c, m.lord), areas: periodAreas(m.lord, m.lord, s0, m.e, 3, age(s0)), best_heavy: bh, best_heavy_te: bh_te, best: best?.planet ?? null, heavy: heavy?.planet ?? null,
      opening: { when: monYr(s0), fact: `The period opens with ${ads[0].tone === "support" ? "an easy start" : ads[0].tone === "cost" ? "an effortful start" : "a mixed start"}, first touching ${ads[0].areas.map((x) => x.title.toLowerCase()).join(" and ")}.` },
      turning: tp ? { when: tp.when, when_te: (tp as Sky & { when_te?: string }).when_te ?? tp.when, fact: `${tp.event}. ${tp.meaning}` } : null,
      ending: { when: monYr(m.e), fact: `The period closes${next ? ` and hands over to ${NATURE_SHORT(c, next)}` : ""}.` },
      ads,
    };
  });
  const timeline = mds.map((m) => ({ planet: m.planet, s: m.s, e: m.e, tone: m.tone, current: m.tense === "current" }));
  // per life area: when it is switched on (top-2 of a sub-phase) and how it goes; adjacent same-outcome runs merged
  const win: Record<number, { s: number; e: number; outcome: string; md: P; ad: P }[]> = {};
  for (const m of c.mds) for (const a of m.ads) {
    if (a.e <= c.birth || age(a.s) >= lastAge) continue;
    const as = Math.max(a.s, c.birth);
    for (const { h, v } of rankAreas(m.lord, a.lord, 2, age(as))) {
      const o = OUTC(v), L = (win[h] ??= []), last = L[L.length - 1];
      if (last && last.outcome === o && Math.abs(last.e - as) < DAY) last.e = a.e; else L.push({ s: as, e: a.e, outcome: o, md: m.lord, ad: a.lord });
    }
  }
  const life_areas = prom.map((p) => ({ id: `h${p.h}`, h: p.h, title: AREA_TITLE[p.h - 1], area: AREA[p.h - 1], strength: p.strength, score: p.score,
    promise: AREA_PROMISE[p.strength][p.h - 1], promise_te: PROMISE[p.strength][p.h - 1].te, why: p.why.slice(0, 3), windows: (win[p.h] ?? []).map((w) => ({ ...w, when: span(w.s, w.e), tense: tense(w.s, w.e) })) }));
  return {
    c, ageNow, nowMs, lagna: SIGN_EN[c.lagna], moon_sign: SIGN_EN[c.moonSign], star: NAK_EN[c.moonNak], pada: c.moonPada, atmakaraka: c.atmakaraka, amatyakaraka: c.amatyakaraka,
    exact: c.exact, planets, yogas, timeline, mds, d10: d10Line(c), life_areas, phases: phasesOf(c, mds, nowMs), hero: heroFacts(c, nowMs, 6), spine: buildSpine(c, nowMs),
  };
}
const stage = (a: number) => a < 5 ? "early childhood: home, care and play only" : a < 15 ? "school-age years: home, learning, friends and play" : a < 22 ? "youth: studies, first choices" : a < 40 ? "building years: work, home, family" : a < 60 ? "middle years: responsibility and harvest" : "later years: wisdom, health and legacy";
const yrsTxt = (s: number, e: number) => { const a = yr(s), b = yr(e); return a === b ? `${a}` : `${a}–${b}`; };
function mdReasons(c: Chart, p: P) {
  const x = c.planets[p], out: string[] = [NATURE_SHORT(c, p)];
  if (x.dignity) out.push(x.dignity === "debilitated" ? (x.neechaBhanga.length ? "weak sign but the weakness is cancelled" : "weak in its sign") : ["exalted", "moolatrikona", "own"].includes(x.dignity) ? "strong in its sign" : x.dignity === "enemy" ? "uneasy in its sign" : x.dignity === "friendly" ? "comfortable in its sign" : "neutral in its sign");
  out.push([5, 9].includes(x.house) ? "works from a luck area" : [1, 4, 7, 10].includes(x.house) ? "works from a power area" : [6, 8, 12].includes(x.house) ? "works from a hidden or tiring area" : "works from a growth area");
  for (const y of c.yogas.filter((y) => y.planets.includes(p))) out.push(`${y.name} yoga${y.weak ? " (weakened)" : ""}`);
  return out;
}
/** Planet card, plain and bilingual: what it is about, its job, helper or tough, how strong, and notes. */
function planetSheet(c: Chart, p: P) {
  const x = c.planets[p], node = p === "Rahu" || p === "Ketu";
  const rows: { k: string; v: Bi }[] = [{ k: "Comfort", v: comfortText(x.dignity, x.neechaBhanga.length > 0, node) }];
  const nt = notesText(!!x.combust, !!x.retro && !node);
  if (nt) rows.push({ k: "Notes", v: nt });
  if (p === c.atmakaraka) rows.push({ k: "Soul planet", v: SOUL });
  return { p, one_line: KARAKA[p], job: jobLine(p, x.rules, x.house), nature: natureText(x.funcRule, node ? c.planets[x.dispositor].func : 0), rows, func: x.func,
    // English chart detail for the writer prompt only (never shown)
    facts: `${p} in ${SIGN_EN[x.sign]}, ${x.dignity || "no dignity"}, area ${AREA[x.house - 1]}, rules ${areaList(x.rules)}${x.retro ? ", retrograde" : ""}${x.combust ? ", combust" : ""}` };
}
function d10Line(c: Chart): Bi | null {
  return c.d10 ? workLine(c.d10.dig) : null;
}

// ---------------------------------------------------------------- writer
export const AVOID = AVOID_WORDS;
/** Telugu language rules (register, script, loans). Re-exported for Ask, Pro screens and the repair pass. */
export const TE_RULES = LANG.te;
export const TE_TAIL = TAIL;
function sys(L: ReadingLocale) {
  return [
    "Write the Vimshottari portion of a private Jyotisha consultation, like a warm, experienced family astrologer speaking across a table so the reader feels deeply seen. Return JSON matching the schema.",
    "Use only the supplied factors. Follow the Name → Mean → Care point → One act rhythm naturally: name the main and subperiod lords once when helpful, explain how the subperiod shifts the feel of daily life, highlight the honest care point or tradeoff, and close future/current guidance with one concrete act.",
    "Dates belong to the app. No calendar years or ranges in prose. Each story should add a fresh angle with 2 to 4 vivid sentences mixing crisp short beats and 16-to-24-word flowing sentences. Titles should be short and specific.",
    "SAY IT STRAIGHT: state the lived pattern directly and warmly. NEVER hedge with 'may', 'might', 'could', 'tends to', 'perhaps', 'probably' or 'likely' (and in Telugu NEVER use ఉండొచ్చు / రావచ్చు / అవ్వొచ్చు / కావచ్చు). NEVER use meta engine-speak like 'not especially foregrounded', 'underlying capacity' or 'no notable activation'. Never fabricate unverified past events, promise outcomes, or assume gender, occupation, wealth or relationship status. No medical, legal, fertility or investment predictions.",
    "Under five, discuss home and care. At five to fourteen discuss home, friends, school and play. Never discuss careers, money or romance before eighteen.",
    L === "te"
      ? "పాఠకుడిని ఎప్పుడూ ‘మీరు’ అని గౌరవంగా సంబోధించండి (నువ్వు, నీకు, రా వద్దు). సహజమైన, ప్రవాహంగా ఉండే హైదరాబాద్ తెలుగులో రాయండి. మహాదశలోని అంతర్దశ రోజువారీ జీవితాన్ని ఎలా మారుస్తుందో ఒక స్పష్టమైన ఉదాహరణతో వివరించండి. ఉండొచ్చు / రావచ్చు / అవ్వొచ్చు అనే సందేహ పదాలు వాడకుండా నేరుగా చెప్పండి. సంకేత పదాలు తప్ప మిగతా వాక్యాలన్నీ తెలుగు లిపిలో ఉండాలి."
      : L === "hi"
      ? "Write in warm, natural spoken Hindi in Devanagari (आप), direct and grounded with zero lazy hedging."
      : "Write warm, idiomatic, direct English in Latin script with varied editorial sentence rhythm.",
  ].join("\n");
}
const Sx = { type: "string" };
const O = (props: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(props), properties: props });
const A = (item: Record<string, unknown>) => ({ type: "array", items: item });
const head = (g: Guide) => {
  const w = g.c.resolution;
  const safe = w?.state !== "conflict";
  return [g.c.exact ? SIGN_EN[g.c.lagna] + " rising" : "Ascendant unknown", safe && (w?.plausibleSigns.length ?? 1) === 1 ? "Moon in " + g.moon_sign : "", safe && (w?.plausibleNaks.length ?? 1) === 1 ? "Birth star " + g.star : "", "Age " + g.ageNow].filter(Boolean).join(". ") + spineText(g.spine);
};
export function handoffFacts(g: Guide) {
  if (!g.c.exact && g.c.resolution?.window?.dasha?.adStable !== true) return null;
  const current = g.phases.find((p) => p.key === "current");
  const next = g.phases.find((p) => p.key === "next");
  if (!current || !next) return null;
  const fact = (p: P) => {
    const x = g.c.planets[p];
    return { planet: p, topics: g.c.exact ? AREA_SHORT[x.house - 1].en : null,
      rules: g.c.exact ? x.rules.map((h) => AREA_SHORT[h - 1].en) : [] };
  };
  return { next_id: next.ad_id, main_stays: current.md === next.md, old_main: current.md,
    next_main: next.md, outgoing: fact(current.ad), incoming: fact(next.ad) };
}
export function buildRequests(g: Guide, L: ReadingLocale) {
  const reqs: { name: string; system: string; user: string; schema: Record<string, unknown> }[] = [];
  const S = sys(L);
  const lord = (planet: keyof Chart["planets"]) => {
    const p = g.c.planets[planet];
    return g.exact ? { planet, rules: p.rules, house: p.house, sign: SIGN_EN[p.sign], dignity: p.dignity } : { planet };
  };
  reqs.push({
    name: "planets", system: S,
    user: `${head(g)}\n\nTASK: for each planet write gist (keep the planet field exactly as given, in English, e.g. \"Sun\"): explain how two chart facts combine to shape one recognizable habit. Show a tradeoff, without predictions or advice.\n\nPLANETS:\n${g.planets.map((p) => JSON.stringify({ planet: p.p, about: p.one_line.en, job: p.job.en, for_you: p.nature.en, strength: p.rows.map((r) => r.v.en).join(" "), chart: p.facts })).join("\n")}`,
    schema: O({ planets: A(O({ planet: { type: "string", enum: g.planets.map((p) => p.p) }, gist: Sx })) }),
  });
  const HOW: Record<Tone, string> = { support: "easier stretch", mixed: "mixed stretch", cost: "harder stretch" };
  const areaLine = (x: { id: string; title: string; outcome: string; meaning: string; timing: string; promise: string }) => `- [${x.id}] ${x.title}: birth-chart promise ${x.promise}; in this period: ${x.outcome}, meaning: "${x.meaning}"${x.timing ? `, timing: ${x.timing}` : ""}`;
  const HIDS = Array.from({ length: 12 }, (_, i) => `h${i + 1}`);
  // Age-aware framing: before working age, career/partner/money/gains areas read as their youth forms (no "recognition at work" at 20).
  const YOUTH: Record<string, [number, string, string]> = {
    h10: [22, "Standing with teachers and elders", "how teachers, elders and classmates see your efforts"],
    h7: [18, "Close friendships", "how you get along with close friends, give and take"],
    h2: [18, "Family talk at home", "family warmth and how you speak at home"],
    h11: [18, "Friends and groups", "the friends and groups around you"],
    h6: [18, "Study routines", "daily study routines and small health habits"],
  };
  const frame = <T extends { id: string; title: string; meaning: string }>(x: T, age: number): T => { const y = YOUTH[x.id]; return y && age < y[0] ? { ...x, title: y[1], meaning: y[2] } : x; };
  const ageNum = (s: unknown) => { const n = parseInt(String(s ?? ""), 10); return Number.isFinite(n) ? n : 99; };
  // Distinct angle (engine, pre-computed so the phase calls stay parallel): how often each area recurs across every sub-phase of the life.
  const freq = new Map<string, number>();
  for (const m of g.mds) for (const a of m.ads) for (const x of a.areas) freq.set(x.id, (freq.get(x.id) ?? 0) + 1);
  const common = [...freq.entries()].sort((p, q) => q[1] - p[1]).slice(0, 4).map(([id]) => id);
  const commonTitles = common.map((id) => g.mds.flatMap((m) => m.areas).find((x) => x.id === id)?.title ?? id);
  const leadOf = (areas: { id: string }[]) => areas.length ? [...areas].sort((p, q) => (freq.get(p.id) ?? 0) - (freq.get(q.id) ?? 0))[0].id : "";
  for (const m of g.mds) {
    const cur = m.tense === "current";
    const mEnd = ageNum(String(m.ages).split(/[^0-9]+/).filter(Boolean).pop());
    const distinct = m.areas.filter((x) => !common.includes(x.id)).map((x) => frame(x, mEnd).title);
    reqs.push({
      name: `md_${m.planet.toLowerCase()}`, system: S,
      user: `${head(g)}\n\nMAIN PERIOD: ${m.when}, ages ${m.ages}, ${m.stage}, tense ${m.tense}, overall a ${HOW[m.tone as Tone]}.\nWHAT THIS MAIN PHASE SWITCHES ON (strongest first):\n${m.areas.map((x) => areaLine(frame(x, mEnd))).join("\n")}\nDISTINCT ANGLE: lead the title and gist with what is special to this phase${distinct.length ? ` (${distinct.join(", ")})` : ""}. These themes recur across the whole life, so mention each at most once in this answer and never as an opening: ${commonTitles.join(", ")}.\nOPENING FACT (${m.opening.when}): ${m.opening.fact}\nTURNING FACT: ${m.turning?.fact ?? "none; return an empty string"}\nENDING FACT (${m.ending.when}): ${m.ending.fact}\n\nQUESTIONS (answer each one separately):\n- title: a short plain name for this main period, from its first area.\n- gist: explain how the major period lord sets a theme, with a practical example. Main lord and verified placement: ${JSON.stringify(lord(m.planet))}.\n- opening, turning and ending: one observation each based only on its specific fact. Leave missing turning points empty.\n- For EVERY sub-phase return id, title, story, tip and src in order. Develop the lead area through an interaction between the two lords, using the supplied areas, deeper context and timing. In the current story give a fuller explanation of an everyday tension. Contrast it with what came before. Use HANDOFF only for the immediate next phase. No repeated advice. tip = one possible action for a future period, otherwise empty. src = only the area ids used.${cur ? "\n- now_suggestion: one gentle suggestion sentence for the current sub-phase, from its areas." : "\n- now_suggestion: empty string."}\n\nHANDOFF (include only in the next sub-phase story): ${JSON.stringify(handoffFacts(g))}\n\nSUB-PHASES:\n${m.ads.map((a) => JSON.stringify({ id: a.id, lord: lord(a.planet), when: a.when, age: a.age, stage: a.stage, tense: a.tense, how: HOW[a.tone], lead: leadOf(a.areas), areas: a.areas.map((x) => frame(x, ageNum(a.age))).map((x) => ({ id: x.id, title: x.title, outcome: x.outcome, meaning: x.meaning, timing: x.timing })), key: a.key, deeper: a.cl.hint_en, open_window: Boolean(a.cl.open), heavy_window: Boolean(a.cl.heavy) })).join("\n")}`,
      schema: O({ title: Sx, gist: Sx, opening: Sx, turning: Sx, ending: Sx, now_suggestion: Sx, ads: A(O({ id: Sx, title: Sx, story: Sx, tip: Sx, src: A({ type: "string", enum: HIDS }) })) }),
    });
  }
  const ca = g.mds.flatMap((m) => m.ads).find((a) => a.tense === "current");
  if (ca?.pds.length) {
    reqs.push({
      name: "slices", system: S,
      user: `${head(g)}\n\nCURRENT STRETCH: ${ca.when}.\nQUESTION: for each slice (a few weeks inside the current stretch), what does its one area look like in daily life during those weeks? title + line (2 to 3 natural, direct sentences from that area's meaning and how it feels in daily life; zero hedging). Past and current slices give no advice. A future slice says plainly what those weeks bring. Mention a sky event only if key is given.\n\nSLICES:\n${ca.pds.map((x) => JSON.stringify({ id: x.id, when: x.when, tense: x.tense, how: HOW[x.tone], areas: x.areas.map((y) => ({ id: y.id, title: y.title, outcome: y.outcome, meaning: y.meaning, timing: y.timing })), key: x.key })).join("\n")}`,
      schema: O({ slices: A(O({ id: Sx, title: Sx, line: Sx })) }),
    });
  }
  // Telugu: restate the script rule at the end of every request (the model drifted into Tamil/Malayalam letters mid-answer)
  return reqs;
}
// ---------------------------------------------------------------- assemble
type Out = Record<string, unknown>;
export function editorialProse(value: string | undefined, avoid = ""): string {
  const sentence = (s: string) => s.trim().split(/(?<=[.!?])\s+/u);
  const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}]+/gu, " ").trim();
  const keys = new Set(avoid ? sentence(avoid).map(key) : []);
  // Dated prose belongs on chips. Do not strip years out of a sentence and leave it misleading.
  return sentence(value ?? "").filter((line) => {
    const k = key(line);
    if (!k || /[0-9౦-౯०-९]{4}/u.test(line) || keys.has(k)) return false;
    keys.add(k);
    return true;
  }).join(" ");
}

export function assemble(g: Guide, L: ReadingLocale, outs: Out[]) {
  const T = (b: Bi | null | undefined) => b ? (L === "te" ? b.te : b.en) : "";
  const pl = new Map(((outs.find((o) => o.planets)?.planets ?? []) as { planet: string; gist: string }[]).map((x) => [x.planet, x.gist]));
  const sl = new Map(((outs.find((o) => o.slices)?.slices ?? []) as { id: string; title: string; line: string }[]).map((x) => [x.id, x]));
  const evOut = (x: Sky) => {
    const y = x as Sky & { when_te?: string; event_te?: string; meaning_te?: string };
    const k = x.k as TEvent["k"];
    return { k: x.k, when: L === "te" ? (y.when_te ?? x.when) : x.when, event: L === "te" ? (EV[k]?.te ?? y.event_te ?? x.event) : x.event, meaning: L === "te" ? (EV[k]?.mean_te ?? y.meaning_te ?? x.meaning) : x.meaning, grade: x.grade ? (gradeText(x.grade, `${x.k}|${x.s}`)?.[L === "te" ? "te" : "en"] ?? "") : "", start_iso: iso(x.s) };
  };
  return {
    version: GUIDE_VERSION, content_revision: GUIDE_CONTENT_REVISION, locale: L, at: new Date().toISOString(), now_iso: iso(g.nowMs), age_now: g.ageNow, exact: g.exact,
    // Audit P0: no rising sign unless time + place are known, no star/pada claimed when the birth day allows several.
    lagna: g.c.exact ? g.lagna : null, lagna_known: g.c.exact, birth_state: g.c.resolution?.state ?? null,
    // Audit P0 #19/#20: dates are marked approximate unless the time is exact; Antardasha stability across the window.
    dates_exact: g.c.exact, dasha_stable: g.c.exact ? true : (g.c.resolution?.window?.dasha?.adStable ?? null), chandra_lagna: !g.c.exact,
    moon_sign: (g.c.resolution?.plausibleSigns.length ?? 1) > 1 ? null : g.moon_sign, star: (g.c.resolution?.plausibleNaks.length ?? 1) > 1 ? null : g.star,
    pada: g.c.exact || (g.c.resolution?.plausiblePadas.length ?? 1) === 1 ? g.pada : null, atmakaraka: g.c.exact ? g.atmakaraka : null,
    planets: g.planets.map((p) => ({ planet: p.p, sign: g.c.exact ? SIGN_EN[g.c.planets[p.p].sign] : null, house: g.c.exact ? g.c.planets[p.p].house : null, one_line: T(p.one_line), job: T(p.job), nature: T(p.nature), rows: p.rows.map((r) => ({ k: r.k, v: T(r.v) })), gist: pl.get(p.p) ?? "", func: p.func })),
    yogas: g.yogas.map((y) => ({ key: y.key, planets: y.planets, name: T(y.title), gloss: L === "en" || L === "te" ? yogaMeaning(y.key, y.planets, L) : "", cond: T(y.cond), weak: T(y.weak) })),
    d10: g.d10 ? T(g.d10) : null,
    phases: g.phases.map((p) => ({ key: p.key, ad_id: p.ad_id, md: p.md, ad: p.ad, start_iso: iso(p.s), end_iso: iso(p.e), geo: p.cl.geo,
      open: p.cl.open ? { start_iso: p.cl.open.start_iso, end_iso: p.cl.open.end_iso, label: L === "te" ? p.cl.open.te : p.cl.open.en } : null,
      heavy: p.cl.heavy ? { start_iso: p.cl.heavy.start_iso, end_iso: p.cl.heavy.end_iso, label: L === "te" ? p.cl.heavy.te : p.cl.heavy.en } : null,
      remedies: (L === "te" ? p.remedies.te : L === "hi" ? p.remedies.hi : p.remedies.en).map((x) => ({ planet: x.planet, category: x.category, kind: x.kind, text: x.text, why: x.why, day: x.day })) })),
    timeline: g.timeline.map((x) => ({ planet: x.planet, start_iso: iso(x.s), end_iso: iso(x.e), tone: x.tone, current: x.current })),
    life_areas: g.life_areas.map((x) => ({ id: x.id, h: x.h, strength: x.strength, windows: x.windows.map((w) => ({ start_iso: iso(w.s), end_iso: iso(w.e), outcome: w.outcome, md: w.md, ad: w.ad, tense: w.tense })) })),
    mds: g.mds.map((m) => {
      const o = (outs.find((x) => x.__name === `md_${m.planet.toLowerCase()}`) ?? {}) as { title?: string; gist?: string; opening?: string; turning?: string; ending?: string; now_suggestion?: string; ads?: { id: string; title: string; story: string; tip: string }[] };
      const at = new Map((o.ads ?? []).map((x) => [x.id, x]));
      return {
        id: m.id, planet: m.planet, start_iso: iso(m.s), end_iso: iso(m.e), ages: m.ages, age_from: m.age0, tense: m.tense, section: m.section, tone: m.tone,
        areas: m.areas.map((x) => ({ id: x.id, h: x.h, outcome: x.outcome })), title: o.title ?? "", gist: o.gist ?? "", best_heavy: L === "te" ? m.best_heavy_te : m.best_heavy, best: m.best, heavy: m.heavy,
        beats: [{ k: "opening", when: L === "te" ? monYr(Date.parse(iso(m.s)), "te") : m.opening.when, text: editorialProse(o.opening) }, ...(m.turning ? [{ k: "turning", when: L === "te" ? m.turning.when_te : m.turning.when, text: editorialProse(o.turning) }] : []), { k: "ending", when: L === "te" ? monYr(m.e, "te") : m.ending.when, text: editorialProse(o.ending) }],
        ads: m.ads.map((a) => {
          const w = at.get(a.id);
          return {
            id: a.id, planet: a.planet, start_iso: iso(a.s), end_iso: iso(a.e), tense: a.tense, tone: a.tone, areas: a.areas.map((x) => ({ id: x.id, h: x.h, outcome: x.outcome })), sky: a.sky.map(evOut),
            title: w?.title ?? "", story: editorialProse(w?.story), tip: a.tense === "future" ? editorialProse(w?.tip, w?.story) : "", suggestion: a.tense === "current" ? editorialProse(o.now_suggestion, w?.story) : "",
            slices: a.pds.map((x) => ({ id: x.id, planet: x.planet, start_iso: iso(x.s), end_iso: iso(x.e), tense: x.tense, tone: x.tone, along: L === "te" ? x.along_te : x.along, sky: x.sky.map(evOut), title: sl.get(x.id)?.title ?? "", line: sl.get(x.id)?.line ?? "" })),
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
  // Audit P0: one canonical resolution (entered star respected, conflicts surfaced, Lagna only with time + place).
  const { natal: n, exact, res } = resolveBirth(bi as never, (bi as BioRow).birth_timezone ?? "Asia/Kolkata");
  const c = buildChart({ grahas: n.grahas, lagnaLon: exact ? n.lagna?.lon ?? null : null, exact, birth: Date.parse(n.at) });
  c.resolution = res;
  setGuideZone((bi as BioRow).birth_timezone ?? "Asia/Kolkata");
  return c;
}
/** Script and formatting checks for saved prose. */
export function guideChecks(guide: LifeGuide, L: ReadingLocale): Flag[] {
  const out: Flag[] = [];
  const V = L === "te" ? "te" : "en";
  const walk = (v: unknown, at: string) => {
    if (typeof v === "string") {
      if (/(_iso|^k$|\.k$|planets\.\d+|(^|\.)(md|ad|at)|planet|id|tone|tense|section|locale|version|outcome|strength|ages|lagna|moon_sign|star|atmakaraka|best|heavy|key|when|birth_state|geo|category|kind|dates_exact)$/.test(at)) return;
      if (!v.trim()) return;
      if (v.includes(";")) out.push({ at, reason: "semicolon" });
      if (V === "te" && /(?![\u0C00-\u0C7F])\p{L}/u.test(v)) out.push({ at, reason: "wrong_script" });
    } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${at}.${i}`));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, at ? `${at}.${k}` : k);
  };
  walk(guide, "");
  return out;
}

/** One locale's guide: every request goes out at once (no memo chain), then code assembles the screen. */
export async function generateGuide(ctx: Ctx, g: Guide, L: ReadingLocale) {
  const reqs = buildRequests(g, L);
  const outs = await Promise.all(reqs.map(async (q) => { const x = await call(ctx, q.system, q.user, `v7_guide4_${q.name}`, q.schema, 16000, "medium"); return x.out ? ({ ...x.out, __name: q.name } as Out) : null; }));
  const ok = outs.every(Boolean) && g.mds.every((m) => {
    const expected = m.ads.map((a) => a.id);
    const result = outs.find((x) => x?.__name === `md_${m.planet.toLowerCase()}`);
    const actual = Array.isArray(result?.ads) ? result.ads.map((a) => a?.id) : [];
    return actual.length === expected.length && new Set(actual).size === expected.length &&
      expected.every((id) => actual.includes(id));
  });
  const guide = ok ? assemble(g, L, outs as Out[]) : null;
  return { guide, ok, flags: guide ? guideChecks(guide, L) : [{ at: "write", reason: "missing" }] as Flag[] };
}

export async function writeLifeGuide(admin: SupabaseClient, readingIds: string[], opts: { dryRun?: boolean; now?: string; pairedEnglish?: boolean } = {}) {
  const t0 = Date.now();
  const { data } = await admin.from("readings").select("id, profile_id, locale, status, content, birth_input_id, updated_at, is_child:facts->is_child").in("id", readingIds);
  const rows = ((data ?? []) as (Row & { is_child?: boolean | null })[]).filter((r) => r.status === "ready" && r.content && r.birth_input_id);
  if (!rows.length || rows.length !== readingIds.length) return { ok: false, error: "not_ready_or_missing" };
  if (new Set(rows.map((r) => r.profile_id)).size !== 1) return { ok: false, error: "mixed_profiles" };
  if (!featureOn("LIFE_GUIDE")) return { ok: false, error: "life_guide_off" };
  if (rows.some((r) => r.is_child === true)) return { ok: false, error: "child_chart" };
  const nowMs = opts.now ? Date.parse(opts.now) : Date.now();
  const c = await chartForReading(admin, rows[0].birth_input_id!);
  if (!c) return { ok: false, error: "no_birth_input" };
  const g = buildGuide(c, nowMs);
  const precision = g.spine.precision;
  if (!c.exact && (precision?.conflict || precision?.bhuktiStable !== true || precision?.dashaStable !== true)) return { ok: true, skipped: "birth_timing_unstable" };
  const per: { locale: string; ms: number; calls: number; cost: number; ok: boolean; flags: number }[] = [];
  const results = [];
  for (const r of rows) {
    const tot = { cost: 0, calls: 0 }, t1 = Date.now();
    const ctx: Ctx = { admin, profileId: r.profile_id, readingId: r.id, L: r.locale, tot, ids: [] };
    let x: Awaited<ReturnType<typeof generateGuide>>;
    if (opts.pairedEnglish && r.locale === "te") {
      const src = (await editorialEnglish(admin, r.profile_id, r.birth_input_id!))?.life?.guide as LifeGuide | undefined;
      if (src?.content_revision !== GUIDE_CONTENT_REVISION) return { ok: false, error: "editorial_english_guide_pending" };
      // Localize the English prose only, then reassemble the Telugu chart and dates in code.
      const blocks = [
        { __name: "planets", planets: src.planets.map(({ planet, gist }) => ({ planet, gist })) },
        { __name: "slices", slices: src.mds.flatMap((m) => m.ads.flatMap((a) => a.slices.map(({ id, title, line }) => ({ id, title, line })))) },
        ...src.mds.map((m) => ({ __name: `md_${m.planet.toLowerCase()}`, title: m.title, gist: m.gist,
          opening: m.beats.find((b) => b.k === "opening")?.text ?? "", turning: m.beats.find((b) => b.k === "turning")?.text ?? "",
          ending: m.beats.find((b) => b.k === "ending")?.text ?? "", now_suggestion: m.ads.find((a) => a.tense === "current")?.suggestion ?? "",
          ads: m.ads.map(({ id, title, story, tip }) => ({ id, title, story, tip })) })),
      ];
      const localized = await Promise.all(blocks.map((b, i) => localizeEditorial(ctx, b,
        new Set(["title", "gist", "opening", "turning", "ending", "now_suggestion", "story", "tip", "line"]), `editorial_guide_te_${i}`)));
      if (localized.some((b) => !b)) return { ok: false, error: "editorial_guide_translation" };
      const guide = assemble(g, r.locale, localized as Out[]);
      x = { ok: true, guide, flags: guideChecks(guide, r.locale) };
    } else x = await generateGuide(ctx, g, r.locale);
    per.push({ locale: r.locale, ms: Date.now() - t1, calls: tot.calls, cost: Number(tot.cost.toFixed(5)), ok: x.ok, flags: x.flags.length });
    results.push({ r, guide: x.guide ? { ...x.guide, flags: x.flags.map((f) => `${f.at}:${f.reason}${f.hit ? `(${f.hit})` : ""}`).slice(0, 40) } : null, flags: x.flags });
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
