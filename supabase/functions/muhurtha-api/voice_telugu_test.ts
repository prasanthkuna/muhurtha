import { assert, assertEquals } from "jsr:@std/assert@1";
import { hasForeignIndicScript, readingV5Enabled } from "./reading_v5.ts";
import { validateBond } from "./bond_core.ts";
import { buildChart } from "./vedic_core.ts";
import { natalGrahas } from "./grahas.ts";
import { buildForecast } from "./forecast.ts";
import { TE_BARE_IMPERATIVE_RE } from "./voice.ts";

Deno.test("reading-v5 is enabled by default for en, te, and hi", () => {
  assertEquals(readingV5Enabled("en"), true);
  assertEquals(readingV5Enabled("te"), true);
  assertEquals(readingV5Enabled("hi"), true);
});

Deno.test("hasForeignIndicScript catches Tamil and Devanagari inside Telugu, passes pure Telugu", () => {
  assertEquals(hasForeignIndicScript("డబ్బు విషయంలో చిన్న తప్పును సరిచేసి முன்னேறండి", "te"), true);
  assertEquals(hasForeignIndicScript("பயனில்லாத சந்தாவை நீக்குங்கள்", "te"), true);
  assertEquals(hasForeignIndicScript("తెలుగు వాక్యంలో हिंदी शब्द", "te"), true);
  assertEquals(hasForeignIndicScript("ఈ నెలలో మీకు మంచి ఊరట దొరుకుతుంది. ప్రశాంతంగా అడుగు వేయండి.", "te"), false);
  assertEquals(hasForeignIndicScript("यह साफ़ हिंदी वाक्य है।", "hi"), false);
  assertEquals(hasForeignIndicScript("यह తెలుగు मिलावट है।", "hi"), true);
  assertEquals(hasForeignIndicScript("Plain English.", "en"), false);
});

Deno.test("validateBond fatally rejects Tamil-tainted Telugu bond readings", () => {
  const sample = {
    headline: "మీ ఇద్దరి మధ్య బలమైన అవగాహన ఉంది.",
    summary: "కలిసి నిర్ణయాలు తీసుకోండి. பயனில்லாத சந்தாவை நீக்குங்கள்.",
    partners: [{ who: "a", line: "నిలకడ" }, { who: "b", line: "ఓపిక" }],
    kootas: Array.from({ length: 8 }, (_, i) => ({ koota_id: `k${i}`, line: "మంచి పొంతన" })),
    share_line: "మంచి జోడీ",
  };
  const v = validateBond(sample, "te", "match");
  assertEquals(v.ok, false);
  assert(v.fatal.includes("foreign_indic_script"), JSON.stringify(v.fatal));
});

Deno.test("buildForecast returns striking localized past & exact per-category mitigation + practice + proof", () => {
  const birth = new Date("1985-06-19T13:10:00Z");
  const n = natalGrahas(birth, 13.0827, 80.2707, true);
  const c = buildChart({ grahas: n.grahas, lagnaLon: n.lagna?.lon ?? null, exact: true, birth: birth.getTime() });
  const f = buildForecast(c, Date.parse("2026-12-19T06:00:00Z"), { zone: "Asia/Kolkata", latitude: 17.385, longitude: 78.4867 });

  assert(f.past.length >= 4, "expected at least 4 past turning points");
  for (const p of f.past) {
    assert(p.text.en.length > 20 && p.text.te.length > 20 && p.text.hi.length > 20);
    assert(p.proof && p.proof.en.length > 5 && p.proof.te.length > 5 && p.proof.hi.length > 5);
    assertEquals(hasForeignIndicScript(p.text.te, "te"), false, p.text.te);
    assertEquals(TE_BARE_IMPERATIVE_RE.test(p.text.te), false, p.text.te);
  }

  assertEquals(f.areas.length, 5);
  for (const a of f.areas) {
    assertEquals(a.mitigate.length, 2, `${a.id} should have 2 mitigation steps`);
    assert(a.practice.en.length > 20 && a.practice.te.length > 20 && a.practice.hi.length > 20);
    assert(a.proof.en.length > 10 && a.proof.te.length > 10 && a.proof.hi.length > 10);
    for (const m of a.mitigate) {
      assertEquals(hasForeignIndicScript(m.te, "te"), false, m.te);
      assertEquals(TE_BARE_IMPERATIVE_RE.test(m.te), false, m.te);
    }
    assertEquals(hasForeignIndicScript(a.practice.te, "te"), false, a.practice.te);
    assertEquals(TE_BARE_IMPERATIVE_RE.test(a.practice.te), false, a.practice.te);
  }
});
