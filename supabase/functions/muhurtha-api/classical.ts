import { DateTime } from "luxon";
/**
 * V2 Classical Vedic Signal Layer (pure math, no I/O). Built on vedic_core.ts.
 * Sources: BPHS (dasha phala, avastha adhyaya ch. 45, varga adhyaya), Phaladeepika (dasha geometry),
 * Jaimini Sutras (chara karakas, arudha padas, karakamsha), Ashtakavarga gochara rules (BAV/SAV transit grading),
 * Bhrigu Nandi Nadi (trinal links) and Bhrigu Chakra Paddhati (age-year house activation).
 * Every signal becomes a typed Fact with a plain hint (EN/TE) for the writer and a rarity key; facts true for
 * more than 30% of charts never reach hero lines (rarity filter, baseline in classical_baseline.ts).
 */
import { ASPECT_N, type Chart, dignity, LORD, nth, type P, SIGN_EN, stayAt, vargaSign } from "./vedic_core.ts";
import { RARITY_BASELINE } from "./classical_baseline.ts";

const DAY = 86400000;
export const SEVEN: P[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];
const MAL = new Set<P>(["Sun", "Mars", "Saturn", "Rahu", "Ketu"]);
const ENEMIES: Partial<Record<P, P[]>> = { Sun: ["Venus", "Saturn"], Moon: [], Mars: ["Mercury"], Mercury: ["Moon"], Jupiter: ["Mercury", "Venus"], Venus: ["Sun", "Moon"], Saturn: ["Sun", "Moon", "Mars"] };
const isEnemy = (a: P, b: P) => (ENEMIES[a] ?? []).includes(b);
const all = (c: Chart) => Object.keys(c.planets) as P[];

// ---------------------------------------------------------------- avasthas (BPHS ch. 45)
export type Baladi = "Bala" | "Kumara" | "Yuva" | "Vriddha" | "Mrita";
export type Deeptadi = "Deepta" | "Swastha" | "Mudita" | "Shanta" | "Dukhita" | "Khala" | "Vikala";
export type Mood = "Lajjita" | "Garvita" | "Kshudhita" | "Trushita" | "Mudita" | "Kshobhita";
/** Baladi: 6-degree bands, reversed in even signs (Taurus, Cancer, ...). */
export function baladi(c: Chart, p: P): Baladi {
  const pl = c.planets[p], i = Math.min(4, Math.floor(pl.deg / 6)), seq: Baladi[] = ["Bala", "Kumara", "Yuva", "Vriddha", "Mrita"];
  return pl.sign % 2 === 0 ? seq[i] : seq[4 - i];
}
export function deeptadi(c: Chart, p: P): Deeptadi {
  const pl = c.planets[p];
  if (pl.combust) return "Vikala";
  return ({ exalted: "Deepta", moolatrikona: "Swastha", own: "Swastha", friendly: "Mudita", neutral: "Shanta", enemy: "Dukhita", debilitated: "Khala", "": "Shanta" } as Record<string, Deeptadi>)[pl.dignity];
}
export function conjuncts(c: Chart, p: P): P[] { return all(c).filter((q) => q !== p && c.planets[q].sign === c.planets[p].sign); }
/** Lajjitadi moods (BPHS ch. 45, simplified to sign-level conjunction and graha drishti). */
export function moods(c: Chart, p: P): Mood[] {
  if (!SEVEN.includes(p)) return [];
  const pl = c.planets[p], cj = conjuncts(c, p), r: Mood[] = [];
  if (pl.house === 5 && cj.some((q) => ["Sun", "Saturn", "Mars", "Rahu", "Ketu"].includes(q))) r.push("Lajjita");
  if (pl.dignity === "exalted" || pl.dignity === "moolatrikona") r.push("Garvita");
  if (pl.dignity === "enemy" || cj.some((q) => isEnemy(p, q)) || pl.aspectedBy.some((q) => isEnemy(p, q)) || cj.includes("Saturn")) r.push("Kshudhita");
  if ([3, 7, 11].includes(pl.sign) && pl.aspectedBy.some((q) => MAL.has(q)) && !pl.aspectedBy.some((q) => q === "Jupiter" || q === "Venus")) r.push("Trushita");
  if (pl.dignity === "friendly" || cj.includes("Jupiter") || pl.aspectedBy.includes("Jupiter")) r.push("Mudita");
  if (cj.includes("Sun") && p !== "Sun" || pl.aspectedBy.some((q) => MAL.has(q) && isEnemy(p, q))) r.push("Kshobhita");
  return r;
}
export function avastha(c: Chart, p: P) { return SEVEN.includes(p) ? { baladi: baladi(c, p), deeptadi: deeptadi(c, p), moods: moods(c, p) } : null; }

// ---------------------------------------------------------------- dasha lagna + MD/AD geometry (BPHS, Phaladeepika)
export type GeoKind = "same" | "build" | "effort" | "anchor" | "flow" | "pivot" | "mirror";
export function dashaGeo(c: Chart, md: P, ad: P) {
  const ms = c.planets[md].sign, as = c.planets[ad].sign;
  const x = nth(ms, as), y = nth(as, ms);
  const pair = [x, y].sort((a, b) => a - b).join("/");
  const kind: GeoKind = x === 1 ? "same" : pair === "2/12" ? "build" : pair === "3/11" ? "effort" : pair === "4/10" ? "anchor" : pair === "5/9" ? "flow" : pair === "6/8" ? "pivot" : "mirror";
  const fromMd: number[] = [];
  for (let h = 1; h <= 12; h++) if (LORD[(ms + h - 1) % 12] === ad) fromMd.push(h);
  return { md, ad, rel: x + "/" + y, pair, kind, adHouseFromMd: x, adRulesFromMd: fromMd };
}

// ---------------------------------------------------------------- Jaimini: chara karakas, arudha padas, karakamsha
export const KARAKA_NAMES = ["AK", "AmK", "BK", "MK", "PK", "GK", "DK"] as const;
export function charaKarakas(c: Chart): Record<(typeof KARAKA_NAMES)[number], P> {
  const k = SEVEN.slice().sort((a, b) => c.planets[b].deg - c.planets[a].deg);
  return Object.fromEntries(KARAKA_NAMES.map((n, i) => [n, k[i]])) as Record<(typeof KARAKA_NAMES)[number], P>;
}
/** Arudha pada of house h (Jaimini): count lord's distance from the house, again from the lord; 1st or 7th from the house moves to the 10th from it. */
export function pada(c: Chart, h: number) {
  const hs = (c.lagna + h - 1) % 12, lord = LORD[hs], ls = c.planets[lord].sign;
  let a = (ls + nth(hs, ls) - 1) % 12;
  const f = nth(hs, a);
  if (f === 1 || f === 7) a = (a + 9) % 12;
  return { h, sign: a, house: nth(c.lagna, a), occupants: all(c).filter((p) => c.planets[p].sign === a) };
}
export function karakamsha(c: Chart) {
  const ak = charaKarakas(c).AK, s = vargaSign(c.planets[ak].lon, "D9");
  return { ak, sign: s, house: nth(c.lagna, s), d1Occupants: all(c).filter((p) => c.planets[p].sign === s), d9Occupants: all(c).filter((p) => vargaSign(c.planets[p].lon, "D9") === s) };
}

// ---------------------------------------------------------------- varga cross-check (D9 fruit, D10 career, D4 home)
const DSCORE: Record<string, number> = { exalted: 2, moolatrikona: 1.5, own: 1.5, friendly: 0.5, neutral: 0, enemy: -0.5, debilitated: -2, "": 0 };
export function vargaDelta(c: Chart, p: P) {
  const lon = c.planets[p].lon, lagLon = c.lagna * 30 + c.lagnaDeg;
  const one = (v: "D9" | "D10" | "D4") => { const s = vargaSign(lon, v); return { sign: s, dig: SEVEN.includes(p) ? dignity(p, s * 30 + 15) : "", house: c.exact ? nth(vargaSign(lagLon, v), s) : 0 }; };
  const d9 = one("D9"), d10 = one("D10"), d4 = one("D4");
  const d1 = DSCORE[c.planets[p].dignity] ?? 0, fruit = DSCORE[d9.dig] ?? 0;
  const label = !SEVEN.includes(p) ? "steady" : fruit - d1 >= 1.5 ? "ripens" : d1 - fruit >= 1.5 ? "fades" : "steady";
  const career = c.exact && SEVEN.includes(p) ? ([1, 10].includes(d10.house) || (DSCORE[d10.dig] ?? 0) >= 1.5 ? "career_up" : (DSCORE[d10.dig] ?? 0) <= -2 || [6, 8, 12].includes(d10.house) && (DSCORE[d10.dig] ?? 0) < 0 ? "career_drag" : "") : "";
  const home = c.exact && SEVEN.includes(p) ? ((DSCORE[d4.dig] ?? 0) <= -0.5 || [8, 12].includes(d4.house) ? "home_strain" : (DSCORE[d4.dig] ?? 0) >= 1.5 ? "home_up" : "") : "";
  return { p, d9, d10, d4, label, career, home };
}

// ---------------------------------------------------------------- Bhrigu Nandi Nadi + Bhrigu Chakra Paddhati
export function bnnLinks(c: Chart, p: P) {
  const s = c.planets[p].sign, at = (k: number) => all(c).filter((q) => q !== p && c.planets[q].sign === (s + k) % 12);
  return { p, trine: [...at(0), ...at(4), ...at(8)], next: at(1), prev: at(11), opposite: at(6) };
}
/** BCP: running year n of life activates house ((n-1) mod 12)+1 from the lagna (switches on the birthday). */
export function bcpHouse(c: Chart, t: number) {
  const run = birthdaysPassed(c.birth, t, c.resolution?.zone ?? "Asia/Kolkata") + 1;
  const house = ((run - 1) % 12) + 1;
  return { house, sign: (c.lagna + house - 1) % 12, next: (house % 12) + 1 };
}

/** Completed birthdays at instant t, counted on the calendar in the birth zone (audit P2). A Feb 29 birthday
 *  falls on Feb 28 in common years (luxon's plus({years}) clamps), so the year never switches late. */
export function birthdaysPassed(birth: number, t: number, zone: string) {
  const b = DateTime.fromMillis(birth, { zone }), now = DateTime.fromMillis(t, { zone });
  let k = Math.max(0, now.year - b.year - 1);
  while (b.startOf("day").plus({ years: k + 1 }).toMillis() <= now.toMillis()) k++;
  return k;
}
// ---------------------------------------------------------------- bindu-scored double transit windows
export type Grade = "open" | "steady" | "heavy";
export type Window = { s: number; e: number; grade: Grade; jup: { sign: number; fromMoon: number; bav: number }; sat: { sign: number; fromMoon: number; bav: number }; sav: number; double: number[]; score: number };
const J_GOOD = [2, 5, 7, 9, 11], S_GOOD = [3, 6, 11], S_HARD = [12, 1, 2, 4, 8];
export function monthScore(c: Chart, t: number) {
  const js = stayAt(c, "Jupiter", t), ss = stayAt(c, "Saturn", t);
  const jm = nth(c.moonSign, js), sm = nth(c.moonSign, ss), jb = c.bav.Jupiter[js], sb = c.bav.Saturn[ss];
  let score = (J_GOOD.includes(jm) ? 1 : [6, 8, 12].includes(jm) ? -0.5 : 0) + (jb >= 5 ? 1 : jb <= 3 ? -1 : 0);
  score += (S_GOOD.includes(sm) ? 0.5 : S_HARD.includes(sm) ? -1 : 0) + (sb >= 4 ? 0.5 : sb <= 2 ? -0.5 : 0);
  const ref = c.exact ? c.lagna : c.moonSign;
  const look = (p: "Jupiter" | "Saturn", s: number) => [1, ...ASPECT_N[p]].map((k) => nth(ref, (s + k - 1) % 12));
  const jh = look("Jupiter", js), sh = look("Saturn", ss);
  const double = jh.filter((h) => sh.includes(h)).sort((a, b) => a - b);
  const grade: Grade = score >= 1.5 ? "open" : score <= -1 ? "heavy" : "steady";
  return { grade, score, jup: { sign: js, fromMoon: jm, bav: jb }, sat: { sign: ss, fromMoon: sm, bav: sb }, sav: c.sav[js], double };
}
/** Month-level windows inside [s, e): consecutive months with the same grade and transit signs merge. */
/** Broad transit themes inside [s, e) (audit P1): spans are cut at the real Jupiter/Saturn sign ingresses,
 *  retrograde re-entries included (c.stays), never at sampled month edges. Same grade + same signs merge. */
export function windows(c: Chart, s: number, e: number): Window[] {
  const cuts = new Set<number>([s, e]);
  for (const p of ["Jupiter", "Saturn"] as const) for (const x of c.stays[p]) for (const b of [x.s, x.e]) if (b > s && b < e) cuts.add(b);
  const pts = [...cuts].sort((a, b) => a - b), out: Window[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], z = pts[i + 1], m = monthScore(c, a + (z - a) / 2), last = out[out.length - 1];
    if (last && last.grade === m.grade && last.jup.sign === m.jup.sign && last.sat.sign === m.sat.sign) { last.e = z; continue; }
    out.push({ s: a, e: z, ...m });
  }
  return out;
}
/** The 1-2 windows worth naming in a stretch: the strongest open one and the heaviest one (each at least ~6 weeks). */
export function keyWindows(c: Chart, s: number, e: number) {
  const w = windows(c, s, e).filter((x) => x.e - x.s >= 40 * DAY);
  const open = w.filter((x) => x.grade === "open").sort((a, b) => b.score - a.score || b.jup.bav - a.jup.bav || a.s - b.s)[0] ?? null;
  const heavy = w.filter((x) => x.grade === "heavy").sort((a, b) => a.score - b.score || a.s - b.s)[0] ?? null;
  return { open, heavy };
}

// ---------------------------------------------------------------- facts + rarity filter
/** Typed classical fact (audit P1): stable id usable as a claim source, with tradition/version, assumptions and precision. */
export type Fact = { hi?: string; id: string; key: string; kind: string; tradition: string; version: string; precision: "exact_time" | "moon_based" | "date_only"; assumptions: string[];
  planet?: P; en: string; te: string; rarity: number | null; hero: boolean; exactOnly: boolean };
export const CLASSICAL_VERSION = "classical2";
const TRADITION: Record<string, string> = { geo: "Parashari dasha geometry", avastha: "Parashari avastha (BPHS)", varga: "Parashari varga", jaimini: "Jaimini padas / karakamsha", bcp: "Bhrigu Chakra Paddhati", nadi: "Bhrigu Nandi Nadi", window: "Gochara with Ashtakavarga bindus" };
export const RARITY_MAX = 0.3;
const MON_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];
const MON_HI = ["जन", "फ़र", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अग", "सित", "अक्टू", "नव", "दिस"];
const MON_TE = ["జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జులై", "ఆగస్టు", "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్"];
const ist = (t: number) => new Date(t + 5.5 * 3600e3);
export function monthSpan(s: number, e: number, L: "en" | "te" | "hi" = "en") {
  // Inclusive end (audit P2): the last instant inside [s, e), so an end exactly on the 1st never borrows a month.
  const M = L === "te" ? MON_TE : L === "hi" ? MON_HI : MON_EN, a = ist(s), b = ist(Math.max(s, e - 1));
  const A = M[a.getUTCMonth()], B = M[b.getUTCMonth()];
  if (a.getUTCFullYear() === b.getUTCFullYear()) return A === B ? A + " " + a.getUTCFullYear() : A + "–" + B + " " + b.getUTCFullYear();
  return A + " " + a.getUTCFullYear() + "–" + B + " " + b.getUTCFullYear();
}
const GEO_HINT: Record<GeoKind, [string, string]> = {
  same: ["one force runs the whole show, so its themes come pure and undiluted", "ఒకే శక్తి మొత్తం నడిపిస్తుంది, దాని విషయాలు పూర్తిగా కనిపిస్తాయి"],
  build: ["quiet building: money and skill are rebuilt behind the scenes before they show", "నిశ్శబ్దంగా కట్టుకునే సమయం: డబ్బు, నైపుణ్యం ముందు లోపల పెరుగుతాయి"],
  effort: ["gains come through your own push and steady effort, not luck", "అదృష్టం కాదు, మీ సొంత ప్రయత్నంతోనే లాభం వస్తుంది"],
  anchor: ["work and home pull on each other, duty sits at the centre", "పని, ఇల్లు రెండూ ఒకేసారి లాగుతాయి, బాధ్యత మధ్యలో ఉంటుంది"],
  flow: ["the two forces cooperate, so things move with less friction than they look", "రెండు శక్తులు కలిసి పనిచేస్తాయి, బయటకు కనిపించేంత కష్టం ఉండదు"],
  pivot: ["inner friction forces a sudden pivot, plans change direction abruptly", "లోపలి ఘర్షణ వల్ల ప్లాన్లు ఒక్కసారిగా దిశ మారుస్తాయి"],
  mirror: ["life is lived through other people: partners and deals mirror you back", "జీవితం ఇతరుల ద్వారా నడుస్తుంది: భాగస్వాములు మీ అద్దంలా ఉంటారు"],
};
const BAL_HINT: Record<Baladi, [string, string]> = {
  Bala: ["this force is still young: results start small and grow", "ఈ శక్తి ఇంకా చిన్నది: ఫలితాలు చిన్నగా మొదలై పెరుగుతాయి"],
  Kumara: ["this force is growing: effort builds month by month", "ఈ శక్తి పెరుగుతోంది: నెల నెలకూ కష్టం ఫలిస్తుంది"],
  Yuva: ["this force is at full power: it delivers in its time", "ఈ శక్తి పూర్తి బలంతో ఉంది: సమయానికి ఫలితం ఇస్తుంది"],
  Vriddha: ["this force is old and wise: it teaches more than it pays, rewards come slowly", "ఈ శక్తి పెద్దది, తెలివైనది: ఇచ్చేదానికంటే నేర్పేది ఎక్కువ, ఫలితం నెమ్మదిగా వస్తుంది"],
  Mrita: ["this force sits at the very edge: the gift is real but lands at the last minute, finishing matters more than starting", "ఈ శక్తి అంచున ఉంది: ప్రతిభ నిజమే కానీ చివరి నిమిషంలో బయటపడుతుంది, మొదలుపెట్టడం కంటే పూర్తి చేయడం ముఖ్యం"],
};
const MOOD_HINT: Partial<Record<Mood, [string, string]>> = {
  Kshudhita: ["hungry: strong but never feels it has enough, keeps chasing more", "ఆకలిగా ఉంటుంది: బలం ఉన్నా ఇంకా కావాలనిపిస్తుంది"],
  Kshobhita: ["provoked: pressure from outside turns into fuel, but tempers run short", "బయటి ఒత్తిడి ఇంధనంగా మారుతుంది, కానీ ఓపిక తక్కువవుతుంది"],
  Garvita: ["proud and lit up: it shows off its best side easily", "గర్వంగా వెలుగుతుంది: తన బెస్ట్ వైపు సులువుగా చూపిస్తుంది"],
  Lajjita: ["shy: it holds back exactly where it should speak up", "సిగ్గుపడుతుంది: మాట్లాడాల్సిన చోట వెనక్కి తగ్గుతుంది"],
  Trushita: ["thirsty: feelings run dry under pressure", "దాహంగా ఉంటుంది: ఒత్తిడిలో మనసు ఎండిపోతుంది"],
};
const AREA_EN = ["your own self", "family and savings", "your own effort and skills", "home and peace of mind", "children, study and ideas", "daily work and rivals", "partners and contracts", "sudden changes", "luck and teachers", "career and public standing", "income and network", "far places and rest"];
const AREA_TE = ["మీరు మీరుగా", "కుటుంబం, పొదుపు", "మీ సొంత ప్రయత్నం, నైపుణ్యం", "ఇల్లు, మనశ్శాంతి", "పిల్లలు, చదువు, ఆలోచనలు", "రోజువారీ పని, పోటీ", "భాగస్వాములు, ఒప్పందాలు", "అనుకోని మార్పులు", "అదృష్టం, గురువులు", "వృత్తి, పేరు", "ఆదాయం, పరిచయాలు", "దూర ప్రాంతాలు, విశ్రాంతి"];
export const areaName = (h: number, L: "en" | "te") => (L === "te" ? AREA_TE : AREA_EN)[(h - 1 + 12) % 12];

/** All classical facts for one moment (the current MD/AD), rarity-scored. */
export function classicalFacts(c: Chart, now: number): Fact[] {
  const f: Fact[] = [];
  const add = (key: string, kind: string, en: string, te: string, exactOnly = false, planet?: P) => {
    if (exactOnly && !c.exact) return;
    // Unknown rarity stays unknown (audit P2): never defaulted, never a hero, never quoted as "only X%".
    const raw = RARITY_BASELINE[key] ?? RARITY_BASELINE[key.replace(/:[^:]+$/, ":*")];
    const rarity = typeof raw === "number" ? raw : null;
    const precision = c.exact ? "exact_time" : c.resolution?.state === "inferred" ? "date_only" : "moon_based";
    const assumptions = ["Lahiri ayanamsha", "whole-sign houses", c.exact ? "ascendant from birth time and place" : "Moon used as reference, ascendant not calculated"];
    if (kind === "window") assumptions.push("broad theme across real sign ingresses");
    f.push({ id: "cl:" + key, key, kind, tradition: TRADITION[kind] ?? kind, version: CLASSICAL_VERSION, precision, assumptions, planet, en, te, rarity, hero: rarity != null && rarity <= RARITY_MAX, exactOnly });
  };
  const md = c.mds.find((m) => m.s <= now && now < m.e), ad = md?.ads.find((a) => a.s <= now && now < a.e);
  if (md && ad) {
    const g = dashaGeo(c, md.lord, ad.lord);
    add("geo:" + g.kind, "geo", GEO_HINT[g.kind][0], GEO_HINT[g.kind][1]);
    for (const [role, p] of [["md", md.lord], ["ad", ad.lord]] as const) {
      const av = avastha(c, p);
      if (av) {
        if (["Mrita", "Vriddha", "Bala"].includes(av.baladi)) add("bal:" + av.baladi + ":" + role, "avastha", BAL_HINT[av.baladi][0], BAL_HINT[av.baladi][1], true, p);
        for (const m of av.moods) if (MOOD_HINT[m]) add("mood:" + m + ":" + role, "avastha", MOOD_HINT[m]![0], MOOD_HINT[m]![1], true, p);
      }
      const vd = vargaDelta(c, p);
      if (vd.label === "ripens") add("vd:ripens:" + role, "varga", "looks weak on paper but its fruit is strong: the stretch builds more than it shows", "పైకి బలహీనంగా కనిపించినా ఫలితం బలంగా ఉంటుంది: కనిపించేదానికంటే ఎక్కువ కడుతుంది", true, p);
      if (vd.label === "fades") add("vd:fades:" + role, "varga", "looks strong on paper but the fruit is thinner than expected", "పైకి బలంగా కనిపించినా ఫలితం అనుకున్నంత ఉండదు", true, p);
      if (vd.career === "career_up") add("vd:career_up:" + role, "varga", "quietly strong for career standing", "వృత్తి పరంగా నిశ్శబ్దంగా బలం ఇస్తుంది", true, p);
      if (vd.home === "home_strain") add("vd:home_strain:" + role, "varga", "home and peace of mind take strain in this stretch", "ఈ సమయంలో ఇంటి మీద, మనశ్శాంతి మీద ఒత్తిడి", true, p);
    }
  }
  if (c.exact) {
    const ck = charaKarakas(c), al = pada(c, 1), a10 = pada(c, 10), a2 = pada(c, 2), kk = karakamsha(c);
    const gap = nth(c.lagna, al.sign);
    add("al:" + gap, "jaimini", "public image sits on " + areaName(gap, "en") + ", while the real self is private and different", "బయటివాళ్లు మిమ్మల్ని " + areaName(gap, "te") + " ద్వారానే చూస్తారు, లోపలి మీరు వేరు", true);
    if (al.occupants.includes(ck.AK)) add("al:ak", "jaimini", "people see your mind and talent before they see your authority, credit often goes to whoever stands in front", "ముందు మీ తెలివినే చూస్తారు, అధికారాన్ని కాదు, పేరు ముందు నిలబడ్డవాళ్లకు పోతుంది", true);
    if (al.occupants.some((p) => c.planets[p].dignity === "debilitated")) add("al:deb", "jaimini", "people underrate your standing at first, then are surprised", "మొదట మీ స్థాయిని తక్కువ అంచనా వేస్తారు, తర్వాత ఆశ్చర్యపోతారు", true);
    add("a10:" + a10.house, "jaimini", "how the world reads your work: " + areaName(a10.house, "en"), "మీ పనిని లోకం ఇలా చూస్తుంది: " + areaName(a10.house, "te"), true);
    add("a2:" + a2.house, "jaimini", "how the world reads your money: " + areaName(a2.house, "en"), "మీ డబ్బును లోకం ఇలా చూస్తుంది: " + areaName(a2.house, "te"), true);
    if (a10.house === 12 || a2.house === 12) add("a10a2:far", "jaimini", "your work and money look like they live far away or behind the scenes, hard to explain to relatives", "మీ పని, సంపాదన ఎక్కడో దూరంగా, తెర వెనక ఉన్నట్టు కనిపిస్తాయి, బంధువులకు చెప్పడం కష్టం", true);
    add("kk:" + kk.house, "jaimini", "the soul's real satisfaction comes through " + areaName(kk.house, "en"), "మనసుకు అసలైన తృప్తి " + areaName(kk.house, "te") + " ద్వారా వస్తుంది", true);
    if (kk.d1Occupants.includes(ck.AmK)) add("kk:amk", "jaimini", "career and soul point the same way: the work you are paid for is the work you were built for", "మీ వృత్తి, మీ మనసు ఒకే దిశలో ఉన్నాయి: చేసే పనే మీకు సరిపోయే పని", true);
    if (kk.d1Occupants.includes("Ketu")) add("kk:ketu", "jaimini", "precise, technical, problem-solving mind that loves untangling what others cannot", "ఇతరులు విప్పలేని చిక్కుముడులు విప్పడం మీకు ఇష్టం, చాలా ఖచ్చితమైన మనసు", true);
    const akAv = avastha(c, ck.AK);
    if (akAv?.baladi === "Mrita") add("ak:mrita", "avastha", "the core gift shows best under a deadline: best work lands at the last minute", "అసలు ప్రతిభ గడువు దగ్గర పడినప్పుడే బయటపడుతుంది", true, ck.AK);
    const b = bcpHouse(c, now);
    add("bcp:" + b.house, "bcp", "this birthday-year switches on " + areaName(b.house, "en") + ", the next one switches on " + areaName(b.next, "en"), "ఈ పుట్టినరోజు సంవత్సరం " + areaName(b.house, "te") + " మీద వెలుగు, వచ్చే ఏడాది " + areaName(b.next, "te") + " మీద", true);
  }
  const sat = bnnLinks(c, "Saturn");
  if (sat.trine.includes("Jupiter")) add("bnn:sat_jup", "nadi", "work is tied to wisdom: you are trusted for judgement, not just output", "మీ పని మీ తెలివితో ముడిపడి ఉంది: పని కంటే మీ నిర్ణయాన్ని నమ్ముతారు");
  if (sat.trine.includes("Venus") || sat.prev.includes("Venus") || sat.next.includes("Venus")) add("bnn:sat_ven", "nadi", "work and money are joined: income rises with steady work, not windfalls", "పని, డబ్బు కలిసే ఉంటాయి: అదృష్టం కాదు, నిలకడైన పనితోనే ఆదాయం పెరుగుతుంది");
  if (sat.trine.includes("Moon")) add("bnn:sat_moon", "nadi", "the mind carries work home: switching off is hard", "పని మనసులోనే ఉంటుంది: ఇంటికి వచ్చినా ఆపడం కష్టం");
  if (md && ad && (c.resolution?.plausibleSigns.length ?? 1) === 1) {
    const kw = keyWindows(c, Math.max(ad.s, now - 30 * DAY), ad.e);
    if (kw.open && kw.open.jup.bav >= 6) add("win:peak", "window", "best window of the stretch: " + monthSpan(kw.open.s, kw.open.e, "en"), "ఈ సమయంలో అసలు తలుపు: " + monthSpan(kw.open.s, kw.open.e, "te"));
    if (kw.heavy) add("win:heavy", "window", "slow, heavy window: " + monthSpan(kw.heavy.s, kw.heavy.e, "en") + ", keep big signatures for later", "బరువైన సమయం: " + monthSpan(kw.heavy.s, kw.heavy.e, "te") + ", పెద్ద సంతకాలు ఆగండి");
  }
  return f.sort((a, b) => (a.rarity ?? 2) - (b.rarity ?? 2));
}
/** Top hero facts only (rarity filter), for hero lines. */
export function heroFacts(c: Chart, now: number, n = 6) { return classicalFacts(c, now).filter((x) => x.hero).slice(0, n); }

/** One stretch (sub-period) with its classical read, for the Life map's Previous / Current / Next switcher. */
export function stretchRead(c: Chart, md: P, ad: P, s: number, e: number, now: number) {
  const g = dashaGeo(c, md, ad), av = c.exact ? avastha(c, ad) : null, vd0 = vargaDelta(c, ad);
  const vd = c.exact ? vd0 : { ...vd0, label: "", career: "", home: "" };
  const moonSure = (c.resolution?.plausibleSigns.length ?? 1) === 1;
  const from = e <= now ? s : Math.max(s, now - 30 * DAY);
  const kw = moonSure ? keyWindows(c, from, e) : { open: null, heavy: null };
  const win = (w: Window | null) => w ? { start_iso: new Date(w.s).toISOString(), end_iso: new Date(w.e).toISOString(), grade: w.grade, en: monthSpan(w.s, w.e, "en"), te: monthSpan(w.s, w.e, "te"), hi: monthSpan(w.s, w.e, "hi"), broad: true, double: w.double } : null;
  return { md, ad, geo: g.kind, adRulesFromMd: g.adRulesFromMd, avastha: av, fruit: vd.label, career: vd.career, home: vd.home, open: win(kw.open), heavy: win(kw.heavy),
    hint_en: [GEO_HINT[g.kind][0], av ? BAL_HINT[av.baladi][0] : "", vd.label === "ripens" ? "it builds more than it shows" : vd.label === "fades" ? "the fruit is thinner than it looks" : ""].filter(Boolean).join(". "),
    hint_te: [GEO_HINT[g.kind][1], av ? BAL_HINT[av.baladi][1] : "", vd.label === "ripens" ? "కనిపించేదానికంటే ఎక్కువ కడుతుంది" : vd.label === "fades" ? "ఫలితం కనిపించినంత ఉండదు" : ""].filter(Boolean).join(". ") };
}
export const _SIGN = SIGN_EN;
