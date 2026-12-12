import { vimshottariAt } from "./vimshottari.ts";
/**
 * V2 trust pass (audit P0/P1): ONE canonical birth-resolution result for every chart consumer.
 * States: astronomical (valid time + place: the ephemeris decides), user_supplied (no usable time, the entered
 * nakshatra constrains the Moon to the part of the birth day where it really was in that star), inferred (no time,
 * no star: the noon chart, with every plausible Moon star/sign of that day carried along), conflict (an exact time
 * whose Moon disagrees with the entered star; the ephemeris chart is used and the discrepancy is surfaced, never mixed).
 * Lagna is "exact" only with a valid HH:MM time AND usable birthplace coordinates.
 */
import { DateTime } from "luxon";
import { type BioRow, natalChartFor } from "./engine.ts";
import { siderealLon } from "./grahas.ts";
import { NAKSHATRAS } from "./vimshottari.ts";

export type BirthState = "astronomical" | "user_supplied" | "inferred" | "conflict";
export type BirthResolution = {
  state: BirthState; exactLagna: boolean; zone: string;
  plausibleNaks: number[]; plausibleSigns: number[]; plausiblePadas: number[];
  entered: { nak: number | null; pada: number | null }; computedNak: number | null; note: string;
  window?: Omit<WindowResolution, "samples">;
};
const SPAN = 360 / 27;
const norm = (x: number) => ((x % 360) + 360) % 360;
export const nakIndexOf = (name: string | null | undefined) => {
  if (!name) return null;
  const k = String(name).toLowerCase().replace(/[^a-z]/g, "");
  const i = (NAKSHATRAS as readonly string[]).findIndex((n) => n.toLowerCase().replace(/[^a-z]/g, "") === k);
  return i >= 0 ? i : null;
};
export function validTime(t: unknown) { return typeof t === "string" && /^([01]?\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(t.trim()); }
export function validPlace(bi: { birth_lat?: unknown; birth_lng?: unknown }) {
  const a = Number(bi.birth_lat), b = Number(bi.birth_lng);
  return bi.birth_lat != null && bi.birth_lng != null && Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 && !(a === 0 && b === 0);
}
type Bi = BioRow & { janma_nakshatra?: string | null; nakshatra_pada?: number | null; exact_birth_time?: string | null; birth_lat?: unknown; birth_lng?: unknown; birth_timezone?: string | null; date_of_birth?: string | null };

/** Resolve the birth instant/Moon to use, plus what is and is not known. Pure except for ephemeris maths. */
export function resolveBirth(bi: Bi, tzFallback = "Asia/Kolkata") {
  const zone = bi.birth_timezone || tzFallback;
  const exactLagna = validTime(bi.exact_birth_time) && validPlace(bi);
  const enteredNak = nakIndexOf(bi.janma_nakshatra), enteredPada = bi.nakshatra_pada && bi.nakshatra_pada >= 1 && bi.nakshatra_pada <= 4 ? Number(bi.nakshatra_pada) : null;
  const n0 = natalChartFor(bi, zone);
  const moon0 = norm(n0.grahas.Moon.lon);
  if (validTime(bi.exact_birth_time)) {
    const nk = Math.floor(moon0 / SPAN);
    const pd = Math.floor((moon0 % SPAN) / (SPAN / 4)) + 1;
    // Audit P1 #10: an entered pada that disagrees with the exact time is surfaced (note), the time-calculated pada is
    // used. Only a different STAR is a conflict that gates personal claims (same star, the reading is unaffected).
    const conflict = enteredNak != null && enteredNak !== nk;
    const padaDiffers = enteredNak === nk && enteredPada != null && enteredPada !== pd;
    const res: BirthResolution = { state: conflict ? "conflict" : "astronomical", exactLagna, zone, plausibleNaks: [nk], plausibleSigns: [Math.floor(moon0 / 30)], plausiblePadas: [Math.floor((moon0 % SPAN) / (SPAN / 4)) + 1],
      entered: { nak: enteredNak, pada: enteredPada }, computedNak: nk, note: conflict ? "entered_star_differs_from_birth_time" : padaDiffers ? "entered_pada_differs_from_birth_time" : "" };
    return { natal: n0, exact: exactLagna && n0.exact, res };
  }
  // No usable time: the shared window resolver checks the whole rough window (or whole day), intersected with the entered star.
  const day = DateTime.fromISO(String(bi.date_of_birth).slice(0, 10) + "T00:00:00", { zone });
  const w = resolveWindow({ date: String(bi.date_of_birth), zone: bi.birth_timezone ?? null, bucket: (bi as { time_bucket?: string | null }).time_bucket ?? null, nak: enteredNak, pada: enteredPada });
  const state: BirthState = w.conflict ? "conflict" : enteredNak != null ? "user_supplied" : "inferred";
  const pool = w.samples.length ? w.samples : resolveWindow({ date: String(bi.date_of_birth), zone: bi.birth_timezone ?? null, bucket: (bi as { time_bucket?: string | null }).time_bucket ?? null }).samples;
  const uniq = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);
  const mid = pool[Math.floor(pool.length / 2)];
  const res: BirthResolution = { state, exactLagna: false, zone, plausibleNaks: uniq(pool.map((s) => s.nak)), plausibleSigns: uniq(pool.map((s) => s.sign)), plausiblePadas: uniq(pool.map((s) => s.pada)),
    entered: { nak: enteredNak, pada: enteredPada }, computedNak: null, note: w.conflict ?? "", window: (({ samples: _s, ...rest }) => rest)(w) };
  // The chart instant is the middle of the constrained span (user star) or noon (no star); never a made-up pada.
  // Audit P0 #1: the chart instant is ALWAYS inside the plausible window (rough time and/or entered star), never a
  // local-noon default. Only Moon-independent slow-planet facts are taken from it; Moon facts carry the full ranges.
  const at = mid.t; void day;
  const n = natalChartFor({ ...bi, exact_birth_time: DateTime.fromMillis(at, { zone }).toFormat("HH:mm"), birth_input_mode: "exact_time", birth_lat: null, birth_lng: null } as Bi, zone);
  return { natal: { ...n, at: new Date(at).toISOString() }, exact: false, res };
}


// ---------------------------------------------------------------- shared window resolver (Prasanth spec, Dec 12)
/** Rough-time answers as real local clock windows (minutes from 00:00). Never collapsed to a midpoint. */
export const TIME_WINDOWS: Record<string, [number, number][]> = {
  early_morning: [[240, 360]], morning: [[360, 660]], before_lunch: [[240, 780]], afternoon: [[660, 960]],
  evening: [[960, 1200]], night: [[1200, 1380]], late_night: [[0, 240], [1380, 1440]], unknown: [[0, 1440]],
};
export type WindowInput = { date: string; zone?: string | null; exactTime?: string | null; bucket?: string | null; nak?: number | null; pada?: number | null; placeKnown?: boolean };
export type WindowResolution = {
  combo: "date_only" | "date_window" | "date_star" | "date_window_star" | "exact";
  zone: string; zoneAssumed: boolean;
  /** Minutes (local) still plausible after every constraint. Empty only on a star/window conflict. */
  intervals: [number, number][];
  stable: { nak: number | null; rashi: number | null; pada: number | null; md: string | null; ad: string | null };
  /** Audit P0 #19/#20: Mahadasha AND Antardasha stability across the plausible window, with boundary ranges (ms). */
  dasha: { mdStable: boolean; adStable: boolean; mdEnd: [number, number] | null; adStart: [number, number] | null; adEnd: [number, number] | null };
  varies: ("nakshatra" | "rashi" | "pada" | "major_period" | "major_period_dates" | "sub_period" | "ascendant")[];
  plausibleNaks: number[]; plausibleSigns: number[];
  conflict: null | "star_outside_window" | "star_not_on_date" | "family_record_differs";
  family: number | null; calculated: number | null;
  /** The rough window alone was enough to fix the star (honest insight for the UI). */
  windowFixedStar: boolean;
  mdEndYears: [number, number] | null;
  /** UTC ms of every plausible 5-minute sample (internal; used to build safe charts and calendar places). */
  samples: { t: number; nak: number; sign: number; pada: number }[];
};
// Audit P0 #16/#21: the canonical tree (vimshottari.ts, 365.2425-day years) is the only dasha maths used here.
const md0 = (lon: number, t: number, now: number) => {
  const { md, ad } = vimshottariAt(t, lon, now);
  return { lord: md?.lord ?? null, endYear: md ? new Date(md.e).getUTCFullYear() : null, ad: ad?.lord ?? null, mdS: md?.s ?? null, mdE: md?.e ?? null, adS: ad?.s ?? null, adE: ad?.e ?? null };
};
export function resolveWindow(inp: WindowInput, now = Date.now()): WindowResolution {
  const zoneAssumed = !inp.zone;
  const zone = inp.zone || "Asia/Kolkata";
  const day = DateTime.fromISO(String(inp.date).slice(0, 10) + "T00:00:00", { zone });
  const exact = validTime(inp.exactTime);
  const bucket = inp.bucket && TIME_WINDOWS[inp.bucket] && inp.bucket !== "unknown" ? inp.bucket : null;
  const win: [number, number][] = exact ? [[0, 0]] : TIME_WINDOWS[bucket ?? "unknown"];
  const all: WindowResolution["samples"] = [];
  const step = exact ? 1 : 5;
  const push = (t: number) => { const lon = norm(siderealLon("Moon", new Date(t))); all.push({ t, nak: Math.floor(lon / SPAN), sign: Math.floor(lon / 30), pada: Math.floor((lon % SPAN) / (SPAN / 4)) + 1 }); };
  if (exact) {
    // Audit P1 #9: the exact instant, seconds included.
    const [h, m, sec] = String(inp.exactTime).trim().split(":").map(Number);
    push(day.set({ hour: h, minute: m, second: sec || 0 }).toUTC().toMillis());
  } else {
    for (const [a, b] of win) for (let m = a; m < b; m += step) push(day.plus({ minutes: m }).toUTC().toMillis());
    // Audit P1 #8: add the exact (to ~10 s) moment of every star / pada / sign change inside the window, so a narrow
    // overlap between two 5-minute samples is never missed.
    const code = (x: { nak: number; pada: number; sign: number }) => x.nak * 100 + x.pada * 10 + (x.sign % 10);
    const base = [...all];
    for (let i = 0; i + 1 < base.length; i++) {
      if (code(base[i]) === code(base[i + 1]) || base[i + 1].t - base[i].t > step * 60000) continue;
      let lo = base[i].t, hi = base[i + 1].t;
      const want = code(base[i]);
      while (hi - lo > 10000) { const mid = (lo + hi) / 2, l = norm(siderealLon("Moon", new Date(mid))); if (code({ nak: Math.floor(l / SPAN), pada: Math.floor((l % SPAN) / (SPAN / 4)) + 1, sign: Math.floor(l / 30) }) === want) lo = mid; else hi = mid; }
      push(Math.round(hi));
    }
    all.sort((a, b) => a.t - b.t);
  }
  const uniq = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);
  let pool = all, conflict: WindowResolution["conflict"] = null;
  const nak = inp.nak ?? null;
  if (nak != null && exact) { if (all[0].nak !== nak || (inp.pada != null && all[0].pada !== inp.pada)) conflict = "family_record_differs"; }
  else if (nak != null) {
    const hit = all.filter((s) => s.nak === nak && (inp.pada == null || s.pada === inp.pada));
    if (hit.length) pool = hit;
    else {
      // Is the star on that date at all? (whole-day check) -> conflict kind.
      const dayHas = resolveWindow({ ...inp, bucket: null, nak: null }, now).plausibleNaks.includes(nak);
      conflict = bucket && dayHas ? "star_outside_window" : "star_not_on_date"; pool = [];
    }
  }
  const safe = pool.length ? pool : (conflict === "star_outside_window" || conflict === "star_not_on_date") ? [] : all;
  const one = <T,>(xs: T[]) => (new Set(xs).size === 1 ? xs[0] : null);
  const mds = safe.map((s) => md0(norm(siderealLon("Moon", new Date(s.t))), s.t, now));
  const stable = { nak: one(safe.map((s) => s.nak)), rashi: one(safe.map((s) => s.sign)), pada: one(safe.map((s) => s.pada)), md: one(mds.map((m) => m.lord)) as string | null, ad: one(mds.map((m) => m.ad)) as string | null };
  const rng = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? [Math.min(...v), Math.max(...v)] as [number, number] : null; };
  const dasha = { mdStable: stable.md != null, adStable: stable.ad != null, mdEnd: rng(mds.map((m) => m.mdE)), adStart: rng(mds.map((m) => m.adS)), adEnd: rng(mds.map((m) => m.adE)) };
  const ends = mds.map((m) => m.endYear).filter((x): x is number => x != null);
  const varies: WindowResolution["varies"] = [];
  if (stable.nak == null) varies.push("nakshatra"); if (stable.rashi == null) varies.push("rashi"); if (stable.pada == null) varies.push("pada");
  if (stable.md == null) varies.push("major_period"); else if (ends.length && Math.min(...ends) !== Math.max(...ends)) varies.push("major_period_dates");
  if (stable.ad == null) varies.push("sub_period");
  if (!(exact && inp.placeKnown)) varies.push("ascendant");
  // Back to minute intervals.
  const iv: [number, number][] = [];
  for (const s of safe) { const m = Math.round((s.t - day.toUTC().toMillis()) / 60000); const last = iv[iv.length - 1]; if (last && m - last[1] <= step) last[1] = m + step; else iv.push([m, m + step]); }
  const combo: WindowResolution["combo"] = exact ? "exact" : bucket && nak != null ? "date_window_star" : bucket ? "date_window" : nak != null ? "date_star" : "date_only";
  return { combo, zone, zoneAssumed, intervals: iv, stable, varies, plausibleNaks: uniq(safe.map((s) => s.nak)), plausibleSigns: uniq(safe.map((s) => s.sign)), conflict,
    family: nak, calculated: exact ? all[0].nak : null, windowFixedStar: combo === "date_window" && stable.nak != null && uniq(all.map((s) => s.nak)).length === 1 && resolveWindow({ ...inp, bucket: null }, now).plausibleNaks.length > 1,
    mdEndYears: ends.length ? [Math.min(...ends), Math.max(...ends)] : null, dasha, samples: safe };
}
