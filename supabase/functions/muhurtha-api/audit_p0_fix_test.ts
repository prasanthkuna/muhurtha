import { assert, assertEquals } from "jsr:@std/assert@1";
import { DateTime } from "luxon";
import { commonWindow, dayFacts, purposeDay, purposeMonth, PURPOSES } from "./calendar.ts";
import { indices } from "./panchanga.ts";
import { natalGrahas } from "./grahas.ts";
import { buildChart } from "./vedic_core.ts";
import { resolveBirth, resolveWindow } from "./birth_resolution.ts";
import { antardashasInMahadasha, MAHADASHA_YEARS, NAKSHATRAS, VIM_YEAR_MS, vimshottariMahadashas, vimshottariTree } from "./vimshottari.ts";
import { matchFactsRange } from "./bond.ts";
import { placeFor } from "./bond_core.ts";
import { precisionLines } from "./spine.ts";
import { persistProgress } from "./v7_queue.ts";
import { resolvedInstant } from "./engine.ts";

const bio = (over: Record<string, unknown>) => ({ id: "t", profile_id: "t", date_of_birth: "1990-06-15", birth_place: "x", birth_input_mode: "unknown_time", exact_birth_time: null, time_bucket: null, janma_nakshatra: null, nakshatra_pada: null, birth_timezone: "Asia/Kolkata", birth_lat: 28.61, birth_lng: 77.2, ...over }) as never;
const localHour = (iso: string | number) => DateTime.fromMillis(typeof iso === "number" ? iso : Date.parse(iso), { zone: "Asia/Kolkata" }).hour;

Deno.test("P0 #1: rough time is resolved inside the window, never local noon", () => {
  const r = resolveBirth(bio({ time_bucket: "early_morning" }));
  const h = localHour(r.natal.at);
  assert(h >= 4 && h < 6, "chart instant inside 04:00-06:00, got " + h);
  const n = resolveBirth(bio({ time_bucket: "night" }));
  assert(localHour(n.natal.at) >= 20 && localHour(n.natal.at) < 23);
});
Deno.test("P0 #5/#7: engine charts use the resolver instant (no noon fallback)", () => {
  const h = localHour(resolvedInstant(bio({ time_bucket: "evening" }) as never, "Asia/Kolkata").getTime());
  assert(h >= 16 && h < 20, "got " + h);
});
Deno.test("P1 #9/#10: exact seconds kept, entered pada conflict surfaced", () => {
  const w = resolveWindow({ date: "1990-06-15", zone: "Asia/Kolkata", exactTime: "06:30:45" } as never);
  assertEquals(DateTime.fromMillis(w.samples[0].t, { zone: "Asia/Kolkata" }).second, 45);
  const base = resolveBirth(bio({ exact_birth_time: "06:30", birth_input_mode: "exact_time" }));
  const nk = base.res.plausibleNaks[0], pd = base.res.plausiblePadas[0];
  const bad = resolveBirth(bio({ exact_birth_time: "06:30", birth_input_mode: "exact_time", janma_nakshatra: NAKSHATRAS[nk], nakshatra_pada: (pd % 4) + 1 }));
  assertEquals(bad.res.note, "entered_pada_differs_from_birth_time"); assertEquals(bad.res.plausiblePadas, [pd]);
  const ok = resolveBirth(bio({ exact_birth_time: "06:30", birth_input_mode: "exact_time", janma_nakshatra: NAKSHATRAS[nk], nakshatra_pada: pd }));
  assert(ok.res.state !== "conflict" && ok.res.note === "");
});
Deno.test("P0 #19/#20: Mahadasha and Antardasha stability are reported across the window", () => {
  const w = resolveWindow({ date: "1990-06-15", zone: "Asia/Kolkata", bucket: null });
  assert(w.dasha && typeof w.dasha.adStable === "boolean" && typeof w.dasha.mdStable === "boolean");
  if (!w.dasha.adStable) assert(w.varies.includes("sub_period"));
});
Deno.test("P0 #16/#21: one Vimshottari, 365.2425-day years, full first Mahadasha", () => {
  const birth = Date.parse("1990-06-15T01:00:00Z");
  const t = vimshottariTree(birth, 100, birth + 100 * VIM_YEAR_MS);
  assert(t[0].s < birth && t[0].e > birth);
  for (const m of t) assert(Math.abs((m.e - m.s) - MAHADASHA_YEARS[m.lord] * 365.2425 * 86400000) < 2);
  assertEquals(t[0].ads[0].s, t[0].s);
  assert(Math.abs(t[0].ads[8].e - t[0].e) < 2);
  const n = natalGrahas(new Date(birth), 17.385, 78.4867, true);
  const c = buildChart({ grahas: n.grahas, lagnaLon: n.lagna?.lon ?? null, exact: true, birth });
  const moon = (n.grahas as unknown as { name?: string; lon: number }[]).find?.((g) => g.name === "Moon");
  if (moon) { const ref = vimshottariTree(birth, moon.lon, birth + 90 * VIM_YEAR_MS); assertEquals(c.mds[0].s, ref[0].s); assertEquals(c.mds[1].e, ref[1].e); }
  assert(Math.abs((c.mds[1].e - c.mds[1].s) - MAHADASHA_YEARS[c.mds[1].lord] * 365.2425 * 86400000) < 2);
});
Deno.test("P0 #17: first-Mahadasha antardashas come from the full theoretical period (not squeezed)", () => {
  const segs = vimshottariMahadashas(new Date("1990-06-15T00:00:00Z"), 3, null, 0.6);
  const md = segs[0], ads = antardashasInMahadasha(md);
  assertEquals(ads[0].start.getTime(), md.start.getTime());
  assertEquals(ads[ads.length - 1].end.getTime(), md.end.getTime());
  const last = ads[ads.length - 1], full = MAHADASHA_YEARS[md.lord] * VIM_YEAR_MS;
  assert(Math.abs((last.end.getTime() - last.start.getTime()) - full * MAHADASHA_YEARS[last.adLord] / 120) < 5, "last AD keeps its full length");
  assert(ads.length < 9, "ADs fully before birth are dropped");
});
Deno.test("P0 #18: no pada-2 default (unknown pada = nakshatra midpoint)", () => {
  const d = new Date("1990-06-15T00:00:00Z");
  assertEquals(vimshottariMahadashas(d, 5, null, null)[0].end.getTime(), vimshottariMahadashas(d, 5, null, 0.5)[0].end.getTime());
  assert(vimshottariMahadashas(d, 5, null, null)[0].end.getTime() !== vimshottariMahadashas(d, 5, 2, null)[0].end.getTime());
});
Deno.test("P0 #26: Ashtakavarga has no Moon stand-in for an unknown Lagna", () => {
  const birth = Date.parse("1990-06-15T01:00:00Z"), n = natalGrahas(new Date(birth), 17.385, 78.4867, true);
  const ex = buildChart({ grahas: n.grahas, lagnaLon: n.lagna?.lon ?? null, exact: true, birth });
  const mo = buildChart({ grahas: n.grahas, lagnaLon: null, exact: false, birth });
  assertEquals(mo.avLagna, false); assertEquals(ex.avLagna, true);
  const sum = (c: typeof ex) => Object.values(c.bav as unknown as Record<string, number[]>).flat().reduce((a, b) => a + b, 0);
  assert(sum(mo) < sum(ex), "Lagna row removed, not replaced by the Moon row");
});
Deno.test("P0 #105/#106: Bond reports a range over every plausible scenario pair", () => {
  const n = natalGrahas(new Date("1990-06-15T01:00:00Z"), 17.385, 78.4867, false);
  const base = { zone: "Asia/Kolkata", lat: 17.385, lng: 78.4867 };
  const P = (nak: number, cands?: { nak: number; pada: number }[]) => ({ name: "x", star: { nak, pada: 1 }, starApprox: !!cands, natal: n, place: placeFor({ nak, pada: 1 }, base as never), ...(cands ? { candidates: cands } : {}) });
  const f = matchFactsRange(P(3, [{ nak: 3, pada: 1 }, { nak: 4, pada: 1 }, { nak: 5, pada: 2 }]) as never, P(10) as never, "en");
  assertEquals(f.scenarios, 3); assert(f.total_range && f.total_range[0] <= f.total_range[1]); assertEquals(f.approximate, true);
  const g = matchFactsRange(P(3) as never, P(10) as never, "en");
  assertEquals((g as { total_range?: unknown }).total_range, undefined);
});
const HYD = { zone: "Asia/Kolkata", lat: 17.385, lng: 78.4867, natalNakshatra: "Rohini", natalRashi: "Vrishabha" };
const purpose = (PURPOSES as readonly string[]).includes("business_start") ? "business_start" : PURPOSES[0];
Deno.test("P0 #52/#53: Tarabala and Chandrabala hold AT the chosen slot, not just at sunrise", () => {
  let checked = 0;
  for (const p of PURPOSES) for (const d of purposeMonth("2027-01", [HYD], p)) {
    if (!d.window) continue;
    for (const hm of [d.window.start, d.window.end]) {
      const at = DateTime.fromISO(d.date + "T" + hm, { zone: HYD.zone }).minus({ minutes: hm === d.window.end ? 1 : 0 }).toJSDate();
      const x = indices(at);
      assert(![2, 4, 6].includes(((x.nakshatra - 3 + 27) % 27) % 9), "tara bad at slot " + d.date);
      assert([1, 3, 6, 7, 10, 11].includes(((x.moonRashi - 1 + 12) % 12) + 1), "chandra bad at slot " + d.date);
      checked++;
    }
  }
  assert(checked > 0);
});
Deno.test("P0 #54/#55: multi-candidate windows are intersected, never candidate 0's", () => {
  assertEquals(commonWindow([{ start: "09:00", end: "11:00" }, { start: "10:00", end: "12:00" }]), { start: "10:00", end: "11:00" });
  assertEquals(commonWindow([{ start: "09:00", end: "09:30" }, { start: "09:20", end: "12:00" }]), null);
  assertEquals(commonWindow([{ start: "09:00", end: "11:00" }, null]), null);
  const two = purposeMonth("2027-01", [HYD, { ...HYD, natalNakshatra: "Mrigashira" }], purpose);
  const a = purposeMonth("2027-01", [HYD], purpose), b = purposeMonth("2027-01", [{ ...HYD, natalNakshatra: "Mrigashira" }], purpose);
  two.forEach((d, i) => { if (d.window) assertEquals(d.window, commonWindow([a[i].window, b[i].window])); });
});
Deno.test("P0 #56: unknown yoga is unknown, never a pass", () => {
  const q = dayFacts("2027-01-10", HYD)!;
  const d = purposeDay({ ...q, yoga: "" } as never, purpose);
  assertEquals(d.checks.yoga, null); assertEquals(d.verdicts?.yoga, "unknown");
});
Deno.test("P0 #116/#27/#6: precision rules reach every prompt", () => {
  const t = precisionLines({ exact: false, plausibleNaks: [1, 2], plausibleSigns: [0], conflict: true, state: "conflict", dashaStable: true, bhuktiStable: false }).join(" ");
  assert(/never name a rising sign/.test(t) && /Chandra lagna/.test(t) && /single birth star/.test(t) && /disagree/.test(t) && /sub-chapter/.test(t));
  assert(!/NOT exact/.test(precisionLines({ exact: true, plausibleNaks: [1], plausibleSigns: [0], conflict: false, state: "astronomical", dashaStable: true, bhuktiStable: true }).join(" ")));
});
Deno.test("P1 #125: progress write is retried; persistent failure is reported", async () => {
  let n = 0;
  const admin = (fail: number) => ({ from: () => ({ update: () => ({ eq: () => Promise.resolve({ error: n++ < fail ? { message: "boom" } : null }) }) }) }) as never;
  assertEquals(await persistProgress(admin(2), "r", { step: 1 }), null);
  n = 0; assertEquals(await persistProgress(admin(9), "r", { step: 1 }), "boom");
});
