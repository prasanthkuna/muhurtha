import { assertEquals } from "jsr:@std/assert@1";
import { vargaSign } from "./vedic_core.ts";
import { HeadlineTap, humanDates, monthOnly, noSemicolon, stanceOf, saturnEventsAhead, normalizeAskQuestion, safetyOf } from "./ask_ai.ts";

// Parashari varga checks (sign index 0 = Aries).
Deno.test("D2 hora: odd sign Leo then Cancer, even sign the reverse", () => {
  assertEquals(vargaSign(5, "D2"), 4); assertEquals(vargaSign(20, "D2"), 3); // Aries
  assertEquals(vargaSign(35, "D2"), 3); assertEquals(vargaSign(50, "D2"), 4); // Taurus
});
Deno.test("D3 drekkana: sign, 5th, 9th", () => {
  assertEquals(vargaSign(30 + 5, "D3"), 1); assertEquals(vargaSign(30 + 15, "D3"), 5); assertEquals(vargaSign(30 + 25, "D3"), 9);
});
Deno.test("D4 chaturthamsa: sign, 4th, 7th, 10th", () => {
  assertEquals([1, 9, 16, 26].map((d) => vargaSign(60 + d, "D4")), [2, 5, 8, 11]);
});
Deno.test("D7 saptamsa: odd from sign, even from 7th", () => {
  assertEquals(vargaSign(0.5, "D7"), 0); assertEquals(vargaSign(29.9, "D7"), 6);
  assertEquals(vargaSign(30.5, "D7"), 7); assertEquals(vargaSign(59.9, "D7"), 1);
});
Deno.test("D9 navamsa: fire Aries, earth Capricorn, air Libra, water Cancer", () => {
  assertEquals([0, 1, 2, 3].map((s) => vargaSign(s * 30 + 0.1, "D9")), [0, 9, 6, 3]);
});
Deno.test("D10 dasamsa: odd from sign, even from 9th", () => {
  assertEquals(vargaSign(0.5, "D10"), 0); assertEquals(vargaSign(30.5, "D10"), 9);
});
Deno.test("D12: 2.5-degree parts from the sign", () => {
  assertEquals(vargaSign(90 + 0.1, "D12"), 3); assertEquals(vargaSign(90 + 29.9, "D12"), 2);
});
Deno.test("safety routing in all languages", () => {
  assertEquals(safetyOf("When will I die?"), "death");
  assertEquals(safetyOf("నా ఆయుష్షు ఎంత?"), "death");
  assertEquals(safetyOf("मेरी मृत्यु कब होगी"), "death");
  assertEquals(safetyOf("Should I buy a lottery ticket this week?"), "gambling");
  assertEquals(safetyOf("లాటరీ తగులుతుందా?"), "gambling");
  assertEquals(safetyOf("क्या सट्टा लगाऊँ?"), "gambling");
  assertEquals(safetyOf("Will my court case go my way?"), "legal");
  assertEquals(safetyOf("Do I have diabetes risk?"), "medical");
  assertEquals(safetyOf("When will I get promoted?"), null);
});
Deno.test("headline tap and normalisation", () => {
  let h = "";
  const t = new HeadlineTap((x) => (h = x));
  t.push('{"kind":"answer","head'); t.push('line":"Yes, mid-2027 \\"looks\\" good"'); t.push(',"why":[]}');
  assertEquals(h, 'Yes, mid-2027 "looks" good');
  assertEquals(normalizeAskQuestion("  When will I MARRY?? "), "when will i marry");
});
Deno.test("ISO dates in user text become words", () => {
  assertEquals(humanDates("Sade Sati begins on 2036-08-27 and runs into 2044-03.", "en"), "Sade Sati begins on Aug 2036 and runs into Mar 2044.");
  assertEquals(humanDates("2036-08 నుంచి", "te"), "ఆగస్టు 2036 నుంచి");
  assertEquals(humanDates("2027-10 से", "hi"), "अक्टूबर 2027 से");
});
Deno.test("Saturn events 30 years ahead, running ones kept, others dropped", () => {
  const D = 86400000, now = Date.UTC(2026, 11, 8);
  const ev = (k: string, who: string, s: number, e: number) => ({ k, who, s, e, breaks: [], revisit: null, signs: [], bindus: [], grade: "mixed" }) as never;
  const out = saturnEventsAhead([
    ev("sade_sati", "Saturn", Date.UTC(2036, 7, 27), Date.UTC(2044, 7, 30)),
    ev("ashtama", "Saturn", Date.UTC(2025, 0, 1), Date.UTC(2027, 0, 1)),
    ev("j_return", "Jupiter", now + D, now + 300 * D),
    ev("sade_sati", "Saturn", Date.UTC(2064, 0, 1), Date.UTC(2071, 0, 1)),
    ev("ardhashtama", "Saturn", Date.UTC(2010, 0, 1), Date.UTC(2012, 0, 1)),
  ], now, 30);
  assertEquals(out.map((o) => [o.event, o.from, o.running_now]), [["ashtama", "2025-01-01", true], ["sade_sati", "2036-08-27", false]]);
});

Deno.test("ask ai: month and year only, every language", () => {
  assertEquals(humanDates("2027-06-03 నుంచి", "te"), "జూన్ 2027 నుంచి");
  assertEquals(humanDates("2027-06-03 से", "hi"), "जून 2027 से");
  assertEquals(monthOnly("2027-06-03"), "2027-06");
  assertEquals(monthOnly("2027-06"), "2027-06");
  assertEquals(monthOnly(""), "");
});
Deno.test("ask ai: labels drop the semicolon", () => {
  assertEquals(noSemicolon("జాగ్రత్తగా కదలండి; అష్టమ శని మళ్లీ మొదలు"), "జాగ్రత్తగా కదలండి, అష్టమ శని మళ్లీ మొదలు");
  assertEquals(noSemicolon("Review terms；carefully"), "Review terms, carefully");
});
Deno.test("ask ai: stance check catches a flipped Telugu verdict", () => {
  assertEquals(stanceOf("2027 can bring a career shift, especially around midyear.", "en"), "pos");
  assertEquals(stanceOf("Next year is not a strong year to change jobs.", "en"), "neg");
  assertEquals(stanceOf("ఉద్యోగం మార్చుకోవడానికి 2027 మీకు అంత బలమైన సంవత్సరం కాదు.", "te"), "neg");
  assertEquals(stanceOf("2027 మధ్యలో ఉద్యోగ మార్పు రావొచ్చు.", "te"), "pos");
  assertEquals(stanceOf("2027 में नौकरी बदलना ठीक नहीं है।", "hi"), "neg");
});
