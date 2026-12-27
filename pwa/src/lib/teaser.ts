"use client";

/** Birth-star teaser inputs kept on the device so onboarding can prefill them after sign-in. */
export const TEASER_KEY = "muh_teaser_v2";

export type TeaserResult = {
  /** Shared Birth Resolver flags (absent on older API responses). */
  star_stable?: boolean; possible_stars?: string[]; window_fixed_star?: boolean; conflict?: string | null; zone_assumed?: boolean;
  nakshatra: string;
  nakshatra_label: string;
  nak_index: number;
  pada: number | null;
  rashi_key: string | null;
  rashi_label: string | null;
  dasha_lord: string | null;
  dasha_label: string | null;
  dasha_end_year: number | null;
  approximate: boolean;
  line: string;
};

export type SavedTeaser = { dob: string; timeBucket: string | null; exactTime?: string; nakshatra?: string; at: number };

export function saveTeaser(t: SavedTeaser) {
  try {
    sessionStorage.setItem(TEASER_KEY, JSON.stringify(t));
  } catch {
    /* ignore */
  }
}

export function readTeaser(): SavedTeaser | null {
  try {
    const raw = sessionStorage.getItem(TEASER_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as SavedTeaser;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.dob ?? "")) return null;
    // Same-tab sign-in continuation only.
    if (Date.now() - (v.at ?? 0) > 60 * 60 * 1000) return null;
    return v;
  } catch {
    return null;
  }
}

export function clearTeaser() {
  try { sessionStorage.removeItem(TEASER_KEY); } catch { /* ignore */ }
}

export async function fetchTeaser(input: { dob: string; timeBucket: string | null; locale: string; time?: string; timezone?: string; nakshatra?: string }): Promise<TeaserResult | null> {
  try {
    const r = await fetch("/api/public/star", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date_of_birth: input.dob, time_bucket: input.timeBucket ?? undefined, time: input.time, timezone: input.timezone, nakshatra: input.nakshatra, locale: input.locale }),
    });
    if (!r.ok) return null;
    return (await r.json()) as TeaserResult;
  } catch {
    return null;
  }
}
