// MUH-16 askpro1: routing and sheet invariants on a synthetic chart (no real person's data).
import { assert, assertEquals } from "jsr:@std/assert@1";
import "./engine.ts";
import { natalGrahas } from "./grahas.ts";
import { buildChart } from "./vedic_core.ts";
import { askProAllowed, askProSheet, routeAreas } from "./ask_pro.ts";

Deno.test("question routing en/te/hi", () => {
  assertEquals(routeAreas("Should I switch my job this year?", [1])[0], 10);
  assertEquals(routeAreas("నా పెళ్లి ఎప్పుడు?", [1])[0], 7);
  assertEquals(routeAreas("पैसा कब आएगा?", [1])[0], 2);
  assertEquals(routeAreas("hello there", [4, 9]), [4, 9]);
});
Deno.test("sheet: plain words, routed areas, no house numbers", () => {
  const utc = "1996-03-10T01:00:00Z"; const n = natalGrahas(new Date(utc), 28.6, 77.2, true);
  const c = buildChart({ grahas: n.grahas, lagnaLon: n.lagna!.lon, exact: true, birth: Date.parse(utc) });
  const s = askProSheet(c, "When is a good time for my career?", Date.parse("2026-12-08T00:00:00Z"));
  assertEquals(s.areas[0], 10);
  assert(s.text.includes("AREA CAREER") && s.text.includes("birth-chart promise") && s.text.includes("NOW:"));
  assert(!/\b(1st|2nd|3rd|[4-9]th|1[0-2]th) house\b/i.test(s.text));
});

Deno.test("pro allowlist: owner and Niharika only", () => {
  assertEquals(askProAllowed("d03368e2-0e1a-4587-a540-0bc26c697893"), true);
  assertEquals(askProAllowed("08762eaf-cfc3-49cd-b4b8-c0b81a87b1ca"), true);
  assertEquals(askProAllowed("00000000-0000-0000-0000-000000000000"), false);
  assertEquals(askProAllowed(null), false);
});
