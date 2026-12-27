import { assert, assertEquals } from "jsr:@std/assert@1";
import { resolveBirth, resolveWindow } from "./birth_resolution.ts";
import { buildChart, type Chart } from "./vedic_core.ts";
import { NAKSHATRAS } from "./vimshottari.ts";
import { buildFacts, CATEGORIES, DAY, type DeepFacts } from "./deep_facts.ts";
import {
  cardIssues, cardsOf, deepAllowed, deepChecks, deepReady, type DeepLocale, type Generate, interpret, interpretPayload, normalizePlan,
  repair, review, whenLabel, writeReading, writerPrompt,
} from "./deep.ts";
import { STORY_TRIAL_DEFAULT } from "./story.ts";

// Synthetic birth data only.
const DATE = "1991-04-17";
const NOW = Date.parse("2026-12-28T00:00:00Z");
function chartOf(o: Record<string, unknown>): Chart {
  const bi = { id: "t", profile_id: "t", date_of_birth: DATE, birth_place: "x", birth_input_mode: "unknown_time", exact_birth_time: null, time_bucket: null, janma_nakshatra: null, nakshatra_pada: null, birth_timezone: "Asia/Kolkata", birth_lat: 16.5, birth_lng: 80.6, ...o };
  const { natal, exact, res } = resolveBirth(bi as never);
  const c = buildChart({ grahas: natal.grahas, lagnaLon: exact ? natal.lagna?.lon ?? null : null, exact, birth: Date.parse(natal.at) });
  c.resolution = res;
  return c;
}
const exact = chartOf({ exact_birth_time: "08:50", birth_input_mode: "exact_time" });
const approx = chartOf({ time_bucket: "early_morning" });
const dateOnly = chartOf({});
const star = resolveWindow({ date: DATE, zone: "Asia/Kolkata" }).plausibleNaks[0];
const knownStar = chartOf({ janma_nakshatra: NAKSHATRAS[star] });
const F = buildFacts(exact, NOW);

function fakeGen(log: { name: string; L: DeepLocale; data: Record<string, unknown> }[] = []): Generate {
  const say: Record<DeepLocale, string> = { en: "You may notice that people trust you with careful work.", te: "మీరు జాగ్రత్తగా పని చేస్తారని అందరూ నమ్ముతారు.", hi: "लोग आपको ध्यान से काम करने वाला मानते हैं।" };
  return async (L, name, _s, data) => {
    const d = JSON.parse(data);
    log.push({ name, L, data: d });
    if (name === "deep_plan") {
      const wins = (d.windows as string[]).map((w) => w.split(" | "));
      const base = { depth: "full", meaning: "Steady effort is noticed.", reasoning: "Saturn and Venus.", facts: ["saturn.place", "venus.house"], limitations: "", advice: "Finish one task.", remedy: "Saturn" };
      return { insights: [
        ...CATEGORIES.map((category) => ({ ...base, category, screen: "you", window: "" })),
        ...wins.filter((w) => w[1] === "past").map((w) => ({ ...base, category: "work", screen: "past", window: w[0] })),
        ...["month", "year", "chapter"].map((h) => ({ ...base, category: "money", screen: "future", window: wins.find((w) => w[1] === h)![0] })),
        ...wins.filter((w) => w[1] === "calendar").slice(0, 1).map((w) => ({ ...base, category: "travel", screen: "calendar", window: w[0] })),
      ] };
    }
    if (name.startsWith("deep_write_")) return { cards: d.insights.map((i: { id: string }) => ({ id: i.id, title: say[L].split(" ").slice(0, 3).join(" "), body: [say[L]], advice: say[L], remedy: say[L] })) };
    if (name === "deep_review") return { issues: [{ id: d.insights[0].id, locale: "te", kind: "meaning", issue: "Adds a claim." }] };
    if (name === "deep_repair") return { title: say[L].split(" ").slice(0, 2).join(" "), body: [say[L]], advice: "", remedy: "" };
    if (name === "deep_recheck") return { issues: [] };
    return null;
  };
}

Deno.test("deep: exact chart passes full calculated facts with stable ids", () => {
  assertEquals(F.mode, "exact");
  assertEquals(F.dates, "month");
  const ids = F.facts.map((x) => x.id);
  assertEquals(new Set(ids).size, ids.length);
  for (const id of ["lagna", "sun.place", "sun.house", "sun.star", "sun.strength", "sun.d9", "sun.d10", "h10"]) assert(ids.includes(id), id);
  assert(F.facts.some((x) => x.kind === "antardasha"));
  assert(F.facts.some((x) => x.kind === "transit"));
  assert(F.facts.every((x) => x.certainty === "certain"));
  assert(interpretPayload(F).includes("Saturn"));
  assertEquals(buildFacts(exact, NOW).facts.map((x) => x.id), ids);
});

Deno.test("deep: timing windows follow real boundaries and horizons", () => {
  const past = F.windows.filter((w) => w.horizon === "past");
  assertEquals(past[0].s, exact.birth);
  for (let i = 1; i < past.length; i++) assertEquals(past[i].s, past[i - 1].e);
  const bounds = new Set(exact.mds.flatMap((m) => m.ads.map((a) => a.s)));
  for (const w of past.slice(1)) assert(bounds.has(w.s));
  assert(past[past.length - 1].e <= NOW);
  for (const w of F.windows) {
    assert(w.e > w.s);
    if (w.horizon === "month") assert(w.s >= NOW && w.e <= NOW + 31 * DAY);
    if (w.horizon === "year") assert(w.s >= NOW && w.e <= NOW + 365 * DAY);
    if (w.horizon === "chapter") assert(w.s >= NOW + 365 * DAY);
    if (w.horizon === "calendar") assert(w.s >= NOW && w.e <= NOW + 180 * DAY);
    for (const id of w.facts) assert(F.facts.some((x) => x.id === id), id);
  }
  for (const h of ["month", "year", "chapter", "calendar"]) assert(F.windows.some((w) => w.horizon === h), h);
  // Exactly on a sub-period boundary the new sub-period is not shown as past.
  const ad = exact.mds.flatMap((m) => m.ads).find((a) => a.s > NOW)!;
  const at = buildFacts(exact, ad.s);
  const last = at.windows.filter((w) => w.horizon === "past").pop()!;
  assertEquals(last.e, ad.s);
});

Deno.test("deep: approximate, known-star and date-only charts mark uncertainty", () => {
  const cases: [Chart, string][] = [[approx, "approximate"], [knownStar, "known_star"], [dateOnly, "date_only"]];
  for (const [c, mode] of cases) {
    const f = buildFacts(c, NOW);
    assertEquals(f.mode, mode);
    assert(!f.facts.some((x) => x.id === "lagna"));
    assert(f.facts.filter((x) => x.kind === "house" || x.kind === "house_lord").every((x) => x.certainty !== "certain"));
    assert(f.dates !== "month");
    assert(f.facts.filter((x) => x.kind === "mahadasha").every((x) => x.certainty !== "certain"));
    assert(f.facts.some((x) => x.certainty === "certain"));
    for (const h of ["past", "month", "year", "chapter"]) assert(f.windows.some((w) => w.horizon === h), h);
    const p = f.windows.find((w) => w.horizon === "past")!;
    assert(whenLabel(p, f, "en").startsWith("Around"));
  }
  assertEquals(buildFacts(knownStar, NOW).facts.find((x) => x.id === "moon.star")!.certainty === "uncertain", false);
});

Deno.test("deep: plan keeps only supported insights on matching windows", () => {
  const past = F.windows.find((w) => w.horizon === "past")!;
  const year = F.windows.find((w) => w.horizon === "year")!;
  const base = { category: "work", depth: "full", meaning: "x", reasoning: "y", facts: ["sun.place", "made.up"], limitations: "", advice: "a", remedy: "Sun" };
  const plan = normalizePlan({ insights: [
    { ...base, screen: "you", window: "" },
    { ...base, screen: "you", window: "", facts: ["nope"] },
    { ...base, screen: "past", window: past.id },
    { ...base, screen: "past", window: past.id },
    { ...base, screen: "past", window: year.id },
    { ...base, screen: "future", window: year.id },
  ] }, F);
  assertEquals(plan.insights.map((i) => i.screen), ["you", "past", "future"]);
  assertEquals(plan.insights[0].facts, ["sun.place"]);
  assertEquals(plan.insights[1].advice, "");
  assertEquals(plan.insights[1].remedy, "");
  assertEquals(normalizePlan(plan, F).insights.map((i) => i.id), plan.insights.map((i) => i.id));
});

Deno.test("deep: one plan, three languages, one review, targeted repair", async () => {
  const log: { name: string; L: DeepLocale; data: Record<string, unknown> }[] = [];
  const gen = fakeGen(log);
  const plan = (await interpret(F, gen))!;
  assertEquals(plan.missing, []);
  const readings = await Promise.all((["en", "te", "hi"] as DeepLocale[]).map((L) => writeReading(exact, F, plan, L, gen)));
  const rs = readings.map((r) => r!);
  for (const r of rs) {
    assert(deepReady(r, r.locale));
    assertEquals(deepChecks(r, F, plan), []);
    assertEquals(cardsOf(r).map((c) => c.id), plan.insights.map((i) => i.id));
  }
  const issues = (await review(F, plan, rs, gen))!;
  assertEquals(issues.length, 1);
  const res = await repair(F, plan, rs, issues, gen);
  assertEquals(res.remaining, []);
  assertEquals(log.filter((l) => l.name === "deep_plan").length, 1);
  assertEquals(log.filter((l) => l.name === "deep_review").length, 1);
  const fixes = log.filter((l) => l.name === "deep_repair");
  assertEquals(fixes.length, 1);
  assert((fixes[0].data.evidence as string[]).length > 0);
  assertEquals(res.readings[0], rs[0]);
  assertEquals(res.readings[1].past, rs[1].past);
});

Deno.test("deep: date-only chart still yields a reading", async () => {
  const f: DeepFacts = buildFacts(dateOnly, NOW);
  const gen = fakeGen();
  const plan = (await interpret(f, gen))!;
  const r = (await writeReading(dateOnly, f, plan, "en", gen))!;
  assert(deepReady(r, "en"));
  assertEquals(deepChecks(r, f, plan), []);
});

Deno.test("deep: checks allow hedging and catch jargon, script and dates", async () => {
  const gen = fakeGen();
  const plan = (await interpret(F, gen))!;
  const r = (await writeReading(exact, F, plan, "en", gen))!;
  const card = r.future[0];
  assertEquals(cardIssues({ ...card, body: ["This may likely bring a change."] }, "en"), []);
  assertEquals(cardIssues({ ...card, body: ["Saturn is in your 10th house."] }, "en")[0].kind, "jargon");
  assertEquals(cardIssues({ ...card, body: ["Hello మీరు"] }, "en")[0].kind, "script");
  assertEquals(cardIssues({ ...card, body: ["Back in 1999 things changed."] }, "en")[0].kind, "timing");
  const i = plan.insights.find((x) => x.id === card.id)!;
  assertEquals(cardIssues({ ...card, end: "2040-01-01" }, "en", F, i)[0].kind, "timing");
  assert(!/no may|three to five/i.test(writerPrompt("en", "you")));
});

Deno.test("deep: owner trial only", () => {
  assert(deepAllowed(STORY_TRIAL_DEFAULT, () => undefined));
  assert(!deepAllowed("someone-else", () => undefined));
  assert(!deepAllowed(STORY_TRIAL_DEFAULT, () => "off"));
});
