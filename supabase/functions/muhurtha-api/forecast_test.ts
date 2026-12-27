import { assert, assertEquals } from "jsr:@std/assert";
import { buildChart } from "./vedic_core.ts";
import { natalGrahas } from "./grahas.ts";
import { fullPanchang, quickDayFacts } from "./panchanga.ts";
import { festivalsBetween, starDays, tithiBirthday } from "./festivals.ts";
import { buildForecast } from "./forecast.ts";
import { selectRemedies } from "./remedy_engine.ts";

const HYD = { zone: "Asia/Kolkata", lat: 17.385, lng: 78.4867 };
const DAY = { zone: HYD.zone, latitude: HYD.lat, longitude: HYD.lng };
const birth = new Date("1985-06-19T13:10:00Z");

function sampleChart() {
  const n = natalGrahas(birth, 13.0827, 80.2707, true);
  return buildChart({ grahas: n.grahas, lagnaLon: n.lagna?.lon ?? null, exact: true, birth: birth.getTime() });
}

Deno.test("best window skips Bhadra and Durmuhurta", () => {
  const q = quickDayFacts({ date: "2026-12-17", ...DAY, natalNakshatra: "Hasta", natalRashi: "Kanya" })!;
  assert(q.good.length > 0);
  assert(q.good[0]!.start >= "11:12" && q.good[0]!.start <= "11:14", q.good[0]!.start);
  assertEquals(q.good[0]!.end, "13:36");
  assertEquals(q.chandraGrade, "good");
});

Deno.test("9th from the Moon is middling, not a fail", () => {
  const q = quickDayFacts({ date: "2026-12-22", ...DAY, natalNakshatra: "Hasta", natalRashi: "Kanya" })!;
  assertEquals(q.chandraHouse, 9);
  assertEquals(q.chandraGrade, "middling");
  assertEquals(q.chandraSupport, 0);
});

Deno.test("full panchang names Abhijit, Durmuhurta and Choghadiya", () => {
  const p = fullPanchang({ date: "2026-12-17", ...DAY, natalNakshatra: "Hasta", natalRashi: "Kanya" })!;
  assert(p.abhijit.start >= "11:50" && p.abhijit.start <= "11:52");
  assertEquals(p.abhijitWeak, false);
  assert(p.durmuhurta.some((d) => d.start <= "10:23" && d.end >= "11:05"));
  assert(p.choghadiya.length === 8);
  assertEquals(p.choghadiya[0]!.name, "Shubh");
});

Deno.test("festivals: Vaikuntha Ekadashi and star days", () => {
  const rows = festivalsBetween("2026-12-17", "2026-12-26", HYD);
  assert(rows.some((r) => r.date === "2026-12-20" && r.name.en.includes("Ekadashi")), JSON.stringify(rows));
  assert(rows.some((r) => r.date === "2026-12-24" && r.key === "purnima"));
  const stars = starDays(12, "2026-12-25", "2027-02-01", HYD);
  assert(stars.includes("2026-12-31"), stars.join(","));
  const bday = tithiBirthday(birth.toISOString(), "2027-01-01", HYD);
  assert(bday?.startsWith("2027-"), bday ?? "");
});

Deno.test("forecast for a synthetic chart is plain and dated", () => {
  const c = sampleChart();
  const now = Date.parse("2026-12-17T06:00:00Z");
  const f = buildForecast(c, now, DAY);
  assertEquals(f.identity.star.en, "Ardra");
  assertEquals(f.identity.pada, 4);
  assertEquals(f.identity.syllable, "Chha");
  assertEquals(f.sadeSati.on, false);
  assert(f.bestWindow && f.bestWindow.from >= "2027-01-01" && f.bestWindow.from <= "2027-02-15", JSON.stringify(f.bestWindow));
  assertEquals(f.areas.length, 5);
  assertEquals(f.months.length, 12);
  assert(f.past.length >= 4, String(f.past.length));
  assert(f.past.some((l) => l.from?.startsWith("2009")), JSON.stringify(f.past.map((l) => l.from)));
  assert(f.sadeSati.line.en.includes("2029"));
  assert(f.areas[0]!.lines.some((l) => l.from === f.bestWindow!.from));
  assert(f.moneyDays.some((d) => d.kind === "collect"));
  const spoken = [f.running.line.en, ...f.areas.flatMap((a) => [a.headline.en, ...a.lines.map((l) => l.text.en)])].join(" ");
  assert(!/dasha|house|yoga|dosha|lagna|may |might /i.test(spoken), spoken);
  const plan = selectRemedies(c, now, "en");
  assert(plan.lifelong.every((r) => r.planet !== "Mercury" || r.kind !== "pacify"));
});
