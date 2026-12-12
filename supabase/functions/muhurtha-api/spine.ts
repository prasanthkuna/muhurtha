/**
 * V2 "One Brain" Spine: one shared, code-built Core Portrait + Active Chapter for every screen writer
 * (You, Life map, Today, Calendar, Bond). Grounded only in classical.ts + remedy_engine.ts typed facts, so every
 * gpt-6-luna call writes about the same person and the same chapter instead of each call inventing its own angle.
 * Deterministic for a chart + moment; stored on content.v7.spine so the app and later calls can read it.
 */
import type { Chart, P } from "./vedic_core.ts";
import { classicalFacts, type Fact, monthSpan, stretchRead } from "./classical.ts";
import { periodAt, selectRemedies } from "./remedy_engine.ts";

export const SPINE_VERSION = "spine1";
export type Spine = {
  version: string;
  portrait: { key: string; kind: string; en: string; te: string }[];
  chapter: { md: P; ad: P; start_iso: string; end_iso: string; when_en: string; when_te: string; feel_en: string; feel_te: string; open_en: string | null; open_te: string | null; heavy_en: string | null; heavy_te: string | null } | null;
  balance_planets: P[];
};
export function buildSpine(c: Chart, now: number): Spine {
  const facts: Fact[] = classicalFacts(c, now);
  const portrait = facts.filter((f) => f.hero && f.kind !== "window").slice(0, 6).map((f) => ({ key: f.key, kind: f.kind, en: f.en, te: f.te }));
  const { md, ad } = periodAt(c, now);
  let chapter: Spine["chapter"] = null;
  if (md && ad) {
    const r = stretchRead(c, md.lord, ad.lord, ad.s, ad.e, now);
    chapter = { md: md.lord, ad: ad.lord, start_iso: new Date(ad.s).toISOString(), end_iso: new Date(ad.e).toISOString(), when_en: monthSpan(ad.s, ad.e, "en"), when_te: monthSpan(ad.s, ad.e, "te"), feel_en: r.hint_en, feel_te: r.hint_te,
      open_en: r.open?.en ?? null, open_te: r.open?.te ?? null, heavy_en: r.heavy?.en ?? null, heavy_te: r.heavy?.te ?? null };
  }
  const plan = selectRemedies(c, now, "en");
  return { version: SPINE_VERSION, portrait, chapter, balance_planets: [...new Set([...plan.lifelong, ...plan.phase].map((x) => x.planet))] };
}
/** The shared block every screen prompt carries (English, internal; the writer never quotes it). */
export function spineText(s: Spine | null | undefined): string {
  if (!s) return "";
  const out = ["", "ONE BRAIN SPINE (shared by every screen of this person; stay consistent with it, never quote its wording, never name a technique):", "CORE PORTRAIT:"];
  for (const p of s.portrait) out.push("- " + p.en);
  if (s.chapter) {
    out.push("ACTIVE CHAPTER (" + s.chapter.when_en + "): " + s.chapter.feel_en + ".");
    if (s.chapter.open_en) out.push("Best window in this chapter: " + s.chapter.open_en + ".");
    if (s.chapter.heavy_en) out.push("Slow window in this chapter: " + s.chapter.heavy_en + ".");
  }
  out.push("Every line you write must fit this portrait and this chapter. Do not repeat a portrait sentence; show it through a fresh everyday situation instead.");
  return out.join("\n");
}
