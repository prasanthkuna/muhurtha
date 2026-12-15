// MUH-16 pro1 Today/Calendar/Bond: rule checks on a synthetic chart (no real person's data).
import { assert, assertEquals } from "jsr:@std/assert@1";
import "./engine.ts";
import { natalGrahas } from "./grahas.ts";
import { buildChart } from "./vedic_core.ts";
import { buildScreensPro, screensRequests, taraOf } from "./screens_pro.ts";

Deno.test("tara bala counts from the birth star in nines", () => {
  assertEquals(taraOf(0, 0), "Janma"); assertEquals(taraOf(0, 1), "Sampat"); assertEquals(taraOf(0, 9), "Janma");
  assertEquals(taraOf(5, 4), "Parama Mitra"); assertEquals(taraOf(26, 2), "Kshema");
});
Deno.test("day table, areas and requests", () => {
  const utc = "1996-03-10T01:00:00Z"; const n = natalGrahas(new Date(utc), 28.6, 77.2, true);
  const c = buildChart({ grahas: n.grahas, lagnaLon: n.lagna!.lon, exact: true, birth: Date.parse(utc) });
  const x = buildScreensPro(c, Date.parse("2026-12-08T00:00:00Z"));
  assertEquals(x.days.length, 120); assertEquals(x.days[0].date, "2026-12-01");
  for (const d of x.days) { assert(d.h >= 1 && d.h <= 12 && d.from_moon >= 1 && d.from_moon <= 12); assertEquals(d.best, d.tara_good && d.chandra_good); }
  assertEquals(x.areas.length, 12); assert(x.areas.some((a) => a.on));
  for (const L of ["en", "te", "hi"] as const) { const r = screensRequests(x, L); assertEquals(r.map((q) => q.name), ["today_a", "today_b", "calendar", "bond"]); assert(!/\b(1st|2nd|3rd|[4-9]th|1[0-2]th) house\b/i.test(r.map((q) => q.user).join(" "))); }
});
