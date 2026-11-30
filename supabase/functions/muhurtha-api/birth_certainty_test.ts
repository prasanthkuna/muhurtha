import { assert, assertEquals } from "jsr:@std/assert@0.224.0";
import { birthCertainty, candidateStars, certaintyPromptLine } from "./birth_certainty.ts";
Deno.test("certainty: exact time = confirmed, time-dependent ok", () => {
  const c = birthCertainty({ date_of_birth: "1992-10-24", exact_birth_time: "12:34:00", time_bucket: null, janma_nakshatra: null });
  assertEquals(c.time, "exact"); assertEquals(c.star_status, "confirmed"); assert(c.time_dependent_ok); assert(!c.nudge);
});
Deno.test("certainty: user star = confirmed, no time-dependent parts", () => {
  const c = birthCertainty({ date_of_birth: "1990-01-01", exact_birth_time: null, time_bucket: "morning", janma_nakshatra: "Rohini" });
  assertEquals(c.star_status, "confirmed"); assertEquals(c.star?.nakshatra, "Rohini"); assert(!c.time_dependent_ok);
});
Deno.test("certainty: unknown time = likely with share, never fact", () => {
  const c = birthCertainty({ date_of_birth: "1996-03-14", exact_birth_time: null, time_bucket: "unknown", janma_nakshatra: null });
  assertEquals(c.time, "unknown"); assertEquals(c.star_status, "likely"); assert(c.star!.share > 0 && c.star!.share <= 1); assert(c.nudge);
  if (c.star!.share < 0.7 && c.alt) { assert(c.show_both); assertEquals(candidateStars(c).length, 2); }
  assert(certaintyPromptLine(c).includes("likely"));
});
