/**
 * MUH-25 admin-only test run on a SYNTHETIC chart (no user, no reading row). Builds the facts in memory, writes
 * Decode + the Life map (and the Telugu repair pass for te) with the live model, and returns the text.
 * Nothing is saved to readings and nothing is logged to llm_calls (ctx.admin = null).
 */
import { buildReadingFacts, type BioRow, type ProfRow } from "./engine.ts";
import { writeV7, type Ctx, type V7Row } from "./v7.ts";
import { buildGuide, generateGuide } from "./life_guide.ts";
import { buildChart } from "./vedic_core.ts";
import { natalChartFor } from "./engine.ts";
import { repairContent } from "./v7_repair.ts";
import type { ReadingLocale, V2Facts } from "./reading_v2.ts";

export type TestChartBody = { date: string; time: string; lat: number; lng: number; tz?: string; locale: ReadingLocale; now?: string; parts?: string[] };

export async function runTestChart(b: TestChartBody) {
  const L = b.locale, tz = b.tz ?? "Asia/Kolkata";
  const parts = new Set(b.parts?.length ? b.parts : ["decode", "guide"]);
  const bi: BioRow = { id: "test", profile_id: "test", date_of_birth: b.date, birth_place: "Test", birth_input_mode: "exact", exact_birth_time: b.time, time_bucket: null, janma_nakshatra: null, nakshatra_pada: null, birth_timezone: tz, birth_lat: b.lat, birth_lng: b.lng };
  const prof: ProfRow = { id: "test", current_city: "Hyderabad", current_timezone: tz, current_lat: b.lat, current_lng: b.lng, display_name: null, language_code: L, explanation_mode: null };
  const nowMs = b.now ? Date.parse(b.now) : Date.now();
  const today = new Date(nowMs + 5.5 * 3600e3).toISOString().slice(0, 10);
  const out: Record<string, unknown> = { locale: L };
  const t0 = Date.now();
  let content: Record<string, unknown> = {};
  if (parts.has("decode")) {
    const t = Date.now();
    const facts = buildReadingFacts(prof, bi, L, today, null) as unknown as V2Facts;
    const row: V7Row = { id: "test", profile_id: "test", locale: L, status: "ready", content: {}, facts, updated_at: "" };
    const r = await writeV7(null, "test", { row, screens: ["decode"], today }) as Record<string, unknown>;
    const v = (r.preview ?? {}) as Record<string, unknown>;
    content = { v7: { decode: v.decode, version: v.version } };
    out.decode = { ms: Date.now() - t, calls: r.calls, cost_usd: r.cost_usd, flags: r.flags ?? r.by, error: r.error, missing: r.missing };
  }
  if (parts.has("guide")) {
    const t = Date.now();
    const n = natalChartFor(bi, tz);
    const c = buildChart({ grahas: n.grahas, lagnaLon: n.lagna?.lon ?? null, exact: n.exact, birth: Date.parse(n.at) });
    const g = buildGuide(c, nowMs);
    const tot = { cost: 0, calls: 0 };
    const ctx: Ctx = { admin: null, profileId: "test", readingId: "test", L, tot, ids: [] };
    const x = await generateGuide(ctx, g, L);
    content = { ...content, v7: { ...(content.v7 as object ?? {}), life: { guide: x.guide } } };
    out.guide = { ms: Date.now() - t, calls: tot.calls, cost_usd: Number(tot.cost.toFixed(5)), ok: x.ok, flags: x.flags.slice(0, 40) };
  }
  if (L === "te") {
    const t = Date.now();
    const tot = { cost: 0, calls: 0 };
    const ctx: Ctx = { admin: null, profileId: "test", readingId: "test", L, tot, ids: [] };
    const r = await repairContent(ctx, content);
    content = r.next;
    out.repair = { ms: Date.now() - t, calls: tot.calls, cost_usd: Number(tot.cost.toFixed(5)), found: r.hits.length, fixed: r.fixes.size, why: r.hits.map((h) => `${h.path.join(".").replace(/\.\d+/g, ".#")}:${h.why.join("+")}`).slice(0, 30) };
  }
  out.ms = Date.now() - t0;
  out.content = content;
  return out;
}
