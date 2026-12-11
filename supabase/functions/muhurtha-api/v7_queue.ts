/**
 * MUH-19 new-user pipeline (t199u). A ready reading of a profile created after app_feature_flags.v7_pipeline_since
 * (own chart only: never a kid's, partner's or friend's chart) is queued by a DB trigger into public.v7_jobs.
 * A pg_cron tick calls the admin action v7_queue_tick; each tick claims ONE job globally (advisory lock, so never more
 * than one generation runs at a time and the edge worker limit is respected) and runs its next step(s) in order:
 *   decode -> life -> today+bond+calendar -> sheet batches -> guide5 Life map -> pro Today(+Calendar) -> pro Bond.
 * Existing users are never queued (no backfill). Kill switch: V7_PIPELINE=off (features.ts).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { featureOn } from "./features.ts";
import { sheetBatchCount, writeV7 } from "./v7.ts";
import { writeLifeGuide } from "./life_guide.ts";
import { writeScreensPro } from "./screens_pro.ts";
import type { V2Facts } from "./reading_v2.ts";
import { repairTeluguReading } from "./v7_repair.ts";

export const MAX_ATTEMPTS = 4;
/** Ordered steps for one reading. */
export function pipelineSteps(sheetBatches: number, locale = "en"): string[] {
  return ["decode", "life", "tbc", ...Array.from({ length: Math.max(0, sheetBatches) }, (_, i) => `sheet:${i}`), "guide", "pro_today", "pro_calendar", "pro_bond", ...(locale === "te" ? ["repair"] : [])];
}
type Res = { ok?: boolean; error?: string; cost_usd?: number; per_locale?: { cost?: number }[] };
export const costOf = (r: Res) => Number(r.cost_usd ?? (r.per_locale ?? []).reduce((a, x) => a + Number(x.cost ?? 0), 0)) || 0;

export async function runStep(admin: SupabaseClient, readingId: string, step: string): Promise<Res> {
  if (step === "decode" || step === "life") return await writeV7(admin, readingId, { dryRun: false, screens: [step] }) as Res;
  if (step === "tbc") return await writeV7(admin, readingId, { dryRun: false, screens: ["today", "bond", "calendar"] }) as Res;
  if (step.startsWith("sheet:")) return await writeV7(admin, readingId, { dryRun: false, screens: ["sheet"], batch: Number(step.slice(6)) || 0 }) as Res;
  if (step === "guide") return await writeLifeGuide(admin, [readingId], { dryRun: false }) as Res;
  if (step === "pro_today") return await writeScreensPro(admin, [readingId], { dryRun: false, only: "today" }) as Res;
  if (step === "pro_calendar") return await writeScreensPro(admin, [readingId], { dryRun: false, only: "calendar" }) as Res;
  if (step === "repair") return await repairTeluguReading(admin, readingId) as Res;
  if (step === "pro_bond") return await writeScreensPro(admin, [readingId], { dryRun: false, only: "bond" }) as Res;
  return { ok: false, error: "unknown_step" };
}

type Job = { locale?: string | null; reading_id: string; steps: string[] | null; step: number; attempts: number; cost_usd: number; ms: number; log: unknown[] };
/** One tick: claim one job, run its next step, and keep going only while the tick is young (one generation at a time). */
export async function v7QueueTick(admin: SupabaseClient, opts: { youngMs?: number } = {}) {
  if (!featureOn("V7_PIPELINE")) return { ok: true, skipped: "V7_PIPELINE off" };
  const { data, error } = await admin.rpc("v7_job_claim");
  if (error) return { ok: false, error: error.message };
  const job = ((data ?? []) as Job[])[0];
  if (!job) return { ok: true, idle: true };
  const t0 = Date.now();
  let steps = job.steps ?? [];
  {
    // A reading replaced by a newer one (birth details edited, language switched) is not worth any model call.
    const { data: st } = await admin.from("readings").select("status").eq("id", job.reading_id).maybeSingle();
    const status = (st as { status?: string } | null)?.status;
    if (status === "superseded" || status === "failed" || !status) return await finish(admin, job, { status: "skipped", last_error: `reading_${status ?? "missing"}`, finished_at: new Date().toISOString() });
  }
  if (!steps.length) {
    const { data: r } = await admin.from("readings").select("facts, locale").eq("id", job.reading_id).maybeSingle();
    const f = (r as { facts?: V2Facts | null } | null)?.facts;
    if (!f) return await finish(admin, job, { status: "failed", last_error: "no_facts" });
    if ((f as { is_child?: boolean }).is_child) return await finish(admin, job, { status: "skipped", last_error: "child_chart" });
    steps = pipelineSteps(sheetBatchCount(f), String((r as { locale?: string } | null)?.locale ?? job.locale ?? "en"));
  }
  let i = job.step, cost = Number(job.cost_usd) || 0, ms = Number(job.ms) || 0;
  const log = Array.isArray(job.log) ? [...job.log] : [];
  do {
    const s = steps[i], ts = Date.now();
    let res: Res;
    try { res = await runStep(admin, job.reading_id, s); } catch (e) { res = { ok: false, error: String(e).slice(0, 200) }; }
    const c = costOf(res), d = Date.now() - ts;
    cost += c; ms += d;
    log.push({ s, ok: !!res.ok, ms: d, cost: Number(c.toFixed(5)), ...(res.ok ? {} : { err: String(res.error ?? "failed").slice(0, 120) }) });
    if (!res.ok) {
      const dead = job.attempts >= MAX_ATTEMPTS;
      return await finish(admin, job, { status: dead ? "failed" : "queued", steps, step: i, cost_usd: cost, ms, log, last_error: String(res.error ?? "failed").slice(0, 200), not_before: new Date(Date.now() + job.attempts * 120_000).toISOString() });
    }
    i++;
    await admin.from("v7_jobs").update({ steps, step: i, attempts: 1, cost_usd: cost, ms, log, updated_at: new Date().toISOString() }).eq("reading_id", job.reading_id);
  } while (i < steps.length && Date.now() - t0 < (opts.youngMs ?? 90_000));
  if (i >= steps.length) return await finish(admin, job, { status: "done", steps, step: i, cost_usd: cost, ms, log, last_error: null, finished_at: new Date().toISOString() });
  return await finish(admin, job, { status: "queued", steps, step: i, attempts: 0, cost_usd: cost, ms, log, not_before: new Date().toISOString() });
}

async function finish(admin: SupabaseClient, job: Job, patch: Record<string, unknown>) {
  await admin.from("v7_jobs").update({ ...patch, locked_until: null, updated_at: new Date().toISOString() }).eq("reading_id", job.reading_id);
  return { ok: patch.status !== "failed", reading_id: job.reading_id, ...patch, log: undefined };
}
