export type MdSegment = {
  start: Date;
  end: Date;
  lord: string;
};

/** Antardasha (bhukti) nested inside one mahadasha slice. */
export type AdSegment = {
  mdLord: string;
  adLord: string;
  start: Date;
  end: Date;
};

const ORDER = [
  "Ketu",
  "Venus",
  "Sun",
  "Moon",
  "Mars",
  "Rahu",
  "Jupiter",
  "Saturn",
  "Mercury",
] as const;

export const MAHADASHA_YEARS: Record<string, number> = {
  Ketu: 7,
  Venus: 20,
  Sun: 6,
  Moon: 10,
  Mars: 7,
  Rahu: 18,
  Jupiter: 16,
  Saturn: 19,
  Mercury: 17,
};

export const NAKSHATRAS = [
  "Ashwini",
  "Bharani",
  "Krittika",
  "Rohini",
  "Mrigashira",
  "Ardra",
  "Punarvasu",
  "Pushya",
  "Ashlesha",
  "Magha",
  "Purva Phalguni",
  "Uttara Phalguni",
  "Hasta",
  "Chitra",
  "Swati",
  "Vishakha",
  "Anuradha",
  "Jyeshtha",
  "Mula",
  "Purva Ashadha",
  "Uttara Ashadha",
  "Shravana",
  "Dhanishta",
  "Shatabhisha",
  "Purva Bhadrapada",
  "Uttara Bhadrapada",
  "Revati",
] as const;

export function nakshatraIndex(name: string | null): number | null {
  if (!name) return null;
  const n = name.trim().toLowerCase();
  const i = NAKSHATRAS.findIndex((x) => x.toLowerCase() === n);
  return i >= 0 ? i : null;
}

function addYears(d: Date, years: number): Date {
  return new Date(d.getTime() + years * 365.2425 * 24 * 60 * 60 * 1000);
}

/** Vimshottari mahadasha sequence from birth; first balance uses pada midpoint within nakshatra. */
export function vimshottariMahadashas(
  birthDate: Date,
  nakshatraIdx: number,
  pada: number | null,
  fractionThroughNakshatra: number | null = null,
): MdSegment[] {
  // Audit P0 #18: never invent pada 2. A known pada uses its midpoint; an unknown pada uses the nakshatra midpoint and
  // the main paths now always pass a real fraction from the birth resolver.
  const thruNak = fractionThroughNakshatra != null
    ? Math.min(0.999999, Math.max(0, fractionThroughNakshatra))
    : pada != null ? (Math.min(4, Math.max(1, pada)) - 0.5) / 4 : 0.5;
  let lordIdx = nakshatraIdx % 9;
  let cursor = new Date(birthDate.getTime());
  const segments: MdSegment[] = [];
  let guard = 0;
  const endLimit = birthDate.getTime() +
    120 * 365.2425 * 24 * 60 * 60 * 1000;
  while (guard < 200 && cursor.getTime() < endLimit) {
    guard++;
    const lord = ORDER[lordIdx] as string;
    const fullYears = MAHADASHA_YEARS[lord];
    const sliceYears = segments.length === 0
      ? fullYears * (1 - thruNak)
      : fullYears;
    const end = addYears(cursor, sliceYears);
    segments.push({ start: new Date(cursor.getTime()), end, lord });
    cursor = end;
    lordIdx = (lordIdx + 1) % 9;
  }
  return segments;
}

/** Nine antardashas inside one mahadasha; lengths proportional to Vimshottari year fractions (÷120). */
export function antardashasInMahadasha(md: MdSegment): AdSegment[] {
  const mdLordIdx = ORDER.findIndex((x) => x === md.lord);
  if (mdLordIdx < 0) throw new Error(`Unknown mahadasha lord: ${md.lord}`);
  // Audit P0 #17: Antardashas run from the FULL theoretical Mahadasha start (for the birth Mahadasha that is before
  // birth); only those ending after md.start are returned, the first one clipped to md.start.
  const fullMs = MAHADASHA_YEARS[md.lord] * VIM_YEAR_MS;
  const out: AdSegment[] = [];
  let cursor = md.end.getTime() - fullMs;
  for (let k = 0; k < 9; k++) {
    const adLord = ORDER[(mdLordIdx + k) % 9] as string;
    let end = cursor + fullMs * MAHADASHA_YEARS[adLord] / 120;
    if (k === 8) end = md.end.getTime();
    if (end > md.start.getTime()) out.push({ mdLord: md.lord, adLord, start: new Date(Math.max(cursor, md.start.getTime())), end: new Date(end) });
    cursor = end;
  }
  return out;
}

export function allAntardashasFromMahadashas(mds: MdSegment[]): AdSegment[] {
  const out: AdSegment[] = [];
  for (const md of mds) out.push(...antardashasInMahadasha(md));
  return out;
}

/**
 * Antardashas overlapping [now - lookbackYears, now], optionally clipped to that window.
 * Omits segments entirely outside the window.
 */
export function recentAntardashasClipped(
  ads: AdSegment[],
  now: Date,
  lookbackYears: number,
): AdSegment[] {
  const yearMs = 365.2425 * 24 * 60 * 60 * 1000;
  const windowStart = new Date(now.getTime() - lookbackYears * yearMs);
  const windowEnd = now;
  const clipped: AdSegment[] = [];
  for (const a of ads) {
    const s = Math.max(a.start.getTime(), windowStart.getTime());
    const e = Math.min(a.end.getTime(), windowEnd.getTime());
    if (s >= e) continue;
    clipped.push({
      mdLord: a.mdLord,
      adLord: a.adLord,
      start: new Date(s),
      end: new Date(e),
    });
  }
  return clipped.sort((x, y) => x.start.getTime() - y.start.getTime());
}

export function segmentAt(segments: MdSegment[], at: Date): MdSegment | null {
  const t = at.getTime();
  for (const s of segments) {
    if (t >= s.start.getTime() && t < s.end.getTime()) return s;
  }
  return null;
}

export function segmentAtAntardasha(ads: AdSegment[], at: Date): AdSegment | null {
  const t = at.getTime();
  for (const s of ads) {
    if (t >= s.start.getTime() && t < s.end.getTime()) return s;
  }
  return null;
}

/** Mahadasha + antardasha rulers active at [at]. */
export function vimshottariLordsAt(
  mahadashas: MdSegment[],
  at: Date,
): { mdLord: string; adLord: string } | null {
  const md = segmentAt(mahadashas, at);
  if (!md) return null;
  const ads = antardashasInMahadasha(md);
  const ad = segmentAtAntardasha(ads, at);
  if (!ad) return { mdLord: md.lord, adLord: md.lord };
  return { mdLord: md.lord, adLord: ad.adLord };
}

export function recentMahadashas(
  segments: MdSegment[],
  now: Date,
  lookbackYears: number,
  max: number,
): MdSegment[] {
  const from = now.getTime() - lookbackYears * 365.2425 * 24 * 60 * 60 * 1000;
  const filtered = segments.filter(
    (s) => s.end.getTime() > from && s.start.getTime() < now.getTime(),
  );
  return filtered.slice(-max);
}

export function journeyMahadashas(
  segments: MdSegment[],
  now: Date,
  cap: number,
): MdSegment[] {
  const filtered = segments.filter((s) => s.start.getTime() < now.getTime());
  if (filtered.length <= cap) return filtered;
  return filtered.slice(-cap);
}


// ---------------------------------------------------------------- canonical Vimshottari (audit P0 #16/#17/#21)
/** The ONE year constant every dasha path uses. */
export const VIM_YEAR_MS = 365.2425 * 86400000;
export type VimSeg = { lord: string; s: number; e: number };
export type VimMd = VimSeg & { ads: (VimSeg & { pds: VimSeg[] })[] };
/** Full Vimshottari tree from the Moon's sidereal longitude at birth. Each Mahadasha starts at its THEORETICAL start
 *  (the first one before birth), so Antardashas/Pratyantars are cut from the full period, never squeezed into the
 *  balance. Callers filter what falls after birth. */
export function vimshottariTree(birthMs: number, moonLon: number, untilMs: number, maxMds = 12): VimMd[] {
  const span = 360 / 27, lon = ((moonLon % 360) + 360) % 360, el = (lon % span) / span, nk = Math.floor(lon / span);
  const i0 = nk % 9;
  let t = birthMs - el * MAHADASHA_YEARS[ORDER[i0] as string] * VIM_YEAR_MS;
  const out: VimMd[] = [];
  for (let k = 0; t < untilMs && k < maxMds; k++) {
    const lord = ORDER[(i0 + k) % 9] as string, len = MAHADASHA_YEARS[lord] * VIM_YEAR_MS;
    const md: VimMd = { lord, s: t, e: t + len, ads: [] };
    let ta = t;
    for (let j = 0; j < 9; j++) {
      const al = ORDER[(ORDER.indexOf(lord as never) + j) % 9] as string, alen = len * MAHADASHA_YEARS[al] / 120;
      const ad = { lord: al, s: ta, e: ta + alen, pds: [] as VimSeg[] };
      let tp = ta;
      for (let q = 0; q < 9; q++) { const pl = ORDER[(ORDER.indexOf(al as never) + q) % 9] as string, plen = alen * MAHADASHA_YEARS[pl] / 120; ad.pds.push({ lord: pl, s: tp, e: tp + plen }); tp += plen; }
      md.ads.push(ad); ta += alen;
    }
    out.push(md); t += len;
  }
  return out;
}
/** Current Mahadasha + Antardasha (lords and boundaries) at instant now, from the canonical tree. */
export function vimshottariAt(birthMs: number, moonLon: number, now: number) {
  const md = vimshottariTree(birthMs, moonLon, now + VIM_YEAR_MS, 30).find((m) => m.s <= now && now < m.e) ?? null;
  const ad = md?.ads.find((a) => a.s <= now && now < a.e) ?? null;
  return { md, ad };
}
