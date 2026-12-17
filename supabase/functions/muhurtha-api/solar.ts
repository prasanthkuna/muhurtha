import { DateTime } from "luxon";
import SunCalc from "suncalc";

export type SunRange = { sunrise: Date; sunset: Date };

export function sunriseSunset(date: Date, lat: number, lng: number): SunRange {
  const t = SunCalc.getTimes(date, lat, lng);
  return { sunrise: t.sunrise, sunset: t.sunset };
}

/** 1-based segment index (of 8) that is Rahu Kalam for weekday (JS: 0 Sun .. 6 Sat). */
export function rahuKalSegment1Based(weekday: number): number {
  const m: Record<number, number> = {
    0: 8,
    1: 2,
    2: 7,
    3: 5,
    4: 6,
    5: 4,
    6: 3,
  };
  return m[weekday] ?? 2;
}

/** 1-based segment index (of 8) that is Yamagandam for weekday (JS: 0 Sun .. 6 Sat). */
export function yamagandamSegment1Based(weekday: number): number {
  const m: Record<number, number> = {
    0: 5,
    1: 4,
    2: 3,
    3: 2,
    4: 1,
    5: 7,
    6: 6,
  };
  return m[weekday] ?? 4;
}

/** 1-based segment index (of 8) that is Gulika Kalam for weekday (JS: 0 Sun .. 6 Sat). */
export function gulikaSegment1Based(weekday: number): number {
  const m: Record<number, number> = {
    0: 7,
    1: 6,
    2: 5,
    3: 4,
    4: 3,
    5: 2,
    6: 1,
  };
  return m[weekday] ?? 6;
}

export type DaySlice = {
  index: number;
  start: Date;
  end: Date;
  isRahu: boolean;
  isYamagandam: boolean;
  isGulika: boolean;
};

export function divideDaylight(
  range: SunRange,
  weekday: number,
): DaySlice[] {
  const dur = range.sunset.getTime() - range.sunrise.getTime();
  const step = dur / 8;
  const rahu = rahuKalSegment1Based(weekday);
  const yama = yamagandamSegment1Based(weekday);
  const gulika = gulikaSegment1Based(weekday);
  const out: DaySlice[] = [];
  for (let i = 0; i < 8; i++) {
    const start = new Date(range.sunrise.getTime() + i * step);
    const end = new Date(range.sunrise.getTime() + (i + 1) * step);
    out.push({
      index: i + 1,
      start,
      end,
      isRahu: i + 1 === rahu,
      isYamagandam: i + 1 === yama,
      isGulika: i + 1 === gulika,
    });
  }
  return out;
}

export function timeStrInZone(d: Date, zone: string): string {
  return DateTime.fromJSDate(d).setZone(zone).toFormat("HH:mm");
}

function isAvoidSlice(slice: DaySlice): boolean {
  return slice.isRahu || slice.isYamagandam || slice.isGulika;
}

function safeSliceScore(slice: DaySlice, slices: DaySlice[]): number {
  const prev = slices[slice.index - 2];
  const next = slices[slice.index];
  const prevAvoid = prev ? isAvoidSlice(prev) : false;
  const nextAvoid = next ? isAvoidSlice(next) : false;

  let score = 1;
  if (slice.index >= 3 && slice.index <= 6) score += 0.85;
  if (slice.index === 2 || slice.index === 7) score += 0.35;
  if (slice.index === 1 || slice.index === 8) score -= 0.15;
  if (!prevAvoid && !nextAvoid) score += 0.45;
  else if (!prevAvoid || !nextAvoid) score += 0.2;
  return score;
}

export type Span = { start: Date; end: Date };

/** n-th (1-based) of the 15 daytime muhurtas. */
export function dayMuhurta(range: SunRange, n: number): Span {
  const step = (range.sunset.getTime() - range.sunrise.getTime()) / 15;
  return {
    start: new Date(range.sunrise.getTime() + (n - 1) * step),
    end: new Date(range.sunrise.getTime() + n * step),
  };
}

/** Abhijit = 8th daytime muhurta (traditionally weak on Wednesdays). */
export function abhijitSpan(range: SunRange): Span {
  return dayMuhurta(range, 8);
}

/** Daytime Durmuhurta muhurta indices (1-based of 15) by weekday (JS: 0 Sun .. 6 Sat). */
const DURMUHURTA: Record<number, number[]> = {
  0: [14], 1: [9, 12], 2: [4], 3: [8], 4: [6, 12], 5: [4, 9], 6: [1, 2],
};
export function durmuhurtaSpans(range: SunRange, weekday: number): Span[] {
  const idx = DURMUHURTA[weekday] ?? [];
  const out: Span[] = [];
  for (const n of idx) {
    const s = dayMuhurta(range, n);
    const last = out[out.length - 1];
    if (last && last.end.getTime() === s.start.getTime()) last.end = s.end;
    else out.push(s);
  }
  return out;
}

const CHOGHADIYA = ["Udveg", "Char", "Labh", "Amrit", "Kaal", "Shubh", "Rog"] as const;
const CHOG_DAY_START = [0, 3, 6, 2, 5, 1, 4];
const CHOG_GOOD = new Set(["Char", "Labh", "Amrit", "Shubh"]);
export type Choghadiya = { name: string; start: Date; end: Date; good: boolean };
/** Eight daytime choghadiyas; the first is the weekday's own and the 8th repeats it. */
export function dayChoghadiya(range: SunRange, weekday: number): Choghadiya[] {
  const step = (range.sunset.getTime() - range.sunrise.getTime()) / 8;
  const first = CHOG_DAY_START[weekday] ?? 0;
  return Array.from({ length: 8 }, (_, i) => {
    const name = CHOGHADIYA[(first + i) % 7]!;
    return {
      name,
      start: new Date(range.sunrise.getTime() + i * step),
      end: new Date(range.sunrise.getTime() + (i + 1) * step),
      good: CHOG_GOOD.has(name),
    };
  });
}

export const MIN_WINDOW_MS = 24 * 60e3;

/** [a, z] minus every block; pieces shorter than MIN_WINDOW_MS are dropped. */
export function subtractSpans(a: number, z: number, blocks: Span[]): [number, number][] {
  let pieces: [number, number][] = [[a, z]];
  for (const b of blocks) {
    const bs = b.start.getTime(), be = b.end.getTime();
    pieces = pieces.flatMap(([s, e]): [number, number][] => {
      if (be <= s || bs >= e) return [[s, e]];
      const out: [number, number][] = [];
      // Snap outward to whole minutes so an HH:mm label never shows a blocked minute.
      if (bs > s) out.push([s, Math.floor(bs / 60e3) * 60e3]);
      if (be < e) out.push([Math.ceil(be / 60e3) * 60e3, e]);
      return out;
    });
  }
  return pieces.filter(([s, e]) => e - s >= MIN_WINDOW_MS);
}

/** Surface only the cleanest useful windows instead of every non-Rahu daylight slice.
 *  `blocks` (Bhadra, Durmuhurta) are cut out of each window rather than dropping the window. */
export function goodAndCautionWindows(
  slices: DaySlice[],
  zone: string,
  blocks: Span[] = [],
): {
  good: { start: string; end: string; label: string }[];
  caution: { start: string; end: string; label: string }[];
} {
  const good: { start: string; end: string; label: string }[] = [];
  const caution: { start: string; end: string; label: string }[] = [];
  const safeRuns: DaySlice[][] = [];
  let activeRun: DaySlice[] = [];

  for (const slice of slices) {
    if (slice.isRahu) {
      caution.push({
        start: timeStrInZone(slice.start, zone),
        end: timeStrInZone(slice.end, zone),
        label: "Rahu Kalam",
      });
    }
    if (isAvoidSlice(slice)) {
      if (activeRun.length) {
        safeRuns.push(activeRun);
        activeRun = [];
      }
      continue;
    }
    activeRun.push(slice);
  }

  if (activeRun.length) safeRuns.push(activeRun);

  const rankedRuns = safeRuns
    .map((run) => {
      const avgScore = run.reduce(
        (sum, slice) => sum + safeSliceScore(slice, slices),
        0,
      ) / Math.max(run.length, 1);
      return {
        run,
        score: avgScore + Math.max(0, run.length - 1) * 0.55,
      };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.run[0]!.start.getTime() - b.run[0]!.start.getTime();
    });

  const picked: [number, number][] = [];
  for (const entry of rankedRuns) {
    if (picked.length >= 2) break;
    const pieces = subtractSpans(
      entry.run[0]!.start.getTime(),
      entry.run[entry.run.length - 1]!.end.getTime(),
      blocks,
    );
    picked.push(...pieces.slice(0, 2 - picked.length));
  }
  picked.sort((a, b) => a[0] - b[0]);

  for (const [s, e] of picked) {
    good.push({
      start: timeStrInZone(new Date(s), zone),
      end: timeStrInZone(new Date(e), zone),
      label: "Best window",
    });
  }

  return { good, caution };
}
