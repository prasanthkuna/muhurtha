import { assert, assertEquals } from "jsr:@std/assert@1";
import { STAGES, stageInsight } from "./bond_stage.ts";

const PA = { zone: "Asia/Kolkata", lat: 17.385, lng: 78.4867, natalNakshatra: "Hasta", natalRashi: "kanya" };
const PB = { ...PA, natalNakshatra: "Rohini", natalRashi: "vrishabha" };

Deno.test("bond by stage: same koota total for every stage, stage-specific focus and timing, no birth time needed", () => {
  const a = { nak: 12, pada: 2 }, b = { nak: 3, pada: 2 };
  const outs = STAGES.map((s) => stageInsight(a, b, s, { aPlace: PA, bPlace: PB, today: "2026-12-01", approximate: true }));
  const totals = new Set(outs.map((o) => o.total));
  assertEquals(totals.size, 1, "ashtakoota total is unchanged by stage");
  assertEquals(outs[3].focus[0], "nadi");
  assertEquals(outs[0].timing.kind, "self_days");
  assertEquals(outs[2].timing.kind, "talk_days");
  assertEquals(outs[3].timing.kind, "marriage_days");
  assertEquals(outs[4].timing.kind, "couple_days");
  for (const o of outs) {
    assert(o.strengths.length + o.friction.length > 0);
    for (const d of o.timing.dates) assert(d > "2026-12-01");
  }
  // Without places (no chart for either), still works: patterns only.
  const bare = stageInsight(a, b, "dating");
  assertEquals(bare.timing.dates.length, 0);
  assert(["natural", "learnable", "translate"].includes(bare.communication));
});
