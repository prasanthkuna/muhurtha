/**
 * deep1 facts: the calculated chart, handed to the interpreter as-is with stable ids.
 * Nothing here writes personality prose. Every fact carries how sure it is given the birth details.
 */
import { DateTime } from "luxon";
import { GRAHA_KEYS, siderealLon } from "./grahas.ts";
import {
  type Chart, DASHA_ORDER, dignity, KARAKA_HOUSES, LORD, NAK_EN, natFriend, nth, type P, SIGN_EN, vargaSign, YR,
} from "./vedic_core.ts";
import { avastha, charaKarakas, conjuncts, dashaGeo, karakamsha, pada as arudha, windows as transitWindows } from "./classical.ts";
import { affliction, strengthLite } from "./remedy_engine.ts";
import { vimshottariTree } from "./vimshottari.ts";

export const DAY = 86400000;
export type Certainty = "certain" | "approximate" | "uncertain";
export type Fact = { id: string; kind: string; certainty: Certainty; text: string };
export type Horizon = "past" | "month" | "year" | "chapter" | "calendar";
export type TimeWindow = {
  id: string; horizon: Horizon; s: number; e: number; certainty: Certainty;
  /** Facts that describe this window. */
  facts: string[];
  age: number; ageEnd: number;
};
export type BirthMode = "exact" | "approximate" | "known_star" | "date_only";
export type DatePrecision = "month" | "year" | "stage";
export type DeepFacts = {
  now: number; birth: number; zone: string; age: number;
  mode: BirthMode; dates: DatePrecision; dateShiftDays: number;
  facts: Fact[]; windows: TimeWindow[];
};

export const CATEGORIES = ["self", "work", "money", "relationships", "family", "children", "learning", "travel"] as const;
export type Category = typeof CATEGORIES[number];
export const CATEGORY_HOUSES: Record<Category, { houses: number[]; karakas: P[] }> = {
  self: { houses: [1], karakas: ["Sun", "Moon"] },
  work: { houses: [10, 6], karakas: ["Sun", "Mercury", "Saturn"] },
  money: { houses: [2, 11, 8], karakas: ["Jupiter", "Venus"] },
  relationships: { houses: [7], karakas: ["Venus"] },
  family: { houses: [4, 2], karakas: ["Moon", "Venus"] },
  children: { houses: [5], karakas: ["Jupiter"] },
  learning: { houses: [9, 5, 4], karakas: ["Jupiter", "Mercury"] },
  travel: { houses: [12, 9, 3], karakas: ["Rahu", "Moon"] },
};

const SEVEN: P[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];
const SPAN = 360 / 27;
const norm = (x: number) => ((x % 360) + 360) % 360;
const signOf = (l: number) => Math.floor(norm(l) / 30);
const nakOf = (l: number) => Math.floor(norm(l) / SPAN);
const padaOf = (l: number) => Math.floor((norm(l) % SPAN) / (SPAN / 4)) + 1;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const list = (xs: (string | number)[]) => xs.length ? xs.join(", ") : "none";
const deg = (d: number) => `${Math.floor(d)}°${String(Math.floor((d % 1) * 60)).padStart(2, "0")}'`;

export function isoDay(t: number, zone = "Asia/Kolkata") { return DateTime.fromMillis(t, { zone }).toISODate()!; }
export function ageAt(birth: number, t: number) { return Math.max(0, Math.floor((t - birth) / YR + 1e-9)); }
const stamp = (t: number, zone: string) => isoDay(t, zone).replace(/-/g, "");

/** Dignity inside a divisional chart, by sign only. */
export function vargaDignity(p: P, s: number) {
  if (!SEVEN.includes(p)) return "";
  const d = dignity(p, s * 30 + 0.5);
  return d === "moolatrikona" ? "own" : d;
}

export function birthMode(c: Chart): BirthMode {
  if (c.exact) return "exact";
  const combo = c.resolution?.window?.combo;
  if (combo === "date_window") return "approximate";
  if (combo === "date_star" || combo === "date_window_star") return "known_star";
  if (c.resolution?.state === "astronomical") return "approximate";
  return "date_only";
}

/** Instants across the plausible birth window. Exact charts have just the one. */
export function plausibleInstants(c: Chart): number[] {
  if (c.exact) return [c.birth];
  const r = c.resolution;
  if (r?.state === "astronomical") return [c.birth];
  const zone = r?.zone ?? "Asia/Kolkata";
  const day = DateTime.fromMillis(c.birth, { zone }).startOf("day");
  const iv = r?.window?.intervals?.length ? r.window.intervals : [[0, 1440] as [number, number]];
  const out: number[] = [];
  for (const [a, b] of iv) {
    const lo = day.plus({ minutes: a }).toMillis(), hi = day.plus({ minutes: Math.max(a, b - 1) }).toMillis();
    const n = Math.max(2, Math.min(8, Math.ceil((b - a) / 60)));
    for (let i = 0; i <= n; i++) out.push(lo + (hi - lo) * i / n);
  }
  const naks = r?.plausibleNaks;
  if (!naks?.length) return out;
  const inside = out.filter((t) => naks.includes(nakOf(siderealLon("Moon", new Date(t)))));
  return inside.length ? inside : [c.birth];
}

type SpreadKey = "sign" | "nak" | "pada" | "d9" | "d10" | "dig";
type Spread = Record<SpreadKey, boolean> & { signs: number[]; naks: number[] };
function spreadOf(p: P, ts: number[]): Spread {
  const ls = ts.map((t) => norm(siderealLon(p, new Date(t))));
  const u = <T,>(f: (l: number) => T) => [...new Set(ls.map(f))];
  const signs = u(signOf), naks = u(nakOf);
  return {
    sign: signs.length > 1, nak: naks.length > 1, pada: u((l) => nakOf(l) * 4 + padaOf(l)).length > 1,
    d9: u((l) => vargaSign(l, "D9")).length > 1, d10: u((l) => vargaSign(l, "D10")).length > 1,
    dig: u((l) => dignity(p, l)).length > 1, signs, naks,
  };
}

/** How far the whole dasha timeline can move across the plausible window. */
export function dashaSpread(c: Chart, ts: number[]) {
  if (ts.length < 2) return { sameSequence: true, shift: 0 };
  const base = c.mds[0];
  let lo = 0, hi = 0, same = true;
  for (const t of ts) {
    const l = norm(siderealLon("Moon", new Date(t)));
    if (nakOf(l) !== c.moonNak) { same = false; continue; }
    const m = vimshottariTree(t, l, t + YR, 1)[0];
    const d = m.s - base.s;
    lo = Math.min(lo, d); hi = Math.max(hi, d);
  }
  return { sameSequence: same, shift: hi - lo };
}

type Stay = { sign: number; s: number; e: number; openS?: boolean; openE?: boolean };
const transitSign = (p: P, t: number) => signOf(siderealLon(p, new Date(t)));

/** Walks outward from a search edge to the real sign change. Null when none is found nearby. */
export function ingressBeyond(p: P, t: number, dir: 1 | -1, stepDays: number, maxDays: number, sign = transitSign(p, t)): number | null {
  if (transitSign(p, t) !== sign) return t;
  let a = t;
  for (let k = stepDays; k <= maxDays; k += stepDays) {
    let b = t + dir * k * DAY;
    if (transitSign(p, b) !== sign) {
      while (Math.abs(b - a) > 3600000) { const m = (a + b) / 2; if (transitSign(p, m) === sign) a = m; else b = m; }
      return dir > 0 ? b : a;
    }
    a = b;
  }
  return null;
}

/** Replaces search-range edges with the real ingress dates, or flags them as open. */
export function closeEdges(p: P, stays: Stay[], stepDays: number, maxDays: number): Stay[] {
  if (!stays.length) return stays;
  const out = stays.map((x) => ({ ...x }));
  const first = out[0], last = out[out.length - 1];
  // An end that is already an ingress has the next sign at or just after it.
  const s = transitSign(p, first.s - 2 * 3600000) !== first.sign ? first.s : ingressBeyond(p, first.s, -1, stepDays, maxDays, first.sign);
  if (s == null) first.openS = true; else first.s = s;
  const e = transitSign(p, last.e + 2 * 3600000) !== last.sign ? last.e : ingressBeyond(p, last.e, 1, stepDays, maxDays, last.sign);
  if (e == null) last.openE = true; else last.e = e;
  return out;
}

function transitStays(p: P, from: number, to: number, stepDays: number, maxDays: number) {
  const at = (t: number) => transitSign(p, t);
  const out: Stay[] = [];
  let t = from, cur = at(t), s0 = from;
  while (t < to) {
    const t2 = Math.min(to, t + stepDays * DAY), s2 = at(t2);
    if (s2 !== cur) {
      let a = t, b = t2;
      while (b - a > 3600000) { const m = (a + b) / 2; if (at(m) === cur) a = m; else b = m; }
      out.push({ sign: cur, s: s0, e: b }); s0 = b; cur = s2;
    }
    t = t2;
  }
  out.push({ sign: cur, s: s0, e: to });
  return closeEdges(p, out, stepDays, maxDays);
}

/** Traditional aim of each pada. */
export const PADA_AIM = ["dharma", "artha", "kama", "moksha"];

/** Broad life stages used when the dasha timeline cannot be pinned down. */
export const LIFE_STAGES = [
  { from: 0, key: "childhood" }, { from: 12, key: "teens" }, { from: 18, key: "early_adult" }, { from: 25, key: "settling" },
  { from: 35, key: "middle" }, { from: 50, key: "later_middle" }, { from: 65, key: "later" },
] as const;
export type LifeStage = typeof LIFE_STAGES[number]["key"];
export function lifeStage(age: number): LifeStage {
  let k: LifeStage = "childhood";
  for (const s of LIFE_STAGES) if (age >= s.from) k = s.key;
  return k;
}
export const STAGE_EN: Record<LifeStage, string> = {
  childhood: "childhood", teens: "the teenage years", early_adult: "early adulthood", settling: "the settling-down years",
  middle: "the middle years", later_middle: "the later middle years", later: "later life",
};

const FUNC: Record<string, string> = {
  lagna: "functional benefic (Lagna lord)", yogakaraka: "Yogakaraka (rules a kendra and a trikona)", trikona: "functional benefic (trikona lord)",
  trishadaya: "functional malefic (rules 3/6/11)", eighth: "functional malefic (8th lord)", eighth_exempt: "8th lord, exempt",
  kendra_benefic: "neutral (kendradhipati)", kendra_malefic: "helpful (malefic owning a kendra)", neutral: "neutral", node: "acts for its dispositor",
};
const YOGA_RULE: Record<string, string> = {
  gajakesari: "good name, sound counsel, protection in difficulty",
  budha_aditya: "intellect joined with self-expression, skill with words and ideas",
  chandra_mangala: "enterprise, earning through one's own effort, strong feelings",
  mahapurusha: "one of the five great-person yogas: that planet's qualities mark the whole personality",
  "mahapurusha:Mars": "Ruchaka: courage, physical drive, command in a crisis, a quick temper when crossed",
  "mahapurusha:Mercury": "Bhadra: quick wit, persuasive speech, skill in trade, learning and negotiation",
  "mahapurusha:Jupiter": "Hamsa: respected counsel, fairness, learning and a teacher-like standing",
  "mahapurusha:Venus": "Malavya: charm, taste for comfort and beauty, ease in relationships and dealings",
  "mahapurusha:Saturn": "Sasa: endurance, discipline, authority earned slowly, command over groups of workers",
  "vipareeta:6": "Harsha: overcomes rivals, debts and obstacles through persistence",
  "vipareeta:8": "Sarala: resilience through sudden upheaval, gains from research or hidden matters",
  "vipareeta:12": "Vimala: frugality, independence, gains that come through expenses or foreign links",
  yogakaraka: "the single most helpful planet for this Lagna",
  raja: "rise in standing when effort and fortune work together",
  dhana: "wealth-building combination",
  vipareeta: "gains or recovery that come out of difficulty",
  parivartana: "the two houses act as one",
  neecha_bhanga: "an early weakness that is lifted and can turn into strength later",
  kemadruma: "feeling one has to stand on one's own",
};

/** Named weaknesses and the cancelling or spoiling conditions actually checked for one yoga. */
export function yogaQuality(c: Chart, y: Chart["yogas"][number], d9Varies: (p: P) => boolean = () => false) {
  const base = y.key.split(":")[0];
  const weak: string[] = [];
  const checked: string[] = [];
  const found: string[] = [];
  const check = (name: string, hit: string | false) => { checked.push(name); if (hit) found.push(hit); };
  const KENDRA = [1, 4, 7, 10];
  const withP = (p: P) => GRAHA_KEYS.filter((q) => q !== p && c.planets[q].sign === c.planets[p].sign);
  for (const p of y.planets) {
    const x = c.planets[p];
    if (x.dignity === "debilitated" && !x.neechaBhanga.length) weak.push(`${p} debilitated`);
    if (x.combust) weak.push(`${p} combust`);
    if (x.dignity === "enemy") weak.push(`${p} in enemy sign`);
    if (x.d9Dig === "debilitated" && !d9Varies(p)) weak.push(`${p} debilitated in D9`);
    if (c.exact && [6, 8, 12].includes(x.house) && base !== "vipareeta") weak.push(`${p} in dusthana H${x.house}`);
  }
  const [a, b] = y.planets;
  if (base === "gajakesari") {
    const j = c.planets.Jupiter;
    check("Jupiter debilitated, combust or in an enemy sign", (j.dignity === "debilitated" && !j.neechaBhanga.length) || j.combust || j.dignity === "enemy" ? "Jupiter's poor condition weakens Gajakesari" : false);
  } else if (base === "mahapurusha") {
    const lum = withP(a).filter((q) => q === "Sun" || q === "Moon");
    check("joined by the Sun or Moon", lum.length ? `${a} joined by ${lum.join(" and ")}` : false);
  } else if (base === "raja" || base === "dhana") {
    const bad = y.planets.filter((p) => c.planets[p].rules.some((h) => h === 8 || h === 6 || h === 12) && !c.planets[p].rules.includes(1));
    check("a participant also ruling 6, 8 or 12", bad.length ? `${bad.join(" and ")} also rule${bad.length > 1 ? "" : "s"} a dusthana` : false);
  } else if (base === "vipareeta") {
    const spoil = withP(a).filter((q) => SEVEN.includes(q) && c.planets[q].rules.some((h) => [1, 4, 5, 7, 9, 10].includes(h)) && !c.planets[q].rules.some((h) => [6, 8, 12].includes(h)));
    check("joined by a kendra or trikona lord", spoil.length ? `${a} joined by ${spoil.join(" and ")}` : false);
  } else if (base === "parivartana" && b) {
    const hs = [c.planets[a].house, c.planets[b].house];
    check("exchange involving 6, 8 or 12", hs.some((h) => [6, 8, 12].includes(h)) ? "Dainya exchange involving a dusthana" : false);
  } else if (base === "kemadruma") {
    const m = c.planets.Moon;
    check("a planet in a kendra from the Moon", false);
    check("Jupiter aspecting the Moon", m.aspectedBy.includes("Jupiter") ? "Jupiter aspects the Moon" : false);
    if (c.exact) {
      const lk = SEVEN.filter((q) => q !== "Moon" && KENDRA.includes(c.planets[q].house));
      check("planets in a kendra from the Lagna", lk.length ? `${lk.join(", ")} in a kendra from the Lagna` : false);
      check("Moon in a kendra from the Lagna", KENDRA.includes(m.house) ? "Moon in a kendra from the Lagna" : false);
    }
  }
  const all = [...new Set([...weak, ...found.filter((f) => base !== "gajakesari")])];
  const support = y.planets.filter((p) => ["exalted", "own", "moolatrikona"].includes(c.planets[p].dignity) || (!d9Varies(p) && (c.planets[p].vargottama || ["exalted", "own"].includes(c.planets[p].d9Dig))));
  const cancelled = base === "kemadruma" && found.length > 0;
  const grade = cancelled ? "largely cancelled" : all.length >= 2 ? "partly supported" : all.length ? "qualified" : support.length ? "strong" : "present";
  let note: string;
  if (base === "neecha_bhanga") note = "This yoga is itself the cancellation of a debility.";
  else if (checked.length) note = `Checked conditions: ${checked.join("; ")}. ${found.length ? `Found: ${found.join("; ")}.` : "None of these applies."}`;
  else note = "No separate cancellation rule was checked; judge by the weaknesses listed.";
  return { grade, weak: all, checked: note };
}

export function buildFacts(c: Chart, now: number): DeepFacts {
  const zone = c.resolution?.zone ?? "Asia/Kolkata";
  const mode = birthMode(c);
  const ts = plausibleInstants(c);
  const sp = Object.fromEntries(GRAHA_KEYS.map((p) => [p, ts.length > 1 ? spreadOf(p, ts) : null])) as Record<P, Spread | null>;
  const varies = (p: P, k: SpreadKey) => !!sp[p]?.[k];
  const moonVaries = varies("Moon", "sign") || (c.resolution?.plausibleSigns.length ?? 1) > 1;
  const houseC: Certainty = c.exact ? "certain" : moonVaries ? "uncertain" : "approximate";
  const facts: Fact[] = [];
  const seen = new Set<string>();
  const add = (id: string, kind: string, certainty: Certainty, text: string) => {
    if (!seen.has(id)) { seen.add(id); facts.push({ id, kind, certainty, text }); }
    return id;
  };
  const day = (t: number) => isoDay(t, zone);
  const H = (h: number) => c.exact ? `H${h}` : `M${h}`;

  if (c.exact) {
    const ll = c.lagna * 30 + c.lagnaDeg;
    add("lagna", "lagna", "certain", `Lagna ${SIGN_EN[c.lagna]} ${deg(c.lagnaDeg)}, ${NAK_EN[nakOf(ll)]} pada ${padaOf(ll)} (${PADA_AIM[padaOf(ll) - 1]} pada, star lord ${DASHA_ORDER[nakOf(ll) % 9]}). Lagna lord ${c.lords[1]} in H${c.planets[c.lords[1]].house}. D9 Lagna ${SIGN_EN[vargaSign(ll, "D9")]} (lord ${LORD[vargaSign(ll, "D9")]}), D10 Lagna ${SIGN_EN[vargaSign(ll, "D10")]} (lord ${LORD[vargaSign(ll, "D10")]}).`);
  } else {
    const signs = c.resolution?.plausibleSigns ?? sp.Moon?.signs ?? [c.moonSign];
    const naks = c.resolution?.plausibleNaks ?? sp.Moon?.naks ?? [c.moonNak];
    add("moon_ref", "lagna", houseC, `No exact birth time, so no Lagna. Houses are counted from the Moon (M1..M12). Moon sign ${signs.map((s) => SIGN_EN[s]).join(" or ")}; Moon star ${naks.map((n) => NAK_EN[n]).join(" or ")}.`);
  }

  for (const p of GRAHA_KEYS) {
    const x = c.planets[p];
    const k = p.toLowerCase();
    const av = avastha(c, p);
    const st = strengthLite(c, p);
    const band = st >= 2 ? "strong" : st >= 0.5 ? "fairly strong" : st > -0.5 ? "middling" : st > -2 ? "weak" : "very weak";
    const s = sp[p];
    const signTxt = s?.sign ? `${s.signs.map((q) => SIGN_EN[q]).join(" or ")} (changes within the birth window)` : SIGN_EN[x.sign];
    const degTxt = ts.length < 2 ? ` ${deg(x.deg)}` : p === "Moon" || s?.sign ? "" : ` about ${Math.round(x.deg)}°`;
    add(`${k}.place`, "placement", varies(p, "sign") ? "uncertain" : "certain",
      `${p} in ${signTxt}${degTxt}${x.retro && p !== "Rahu" && p !== "Ketu" ? ", retrograde" : ""}${x.combust ? ", combust" : ""}${x.edge && c.exact ? `, at the ${x.edge} edge of the sign` : ""}. Sign lord ${x.dispositor}. With: ${list(conjuncts(c, p))}.`);
    add(`${k}.house`, "house", varies(p, "sign") ? "uncertain" : houseC,
      `${p} in ${H(x.house)}${c.exact ? `, ${x.fromMoon} from Moon` : ""}. Rules ${list(x.rules.map(H))}. ${c.exact ? `${FUNC[x.funcRule] ?? x.funcRule}.` : "Lordship is from the Moon only; no Lagna functional role."} Aspects ${list(x.aspects.map(H))}. Aspected by ${list(x.aspectedBy)}.`);
    const nakTxt = s?.nak ? s.naks.map((q) => NAK_EN[q]).join(" or ") : `${NAK_EN[x.nak]}${varies(p, "pada") ? " (pada unknown)" : ` pada ${x.pada}, ${PADA_AIM[x.pada - 1]} pada in the ${SIGN_EN[vargaSign(x.lon, "D9")]} navamsa`} (star lord ${x.nakLord} in ${H(c.planets[x.nakLord].house)}, ${c.planets[x.nakLord].dignity || "node"})`;
    add(`${k}.star`, "nakshatra", varies(p, "nak") ? "uncertain" : varies(p, "pada") ? "approximate" : "certain", `${p} nakshatra ${nakTxt}.`);
    if (SEVEN.includes(p)) {
      const aff = affliction(c, p).filter((a) => c.exact || !["dusthana", "sandhi"].includes(a));
      const nb = x.neechaBhanga.length ? ` Debility cancelled (neecha bhanga) by ${x.neechaBhanga.map((q) => q.replace(/_/g, " ").replace(":", " ")).join(", ")}.` : "";
      const sc: Certainty = varies(p, "dig") ? "uncertain" : c.exact ? "certain" : "approximate";
      add(`${k}.strength`, "strength", sc,
        `${p} dignity ${x.dignity}${varies(p, "dig") ? " (varies)" : ""}, overall ${band}. Bindus ${c.bav[p][x.sign]}/8. ${av && c.exact ? `Baladi ${av.baladi}, moods ${list(av.moods)}. ` : ""}Afflictions: ${list(aff)}.${nb}`);
    }
    for (const v of ["D9", "D10"] as const) {
      const key = v === "D9" ? "d9" : "d10";
      const vs = vargaSign(x.lon, v);
      if (varies(p, key)) { add(`${k}.${key}`, key, "uncertain", `${p} ${v} sign changes within the birth window; do not use.`); continue; }
      const vd = vargaDignity(p, vs);
      const vh = c.exact ? `, ${v} house ${nth(vargaSign(c.lagna * 30 + c.lagnaDeg, v), vs)}` : "";
      const vg = v === "D9" && x.vargottama ? ", vargottama" : "";
      const withV = GRAHA_KEYS.filter((q) => q !== p && !varies(q, key) && vargaSign(c.planets[q].lon, v) === vs);
      add(`${k}.${key}`, key, "certain", `${p} in ${v} ${SIGN_EN[vs]}${vd ? ` (${vd})` : ""}${vh}${vg}. ${v} sign lord ${LORD[vs]}. With in ${v}: ${list(withV)}.`);
    }
  }

  for (let h = 1; h <= 12; h++) {
    const sign = (c.lagna + h - 1) % 12, lord = c.lords[h];
    const occ = GRAHA_KEYS.filter((p) => c.planets[p].house === h);
    const asp = GRAHA_KEYS.filter((p) => c.planets[p].aspects.includes(h));
    add(`h${h}`, "house_lord", houseC, `${H(h)} ${SIGN_EN[sign]}: lord ${lord} sits in ${H(c.planets[lord].house)}. Occupants ${list(occ)}. Aspected by ${list(asp)}. Natural significators ${list(KARAKA_HOUSES[h] ?? [])}. SAV ${c.sav[sign]}.`);
  }

  const ck = charaKarakas(c);
  const karakaStable = ts.length < 2 || ts.every((t) => {
    const order = SEVEN.map((p) => [p, norm(siderealLon(p, new Date(t))) % 30] as const).sort((a, b) => b[1] - a[1]).map((q) => q[0]);
    return order[0] === ck.AK && order[1] === ck.AmK && order[6] === ck.DK && order[4] === ck.PK;
  });
  if (karakaStable) {
    const km = karakamsha(c);
    add("karakas", "karaka", c.exact ? "certain" : "approximate", `Jaimini chara karakas: Atmakaraka ${ck.AK}, Amatyakaraka ${ck.AmK}, Darakaraka ${ck.DK}, Putrakaraka ${ck.PK}.${varies(ck.AK, "d9") ? "" : ` Karakamsha ${SIGN_EN[km.sign]}.`}`);
  }
  if (c.exact) {
    const al = arudha(c, 1), ul = arudha(c, 12);
    add("arudha", "arudha", "certain", `Arudha Lagna in H${al.house} (${SIGN_EN[al.sign]}, occupants ${list(al.occupants)}). Upapada in H${ul.house} (${SIGN_EN[ul.sign]}, occupants ${list(ul.occupants)}).`);
  }

  for (const y of c.yogas) {
    const base = y.key.split(":")[0];
    const q = yogaQuality(c, y, (p) => varies(p, "d9"));
    const yc: Certainty = y.planets.some((p) => varies(p, "sign")) || (["gajakesari", "kemadruma", "chandra_mangala"].includes(base) && moonVaries) ? "uncertain" : c.exact ? "certain" : "approximate";
    add(`yoga.${slug(y.key)}`, "yoga", yc, `${y.name} (${q.grade}) via ${y.planets.join(" + ")}: ${y.cond}. Traditional meaning: ${YOGA_RULE[y.key] ?? YOGA_RULE[base] ?? "see condition"}. Weaknesses: ${list(q.weak)}. ${q.checked}`);
  }

  // ---------------------------------------------------------------- timing
  const ds = dashaSpread(c, ts);
  const shiftDays = Math.round(ds.shift / DAY);
  const dates: DatePrecision = ts.length < 2 ? "month" : !ds.sameSequence || shiftDays > 900 ? "stage" : "year";
  const dc: Certainty = dates === "month" ? "certain" : dates === "year" ? "approximate" : "uncertain";
  const stageOf = (t: number) => STAGE_EN[lifeStage(ageAt(c.birth, t))];
  const dlabel = (t: number) => dates === "month" ? day(t) : dates === "year" ? `~${DateTime.fromMillis(t, { zone }).year}` : stageOf(t);
  const ageTxt = (s: number, e: number) => dates === "month" ? `age ${ageAt(c.birth, s)}-${ageAt(c.birth, Math.max(s, e - DAY))}`
    : dates === "year" ? `roughly age ${ageAt(c.birth, s)}-${ageAt(c.birth, Math.max(s, e - DAY))}, may shift by up to ${Math.max(1, Math.ceil(shiftDays / 365))} year(s)`
    : `${stageOf(s)} to ${stageOf(Math.max(s, e - DAY))}`;
  const horizonEnd = now + 6 * YR;
  const ads = c.mds.flatMap((m) => m.ads.map((a) => ({ md: m.lord, ad: a.lord, s: a.s, e: a.e, pds: a.pds })));
  const mdId = (m: { lord: P; s: number }) => `md.${m.lord.toLowerCase()}_${new Date(m.s).getUTCFullYear()}`;
  const adId = (a: { md: P; ad: P; s: number }) => `ad.${a.md.toLowerCase()}_${a.ad.toLowerCase()}_${new Date(a.s).getUTCFullYear()}`;

  // What a period lord switches on: its own natal promise, so timing is read from the birth chart.
  const yogaIds = (p: P) => c.yogas.filter((y) => y.planets.includes(p)).map((y) => `yoga.${slug(y.key)}`);
  const activates = (p: P) => {
    const x = c.planets[p];
    const ys = yogaIds(p);
    return `${p} switches on ${H(x.house)}${x.rules.length ? ` and its ruled ${x.rules.map(H).join(", ")}` : ""}${ys.length ? `; carries ${ys.join(", ")}` : ""}.`;
  };
  for (const m of c.mds) {
    if (m.e <= c.birth || m.s > horizonEnd) continue;
    add(mdId(m), "mahadasha", dc, dates === "stage"
      ? `Mahadasha ${m.lord}, broadly during ${ageTxt(Math.max(m.s, c.birth), m.e)}. Timing is uncertain${ds.sameSequence ? "" : " and the sequence itself may differ"}.`
      : `Mahadasha ${m.lord} ${dlabel(Math.max(m.s, c.birth))} to ${dlabel(m.e)}. ${activates(m.lord)}`);
    if (dates === "stage") continue;
    for (const a0 of m.ads) {
      if (a0.e <= c.birth || a0.s > horizonEnd) continue;
      const g = dashaGeo(c, m.lord, a0.lord);
      add(adId({ md: m.lord, ad: a0.lord, s: a0.s }), "antardasha", dc, `Antardasha ${m.lord}-${a0.lord} ${dlabel(Math.max(a0.s, c.birth))} to ${dlabel(a0.e)} (${ageTxt(Math.max(a0.s, c.birth), a0.e)}). ${a0.lord} is ${g.adHouseFromMd} from ${m.lord} (${g.pair}), natural relation ${natFriend(m.lord, a0.lord)}. ${activates(a0.lord)}`);
    }
  }

  const tIds: { id: string; s: number; e: number; p: P }[] = [];
  const addTransit = (p: P, st: Stay) => {
    const fl = c.exact ? `, H${nth(c.lagna, st.sign)} from Lagna` : "";
    const over = GRAHA_KEYS.filter((q) => c.planets[q].sign === st.sign);
    const bav = c.bav[p] ? `, bindus ${c.bav[p][st.sign]}` : "";
    const id = `t.${p.toLowerCase()}_${stamp(st.s, zone)}`;
    if (seen.has(id)) return;
    add(id, "transit", moonVaries ? "uncertain" : "certain", `Transit ${p} in ${SIGN_EN[st.sign]} ${st.openS ? `from before ${day(st.s)}` : day(st.s)} to ${st.openE ? `after ${day(st.e)}` : day(st.e)}: ${nth(c.moonSign, st.sign)} from natal Moon${fl}${bav}. Over natal ${list(over)}.`);
    tIds.push({ id, s: st.s, e: st.e, p });
  };
  for (const p of ["Jupiter", "Saturn"] as const) {
    const rel = c.stays[p].filter((st) => st.e > c.birth && st.s < horizonEnd);
    const fixed = rel.length ? closeEdges(p, rel, 5, 1200) : [];
    for (const st of fixed) if (st.e - st.s > 20 * DAY) addTransit(p, st);
  }
  for (const st of transitStays("Rahu", now - 12 * YR, horizonEnd, 10, 800)) if (st.e - st.s > 20 * DAY) addTransit("Rahu", st);
  for (const p of ["Sun", "Mars", "Mercury", "Venus"] as P[]) for (const st of transitStays(p, now - 40 * DAY, now + 200 * DAY, 2, 300)) if (st.e > now && st.e - st.s > 3 * DAY) addTransit(p, st);
  const EV: Record<string, string> = { sade_sati: "Sade Sati (Saturn 12th, 1st, 2nd from Moon)", ashtama: "Ashtama Shani (Saturn 8th from Moon)", ardhashtama: "Ardhashtama Shani (Saturn 4th from Moon)", s_return: "Saturn return", j_return: "Jupiter return" };
  for (const ev of c.events) {
    if (ev.e <= c.birth || ev.s > horizonEnd) continue;
    const id = add(`ev.${ev.k}_${new Date(ev.s).getUTCFullYear()}`, "transit_event", moonVaries ? "uncertain" : c.exact ? "certain" : "approximate",
      `${EV[ev.k]} ${day(ev.s)} to ${day(ev.e)}, bindu grade ${ev.grade}${ev.breaks.length ? `, with ${ev.breaks.length} retrograde break(s)` : ""}.`);
    tIds.push({ id, s: ev.s, e: ev.e, p: ev.who });
  }

  const windows: TimeWindow[] = [];
  const overlap = (a: { s: number; e: number }, s: number, e: number) => Math.min(a.e, e) - Math.max(a.s, s);
  const pushWin = (horizon: Horizon, s: number, e: number, certainty: Certainty, extra: string[] = [], fast = false) => {
    const len = e - s;
    const mds = c.mds.filter((m) => overlap(m, s, e) > Math.min(len * 0.2, 30 * DAY)).map(mdId);
    const adl = dates === "stage" ? [] : ads.filter((a) => overlap(a, s, e) > Math.min(len * 0.2, 30 * DAY)).map(adId);
    const long = len > 4 * YR;
    const tr = tIds.filter((t) => {
      if (long) return t.id.startsWith("ev.") || (t.p === "Saturn" && overlap(t, s, e) > 0.6 * YR);
      return (fast || t.p === "Jupiter" || t.p === "Saturn" || t.p === "Rahu") && overlap(t, s, e) > Math.min(len * 0.25, 45 * DAY);
    }).filter((t) => overlap(t, s, e) > 0).map((t) => t.id);
    const id = `${horizon}_${stamp(s, zone)}`;
    if (windows.some((w) => w.id === id)) return;
    windows.push({ id, horizon, s, e, certainty, facts: [...new Set([...extra, ...mds, ...adl, ...tr])].filter((f) => seen.has(f)), age: ageAt(c.birth, s), ageEnd: ageAt(c.birth, Math.max(s, e - DAY)) });
  };

  // Past: actual sub-periods.
  const pastAds = ads.filter((a) => a.e > c.birth && a.s < now);
  if (dates === "stage") {
    const bands = [...LIFE_STAGES.map((x) => x.from), 120];
    const spans: { s: number; e: number }[] = [];
    for (let i = 0; i + 1 < bands.length; i++) {
      const s = c.birth + bands[i] * YR, e = Math.min(c.birth + bands[i + 1] * YR, now);
      if (e <= s) break;
      if (e - s <= 180 * DAY && spans.length) spans[spans.length - 1].e = e; else spans.push({ s, e });
    }
    for (const sp2 of spans) pushWin("past", sp2.s, sp2.e, "uncertain");
  } else {
    const detailFrom = Math.max(c.birth + 12 * YR, now - (dates === "month" ? 16 : 10) * YR);
    const early = pastAds.filter((a) => a.e <= detailFrom);
    const groups: { s: number; e: number; md: P }[] = [];
    for (const a of early) {
      const g = groups[groups.length - 1];
      if (g && g.md === a.md) g.e = a.e; else groups.push({ s: Math.max(a.s, c.birth), e: a.e, md: a.md });
    }
    if (groups.length > 1 && groups[0].e - groups[0].s < 1.5 * YR) { groups[1].s = groups[0].s; groups.shift(); }
    const recent = pastAds.filter((a) => a.e > detailFrom);
    const spans = [...groups.map((g) => ({ s: g.s, e: g.e })), ...recent.map((a) => ({ s: Math.max(a.s, c.birth), e: Math.min(a.e, now) }))];
    // A current sub-period that has only just begun belongs to the future, not the past.
    if (spans.length > 1 && spans[spans.length - 1].e - spans[spans.length - 1].s < 60 * DAY) spans.pop();
    for (const sp2 of spans) if (sp2.e > sp2.s) pushWin("past", sp2.s, sp2.e, dc);
  }

  // Future: coming month, coming year, major chapters.
  const monthEnd = now + 31 * DAY, yearEnd = now + 365 * DAY;
  const pds = ads.flatMap((a) => a.pds.map((q) => ({ md: a.md, ad: a.ad, pd: q.lord, s: q.s, e: q.e }))).filter((q) => q.e > now && q.s < yearEnd);
  const pdId = (q: typeof pds[number]) => add(`pd.${q.ad.toLowerCase()}_${q.pd.toLowerCase()}_${stamp(q.s, zone)}`, "pratyantar", dc, `Pratyantardasha ${q.md}-${q.ad}-${q.pd} ${day(q.s)} to ${day(q.e)}. ${activates(q.pd)}`);
  if (dates === "month") {
    const cut = pds.map((q) => q.s).find((t) => t - now > 7 * DAY && monthEnd - t > 7 * DAY);
    const parts: [number, number][] = cut ? [[now, cut], [cut, monthEnd]] : [[now, monthEnd]];
    for (const [s, e] of parts) pushWin("month", s, e, "certain", pds.filter((q) => overlap(q, s, e) > 3 * DAY).map(pdId), true);
  } else pushWin("month", now, monthEnd, moonVaries ? "uncertain" : "approximate", [], true);

  const cuts = new Set<number>([now, yearEnd]);
  if (dates !== "stage") for (const a of ads) if (a.s > now + 30 * DAY && a.s < yearEnd - 30 * DAY) cuts.add(a.s);
  for (const p of ["Jupiter", "Saturn"] as const) for (const st of c.stays[p]) if (st.s > now + 45 * DAY && st.s < yearEnd - 45 * DAY) cuts.add(st.s);
  const yc = [...cuts].sort((a, b) => a - b).reduce<number[]>((acc, t) => { if (!acc.length || t - acc[acc.length - 1] > 60 * DAY || t === yearEnd) acc.push(t); return acc; }, []);
  if (yc.length > 2 && yc[yc.length - 1] - yc[yc.length - 2] < 45 * DAY) yc.splice(yc.length - 2, 1);
  if (yc.length === 2 && dates === "month") {
    const mid = pds.map((q) => q.s).filter((t) => t > now + 100 * DAY && t < now + 260 * DAY).sort((a, b) => Math.abs(a - (now + 180 * DAY)) - Math.abs(b - (now + 180 * DAY)))[0];
    if (mid) yc.splice(1, 0, mid);
  }
  for (let i = 0; i + 1 < yc.length; i++) {
    const s = yc[i], e = yc[i + 1];
    const tws = transitWindows(c, s, e);
    const extra: string[] = [];
    if (tws.length && !moonVaries) {
      const parts = tws.map((tw) => `${day(tw.s)} to ${day(tw.e)} ${tw.grade}, Jupiter and Saturn both touch ${list(tw.double.map(H))}`);
      extra.push(add(`tw.${stamp(s, zone)}`, "transit_window", c.exact ? "certain" : "approximate", `Transit climate: ${parts.join("; ")}.`));
    }
    if (dates === "month") extra.push(...pds.filter((q) => overlap(q, s, e) > 20 * DAY).map(pdId));
    pushWin("year", s, e, dates === "month" ? "certain" : moonVaries ? "uncertain" : "approximate", extra);
  }

  if (dates === "stage") {
    pushWin("chapter", yearEnd, now + 3 * YR, "uncertain");
    pushWin("chapter", now + 3 * YR, horizonEnd, "uncertain");
  } else {
    const spans: { s: number; e: number }[] = [];
    for (const a of ads.filter((a) => a.e > yearEnd && a.s < horizonEnd)) spans.push({ s: Math.max(a.s, yearEnd), e: Math.min(a.e, horizonEnd) });
    // Short pieces join a neighbour so the chapters stay continuous.
    for (let i = 0; i < spans.length && spans.length > 1;) {
      const sp3 = spans[i];
      if (sp3.e - sp3.s >= 90 * DAY) { i++; continue; }
      if (i === 0) spans[1].s = sp3.s; else spans[i - 1].e = sp3.e;
      spans.splice(i, 1);
    }
    for (const sp3 of spans) pushWin("chapter", sp3.s, sp3.e, dc);
  }

  const calEnd = now + 180 * DAY;
  if (dates === "month") {
    const cc = [now];
    const marks = [...pds.map((q) => q.s), ...tIds.filter((t) => t.p === "Sun" || t.p === "Mars").map((t) => t.s)].filter((t) => t > now && t < calEnd).sort((a, b) => a - b);
    for (const t of marks) if (t - cc[cc.length - 1] >= 14 * DAY && calEnd - t >= 10 * DAY) cc.push(t);
    cc.push(calEnd);
    for (let i = 0; i + 1 < cc.length; i++) pushWin("calendar", cc[i], cc[i + 1], "certain", pds.filter((q) => overlap(q, cc[i], cc[i + 1]) > 3 * DAY).map(pdId), true);
  } else if (!moonVaries) {
    for (const w of transitWindows(c, now, calEnd)) if (w.e - w.s >= 20 * DAY) pushWin("calendar", w.s, w.e, "approximate", [], true);
  }

  for (const cat of CATEGORIES) {
    const { houses, karakas } = CATEGORY_HOUSES[cat];
    const ps = new Set<P>(karakas);
    for (const h of houses) { ps.add(c.lords[h]); for (const p of GRAHA_KEYS) if (c.planets[p].house === h) ps.add(p); }
    if (karakaStable && cat === "work") ps.add(ck.AmK);
    if (karakaStable && cat === "relationships") ps.add(ck.DK);
    if (karakaStable && cat === "children") ps.add(ck.PK);
    const ys = [...new Set([...ps].flatMap(yogaIds))];
    add(`cat.${cat}`, "category", houseC, `${cat}: houses ${houses.map((h) => `h${h}`).join(", ")}; planets ${[...ps].join(", ")}; refine with D9${cat === "work" || cat === "money" ? " and D10" : ""}${ys.length ? `; yogas ${ys.join(", ")}` : ""}.`);
  }

  const used = new Set(windows.flatMap((w) => w.facts));
  const timed = new Set(["transit", "transit_event", "antardasha", "pratyantar"]);
  const kept = facts.filter((f) => !timed.has(f.kind) || used.has(f.id));
  return { now, birth: c.birth, zone, age: ageAt(c.birth, now), mode, dates, dateShiftDays: shiftDays, facts: kept, windows };
}
