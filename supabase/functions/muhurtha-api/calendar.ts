/**
 * Month & Year Tuning Calendar (cal-v3) — fully deterministic (no LLM).
 * Computes 100% user-specific Vedic Muhurta windows per day from:
 *  1. Personal Muhurta Lagna (~2h sidereal Ascendant windows scored against natal Lagna & Moon,
 *     hard-excluding 6th/8th/12th rising signs and applying Ashtama Shuddhi),
 *  2. Personal Planetary Hora (12 sunrise-anchored daytime Horas scored by each planet's
 *     functional role in the user's chart + active Vimshottari Mahadasha/Antardasha),
 *  3. Intraday Tarabala & Chandrabala transition detection (exact Moon Nakshatra/Rashi flip),
 *  4. Silent subtraction of universal hard-avoid spans (Rahu Kalam, Yamagandam, Durmuhurta,
 *     and Nakshatra-based Varjyam), while keeping Gulika as a soft caution note.
 */
import { DateTime } from "luxon";
import { quickDayFacts, type QuickDayFacts } from "./panchanga.ts";
import { houseFrom, lagnaSidereal, siderealLon } from "./grahas.ts";
import { moonSiderealLongitudeDeg } from "./ephemeris.ts";
import { NAKSHATRAS } from "./vimshottari.ts";
import { divideDaylight, durmuhurtaSpans, sunriseSunset, timeStrInZone } from "./solar.ts";
import { festivalsBetween, type FestivalDay } from "./festivals.ts";

export const CAL_VERSION = "cal-v3";
export const CAL_EVENT_TYPES = ["all", "sign", "money", "travel", "talk", "puja"] as const;
export type CalEventType = (typeof CAL_EVENT_TYPES)[number];
export type CalDayTier = "peak" | "good" | "neutral" | "caution" | "avoid";
export type CalSlotKind = "peak" | "good" | "calm" | "blocked";
export type CalSlotCode =
  | "personal_peak"
  | "strong_momentum"
  | "money_sign_flow"
  | "calm_focus"
  | "after_midday_shift"
  | "morning_clarity"
  | "sacred_focus"
  | "rahu"
  | "yamagandam"
  | "gulika"
  | "durmuhurta"
  | "varjyam"
  // Legacy codes retained for backward compatibility with older payloads
  | "brahma"
  | "abhijit"
  | "amrit"
  | "shubh"
  | "labh"
  | "char";

export type CalSlotVedicMeta = {
  lagna_sign?: string;
  lagna_house?: number;
  hora_lord?: string;
  tara_name?: string | null;
};

export type CalSlot = {
  id: string;
  start: string;
  end: string;
  kind: CalSlotKind;
  code: CalSlotCode;
  reason_code?: CalSlotCode;
  severity?: "avoid" | "caution";
  best_for: CalEventType[];
  score: number;
  is_best?: boolean;
  /** Structured Vedic proof metadata strictly for the collapsed VedicSpecsDrawer. */
  vedic?: CalSlotVedicMeta;
};

export const AREA_IDS = ["money", "travel", "talks", "love", "health", "rest", "new_starts"] as const;
export type AreaId = (typeof AREA_IDS)[number];
export type DayTone = "supportive" | "mixed" | "rest";

// Muhurta nakshatra classes (0-based nakshatra index).
const STHIRA = new Set([3, 11, 20, 25]);
const CHARA = new Set([6, 14, 21, 22, 23]);
const UGRA = new Set([1, 9, 10, 19, 24]);
const MISHRA = new Set([2, 15]);
const KSHIPRA = new Set([0, 7, 12]);
const MRIDU = new Set([4, 13, 16, 26]);
const TIKSHNA = new Set([5, 8, 17, 18]);
export function nakClass(i: number): "sthira" | "chara" | "ugra" | "mishra" | "kshipra" | "mridu" | "tikshna" {
  if (STHIRA.has(i)) return "sthira";
  if (CHARA.has(i)) return "chara";
  if (UGRA.has(i)) return "ugra";
  if (MISHRA.has(i)) return "mishra";
  if (KSHIPRA.has(i)) return "kshipra";
  if (MRIDU.has(i)) return "mridu";
  return TIKSHNA.has(i) ? "tikshna" : "mishra";
}

// Classical sign lords (0=Aries/Mesha .. 11=Pisces/Meena)
const SIGN_LORD: readonly string[] = [
  "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury",
  "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter",
];
const SIGN_NAMES_EN: readonly string[] = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];
const RASHI_LOWER: readonly string[] = [
  "mesha", "vrishabha", "mithuna", "karka", "simha", "kanya",
  "tula", "vrishchika", "dhanu", "makara", "kumbha", "meena",
];
const FIXED_SIGNS = new Set([1, 4, 7, 10]);
const MOVABLE_SIGNS = new Set([0, 3, 6, 9]);
const DUAL_SIGNS = new Set([2, 5, 8, 11]);

// Classical Chaldean Hora sequence & weekday sunrise starting indices (0 Sun .. 6 Sat)
const HORA_SEQ: readonly string[] = ["Sun", "Venus", "Mercury", "Moon", "Saturn", "Jupiter", "Mars"];
const WEEKDAY_HORA_START: readonly number[] = [0, 3, 6, 2, 5, 1, 4];

// Classical South Indian / Telugu Panchanga Varjyam (Tyajya) start ghati (out of 60) per 0-based Nakshatra.
// Each Varjyam spans 4 ghatis (1/15th of the Nakshatra duration ≈ 96 min).
const VARJYAM_START_GHATI: readonly number[] = [
  50, 24, 30, 40, 14, 21, 30, 20, 32,
  30, 20, 18, 21, 20, 14, 14, 10, 14,
  56, 24, 20, 10, 10, 18, 16, 24, 30,
];

const TARA_NAMES_9: readonly string[] = [
  "Janma", "Sampat", "Vipat", "Kshema", "Pratyari", "Sadhaka", "Vadha", "Mitra", "Ati-Mitra",
];

export type CalDay = {
  date: string;
  weekday: number;
  tone: DayTone;
  favours: AreaId[];
  avoid: AreaId | null;
  chandrashtama: boolean;
  /** strongest area score, used to pick key dates */
  peak: number;
  scores: Record<AreaId, number>;
  best: { start: string; end: string } | null;
  rahu: { start: string; end: string } | null;
  tithi: string;
  nakshatra: string;
  /** Tara from the natal star (Janma = the birth star or one of its two echoes). */
  tara?: string | null;
  /** Today's Moon star is the natal star. */
  birth_star?: boolean;
  /** One reason code for the tags, rendered by the PWA phrase bank (cal.why.*). */
  why?: CalWhy;
  /** Best is the calmest slot (rest days), not a "go" slot. */
  best_kind?: "go" | "calm";
  /** The natal star, sent only when the reason names it (sister-star / janma days). */
  natal_star?: string | null;
  festival?: string | null;
  /** Normalized 0-100 day quality score & per-event-type 0-100 scores + calibrated tiers. */
  day_score: number;
  event_scores: Record<CalEventType, number>;
  event_tiers: Record<CalEventType, CalDayTier>;
  /** Real sunrise-anchored Panchanga fields for Vedic Pro Specs drawer. */
  sunrise?: string | null;
  sunset?: string | null;
  yoga?: string | null;
  karana?: string | null;
  paksha?: "shukla" | "krishna";
  chandra_house?: number | null;
  chandra_support?: -1 | 0 | 1 | null;
  tara_support?: -1 | 0 | 1 | null;
  festival_info?: { key: string; kind: "festival" | "vrat"; name: { en: string; te: string; hi: string } } | null;
  /** Personal cal-v3 fields: rest day flag, intraday shift detection, next good date hint, basis. */
  rest_day?: boolean;
  shift_kind?: "improves_after" | "caution_after" | null;
  shift_time?: string | null;
  next_good_date?: string | null;
  personal_basis?: "lagna_and_moon" | "moon_only";
  /** Real sunrise-anchored personal bookable windows & excluded windows. */
  slots?: CalSlot[];
};

export type CalWhy =
  | "chandrashtama" | "birth_star" | "amavasya" | "purnima" | "ekadashi" | "chaturthi" | "rikta" | "janma"
  | "tara_good" | "tara_bad" | "sthira" | "chara" | "ugra" | "mishra" | "kshipra" | "mridu" | "tikshna";

/** The single strongest reason behind a day's tags, most specific first. */
export function whyCode(q: QuickDayFacts): CalWhy {
  const tnum = (q.tithiIndex % 15) + 1;
  if (q.chandraHouse === 8) return "chandrashtama";
  if (q.tithiIndex === 29) return "amavasya";
  if (q.tithiIndex === 14) return "purnima";
  if (tnum === 11) return "ekadashi";
  if (isSameStar(q)) return "birth_star";
  if (q.tara === "Janma") return "janma";
  if (q.taraSupport === 1 && (q.rank ?? 0) >= 1) return "tara_good";
  if (tnum === 4) return "chaturthi";
  if ([9, 14].includes(tnum)) return "rikta";
  if (q.taraSupport === -1) return "tara_bad";
  return nakClass(q.nakIndex);
}

/**
 * Best slot: never the slot that starts the minute Rahu Kalam ends (the day is still settling),
 * unless it is the only one. Rest days get the calmest (longest) slot, labelled "calm" in the UI.
 */
export function pickBest(q: QuickDayFacts, rest: boolean): { start: string; end: string } | null {
  if (!q.good.length) return null;
  const mins = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
  const notAfterRahu = q.good.filter((w) => !q.rahu || Math.abs(mins(w.start) - mins(q.rahu.end)) > 5);
  const pool = notAfterRahu.length ? notAfterRahu : q.good;
  if (!rest) return pool[0];
  return [...pool].sort((a, b) => (mins(b.end) - mins(b.start)) - (mins(a.end) - mins(a.start)) || mins(a.start) - mins(b.start))[0];
}

function clampScore(v: number): number {
  return Math.max(8, Math.min(98, Math.round(v)));
}

function tierFor(score: number, hardAvoid: boolean): CalDayTier {
  if (hardAvoid || score < 36) return "avoid";
  if (score < 48) return "caution";
  if (score < 62) return "neutral";
  if (score < 76) return "good";
  return "peak";
}

function computeEventScoresAndTiers(
  q: QuickDayFacts,
  raw: Record<AreaId, number>,
  festival: FestivalDay | null,
): { day_score: number; event_scores: Record<CalEventType, number>; event_tiers: Record<CalEventType, CalDayTier> } {
  const wd = q.weekday;
  const cls = nakClass(q.nakIndex);
  const tnum = (q.tithiIndex % 15) + 1;
  const rikta = [4, 9, 14].includes(tnum) && q.tithiIndex !== 29;
  const amavasya = q.tithiIndex === 29;
  const purnima = q.tithiIndex === 14;
  const ekadashi = tnum === 11;
  const trayodashi = tnum === 13; // Pradosham
  const sankashti = q.tithiIndex === 18; // Krishna Chaturthi
  const shukla = q.tithiIndex < 15;
  const ch8 = q.chandraHouse === 8;
  const tara = q.taraSupport ?? 0;
  const chandra = q.chandraSupport ?? 0;
  const janma = q.tara === "Janma";
  const harsh = cls === "ugra" || cls === "tikshna";

  const sign = clampScore(
    58 + raw.new_starts * 9.5 + chandra * 6 + (janma ? -14 : 0) + (q.tithiIndex === 14 ? 4 : 0),
  );
  const money = clampScore(
    58 + raw.money * 10.5 + chandra * 6 + (shukla ? 4 : -2) + (ch8 ? -18 : 0),
  );
  const travel = clampScore(
    58 + raw.travel * 10.5 + chandra * 5 + (cls === "chara" ? 6 : 0) + (amavasya ? -12 : 0),
  );
  const talk = clampScore(
    58 + raw.talks * 10.5 + (wd === 3 || wd === 4 ? 4 : 0) + (amavasya ? -10 : 0),
  );
  const sacredBonus = (festival ? 18 : 0) + (ekadashi ? 16 : 0) + (purnima ? 14 : 0) +
    (trayodashi ? 10 : 0) + (sankashti ? 10 : 0) + (amavasya ? 6 : 0);
  const puja = clampScore(
    54 + sacredBonus + (shukla ? 5 : 0) + (wd === 4 || wd === 1 || wd === 5 ? 5 : 0) +
    (cls === "mridu" || cls === "sthira" ? 5 : harsh ? -6 : 0) + tara * 5 + chandra * 4 + (ch8 ? -12 : 0),
  );

  const bestPractical = Math.max(sign, money, travel, talk);
  const avgPractical = (sign + money + travel + talk) / 4;
  const all = clampScore(
    avgPractical * 0.55 + bestPractical * 0.45 + (festival ? 4 : 0) + (ch8 ? -16 : 0) + (amavasya ? -10 : 0),
  );

  const event_scores: Record<CalEventType, number> = { all, sign, money, travel, talk, puja };
  const hardAvoidAll = ch8 || (amavasya && q.rank <= -1);
  const event_tiers: Record<CalEventType, CalDayTier> = {
    all: tierFor(all, hardAvoidAll),
    sign: tierFor(sign, ch8 || amavasya || rikta || janma),
    money: tierFor(money, ch8 || amavasya),
    travel: tierFor(travel, ch8 || (rikta && harsh)),
    talk: tierFor(talk, ch8),
    puja: tierFor(puja, ch8 && !festival && !ekadashi && !purnima),
  };

  return { day_score: all, event_scores, event_tiers };
}

function hmToMin(hm: string): number {
  const [h, m] = hm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function resolveMoonSign(p: CalPlace): number {
  if (typeof p.natalMoonSign === "number" && p.natalMoonSign >= 0 && p.natalMoonSign < 12) {
    return p.natalMoonSign;
  }
  if (!p.natalRashi) return -1;
  const low = p.natalRashi.toLowerCase().trim();
  const ri = RASHI_LOWER.indexOf(low);
  if (ri >= 0) return ri;
  return SIGN_NAMES_EN.findIndex((s) => s.toLowerCase() === low);
}

function resolveNatalNakIndex(p: CalPlace, q: QuickDayFacts): number {
  if (q.natalNakIndex != null && q.natalNakIndex >= 0) return q.natalNakIndex;
  if (!p.natalNakshatra) return -1;
  const low = p.natalNakshatra.toLowerCase().trim();
  return NAKSHATRAS.findIndex((n) => n.toLowerCase() === low);
}

/** Functional planetary strength for the user's chart (Parashara house lordship + active Dasha). */
function functionalPlanetScore(
  planet: string,
  refSign: number,
  mdLord?: string | null,
  adLord?: string | null,
): number {
  let score = 0;
  if (refSign >= 0) {
    const ruledHouses: number[] = [];
    for (let s = 0; s < 12; s++) {
      if (SIGN_LORD[s] === planet) ruledHouses.push(houseFrom(refSign, s));
    }
    const rulesTrikona = ruledHouses.some((h) => h === 1 || h === 5 || h === 9);
    const rulesKendra = ruledHouses.some((h) => h === 4 || h === 7 || h === 10);
    const rulesDusthana = ruledHouses.some((h) => h === 6 || h === 8 || h === 12);
    if (rulesTrikona && rulesKendra && !ruledHouses.includes(1)) score += 14; // Yogakaraka
    else if (ruledHouses.includes(1) || ruledHouses.includes(9) || ruledHouses.includes(5)) score += 10;
    else if (ruledHouses.includes(10) || ruledHouses.includes(4) || ruledHouses.includes(11)) score += 6;
    else if (ruledHouses.includes(2) || ruledHouses.includes(7)) score += 2;
    if (rulesDusthana && !rulesTrikona) {
      score -= ruledHouses.includes(8) ? 14 : 9;
    }
  } else {
    if (planet === "Jupiter" || planet === "Venus") score += 7;
    else if (planet === "Mercury" || planet === "Moon") score += 4;
    else if (planet === "Saturn") score -= 4;
  }
  if (mdLord && mdLord === planet) score += score < 0 ? 2 : 6;
  if (adLord && adLord === planet) score += score < 0 ? 2 : 5;
  return score;
}

/** Subtract millisecond block spans from [start, end], keeping pieces >= minMs. */
function subtractSpansMs(
  start: number,
  end: number,
  blocks: [number, number][],
  minMs = 25 * 60_000,
): [number, number][] {
  let pieces: [number, number][] = [[start, end]];
  for (const [bs, be] of blocks) {
    if (be <= start || bs >= end) continue;
    const next: [number, number][] = [];
    for (const [ps, pe] of pieces) {
      if (be <= ps || bs >= pe) {
        next.push([ps, pe]);
      } else {
        if (bs > ps) next.push([ps, bs]);
        if (be < pe) next.push([be, pe]);
      }
    }
    pieces = next;
  }
  return pieces.filter(([ps, pe]) => pe - ps >= minMs);
}

/** Compute daytime rising sign (Muhurta Lagna) spans [startMs, endMs, sign] from sunrise to sunset. */
function daytimeLagnaSpans(
  sunriseMs: number,
  sunsetMs: number,
  lat: number,
  lng: number,
): Array<{ start: number; end: number; sign: number }> {
  const stepMs = 30 * 60_000;
  const signAt = (ms: number) => Math.floor(lagnaSidereal(new Date(ms), lat, lng) / 30) % 12;
  const out: Array<{ start: number; end: number; sign: number }> = [];
  let curStart = sunriseMs;
  let curSign = signAt(sunriseMs);
  for (let t = sunriseMs + stepMs; t <= sunsetMs + stepMs; t += stepMs) {
    const sampleT = Math.min(t, sunsetMs);
    const s = signAt(sampleT);
    if (s !== curSign) {
      let lo = Math.max(curStart, sampleT - stepMs);
      let hi = sampleT;
      for (let i = 0; i < 5; i++) {
        const mid = Math.floor((lo + hi) / 2);
        if (signAt(mid) === curSign) lo = mid;
        else hi = mid;
      }
      if (hi > curStart) out.push({ start: curStart, end: hi, sign: curSign });
      curStart = hi;
      curSign = s;
    }
    if (sampleT >= sunsetMs) break;
  }
  if (sunsetMs > curStart) out.push({ start: curStart, end: sunsetMs, sign: curSign });
  return out;
}

/** Detect intraday Nakshatra or Rashi shift and evaluate personal Tarabala/Chandrabala before vs after. */
function detectIntradayShift(
  sunriseMs: number,
  sunsetMs: number,
  natalNakIdx: number,
  natalMoonSign: number,
  zone: string,
): {
  shiftKind: "improves_after" | "caution_after" | null;
  shiftTime: string | null;
  shiftMs: number | null;
  taraAt: (ms: number) => { name: string | null; support: -1 | 0 | 1; chandraSupport: -1 | 0 | 1; ch8: boolean };
} {
  const lonStart = moonSiderealLongitudeDeg(new Date(sunriseMs));
  const lonEnd = moonSiderealLongitudeDeg(new Date(sunsetMs));
  const nakStart = Math.floor(lonStart / (360 / 27)) % 27;
  const nakEnd = Math.floor(lonEnd / (360 / 27)) % 27;
  const rashiStart = Math.floor(lonStart / 30) % 12;
  const rashiEnd = Math.floor(lonEnd / 30) % 12;

  const evalMoon = (nak: number, rashi: number) => {
    let name: string | null = null;
    let support: -1 | 0 | 1 = 0;
    if (natalNakIdx >= 0) {
      const idx9 = ((nak - natalNakIdx + 27) % 27) % 9;
      name = TARA_NAMES_9[idx9] ?? null;
      if ([1, 3, 5, 7, 8].includes(idx9)) support = 1;
      else if ([2, 4, 6].includes(idx9)) support = -1;
    }
    let chandraSupport: -1 | 0 | 1 = 0;
    let ch8 = false;
    if (natalMoonSign >= 0) {
      const h = houseFrom(natalMoonSign, rashi);
      ch8 = h === 8;
      if ([1, 3, 6, 7, 10, 11].includes(h)) chandraSupport = 1;
      else if (h === 4 || h === 8 || h === 12) chandraSupport = -1;
    }
    return { name, support, chandraSupport, ch8 };
  };

  let shiftMs: number | null = null;
  if (nakStart !== nakEnd || rashiStart !== rashiEnd) {
    let lo = sunriseMs;
    let hi = sunsetMs;
    for (let i = 0; i < 7; i++) {
      const mid = Math.floor((lo + hi) / 2);
      const lon = moonSiderealLongitudeDeg(new Date(mid));
      const n = Math.floor(lon / (360 / 27)) % 27;
      const r = Math.floor(lon / 30) % 12;
      if (n === nakStart && r === rashiStart) lo = mid;
      else hi = mid;
    }
    shiftMs = hi;
  }

  const before = evalMoon(nakStart, rashiStart);
  const after = evalMoon(nakEnd, rashiEnd);
  const beforeMetric = before.support + before.chandraSupport + (before.ch8 ? -2 : 0);
  const afterMetric = after.support + after.chandraSupport + (after.ch8 ? -2 : 0);

  let shiftKind: "improves_after" | "caution_after" | null = null;
  let shiftTime: string | null = null;
  if (shiftMs != null && shiftMs > sunriseMs + 20 * 60_000 && shiftMs < sunsetMs - 20 * 60_000) {
    if (afterMetric - beforeMetric >= 1 && afterMetric >= 0) {
      shiftKind = "improves_after";
      shiftTime = timeStrInZone(new Date(shiftMs), zone);
    } else if (beforeMetric - afterMetric >= 1 && afterMetric < 0) {
      shiftKind = "caution_after";
      shiftTime = timeStrInZone(new Date(shiftMs), zone);
    }
  }

  return {
    shiftKind,
    shiftTime,
    shiftMs,
    taraAt: (ms: number) => (shiftMs != null && ms >= shiftMs ? after : before),
  };
}

/** Compute classical Nakshatra-based Varjyam spans falling within [sunriseMs, sunsetMs]. */
function varjyamSpansMs(sunriseMs: number, sunsetMs: number): [number, number][] {
  const lon0 = moonSiderealLongitudeDeg(new Date(sunriseMs));
  let lon1 = moonSiderealLongitudeDeg(new Date(sunsetMs));
  if (lon1 < lon0) lon1 += 360;
  const spanDeg = lon1 - lon0;
  if (spanDeg <= 0.1) return [];

  const nakWidth = 360 / 27;
  const nak0 = Math.floor(lon0 / nakWidth);
  const nak1 = Math.floor(lon1 / nakWidth);
  const out: [number, number][] = [];

  for (let nUnwrapped = nak0; nUnwrapped <= nak1; nUnwrapped++) {
    const nakIdx = ((nUnwrapped % 27) + 27) % 27;
    const startGhati = VARJYAM_START_GHATI[nakIdx] ?? 20;
    const vStartDeg = nUnwrapped * nakWidth + (startGhati / 60) * nakWidth;
    const vEndDeg = vStartDeg + (4 / 60) * nakWidth;
    const overlapS = Math.max(lon0, vStartDeg);
    const overlapE = Math.min(lon1, vEndDeg);
    if (overlapE > overlapS) {
      const sMs = sunriseMs + ((overlapS - lon0) / spanDeg) * (sunsetMs - sunriseMs);
      const eMs = sunriseMs + ((overlapE - lon0) / spanDeg) * (sunsetMs - sunriseMs);
      if (eMs - sMs >= 10 * 60_000) out.push([Math.round(sMs), Math.round(eMs)]);
    }
  }
  return out;
}

export type DaySlotsComputation = {
  slots: CalSlot[];
  rest_day: boolean;
  shift_kind: "improves_after" | "caution_after" | null;
  shift_time: string | null;
  personal_basis: "lagna_and_moon" | "moon_only";
};

export function computePersonalDaySlots(
  q: QuickDayFacts,
  p: CalPlace,
  dayScore: number,
  restDay: boolean,
  isSacredDay = false,
): DaySlotsComputation {
  const personalBasis: "lagna_and_moon" | "moon_only" =
    typeof p.natalLagnaSign === "number" && p.natalLagnaSign >= 0 && p.natalLagnaSign < 12
      ? "lagna_and_moon"
      : "moon_only";

  const day = DateTime.fromISO(q.date, { zone: p.zone });
  if (!day.isValid) {
    return { slots: [], rest_day: restDay, shift_kind: null, shift_time: null, personal_basis: personalBasis };
  }
  const sun = sunriseSunset(day.set({ hour: 12, minute: 0 }).toJSDate(), p.lat, p.lng);
  const sunriseMs = sun.sunrise.getTime();
  const sunsetMs = sun.sunset.getTime();
  if (!Number.isFinite(sunriseMs) || !Number.isFinite(sunsetMs) || sunsetMs <= sunriseMs) {
    return { slots: [], rest_day: restDay, shift_kind: null, shift_time: null, personal_basis: personalBasis };
  }

  const fmt = (ms: number) => timeStrInZone(new Date(ms), p.zone);
  const slices = divideDaylight(sun, q.weekday);
  const durmuhurtas = durmuhurtaSpans(sun, q.weekday);
  const varjyams = varjyamSpansMs(sunriseMs, sunsetMs);

  const blocked: CalSlot[] = [];
  const hardBlockSpans: [number, number][] = [];
  const gulikaSpans: [number, number][] = [];

  for (const s of slices) {
    const sMs = s.start.getTime();
    const eMs = s.end.getTime();
    if (s.isRahu) {
      blocked.push({ id: "rahu", start: fmt(sMs), end: fmt(eMs), kind: "blocked", code: "rahu", severity: "avoid", best_for: [], score: 15 });
      hardBlockSpans.push([sMs, eMs]);
    }
    if (s.isYamagandam) {
      blocked.push({ id: "yamagandam", start: fmt(sMs), end: fmt(eMs), kind: "blocked", code: "yamagandam", severity: "avoid", best_for: [], score: 20 });
      hardBlockSpans.push([sMs, eMs]);
    }
    if (s.isGulika) {
      blocked.push({ id: "gulika", start: fmt(sMs), end: fmt(eMs), kind: "blocked", code: "gulika", severity: "caution", best_for: [], score: 42 });
      gulikaSpans.push([sMs, eMs]);
    }
  }
  durmuhurtas.forEach((d, idx) => {
    const sMs = d.start.getTime();
    const eMs = d.end.getTime();
    blocked.push({
      id: "durmuhurta-" + String(idx + 1),
      start: fmt(sMs),
      end: fmt(eMs),
      kind: "blocked",
      code: "durmuhurta",
      severity: "avoid",
      best_for: [],
      score: 22,
    });
    hardBlockSpans.push([sMs, eMs]);
  });
  varjyams.forEach(([sMs, eMs], idx) => {
    blocked.push({
      id: "varjyam-" + String(idx + 1),
      start: fmt(sMs),
      end: fmt(eMs),
      kind: "blocked",
      code: "varjyam",
      severity: "avoid",
      best_for: [],
      score: 18,
    });
    hardBlockSpans.push([sMs, eMs]);
  });

  // Personal chart references
  const moonSign = resolveMoonSign(p);
  const natalNakIdx = resolveNatalNakIndex(p, q);
  const refSign = personalBasis === "lagna_and_moon" ? (p.natalLagnaSign as number) : moonSign;

  // Intraday Tarabala / Chandrabala shift
  const shift = detectIntradayShift(sunriseMs, sunsetMs, natalNakIdx, moonSign, p.zone);
  const effectiveRestDay = restDay && shift.shiftKind !== "improves_after";

  // Transiting malefics at local noon for Ashtama Shuddhi (8th house from Muhurta Lagna)
  const noonDate = new Date(Math.floor((sunriseMs + sunsetMs) / 2));
  const maleficSigns = {
    Saturn: Math.floor(siderealLon("Saturn", noonDate) / 30) % 12,
    Mars: Math.floor(siderealLon("Mars", noonDate) / 30) % 12,
    Rahu: Math.floor(siderealLon("Rahu", noonDate) / 30) % 12,
    Ketu: Math.floor(siderealLon("Ketu", noonDate) / 30) % 12,
  };

  // 1. Personal Muhurta Lagna spans
  const lagnaSpans = daytimeLagnaSpans(sunriseMs, sunsetMs, p.lat, p.lng);

  // 2. 12 Daytime Planetary Horas
  const horaMs = (sunsetMs - sunriseMs) / 12;
  const startHoraIdx = WEEKDAY_HORA_START[q.weekday] ?? 0;
  const horas = Array.from({ length: 12 }, (_, i) => ({
    start: Math.round(sunriseMs + i * horaMs),
    end: Math.round(sunriseMs + (i + 1) * horaMs),
    lord: HORA_SEQ[(startHoraIdx + i) % 7]!,
  }));

  type Candidate = {
    start: number;
    end: number;
    lagnaSign: number;
    lagnaHouse: number;
    horaLord: string;
    score: number;
    bestFor: CalEventType[];
    taraName: string | null;
    afterShift: boolean;
  };

  const candidates: Candidate[] = [];
  const maxBookableScore = effectiveRestDay ? 62 : 98;
  const clampSlot = (v: number) => Math.max(38, Math.min(maxBookableScore, Math.round(v)));

  for (const lg of lagnaSpans) {
    const hRef = refSign >= 0 ? houseFrom(refSign, lg.sign) : 1;
    const hMoon = moonSign >= 0 ? houseFrom(moonSign, lg.sign) : null;

    // Hard-exclude rising signs landing in user's 6th, 8th, or 12th house from refSign
    if (refSign >= 0 && (hRef === 6 || hRef === 8 || hRef === 12)) continue;
    // Also exclude if natal Lagna is known and rising sign lands in natal Moon's 8th house
    if (personalBasis === "lagna_and_moon" && hMoon === 8) continue;

    // Ashtama Shuddhi: 8th sign from Muhurta Lagna
    const eighthFromLagna = (lg.sign + 7) % 12;
    let ashtamaPenalty = 0;
    if (maleficSigns.Saturn === eighthFromLagna || maleficSigns.Mars === eighthFromLagna || maleficSigns.Rahu === eighthFromLagna) {
      ashtamaPenalty = -14;
    } else if (maleficSigns.Ketu === eighthFromLagna) {
      ashtamaPenalty = -8;
    }

    let lagnaBase = 64 + ashtamaPenalty;
    if ([1, 5, 9, 10, 11].includes(hRef)) lagnaBase += 12;
    else if (hRef === 4) lagnaBase += 8;
    else if (hRef === 2) lagnaBase += 5;
    else lagnaBase += 2;

    const lagnaLord = SIGN_LORD[lg.sign]!;
    lagnaBase += functionalPlanetScore(lagnaLord, refSign, p.activeMdLord, p.activeAdLord) * 0.6;

    for (const hr of horas) {
      const iStart = Math.max(lg.start, hr.start);
      const iEnd = Math.min(lg.end, hr.end);
      if (iEnd - iStart < 25 * 60_000) continue;

      const cleanPieces = subtractSpansMs(iStart, iEnd, hardBlockSpans, 25 * 60_000);
      if (!cleanPieces.length) continue;

      const horaFunc = functionalPlanetScore(hr.lord, refSign, p.activeMdLord, p.activeAdLord);

      for (const [ps, pe] of cleanPieces) {
        let segStart = ps;
        let segEnd = pe;
        if (shift.shiftMs != null && shift.shiftMs > ps && shift.shiftMs < pe) {
          if (shift.shiftKind === "improves_after" && pe - shift.shiftMs >= 25 * 60_000) {
            segStart = shift.shiftMs;
          } else if (shift.shiftKind === "caution_after" && shift.shiftMs - ps >= 25 * 60_000) {
            segEnd = shift.shiftMs;
          }
        }
        if (segEnd - segStart < 25 * 60_000) continue;

        const midMs = Math.floor((segStart + segEnd) / 2);
        const moonState = shift.taraAt(midMs);

        if (shift.shiftKind === "caution_after" && shift.shiftMs != null && midMs >= shift.shiftMs && moonState.ch8) {
          continue;
        }

        const overlapsGulika = gulikaSpans.some(([gs, ge]) => segStart < ge && gs < segEnd);
        const intradayLift = moonState.support * 6 + moonState.chandraSupport * 5 + (moonState.ch8 ? -16 : 0);
        const shiftBonus = shift.shiftKind === "improves_after" && shift.shiftMs != null && segStart >= shift.shiftMs - 5 * 60_000 ? 6 : 0;
        const shiftPenalty = shift.shiftKind === "improves_after" && shift.shiftMs != null && segEnd <= shift.shiftMs + 5 * 60_000 ? -12 : 0;

        const rawScore = lagnaBase + horaFunc * 0.75 + intradayLift + shiftBonus + shiftPenalty +
          (dayScore - 60) * 0.22 + (overlapsGulika ? -3 : 0);
        const score = clampSlot(rawScore);

        const bestFor = new Set<CalEventType>(["all"]);
        if (FIXED_SIGNS.has(lg.sign) || [1, 5, 9, 10].includes(hRef) || ["Mercury", "Jupiter", "Venus", "Sun"].includes(hr.lord)) {
          bestFor.add("sign");
        }
        if ([2, 5, 9, 11].includes(hRef) || ["Jupiter", "Venus", "Mercury"].includes(hr.lord)) {
          bestFor.add("money");
        }
        if (MOVABLE_SIGNS.has(lg.sign) || [3, 9, 11].includes(hRef) || ["Moon", "Mercury", "Venus"].includes(hr.lord)) {
          bestFor.add("travel");
        }
        if (DUAL_SIGNS.has(lg.sign) || [1, 3, 5, 9, 11].includes(hRef) || ["Mercury", "Jupiter", "Venus", "Moon"].includes(hr.lord)) {
          bestFor.add("talk");
        }
        if (isSacredDay || [1, 4, 5, 9].includes(hRef) || ["Jupiter", "Sun", "Moon", "Venus"].includes(hr.lord)) {
          bestFor.add("puja");
        }

        candidates.push({
          start: segStart,
          end: segEnd,
          lagnaSign: lg.sign,
          lagnaHouse: hRef,
          horaLord: hr.lord,
          score,
          bestFor: [...bestFor],
          taraName: moonState.name,
          afterShift: Boolean(shift.shiftKind === "improves_after" && shift.shiftMs != null && segStart >= shift.shiftMs - 5 * 60_000),
        });
      }
    }
  }

  // Merge contiguous clean candidates sharing the same Muhurta Lagna if combined duration <= 135m
  candidates.sort((a, b) => a.start - b.start);
  const merged: Candidate[] = [];
  for (const c of candidates) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      prev.lagnaSign === c.lagnaSign &&
      Math.abs(c.start - prev.end) <= 2 * 60_000 &&
      c.end - prev.start <= 135 * 60_000 &&
      Math.abs(c.score - prev.score) <= 10
    ) {
      const pickBetterHora = c.score > prev.score;
      prev.end = c.end;
      prev.score = Math.max(prev.score, c.score);
      if (pickBetterHora) prev.horaLord = c.horaLord;
      prev.bestFor = [...new Set([...prev.bestFor, ...c.bestFor])];
      prev.afterShift = prev.afterShift || c.afterShift;
    } else {
      merged.push({ ...c });
    }
  }

  const maxSlots = effectiveRestDay ? 1 : 4;
  const ranked = [...merged].sort((a, b) => b.score - a.score || (b.end - b.start) - (a.end - a.start));
  const picked: Candidate[] = [];
  for (const c of ranked) {
    if (picked.length >= maxSlots) break;
    if (picked.some((x) => c.start < x.end && x.start < c.end)) continue;
    picked.push(c);
  }
  picked.sort((a, b) => a.start - b.start);

  const bestScore = picked.reduce((m, c) => Math.max(m, c.score), -1);
  let bestAssigned = false;

  const bookable: CalSlot[] = picked.map((c, idx) => {
    const isBest = !effectiveRestDay && !bestAssigned && c.score === bestScore;
    if (isBest) bestAssigned = true;

    let code: CalSlotCode;
    if (effectiveRestDay) {
      code = "calm_focus";
    } else if (c.afterShift) {
      code = "after_midday_shift";
    } else if (isBest || c.score >= 84) {
      code = "personal_peak";
    } else if (isSacredDay && (c.horaLord === "Jupiter" || c.horaLord === "Sun" || c.horaLord === "Moon")) {
      code = "sacred_focus";
    } else if (["Jupiter", "Venus", "Mercury"].includes(c.horaLord) && (c.bestFor.includes("money") || c.bestFor.includes("sign"))) {
      code = "money_sign_flow";
    } else if (c.start < sunriseMs + 3 * 3600_000 && c.score >= 68) {
      code = "morning_clarity";
    } else if (c.score >= 70) {
      code = "strong_momentum";
    } else {
      code = "calm_focus";
    }

    const kind: CalSlotKind = effectiveRestDay
      ? "calm"
      : c.score >= 80
        ? "peak"
        : c.score >= 64
          ? "good"
          : "calm";

    return {
      id: "personal-" + String(idx + 1) + "-" + fmt(c.start).replace(":", ""),
      start: fmt(c.start),
      end: fmt(c.end),
      kind,
      code,
      reason_code: code,
      best_for: c.bestFor,
      score: c.score,
      ...(isBest ? { is_best: true } : {}),
      vedic: {
        lagna_sign: SIGN_NAMES_EN[c.lagnaSign],
        lagna_house: c.lagnaHouse,
        hora_lord: c.horaLord,
        tara_name: c.taraName,
      },
    };
  });

  blocked.sort((a, b) => hmToMin(a.start) - hmToMin(b.start));
  return {
    slots: [...bookable, ...blocked],
    rest_day: effectiveRestDay,
    shift_kind: shift.shiftKind,
    shift_time: shift.shiftTime,
    personal_basis: personalBasis,
  };
}

/** Backward-compatible wrapper returning CalSlot[] directly (used by ask_pro_stream.ts). */
export function computeDaySlots(q: QuickDayFacts, p: CalPlace, dayScore: number, restDay: boolean): CalSlot[] {
  return computePersonalDaySlots(q, p, dayScore, restDay).slots;
}

export function scoreDay(q: QuickDayFacts, place?: CalPlace, festival?: FestivalDay | null): CalDay {
  const wd = q.weekday; // 0 Sun .. 6 Sat
  const cls = nakClass(q.nakIndex);
  const tnum = (q.tithiIndex % 15) + 1;
  const rikta = [4, 9, 14].includes(tnum) && q.tithiIndex !== 29;
  const amavasya = q.tithiIndex === 29;
  const purnima = q.tithiIndex === 14;
  const ekadashi = tnum === 11;
  const shukla = q.tithiIndex < 15;
  const ch8 = q.chandraHouse === 8;
  const tara = q.taraSupport ?? 0;
  const chandra = q.chandraSupport ?? 0;
  const harsh = cls === "ugra" || cls === "tikshna";
  const s: Record<AreaId, number> = { money: 0, travel: 0, talks: 0, love: 0, health: 0, rest: 0, new_starts: 0 };

  s.money += (cls === "kshipra" ? 1.5 : 0) + (cls === "sthira" || cls === "mridu" ? 0.5 : 0) +
    (wd === 3 || wd === 4 ? 1 : wd === 5 ? 0.5 : 0) + (rikta ? -1 : 0) + (amavasya ? -1 : 0) + tara * 0.75;
  s.travel += (cls === "chara" ? 1.5 : cls === "kshipra" ? 1 : cls === "mridu" ? 0.5 : 0) +
    (cls === "sthira" || harsh ? -1 : 0) + (ch8 ? -2 : 0) + ([1, 3, 4, 5].includes(wd) ? 0.5 : wd === 2 || wd === 6 ? -0.5 : 0) +
    (rikta ? -1 : 0) + tara * 0.5;
  s.talks += (wd === 3 ? 1.5 : wd === 4 || wd === 1 ? 0.5 : wd === 2 ? -1 : 0) + chandra * 0.75 + tara * 0.5 +
    (cls === "mridu" || cls === "kshipra" ? 0.5 : 0) + (ch8 ? -2 : 0);
  s.love += (wd === 5 ? 1.5 : wd === 1 ? 1 : wd === 2 ? -0.5 : 0) + (cls === "mridu" ? 1.5 : cls === "sthira" ? 0.5 : harsh ? -1 : 0) +
    (purnima ? 1 : shukla ? 0.5 : 0) + (ch8 ? -1.5 : 0) + (amavasya ? -1 : 0) + chandra * 0.5;
  s.health += (wd === 0 ? 1 : wd === 4 ? 0.5 : 0) + (cls === "sthira" || cls === "kshipra" ? 0.5 : 0) + (ch8 ? -1 : 0) + tara * 0.5;
  s.rest += (ch8 ? 2 : 0) + (amavasya ? 1.5 : 0) + (wd === 6 ? 1 : 0) + (q.rank <= -1 ? 1 : 0) + (harsh ? 0.5 : 0) + (rikta ? 0.5 : 0);
  s.new_starts += (wd === 4 ? 1.5 : [1, 3, 5].includes(wd) ? 0.5 : 0) +
    (cls === "sthira" ? 1.5 : cls === "kshipra" ? 1 : cls === "mridu" ? 0.5 : harsh ? -1.5 : 0) +
    (shukla ? 0.5 : 0) + (rikta ? -1.5 : 0) + (amavasya ? -2 : 0) + (ch8 ? -2 : 0) + tara * 0.75;
  for (const k of AREA_IDS) s[k] = Math.round(s[k] * 4) / 4;

  const restDay = ch8 || amavasya || q.rank <= -2;
  const ranked = AREA_IDS.filter((a) => a !== "rest").sort((a, b) => s[b] - s[a] || AREA_IDS.indexOf(a) - AREA_IDS.indexOf(b));
  const janmaGroup = q.tara === "Janma";
  const eligible = janmaGroup ? ranked.filter((a) => a !== "new_starts") : ranked;
  let favours: AreaId[] = eligible.filter((a) => s[a] >= 1.5).slice(0, 2);
  if (restDay) favours = ["rest", ...favours.slice(0, 1)];
  else if (!favours.length && s.rest >= 1.5) favours = ["rest"];
  else if (!favours.length) favours = eligible.slice(0, 1);
  const low = [...ranked].reverse().find((a) => s[a] <= -1 && !favours.includes(a)) ?? null;
  const why = whyCode(q);
  const fest = festival ?? null;
  const isSacredDay = Boolean(fest || ekadashi || purnima);
  const { day_score, event_scores, event_tiers } = computeEventScoresAndTiers(q, s, fest);
  const computed = place ? computePersonalDaySlots(q, place, day_score, restDay, isSacredDay) : null;
  const effectiveRest = computed?.rest_day ?? restDay;
  const tone: DayTone = effectiveRest ? "rest" : q.rank >= 1 ? "supportive" : "mixed";
  const bestPersonal = computed?.slots.find((sl) => sl.kind !== "blocked" && sl.is_best) ??
    computed?.slots.find((sl) => sl.kind !== "blocked");

  return {
    date: q.date,
    weekday: wd,
    tone,
    favours,
    avoid: low,
    chandrashtama: ch8,
    peak: Math.max(...ranked.map((a) => s[a])),
    scores: s,
    best: bestPersonal ? { start: bestPersonal.start, end: bestPersonal.end } : pickBest(q, restDay),
    rahu: q.rahu,
    tithi: q.tithi,
    nakshatra: q.nakshatra,
    tara: q.tara,
    birth_star: isSameStar(q),
    why,
    best_kind: (computed?.rest_day ?? restDay) ? "calm" : "go",
    ...(why === "janma" && q.natalNakIndex != null && q.natalNakIndex >= 0 ? { natal_star: NAKSHATRAS[q.natalNakIndex] ?? null } : {}),
    festival: fest ? fest.name.en : null,
    day_score,
    event_scores,
    event_tiers,
    sunrise: q.sunrise ?? null,
    sunset: q.sunset ?? null,
    yoga: q.yoga ?? null,
    karana: q.karana ?? null,
    paksha: q.paksha,
    chandra_house: q.chandraHouse ?? null,
    chandra_support: q.chandraSupport ?? null,
    tara_support: q.taraSupport ?? null,
    festival_info: fest ? { key: fest.key, kind: fest.kind, name: fest.name } : null,
    ...(computed
      ? {
          rest_day: computed.rest_day,
          shift_kind: computed.shift_kind,
          shift_time: computed.shift_time,
          personal_basis: computed.personal_basis,
          slots: computed.slots,
        }
      : { rest_day: restDay }),
  };
}

/** Janma tara repeats every 9 stars; the birth star itself is the 0th offset only. */
function isSameStar(q: QuickDayFacts): boolean {
  return q.natalNakIndex != null && q.natalNakIndex >= 0 && q.natalNakIndex === q.nakIndex;
}

/**
 * Next full moon / new moon dates (sunrise tithi) on or after `from`, within ~31 days.
 * Estimates from today's tithi, then checks a few nearby sunrises (cheap: ~6 day evaluations).
 */
export function moonDates(from: string, p: CalPlace): { purnima: string | null; amavasya: string | null } {
  const start = DateTime.fromISO(from, { zone: p.zone });
  const q0 = dayFacts(from, p);
  if (!q0) return { purnima: null, amavasya: null };
  const find = (target: number): string | null => {
    if (q0.tithiIndex === target) return from;
    const ahead = (target - q0.tithiIndex + 30) % 30;
    const est = Math.round(ahead * 0.984);
    for (const off of [est, est - 1, est + 1, est - 2, est + 2]) {
      if (off < 0 || off > 31) continue;
      const d = start.plus({ days: off }).toISODate()!;
      const q = dayFacts(d, p);
      if (q && q.tithiIndex === target) return d;
    }
    return est >= 0 && est <= 31 ? start.plus({ days: est }).toISODate()! : null;
  };
  return { purnima: find(14), amavasya: find(29) };
}

export type CalPlace = {
  zone: string;
  lat: number;
  lng: number;
  natalNakshatra: string | null;
  natalRashi: string | null;
  /** 0..11 sidereal Lagna when exact birth time is known. */
  natalLagnaSign?: number | null;
  /** 0..11 sidereal Moon sign (falls back to natalRashi when omitted). */
  natalMoonSign?: number | null;
  /** Active Vimshottari Mahadasha lord. */
  activeMdLord?: string | null;
  /** Active Vimshottari Antardasha lord. */
  activeAdLord?: string | null;
};

export function dayFacts(date: string, p: CalPlace): QuickDayFacts | null {
  return quickDayFacts({ date, zone: p.zone, latitude: p.lat, longitude: p.lng, natalNakshatra: p.natalNakshatra, natalRashi: p.natalRashi });
}

/** Per-isolate cache: a month for one place + personal chart never changes (deterministic). */
const MONTH_CACHE = new Map<string, CalDay[]>();
const MONTH_CACHE_MAX = 300;

export function monthDays(month: string, p: CalPlace): CalDay[] {
  const key = [
    CAL_VERSION, month, p.zone, p.lat.toFixed(3), p.lng.toFixed(3),
    p.natalNakshatra ?? "", p.natalRashi ?? "", p.natalLagnaSign ?? "",
    p.natalMoonSign ?? "", p.activeMdLord ?? "", p.activeAdLord ?? "",
  ].join("|");
  const hit = MONTH_CACHE.get(key);
  if (hit) return hit;
  const out = computeMonthDays(month, p);
  if (MONTH_CACHE.size >= MONTH_CACHE_MAX) MONTH_CACHE.delete(MONTH_CACHE.keys().next().value!);
  MONTH_CACHE.set(key, out);
  return out;
}

function computeMonthDays(month: string, p: CalPlace): CalDay[] {
  const start = DateTime.fromISO(month + "-01", { zone: p.zone });
  const end = start.endOf("month");
  const festList = start.isValid && end.isValid
    ? festivalsBetween(start.toISODate()!, end.toISODate()!, { zone: p.zone, lat: p.lat, lng: p.lng })
    : [];
  const festByDate = new Map<string, FestivalDay>();
  for (const f of festList) {
    if (!festByDate.has(f.date)) festByDate.set(f.date, f);
  }
  const out: CalDay[] = [];
  for (let d = start; d.month === start.month; d = d.plus({ days: 1 })) {
    const iso = d.toISODate()!;
    const q = dayFacts(iso, p);
    if (q) out.push(scoreDay(q, p, festByDate.get(iso) ?? null));
  }
  for (let i = 0; i < out.length; i++) {
    if (!out[i]!.rest_day) continue;
    const nextGood = out.slice(i + 1).find((x) => !x.rest_day && x.day_score >= 60);
    if (nextGood) out[i]!.next_good_date = nextGood.date;
  }
  return out;
}

// ------------------------------------------------------------------ couples

export type CoupleDayType = "warm" | "soft" | "support_a" | "support_b" | "talk" | "ordinary";
export function coupleDayType(a: QuickDayFacts, b: QuickDayFacts): CoupleDayType {
  const ch8a = a.chandraHouse === 8, ch8b = b.chandraHouse === 8;
  if (ch8a || ch8b) {
    if (ch8a && !ch8b && b.rank >= 0) return "support_a";
    if (ch8b && !ch8a && a.rank >= 0) return "support_b";
    return "soft";
  }
  if (a.rank <= -1 && b.rank <= -1) return "soft";
  if (a.rank <= -2 && b.rank >= 0) return "support_a";
  if (b.rank <= -2 && a.rank >= 0) return "support_b";
  if (Math.min(a.rank, b.rank) >= 0 && a.rank + b.rank >= 2) return "warm";
  if (a.weekday === 3 || (a.taraSupport === 1 && b.taraSupport === 1)) return "talk";
  return "ordinary";
}

// ------------------------------------------------------------------ year

export const THEME_BY_LORD: Record<string, string> = {
  Sun: "lead", Moon: "home", Mars: "act", Mercury: "learn", Jupiter: "grow",
  Venus: "connect", Saturn: "build", Rahu: "explore", Ketu: "reflect",
};
const RASHIS = ["mesha", "vrishabha", "mithuna", "karka", "simha", "kanya", "tula", "vrishchika", "dhanu", "makara", "kumbha", "meena"];

/** Month theme from the Sun's house counted from the natal Moon (moves one sign a month). */
export const SUN_HOUSE_THEME = ["", "spotlight", "money", "courage", "home", "create", "health", "partner", "inward", "luck", "career", "gains", "rest"] as const;
export type MonthTheme = typeof SUN_HOUSE_THEME[number] | "eclipse" | "review" | "pace";
export type MonthNote = "eclipse_solar" | "eclipse_lunar" | "merc_rx" | "jup_shift" | "sat_shift" | "rahu_moon";

export type YearMonth = {
  month: string;
  /** Transit-driven theme code (cal.mtheme.*). */
  theme: MonthTheme;
  /** The Sun-house theme when an override (eclipse / review / pace) took the headline. */
  sun_theme: MonthTheme;
  /** Dasha backdrop (cal.theme.*): the antardasha lord's flavour, constant for months at a time. */
  backdrop: string;
  ad_lord: string | null;
  ad_change: boolean;
  supportive_days: number;
  rest_days: number;
  chandrashtama_days: number;
  mercury_rx_days: number;
  notes: MonthNote[];
  best_dates: { date: string; area: AreaId }[];
  slow: "sade_sati" | "ashtama_shani" | null;
  jupiter_lift: boolean;
};

const YEAR_CACHE = new Map<string, YearMonth[]>();
const angDiff = (a: number, b: number) => ((b - a + 540) % 360) - 180;

export function yearMonths(
  fromMonth: string,
  p: CalPlace,
  lordsAt: (d: Date) => { ad: string | null },
  count = 12,
  /** Best dates before this day are dropped (the current month never lists past days). */
  today: string | null = null,
): YearMonth[] {
  const f0 = DateTime.fromISO(`${fromMonth}-01`, { zone: p.zone });
  const lordKey = Array.from({ length: count }, (_, i) => {
    const mm = f0.plus({ months: i });
    return `${lordsAt(mm.set({ day: 1, hour: 12 }).toJSDate()).ad}.${lordsAt(mm.set({ day: 15, hour: 12 }).toJSDate()).ad}.${lordsAt(mm.endOf("month").set({ hour: 12 }).toJSDate()).ad}`;
  }).join(",");
  const ck = `${today ?? ""}|${fromMonth}|${count}|${p.zone}|${p.lat}|${p.lng}|${p.natalRashi}|${p.natalNakshatra ?? ""}|${lordKey}`;
  const hit = YEAR_CACHE.get(ck);
  if (hit) return hit;
  const moonSign = p.natalRashi ? RASHIS.indexOf(p.natalRashi.toLowerCase()) : -1;
  const ref = moonSign >= 0 ? moonSign : 0;
  const out: YearMonth[] = [];
  const first = DateTime.fromISO(`${fromMonth}-01`, { zone: p.zone });
  for (let i = 0; i < count; i++) {
    const m = first.plus({ months: i });
    const key = m.toFormat("yyyy-MM");
    const days = monthDays(key, p);
    const at = (day: number) => m.set({ day: Math.min(day, m.daysInMonth ?? 28), hour: 12 }).toJSDate();
    const mid = at(15);
    const start = at(1);
    const end = m.endOf("month").set({ hour: 12 }).toJSDate();
    const adMid = lordsAt(mid).ad;
    const adChange = lordsAt(start).ad !== lordsAt(end).ad;
    const sign = (g: Parameters<typeof siderealLon>[0], d: Date) => Math.floor(siderealLon(g, d) / 30);
    let slow: YearMonth["slow"] = null;
    let lift = false;
    const notes: MonthNote[] = [];
    if (moonSign >= 0) {
      const hs = houseFrom(moonSign, sign("Saturn", mid));
      if (hs === 12 || hs === 1 || hs === 2) slow = "sade_sati";
      else if (hs === 8) slow = "ashtama_shani";
      lift = [2, 5, 7, 9, 11].includes(houseFrom(moonSign, sign("Jupiter", mid)));
      if (houseFrom(moonSign, sign("Rahu", mid)) === 1) notes.push("rahu_moon");
    }
    if (sign("Jupiter", start) !== sign("Jupiter", end)) notes.push("jup_shift");
    if (sign("Saturn", start) !== sign("Saturn", end)) notes.push("sat_shift");
    // Mercury retrograde days (longitude going backwards day to day).
    let rx = 0;
    let prev = siderealLon("Mercury", at(1));
    const n = m.daysInMonth ?? 30;
    for (let d = 2; d <= n + 1; d++) {
      const dt = d <= n ? at(d) : m.plus({ months: 1 }).set({ day: 1, hour: 12 }).toJSDate();
      const cur = siderealLon("Mercury", dt);
      if (angDiff(prev, cur) < 0) rx++;
      prev = cur;
    }
    if (rx >= 5) notes.push("merc_rx");
    // Eclipses: a new / full moon with the Sun close to the nodes.
    for (const d of days) {
      if (d.why !== "amavasya" && d.why !== "purnima") continue;
      const dt = DateTime.fromISO(d.date, { zone: p.zone }).set({ hour: 12 }).toJSDate();
      const off = Math.abs(angDiff(siderealLon("Sun", dt), siderealLon("Rahu", dt)));
      if (Math.min(off, 180 - off) <= 12) {
        const code: MonthNote = d.why === "amavasya" ? "eclipse_solar" : "eclipse_lunar";
        if (!notes.includes(code)) notes.unshift(code);
      }
    }
    const supportive = days.filter((d) => d.tone === "supportive").length;
    const rest = days.filter((d) => d.tone === "rest").length;
    const ch8 = days.filter((d) => d.chandrashtama).length;
    const sunTheme = SUN_HOUSE_THEME[houseFrom(ref, sign("Sun", at(20)))] as MonthTheme;
    let theme: MonthTheme = sunTheme;
    const before = out[out.length - 1]?.theme;
    const pick = (t: MonthTheme) => { if (t !== before) theme = t; };
    if (notes.some((x) => x.startsWith("eclipse"))) pick("eclipse");
    else if (rx >= 10) pick("review");
    else if (rest >= 10 && rest > supportive) pick("pace");
    const best = days
      .filter((d) => d.tone === "supportive" && (!today || d.date >= today))
      .flatMap((d) => d.favours.filter((f) => f !== "rest").slice(0, 1).map((f) => ({ date: d.date, area: f, s: d.scores[f] })))
      .sort((a, b) => b.s - a.s || a.date.localeCompare(b.date))
      .slice(0, 3)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(({ date, area }) => ({ date, area }));
    out.push({
      month: key,
      theme,
      sun_theme: sunTheme,
      backdrop: adMid ? (THEME_BY_LORD[adMid] ?? "build") : "build",
      ad_lord: adMid,
      ad_change: adChange,
      supportive_days: supportive,
      rest_days: rest,
      chandrashtama_days: ch8,
      mercury_rx_days: rx,
      notes,
      best_dates: best,
      slow,
      jupiter_lift: lift,
    });
  }
  if (YEAR_CACHE.size > 200) YEAR_CACHE.clear();
  YEAR_CACHE.set(ck, out);
  return out;
}

// ------------------------------------------------------------------ purpose calendar (muhurta)

export const PURPOSES = ["marriage", "housewarming", "vehicle_property", "business_start", "travel", "education"] as const;
export type Purpose = (typeof PURPOSES)[number];
export type PurposeTone = "favourable" | "mixed" | "caution";

/** Classical muhurta nakshatra lists (0-based) and weekdays (0 Sun .. 6 Sat) per purpose. */
const PURPOSE_RULES: Record<Purpose, { naks: number[]; days: number[]; shuklaPlus: boolean }> = {
  marriage: { naks: [3, 4, 9, 11, 12, 14, 16, 18, 20, 25, 26], days: [1, 3, 4, 5], shuklaPlus: true },
  housewarming: { naks: [3, 4, 11, 13, 16, 20, 22, 23, 25, 26], days: [1, 3, 4, 5], shuklaPlus: true },
  vehicle_property: { naks: [0, 3, 4, 6, 7, 12, 13, 14, 16, 21, 22, 23, 26], days: [1, 3, 4, 5], shuklaPlus: false },
  business_start: { naks: [0, 3, 4, 7, 11, 12, 13, 16, 20, 21, 25, 26], days: [1, 3, 4, 5], shuklaPlus: true },
  travel: { naks: [0, 4, 6, 7, 12, 16, 21, 22, 26], days: [0, 1, 3, 4, 5], shuklaPlus: false },
  education: { naks: [0, 4, 6, 7, 12, 13, 14, 21, 22, 23, 26], days: [0, 3, 4, 5], shuklaPlus: false },
};
/** Yogas avoided for auspicious starts. */
const BAD_YOGAS = new Set(["vishkambha", "atiganda", "shula", "shoola", "ganda", "vyaghata", "vajra", "vyatipata", "parigha", "vaidhriti"]);

export type PurposeChecks = { tithi: boolean; vara: boolean; nakshatra: boolean; yoga: boolean | null; karana: boolean | null; tara: boolean | null; chandra: boolean | null };
export type PurposeDay = {
  /** Audit P0: explicit per-limb verdicts, and an honest label (a shortlist, never a ceremony muhurta). */
  verdicts?: Record<string, "pass" | "fail" | "unknown" | "not_applicable">;
  level?: "personal_shortlist" | "general_shortlist";
  kind?: "shortlist";
  date: string;
  tone: PurposeTone;
  checks: PurposeChecks;
  /** The day's best daylight window (after sunrise, outside Rahu kalam), only on non-caution days. */
  window: { start: string; end: string } | null;
  sunrise: string | null;
  /** Main reason code for the phrase bank (cal.p.why.*). */
  why: "all_clear" | "chandrashtama" | "amavasya" | "rikta" | "tara_bad" | "yoga" | "nakshatra" | "weekday" | "stars_disagree";
  stars_disagree?: boolean;
};

export function purposeDay(q: QuickDayFacts, purpose: Purpose): PurposeDay {
  const r = PURPOSE_RULES[purpose];
  const tnum = (q.tithiIndex % 15) + 1;
  const amavasya = q.tithiIndex === 29;
  const rikta = [4, 9, 14].includes(tnum) && !amavasya;
  const ch8 = q.chandraHouse === 8;
  const tithiOk = (ti: number) => { const tn = (ti % 15) + 1; return ti !== 29 && ![4, 9, 14].includes(tn) && (!r.shuklaPlus || ti < 15 || tn <= 5); };
  // Audit P0 #56: an unknown / empty yoga is UNKNOWN, never a pass.
  const yogaOk = (y: string | null | undefined) => { const k = String(y ?? "").toLowerCase().replace(/[^a-z]/g, ""); return !k || k === "unknown" ? null : !BAD_YOGAS.has(k); };
  const checks: PurposeChecks = {
    tithi: !amavasya && !rikta && (!r.shuklaPlus || q.tithiIndex < 15 || tnum <= 5),
    vara: r.days.includes(q.weekday),
    nakshatra: r.naks.includes(q.nakIndex),
    yoga: yogaOk(q.yoga),
    // Audit P0: a missing karana is unknown, never a pass. Vishti is a fail.
    karana: q.karana ? q.karana !== "Vishti" : null,
    tara: q.taraSupport == null ? null : q.taraSupport >= 0,
    chandra: q.chandraSupport == null ? null : q.chandraSupport >= 0 && !ch8,
  };
  let why: PurposeDay["why"] = "all_clear";
  let tone: PurposeTone;
  const hard = ch8 || amavasya;
  const softFails = [!checks.tithi, !checks.yoga, checks.karana === false, checks.tara === false, !checks.nakshatra, !checks.vara].filter(Boolean).length;
  // Favourable: the core limbs pass (purpose star, tithi, tarabala, chandrabala) with at most one
  // minor limb (weekday, yoga, karana) off. Caution: Chandrashtama, Amavasya, or most limbs failing.
  // Audit P0: favourable needs every core limb to PASS (unknown tara/chandra/karana never counts as a pass) and Vishti never passes.
  const core = checks.nakshatra && checks.tithi && checks.tara === true && checks.chandra === true && checks.karana === true;
  const minorFails = [!checks.vara, !checks.yoga].filter(Boolean).length;
  if (hard || (rikta && checks.tara === false) || softFails >= 4) tone = "caution";
  else if (core && minorFails <= 1) tone = "favourable";
  else tone = "mixed";
  const v = (x: boolean | null) => (x == null ? "unknown" : x ? "pass" : "fail") as Verdict;
  const verdicts: Record<string, Verdict> = { tithi: v(checks.tithi), vara: v(checks.vara), nakshatra: v(checks.nakshatra), yoga: v(checks.yoga), karana: v(checks.karana), tara: v(checks.tara), chandra: v(checks.chandra), lagna: "not_applicable", ceremony: "not_applicable" };
  const level: PurposeDay["level"] = checks.tara == null || checks.chandra == null ? "general_shortlist" : "personal_shortlist";
  // Slot = the part of a good daylight slot where the limbs that passed at sunrise STILL pass (split at real boundaries).
  // Audit P0 #52/#53: Tarabala and Chandrabala are recomputed AT THE SLOT when the Moon's star or sign changed after sunrise.
  const taraAt = (nk: number) => q.natalNakIdx == null ? null : ![2, 4, 6].includes(((nk - q.natalNakIdx + 27) % 27) % 9);
  const chandraAt = (rs: number) => { if (q.birthSignIdx == null) return null; const h = ((rs - q.birthSignIdx + 12) % 12) + 1; return [1, 3, 6, 7, 10, 11].includes(h); };
  const slotOk = (ti: number, nk: number, ka: string, yo: string, rs?: number) => (!checks.tithi || tithiOk(ti)) && (!checks.nakshatra || r.naks.includes(nk)) && ka !== "Vishti" && (!checks.yoga || yogaOk(yo) === true)
    && (checks.tara == null || taraAt(nk) !== false) && (checks.chandra == null || rs == null || chandraAt(rs) !== false);
  const slot = tone === "caution" ? null : pickSlot(q, slotOk);
  if (ch8) why = "chandrashtama";
  else if (amavasya) why = "amavasya";
  else if (rikta) why = "rikta";
  else if (checks.tara === false) why = "tara_bad";
  else if (!checks.yoga || !checks.karana) why = "yoga";
  else if (!checks.nakshatra) why = "nakshatra";
  else if (!checks.vara) why = "weekday";
  return { date: q.date, tone, checks, verdicts, level, kind: "shortlist", window: slot, sunrise: q.sunrise ?? null, why };
}
export type Verdict = "pass" | "fail" | "unknown" | "not_applicable";
/** Split each good slot at the day's limb changes and keep the first piece (at least 24 minutes) where the rules still hold. */
export function pickSlot(q: QuickDayFacts, ok: (ti: number, nk: number, ka: string, yo: string, rs?: number) => boolean): { start: string; end: string } | null {
  const mins = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
  const hm = (m: number) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const ch = (q.changes ?? []).map((c) => ({ m: mins(c.at), c }));
  const at = (m: number) => { let st = { ti: q.tithiIndex, nk: q.nakIndex, ka: q.karana ?? "", yo: String(q.yoga ?? ""), rs: q.moonRashiIdx as number | undefined }; for (const x of ch) if (x.m <= m) st = { ti: x.c.tithiIndex, nk: x.c.nakIndex, ka: x.c.karana, yo: x.c.yoga, rs: x.c.moonRashi }; return st; };
  const best = pickBest(q, false);
  const order = best ? [best, ...q.good.filter((w) => w.start !== best.start)] : q.good;
  for (const w of order) {
    const a = mins(w.start), z = mins(w.end);
    const cuts = [a, ...ch.map((x) => x.m).filter((m) => m > a && m < z), z];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const s = at(cuts[i]);
      if (cuts[i + 1] - cuts[i] >= 24 && ok(s.ti, s.nk, s.ka, s.yo, s.rs)) return { start: hm(cuts[i]), end: hm(cuts[i + 1]) };
    }
  }
  return null;
}

/**
 * A month for one purpose. With a likely (unconfirmed) star, every candidate star is scored and
 * any day where they disagree is shown as mixed, never favourable.
 */
export function purposeMonth(month: string, places: CalPlace[], purpose: Purpose): PurposeDay[] {
  if (!places.length) return [];
  const start = DateTime.fromISO(`${month}-01`, { zone: places[0].zone });
  const out: PurposeDay[] = [];
  for (let d = start; d.month === start.month; d = d.plus({ days: 1 })) {
    const iso = d.toISODate()!;
    const days = places.map((p) => dayFacts(iso, p)).filter((q): q is QuickDayFacts => q != null).map((q) => purposeDay(q, purpose));
    if (!days.length) continue;
    const first = days[0];
    // Audit P0 #54/#55: a window is shown only where it holds for EVERY plausible star (intersection), never candidate 0's.
    const window = commonWindow(days.map((x) => x.window));
    if (days.some((x) => x.tone !== first.tone)) {
      const anyCaution = days.some((x) => x.tone === "caution");
      out.push({ ...first, tone: "mixed", why: "stars_disagree", stars_disagree: true, window: anyCaution ? null : window });
    } else out.push(days.length > 1 ? { ...first, window } : first);
  }
  return out;
}

/** Intersection of every candidate's slot ("HH:mm"); null when any candidate has none or the overlap is under 24 minutes. */
export function commonWindow(ws: ({ start: string; end: string } | null)[]): { start: string; end: string } | null {
  if (!ws.length || ws.some((w) => !w)) return null;
  const m = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
  const a = Math.max(...ws.map((w) => m(w!.start))), z = Math.min(...ws.map((w) => m(w!.end)));
  if (z - a < 24) return null;
  const hm = (x: number) => String(Math.floor(x / 60)).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0");
  return { start: hm(a), end: hm(z) };
}
