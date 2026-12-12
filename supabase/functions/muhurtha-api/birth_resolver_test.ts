import { assert, assertEquals } from "jsr:@std/assert@1";
import { DateTime } from "luxon";
import { resolveBirth, resolveWindow } from "./birth_resolution.ts";
import { starTeaser } from "./star_public.ts";
import { purposePlacesFor } from "./bond.ts";
import { NAKSHATRAS } from "./vimshottari.ts";

const Z = "Asia/Kolkata";
// (a) find a date whose Moon changes star inside "morning" (06:00-11:00 local).
function morningChange() {
  for (let d = DateTime.fromISO("2001-01-01", { zone: Z }); d.year < 2002; d = d.plus({ days: 1 })) {
    const w = resolveWindow({ date: d.toISODate()!, zone: Z, bucket: "morning" });
    if (w.plausibleNaks.length === 2) return { date: d.toISODate()!, w };
  }
  throw new Error("none");
}
const MC = morningChange();
const bio = (o: Record<string, unknown>) => ({ id: "t", profile_id: "t", date_of_birth: MC.date, birth_place: "x", birth_input_mode: "unknown_time", exact_birth_time: null, time_bucket: null, janma_nakshatra: null, nakshatra_pada: null, birth_timezone: Z, birth_lat: 17.385, birth_lng: 78.4867, ...o }) as never;

Deno.test("resolver 1: birthdate only checks the whole day, star and rashi separately", () => {
  const w = resolveWindow({ date: MC.date, zone: Z });
  assertEquals(w.combo, "date_only"); assert(w.plausibleNaks.length >= 2); assert(w.varies.includes("nakshatra")); assert(w.varies.includes("ascendant"));
  assertEquals(w.stable.rashi == null, w.plausibleSigns.length > 1);
});
Deno.test("resolver 2 (a): a star changing inside 'morning' stays open, never a midpoint", () => {
  const w = MC.w;
  assertEquals(w.combo, "date_window"); assertEquals(w.stable.nak, null); assert(w.varies.includes("nakshatra"));
  const t = starTeaser({ date_of_birth: MC.date, time_bucket: "morning", timezone: Z, locale: "en" }) as Record<string, unknown>;
  assertEquals(t.star_stable, false); assertEquals((t.possible_stars as string[]).length, 2); assertEquals(t.pada, null);
});
Deno.test("resolver 3: birthdate + known star keeps only matching sub-intervals", () => {
  const star = MC.w.plausibleNaks[1];
  const w = resolveWindow({ date: MC.date, zone: Z, nak: star });
  assertEquals(w.combo, "date_star"); assertEquals(w.stable.nak, star); assertEquals(w.conflict, null);
  assert(w.samples.every((s) => s.nak === star)); assert(w.varies.includes("ascendant"));
});
Deno.test("resolver 4: rough window + star intersect, (b) no overlap is a conflict shown separately", () => {
  const star = MC.w.plausibleNaks[0];
  const ok = resolveWindow({ date: MC.date, zone: Z, bucket: "morning", nak: star });
  assertEquals(ok.combo, "date_window_star"); assertEquals(ok.stable.nak, star); assert(ok.samples.length < MC.w.samples.length);
  const all = resolveWindow({ date: MC.date, zone: Z }).plausibleNaks;
  const other = all.find((n) => !MC.w.plausibleNaks.includes(n));
  if (other != null) {
    const bad = resolveWindow({ date: MC.date, zone: Z, bucket: "morning", nak: other });
    assertEquals(bad.conflict, "star_outside_window"); assertEquals(bad.samples.length, 0);
  }
  const far = resolveWindow({ date: MC.date, zone: Z, bucket: "morning", nak: (all[0] + 13) % 27 });
  assertEquals(far.conflict, "star_not_on_date");
});
Deno.test("resolver 5 (d): exact time + conflicting family star = family record vs calculated", () => {
  const w = resolveWindow({ date: MC.date, zone: Z, exactTime: "07:15", placeKnown: true });
  assertEquals(w.combo, "exact"); assertEquals(w.conflict, null);
  const fam = (w.calculated! + 4) % 27;
  const c = resolveWindow({ date: MC.date, zone: Z, exactTime: "07:15", nak: fam, placeKnown: true });
  assertEquals(c.conflict, "family_record_differs"); assertEquals(c.family, fam); assertEquals(c.calculated, w.calculated);
  const rb = resolveBirth(bio({ exact_birth_time: "07:15", birth_input_mode: "exact_time", janma_nakshatra: NAKSHATRAS[fam] }));
  assertEquals(rb.res.state, "conflict"); assertEquals(rb.res.computedNak, w.calculated);
});
Deno.test("resolver (c): born shortly after midnight stays on the entered local date", () => {
  const w = resolveWindow({ date: "2010-03-15", zone: Z, exactTime: "00:20" });
  assertEquals(DateTime.fromMillis(w.samples[0].t, { zone: Z }).toISODate(), "2010-03-15");
  const ln = resolveWindow({ date: "2010-03-15", zone: Z, bucket: "late_night" });
  assert(ln.samples.every((s) => DateTime.fromMillis(s.t, { zone: Z }).toISODate() === "2010-03-15"));
});
Deno.test("resolver: missing zone is labelled as an assumption", () => {
  assertEquals(resolveWindow({ date: MC.date }).zoneAssumed, true);
  assertEquals((starTeaser({ date_of_birth: MC.date, locale: "en" }) as { zone_assumed: boolean }).zone_assumed, true);
});
Deno.test("resolver: teaser, You/Life map chart and Calendar agree on one canonical resolution", () => {
  for (const o of [{}, { time_bucket: "morning" }, { janma_nakshatra: NAKSHATRAS[MC.w.plausibleNaks[1]] }, { time_bucket: "morning", janma_nakshatra: NAKSHATRAS[MC.w.plausibleNaks[0]] }]) {
    const b = bio(o) as Record<string, unknown>;
    const rb = resolveBirth(b as never);
    const tz = starTeaser({ date_of_birth: MC.date, time_bucket: b.time_bucket, nakshatra: b.janma_nakshatra, timezone: Z, locale: "en" }) as Record<string, unknown>;
    const pl = purposePlacesFor(b as never, { zone: Z, lat: 17.385, lng: 78.4867 });
    const calNaks = [...new Set(pl.places.map((p) => NAKSHATRAS.indexOf(p.natalNakshatra as never)))].sort((x, y) => x - y);
    assertEquals(calNaks, rb.res.plausibleNaks, JSON.stringify(o));
    assertEquals((tz.possible_stars as string[]).length, rb.res.plausibleNaks.length, JSON.stringify(o));
    if (rb.res.plausibleNaks.length === 1) assertEquals(tz.nak_index, rb.res.plausibleNaks[0]);
  }
});
