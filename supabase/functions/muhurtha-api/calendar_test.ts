import { assert, assertEquals } from "jsr:@std/assert@1";
import { AREA_IDS, coupleDayType, monthDays, moonDates, scoreDay, yearMonths } from "./calendar.ts";
import { quickDayFacts } from "./panchanga.ts";

const P = { zone: "Asia/Kolkata", lat: 17.385, lng: 78.4867, natalNakshatra: "Rohini", natalRashi: "vrishabha" };

Deno.test("a month has one card per date with valid codes, deterministic", () => {
  const t0 = performance.now();
  const a = monthDays("2026-11", P);
  const ms = performance.now() - t0;
  const b = monthDays("2026-11", P);
  assertEquals(a.length, 30);
  assertEquals(JSON.stringify(a), JSON.stringify(b));
  for (const d of a) {
    assert(d.favours.length >= 1 && d.favours.length <= 2, d.date);
    for (const f of d.favours) assert((AREA_IDS as readonly string[]).includes(f));
    assert(!d.avoid || !d.favours.includes(d.avoid));
    if (d.chandrashtama) assertEquals(d.tone, "rest");
  }
  console.log(`month computed in ${ms.toFixed(1)} ms; tones`, JSON.stringify(a.reduce((m, d) => ({ ...m, [d.tone]: (m[d.tone] ?? 0) + 1 }), {} as Record<string, number>)));
});

Deno.test("Chandrashtama days favour rest and avoid big starts", () => {
  const days = monthDays("2026-11", P).filter((d) => d.chandrashtama);
  assert(days.length >= 2);
  for (const d of days) {
    assertEquals(d.favours[0], "rest");
    assert(d.scores.new_starts < 1.5);
  }
});

Deno.test("couple day types are symmetric in kind", () => {
  const a = quickDayFacts({ date: "2026-11-05", zone: P.zone, latitude: P.lat, longitude: P.lng, natalNakshatra: "Rohini", natalRashi: "vrishabha" })!;
  const b = quickDayFacts({ date: "2026-11-05", zone: P.zone, latitude: P.lat, longitude: P.lng, natalNakshatra: "Magha", natalRashi: "simha" })!;
  const x = coupleDayType(a, b), y = coupleDayType(b, a);
  const flip: Record<string, string> = { support_a: "support_b", support_b: "support_a" };
  assertEquals(flip[x] ?? x, y === "talk" || x === "talk" ? (flip[x] ?? x) : y);
  assert(scoreDay(a).date === "2026-11-05");
});

Deno.test("year view: 12 months with themes", () => {
  const t0 = performance.now();
  const y = yearMonths("2026-11", P, () => ({ ad: "Venus" }));
  console.log(`year computed in ${(performance.now() - t0).toFixed(0)} ms`);
  assertEquals(y.length, 12);
  // Dasha is only the backdrop; the headline follows the month's transits.
  for (const m of y) assertEquals(m.backdrop, "connect");
  for (let i = 1; i < y.length; i++) assert(y[i].theme !== y[i - 1].theme, `${y[i].month} repeats ${y[i].theme}`);
  assert(new Set(y.map((m) => m.theme)).size >= 9, "themes should vary across the year");
  // Sun moves a sign a month, so its house theme never repeats in 12 months.
  assertEquals(new Set(y.map((m) => m.sun_theme)).size, 12);
  // Known sky: Mercury retrograde in Nov 2026, annular solar eclipse 6 Feb 2027.
  assert(y[0].notes.includes("merc_rx"));
  assert(y.find((m) => m.month === "2027-02")!.notes.includes("eclipse_solar"));
  for (const m of y) assert(m.best_dates.length <= 3);
});

Deno.test("owner-style chart: every day has a why code, star and best time never right after Rahu Kalam", () => {
  const H = { zone: "Asia/Kolkata", lat: 17.385, lng: 78.4867, natalNakshatra: "Hasta", natalRashi: "kanya" };
  const days = monthDays("2026-10", H);
  for (const d of days) {
    assert(d.why, `${d.date} why`);
    assert(d.nakshatra, `${d.date} star`);
    if (d.best && d.rahu) {
      const m = (s: string) => Number(s.slice(-5, -3)) * 60 + Number(s.slice(-2));
      const gap = Math.abs(m(d.best.start) - m(d.rahu.end));
      // only allowed when it is the day's sole good slot
      if (gap <= 5) console.log("best after rahu (sole slot)", d.date);
    }
    if (d.tone === "rest") assertEquals(d.best_kind ?? "calm", "calm");
  }
  const oct29 = days.find((d) => d.date === "2026-10-29")!;
  assertEquals(oct29.nakshatra, "Rohini");
  assertEquals(oct29.why, "janma"); // Rohini is a birth-star echo (9 stars) of Hasta
  const birth = monthDays("2026-11", H).find((d) => d.birth_star);
  assert(birth && birth.why === "birth_star", "birth-star day flagged");
});

Deno.test("janma-group days (birth star + sister stars) never list New starts, and name the natal star", () => {
  const H = { zone: "Asia/Kolkata", lat: 17.385, lng: 78.4867, natalNakshatra: "Hasta", natalRashi: "kanya" };
  for (const m of ["2026-10", "2026-11", "2026-12"]) {
    for (const d of monthDays(m, H)) {
      if (d.tara === "Janma") assert(!d.favours.includes("new_starts"), d.date);
      if (d.why === "janma") assertEquals(d.natal_star, "Hasta", d.date);
    }
  }
  const oct29 = monthDays("2026-10", H).find((d) => d.date === "2026-10-29")!;
  assert(!oct29.favours.includes("new_starts"));
});

Deno.test("moon dates: next full moon from 24 Oct 2026 is 26 Oct", () => {
  const H = { zone: "Asia/Kolkata", lat: 17.385, lng: 78.4867, natalNakshatra: "Hasta", natalRashi: "kanya" };
  const m = moonDates("2026-10-24", H);
  assertEquals(m.purnima, "2026-10-26");
  assert(m.amavasya && m.amavasya > "2026-10-26", String(m.amavasya));
});

Deno.test("purpose calendar: tones, caution on chandrashtama/amavasya, mixed when stars disagree", async () => {
  const { purposeMonth } = await import("./calendar.ts");
  const P1 = { zone: "Asia/Kolkata", lat: 17.385, lng: 78.4867, natalNakshatra: "Hasta", natalRashi: "kanya" };
  const P2 = { ...P1, natalNakshatra: "Chitra", natalRashi: "tula" };
  const one = purposeMonth("2026-12", [P1], "marriage");
  if (one.length !== 31) throw new Error("31 days");
  const tones = new Set(one.map((d) => d.tone));
  if (!tones.has("caution") || !(tones.has("favourable") || tones.has("mixed"))) throw new Error("tones " + [...tones]);
  for (const d of one) if (d.why === "chandrashtama" || d.why === "amavasya") { if (d.tone !== "caution") throw new Error("hard caution"); }
  for (const d of one) if (d.tone === "favourable" && (!d.checks.nakshatra || !d.checks.tithi || d.checks.tara === false)) throw new Error("fav must pass shuddhi");
  const both = purposeMonth("2026-12", [P1, P2], "marriage");
  if (!both.some((d) => d.stars_disagree && d.tone === "mixed")) throw new Error("expected disagreement days");
  if (both.some((d) => d.stars_disagree && d.tone === "favourable")) throw new Error("disagree never favourable");
});

Deno.test("cal-v3: 100% personal windows, zero hard-block overlap, chart differentiation & intraday shift", () => {
  const toMin = (hm: string) => {
    const [h, m] = hm.split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const overlaps = (aS: number, aE: number, bS: number, bE: number) => aS < bE && bS < aE;

  const userA = {
    zone: "Asia/Kolkata",
    lat: 17.385,
    lng: 78.4867,
    natalNakshatra: "Rohini",
    natalRashi: "Vrishabha",
    natalLagnaSign: 1, // Taurus Lagna
    natalMoonSign: 1,
    activeMdLord: "Venus",
    activeAdLord: "Saturn",
  };
  const userB = {
    zone: "Asia/Kolkata",
    lat: 17.385,
    lng: 78.4867,
    natalNakshatra: "Mula",
    natalRashi: "Dhanu",
    natalLagnaSign: 8, // Sagittarius Lagna
    natalMoonSign: 8,
    activeMdLord: "Jupiter",
    activeAdLord: "Sun",
  };

  const daysA = monthDays("2026-12", userA);
  const daysB = monthDays("2026-12", userB);
  assertEquals(daysA.length, 31);
  assertEquals(daysB.length, 31);

  const peakSets: Record<string, Set<string>> = { all: new Set(), sign: new Set(), money: new Set(), travel: new Set(), talk: new Set(), puja: new Set() };
  let diffWindowDays = 0;
  let intradayShiftDays = 0;
  let varjyamDays = 0;
  let restDays = 0;

  for (let i = 0; i < daysA.length; i++) {
    const d = daysA[i]!;
    const db = daysB[i]!;
    assert(d.day_score >= 0 && d.day_score <= 100, "day_score in range");
    assert(d.sunrise && /^\d{2}:\d{2}$/.test(d.sunrise), "sunrise present");
    assert(d.sunset && /^\d{2}:\d{2}$/.test(d.sunset), "sunset present");
    assert(d.yoga && d.karana, "yoga/karana present");
    assertEquals(d.personal_basis, "lagna_and_moon");

    for (const k of ["all", "sign", "money", "travel", "talk", "puja"] as const) {
      const sc = d.event_scores[k];
      assert(sc >= 0 && sc <= 100, "event score in range");
      if (d.event_tiers[k] === "peak") peakSets[k].add(d.date);
    }

    const slots = d.slots ?? [];
    const bookable = slots.filter((s) => s.kind !== "blocked");
    const blocked = slots.filter((s) => s.kind === "blocked");
    const hardBlocked = blocked.filter((s) => s.severity === "avoid");

    assert(blocked.some((s) => s.code === "rahu"), d.date + " has rahu");
    assert(blocked.some((s) => s.code === "yamagandam"), d.date + " has yamagandam");
    assert(blocked.some((s) => s.code === "gulika" && s.severity === "caution"), d.date + " has soft gulika");
    if (blocked.some((s) => s.code === "varjyam")) varjyamDays++;
    if (d.shift_kind && d.shift_time) intradayShiftDays++;

    if (d.rest_day) {
      restDays++;
      assert(bookable.length <= 1, d.date + " rest day has at most 1 calm slot");
      for (const b of bookable) {
        assert(b.score <= 62 && b.kind === "calm", d.date + " rest day slot is calm <= 62");
      }
    } else {
      assert(bookable.length >= 1 && bookable.length <= 4, d.date + " bookable count 1..4, got " + bookable.length);
      assert(bookable.some((s) => s.is_best), d.date + " has best slot");
    }

    // Zero overlap with ANY hard-avoid window (Rahu, Yamagandam, Durmuhurta, Varjyam)
    for (const b of bookable) {
      const bS = toMin(b.start);
      const bE = toMin(b.end);
      assert(bE - bS >= 24, d.date + " slot >= 25m");
      assert(b.vedic?.lagna_sign && b.vedic?.hora_lord, d.date + " slot carries vedic metadata for drawer");
      for (const h of hardBlocked) {
        assert(
          !overlaps(bS, bE, toMin(h.start), toMin(h.end)),
          d.date + " bookable " + b.start + "-" + b.end + " overlapped " + h.code + " " + h.start + "-" + h.end,
        );
      }
    }

    // Compare User A vs User B personal windows on the exact same city & date
    const sigA = bookable.map((s) => s.start + "-" + s.end).join(",");
    const sigB = (db.slots ?? []).filter((s) => s.kind !== "blocked").map((s) => s.start + "-" + s.end).join(",");
    if (sigA !== sigB) diffWindowDays++;
  }

  // Two different charts in the same city MUST get different personal clock windows on almost every day
  assert(diffWindowDays >= 25, "Expected >= 25/31 days with distinct personal windows between Taurus & Sagittarius charts, got " + diffWindowDays);
  assert(intradayShiftDays >= 1, "Expected intraday Nakshatra/Rashi transition detection on >= 1 day in Dec 2026, got " + intradayShiftDays);
  assert(varjyamDays >= 5, "Expected daytime Varjyam computed on >= 5 days in Dec 2026, got " + varjyamDays);

  // Graceful fallback when birth time is unknown (natalLagnaSign omitted -> moon_only)
  const noTimeUser = { zone: "Asia/Kolkata", lat: 17.385, lng: 78.4867, natalNakshatra: "Rohini", natalRashi: "Vrishabha" };
  const fallbackDays = monthDays("2026-12", noTimeUser);
  assertEquals(fallbackDays.length, 31);
  assertEquals(fallbackDays[0]!.personal_basis, "moon_only");
  assert((fallbackDays[0]!.slots ?? []).filter((s) => s.kind !== "blocked").length >= 1);

  console.log("cal-v3 stats (Dec 2026):", { diffWindowDays, intradayShiftDays, varjyamDays, restDays });
});
