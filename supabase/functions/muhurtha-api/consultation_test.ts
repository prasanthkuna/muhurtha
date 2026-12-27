import { assert, assertEquals } from "jsr:@std/assert@1";
import "./engine.ts";
import { natalGrahas } from "./grahas.ts";
import { buildChart, SIGN_EN } from "./vedic_core.ts";
import { type Card, cardIssue, composeBook, cycles, natalEvidence, nativeText, planBook, validPlan } from "./consultation.ts";
import { bookYogas, evidenceChips, yogaMeaning } from "./book_labels.ts";
import { canonicalSign, moonDays, type Cards } from "./v7_cards.ts";
import { findHits } from "./v7_repair.ts";
import { proDays } from "./screens_pro.ts";

const birth = Date.parse("1996-03-10T01:00:00Z");
const n = natalGrahas(new Date(birth), 28.6, 77.2, true);
const chart = buildChart({ grahas: n.grahas, lagnaLon: n.lagna!.lon, exact: true, birth });
const plan = planBook(chart);

/** A card that satisfies every structural rule, with sentences that are unique per id, index and language. */
function card(id: string, basis: string[], lang: "en" | "te"): Card {
  const te = lang === "te", letters = "అఆఇఈఉఊఎఏఐఒఓఔకఖగఘచఛజఝటఠడఢణతథ";
  // Telugu: an injective letter mapping keeps every word, and so every sentence, unique per label.
  const word = (x: string) => "మీరు" + [...x].map(ch => letters[(ch.charCodeAt(0) - 97) % 26] ?? "").join("");
  const s = (label: string, k = 8) => (te
    ? Array.from({ length: k }, (_, i) => word(label + String.fromCharCode(97 + i))).join(" ")
    : `You tend to notice ${label} first ` + Array.from({ length: k - 5 }, (_, i) => "then" + String.fromCharCode(97 + i)).join(" ")) + ".";
  return {
    id: id as Card["id"], title: te ? word("t" + id) + " " + word("u" + id) : `A steady ${id} pattern`,
    gist: s("gist" + id), strong: s("strong" + id), watch: s("watch" + id), action: s("act" + id),
    paragraphs: [s("pa" + id, 26), s("pb" + id, 26)],
    basis: basis.slice(0, 3),
  };
}

Deno.test("natal facts and the plan use real references and omit node aspects", () => {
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

Deno.test("the plan is code: identical for the same chart, ordered, between 8 and 11 cards", () => {
  assertEquals(planBook(chart), plan);
  assertEquals(plan[0].id, "portrait");
  assertEquals(plan.at(-1)?.id, "closing");
  assert(plan.length >= 8 && plan.length <= 11);
  for (const core of ["mind", "work", "wealth", "relationship", "home", "patterns"]) assert(plan.some(x => x.id === core), core);
  for (const brief of plan) assert(brief.basis.length >= 2 && brief.basis.length <= 6, brief.id);
});

Deno.test("rejects mixed scripts, dates, Tamil written in Telugu script and repeated prose", () => {
  assert(nativeText("శని స్వరాశిలో ఉన్నాడు.", "te"));
  assert(nativeText("Śaśa Yoga", "en"));
  assert(!nativeText("మీ Moon", "te"));
  assert(!nativeText("Work in 2027", "en"));
  assert(!nativeText("మీరు ౨౦౨౭లో", "te"));
  // The heading that reached a reader: Tamil words in Telugu letters.
  assert(!nativeText("ఒళుంగాన ముయఱ్చి కణ్ణుక్కుత్ తెరియుం పంగళిప్పాగిరదు", "te"));
  const brief = plan[0], seen = new Set<string>();
  const ok = card(brief.id, brief.basis, "en");
  assertEquals(cardIssue(ok, brief, "en", seen), null);
  assertEquals(cardIssue(ok, brief, "en", seen), "repeat");
  assertEquals(cardIssue({ ...ok, basis: ["p:moon", "missing"] }, brief, "en", new Set()), "basis");
  assertEquals(cardIssue({ ...ok, id: "mind" }, brief, "en", new Set()), "id");
});

Deno.test("card prose allows grounded planet/sign names while blocking house numbers and textbook jargon", () => {
  const brief = plan[0], base = card(brief.id, brief.basis, "en");
  assertEquals(cardIssue({ ...base, gist: "Saturn builds patience here. " + base.gist }, brief, "en", new Set()), null);
  for (const bad of ["Your 10th house gives structure.", "This kendra placement drives it.", "In your navamsa chart this holds."]) {
    assertEquals(cardIssue({ ...base, gist: bad + " " + base.gist }, brief, "en", new Set()), "jargon", bad);
  }
  const te = card(brief.id, brief.basis, "te");
  assertEquals(cardIssue(te, brief, "te", new Set()), null);
  assertEquals(cardIssue({ ...te, gist: "శని మీకు సహనాన్ని ఇస్తాడు. " + te.gist }, brief, "te", new Set()), null);
  assertEquals(cardIssue({ ...te, gist: "పదో స్థానంలో ఈ బలం కనిపిస్తుంది. " + te.gist }, brief, "te", new Set()), "jargon");
  assertEquals(cardIssue({ ...te, gist: "మీ స్థానం ఇంట్లో స్థిరంగా ఉంటుంది. " + te.gist }, brief, "te", new Set()), null);
});

Deno.test("publication is atomic and an uncertain chart never calls the writer", async () => {
  let calls = 0;
  const empty = async () => { calls++; return { cards: [] }; };
  assertEquals(await composeBook({ ...chart, exact: false }, "en", empty), null);
  assertEquals(calls, 0);
  assertEquals(await composeBook(chart, "en", empty), null);
  assert(calls >= 3, "drafts plus at most two repairs, then give up");
});

Deno.test("an edition in each language has the same cards, chips, yogas and planet detail", async () => {
  const orders: string[][] = [];
  for (const lang of ["en", "te"] as const) {
    const book = await composeBook(chart, lang, async (_name, _system, payload) => {
      const { assignments } = JSON.parse(payload) as { assignments: { id: string; basis: string[] }[] };
      return { cards: assignments.map(a => card(a.id, a.basis, lang)) };
    });
    assert(book, lang + " edition");
    assertEquals(book.version, "consultation2");
    assertEquals(book.locale, lang);
    assertEquals(book.chapters.length, plan.length);
    orders.push(book.chapters.map(c => c.id));
    assert(book.chapters.every(c => c.chips && c.chips.length > 0 && c.chips.every(x => x.label.trim())));
    assertEquals(book.planets.length, 9);
    assert(book.planets.every(p => typeof p.dignity === "string" && typeof p.retro === "boolean"));
    assert(book.yogas.every(y => y.meaning && y.rule));
  }
  assertEquals(orders[0], orders[1]);
  assertEquals(orders[0], plan.map(p => p.id));
});

Deno.test("a foreign-script word in one passage is fixed in place instead of redrafting the card", async () => {
  const target = plan[2].id, names: string[] = [];
  const book = await composeBook(chart, "te", async (name, _system, payload) => {
    names.push(name);
    if (name.startsWith("book_fix_")) {
      const { texts } = JSON.parse(payload) as { texts: string[] };
      return { texts: texts.map(t => t.replace(/ ละเอียด/gu, "")) };
    }
    const { assignments } = JSON.parse(payload) as { assignments: { id: string; basis: string[] }[] };
    return { cards: assignments.map(a => {
      const ok = card(a.id, a.basis, "te");
      return a.id === target ? { ...ok, paragraphs: [ok.paragraphs[0] + " ละเอียด", ok.paragraphs[1]] } : ok;
    }) };
  });
  assert(book, "published after the passage fix");
  assertEquals(names.filter(x => x.startsWith("book_fix_")).length, 1);
  assertEquals(names.filter(x => !x.startsWith("book_fix_")).length, Math.ceil(plan.length / 3), "no card was redrafted");
  assert(book.chapters.every(c => c.paragraphs.every(p => nativeText(p, "te"))));
  // A fix that still leaves foreign script falls back to one redraft, then stops.
  let drafts = 0;
  const stuck = await composeBook(chart, "te", async (name, _system, payload) => {
    if (name.startsWith("book_fix_")) return { texts: (JSON.parse(payload) as { texts: string[] }).texts };
    drafts++;
    const { assignments } = JSON.parse(payload) as { assignments: { id: string; basis: string[] }[] };
    return { cards: assignments.map(a => { const ok = card(a.id, a.basis, "te"); return { ...ok, gist: ok.gist + " ละเอียด" }; }) };
  });
  assertEquals(stuck, null);
  assert(drafts <= Math.ceil(plan.length / 3) + 4);
});

Deno.test("yogas always carry a meaning and a rule in both languages, written in the right script", () => {
  for (const lang of ["en", "te"] as const) {
    for (const y of bookYogas(chart, lang, 12)) {
      assert(y.meaning.length > 20 && y.rule.length > 10, y.key);
      assert(nativeText(y.meaning, lang), lang + " meaning " + y.key);
      if (y.limit) assert(y.limit.length > 10, y.key);
    }
  }
  assertEquals(yogaMeaning("mahapurusha:Saturn", ["Saturn"], "en").slice(0, 6), "People");
  assertEquals(yogaMeaning("no_such_yoga", [], "en"), "");
});

Deno.test("evidence chips name the chart fact and carry what to highlight", () => {
  const chips = evidenceChips(chart, ["lagna", "star", "p:saturn", "h10", "cycle:1-2", "p:nobody"], "en", 8);
  assertEquals(chips.map(c => c.id), ["lagna", "star", "p:saturn", "h10", "cycle:1-2"]);
  assert(chips[0].label.includes(SIGN_EN[chart.lagna]));
  assertEquals(chips[2].planets, ["Saturn"]);
  assertEquals(chips[2].houses, [chart.planets.Saturn.house]);
  const te = evidenceChips(chart, ["lagna", "p:saturn"], "te");
  assert(te[1].label.includes("శని"));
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
