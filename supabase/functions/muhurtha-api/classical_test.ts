import { assert, assertEquals } from "jsr:@std/assert@1";
import { buildChart, type P, vargaSign } from "./vedic_core.ts";
import { avastha, baladi, bcpHouse, charaKarakas, classicalFacts, dashaGeo, heroFacts, karakamsha, keyWindows, monthSpan, pada, RARITY_MAX, stretchRead, vargaDelta, windows } from "./classical.ts";
import { activeTransits, affliction, periodAt, roles, selectRemedies, strengthenEligible, strengthLite, stretchRemedies } from "./remedy_engine.ts";
import { REMEDY_TABLE } from "./remedy_tables.ts";
import { taraOf } from "./screens_pro.ts";
import { buildSpine, spineText } from "./spine.ts";

// Synthetic Capricorn-rising fixture (sign-level pattern only, invented epoch; not anyone's birth data).
const LON: Record<P, number> = { Sun: 187.0, Moon: 166.0, Mars: 86.5, Mercury: 209.6, Jupiter: 159.0, Venus: 221.5, Saturn: 288.0, Rahu: 240.4, Ketu: 60.4 };
const grahas = Object.fromEntries(Object.entries(LON).map(([k, v]) => [k, { lon: v, retro: k === "Rahu" || k === "Ketu" }])) as Record<P, { lon: number; retro: boolean }>;
const BIRTH = Date.parse("1991-03-01T00:00:00Z");
const c = buildChart({ grahas, lagnaLon: 280, exact: true, birth: BIRTH });
const cApprox = buildChart({ grahas, lagnaLon: null, exact: false, birth: BIRTH });
const NOW = Date.parse("2026-12-12T06:00:00Z");

Deno.test("baladi: odd signs run Bala->Mrita, even signs reverse (BPHS 45)", () => {
  assertEquals(baladi(c, "Mercury"), "Mrita"); // Libra (odd) 29.6
  assertEquals(baladi(c, "Saturn"), "Kumara"); // Capricorn (even) 18
  assertEquals(baladi(c, "Jupiter"), "Vriddha"); // Virgo (even) 9
  assertEquals(avastha(c, "Rahu"), null);
});
Deno.test("avastha moods: Mercury with Sun is agitated, Jupiter in enemy sign is hungry", () => {
  assert(avastha(c, "Mercury")!.moods.includes("Kshobhita"));
  assert(avastha(c, "Jupiter")!.moods.includes("Kshudhita"));
  assertEquals(avastha(c, "Saturn")!.deeptadi, "Swastha");
});
Deno.test("dasha geometry: Jupiter->Saturn is 5/9 flow, Jupiter->Mercury is 2/12 build", () => {
  const a = dashaGeo(c, "Jupiter", "Saturn");
  assertEquals(a.kind, "flow"); assertEquals(a.adRulesFromMd, [5, 6]);
  const b = dashaGeo(c, "Jupiter", "Mercury");
  assertEquals(b.kind, "build"); assertEquals(b.adRulesFromMd, [1, 10]);
  assertEquals(dashaGeo(c, "Jupiter", "Jupiter").kind, "same");
  assertEquals(dashaGeo(c, "Mars", "Saturn").kind, "pivot"); // Gemini -> Capricorn is 8th
});
Deno.test("Jaimini: chara karakas, Arudha Lagna exception, A10/A2, karakamsha", () => {
  const k = charaKarakas(c);
  assertEquals(k.AK, "Mercury"); assertEquals(k.AmK, "Mars"); assertEquals(k.DK, "Sun");
  const al = pada(c, 1); // lord in 1st -> pada falls in 1st -> 10th from it
  assertEquals(al.house, 10); assert(al.occupants.includes("Mercury"));
  assertEquals(pada(c, 10).house, 12); assertEquals(pada(c, 2).house, 12);
  const kk = karakamsha(c);
  assertEquals(kk.house, 6); assert(kk.d1Occupants.includes("Mars") && kk.d1Occupants.includes("Ketu"));
});
Deno.test("varga cross-check: enemy-sign Jupiter that is own-sign in D9 ripens", () => {
  assertEquals(vargaSign(LON.Jupiter, "D9"), 11);
  assertEquals(vargaDelta(c, "Jupiter").label, "ripens");
  assertEquals(vargaDelta(c, "Rahu").label, "steady");
});
Deno.test("BCP house is 1..12 and advances by one each year", () => {
  const a = bcpHouse(c, NOW), b = bcpHouse(c, NOW + 365.2425 * 86400000);
  assert(a.house >= 1 && a.house <= 12); assertEquals(b.house, a.next);
});
Deno.test("windows tile the span with no gaps and valid grades; key windows are inside it", () => {
  const s = Date.parse("2025-03-01"), e = Date.parse("2027-10-01");
  const w = windows(c, s, e);
  assertEquals(w[0].s, s); assertEquals(w[w.length - 1].e, e);
  for (let i = 1; i < w.length; i++) assertEquals(w[i].s, w[i - 1].e);
  for (const x of w) assert(["open", "steady", "heavy"].includes(x.grade));
  const k = keyWindows(c, s, e);
  for (const x of [k.open, k.heavy]) if (x) assert(x.s >= s && x.e <= e);
});
Deno.test("rarity filter: hero facts never exceed the 30% baseline; approx-time charts drop Jaimini facts", () => {
  for (const f of heroFacts(c, NOW, 20)) assert(f.rarity != null && f.rarity <= RARITY_MAX, f.key);
  assert(classicalFacts(cApprox, NOW).every((f) => !f.exactOnly));
  assert(classicalFacts(cApprox, NOW).every((f) => f.kind !== "jaimini" && f.kind !== "bcp"));
});
Deno.test("monthSpan formats in EN and TE", () => {
  assertEquals(monthSpan(Date.parse("2027-02-01T00:00:00+05:30"), Date.parse("2027-07-01T00:00:00+05:30")), "Feb–Jun 2027");
  assertEquals(monthSpan(Date.parse("2027-02-01T00:00:00+05:30"), Date.parse("2027-07-01T00:00:00+05:30"), "te"), "ఫిబ్రవరి–జూన్ 2027");
});
Deno.test("stretchRead carries geometry, avastha and windows in both languages", () => {
  const r = stretchRead(c, "Jupiter", "Saturn", Date.parse("2025-03-01"), Date.parse("2027-10-01"), NOW);
  assertEquals(r.geo, "flow"); assert(r.hint_en.length > 10 && r.hint_te.length > 10);
});

// ---------------- remedy engine (Parashari safety gate)
Deno.test("roles: Capricorn rising -> badhaka is the 11th lord (Mars), marakas include the lagna lord (audit P1: no bypass)", () => {
  const r = roles(c);
  assertEquals(r.lagnaLord, "Saturn"); assertEquals(r.badhaka, "Mars");
  assert(r.maraka.includes("Moon") && r.maraka.includes("Saturn"));
  assert(r.dusthana.includes("Jupiter") && r.dusthana.includes("Mercury") && r.dusthana.includes("Sun"));
});
Deno.test("strict gate: no strengthening for 6/8/12 lords, marakas, badhaka, nodes; lagna lord barred when it is a maraka (audit P1), yes for yogakaraka", () => {
  for (const p of ["Jupiter", "Mercury", "Sun", "Mars", "Moon", "Rahu", "Ketu", "Saturn"] as P[]) assertEquals(strengthenEligible(c, p).ok, false, p);
  assert(strengthenEligible(c, "Venus").ok);
  for (const p of ["Saturn", "Venus"] as P[]) assertEquals(strengthenEligible(cApprox, p).ok, false);
});
Deno.test("selectRemedies on the fixture: never a yellow sapphire, never a stone/colour for a blocked planet", () => {
  for (const L of ["en", "te", "hi"] as const) {
    const plan = selectRemedies(c, NOW, L);
    assert(plan.lifelong.length >= 1 && plan.lifelong.length <= 3);
    assert(plan.phase.length >= 1 && plan.phase.length <= 2);
    assert(plan.daily.text.length > 5);
    for (const x of [...plan.lifelong, ...plan.phase]) if (x.category === "colour" || x.category === "stone") assert(strengthenEligible(c, x.planet).ok, x.planet);
    if (plan.stone) assert(["Saturn", "Venus"].includes(plan.stone.planet)); else assert(plan.stone_note.length > 10);
    const all = JSON.stringify(plan);
    assert(!all.includes(REMEDY_TABLE.Jupiter.stone![L]), "no yellow sapphire");
    for (const p of ["Mercury", "Sun", "Mars", "Moon"] as P[]) assert(!all.includes(REMEDY_TABLE[p].stone![L]), p);
  }
  assert(selectRemedies(cApprox, NOW).stone === null);
});
Deno.test("property: across 80 synthetic charts a stone or colour only ever goes to a gated planet", () => {
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 80; i++) {
    const g = Object.fromEntries(Object.keys(LON).map((k) => [k, { lon: rnd() * 360, retro: false }])) as Record<P, { lon: number; retro: boolean }>;
    g.Ketu.lon = (g.Rahu.lon + 180) % 360;
    const cc = buildChart({ grahas: g, lagnaLon: rnd() * 360, exact: true, birth: BIRTH });
    const plan = selectRemedies(cc, NOW);
    const r = roles(cc);
    for (const x of plan.lifelong) if (x.category === "colour") {
      assert(strengthenEligible(cc, x.planet).ok);
      assert(x.planet === r.lagnaLord || (!r.maraka.includes(x.planet) && x.planet !== r.badhaka && !cc.planets[x.planet].rules.some((h) => [6, 8, 12].includes(h))));
    }
    if (plan.stone) { assert(strengthenEligible(cc, plan.stone.planet).ok); assert(!["Rahu", "Ketu"].includes(plan.stone.planet)); }
  }
});
Deno.test("affliction / strengthLite / periodAt / activeTransits / stretchRemedies basics", () => {
  assert(affliction(c, "Sun").includes("debilitated") || c.planets.Sun.neechaBhanga.length > 0);
  assert(strengthLite(c, "Saturn") > strengthLite(c, "Sun"));
  const p = periodAt(c, NOW); assert(p.md && p.ad && p.pd);
  const t = activeTransits(c, NOW); assert(t.saturnFromMoon >= 1 && t.saturnFromMoon <= 12);
  const s = stretchRemedies(c, "Jupiter", "Saturn", "te"); assert(s.length >= 2 && s.every((x) => !/[A-Za-z]{3,}/.test(x.text.replace(/'[^']*'/g, ""))));
});
Deno.test("Telugu remedy tables: polite form, no banned loanwords", () => {
  const te = Object.values(REMEDY_TABLE).flatMap((x) => [x.mantra.te, x.daana.te, x.seva.te, x.colour.te, x.micro.te]).join(" ");
  assert(!/(?:^|\s)(నువ్వు|నీకు|నిన్ను|నీ)(?=\s|$)/.test(te));
  assert(!/(డీల్|బాస్|క్రెడిట్|రిమోట్|స్క్రీన్|ఫంక్షన్|జూనియర్|డ్రైవర్)/.test(te));
  assert(!/[;]/.test(te));
});
Deno.test("taraOf moved to core, still re-exported", () => { assertEquals(taraOf(0, 1), "Sampat"); });

Deno.test("One Brain spine: portrait of rare facts, active chapter, shared prompt block", () => {
  const s = buildSpine(c, NOW);
  assert(s.portrait.length <= 6 && s.portrait.every((p) => p.kind !== "window"));
  assert(s.chapter && s.chapter.when_en.length > 4 && s.chapter.when_te.length > 4);
  const txt = spineText(s);
  assert(txt.includes("ONE BRAIN SPINE") && txt.includes("ACTIVE CHAPTER"));
  assertEquals(spineText(null), "");
  const a = buildSpine(cApprox, NOW);
  assert(a.portrait.every((p) => p.kind !== "jaimini" && p.kind !== "bcp"));
});
