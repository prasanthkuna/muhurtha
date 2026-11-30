import { assert, assertEquals, assertThrows } from "jsr:@std/assert@1";
import { assertNoFamilyDates, familyOutlook, familyTimingProblem, memberTiming, parentChildMatch } from "./family.ts";
import { vimshottariMahadashas } from "./vimshottari.ts";

Deno.test("family outlook: three phase themes, never a date; validator catches pregnancy timing in en/te/hi", () => {
  const segs = vimshottariMahadashas(new Date("1990-05-10T01:00:00Z"), 12, 2, 0.4);
  const ph = familyOutlook(segs, new Date("2026-12-01T00:00:00Z"));
  assertEquals(ph.map((p) => p.slot), ["now", "next", "later"]);
  assertNoFamilyDates(ph);
  assert(!/\d/.test(JSON.stringify(ph)), "no digits at all in the outlook payload");
  assertThrows(() => assertNoFamilyDates([{ slot: "now", lord: "Jupiter", theme: "2027" }]));
  assertThrows(() => assertNoFamilyDates([{ slot: "now", lord: "Jupiter", theme: "march" }]));
  // Every lord name passes (Mars must not look like a month).
  for (const lord of ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"]) assertNoFamilyDates([{ slot: "now", lord, theme: "rest_inner" }]);
  for (const bad of [
    "You may conceive in March 2027.",
    "Pregnancy is likely during the Jupiter period.",
    "The baby will come next year.",
    "2027లో గర్భం వచ్చే అవకాశం ఉంది.",
    "గురు దశలో సంతాన ప్రాప్తి ఉంటుంది.",
    "अगले साल गर्भधारण का योग है।",
    "गुरु की दशा में संतान प्राप्ति होगी।",
  ]) assert(familyTimingProblem(bad), bad);
  for (const ok of ["This is a good phase to support each other at home.", "ఇంట్లో ఒకరికొకరు తోడుగా ఉండే సమయం.", "Talk to your doctor about health questions."]) {
    assert(!familyTimingProblem(ok), ok);
  }
  const mt = memberTiming(segs, new Date("2026-12-01T00:00:00Z"))!;
  assert(mt.md && mt.ad && /^\d{4}-\d{2}$/.test(mt.next_month ?? ""));
  const pc = parentChildMatch({ nak: 12, pada: 2 }, { nak: 3, pada: 1 }, true);
  assert(pc.total >= 0 && pc.total <= 36);
});
