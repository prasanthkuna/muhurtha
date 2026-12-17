/**
 * Deterministic Panchanga briefing and preliminary purpose-date comparison.
 * This is a traditional calendar interpretation, NOT a probability of success.
 * Calculation conventions: sidereal Lahiri for Moon/Sun, sunrise-based day facts.
 * Purpose-specific ceremony Muhurtas require separate reviewed rules.
 */
import { DateTime } from "luxon";
import { moonSiderealLongitudeDeg, sunSiderealLongitudeDeg } from "./ephemeris.ts";
import { NAKSHATRAS } from "./vimshottari.ts";
import { abhijitSpan, dayChoghadiya, divideDaylight, durmuhurtaSpans, goodAndCautionWindows, type Span, type SunRange, sunriseSunset } from "./solar.ts";

const TITHIS = ["Pratipada","Dwitiya","Tritiya","Chaturthi","Panchami","Shashthi","Saptami","Ashtami","Navami","Dashami","Ekadashi","Dwadashi","Trayodashi","Chaturdashi","Purnima"];
const YOGAS = ["Vishkambha","Priti","Ayushman","Saubhagya","Shobhana","Atiganda","Sukarma","Dhriti","Shula","Ganda","Vriddhi","Dhruva","Vyaghata","Harshana","Vajra","Siddhi","Vyatipata","Variyan","Parigha","Shiva","Siddha","Sadhya","Shubha","Shukla","Brahma","Indra","Vaidhriti"];
const KARANAS = ["Bava","Balava","Kaulava","Taitila","Garaja","Vanija","Vishti"];
const WEEKDAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const RASHIS = ["mesha","vrishabha","mithuna","karka","simha","kanya","tula","vrishchika","dhanu","makara","kumbha","meena"];
const TARAS = ["Janma","Sampat","Vipat","Kshema","Pratyak","Sadhana","Naidhana","Mitra","Parama Mitra"];
/** 1,3,6,7,10,11 good; 2,5,9 middling (not a fail); 4,8,12 hard. */
export type ChandraGrade = "good" | "middling" | "hard";
export function chandraGrade(house: number): ChandraGrade {
  if ([1, 3, 6, 7, 10, 11].includes(house)) return "good";
  if ([2, 5, 9].includes(house)) return "middling";
  return "hard";
}
const norm = (degrees: number) => ((degrees % 360) + 360) % 360;
function sunSidereal(instant: Date): number {
  return sunSiderealLongitudeDeg(instant);
}
function karana(index: number): string {
  if (index === 0) return "Kimstughna";
  if (index >= 57) return ["Shakuni","Chatushpada","Naga"][index - 57] ?? "Naga";
  return KARANAS[(index - 1) % KARANAS.length]!;
}
export type PanchangaFactor = { name: string; value: string; nextChange?: string | null };
export type DayWindow = { start: string; end: string; label: string; reason?: string };
export type DayEvaluation = {
  date: string; locationVerified: true; method: string; timezone: string;
  tithi: PanchangaFactor; nakshatra: PanchangaFactor;
  yoga: PanchangaFactor; karana: PanchangaFactor; vara: PanchangaFactor;
  tarabala?: PanchangaFactor; chandrabala?: PanchangaFactor;
  support: string[]; caution: string[]; limitations: string[];
  status: "matched" | "partly_matched" | "not_matched" | "limited_assessment";
  best_windows: DayWindow[]; caution_windows: DayWindow[];
  rank: number;
};
export function indices(at: Date) {
  const moon = moonSiderealLongitudeDeg(at);
  const sun = sunSidereal(at);
  return {
    tithi: Math.floor(norm(moon - sun) / 12),
    nakshatra: Math.floor(moon / (360 / 27)),
    yoga: Math.floor(norm(moon + sun) / (360 / 27)),
    karana: Math.floor(norm(moon - sun) / 6),
    moonRashi: Math.floor(moon / 30),
  };
}
function tithiLabel(index: number): string {
  return index < 15
    ? "Shukla " + TITHIS[index]!
    : "Krishna " + (index === 29 ? "Amavasya" : TITHIS[index - 15]!);
}
/** Find the first change of this field after sunrise (not the last change).
 * Scan then bisect; no inventing clock times in the LLM.
 */
function nextTransition(
  from: Date, key: "tithi" | "nakshatra" | "yoga" | "karana", zone: string,
): string | null {
  const initial = indices(from)[key];
  let left = from.getTime();
  const until = left + 36 * 3600000;
  for (let right = left + 30 * 60000; right <= until; right += 30 * 60000) {
    if (indices(new Date(right))[key] !== initial) {
      let lo = left, hi = right;
      for (let n = 0; n < 22; n++) {
        const mid = Math.floor((lo + hi) / 2);
        if (indices(new Date(mid))[key] === initial) lo = mid;
        else hi = mid;
      }
      return DateTime.fromMillis(hi).setZone(zone).toISO({ suppressMilliseconds: true });
    }
    left = right;
  }
  return null;
}
function nameIndex(input: string | undefined | null, values: readonly string[]): number {
  if (!input) return -1;
  const x = input.trim().toLowerCase().replace(/[^a-z]/g,"");
  return values.findIndex((v) => v.toLowerCase().replace(/[^a-z]/g,"") === x);
}
export function evaluateDay(args: {
  date: string; zone: string; latitude: number; longitude: number;
  purpose: string; natalNakshatra?: string | null; natalRashi?: string | null;
}): DayEvaluation {
  const {date,zone,latitude,longitude,purpose,natalNakshatra,natalRashi} = args;
  const day = DateTime.fromISO(date,{zone});
  if (!day.isValid || day.toISODate() !== date ||
      !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180 ||
      !DateTime.now().setZone(zone).isValid) {
    throw new Error("Invalid date, location or timezone");
  }
  const noon = day.set({hour:12,minute:0}).toJSDate();
  const sunRange = sunriseSunset(noon,latitude,longitude);
  if (!Number.isFinite(sunRange.sunrise.getTime()) ||
      !Number.isFinite(sunRange.sunset.getTime()) ||
      sunRange.sunset <= sunRange.sunrise) {
    throw new Error("No supported sunrise/sunset for the selected place and date");
  }
  const at = sunRange.sunrise;
  const n = indices(at);
  const f = (name: string, value: string, key: "tithi"|"nakshatra"|"yoga"|"karana"): PanchangaFactor =>
    ({name,value,nextChange:nextTransition(at,key,zone)});
  const tithi = f("Tithi",tithiLabel(n.tithi),"tithi");
  const nakshatra = f("Nakshatra",NAKSHATRAS[n.nakshatra] ?? "Unknown","nakshatra");
  const yoga = f("Yoga",YOGAS[n.yoga] ?? "Unknown","yoga");
  const karanaFactor = f("Karana",karana(n.karana),"karana");
  const weekday = (day.weekday % 7);
  const vara = {name:"Vara",value:WEEKDAYS[weekday]!};
  const slices = divideDaylight(sunRange,weekday);
  const windows = dayWindows(sunRange,weekday,zone);
  const caution_windows: DayWindow[] = slices.filter(s=>s.isRahu||s.isYamagandam||s.isGulika).map(s=>({
    start:DateTime.fromJSDate(s.start).setZone(zone).toFormat("HH:mm"),
    end:DateTime.fromJSDate(s.end).setZone(zone).toFormat("HH:mm"),
    label:s.isRahu?"Rahu Kalam":s.isYamagandam?"Yamagandam":"Gulika",
    reason:"Traditional general avoidance interval for new beginnings",
  })).sort((a,b)=>a.start.localeCompare(b.start));
  const best_windows = windows.good.map(w=>({...w,reason:"General daylight interval outside Rahu/Yamagandam/Gulika, Bhadra and Durmuhurta; not a purpose-specific Muhurta"}));
  const support: string[] = [];
  const caution: string[] = [];
  const limitations = [
    "Preliminary traditional Panchanga factors; not a verified activity-specific Muhurta.",
    "General daylight windows are not individualized favourable outcomes.",
  ];
  let rank = 0;
  let tarabala: PanchangaFactor | undefined;
  let chandrabala: PanchangaFactor | undefined;
  const natalNak = nameIndex(natalNakshatra, NAKSHATRAS);
  if (natalNak >= 0) {
    const taraIndex = ((n.nakshatra - natalNak + 27) % 27) % 9;
    const tara = TARAS[taraIndex]!;
    tarabala = {name:"Tarabala",value:tara};
    if ([1,3,5,7,8].includes(taraIndex)) { support.push("Tarabala: "+tara); rank += 1; }
    else if ([2,4,6].includes(taraIndex)) { caution.push("Tarabala: "+tara); rank -= 1; }
    else caution.push("Tarabala: Janma (mixed)");
  } else limitations.push("Birth Nakshatra is unavailable; Tarabala was not assessed.");
  const birthSign = nameIndex(natalRashi, RASHIS);
  if (birthSign >= 0) {
    const house = ((n.moonRashi - birthSign + 12) % 12) + 1;
    const grade = chandraGrade(house);
    chandrabala = {name:"Chandrabala",value:grade};
    if (grade === "good") { support.push("Chandrabala: traditionally supportive"); rank += 1; }
    else if (grade === "hard") { caution.push("Chandrabala: traditionally hard"); rank -= 1; }
    else support.push("Chandrabala: middling");
  } else limitations.push("Natal Rashi is unavailable; Chandrabala was not assessed.");
  if (best_windows.length === 0) caution.push("No assessed general daytime window");
  const onlyGeneral = purpose === "relationship_marriage_talk" || purpose === "spiritual_puja" ||
    purpose === "property_vehicle" || purpose === "legal_dispute";
  if (onlyGeneral) limitations.push("A specialist Muhurta ruleset is required for formal ceremonies and binding decisions.");
  const childSamskara = purpose === "child_naming" || purpose === "child_first_food" ||
    purpose === "child_first_haircut";
  if (childSamskara) limitations.push("For the ceremony itself, confirm the final Muhurta with your family priest.");
  const medical = purpose === "child_doctor_visit";
  if (medical) limitations.push("Never delay a vaccination or medical care for timing; use this only to pick a calmer slot within your doctor's schedule.");
  let status: DayEvaluation["status"] = onlyGeneral || (natalNak < 0 && birthSign < 0)
    ? "limited_assessment"
    : rank > 0 ? "matched" : rank < 0 ? "not_matched" : "partly_matched";
  // Medical visits are never "wait": at worst the day is mixed.
  if (medical && status === "not_matched") status = "partly_matched";
  return {
    date,locationVerified:true,method:"sunrise-panchanga-lahiri-v1",timezone:zone,
    tithi,nakshatra,yoga,karana:karanaFactor,vara,tarabala,chandrabala,
    support,caution,limitations,status,best_windows,caution_windows,rank,
  };
}

export type QuickDayFacts = {
  /** Limb changes during daylight (sunrise values are in the fields above). */
  changes?: LimbChange[];
  /** Indices so a slot later in the day can recompute Tarabala / Chandrabala (audit P0 #52/#53). */
  natalNakIdx?: number | null;
  birthSignIdx?: number | null;
  moonRashiIdx?: number;
  date: string;
  weekday: number;
  tithi: string;
  paksha: "shukla" | "krishna";
  nakshatra: string;
  yoga: string;
  /** Sunrise karana (Vishti = Bhadra). */
  karana?: string;
  moonRashi: string;
  tara: string | null;
  taraSupport: -1 | 0 | 1 | null;
  chandraHouse: number | null;
  /** good 1 / middling 0 / hard -1. Middling (2nd, 5th, 9th) is not a fail. */
  chandraSupport: -1 | 0 | 1 | null;
  chandraGrade?: ChandraGrade | null;
  rank: number;
  good: { start: string; end: string }[];
  rahu: { start: string; end: string } | null;
  /** Local sunrise / sunset "HH:mm" (for hora lords). */
  sunrise?: string;
  sunset?: string;
  /** 0..29 (14 Purnima, 29 Amavasya) */
  tithiIndex: number;
  /** 0..26 */
  nakIndex: number;
  /** natal star index (0..26) when known */
  natalNakIndex?: number | null;
};

/** Cheap sunrise facts for the reading packet (no transition search). */
export function quickDayFacts(args: {
  date: string; zone: string; latitude: number; longitude: number;
  natalNakshatra?: string | null; natalRashi?: string | null;
}): QuickDayFacts | null {
  const day = DateTime.fromISO(args.date, { zone: args.zone });
  if (!day.isValid) return null;
  const sun = sunriseSunset(day.set({ hour: 12, minute: 0 }).toJSDate(), args.latitude, args.longitude);
  if (!Number.isFinite(sun.sunrise.getTime()) || !Number.isFinite(sun.sunset.getTime())) return null;
  const n = indices(sun.sunrise);
  const weekday = day.weekday % 7;
  const changes = limbChanges(sun.sunrise, sun.sunset, args.zone);
  const windows = dayWindows(sun, weekday, args.zone, changes);
  let rank = 0;
  let tara: string | null = null;
  let taraSupport: QuickDayFacts["taraSupport"] = null;
  const natalNak = nameIndex(args.natalNakshatra, NAKSHATRAS);
  if (natalNak >= 0) {
    const ti = ((n.nakshatra - natalNak + 27) % 27) % 9;
    tara = TARAS[ti]!;
    taraSupport = [1, 3, 5, 7, 8].includes(ti) ? 1 : [2, 4, 6].includes(ti) ? -1 : 0;
    rank += taraSupport;
  }
  let chandraHouse: number | null = null;
  let chandraSupport: QuickDayFacts["chandraSupport"] = null;
  const birthSign = nameIndex(args.natalRashi, RASHIS);
  if (birthSign >= 0) {
    chandraHouse = ((n.moonRashi - birthSign + 12) % 12) + 1;
    const grade = chandraGrade(chandraHouse);
    chandraSupport = grade === "good" ? 1 : grade === "hard" ? -1 : 0;
    rank += chandraSupport;
  }
  const rahu = windows.caution.find((w) => w.label === "Rahu Kalam");
  return {
    date: args.date,
    weekday,
    tithi: tithiLabel(n.tithi),
    paksha: n.tithi < 15 ? "shukla" : "krishna",
    nakshatra: NAKSHATRAS[n.nakshatra] ?? "Unknown",
    yoga: YOGAS[n.yoga] ?? "Unknown",
    karana: karana(n.karana),
    moonRashi: RASHIS[n.moonRashi] ?? "unknown",
    tara,
    taraSupport,
    chandraHouse,
    chandraSupport,
    chandraGrade: chandraHouse == null ? null : chandraGrade(chandraHouse),
    rank,
    good: windows.good.map((w) => ({ start: w.start, end: w.end })),
    rahu: rahu ? { start: rahu.start, end: rahu.end } : null,
    sunrise: DateTime.fromJSDate(sun.sunrise, { zone: args.zone }).toFormat("HH:mm"),
    sunset: DateTime.fromJSDate(sun.sunset, { zone: args.zone }).toFormat("HH:mm"),
    tithiIndex: n.tithi,
    nakIndex: n.nakshatra,
    natalNakIndex: natalNak >= 0 ? natalNak : null,
    changes,
    natalNakIdx: natalNak >= 0 ? natalNak : null,
    birthSignIdx: birthSign >= 0 ? birthSign : null,
    moonRashiIdx: n.moonRashi,
  };
}

/** Daylight spans of Vishti (Bhadra) karana. */
export function vishtiSpans(sun: SunRange, changes: LimbChange[]): Span[] {
  const out: Span[] = [];
  let ka = karana(indices(sun.sunrise).karana), from = sun.sunrise.getTime();
  const close = (to: number) => { if (ka === "Vishti" && to > from) out.push({ start: new Date(from), end: new Date(to) }); };
  for (const c of changes) {
    const t = Date.parse(c.atIso);
    if (c.karana === ka) continue;
    close(t);
    ka = c.karana; from = t;
  }
  close(sun.sunset.getTime());
  return out;
}

/** Spans no "best" window may overlap: Bhadra and the weekday's Durmuhurta. */
export function avoidSpans(sun: SunRange, weekday: number, changes: LimbChange[]): Span[] {
  return [...vishtiSpans(sun, changes), ...durmuhurtaSpans(sun, weekday)];
}

/** Good / caution windows with Bhadra and Durmuhurta cut out. */
export function dayWindows(sun: SunRange, weekday: number, zone: string, changes?: LimbChange[]) {
  const ch = changes ?? limbChanges(sun.sunrise, sun.sunset, zone);
  return goodAndCautionWindows(divideDaylight(sun, weekday), zone, avoidSpans(sun, weekday, ch));
}

/** Audit P0: every tithi / nakshatra / karana / yoga change between sunrise and sunset, to the minute (local HH:mm),
 *  with the limbs that hold from that minute on. Slots are split at these so no rule is judged on sunrise values only. */
export type LimbChange = { at: string; atIso: string; tithiIndex: number; nakIndex: number; karana: string; yoga: string; moonRashi: number };
export function limbChanges(sunrise: Date, sunset: Date, zone: string): LimbChange[] {
  const key = (t: number) => { const n = indices(new Date(t)); return { n, k: n.tithi + "|" + n.nakshatra + "|" + n.karana + "|" + n.yoga + "|" + n.moonRashi }; };
  const out: LimbChange[] = [];
  const a0 = sunrise.getTime(), z = sunset.getTime(), step = 20 * 60e3;
  let prev = key(a0);
  for (let t = a0 + step; t <= z + step; t += step) {
    const tt = Math.min(t, z), cur = key(tt);
    if (cur.k !== prev.k) {
      let lo = tt - step, hi = tt;
      while (hi - lo > 30e3) { const mid = (lo + hi) / 2; if (key(mid).k === prev.k) lo = mid; else hi = mid; }
      const n = key(hi).n, dt = DateTime.fromMillis(hi, { zone });
      out.push({ at: dt.toFormat("HH:mm"), atIso: dt.toISO()!, tithiIndex: n.tithi, nakIndex: n.nakshatra, karana: karana(n.karana), yoga: YOGAS[n.yoga] ?? "Unknown", moonRashi: n.moonRashi });
      prev = key(hi);
    }
    if (tt === z) break;
  }
  return out;
}

export type HmSlot = { start: string; end: string };
export type FullPanchang = {
  sunrise: string; sunset: string;
  tithi: string; nakshatra: string; yoga: string; karana: string;
  changes: { at: string; tithi: string; nakshatra: string; yoga: string; karana: string }[];
  abhijit: HmSlot; abhijitWeak: boolean;
  durmuhurta: HmSlot[];
  rahu: HmSlot | null; yamagandam: HmSlot | null; gulika: HmSlot | null;
  choghadiya: { name: string; start: string; end: string; good: boolean }[];
  tara: string | null;
  chandraGrade: ChandraGrade | null;
};
const hmOf = (d: Date, zone: string) => DateTime.fromJSDate(d, { zone }).toFormat("HH:mm");

/** Sunrise panchang plus the day's named times (Abhijit, Durmuhurta, Choghadiya, Rahu, Yama, Gulika). */
export function fullPanchang(args: {
  date: string; zone: string; latitude: number; longitude: number;
  natalNakshatra?: string | null; natalRashi?: string | null;
}): FullPanchang | null {
  const q = quickDayFacts(args);
  if (!q || !q.sunrise || !q.sunset) return null;
  const day = DateTime.fromISO(args.date, { zone: args.zone });
  const sun = sunriseSunset(day.set({ hour: 12, minute: 0 }).toJSDate(), args.latitude, args.longitude);
  const slices = divideDaylight(sun, q.weekday);
  const slot = (flag: "isRahu" | "isYamagandam" | "isGulika"): HmSlot | null => {
    const s = slices.find((x) => x[flag]);
    return s ? { start: hmOf(s.start, args.zone), end: hmOf(s.end, args.zone) } : null;
  };
  const ab = abhijitSpan(sun);
  return {
    sunrise: q.sunrise, sunset: q.sunset,
    tithi: q.tithi, nakshatra: q.nakshatra, yoga: q.yoga, karana: q.karana ?? "",
    changes: (q.changes ?? []).map((c) => ({
      at: c.at, tithi: tithiLabel(c.tithiIndex), nakshatra: NAKSHATRAS[c.nakIndex] ?? "", yoga: c.yoga, karana: c.karana,
    })),
    abhijit: { start: hmOf(ab.start, args.zone), end: hmOf(ab.end, args.zone) },
    abhijitWeak: q.weekday === 3,
    durmuhurta: durmuhurtaSpans(sun, q.weekday).map((s) => ({ start: hmOf(s.start, args.zone), end: hmOf(s.end, args.zone) })),
    rahu: slot("isRahu"), yamagandam: slot("isYamagandam"), gulika: slot("isGulika"),
    choghadiya: dayChoghadiya(sun, q.weekday).map((c) => ({ name: c.name, start: hmOf(c.start, args.zone), end: hmOf(c.end, args.zone), good: c.good })),
    tara: q.tara,
    chandraGrade: q.chandraGrade ?? null,
  };
}
