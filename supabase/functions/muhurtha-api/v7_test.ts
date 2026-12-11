import { assert, assertEquals } from "jsr:@std/assert@1";
import { buildCards, luckyFromChart, moonDays, signatures, whyLine } from "./v7_cards.ts";
import type { V2Facts } from "./reading_v2.ts";

const ev = (id: string, kind: string, ref: string) => ({ id, kind, ref, meaning: "" });
const FIX = {
  chart: { ref: "lagna", ref_sign: "Capricorn", evidence: [
    ev("lagna", "lagna", "Lagna Capricorn (lord Saturn)"),
    ev("p:sun", "placement", "Sun in Libra, 10th from Lagna, debilitated, rules the 8th"),
    ev("p:moon", "placement", "Moon in Virgo, 9th from Lagna, friendly, rules the 7th"),
    ev("p:mars", "placement", "Mars in Gemini, 6th from Lagna, enemy, rules the 4th and 11th"),
    ev("p:mercury", "placement", "Mercury in Libra, 10th from Lagna, friendly, rules the 6th and 9th"),
    ev("p:jupiter", "placement", "Jupiter in Virgo, 9th from Lagna, enemy, rules the 12th and 3rd"),
    ev("p:venus", "placement", "Venus in Scorpio, 11th from Lagna, neutral, rules the 5th and 10th"),
    ev("p:saturn", "placement", "Saturn in Capricorn, 1st from Lagna, own, rules the 1st and 2nd"),
    ev("p:rahu", "placement", "Rahu in Sagittarius, 12th from Lagna"),
    ev("p:ketu", "placement", "Ketu in Gemini, 6th from Lagna"),
    ev("h4", "lordship", "4th lord Mars sits in the 6th"), ev("h5", "lordship", "5th lord Venus sits in the 11th"),
    ev("h7", "lordship", "7th lord Moon sits in the 9th"), ev("h10", "lordship", "10th lord Venus sits in the 11th"),
    ev("c:sun-mercury", "conjunction", "Sun with Mercury in Libra (10th), 23° apart"),
    ev("c:moon-jupiter", "conjunction", "Moon with Jupiter in Virgo (9th), 7° apart"),
    ev("c:mars-ketu", "conjunction", "Mars with Ketu in Gemini (6th), 26° apart"),
    ev("a:saturn>10", "aspect", "Saturn aspects the 10th (Sun, Mercury)"), ev("a:saturn>7", "aspect", "Saturn aspects the 7th"),
    ev("y:sasa", "yoga", "Saturn own in Capricorn, 1st from Lagna (a kendra)"),
    ev("y:gajakesari", "yoga", "Jupiter 1st from the Moon"),
    ev("y:budha_aditya", "yoga", "Sun and Mercury together in Libra"),
    ev("y:yogakaraka:venus", "yoga", "Venus rules the 5th and 10th (kendra + trikona) for Capricorn Lagna"),
    ev("d9:moon", "d9", "Moon exalted in the navamsa (Taurus)"),
    ev("md:jupiter", "dasha", "Mahadasha lord Jupiter: natal Virgo"), ev("ad:saturn", "dasha", "Antardasha lord Saturn: natal Capricorn"),
    ev("t:saturn", "transit", "Saturn now transits Pisces: 7th from the natal Moon, 3rd from Lagna"),
  ] },
  natal: { moon_sign: "Virgo" },
} as unknown as V2Facts;

Deno.test("v7 cards parse planets, houses, yogas, time", () => {
  const c = buildCards(FIX);
  assertEquals(c.lagna_sign, "capricorn");
  assertEquals(c.planets.Sun.house, 10); assertEquals(c.planets.Sun.dignity, "debilitated");
  assertEquals(c.planets.Saturn.rules, [1, 2]);
  assertEquals(c.houses[4].lord, "Venus"); assertEquals(c.houses[4].lord_house, 11);
  assert(c.planets.Moon.with.includes("Jupiter"));
  assertEquals(c.time.md, "Jupiter"); assertEquals(c.time.ad, "Saturn");
  assertEquals(c.time.transits[0].house, 3);
});
Deno.test("v7 signatures put the strong combinations first", () => {
  const s = signatures(buildCards(FIX), 6).map((x) => x.planet);
  assertEquals(s[0], "Saturn");
  for (const p of ["Saturn", "Venus", "Moon", "Jupiter"]) assert(s.includes(p as never), p);
});
Deno.test("v7 why lines never name a planet, sign or house number", () => {
  const c = buildCards(FIX);
  for (const id of c.ids) for (const L of ["en", "te", "hi"] as const) {
    const w = whyLine(id, c, L);
    if (!w) continue;
    assert(!/\b(Sun|Moon|Mars|Mercury|Jupiter|Venus|Saturn|Rahu|Ketu|Capricorn|Libra|Virgo|house)\b/.test(w), `${id} ${L}: ${w}`);
    assert(!/[0-9]/.test(w), `${id} ${L}: ${w}`);
  }
  for (const L of ["en", "te"] as const) for (const id of c.ids) {
    const w = whyLine(id, c, L, "a") ?? "";
    assert(!/[;"“”]|మూడ్/.test(w), `${id} ${L}: ${w}`);
  }
  // Same fact, different cards: wording varies.
  const set = new Set(["a", "b", "c", "d", "e", "f"].map((s) => whyLine("p:sun", c, "en", s)));
  assert(set.size > 1);
});
Deno.test("v7 lucky comes from the chart (rising ruler + ally)", () => {
  const l = luckyFromChart(buildCards(FIX), "en");
  assertEquals(l.days, ["Saturday", "Friday"]); assertEquals(l.numbers, [8, 6]);
});
Deno.test("v7 moon days give a house for every date", () => {
  const d = moonDays(buildCards(FIX), "2026-12-01", 31);
  assertEquals(d.length, 31);
  assertEquals(d[0].house, 8); // Moon in Leo on 1 Dec 2026 → 8th from a Capricorn rising sign
  assert(d.every((x) => x.house >= 1 && x.house <= 12));
});
Deno.test("v7.1 readability helpers", async () => {
  const { fkGrade } = await import("./v7.ts");
  assert(fkGrade("You keep going when others stop. That quiet push is your gift.") < 6);
  assert(fkGrade("Your extraordinarily methodical temperament consistently prioritises comprehensive organisational responsibilities.") > 12);
});

Deno.test("v7 why line never says an area is tied to itself", () => {
  const c = buildCards(FIX);
  c.houses[2] = { ...c.houses[2], lord_house: 3 };
  for (const L of ["en", "te", "hi"] as const) {
    const w = whyLine("h3", c, L) ?? "";
    const quoted = w.match(/["“][^"”]+["”]/g) ?? [];
    assertEquals(quoted.length, L === "hi" ? 1 : 0, `${L}: ${w}`);
    assert(!/tied to|ముడిపడి/.test(w), `${L}: ${w}`);
  }
});
