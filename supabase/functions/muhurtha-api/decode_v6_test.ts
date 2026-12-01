import { assert, assertEquals } from "jsr:@std/assert@1";
import { BLOCKING6, decode6Flags, decode6Grounding, decodeV6Enabled, starLord, TOPICS, topicRank } from "./decode_v6.ts";
import type { V2Facts } from "./reading_v2.ts";

const ev = (id: string, kind: string, ref: string, houses: number[]) => ({ id, kind, ref, meaning: "m", grahas: [], houses });
const facts = {
  locale: "en", is_child: false, age: 30, life_stage: "adult", subject: { name: null, is_account_owner: true },
  natal: { moon_sign: "Virgo", nakshatra: "Hasta", archetype: { core: "skilled hands", strength: "craft", shadow: "perfectionism" } },
  chart: {
    ref: "lagna", ref_sign: "Capricorn", confidence: { lagna: "exact", d9: true, d10: false }, areas: {}, top: [],
    evidence: [
      ev("lagna", "lagna", "Lagna Capricorn (lord Saturn)", [1]),
      ev("p:saturn", "placement", "Saturn in Capricorn, 1st from Lagna, own, rules the 1st and 2nd", [1, 1, 2]),
      ev("p:moon", "placement", "Moon in Virgo, 9th from Lagna, rules the 7th", [9, 7]),
      ev("p:jupiter", "placement", "Jupiter in Virgo, 9th from Lagna", [9, 12, 3]),
      ev("p:sun", "placement", "Sun in Libra, 10th from Lagna", [10, 8]),
      ev("p:mercury", "placement", "Mercury in Libra, 10th from Lagna", [10, 6, 9]),
      ev("c:moon-jupiter", "conjunction", "Moon with Jupiter in Virgo (9th)", [9]),
      ev("c:sun-mercury", "conjunction", "Sun with Mercury in Libra (10th)", [10]),
    ],
  },
  chapters: [{ chapter_id: 1, md: "Jupiter", ad: "Saturn", period: "x" }], current_chapter_id: 1, story: { themes: [] },
} as unknown as V2Facts;

Deno.test("decode6 flag is off by default", () => {
  Deno.env.delete("DECODE_V6");
  assertEquals(decodeV6Enabled("en"), false);
  Deno.env.set("DECODE_V6", "en");
  assertEquals(decodeV6Enabled("en"), true);
  assertEquals(decodeV6Enabled("te"), false);
  Deno.env.delete("DECODE_V6");
});

Deno.test("decode6 topics cover all twelve houses and rank busy houses first", () => {
  assertEquals(TOPICS.map((t) => t.house), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const r = topicRank(facts);
  assertEquals(r.length, 12);
  assert(["luck_mentors", "career", "self"].includes(r[0]), r.join(","));
  assert(r.slice(0, 3).includes("career"));
});

Deno.test("decode6 grounding: three layers and where each shows", () => {
  const g = decode6Grounding(facts);
  assertEquals(starLord("Hasta"), "Moon");
  assertEquals(g.layers.outer.shows_in_topic, "self");
  assertEquals(g.layers.inner.shows_in_topic, "luck_mentors");
  assertEquals(g.topics.length, 12);
});

Deno.test("decode6 validators: jargon, numbers, Telugu English, fragments", () => {
  const good = { topic_id: "career", headline: "Careful work earns lasting respect", body: "You think clearly and people notice your care. This stretch asks you to keep building patiently.", action: "Finish one important task fully and tell your manager what it achieved." };
  assertEquals(decode6Flags({ topics: [good] }, "en").filter((f) => f.reason !== "missing"), []);
  const bad = { ...good, body: "Saturn in your tenth house gives you 80% focus. Good." };
  const reasons = decode6Flags({ topics: [bad] }, "en").map((f) => f.reason);
  assert(reasons.includes("jargon") && reasons.includes("number") && reasons.includes("fragment"), reasons.join(","));
  const te = { topic_id: "career", headline: "పనిలో నిలకడ", body: "మీరు ఆఫీస్ లో career గురించి ఆలోచిస్తారు. మీ పని అందరికీ నచ్చుతుంది.", action: "ఈ వారం ఒక పని పూర్తి చేయండి." };
  assert(decode6Flags({ topics: [te] }, "te").some((f) => f.reason === "english_in_telugu"));
});

Deno.test("decode6: Telugu bookish words and English loans in Telugu script are blocking", () => {
  const fl = decode6Flags({ profile: { title: "మీ యొక్క బలం", one_liner: "మీకు టైమ్ బాగా తెలుసు అంతే." } as never }, "te");
  const reasons = fl.map((f) => f.reason);
  if (!reasons.includes("bookish")) throw new Error("bookish not flagged");
  if (!fl.some((f) => f.reason === "english_in_telugu" && f.hit === "టైమ్")) throw new Error("loan not flagged");
  if (!BLOCKING6.has("bookish")) throw new Error("bookish not blocking");
});
