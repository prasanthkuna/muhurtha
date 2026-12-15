/**
 * MUH-16 v7 foundation: one chart-fact engine for every screen.
 * Turns the reading's chart evidence into typed planet / house / yoga / time cards with stable ids
 * (the "basis ids"), ranks the chart's strongest signatures, derives Lucky from the chart, computes
 * the daily Moon house for the purpose calendar, and writes plain-word "why" lines (no planet,
 * sign, star or house names) for the why sheet. Pure code, no model calls.
 */
import type { ReadingLocale, V2Facts } from "./reading_v2.ts";
import { moonSiderealLongitudeDeg } from "./ephemeris.ts";
import { TOPICS } from "./decode_v6.ts";
import { PLANET_HOUSE_HINT, DIGNITY_HINT, YOGA_HINT } from "./v7_meanings.ts";
import { AREA_SHORT, YOGA } from "./guide_text.ts";

export const PLANETS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"] as const;
export type Planet = typeof PLANETS[number];
export const SIGNS = ["aries", "taurus", "gemini", "cancer", "leo", "virgo", "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces"];
const rashiNames = ["mesha", "vrishabha", "mithuna", "karka", "simha", "kanya", "tula", "vrischika", "dhanu", "makara", "kumbha", "meena"];
export function canonicalSign(value: unknown): string | null {
  const key = String(value ?? "").trim().toLowerCase();
  const alias: Record<string, string> = { karkataka: "karka", karkata: "karka", vrishchika: "vrischika", dhanuṣ: "dhanu", dhanus: "dhanu", mina: "meena" };
  return SIGNS.includes(key) ? key : SIGNS[rashiNames.indexOf(alias[key] ?? key)] ?? null;
}
const SIGN_LORD: Record<string, Planet> = {
  aries: "Mars", taurus: "Venus", gemini: "Mercury", cancer: "Moon", leo: "Sun", virgo: "Mercury",
  libra: "Venus", scorpio: "Mars", sagittarius: "Jupiter", capricorn: "Saturn", aquarius: "Saturn", pisces: "Jupiter",
};
export type Dignity = "exalted" | "own" | "friendly" | "neutral" | "enemy" | "debilitated" | "";

type Ev = { id: string; kind: string; ref: string; meaning: string; houses?: number[] };

export type PlanetCard = { id: string; planet: Planet; sign: string; house: number; dignity: Dignity; rules: number[]; with: Planet[]; aspects: number[]; aspected_by: Planet[]; d9?: string; hint: string };
export type HouseCard = { id: string; house: number; topic_id: string; occupants: Planet[]; lord: Planet | null; lord_house: number | null; lord_dignity: Dignity; aspected_by: Planet[] };
export type Cards = {
  lagna_sign: string | null; moon_sign: string | null; exact: boolean;
  planets: Record<string, PlanetCard>; houses: HouseCard[]; yogas: { id: string; hint: string; planets: Planet[]; houses: number[] }[];
  time: { md: Planet | null; ad: Planet | null; md_id: string | null; ad_id: string | null; transits: { id: string; planet: Planet; house: number }[] };
  ids: Set<string>; refs: Record<string, string>;
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
const ord = (s: string) => Number((s.match(/\b(1[0-2]|[1-9])(?:st|nd|rd|th)\b/) ?? [])[1] ?? NaN);

export function buildCards(f: V2Facts): Cards {
  const evs = (f.chart?.evidence ?? []) as Ev[];
  const n = (f.natal ?? {}) as Record<string, unknown>;
  const lagnaEv = evs.find((e) => e.id === "lagna");
  const lagna = canonicalSign(lagnaEv?.ref.match(/Lagna (\w+)/i)?.[1]) ?? canonicalSign(f.chart?.ref_sign);
  const exact = f.chart?.ref === "lagna";
  const planets: Record<string, PlanetCard> = {};
  for (const p of PLANETS) {
    const e = evs.find((x) => x.id === `p:${p.toLowerCase()}`);
    if (!e) continue;
    const m = e.ref.match(/in (\w+), (1[0-2]|[1-9])(?:st|nd|rd|th) from \w+(?:, ([a-z]+))?/i);
    const rules = [...e.ref.matchAll(/(1[0-2]|[1-9])(?:st|nd|rd|th)/g)].map((x) => Number(x[1])).slice(1);
    const dig = (m?.[3] ?? "").toLowerCase();
    planets[p] = {
      id: e.id, planet: p, sign: canonicalSign(m?.[1]) ?? "", house: Number(m?.[2] ?? 0),
      dignity: (["exalted", "own", "friendly", "neutral", "enemy", "debilitated"].includes(dig) ? dig : "") as Dignity,
      rules: /rules/.test(e.ref) ? rules : [], with: [], aspects: [], aspected_by: [], hint: "",
    };
  }
  for (const e of evs.filter((x) => x.kind === "conjunction")) {
    const ps = e.id.replace("c:", "").split("-").map(cap) as Planet[];
    for (const a of ps) for (const b of ps) if (a !== b && planets[a]) planets[a].with.push(b);
  }
  for (const e of evs.filter((x) => x.kind === "aspect")) {
    const m = e.id.match(/^a:(\w+)>(\d+)$/);
    if (!m) continue;
    const p = cap(m[1]) as Planet, h = Number(m[2]);
    planets[p]?.aspects.push(h);
    for (const occ of Object.values(planets)) if (occ.house === h) occ.aspected_by.push(p);
  }
  for (const e of evs.filter((x) => x.kind === "d9")) {
    const p = cap(e.id.replace("d9:", ""));
    if (planets[p]) planets[p].d9 = e.ref;
  }
  for (const pc of Object.values(planets)) {
    pc.hint = [PLANET_HOUSE_HINT[pc.planet]?.[pc.house - 1] ?? "", pc.dignity ? DIGNITY_HINT[pc.dignity] ?? "" : ""].filter(Boolean).join(" ");
  }
  const houses: HouseCard[] = [];
  for (let h = 1; h <= 12; h++) {
    const lordEv = evs.find((x) => x.id === `h${h}`);
    const lm = lordEv?.ref.match(/lord (\w+) sits in the (1[0-2]|[1-9])/i);
    const lord = (lm ? cap(lm[1]) : null) as Planet | null;
    houses.push({
      id: `h${h}`, house: h, topic_id: TOPICS.find((t) => t.house === h)!.id,
      occupants: Object.values(planets).filter((p) => p.house === h).map((p) => p.planet),
      lord, lord_house: lm ? Number(lm[2]) : null, lord_dignity: lord ? planets[lord]?.dignity ?? "" : "",
      aspected_by: Object.values(planets).filter((p) => p.aspects.includes(h)).map((p) => p.planet),
    });
  }
  const yogas = evs.filter((x) => x.kind === "yoga").map((e) => {
    const key = e.id.replace(/^y:/, "").split(":")[0];
    const ps = PLANETS.filter((p) => new RegExp(`\\b${p}\\b`).test(e.ref));
    return { id: e.id, hint: YOGA_HINT[key] ?? e.meaning.split(";")[0], planets: [...ps], houses: [...new Set([...e.ref.matchAll(/(1[0-2]|[1-9])(?:st|nd|rd|th)/g)].map((x) => Number(x[1])))] };
  });
  const md = (evs.find((x) => x.id === "md:" + (x.id.split(":")[1] ?? ""))?.id.split(":")[1]) ?? null;
  const ad = (evs.find((x) => x.id.startsWith("ad:"))?.id.split(":")[1]) ?? null;
  const transits = evs.filter((x) => x.kind === "transit" && /^t:\w+$/.test(x.id)).map((e) => {
    const p = cap(e.id.replace("t:", "")) as Planet;
    const h = ord((e.ref.match(/(1[0-2]|[1-9])(?:st|nd|rd|th) from Lagna/) ?? [""])[0]);
    return { id: e.id, planet: p, house: h };
  }).filter((t) => t.house);
  const ids = new Set<string>(evs.map((e) => e.id));
  for (let h = 1; h <= 12; h++) ids.add(`tm:h${h}`);
  const refs: Record<string, string> = Object.fromEntries(evs.map((e) => [e.id, e.ref]));
  return {
    lagna_sign: lagna, moon_sign: canonicalSign(n.moon_sign) ?? canonicalSign(planets.Moon?.sign), exact, planets, houses, yogas,
    time: { md: md ? cap(md) as Planet : null, ad: ad ? cap(ad) as Planet : null, md_id: md ? `md:${md}` : null, ad_id: ad ? `ad:${ad}` : null, transits },
    ids, refs,
  };
}

/** Strongest features first (code-scored, never shown): yoga 4, dignity extremes 3, angle 2, ... */
export type Signature = { planet: Planet; score: number; basis: string[]; facts: string[] };
export function signatures(c: Cards, max = 6): Signature[] {
  const lagnaLord = c.lagna_sign ? SIGN_LORD[c.lagna_sign] : null;
  const moonLord = c.moon_sign ? SIGN_LORD[c.moon_sign] : null;
  const out: Signature[] = [];
  for (const p of Object.values(c.planets)) {
    let s = 0;
    const basis = [p.id];
    const facts = [`${p.planet} in ${p.sign}, house ${p.house}${p.dignity ? `, ${p.dignity}` : ""}${p.rules.length ? `, rules houses ${p.rules.join(" & ")}` : ""}${p.with.length ? `, together with ${p.with.join(" & ")}` : ""}${p.aspected_by.length ? `, watched by ${p.aspected_by.join(" & ")}` : ""}. Meaning: ${p.hint}`];
    if (p.dignity === "exalted" || p.dignity === "own" || p.dignity === "debilitated") s += 3;
    if ([1, 4, 7, 10].includes(p.house)) s += 2;
    if (p.planet === lagnaLord) s += 2;
    if (p.planet === "Moon" || p.planet === moonLord) s += 1.5;
    if (p.with.length) s += 2;
    s += Math.min(2, p.aspected_by.length);
    if (c.time.md === p.planet || c.time.ad === p.planet) { s += 2; basis.push(c.time.md === p.planet ? c.time.md_id! : c.time.ad_id!); }
    for (const y of c.yogas) if (y.planets.includes(p.planet)) { s += 4; basis.push(y.id); facts.push(`Special combination: ${y.hint}`); }
    for (const w of p.with) {
      const cid = [`c:${p.planet.toLowerCase()}-${w.toLowerCase()}`, `c:${w.toLowerCase()}-${p.planet.toLowerCase()}`].find((x) => c.ids.has(x));
      if (cid) basis.push(cid);
    }
    if (p.d9) { s += 1; basis.push(`d9:${p.planet.toLowerCase()}`); facts.push(`Grows stronger with age (${p.d9}).`); }
    out.push({ planet: p.planet, score: s, basis: [...new Set(basis)].filter((b) => c.ids.has(b)), facts });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, max);
}

// ------------------------------------------------------------------ plain words (en / te / hi)
export const FORCE: Record<Planet, { en: string; te: string; hi: string; icon: string }> = {
  Sun: { en: "Self-respect", te: "ఆత్మగౌరవం", hi: "आत्मसम्मान", icon: "☀️" },
  Moon: { en: "Heart and mind", te: "మనసు", hi: "मन", icon: "🌙" },
  Mars: { en: "Drive", te: "దూకుడు", hi: "जोश", icon: "⚔️" },
  Mercury: { en: "Sharp mind", te: "బుర్ర, మాట", hi: "तेज़ दिमाग़", icon: "💡" },
  Jupiter: { en: "Wisdom and luck", te: "తెలివి, అదృష్టం", hi: "समझ और भाग्य", icon: "🧭" },
  Venus: { en: "Love and pleasures", te: "ప్రేమ, సరదాలు", hi: "प्रेम और सुख", icon: "💞" },
  Saturn: { en: "Patience and grit", te: "ఓర్పు, కష్టం", hi: "धैर्य और मेहनत", icon: "⛰️" },
  Rahu: { en: "Big hungers", te: "పెద్ద ఆశలు", hi: "बड़ी चाहतें", icon: "🌌" },
  Ketu: { en: "Letting go", te: "వదిలేసే గుణం", hi: "छोड़ देने का गुण", icon: "🍃" },
};
const DIG_WORD: Record<string, { en: string; te: string; hi: string }> = {
  exalted: { en: "at its strongest", te: "చాలా బలంగా", hi: "सबसे मज़बूत" },
  own: { en: "at home and strong", te: "సొంతింట్లోలా బలంగా", hi: "अपने घर जैसा मज़बूत" },
  friendly: { en: "comfortably", te: "హాయిగా", hi: "आराम से" },
  enemy: { en: "a little uneasily", te: "కాస్త ఇబ్బందిగా", hi: "थोड़ा असहज" },
  debilitated: { en: "weak at first, so it grows with effort", te: "మొదట్లో బలహీనంగా, కష్టపడితేనే పెరుగుతుంది", hi: "शुरू में कमज़ोर, मेहनत से बढ़ता है" },
};
const WHY_DIG: Record<string, { en: string; te: string }> = {
  exalted: { en: "is at its best", te: "చాలా బలంగా పనిచేస్తుంది" },
  own: { en: "feels at home", te: "సొంతింట్లోలా హాయిగా పనిచేస్తుంది" },
  friendly: { en: "feels comfortable", te: "హాయిగా పనిచేస్తుంది" },
  enemy: { en: "feels a bit uneasy", te: "కాస్త ఇబ్బందిగా పనిచేస్తుంది" },
  debilitated: { en: "starts weak but grows with effort", te: "మొదట బలహీనంగా ఉంటుంది, కష్టపడితే పెరుగుతుంది" },
};
const area = (h: number, L: ReadingLocale) => TOPICS.find((t) => t.house === h)?.[L] ?? "";
const q = (s: string, L: ReadingLocale) => (L === "en" ? `"${s}"` : `“${s}”`);

// ---- MUH-25 plain "why" lines: varied, no quoted area labels, no planet nicknames repeated, no semicolons.
const AREA_IN = (h: number, L: "en" | "te") => AREA_SHORT[h - 1]?.[L] ?? "";
/** What a planet looks like in a person (two plain variants each). */
const QUAL: Record<Planet, { en: string[]; te: string[] }> = {
  Sun: { en: ["your need to be respected", "your wish to lead"], te: ["మీ ఆత్మగౌరవం", "ముందుండి నడిపించాలనే మీ తపన"] },
  Moon: { en: ["your inner mood", "the way your mood moves"], te: ["మీ మనసు", "మీ మనసులోని మాట"] },
  Mars: { en: ["your quick, fiery side", "your urge to act fast"], te: ["మీ దూకుడు", "మీ ఉత్సాహం"] },
  Mercury: { en: ["your quick thinking", "your way with words"], te: ["మీ చురుకైన ఆలోచన", "మీ మాటకారితనం"] },
  Jupiter: { en: ["your good sense", "your trust in good advice"], te: ["మీ మంచి ఆలోచన", "పెద్దల మాట మీద మీ నమ్మకం"] },
  Venus: { en: ["your love of comfort and beauty", "your warmth with people you love"], te: ["సౌకర్యం, అందం మీద మీ ఇష్టం", "నచ్చినవాళ్లతో మీ మెత్తదనం"] },
  Saturn: { en: ["your patience", "your habit of slow, solid work"], te: ["మీ ఓర్పు", "మీ నిలకడ"] },
  Rahu: { en: ["your big ambition", "your pull toward the new and unusual"], te: ["మీ పెద్ద ఆశ", "కొత్త దారుల మీద మీ ఆసక్తి"] },
  Ketu: { en: ["your habit of letting go", "your inward, private side"], te: ["వదిలేసే మీ గుణం", "మీ లోపలి ధ్యాస"] },
};
const DIG_SAY: Record<string, { en: string[]; te: string[] }> = {
  exalted: { en: ["It works at full strength there.", "That is where it does its best work."], te: ["అక్కడ ఇది పూర్తి బలంతో పనిచేస్తుంది.", "అక్కడే ఇది బాగా కలిసొస్తుంది."] },
  own: { en: ["It feels at home there, and its results last.", "It is sure of itself there."], te: ["అక్కడ ఇది సొంతింట్లోలా హాయిగా ఉంటుంది, ఫలితం నిలుస్తుంది.", "అక్కడ దీనికి పూర్తి నమ్మకం ఉంటుంది."] },
  friendly: { en: ["It sits comfortably there.", "Things there come to you fairly easily."], te: ["అక్కడ ఇది హాయిగా పనిచేస్తుంది.", "అక్కడి విషయాలు మీకు సులువుగానే కలిసొస్తాయి."] },
  enemy: { en: ["It feels a little uneasy there, so results take more work.", "That part of life asks for extra patience from you."], te: ["అక్కడ ఇది కాస్త ఇబ్బందిగా ఉంటుంది, అందుకే ఫలితానికి ఎక్కువ కష్టం కావాలి.", "ఆ విషయాల్లో మీకు కొంచెం ఎక్కువ ఓపిక కావాలి."] },
  debilitated: { en: ["It starts weak there and grows with practice.", "Results there come slowly, after real effort."], te: ["అక్కడ ఇది బలహీనంగా మొదలై, సాధనతో పెరుగుతుంది.", "అక్కడ ఫలితం నెమ్మదిగా, గట్టి కష్టం తర్వాతే వస్తుంది."] },
  "": { en: ["You notice it there more than anywhere else.", "That is where people see it in you."], te: ["మిగతా చోట్ల కంటే అక్కడే ఇది ఎక్కువ కనిపిస్తుంది.", "జనం మీలో దీన్ని ఎక్కువగా అక్కడే గమనిస్తారు."] },
};
const cap1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** One plain line per basis id, for the why sheet. Never names a planet, sign, star or house. `salt` varies the wording per card. */
export function whyLine(id: string, c: Cards, L: ReadingLocale, salt = ""): string | null {
  if (L === "hi") return whyLineHi(id, c);
  const V = L === "te" ? "te" : "en";
  const k = `${id}|${salt}`;
  const Q = (p: string, n = 0) => { const q = QUAL[cap(p) as Planet]; return q ? q[V][(hashS(k) + n) % 2] : ""; };
  let m: RegExpMatchArray | null;
  if ((m = id.match(/^p:(\w+)$/))) {
    const p = c.planets[cap(m[1])];
    if (!p) return null;
    const q = Q(m[1]), a = AREA_IN(p.house, V), d = pickS(DIG_SAY[p.dignity ?? ""]?.[V] ?? DIG_SAY[""][V], k);
    return V === "te"
      ? pickS([`${cap1(q)} ఎక్కువగా ${a} విషయాల్లో కనిపిస్తుంది. ${d}`, `${a} విషయాల్లో ${q} బాగా బయటపడుతుంది. ${d}`], k + "f")
      : pickS([`${cap1(q)} shows up most around ${a}. ${d}`, `You see ${q} most clearly in ${a}. ${d}`, `${cap1(q)} comes through in ${a}. ${d}`], k + "f");
  }
  if ((m = id.match(/^h(\d+)$/))) {
    const h = c.houses[Number(m[1]) - 1];
    if (!h?.lord_house) return null;
    const a1 = AREA_IN(h.house, V), a2 = AREA_IN(h.lord_house, V);
    if (h.lord_house === h.house) return V === "te"
      ? pickS([`${a1} విషయాలు మీ జీవితంలో బలంగా ముందుకు వస్తాయి. వాటిని నడిపే బలం అక్కడే ఉంది.`, `${a1} విషయాలు మీకు ఎప్పుడూ ముఖ్యమే. వాటి బలం వాటి దగ్గరే ఉంది.`], k)
      : pickS([`${cap1(a1)} stays strongly in focus for you. What drives it sits right there.`, `${cap1(a1)} looks after itself in your life. That is why it rarely slips off your radar.`], k);
    return V === "te"
      ? pickS([`${a1} విషయాలు ${a2} విషయాల మీద ఆధారపడి ఉంటాయి. ఒకదాంట్లో మార్పు వస్తే రెండోదాంట్లోనూ కనిపిస్తుంది.`, `${a1} విషయాలు, ${a2} విషయాలు మీకు రెండూ కలిసే నడుస్తాయి. ఒకటి బాగుంటే రెండోది కూడా బాగుంటుంది.`, `${a1} విషయాల్లో ఏం జరిగినా దాని ప్రభావం ${a2} విషయాల మీద పడుతుంది. రెండూ కలిసే కదులుతాయి.`], k)
      : pickS([`What happens in ${a1} often depends on ${a2}. A change in one usually shows in the other.`, `${cap1(a1)} and ${a2} move together for you. Good news in one lifts the other.`, `For you, ${a1} runs through ${a2}. When one shifts, the other follows.`], k);
  }
  if ((m = id.match(/^c:(\w+)-(\w+)$/))) {
    const h = c.planets[cap(m[1])]?.house ?? 0, a = AREA_IN(h, V);
    return V === "te"
      ? pickS([`${Q(m[1])}, ${Q(m[2], 1)} ఒకే చోట కలిసి పనిచేస్తాయి. ఇది ఎక్కువగా ${a} విషయాల్లో కనిపిస్తుంది.`, `${a} విషయాల్లో ${Q(m[1])}, ${Q(m[2], 1)} జతకడతాయి. రెండూ ఒకదాన్నొకటి పెంచుతాయి.`], k)
      : pickS([`${cap1(Q(m[1]))} and ${Q(m[2], 1)} team up in you. It shows most around ${a}.`, `Around ${a}, ${Q(m[1])} and ${Q(m[2], 1)} work as one. Each makes the other stronger.`], k);
  }
  if ((m = id.match(/^a:(\w+)>(\d+)$/))) {
    const a = AREA_IN(Number(m[2]), V);
    return V === "te"
      ? pickS([`${cap1(Q(m[1]))} ${a} విషయాలను ఓ కంట కనిపెడుతూ ఉంటుంది. అందుకే అక్కడ మీకు అదనపు ఊపు వస్తుంది.`, `${a} విషయాల మీద ${Q(m[1])} ప్రభావం ఉంటుంది. అక్కడ విషయాలు ఎక్కువ కాలం ఆగి ఉండవు.`], k)
      : pickS([`${cap1(Q(m[1]))} keeps an eye on ${a}. That gives things there an extra push.`, `${cap1(a)} feels the pull of ${Q(m[1])}. Things there rarely stay still for long.`], k);
  }
  if ((m = id.match(/^y:(\w+)(?::(\w+))?$/))) {
    const y = YOGA[m[1]];
    return y ? y.gloss[V] : (V === "te" ? "ఇది మీలో ఒక ప్రత్యేక బలం. అవసరమైనప్పుడు ఇది బయటపడుతుంది." : "This is a special strength of yours. It shows up when the moment calls for it.");
  }
  if ((m = id.match(/^d9:(\w+)$/))) return V === "te" ? `వయసు పెరిగే కొద్దీ ${Q(m[1])} ఇంకా గట్టిపడుతుంది. తర్వాతి ఏళ్లలో దీని మీద ఎక్కువ ఆధారపడతారు.` : `With age, ${Q(m[1])} grows stronger. You lean on it more in later years.`;
  if (id === "lagna") {
    const lord = c.lagna_sign ? SIGN_LORD[c.lagna_sign] : null;
    if (!lord) return null;
    return V === "te" ? `మీరు బయటికి కనిపించే తీరులో ${Q(lord)} ముందుగా తెలుస్తుంది. కొత్తవాళ్లు మొదట గమనించేది అదే.` : `${cap1(Q(lord))} is the first thing people pick up from you. New people notice it right away.`;
  }
  if ((m = id.match(/^(md|ad):(\w+)$/))) {
    return V === "te"
      ? (m[1] === "md" ? `ఈ ఏళ్లలో ${Q(m[2])} ముందుకు వస్తుంది. అందుకే ఇదే మళ్లీ మళ్లీ కనిపిస్తుంది.` : `ఈ కొన్ని నెలలు ${Q(m[2])} ఎక్కువ కనిపిస్తుంది. దాని రంగు ఇప్పుడు స్పష్టంగా తెలుస్తుంది.`)
      : (m[1] === "md" ? `These years bring ${Q(m[2])} to the front. That is why it keeps coming up.` : `These months put ${Q(m[2])} in the spotlight. You feel it most right now.`);
  }
  if ((m = id.match(/^t:(\w+)$/))) {
    const t = c.time.transits.find((x) => x.id === id);
    if (!t) return null;
    const a = AREA_IN(t.house, V);
    return V === "te" ? `ఇప్పుడు ${a} విషయాల్లో కదలిక ఎక్కువగా ఉంది. ఈ కాలంలో అక్కడ ${Q(m[1])} బాగా తెలుస్తుంది.` : `Right now ${a} is busier than usual. ${cap1(Q(m[1]))} shows there for a while.`;
  }
  if ((m = id.match(/^tm:h(\d+)$/))) {
    const a = AREA_IN(Number(m[1]), V);
    return V === "te" ? `ఈరోజు మనసు ${a} విషయాల వైపు లాగుతుంది. అందుకే అదే ముందుగా గుర్తొస్తుంది.` : `Today your mind leans toward ${a}. That is why it comes up first.`;
  }
  return null;
}
const hashS = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
const pickS = <T>(xs: T[], key: string) => xs[hashS(key) % xs.length];

/** Hindi why lines (unchanged). */
/** One plain sentence per basis id, for the why sheet. Never names a planet, sign, star or house. */
function whyLineHi(id: string, c: Cards): string | null {
  const L = "hi" as ReadingLocale;
  const F = (p: string) => FORCE[cap(p) as Planet]?.[L] ?? "";
  let m: RegExpMatchArray | null;
  if ((m = id.match(/^p:(\w+)$/))) {
    const p = c.planets[cap(m[1])];
    if (!p) return null;
    const d = p.dignity && DIG_WORD[p.dignity] ? DIG_WORD[p.dignity][L] : "";
    const dw = p.dignity ? WHY_DIG[p.dignity]?.[L as "en" | "te"] : undefined;
    if (L === "te") return `ఇది మీ ${F(m[1])} నుంచి వస్తుంది. ${q(area(p.house, L), L)} విషయాల్లో ఇది ${dw ?? "ఎక్కువ కనిపిస్తుంది"}.`;
    if (L === "hi") return `आपकी ${F(m[1])} की ताक़त ${q(area(p.house, L), L)} वाले हिस्से में ${d ? d + " " : ""}है।`;
    return `This comes from your ${F(m[1]).toLowerCase()}. You see it most in your ${q(area(p.house, L), L)} area${dw ? `, where it ${dw}` : ""}.`;
  }
  if ((m = id.match(/^h(\d+)$/))) {
    const h = c.houses[Number(m[1]) - 1];
    if (!h?.lord_house) return null;
    if (h.lord_house === h.house) {
      // The ruler sits in its own area: never say the area is "tied to" itself.
      if (L === "te") return `మీ ${q(area(h.house, L), L)} భాగాన్ని నడిపే గ్రహం అక్కడే ఉంది. అందుకే ఈ విషయాలు మీ జీవితంలో బాగా ముందుకు వస్తాయి.`;
      if (L === "hi") return `आपके ${q(area(h.house, L), L)} को चलाने वाला ग्रह वहीं बैठा है।`;
      return `The planet that rules your ${q(area(h.house, L), L)} area sits right inside it. That is why this area stays strongly in focus.`;
    }
    if (L === "te") return `మీ ${q(area(h.house, L), L)} విషయాలు ${q(area(h.lord_house, L), L)} భాగంతో ముడిపడి ఉన్నాయి. ఒకటి కదిలితే రెండోది కూడా కదులుతుంది.`;
    if (L === "hi") return `आपके ${q(area(h.house, L), L)} की बातें ${q(area(h.lord_house, L), L)} से जुड़ी हैं।`;
    return `Your ${q(area(h.house, L), L)} side is tied to your ${q(area(h.lord_house, L), L)} area. When one moves, the other usually moves too.`;
  }
  if ((m = id.match(/^c:(\w+)-(\w+)$/))) {
    const h = c.planets[cap(m[1])]?.house ?? 0;
    if (L === "te") return `మీ ${F(m[1])}, ${F(m[2])} ఒకే చోట కలిసి పనిచేస్తాయి. ఇది ఎక్కువగా ${q(area(h, L), L)} విషయాల్లో కనిపిస్తుంది.`;
    if (L === "hi") return `आपकी ${F(m[1])} और ${F(m[2])} ${q(area(h, L), L)} में साथ काम करती हैं।`;
    return `Your ${F(m[1]).toLowerCase()} and ${F(m[2]).toLowerCase()} work as a team. You see it most in your ${q(area(h, L), L)} area.`;
  }
  if ((m = id.match(/^a:(\w+)>(\d+)$/))) {
    const h = Number(m[2]);
    if (L === "te") return `మీ ${F(m[1])} ${q(area(h, L), L)} విషయాలను ఓ కంట కనిపెడుతూ ఉంటుంది. అందుకే ఆ విషయాల్లో మీకు అదనపు ఊపు వస్తుంది.`;
    if (L === "hi") return `आपकी ${F(m[1])} ${q(area(h, L), L)} पर नज़र रखती है।`;
    return `Your ${q(area(h, L), L)} area gets an extra push from your ${F(m[1]).toLowerCase()}. That is why things there rarely stay still for long.`;
  }
  if ((m = id.match(/^y:(\w+)(?::(\w+))?$/))) {
    const k = m[1];
    const T: Record<string, Record<ReadingLocale, string>> = {
      sasa: { en: "Your patience and grit are unusually strong. They sit right at the centre of who you are.", te: "మీ ఓర్పు, కష్టపడే గుణం చాలా బలంగా ఉన్నాయి. అవి మీ స్వభావంలోనే కలిసిపోయాయి.", hi: "आपका धैर्य और मेहनत आपके स्वभाव में ही बहुत मज़बूत है।" },
      gajakesari: { en: "Your mind has wisdom sitting right beside it. Good sense tends to show up when you need it.", te: "మీ మనసుకు తెలివి, అదృష్టం పక్కనే తోడుగా ఉన్నాయి. అవసరమైనప్పుడు మంచి ఆలోచన తడుతుంది.", hi: "आपके मन के पास ही समझ और भाग्य का साथ है।" },
      budha_aditya: { en: "Your sharp mind and your self-respect sit together. You think best when your name is on the work.", te: "మీ బుర్ర, మీ ఆత్మగౌరవం ఒకే చోట కలిసి ఉన్నాయి. మీ పేరు ఉన్న పనిలో మీ ఆలోచన బాగా పదునెక్కుతుంది.", hi: "आपका तेज़ दिमाग़ और आत्मसम्मान एक साथ हैं।" },
      yogakaraka: { en: `You get special help from your ${F(m[2] ?? "").toLowerCase()}. It opens doors more often than you notice.`, te: `మీ ${F(m[2] ?? "")} మీకు ప్రత్యేకంగా కలిసొస్తుంది. మీరు గమనించకుండానే ఇది దారులు తెరుస్తుంది.`, hi: `आपकी ${F(m[2] ?? "")} आपके लिए ख़ास साथी है।` },
    };
    return T[k]?.[L] ?? (L === "te" ? "ఇది మీలో ఒక ప్రత్యేక బలం. సమయం వచ్చినప్పుడు ఇది బయటపడుతుంది." : L === "hi" ? "यह आपकी ख़ास ताक़त है।" : "This is a special strength of yours. It shows up when the moment calls for it.");
  }
  if ((m = id.match(/^d9:(\w+)$/))) {
    if (L === "te") return `వయసు పెరిగే కొద్దీ మీ ${F(m[1])} ఇంకా గట్టిపడుతుంది. తర్వాతి ఏళ్లలో దీని మీద ఎక్కువ ఆధారపడతారు.`;
    if (L === "hi") return `उम्र के साथ आपकी ${F(m[1])} और मज़बूत होती है।`;
    return `With age, you lean on your ${F(m[1]).toLowerCase()} more and more. It gets stronger in the later years.`;
  }
  if (id === "lagna") {
    const lord = c.lagna_sign ? SIGN_LORD[c.lagna_sign] : null;
    if (!lord) return null;
    if (L === "te") return `మీరు బయటికి కనిపించే తీరును మీ ${F(lord)} నడుపుతుంది. మొదటిసారి కలిసినవాళ్లకు ఇదే ముందు కనిపిస్తుంది.`;
    if (L === "hi") return `आप बाहर कैसे दिखते हैं, यह आपकी ${F(lord)} तय करती है।`;
    return `How you come across is run by your ${F(lord).toLowerCase()}. It is the first thing new people notice.`;
  }
  if ((m = id.match(/^(md|ad):(\w+)$/))) {
    if (L === "te") return m[1] === "md" ? `ఈ ఏళ్లను మీ ${F(m[2])} నడుపుతోంది. అందుకే ఈ ఏళ్లలో అదే ముందుకు వస్తుంది.` : `ఈ కాలంలో ఇప్పటి భాగాన్ని మీ ${F(m[2])} నడుపుతోంది. ఈ కొన్ని నెలలు దాని రంగు ఎక్కువ కనిపిస్తుంది.`;
    if (L === "hi") return `इस दौर को आपकी ${F(m[2])} चला रही है।`;
    return m[1] === "md" ? `This stretch of life is run by your ${F(m[2]).toLowerCase()}. That is why it keeps coming up these years.` : `The current part of it is run by your ${F(m[2]).toLowerCase()}. Its colour shows most in these months.`;
  }
  if ((m = id.match(/^t:(\w+)$/))) {
    const t = c.time.transits.find((x) => x.id === id);
    if (!t) return null;
    if (L === "te") return `ఇప్పుడు ${F(m[1])} మూడ్ మీ ${q(area(t.house, L), L)} విషయాల మీదుగా సాగుతోంది. ఈ కాలంలో అక్కడ కదలిక ఎక్కువ.`;
    if (L === "hi") return `अभी ${F(m[1])} आपके ${q(area(t.house, L), L)} से गुज़र रही है।`;
    return `Right now, a ${F(m[1]).toLowerCase()} mood is passing through your ${q(area(t.house, L), L)} area. Expect more movement there for a while.`;
  }
  if ((m = id.match(/^tm:h(\d+)$/))) {
    const h = Number(m[1]);
    if (L === "te") return `ఈరోజు మనసు మీ ${q(area(h, L), L)} విషయాల వైపు లాగుతుంది. అందుకే ఈ రోజు అదే ముందుకు వస్తుంది.`;
    if (L === "hi") return `आज मन आपके ${q(area(h, L), L)} की ओर खिंचता है।`;
    return `Today your mood leans toward your ${q(area(h, L), L)} area. That is why it comes up first today.`;
  }
  return null;
}

// ------------------------------------------------------------------ Lucky from the chart
const WEEKDAY: Partial<Record<Planet, { en: string; te: string; hi: string }>> = {
  Sun: { en: "Sunday", te: "ఆదివారం", hi: "रविवार" }, Moon: { en: "Monday", te: "సోమవారం", hi: "सोमवार" },
  Mars: { en: "Tuesday", te: "మంగళవారం", hi: "मंगलवार" }, Mercury: { en: "Wednesday", te: "బుధవారం", hi: "बुधवार" },
  Jupiter: { en: "Thursday", te: "గురువారం", hi: "गुरुवार" }, Venus: { en: "Friday", te: "శుక్రవారం", hi: "शुक्रवार" },
  Saturn: { en: "Saturday", te: "శనివారం", hi: "शनिवार" },
};
const COLOUR: Partial<Record<Planet, { en: string; te: string; hi: string; hex: string }>> = {
  Sun: { en: "Gold", te: "బంగారు రంగు", hi: "सुनहरा", hex: "#d4a017" }, Moon: { en: "White", te: "తెలుపు", hi: "सफ़ेद", hex: "#f4f1ea" },
  Mars: { en: "Red", te: "ఎరుపు", hi: "लाल", hex: "#b23a2e" }, Mercury: { en: "Green", te: "ఆకుపచ్చ", hi: "हरा", hex: "#2f7a4a" },
  Jupiter: { en: "Yellow", te: "పసుపు", hi: "पीला", hex: "#e2b33c" }, Venus: { en: "Light pink", te: "లేత గులాబీ", hi: "हल्का गुलाबी", hex: "#efc3c8" },
  Saturn: { en: "Deep blue", te: "ముదురు నీలం", hi: "गहरा नीला", hex: "#23366b" },
};
const NUMBER: Record<Planet, number> = { Sun: 1, Moon: 2, Jupiter: 3, Rahu: 4, Mercury: 5, Venus: 6, Ketu: 7, Saturn: 8, Mars: 9 };
export function luckyFromChart(c: Cards, L: ReadingLocale) {
  const lagnaLord = c.lagna_sign ? SIGN_LORD[c.lagna_sign] : (c.moon_sign ? SIGN_LORD[c.moon_sign] : null);
  const yk = c.yogas.find((y) => y.id.startsWith("y:yogakaraka:"));
  const ally = (yk ? cap(yk.id.split(":")[2]) : null) as Planet | null;
  const ninth = c.houses[8]?.lord ?? null;
  const pick = [lagnaLord, ally && ally !== lagnaLord ? ally : (ninth !== lagnaLord ? ninth : "Jupiter")].filter(Boolean).filter((p) => WEEKDAY[p as Planet]) as Planet[];
  const ps = [...new Set(pick)].slice(0, 2);
  const basis = ["lagna", ...(yk ? [yk.id] : []), ...ps.map((p) => `p:${p.toLowerCase()}`)].filter((b) => c.ids.has(b));
  const why = L === "te" ? `ఈ రోజులు, రంగులు మీలోని ${ps.map((p) => `“${FORCE[p].te}”`).join(", ")} గుణాలకు బలం ఇస్తాయి. ముఖ్యమైన పని ఉంటే ఈ రోజుల్లో మొదలుపెట్టి చూడండి.`
    : L === "hi" ? `आपकी ${ps.map((p) => FORCE[p].hi).join(" और ")} जिन दिनों और रंगों में मज़बूत रहती हैं।`
    : `These days and colours give your ${ps.map((p) => FORCE[p].en.toLowerCase()).join(" and ")} a lift. If you have something big to start, try one of these days.`;
  return {
    days: ps.map((p) => WEEKDAY[p]![L]), colours: ps.map((p) => ({ name: COLOUR[p]![L], hex: COLOUR[p]!.hex })), numbers: ps.map((p) => NUMBER[p]),
    why, basis, planets: ps,
  };
}

// ------------------------------------------------------------------ Moon days (purpose calendar)
export const PURPOSE: Record<number, { icon: string; en: string; te: string; hi: string }> = {
  1: { icon: "🌱", en: "Fresh start", te: "కొత్త మొదలు", hi: "नई शुरुआत" },
  2: { icon: "💰", en: "Money and family", te: "డబ్బు, ఇంటివాళ్లు", hi: "पैसा और परिवार" },
  3: { icon: "📣", en: "Speak up, short trips", te: "మాట, చిన్న ప్రయాణం", hi: "बात और छोटी यात्रा" },
  4: { icon: "🏠", en: "Home", te: "ఇల్లు", hi: "घर" },
  5: { icon: "💞", en: "Love and fun", te: "ప్రేమ, సరదా", hi: "प्यार और मज़ा" },
  6: { icon: "🛠️", en: "Clear tasks, health", te: "పని పూర్తి, ఆరోగ్యం", hi: "काम निपटाना, सेहत" },
  7: { icon: "🤝", en: "Partner and deals", te: "భాగస్వామి, ఒప్పందాలు", hi: "साथी और सौदे" },
  8: { icon: "🔍", en: "Inner accounts", te: "లోపలి లెక్కలు", hi: "भीतर का हिसाब" },
  9: { icon: "🧭", en: "Elders and learning", te: "పెద్దలు, చదువు", hi: "बड़े और पढ़ाई" },
  10: { icon: "🏛️", en: "Work moves", te: "పని మాటలు", hi: "काम की बातें" },
  11: { icon: "🌐", en: "People and gains", te: "పరిచయాలు, లాభం", hi: "लोग और लाभ" },
  12: { icon: "🌙", en: "Rest and let go", te: "విశ్రాంతి", hi: "आराम" },
};
/** Moon house (from the rising sign, else from the natal Moon) for each local date at 06:00 IST. */
export function moonDays(c: Cards, from: string, n: number): { date: string; house: number; from_moon: number }[] {
  const ref = c.lagna_sign ?? c.moon_sign;
  const r = ref ? SIGNS.indexOf(ref) : -1;
  const mo = c.moon_sign ? SIGNS.indexOf(c.moon_sign) : -1;
  if (r < 0 || mo < 0) return [];
  const out = [];
  const d0 = new Date(`${from}T00:30:00Z`);
  for (let i = 0; i < n; i++) {
    const d = new Date(d0.getTime() + i * 86_400_000);
    const s = Math.floor(moonSiderealLongitudeDeg(d) / 30);
    out.push({ date: d.toISOString().slice(0, 10), house: ((s - r + 12) % 12) + 1, from_moon: ((s - mo + 12) % 12) + 1 });
  }
  return out;
}

/** Compact facts for prompts (English, hidden). */
export function houseFacts(c: Cards, h: number): string {
  const hc = c.houses[h - 1];
  const occ = hc.occupants.map((p) => `${p}${c.planets[p]?.dignity ? ` (${c.planets[p].dignity})` : ""}: ${c.planets[p]?.hint ?? ""}`).join("; ");
  const lord = hc.lord ? `${hc.lord} (ruler of this area) sits in house ${hc.lord_house}${hc.lord_dignity ? `, ${hc.lord_dignity}` : ""}: ${PLANET_HOUSE_HINT[hc.lord]?.[(hc.lord_house ?? 1) - 1] ?? ""}` : "";
  const asp = hc.aspected_by.length ? `Watched by ${hc.aspected_by.join(" & ")}.` : "";
  return [occ ? `Planets here: ${occ}.` : "No planets here.", lord, asp].filter(Boolean).join(" ");
}
export function houseBasis(c: Cards, h: number): string[] {
  const hc = c.houses[h - 1];
  return [...new Set([hc.id, ...(hc.lord ? [`p:${hc.lord.toLowerCase()}`] : []), ...hc.occupants.map((p) => `p:${p.toLowerCase()}`), ...hc.aspected_by.map((p) => `a:${p.toLowerCase()}>${h}`)])].filter((x) => c.ids.has(x));
}
