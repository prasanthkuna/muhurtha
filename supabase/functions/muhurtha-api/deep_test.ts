import { assert, assertEquals } from "jsr:@std/assert@1";
import { resolveBirth, resolveWindow } from "./birth_resolution.ts";
import { buildChart, type Chart, NAK_EN, YR } from "./vedic_core.ts";
import { NAKSHATRAS } from "./vimshottari.ts";
import { buildFacts, CATEGORIES, DAY, type DeepFacts, isoDay, yogaQuality } from "./deep_facts.ts";
import { STAR_BEHAVIOUR, STAR_RULES, starRules } from "./deep_rules.ts";
import { deepRunner, type LlmApi } from "./deep_llm.ts";
import type { CreateResponseInput, ResponseObject } from "./openai_responses.ts";
import {
  cardIssues, cardsOf, deepAllowed, deepChecks, deepReady, type DeepLocale, type Generate, interpret, interpretPayload, normalizePlan,
  ageLabel, deepHorizon, fixScript, interpretPrompt, REVIEW_PROMPT, type DeepPlan, type DeepReading, type Issue, repair, review, timelineGaps, whenLabel, windowOf, writeDeep, writeReading, writerPrompt,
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
  const say: Record<DeepLocale, string> = { en: "People trust you with careful work.", te: "మీరు జాగ్రత్తగా పని చేస్తారని అందరూ నమ్ముతారు.", hi: "लोग आपको ध्यान से काम करने वाला मानते हैं।" };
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
    if (f.dates === "stage") assertEquals(whenLabel(p, f, "en"), "Childhood");
    else assert(whenLabel(p, f, "en").startsWith("Around"));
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

Deno.test("deep: yogas name weaknesses once and report only checked conditions", () => {
  for (const x of F.facts.filter((y) => y.kind === "yoga")) assert(!x.text.includes("Cancellation: none found"));
  const c = structuredClone(exact);
  c.planets.Jupiter.dignity = "enemy";
  c.planets.Jupiter.combust = true;
  const q = yogaQuality(c, { key: "gajakesari", name: "Gajakesari", planets: ["Jupiter", "Moon"], houses: [1, 1], cond: "", weak: "combust, Jupiter in an unfriendly sign" });
  assertEquals(q.weak.filter((w) => w === "Jupiter in enemy sign").length, 1);
  assert(q.weak.includes("Jupiter combust"));
  assert(q.weak.every((w) => /^(Sun|Moon|Mars|Mercury|Jupiter|Venus|Saturn)/.test(w)));
  assert(q.checked.startsWith("Checked conditions"));
  const other = yogaQuality(c, { key: "chandra_mangala", name: "Chandra-Mangala", planets: ["Moon", "Mars"], houses: [1, 1], cond: "", weak: "" });
  assert(other.checked.includes("No separate cancellation rule was checked"));
});

Deno.test("deep: inexact charts carry no Lagna functional roles", () => {
  for (const c of [approx, knownStar, dateOnly]) {
    const f = buildFacts(c, NOW);
    for (const x of f.facts.filter((y) => y.kind === "house")) {
      assert(!/functional benefic|functional malefic|Yogakaraka|Lagna lord/.test(x.text), x.text);
      assert(x.text.includes("no Lagna functional role"));
    }
  }
  assert(!F.facts.find((x) => x.id === "sun.house")!.text.includes("no Lagna functional role"));
});

Deno.test("deep: transits use real ingresses and the full climate; chapters stay continuous", () => {
  const tr = F.facts.filter((x) => x.kind === "transit");
  const edges = [exact.birth, NOW - 40 * DAY, NOW + 200 * DAY, NOW - 12 * YR, NOW + 6 * YR].map((t) => isoDay(t, F.zone));
  for (const x of tr) for (const e of edges) assert(!x.text.includes(` ${e} to `) && !x.text.includes(` to ${e}:`), x.text);
  for (const w of F.windows.filter((y) => y.horizon === "year")) {
    const tw = F.facts.find((x) => x.kind === "transit_window" && w.facts.includes(x.id))!;
    assert(tw.text.includes(isoDay(w.s, F.zone) + " to "));
    assert(tw.text.includes(" to " + isoDay(w.e, F.zone) + " "));
  }
  for (let k = 0; k < 12; k++) {
    const now = NOW + k * 97 * DAY;
    const f = k ? buildFacts(exact, now) : F;
    const ch = f.windows.filter((w) => w.horizon === "chapter");
    assertEquals(ch[0].s, now + 365 * DAY);
    for (let i = 1; i < ch.length; i++) assertEquals(ch[i].s, ch[i - 1].e);
    assertEquals(ch[ch.length - 1].e, now + 6 * YR);
  }
});

Deno.test("deep: nakshatra and pada carry traditional references", () => {
  for (const n of NAK_EN) assert(STAR_RULES[n], n);
  assert(starRules(F).startsWith("- "));
  assert(/pada [1-4], (dharma|artha|kama|moksha) pada in the \w+ navamsa/.test(F.facts.find((x) => x.id === "moon.star")!.text));
});

Deno.test("deep: uncertain timing insights are kept and ages stay broad", () => {
  const f = buildFacts(dateOnly, NOW);
  assertEquals(f.dates, "stage");
  const w = f.windows.find((x) => x.horizon === "past")!;
  const md = w.facts.find((id) => f.facts.find((x) => x.id === id)!.certainty === "uncertain")!;
  assert(md);
  const base = { category: "work", depth: "full", meaning: "x", reasoning: "y", facts: [md], limitations: "", advice: "", remedy: "none" };
  const plan = normalizePlan({ insights: [{ ...base, screen: "past", window: w.id }, { ...base, screen: "you", window: "" }] }, f);
  assertEquals(plan.insights.length, 1);
  assert(plan.insights[0].limitations);
  assert(plan.insights[0].facts.length > 1);
  assertEquals(normalizePlan(plan, f).insights, plan.insights);
  for (const x of f.windows.filter((y) => y.horizon === "past" || y.horizon === "chapter")) {
    for (const L of ["en", "te", "hi"] as DeepLocale[]) assert(!/\d/.test(whenLabel(x, f, L)), whenLabel(x, f, L));
    assert(!/\d/.test(ageLabel(x, f)));
  }
  for (const x of f.facts.filter((y) => y.kind === "mahadasha")) assert(!/\d/.test(x.text), x.text);
});

Deno.test("deep: grouped past periods keep the timeline continuous", async () => {
  const past = F.windows.filter((w) => w.horizon === "past");
  const base = { category: "work", depth: "brief", meaning: "x", reasoning: "y", facts: ["sun.place"], limitations: "", advice: "", remedy: "none", screen: "past" };
  const insights = [{ ...base, window: past[0].id, through: past[2].id }, ...past.slice(3).map((w) => ({ ...base, window: w.id }))];
  const plan = normalizePlan({ insights }, F);
  assertEquals(plan.missing.filter((m) => m.startsWith("past_")), []);
  const g = plan.insights.find((i) => i.window === past[0].id)!;
  assertEquals(g.through, past[2].id);
  assertEquals(windowOf(g, F)!.e, past[2].e);
  assertEquals(normalizePlan(plan, F).insights, plan.insights);
  const r = (await writeReading(exact, F, plan, "en", fakeGen()))!;
  const card = r.past.find((c) => c.id === g.id)!;
  assertEquals(card.end, isoDay(past[2].e, F.zone));
  assertEquals(deepChecks(r, F, plan), []);
  // The latest period stays on its own and groups are capped.
  const n = past.length;
  const tail = normalizePlan({ insights: [{ ...base, window: past[n - 2].id, through: past[n - 1].id }] }, F);
  assertEquals(tail.insights[0].through, undefined);
  const long = normalizePlan({ insights: [{ ...base, window: past[0].id, through: past[6].id }] }, F);
  assertEquals(long.insights[0].through, past[2].id);
  assert(timelineGaps(long).includes(past[3].id));
});

Deno.test("deep: writer, review and repair see the evidence and can correct an insight", async () => {
  const log: { name: string; L: DeepLocale; data: Record<string, unknown> }[] = [];
  const base = fakeGen(log);
  const gen: Generate = async (L, name, s, data, schema, b) => {
    if (name === "deep_fix_insight") { log.push({ name, L, data: JSON.parse(data) }); return { meaning: "Corrected.", reasoning: "r", facts: ["moon.place"], limitations: "", advice: "", remedy: "none" }; }
    return base(L, name, s, data, schema, b);
  };
  const plan = (await interpret(F, gen))!;
  const rs = [(await writeReading(exact, F, plan, "en", gen))!, (await writeReading(exact, F, plan, "te", gen))!];
  const w = log.find((l) => l.name === "deep_write_future")!.data.insights as { reasoning: string; facts: string[]; timing: string[] }[];
  assert(w[0].reasoning && w[0].facts.length && w[0].timing.length);
  await review(F, plan, rs, gen);
  const rv = log.find((l) => l.name === "deep_review")!.data.insights as { screen: string; timing?: string[] }[];
  assert(rv.find((i) => i.screen === "future")!.timing!.length);
  const target = plan.insights.find((i) => i.screen === "future")!;
  const res = await repair(F, plan, rs, [{ id: target.id, locale: "en", kind: "facts", issue: "Wrong.", fix_insight: true }], gen);
  assertEquals(res.corrected, [target.id]);
  assertEquals(res.plan.insights.find((i) => i.id === target.id)!.meaning, "Corrected.");
  assertEquals(res.plan.insights.map((i) => i.id), plan.insights.map((i) => i.id));
  assertEquals(res.repaired.sort(), [`en:${target.id}`, `te:${target.id}`]);
  assertEquals(res.remaining, []);
  const fix = log.find((l) => l.name === "deep_repair")!.data;
  assert((fix.evidence as string[]).some((e) => e.startsWith("ad.") || e.startsWith("t.") || e.startsWith("pd.")));
});

Deno.test("deep: repairs run at most three at a time", async () => {
  const base = fakeGen();
  const plan = (await interpret(F, base))!;
  const r = (await writeReading(exact, F, plan, "en", base))!;
  let live = 0, peak = 0;
  const gen: Generate = async (...a) => {
    if (a[1] === "deep_repair") { live++; peak = Math.max(peak, live); await new Promise((ok) => setTimeout(ok, 2)); live--; }
    return base(...a);
  };
  const issues: Issue[] = plan.insights.slice(0, 8).map((i) => ({ id: i.id, locale: "en", kind: "language", issue: "x" }));
  await repair(F, plan, [r], issues, gen);
  assertEquals(peak, 3);
});

function fakeLlm(gen: Generate, hold = false) {
  const store = new Map<string, ResponseObject>();
  const sent: CreateResponseInput[] = [];
  let t = Date.now();
  const state = { hold };
  const api: LlmApi = {
    clock: () => t,
    sleep: async (ms) => { t += ms; },
    create: async (input) => {
      sent.push(input);
      const id = `resp_${sent.length}`;
      const L = (input.promptCacheKey ?? "deep:en").split(":")[1] as DeepLocale;
      const out = await gen(L, input.schemaName!, input.system, input.user, input.schema!, input.maxOutputTokens!);
      const done: ResponseObject = { id, status: out ? "completed" : "failed", output_text: out ? JSON.stringify(out) : null, usage: null, error: null, incomplete_reason: null, metadata: input.metadata };
      store.set(id, done);
      return { ...done, status: "queued", output_text: null };
    },
    retrieve: async (id) => { const r = store.get(id)!; return state.hold ? { ...r, status: "in_progress", output_text: null } : r; },
  };
  return { api, sent, state };
}

Deno.test("deep: background calls resume without starting again", async () => {
  const llm = fakeLlm(async () => ({ a: "b" }), true);
  const mk = (jobs = {}) => deepRunner({ admin: null, profileId: "p", readingFor: () => "r", source: "s", jobs, deadline: llm.api.clock() + 20_000, api: llm.api });
  const one = mk();
  assertEquals(await one.gen("en", "deep_plan", "s", "d", {}, 100), null);
  assert(one.pending());
  assertEquals(llm.sent[0].verbosity, "medium");
  assertEquals(llm.sent[0].background, true);
  llm.state.hold = false;
  const two = mk(one.jobs);
  assertEquals(await two.gen("en", "deep_plan", "s", "d", {}, 100), { a: "b" });
  assertEquals(llm.sent.length, 1);
});

function fakeAdmin(o: { source?: string; family?: boolean; mixed?: boolean } = {}) {
  const bi = { id: "b1", profile_id: STORY_TRIAL_DEFAULT, source: o.source ?? "user_input", date_of_birth: DATE, birth_place: "x", birth_input_mode: "exact_time", exact_birth_time: "08:50", time_bucket: null, janma_nakshatra: null, nakshatra_pada: null, birth_timezone: "Asia/Kolkata", birth_lat: 16.5, birth_lng: 80.6 };
  const rows = ["en", "te"].map((locale, k) => ({ id: `r${k}`, profile_id: STORY_TRIAL_DEFAULT, locale, status: "ready", content: { v7: { story: { keep: true } } }, birth_input_id: o.mixed && k ? "b2" : "b1", updated_at: "u", is_child: false }));
  const writes: Record<string, unknown>[] = [];
  const from = (table: string) => {
    let upd: Record<string, unknown> | null = null;
    const result = () => {
      if (upd) { writes.push(upd); return { data: [{ id: "x" }], error: null }; }
      if (table === "readings") return { data: rows, error: null };
      if (table === "chart_profiles") return { data: o.family ? [{ id: "c" }] : [], error: null };
      return { data: [], error: null };
    };
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "in", "limit"]) q[m] = () => q;
    q.update = (u: Record<string, unknown>) => { upd = u; return q; };
    q.insert = () => Promise.resolve({ error: null });
    q.maybeSingle = () => Promise.resolve({ data: table === "birth_inputs" ? bi : rows[0], error: null });
    q.then = (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve(result()).then(ok, no);
    return q;
  };
  return { admin: { from } as never, writes };
}

Deno.test("deep: staged generation and safe saving", async () => {
  const ids = ["r0", "r1"];
  const now = new Date(NOW).toISOString();
  const { admin, writes } = fakeAdmin();
  const llm = fakeLlm(fakeGen(), true);
  const call = (opts: Parameters<typeof writeDeep>[2], a = admin) => writeDeep(a, ids, { now, llm: llm.api, budgetMs: 200_000, ...opts }) as Promise<Record<string, unknown>>;
  assertEquals((await call({ stage: "all" })).error, "unknown_stage");
  assertEquals((await call({})).error, "unknown_stage");
  assertEquals((await call({ stage: "facts" }, fakeAdmin({ mixed: true }).admin)).error, "mixed_birth_inputs");
  assertEquals((await call({ stage: "facts" }, fakeAdmin({ source: "chart_profile" }).admin)).error, "family_chart");
  assertEquals((await call({ stage: "facts" }, fakeAdmin({ family: true }).admin)).error, "family_chart");
  const first = await call({ stage: "plan" });
  assertEquals(first.pending, true);
  llm.state.hold = false;
  const plan = (await call({ stage: "plan", jobs: first.jobs })).plan as DeepPlan;
  assert(plan.source);
  assertEquals(llm.sent.length, 1);
  const preview = (await call({ stage: "write", plan })).preview as DeepReading[];
  assertEquals((await call({ stage: "save", preview, dryRun: false })).error, "plan_required");
  assertEquals((await call({ stage: "save", plan: { ...plan, source: "other" }, preview, dryRun: false })).error, "plan_mismatch");
  assertEquals((await call({ stage: "save", plan, preview: preview.map((p) => ({ ...p, source: "other" })), dryRun: false })).error, "preview_mismatch");
  const drop = plan.insights.find((i) => i.screen === "past")!.id;
  const gappy = { ...plan, insights: plan.insights.filter((i) => i.id !== drop) };
  const gappyPreview = preview.map((p) => ({ ...p, past: p.past.filter((c) => c.id !== drop) }));
  assertEquals((await call({ stage: "save", plan: gappy, preview: gappyPreview, dryRun: false })).error, "timeline_incomplete");
  assertEquals(writes.length, 0);
  const saved = await call({ stage: "save", plan, preview, dryRun: false });
  assertEquals(saved.ok, true);
  assertEquals(writes.length, 2);
  const v7 = (writes[0].content as { v7: Record<string, unknown> }).v7;
  assertEquals(v7.story, { keep: true });
  assert(v7.deep);
});

Deno.test("deep: prompts ask for direct, concrete readings and keep caveats from the writer", async () => {
  const p = interpretPrompt(F);
  assert(!p.includes("as possibilities"));
  assert(p.includes("no fixed number of insights per category"));
  for (const L of ["en", "te", "hi"] as DeepLocale[]) {
    const w = writerPrompt(L, "you");
    assert(!/uncertainty such as may|Speak of possibilities|its limitations/.test(w));
  }
  assert(writerPrompt("te", "past").includes("ZERO Tamil"));
  for (const k of ["generic", "hedging", "disclaimer", "filler", "repetition"]) assert(REVIEW_PROMPT.includes(k + ":"), k);
  for (const n of NAK_EN) assert(STAR_BEHAVIOUR[n], n);
  const log: { name: string; L: DeepLocale; data: Record<string, unknown> }[] = [];
  const gen = fakeGen(log);
  const plan = (await interpret(F, gen))!;
  assert(plan.insights.filter((i) => i.screen === "you").every((i) => !i.advice && !i.remedy));
  assert(plan.insights.some((i) => i.screen === "future" && i.advice));
  await writeReading(exact, F, plan, "en", gen);
  for (const w of log.filter((x) => x.name.startsWith("deep_write_"))) for (const i of w.data.insights as Record<string, unknown>[]) assert(!("limitations" in i));
  const payload = JSON.parse(interpretPayload(F));
  assert(payload.yogas.length && payload.chart.length && payload.timing.length);
  assert(F.facts.some((x) => x.kind === "antardasha" && x.text.includes("switches on")));
});

Deno.test("deep: Telugu script drift gets one targeted fix", async () => {
  const gen = fakeGen();
  const plan = (await interpret(F, gen))!;
  const calls: string[] = [];
  const drift: Generate = async (L, name, s, data, schema, b) => {
    if (name === "deep_script_fix") {
      calls.push(name);
      const lines = JSON.parse(data).lines as { i: number }[];
      return { lines: lines.map((x) => ({ i: x.i, text: "మీరు జాగ్రత్తగా పని చేస్తారు." })) };
    }
    const out = await gen(L, name, s, data, schema, b);
    if (name === "deep_write_you") (out!.cards as { body: string[] }[])[0].body = ["మీరు జాగ్రత్తగా வேலை చేస్తారు."];
    return out;
  };
  const r = (await writeReading(exact, F, plan, "te", drift))!;
  assertEquals(calls.length, 1);
  assertEquals(deepChecks(r, F, plan), []);
  const stuck = await fixScript([{ ...r.you[0], title: "வேலை" }], "te", async () => ({ lines: [{ i: 0, text: "வேலை" }] }));
  assertEquals(cardIssues(stuck[0], "te")[0].kind, "script");
});

Deno.test("deep: shorter chart horizon keeps the same facts", () => {
  const bi = { id: "t", profile_id: "t", date_of_birth: DATE, birth_place: "x", birth_input_mode: "exact_time", exact_birth_time: "08:50", time_bucket: null, janma_nakshatra: null, nakshatra_pada: null, birth_timezone: "Asia/Kolkata", birth_lat: 16.5, birth_lng: 80.6 };
  const { natal } = resolveBirth(bi as never);
  const birth = Date.parse(natal.at);
  const c = buildChart({ grahas: natal.grahas, lagnaLon: natal.lagna!.lon, exact: true, birth }, deepHorizon(birth, NOW));
  c.resolution = exact.resolution;
  assertEquals(buildFacts(c, NOW), F);
});
