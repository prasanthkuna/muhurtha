import { assert, assertEquals } from "jsr:@std/assert@1";
import { DateTime } from "luxon";
import { dayFacts, purposeDay, PURPOSES } from "./calendar.ts";
import { indices } from "./panchanga.ts";
import { grahasAt, natalGrahas } from "./grahas.ts";
import { buildChart } from "./vedic_core.ts";
import { birthdaysPassed, classicalFacts, monthSpan } from "./classical.ts";
import { resolveBirth } from "./birth_resolution.ts";
import { NAKSHATRAS } from "./vimshottari.ts";
import { selectRemedies, strengthenEligible, roles } from "./remedy_engine.ts";

const HYD = { zone: "Asia/Kolkata", lat: 17.385, lng: 78.4867, natalNakshatra: null, natalRashi: null };
const mins = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const purpose = (PURPOSES as readonly string[]).includes("marriage") ? "marriage" : PURPOSES[0];
for (const [date, near] of [["2026-12-12", "14:07"], ["2026-12-19", "15:58"]] as const) {
  Deno.test("audit P0: " + date + " Hyderabad slot never crosses a limb change (" + near + ")", () => {
    const q = dayFacts(date, HYD)!;
    const ch = q.changes ?? [];
    assert(ch.some((c) => Math.abs(mins(c.at) - mins(near)) <= 2), "boundary near " + near + " found: " + ch.map((c) => c.at).join(","));
    for (const p of PURPOSES) {
      const d = purposeDay(q, p);
      if (!d.window) continue;
      const a = mins(d.window.start), z = mins(d.window.end);
      assert(!ch.some((c) => mins(c.at) > a && mins(c.at) < z), p + " slot " + d.window.start + "-" + d.window.end + " crosses a change");
      // Rules rechecked at slot time: limbs at the slot start equal limbs just before its end.
      const t0 = DateTime.fromISO(date + "T" + d.window.start, { zone: "Asia/Kolkata" }).plus({ minutes: 1 }), t1 = DateTime.fromISO(date + "T" + d.window.end, { zone: "Asia/Kolkata" }).minus({ minutes: 1 });
      const A = indices(t0.toJSDate()), B = indices(t1.toJSDate());
      assertEquals([A.tithi, A.nakshatra], [B.tithi, B.nakshatra]);
    }
    const d = purposeDay(q, purpose as never);
    assertEquals(d.level, "general_shortlist"); assertEquals(d.kind, "shortlist");
    assertEquals(d.verdicts?.tara, "unknown"); assertEquals(d.verdicts?.chandra, "unknown");
    assert(d.tone !== "favourable", "unknown tara/chandra never favourable");
  });
}
Deno.test("audit P0: Vishti or missing karana never favourable", () => {
  const q = dayFacts("2026-12-19", { ...HYD, natalNakshatra: "Rohini", natalRashi: "Taurus" })!;
  for (const k of ["Vishti", ""]) for (const p of PURPOSES) {
    const d = purposeDay({ ...q, karana: k }, p);
    assert(d.tone !== "favourable"); assertEquals(d.verdicts?.karana, k ? "fail" : "unknown");
  }
});
Deno.test("audit P1: 0/360 seam keeps full precision and the right sign", () => {
  const g = grahasAt(new Date("2026-12-19T10:28:08.368Z"));
  for (const p of Object.values(g)) { assert(p.lon >= 0 && p.lon < 360); assertEquals(p.sign, Math.floor(p.lon / 30)); assert(p.deg < 30); }
  const near = { ...g, Moon: { ...g.Moon, lon: 359.99996, sign: 11, deg: 29.99 } };
  const c = buildChart({ grahas: near, lagnaLon: null, exact: false, birth: Date.parse("1990-01-01T00:00:00Z") });
  assertEquals(c.moonSign, 11); assertEquals(c.moonNak, 26);
  const neg = { ...g, Moon: { ...g.Moon, lon: -0.00002, sign: 11, deg: 0 } };
  assertEquals(buildChart({ grahas: neg, lagnaLon: null, exact: false, birth: 0 }).moonSign, 11);
});
Deno.test("audit P1: Dec 19 Revati to Ashwini boundary is found to the minute", () => {
  const q = dayFacts("2026-12-19", HYD)!;
  const c = q.changes!.find((x) => x.nakIndex === 0)!;
  assert(c, "Ashwini starts in daylight"); assert(Math.abs(mins(c.at) - mins("15:58")) <= 1, c.at);
});
Deno.test("audit P2: BCP birthday in birth zone incl. Feb 29", () => {
  const z = "Asia/Kolkata", b = DateTime.fromISO("2000-02-29T23:30", { zone: z }).toMillis();
  assertEquals(birthdaysPassed(b, DateTime.fromISO("2001-02-27T23:59", { zone: z }).toMillis(), z), 0);
  assertEquals(birthdaysPassed(b, DateTime.fromISO("2001-02-28T00:01", { zone: z }).toMillis(), z), 1);
  assertEquals(birthdaysPassed(b, DateTime.fromISO("2004-02-29T00:00", { zone: z }).toMillis(), z), 4);
  const b2 = DateTime.fromISO("1990-06-15T01:00", { zone: z }).toMillis();
  assertEquals(birthdaysPassed(b2, DateTime.fromISO("2026-06-14T23:59", { zone: z }).toMillis(), z), 35);
  assertEquals(birthdaysPassed(b2, DateTime.fromISO("2026-06-15T00:00", { zone: z }).toMillis(), z), 36);
});
Deno.test("audit P2: inclusive month spans, Hindi labels", () => {
  const ist = (s: string) => DateTime.fromISO(s, { zone: "Asia/Kolkata" }).toMillis();
  assertEquals(monthSpan(ist("2027-02-01T00:00"), ist("2027-03-01T00:00")), "Feb 2027");
  assertEquals(monthSpan(ist("2026-03-01T00:00"), ist("2027-03-01T00:00")), "Mar 2026–Feb 2027");
  assert(/[\u0900-\u097F]/.test(monthSpan(ist("2027-02-01T00:00"), ist("2027-05-01T00:00"), "hi")));
});
const bio = (over: Record<string, unknown>) => ({ id: "t", profile_id: "t", date_of_birth: "1990-06-15", birth_place: "x", birth_input_mode: "unknown_time", exact_birth_time: null, time_bucket: null, janma_nakshatra: null, nakshatra_pada: null, birth_timezone: "Asia/Kolkata", birth_lat: 28.61, birth_lng: 77.2, ...over }) as never;
Deno.test("audit P0: no-time + entered star is respected (never a guessed pada)", () => {
  const free = resolveBirth(bio({}));
  assertEquals(free.res.state, "inferred"); assertEquals(free.exact, false);
  const star = NAKSHATRAS[free.res.plausibleNaks[free.res.plausibleNaks.length - 1]];
  const r = resolveBirth(bio({ janma_nakshatra: star }));
  assertEquals(r.res.state, "user_supplied"); assertEquals(r.res.plausibleNaks, [NAKSHATRAS.indexOf(star as never)]);
  assertEquals(Math.floor(((r.natal.grahas.Moon.lon % 360) + 360) % 360 / (360 / 27)), NAKSHATRAS.indexOf(star as never));
  const far = resolveBirth(bio({ janma_nakshatra: NAKSHATRAS[(free.res.plausibleNaks[0] + 13) % 27] }));
  assertEquals(far.res.state, "conflict");
});
Deno.test("audit P0: unknown star keeps every plausible Moon star, no ascendant", () => {
  const r = resolveBirth(bio({}));
  assert(r.res.plausibleNaks.length >= 1); assertEquals(r.res.exactLagna, false);
  const c = buildChart({ grahas: r.natal.grahas, lagnaLon: null, exact: false, birth: Date.parse(r.natal.at) });
  c.resolution = r.res; assertEquals(c.exact, false);
  for (const f of classicalFacts(c, Date.parse("2026-12-12T00:00:00Z"))) { assert(!f.exactOnly); assert(f.kind !== "avastha" && f.kind !== "varga" && f.kind !== "jaimini" && f.kind !== "bcp"); assertEquals(f.precision === "exact_time", false); }
});
Deno.test("audit P0: exact time that disagrees with entered star is a conflict (ephemeris wins, surfaced)", () => {
  const base = resolveBirth(bio({ exact_birth_time: "06:30", birth_input_mode: "exact_time" }));
  assertEquals(base.res.state, "astronomical"); assertEquals(base.exact, true);
  const wrong = NAKSHATRAS[(base.res.computedNak! + 5) % 27];
  const r = resolveBirth(bio({ exact_birth_time: "06:30", birth_input_mode: "exact_time", janma_nakshatra: wrong }));
  assertEquals(r.res.state, "conflict"); assertEquals(r.res.computedNak, base.res.computedNak);
  const noPlace = resolveBirth(bio({ exact_birth_time: "06:30", birth_input_mode: "exact_time", birth_lat: null, birth_lng: null }));
  assertEquals(noPlace.exact, false);
});
Deno.test("audit P1: no gemstones, no lagna-lord bypass", () => {
  for (let i = 0; i < 40; i++) {
    const at = new Date(Date.UTC(1970 + i, i % 12, 1 + (i % 27), i % 24));
    const n = natalGrahas(at, 17.385, 78.4867, true);
    const c = buildChart({ grahas: n.grahas, lagnaLon: n.lagna!.lon, exact: true, birth: at.getTime() });
    const r = roles(c);
    for (const L of ["en", "te", "hi"] as const) assertEquals(selectRemedies(c, Date.parse("2026-12-12T00:00:00Z"), L).stone, null);
    if (r.dusthana.includes(r.lagnaLord) || r.maraka.includes(r.lagnaLord)) assertEquals(strengthenEligible(c, r.lagnaLord).ok, false);
  }
});
Deno.test("audit P2: unknown rarity stays unknown", () => {
  const at = new Date("1988-08-08T08:08:00Z"), n = natalGrahas(at, 17.385, 78.4867, true);
  const c = buildChart({ grahas: n.grahas, lagnaLon: n.lagna!.lon, exact: true, birth: at.getTime() });
  for (const f of classicalFacts(c, Date.parse("2026-12-12T00:00:00Z"))) { assert(f.rarity === null || (f.rarity > 0 && f.rarity <= 1)); if (f.rarity === null) assertEquals(f.hero, false); assert(f.id.startsWith("cl:")); assert(f.tradition && f.version); }
});
