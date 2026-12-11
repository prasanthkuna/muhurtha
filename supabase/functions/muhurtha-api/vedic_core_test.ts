// MUH-16 guide4/guide5: chart-generic engine checks on synthetic charts (different lagnas and ages). No real person's data.
import { assertEquals, assert } from "jsr:@std/assert@1";
import { natalGrahas } from "./grahas.ts";
import { activation, areaPromises, buildChart, DASHA_YEARS, LORD, natFriend, YR } from "./vedic_core.ts";
import { buildGuide, relScore } from "./life_guide.ts";

const NOW = Date.parse("2026-12-07T09:00:00Z");
const CASES = [
  { name: "age15", utc: "2011-06-15T04:30:00Z", lat: 17.385, lng: 78.4867 },
  { name: "age30", utc: "1996-03-10T01:00:00Z", lat: 28.6139, lng: 77.209 },
  { name: "age50", utc: "1976-11-20T16:45:00Z", lat: 13.0827, lng: 80.2707 },
  { name: "age42", utc: "1984-08-02T12:10:00Z", lat: 19.076, lng: 72.8777 },
];
const chartOf = (x: typeof CASES[number]) => { const n = natalGrahas(new Date(x.utc), x.lat, x.lng, true); return buildChart({ grahas: n.grahas, lagnaLon: n.lagna!.lon, exact: true, birth: Date.parse(x.utc) }); };

Deno.test("different lagnas across the synthetic set", () => {
  const lag = new Set(CASES.map((x) => chartOf(x).lagna));
  assert(lag.size >= 3, `lagnas ${[...lag]}`);
});
for (const x of CASES) {
  Deno.test(`engine invariants ${x.name}`, () => {
    const c = chartOf(x);
    // lords follow the lagna
    for (let h = 1; h <= 12; h++) assertEquals(c.lords[h], LORD[(c.lagna + h - 1) % 12]);
    // Vimshottari: contiguous, 120-year cycle, ADs/PDs fill their parent
    for (let i = 1; i < c.mds.length; i++) assert(Math.abs(c.mds[i].s - c.mds[i - 1].e) < 1000);
    for (const m of c.mds) {
      assert(Math.abs((m.e - m.s) - DASHA_YEARS[m.lord] * YR) < 1000);
      assert(Math.abs(m.ads[8].e - m.e) < 1000 && m.ads[0].lord === m.lord);
      for (const a of m.ads) assert(Math.abs(a.pds[8].e - a.e) < 1000 && a.pds[0].lord === a.lord);
    }
    assert(c.mds[0].s <= c.birth && c.mds[0].e > c.birth);
    // Ashtakavarga totals (BPHS)
    const tot = (p: string) => c.bav[p].reduce((a, b) => a + b, 0);
    assertEquals([tot("Sun"), tot("Moon"), tot("Mars"), tot("Mercury"), tot("Jupiter"), tot("Venus"), tot("Saturn")], [48, 49, 39, 54, 56, 52, 39]);
    assertEquals(c.sav.reduce((a, b) => a + b, 0), 337);
    // events start after birth, are sorted, and graded
    for (let i = 0; i < c.events.length; i++) { assert(c.events[i].s > c.birth); if (i) assert(c.events[i].s >= c.events[i - 1].s); }
    // Yogakaraka matches the classical list for the lagna (if any)
    const YK: Record<number, string> = { 1: "Saturn", 3: "Mars", 4: "Mars", 6: "Saturn", 9: "Venus", 10: "Venus" };
    const yk = Object.values(c.planets).filter((p) => p.funcRule === "yogakaraka").map((p) => p.p);
    assertEquals(yk, YK[c.lagna] ? [YK[c.lagna]] : []);
    // guide: badge, along and best/heaviest all come from one score
    const g = buildGuide(c, NOW);
    for (const m of g.mds) {
      for (const a of m.ads) {
        const s = relScore(c, m.planet, a.planet).score;
        assertEquals(a.tone, s >= 1.5 ? "support" : s <= -0.5 ? "cost" : "mixed");
        // MUH-25: along lines are varied plain text in EN and TE (no fixed phrase), never with semicolons.
        assert(a.along.length > 10 && !a.along.includes(";"), a.along);
        assert(/[\u0C00-\u0C7F]/.test(a.along_te) && !a.along_te.includes(";"), a.along_te);
      }
      const scores = m.ads.map((a) => a.score);
      if (m.best) assertEquals(m.ads.find((a) => a.planet === m.best)!.score, Math.max(...scores));
      if (m.heavy) assertEquals(m.ads.find((a) => a.planet === m.heavy)!.score, Math.min(...scores));
      // every sky event appears exactly once, on the sub-phase where it starts
      for (const a of m.ads) for (const k of a.sky) assert(Date.parse(new Date(k.s).toISOString()) >= a.s && k.s < a.e);
    }
    const shown = g.mds.flatMap((m) => m.ads.flatMap((a) => a.sky.filter((k) => k.k !== "double").map((k) => k.s)));
    assertEquals(new Set(shown).size, shown.length);
    // guide5: natal promise per area, activation, top-N areas per period
    const pr = areaPromises(c);
    assertEquals(pr.length, 12);
    for (const a of pr) {
      assert(["strong", "mixed", "weak"].includes(a.strength));
      assertEquals(a.strength, a.score >= 2 ? "strong" : a.score <= -1 ? "weak" : "mixed");
      assert(a.seeds.length >= 1 && a.seeds.length <= 4, `seeds ${a.h}`);
      for (const t of [...a.seeds, ...a.why]) assert(!/\b(1st|2nd|3rd|[4-9]th|1[0-2]th|house \d)/i.test(t), t);
    }
    for (const p of ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"] as const) {
      const w = activation(c, p);
      for (const h of c.planets[p].rules ?? []) assert((w[h] ?? 0) >= 1, `${p} rules ${h}`);
      assert((w[c.planets[p].house] ?? 0) >= 1, `${p} occupies`);
    }
    for (const m of g.mds) {
      assert(m.areas.length >= 1 && m.areas.length <= 3);
      for (const a of m.ads) { assert(a.areas.length >= 1 && a.areas.length <= 2); assertEquals(new Set(a.areas.map((x) => x.h)).size, a.areas.length); for (const x of a.areas) assert(x.meaning.length > 10); }
    }
    assert(g.life_areas.length >= 4);
    for (const la of g.life_areas) for (let i = 1; i < la.windows.length; i++) assert(la.windows[i].s >= la.windows[i - 1].e - 1000);
    // no house numbers or digits other than years in code-written planet lines
    for (const p of g.planets) for (const r of [p.job, p.nature, ...p.rows.map((y) => y.v)].flatMap((b) => [b.en, b.te])) { assert(!/\b(1st|2nd|3rd|[4-9]th|1[0-2]th)\b/.test(r), r); assert(!r.includes(";"), r); }
  });
}
Deno.test("Rahu behaves like Saturn, Ketu like Mars", () => {
  assertEquals(natFriend("Rahu", "Venus"), "friend");
  assertEquals(natFriend("Rahu", "Moon"), "enemy");
  assertEquals(natFriend("Jupiter", "Rahu"), "neutral");
  assertEquals(natFriend("Ketu", "Jupiter"), "friend");
  assertEquals(natFriend("Mercury", "Ketu"), "neutral");
  assertEquals(natFriend("Sun", "Ketu"), "friend");
});
