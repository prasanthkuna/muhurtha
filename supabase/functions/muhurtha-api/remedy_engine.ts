/**
 * V2 Vedic Remedy Engine (pure Parashari rules, no I/O, no model calls).
 * Strengthening remedies (stone, metal, colour) go ONLY to planets that pass strengthenEligible(): a functional benefic
 * for the lagna that rules no dusthana (6/8/12), is not a maraka (2nd/7th lord) or the badhaka lord, is not Rahu/Ketu,
 * and the birth time is exact. Audit P1: no exception, the lagna lord is barred too when it rules a dusthana, a maraka
 * or the badhaka house. Personalized gemstones are not recommended at all (stone stays null).
 * Everything else gets pacifying remedies only (daana, seva, mantra, micro-acts). The model never picks remedies.
 */
import { type Chart, LORD, nth, type P, stayAt } from "./vedic_core.ts";
import { siderealLon } from "./grahas.ts";
import { avastha, vargaDelta } from "./classical.ts";
import { type Loc, NO_STONE, REMEDY_TABLE, type RemedyCategory, STONE_LINE, type Tri, WHY } from "./remedy_tables.ts";

const NODES = new Set<P>(["Rahu", "Ketu"]);
const MALEFIC = new Set<P>(["Sun", "Mars", "Saturn", "Rahu", "Ketu"]);
export function badhakaHouse(lagna: number) { return [0, 3, 6, 9].includes(lagna) ? 11 : [1, 4, 7, 10].includes(lagna) ? 9 : 7; }
export function roles(c: Chart) {
  const lagnaLord = c.lords[1];
  const maraka = [...new Set([c.lords[2], c.lords[7]])];
  const badhaka = c.lords[badhakaHouse(c.lagna)];
  const dusthana = [...new Set([c.lords[6], c.lords[8], c.lords[12]])];
  return { lagnaLord, maraka, badhaka, dusthana };
}
/** Strict gate for stones / metals / colours. */
export function strengthenEligible(c: Chart, p: P): { ok: boolean; reason: string } {
  if (!c.exact) return { ok: false, reason: "no_exact_time" };
  if (NODES.has(p)) return { ok: false, reason: "node" };
  const r = roles(c), pl = c.planets[p];
  if (pl.rules.some((h) => [6, 8, 12].includes(h))) return { ok: false, reason: "dusthana_lord" };
  if (r.maraka.includes(p)) return { ok: false, reason: "maraka" };
  if (p === r.badhaka) return { ok: false, reason: "badhaka" };
  if (pl.func < 1) return { ok: false, reason: "not_functional_benefic" };
  return { ok: true, reason: pl.funcRule };
}
/** What hurts a planet (plain keys). */
export function affliction(c: Chart, p: P): string[] {
  const pl = c.planets[p], out: string[] = [];
  if (pl.dignity === "debilitated" && !pl.neechaBhanga.length) out.push("debilitated");
  if (pl.dignity === "enemy") out.push("enemy_sign");
  if (pl.combust) out.push("combust");
  if ([6, 8, 12].includes(pl.house) && c.exact) out.push("dusthana");
  const cj = (Object.keys(c.planets) as P[]).filter((q) => q !== p && c.planets[q].sign === pl.sign);
  if (cj.some((q) => MALEFIC.has(q))) out.push("malefic_conjunction");
  if (pl.aspectedBy.some((q) => MALEFIC.has(q))) out.push("malefic_aspect");
  const s = pl.sign, left = (Object.keys(c.planets) as P[]).filter((q) => c.planets[q].sign === (s + 11) % 12), right = (Object.keys(c.planets) as P[]).filter((q) => c.planets[q].sign === (s + 1) % 12);
  if (left.length && right.length && left.every((q) => MALEFIC.has(q)) && right.every((q) => MALEFIC.has(q))) out.push("papakartari");
  if (pl.edge) out.push("sandhi");
  const bav = c.bav[p]?.[pl.sign];
  if (bav !== undefined && bav <= 2) out.push("low_bindus");
  return out;
}
/** Shadbala proxy: dignity, D9, vargottama, dig bala, bindus. Roughly -4..+5. */
export function strengthLite(c: Chart, p: P): number {
  const pl = c.planets[p];
  const D: Record<string, number> = { exalted: 2, moolatrikona: 1.5, own: 1.5, friendly: 0.5, neutral: 0, enemy: -0.5, debilitated: -2, "": 0 };
  let s = D[pl.dignity] ?? 0;
  s += pl.d9Dig === "exalted" || pl.d9Dig === "own" ? 1 : pl.d9Dig === "debilitated" ? -1 : 0;
  if (pl.vargottama) s += 0.5;
  const DIG: Partial<Record<P, number>> = { Jupiter: 1, Mercury: 1, Sun: 10, Mars: 10, Saturn: 7, Moon: 4, Venus: 4 };
  if (c.exact && DIG[p] === pl.house) s += 1;
  const b = c.bav[p]?.[pl.sign];
  if (b !== undefined) s += b >= 5 ? 0.5 : b <= 2 ? -0.5 : 0;
  if (pl.combust) s -= 1;
  if (pl.neechaBhanga.length) s += 1;
  return s;
}
export function periodAt(c: Chart, t: number) {
  const md = c.mds.find((m) => m.s <= t && t < m.e) ?? null, ad = md?.ads.find((a) => a.s <= t && t < a.e) ?? null, pd = ad?.pds.find((x) => x.s <= t && t < x.e) ?? null;
  return { md, ad, pd };
}
export function activeTransits(c: Chart, t: number) {
  const ss = stayAt(c, "Saturn", t), js = stayAt(c, "Jupiter", t), sm = nth(c.moonSign, ss);
  const rahu = Math.floor(siderealLon("Rahu" as P, new Date(t)) / 30), ketu = (rahu + 6) % 12;
  return {
    saturnFromMoon: sm, jupiterFromMoon: nth(c.moonSign, js),
    sadeSati: sm === 12 ? "rising" : sm === 1 ? "peak" : sm === 2 ? "setting" : null,
    ashtama: sm === 8, ardhashtama: sm === 4,
    nodeOverMoon: rahu === c.moonSign || ketu === c.moonSign, nodeOverLagna: c.exact && (rahu === c.lagna || ketu === c.lagna),
  };
}
export type RemedyItem = { planet: P; category: RemedyCategory; kind: "strengthen" | "pacify" | "phase" | "transit" | "daily"; text: string; why: string; day: string };
export type RemedyPlan = { lifelong: RemedyItem[]; phase: RemedyItem[]; daily: RemedyItem; stone: { planet: P; text: string } | null; stone_note: string; version: string };
export const REMEDY_VERSION = "remedy1";
const T = (x: Tri, L: Loc) => x[L] || x.en;

/** Planets the chart relies on: strengthen or serve them, never treat them as a dosha to calm. */
export function honourPlanet(c: Chart, p: P): boolean {
  if (p === "Rahu" || p === "Ketu") return false;
  if (p === c.lords[1] || p === c.atmakaraka) return true;
  if (c.planets[p].funcRule === "yogakaraka") return true;
  return c.planets[p].rules.some((h) => h === 5 || h === 9);
}

export function selectRemedies(c: Chart, now: number, L: Loc = "en"): RemedyPlan {
  const r = roles(c);
  const planets: P[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
  const importance = (p: P) => (p === r.lagnaLord ? 3 : 0) + (c.planets[p].funcRule === "yogakaraka" ? 2.5 : 0) + (p === "Moon" ? 1.5 : 0) + (c.planets[p].func >= 1 ? 1 : 0);
  const need = (p: P) => affliction(c, p).length + Math.max(0, -strengthLite(c, p)) + importance(p) * (strengthLite(c, p) < 1 ? 0.6 : 0.2);
  const ranked = planets.slice().sort((a, b) => need(b) - need(a) || planets.indexOf(a) - planets.indexOf(b));
  const lifelong: RemedyItem[] = [];
  const used = new Set<P>();
  let stone: RemedyPlan["stone"] = null;
  for (const p of ranked) {
    if (lifelong.length >= 3) break;
    if (need(p) < 1) continue;
    const tb = REMEDY_TABLE[p], g = strengthenEligible(c, p);
    if (g.ok && strengthLite(c, p) < 1) {
      lifelong.push({ planet: p, category: "mantra", kind: "strengthen", text: T(tb.mantra, L), why: T(WHY.strengthen, L), day: T(tb.weekday, L) });
      if (tb.colour.en) lifelong.push({ planet: p, category: "colour", kind: "strengthen", text: T(tb.colour, L), why: T(WHY.strengthen, L), day: T(tb.weekday, L) });
      // Audit P1: gemstones are never personalized (safety).
      void STONE_LINE;
    } else if (affliction(c, p).length) {
      // A lagna lord, soul planet, yogakaraka or 5th/9th lord is honoured, never "pacified".
      if (honourPlanet(c, p)) {
        lifelong.push(g.ok
          ? { planet: p, category: "mantra", kind: "strengthen", text: T(tb.mantra, L), why: T(WHY.strengthen, L), day: T(tb.weekday, L) }
          : { planet: p, category: "seva", kind: "phase", text: T(tb.seva, L), why: T(WHY.phase, L), day: T(tb.weekday, L) });
      } else {
        lifelong.push({ planet: p, category: lifelong.length % 2 ? "seva" : "daana", kind: "pacify", text: T(lifelong.length % 2 ? tb.seva : tb.daana, L), why: T(WHY.pacify, L), day: T(tb.weekday, L) });
      }
    } else continue;
    used.add(p);
  }
  const { md, ad } = periodAt(c, now);
  const phase: RemedyItem[] = [];
  for (const p of [ad?.lord, md?.lord].filter(Boolean) as P[]) {
    if (phase.some((x) => x.planet === p)) continue;
    const tb = REMEDY_TABLE[p], g = strengthenEligible(c, p);
    phase.push(g.ok ? { planet: p, category: "mantra", kind: "phase", text: T(tb.mantra, L), why: T(WHY.phase, L), day: T(tb.weekday, L) }
      : { planet: p, category: "seva", kind: "phase", text: T(tb.seva, L), why: T(WHY.phase, L), day: T(tb.weekday, L) });
    if (phase.length >= 2) break;
  }
  const tr = activeTransits(c, now);
  if ((tr.sadeSati || tr.ashtama || tr.ardhashtama) && !phase.some((x) => x.planet === "Saturn")) {
    phase.splice(1, 1, { planet: "Saturn", category: "daana", kind: "transit", text: T(REMEDY_TABLE.Saturn.daana, L), why: T(WHY.transit, L), day: T(REMEDY_TABLE.Saturn.weekday, L) });
  }
  const dp = (ad?.lord ?? md?.lord ?? r.lagnaLord) as P;
  const daily: RemedyItem = { planet: dp, category: "micro", kind: "daily", text: T(REMEDY_TABLE[dp].micro, L), why: T(WHY.daily, L), day: "" };
  return { lifelong: lifelong.slice(0, 3), phase: phase.slice(0, 2), daily, stone, stone_note: T(NO_STONE, L), version: REMEDY_VERSION };
}
/** Phase remedies for any stretch (Life map "What helps in this stretch"). */
export function stretchRemedies(c: Chart, md: P, ad: P, L: Loc = "en"): RemedyItem[] {
  const out: RemedyItem[] = [];
  for (const p of [ad, md]) {
    if (out.some((x) => x.planet === p)) continue;
    const tb = REMEDY_TABLE[p], g = strengthenEligible(c, p);
    out.push(g.ok ? { planet: p, category: "mantra", kind: "phase", text: T(tb.mantra, L), why: T(WHY.phase, L), day: T(tb.weekday, L) } : { planet: p, category: "seva", kind: "phase", text: T(tb.seva, L), why: T(WHY.phase, L), day: T(tb.weekday, L) });
  }
  out.push({ planet: ad, category: "micro", kind: "daily", text: T(REMEDY_TABLE[ad].micro, L), why: T(WHY.daily, L), day: "" });
  return out;
}
export { avastha, LORD, vargaDelta };
