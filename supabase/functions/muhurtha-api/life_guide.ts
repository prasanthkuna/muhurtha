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

export const GUIDE_VERSION = "guide1";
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
  : "Jupiter's present walk sits in a quieter spot from your Moon sign, so growth comes with patience.";
const SA_WALK = (n: number) => [12, 1, 2].includes(n)
  ? "Saturn is crossing your Moon sign zone (Sade Sati, a seven-and-a-half-year test), so keep routines steady."
  : n === 4 || n === 8 ? "Saturn sits in a heavy spot from your Moon sign (Ashtama or Ardhashtama Shani), so go slow with big risks."
  : [3, 6, 11].includes(n) ? "Saturn's present walk sits well from your Moon sign, so steady work pays."
  : "Saturn's present walk faces your Moon sign, so partnerships and promises ask for patience.";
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

function factLines(g: G): string {
  const out: string[] = [];
  out.push(`PERSON: age now ${g.ageNow}. Rising sign (Lagna) ${cap(g.lagna)}; Moon sign ${cap(g.moonSign)}${g.star ? `; birth star ${g.star.name} (ruled by ${g.star.lord})` : ""}. Today: ${monYr(g.nowMs)}.`);
  out.push(`TRANSITS NOW: ${g.walk.jupiter} ${g.walk.saturn}`);
  for (const m of g.mds) {
    out.push(`\nMAHADASHA ${m.id}: ${m.planet}, ${monYr(m.s)} to ${monYr(m.e)}, ages ${m.age0}-${m.age1}, ${m.tense}, section=${m.section}, overall tone=${m.tone}. Good at: ${GOOD_AT[m.planet].en}. Nature for this chart: ${NATURE(g.E, m.planet).en} Rules for this chart: ${areaList(m.rules, "en").join(" + ") || "no area of its own (acts through the planet whose sign it sits in)"}. Sits in: ${AREAS[m.sits - 1].name.en}${m.dignity ? `, ${DIGNITY[m.dignity]?.en ?? ""}` : ""}. From the Moon: ${MOON_REL(m.moonN).en}`);
    for (const a of m.ads.filter((x) => x.detail)) {
      out.push(`  ANTARDASHA ${a.id}: ${a.planet} inside ${m.planet}, ${monYr(a.s)} to ${monYr(a.e)}, age ${Math.max(0, Math.floor((a.s - g.E.birth) / YR))} (${stage(Math.max(0, Math.floor((a.s - g.E.birth) / YR)))}), ${a.tense}, tone=${a.tone}. Good at: ${GOOD_AT[a.planet].en}. Nature: ${NATURE(g.E, a.planet).en} Rules: ${areaList(a.rules, "en").join(" + ") || "none (acts like its sign lord)"}. Sits in: ${AREAS[a.sits - 1].name.en}. With ${m.planet}: ${a.rel.en}${a.tp ? ` KEY WINDOW around ${monYr(a.tp.peak)}: Jupiter and Saturn together touch ${AREA_PLAIN[a.tp.area] ?? a.tp.area}.` : ""}`);
    }
  }
  out.push("\nPRATYANTAR (current small slices inside the current Antardasha):");
  for (const s of g.slices) out.push(`  ${s.id}: ${s.lord}, ${monYr(s.s)} to ${monYr(s.e)}, ${s.tense}, tone=${s.tone}. Good at: ${GOOD_AT[s.lord].en}.`);
  return out.join("\n");
}
function sys(L: ReadingLocale) {
  return [
    "You write the Life map of a Vedic astrology app for the reader, from their own birth chart. Output JSON only, matching the schema.",
    "The app already shows, from code: the dates, the planet's natural strengths, the life areas it rules and where it sits. You write the human story on top of those facts.",
    "RULES:",
    "1. Grounded: every line must follow from that item's facts (what the planet is good at, the life areas it rules and sits in, its tone, its position from the main planet, any KEY WINDOW). Never invent names, places, jobs, marriages or children as facts.",
    "2. Planet names are welcome (Jupiter, Saturn ...). Light Vedic words are allowed only with a plain gloss the first time in a text, e.g. 'Mahadasha (main phase)', 'Antardasha (sub-phase)', 'Sade Sati'. Never use house numbers, 'Nth house', 'lord of', degrees, scores or percentages. Name life areas in words (e.g. 'your career & reputation').",
    "3. No digits anywhere (the app shows dates and ages). Words like 'twelve years' are fine only if given in the facts.",
    "4b. Write like a warm family astrologer explaining to a smart friend: simple words, real-life pictures, the planet as the actor ('Saturn asked you to...', 'Jupiter opens...'). Never list more than two life areas in one sentence.",
    "4. MAHADASHA gist: two or three full sentences on how the whole main phase runs for this person: what the planet brings, which life areas light up, the general mood (from tone), and for long phases how it changes from early to late. Early-years phases (section=early) speak of childhood or youth as fitting the ages. Later phases (section=later) stay gentle and general.",
    "5. ANTARDASHA story: exactly two full sentences, concrete and everyday. Pick ONE or TWO of its life areas and paint what it looked or looks like in real life at that age (stage given), e.g. a course, a first salary, a family function, a move to a new city, a health routine, a promotion talk. The app already prints the areas, the nature and the relation right under the story, so never recite them as a list and never write 'position from', 'shared focus', 'around this time', 'in the picture', 'came into view', 'stretch', 'undertone' or 'tone'. If there is a KEY WINDOW, make it the second sentence's concrete event. TENSE: past = reflect only, past tense, confident, no advice, no may/might. current = what is active now, present tense. future = may/can.",
    "6. tip: past items get an empty string. current and future items get one short practical sentence starting with a verb.",
    "7. now_suggestion: one gentle suggestion for the current Antardasha, one sentence. Pratyantar slice line: exactly two short full sentences (what the slice planet brings in everyday terms, then how it feels or a small pointer), present tense for current, past for past, may/can for future.",
    "7b. NO REPEATS on the current Antardasha: its story, its tip and now_suggestion must each use a different concrete theme and different key nouns (e.g. if the story is about savings, the tip is about health or routine and the suggestion about a family talk). Never use the same noun (budget, savings, routine, plan ...) in two of these three, and never use any one money word more than twice across the whole output.",
    "8. Titles are 2-4 word everyday phrases (no planet names in titles). Never repeat a title. Vary sentence openings; never start two texts with the same three words.",
    "9. Kind, honest, no fear, no guarantees; never assume gender.",
    V7_LANG[L],
  ].join("\n");
}
const S = { type: "string" };
const O = (props: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(props), properties: props });
const A = (item: Record<string, unknown>, ids: string[]) => ({ type: "array", minItems: ids.length, maxItems: ids.length, items: item });
function schema(g: G) {
  const mdIds = g.mds.map((m) => m.id), adIds = g.mds.flatMap((m) => m.ads.filter((a) => a.detail).map((a) => a.id)), slIds = g.slices.map((s) => s.id);
  return O({
    mds: A(O({ id: { type: "string", enum: mdIds }, title: S, gist: S }), mdIds),
    ads: A(O({ id: { type: "string", enum: adIds }, title: S, story: S, tip: S }), adIds),
    now_suggestion: S,
    slices: A(O({ id: { type: "string", enum: slIds }, title: S, line: S }), slIds),
  });
}
function checks(g: G, o: Record<string, unknown>): Flag[] {
  const fl: Flag[] = [];
  const chk = (at: string, t: string, n0: number, n1: number) => {
    const x = String(t ?? "").trim();
    if (!x) { fl.push({ at, reason: "missing" }); return; }
    if (/\d/.test(x)) fl.push({ at, reason: "number", hit: (x.match(/\d+/) ?? [""])[0] });
    if (/\b(house|lord of|degree|score|percent)\b/i.test(x)) fl.push({ at, reason: "jargon", hit: (x.match(/\b(house|lord of|degree|score|percent)\b/i) ?? [""])[0] });
    const n = x.split(/(?<=[.!?])\s+/).filter(Boolean).length;
    if (n < n0 || n > n1) fl.push({ at, reason: "sentence_count", hit: String(n) });
  };
  for (const m of (o.mds ?? []) as { id: string; gist: string }[]) chk(m.id, m.gist, 2, 3);
  for (const a of (o.ads ?? []) as { id: string; story: string }[]) chk(a.id, a.story, 2, 2);
  return fl;
}
function assemble(g: G, L: ReadingLocale, o: Record<string, unknown>, flags: Flag[]) {
  const mt = new Map(((o.mds ?? []) as { id: string; title: string; gist: string }[]).map((x) => [x.id, x]));
  const at = new Map(((o.ads ?? []) as { id: string; title: string; story: string; tip: string }[]).map((x) => [x.id, x]));
  const st = new Map(((o.slices ?? []) as { id: string; title: string; line: string }[]).map((x) => [x.id, x]));
  return {
    version: GUIDE_VERSION, locale: L, at: new Date().toISOString(), now_iso: iso(g.nowMs), age_now: g.ageNow,
    lagna: cap(g.lagna), moon_sign: cap(g.moonSign), star: g.star,
    walk: g.walk,
    areas: AREAS.map((a) => ({ name: a.name[L], vedic: a.vedic })),
    mds: g.mds.map((m) => ({
      id: m.id, planet: m.planet, start_iso: iso(m.s), end_iso: iso(m.e), age_from: m.age0, age_to: m.age1, tense: m.tense, section: m.section, tone: m.tone,
      good_at: GOOD_AT[m.planet][L], nature: NATURE(g.E, m.planet)[L], rules: areaList(m.rules, L), sits: AREAS[m.sits - 1].name[L], dignity: m.dignity ? DIGNITY[m.dignity]?.[L] ?? "" : "", moon: MOON_REL(m.moonN)[L],
      title: mt.get(m.id)?.title ?? "", gist: mt.get(m.id)?.gist ?? "",
      ads: m.ads.map((a) => ({
        id: a.id, planet: a.planet, start_iso: iso(a.s), end_iso: iso(a.e), tense: a.tense, detail: a.detail, tone: a.tone,
        good_at: GOOD_AT[a.planet][L], nature: NATURE(g.E, a.planet)[L], rules: areaList(a.rules, L), sits: AREAS[a.sits - 1].name[L], relation: a.rel[L],
        window: a.tp ? { month_iso: iso(a.tp.peak), area: AREA_PLAIN[a.tp.area] ?? a.tp.area, kind: a.tp.kind } : null,
        title: at.get(a.id)?.title ?? "", story: at.get(a.id)?.story ?? "", tip: at.get(a.id)?.tip ?? "",
        ...(a.tense === "current" ? {
          suggestion: String(o.now_suggestion ?? ""),
          slices: g.slices.map((s) => ({ id: s.id, planet: s.lord, start_iso: iso(s.s), end_iso: iso(s.e), tense: s.tense, tone: s.tone, relation: s.rel.text[L], title: st.get(s.id)?.title ?? "", line: st.get(s.id)?.line ?? "" })),
        } : {}),
      })),
    })),
    flags: flags.length,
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
  const facts = factLines(g);
  const results = await Promise.all(rows.map(async (r) => {
    const ctx: Ctx = { admin, profileId: r.profile_id, readingId: r.id, L: r.locale, tot, ids: [] };
    const res = await call(ctx, sys(r.locale), `TASK: write every item below as JSON.\n\n${facts}`, "v7_guide", schema(g), 20000, (o) => checks(g, o), "medium");
    if (!res.out) return { r, guide: null, flags: [{ at: "write", reason: "missing" }] as Flag[] };
    const flags = checks(g, res.out);
    return { r, guide: assemble(g, r.locale, res.out, flags), flags };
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
