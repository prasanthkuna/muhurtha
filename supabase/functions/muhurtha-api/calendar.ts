/**
 * Month & Year Tuning Calendar — fully deterministic (no LLM). Scores what each date favours
 * from the same sunrise Panchanga the Today screen uses (tara, chandrabala, tithi, nakshatra
 * class, weekday) and returns codes only; every word comes from the reviewed phrase bank in
 * the PWA (messages-bond.ts) or bond_phrases.ts for pushes.
 */
import { DateTime } from "luxon";
import { quickDayFacts, type QuickDayFacts } from "./panchanga.ts";
import { houseFrom, siderealLon } from "./grahas.ts";
import { NAKSHATRAS } from "./vimshottari.ts";
import { abhijitSpan, dayChoghadiya, divideDaylight, durmuhurtaSpans, sunriseSunset, timeStrInZone } from "./solar.ts";
import { festivalsBetween, type FestivalDay } from "./festivals.ts";

export const CAL_VERSION = "cal-v2";
export const CAL_EVENT_TYPES = ["all", "sign", "money", "travel", "talk", "puja"] as const;
export type CalEventType = (typeof CAL_EVENT_TYPES)[number];
export type CalDayTier = "peak" | "good" | "neutral" | "caution" | "avoid";
export type CalSlotKind = "peak" | "good" | "blocked";
export type CalSlotCode = "brahma" | "abhijit" | "amrit" | "shubh" | "labh" | "char" | "rahu" | "yamagandam" | "gulika" | "durmuhurta";
export type CalSlot = {
  id: string;
  start: string;
  end: string;
  kind: CalSlotKind;
  code: CalSlotCode;
  best_for: CalEventType[];
  score: number;
  is_best?: boolean;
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
  /** Real sunrise-anchored bookable Muhurta slots & blocked windows. */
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
): { day_score: number; event_scores: Record<CalEventType, number>; event_tiers: Record<CalDayTier extends string ? CalEventType : never, CalDayTier> } {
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

  // Map raw area scores (~ -4.5 .. +4.25) smoothly onto 0-100 with distinct per-intent profiles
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

  // Overall "all" score: reflects Tara, Chandra, Tithi, and top practical intent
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
    // Sacred days like Ekadashi, Purnima, Amavasya remain supportive for Puja/Vrata unless Chandrashtama
    puja: tierFor(puja, ch8 && !festival && !ekadashi && !purnima),
  };

  return { day_score: all, event_scores, event_tiers };
}

function hmToMin(hm: string): number {
  const [h, m] = hm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function computeDaySlots(q: QuickDayFacts, p: CalPlace, dayScore: number, restDay: boolean): CalSlot[] {
  const day = DateTime.fromISO(q.date, { zone: p.zone });
  if (!day.isValid) return [];
  const sun = sunriseSunset(day.set({ hour: 12, minute: 0 }).toJSDate(), p.lat, p.lng);
  if (!Number.isFinite(sun.sunrise.getTime()) || !Number.isFinite(sun.sunset.getTime())) return [];

  const slices = divideDaylight(sun, q.weekday);
  const chogs = dayChoghadiya(sun, q.weekday);
  const durmuhurtas = durmuhurtaSpans(sun, q.weekday);
  const ab = abhijitSpan(sun);
  const fmt = (d: Date) => timeStrInZone(d, p.zone);

  const blocked: CalSlot[] = [];
  const hardBlockSpans: [number, number][] = [];

  for (const s of slices) {
    const start = fmt(s.start);
    const end = fmt(s.end);
    if (s.isRahu) {
      blocked.push({ id: "rahu", start, end, kind: "blocked", code: "rahu", best_for: [], score: 15 });
      hardBlockSpans.push([hmToMin(start), hmToMin(end)]);
    }
    if (s.isYamagandam) {
      blocked.push({ id: "yamagandam", start, end, kind: "blocked", code: "yamagandam", best_for: [], score: 22 });
      hardBlockSpans.push([hmToMin(start), hmToMin(end)]);
    }
    if (s.isGulika) {
      blocked.push({ id: "gulika", start, end, kind: "blocked", code: "gulika", best_for: [], score: 34 });
    }
  }

  durmuhurtas.forEach((span, idx) => {
    const start = fmt(span.start);
    const end = fmt(span.end);
    blocked.push({
      id: `durmuhurta-${idx + 1}`,
      start,
      end,
      kind: "blocked",
      code: "durmuhurta",
      best_for: [],
      score: 26,
    });
  });

  const bookable: CalSlot[] = [];
  const baseLift = (q.taraSupport ?? 0) * 6 + (q.chandraSupport ?? 0) * 5;
  const maxBookableScore = restDay ? 66 : 98;
  const clampSlot = (v: number) => Math.max(38, Math.min(maxBookableScore, Math.round(v)));

  // 1. Brahma Muhurta (96m to 48m before sunrise)
  const brahmaStart = new Date(sun.sunrise.getTime() - 96 * 60_000);
  const brahmaEnd = new Date(sun.sunrise.getTime() - 48 * 60_000);
  bookable.push({
    id: "brahma",
    start: fmt(brahmaStart),
    end: fmt(brahmaEnd),
    kind: !restDay && dayScore >= 72 ? "peak" : "good",
    code: "brahma",
    best_for: ["puja", "all"],
    score: clampSlot(74 + baseLift * 0.6),
  });

  // 2. Auspicious daytime Choghadiya slices (excluding any slice that is Rahu Kalam or Yamagandam)
  const chogCodeMap: Record<string, { code: CalSlotCode; best_for: CalEventType[]; base: number }> = {
    Amrit: { code: "amrit", best_for: ["all", "sign", "money", "talk", "puja"], base: 84 },
    Shubh: { code: "shubh", best_for: ["all", "sign", "money", "talk", "puja"], base: 80 },
    Labh: { code: "labh", best_for: ["all", "money", "sign"], base: 78 },
    Char: { code: "char", best_for: ["all", "travel", "talk"], base: 74 },
  };
  chogs.forEach((c, idx) => {
    const meta = chogCodeMap[c.name];
    if (!meta) return;
    const slice = slices[idx];
    if (slice && (slice.isRahu || slice.isYamagandam)) return;
    const start = fmt(c.start);
    const end = fmt(c.end);
    const slotScore = clampSlot(meta.base + baseLift + (slice?.isGulika ? -8 : 0) + (dayScore - 60) * 0.25);
    bookable.push({
      id: `chog-${meta.code}-${idx + 1}`,
      start,
      end,
      kind: !restDay && slotScore >= 82 ? "peak" : "good",
      code: meta.code,
      best_for: meta.best_for,
      score: slotScore,
    });
  });

  // 3. Abhijit Muhurta (excluded on Wednesday and if overlapping Rahu/Yamagandam)
  const abStart = fmt(ab.start);
  const abEnd = fmt(ab.end);
  const abMinS = hmToMin(abStart);
  const abMinE = hmToMin(abEnd);
  const abHitsHardBlock = hardBlockSpans.some(([bs, be]) => overlaps(abMinS, abMinE, bs, be));
  if (q.weekday !== 3 && !abHitsHardBlock) {
    const abScore = clampSlot(90 + baseLift + (dayScore - 60) * 0.25);
    bookable.push({
      id: "abhijit",
      start: abStart,
      end: abEnd,
      kind: !restDay && abScore >= 80 ? "peak" : "good",
      code: "abhijit",
      best_for: ["all", "sign", "money", "travel", "talk", "puja"],
      score: abScore,
    });
  }

  // Mark top bookable slot as is_best
  bookable.sort((a, b) => hmToMin(a.start) - hmToMin(b.start));
  if (bookable.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < bookable.length; i++) {
      // Prefer daytime slots (not Brahma) for default "Best" badge unless Brahma is much stronger
      const cur = bookable[i]!;
      const prev = bookable[bestIdx]!;
      const curRank = cur.score + (cur.code === "brahma" ? -10 : 0);
      const prevRank = prev.score + (prev.code === "brahma" ? -10 : 0);
      if (curRank > prevRank) bestIdx = i;
    }
    bookable[bestIdx]!.is_best = true;
  }

  blocked.sort((a, b) => hmToMin(a.start) - hmToMin(b.start));
  return [...bookable, ...blocked];
}

export function scoreDay(q: QuickDayFacts, place?: CalPlace, festival?: FestivalDay | null): CalDay {
  const wd = q.weekday; // 0 Sun .. 6 Sat
  const cls = nakClass(q.nakIndex);
  const tnum = (q.tithiIndex % 15) + 1;
  const rikta = [4, 9, 14].includes(tnum) && q.tithiIndex !== 29;
  const amavasya = q.tithiIndex === 29;
  const purnima = q.tithiIndex === 14;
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
  // Janma-group days (birth star and its two sister stars) are low-energy days in muhurta:
  // never advertise them as good for new starts, whatever the weekday/class score says.
  const janmaGroup = q.tara === "Janma";
  const eligible = janmaGroup ? ranked.filter((a) => a !== "new_starts") : ranked;
  let favours: AreaId[] = eligible.filter((a) => s[a] >= 1.5).slice(0, 2);
  if (restDay) favours = ["rest", ...favours.slice(0, 1)];
  else if (!favours.length && s.rest >= 1.5) favours = ["rest"];
  else if (!favours.length) favours = eligible.slice(0, 1);
  const low = [...ranked].reverse().find((a) => s[a] <= -1 && !favours.includes(a)) ?? null;
  const why = whyCode(q);
  const tone: DayTone = restDay ? "rest" : q.rank >= 1 ? "supportive" : "mixed";
  const fest = festival ?? null;
  const { day_score, event_scores, event_tiers } = computeEventScoresAndTiers(q, s, fest);
  const slots = place ? computeDaySlots(q, place, day_score, restDay) : undefined;
  return {
    date: q.date,
    weekday: wd,
    tone,
    favours,
    avoid: low,
    chandrashtama: ch8,
    peak: Math.max(...ranked.map((a) => s[a])),
    scores: s,
    best: pickBest(q, restDay),
    rahu: q.rahu,
    tithi: q.tithi,
    nakshatra: q.nakshatra,
    tara: q.tara,
    birth_star: isSameStar(q),
    why,
    best_kind: restDay ? "calm" : "go",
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
    ...(slots ? { slots } : {}),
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
    // Kshaya tithi (never at sunrise): fall back to the estimate.
    return est >= 0 && est <= 31 ? start.plus({ days: est }).toISODate()! : null;
  };
  return { purnima: find(14), amavasya: find(29) };
}

export type CalPlace = { zone: string; lat: number; lng: number; natalNakshatra: string | null; natalRashi: string | null };

export function dayFacts(date: string, p: CalPlace): QuickDayFacts | null {
  return quickDayFacts({ date, zone: p.zone, latitude: p.lat, longitude: p.lng, natalNakshatra: p.natalNakshatra, natalRashi: p.natalRashi });
}

/** Per-isolate cache: a month for one place + natal star never changes (deterministic). */
const MONTH_CACHE = new Map<string, CalDay[]>();
const MONTH_CACHE_MAX = 300;

export function monthDays(month: string, p: CalPlace): CalDay[] {
  const key = `${CAL_VERSION}|${month}|${p.zone}|${p.lat.toFixed(3)}|${p.lng.toFixed(3)}|${p.natalNakshatra ?? ""}|${p.natalRashi ?? ""}`;
  const hit = MONTH_CACHE.get(key);
  if (hit) return hit;
  const out = computeMonthDays(month, p);
  if (MONTH_CACHE.size >= MONTH_CACHE_MAX) MONTH_CACHE.delete(MONTH_CACHE.keys().next().value!);
  MONTH_CACHE.set(key, out);
  return out;
}

function computeMonthDays(month: string, p: CalPlace): CalDay[] {
  const start = DateTime.fromISO(`${month}-01`, { zone: p.zone });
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
