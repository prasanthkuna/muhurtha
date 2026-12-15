import { assert, assertEquals } from "jsr:@std/assert@1";
import "./engine.ts";
import { natalGrahas } from "./grahas.ts";
import { buildChart, SIGN_EN } from "./vedic_core.ts";
import { checkChapter, composeBook, cycles, natalEvidence, nativeText, validPlan } from "./consultation.ts";
import { canonicalSign, moonDays, type Cards } from "./v7_cards.ts";
import { findHits } from "./v7_repair.ts";
import { proDays } from "./screens_pro.ts";

const birth = Date.parse("1996-03-10T01:00:00Z");
const n = natalGrahas(new Date(birth), 28.6, 77.2, true);
const chart = buildChart({ grahas: n.grahas, lagnaLon: n.lagna!.lon, exact: true, birth });
const order = ["portrait", "mind", "work", "relationship", "wealth", "home", "patterns", "closing"] as const;
const plan = order.map(id => ({ id, angle: "A different implication for " + id, basis: ["lagna", "p:moon"] }));

Deno.test("natal facts and outline use real references and omit node aspects", () => {
  const facts = natalEvidence(chart);
  assertEquals((facts["p:rahu"] as { aspects: number[] }).aspects, []);
  assertEquals((facts["p:ketu"] as { aspects: number[] }).aspects, []);
  for (const cycle of cycles(chart)) {
    cycle.forEach((h,i) => assertEquals(chart.planets[chart.lords[h]].house, cycle[(i+1) % cycle.length]));
  }
  assert(validPlan(plan, Object.keys(facts)));
  assert(!validPlan(plan.slice(1), Object.keys(facts)));
  assert(!validPlan([...plan, plan[7]], Object.keys(facts)));
  assert(!validPlan(plan, ["lagna", "made-up"]));
});

Deno.test("rejects mixed scripts, dates and repeated chapter prose", () => {
  assert(nativeText("శని స్వరాశిలో ఉన్నాడు.", "te"));
  assert(nativeText("Śaśa Yoga", "en"));
  assert(!nativeText("మీ Moon", "te"));
  assert(!nativeText("Work in 2027", "en"));
  assert(!nativeText("మీరు ౨౦౨౭లో", "te"));
  const brief = plan[0];
  const paragraphs = [1,2,3].map(i => "A paragraph about house " + i + " and its ruler " + "reflecting the chart ".repeat(10));
  const chapter = { ...brief, title: "A private reflection", paragraphs };
  const seen = new Set<string>();
  assert(!checkChapter({ ...chapter, basis: ["p:moon","missing"] }, brief, "en", seen));
  assert(checkChapter(chapter, brief, "en", seen));
  assert(!checkChapter({ ...chapter, title: "Different title" }, brief, "en", seen));
});

Deno.test("publication is atomic and an uncertain chart never calls the writer", async () => {
  let calls = 0;
  const empty = async () => { calls++; return { plan }; };
  assertEquals(await composeBook({ ...chart, exact: false }, "en", empty), null);
  assertEquals(calls, 0);
  assertEquals(await composeBook(chart, "en", empty), null);
  assertEquals(calls, 5);
});

Deno.test("an edition in each language has the planned order and no partial chapters", async () => {
  for (const lang of ["en","te"] as const) {
    const book = await composeBook(chart, lang, async (name, _system, payload) => {
      if (name === "book_outline") return { plan };
      const { assignments } = JSON.parse(payload) as { assignments: typeof plan };
      return { chapters: assignments.map(a => {
        const i = order.indexOf(a.id) + 1;
        const title = lang === "te" ? "అధ్యాయం " + i : "Chapter " + i;
        const paragraphs = [1,2,3].map(j => title + " " + j + " " +
          (lang === "te" ? "మీరు ఆలోచించే తీరు " : "You consider the evidence ").repeat(8));
        return { id: a.id, title, paragraphs, basis: a.basis };
      }) };
    });
    assertEquals(book?.locale, lang);
    assertEquals(book?.chapters.map(c => c.id), [...order]);
    assertEquals(book?.planets.length, 9);
  }
});

Deno.test("Telugu guide repair preserves technical names and still detects script mixing", () => {
  const story = "గురు మహాదశలో శని అంతర్దశ నడుస్తోంది.";
  const guide = { mds: [{ story }, { story: story + " కాస్త time" }] };
  const hits = findHits({ v7: { life: { guide } } });
  assertEquals(hits.length, 1);
  assertEquals(hits[0].path.join("."), "v7.life.guide.mds.1.story");
});

Deno.test("English and Sanskrit sign keys produce the same Moon distances in both calendars", () => {
  assertEquals(canonicalSign("Kanya"), "virgo");
  assertEquals(canonicalSign("Makara"), "capricorn");
  assertEquals(canonicalSign("unknown"), null);
  const cards = { lagna_sign: canonicalSign(SIGN_EN[chart.lagna]), moon_sign: canonicalSign(SIGN_EN[chart.moonSign]) } as Cards;
  const days = moonDays(cards, "2026-02-01", 120);
  const pro = proDays(chart, "2026-02-01", 120, new Set());
  assertEquals(days, pro.map(d => ({ date: d.date, house: d.h, from_moon: d.from_moon })));
  assertEquals(moonDays({ ...cards, moon_sign: null }, "2026-02-01", 1), []);
});
