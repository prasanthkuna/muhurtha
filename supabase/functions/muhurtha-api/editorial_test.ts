import { assert, assertEquals } from "jsr:@std/assert@1";
import { buildGuide, buildRequests, clipChapterTransit, editorialProse, handoffFacts } from "./life_guide.ts";
import { natalGrahas } from "./grahas.ts";
import { buildChart, type TEvent } from "./vedic_core.ts";
import { precisionLines, spineText } from "./spine.ts";

Deno.test("chapter transit cannot extend outside its host or carry out-of-range pauses", () => {
  const transit = { k: "sade_sati", s: 20, e: 80, breaks: [{ s: 52, e: 57 }, { s: 75, e: 77 }], revisit: { s: 90, e: 92 } } as TEvent;
  const got = clipChapterTransit(transit, 10, 54);
  assertEquals(got?.s, 20);
  assertEquals(got?.e, 54);
  assertEquals(got?.breaks, [{ s: 52, e: 54 }]);
  assertEquals(got?.revisit, null);
  assertEquals(clipChapterTransit(transit, 81, 85), null);
});

Deno.test("the writer sees the adjacent chapter facts and leaves dates to the screen", () => {
  const now = Date.parse("2026-12-15T06:00:00Z");
  const birth = Date.parse("1990-06-15T01:00:00Z");
  const n = natalGrahas(new Date(birth), 17.385, 78.4867, true);
  const c = buildChart({ grahas: n.grahas, lagnaLon: n.lagna?.lon ?? null, exact: true, birth });
  const g = buildGuide(c, now);
  const h = handoffFacts(g);
  assert(h);
  assertEquals(h.next_id, g.phases.find((p) => p.key === "next")?.ad_id);
  assert(buildRequests(g, "en").some((p) => p.user.includes("HANDOFF") && p.user.includes(h.next_id)));
  assert(buildRequests(g, "te").some((p) => p.system.includes("Dates belong to the app")));
});

Deno.test("uncertain star doesn't suppress a stable Moon sign or leak approximate dates", () => {
  const precision = { exact: false, plausibleNaks: [1, 2], plausibleSigns: [1], conflict: false, state: "inferred", dashaStable: true, bhuktiStable: false };
  assert(!precisionLines(precision).some((x) => /no Moon-sign based claims/.test(x)));
  const s = spineText({ version: "test", precision, portrait: [], balance_planets: [], chapter: {
    md: "Jupiter", ad: "Saturn", start_iso: "2026-01-01", end_iso: "2028-06-01",
    when_en: "January 2026", when_te: "2026", feel_en: "unknown", feel_te: "unknown", open_en: "June 2028", open_te: null, heavy_en: null, heavy_te: null,
  } });
  assert(!/January 2026|June 2028|ACTIVE CHAPTER/.test(s));
});

Deno.test("narrative omits date chips and does not echo the action's preceding story", () => {
  assertEquals(editorialProse("Keep a short list. January 2027 brings progress. Keep a short list."), "Keep a short list.");
  assertEquals(editorialProse("Keep a short list. Read it before the meeting.", "Keep a short list."), "Read it before the meeting.");
  assertEquals(editorialProse("జూన్ ౨౦౨౭లో పని పెరుగుతుంది. ముందుగా చిన్న పని పూర్తి చేయండి."), "ముందుగా చిన్న పని పూర్తి చేయండి.");
});
