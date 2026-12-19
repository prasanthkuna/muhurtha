/**
 * MUH-19 new-user pipeline (t199u). A ready reading of a profile created after app_feature_flags.v7_pipeline_since
 * (own chart only: never a kid's, partner's or friend's chart) is queued by a DB trigger into public.v7_jobs.
 * A pg_cron tick calls the admin action v7_queue_tick; each tick claims ONE job globally (advisory lock, so never more
 * than one generation runs at a time and the edge worker limit is respected) and runs its next step(s) in order:
 *   decode -> today+bond+calendar -> guide5 Life map -> pro Today(+Calendar) -> pro Bond (-> Telugu repair).
 * Existing users are never queued (no backfill). Kill switch: V7_PIPELINE=off (features.ts).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { featureOn } from "./features.ts";
import { writeV7 } from "./v7.ts";
import { writeLifeGuide } from "./life_guide.ts";
import { writeScreensPro } from "./screens_pro.ts";
import type { V2Facts } from "./reading_v2.ts";
import { repairTeluguReading } from "./v7_repair.ts";

export const MAX_ATTEMPTS = 4;
/** Ordered steps for one reading. */
export function pipelineSteps(locale = "en"): string[] {
  // MUH-25: the hidden v7 "life" chapters and "sheet" batches are gone (the Life map is the guide step).
  return ["decode", "tbc", "guide", "pro_today", "pro_calendar", "pro_bond", ...(locale === "te" ? ["repair"] : [])];
}
type Res = { ok?: boolean; error?: string; cost_usd?: number; per_locale?: { cost?: number }[] };
export const costOf = (r: Res) => Number(r.cost_usd ?? (r.per_locale ?? []).reduce((a, x) => a + Number(x.cost ?? 0), 0)) || 0;

export async function runStep(admin: SupabaseClient, readingId: string, step: string): Promise<Res> {
  if (step === "editorial_te_decode") return await writeV7(admin, readingId, { dryRun: false, screens: ["decode"], pairedEnglish: false }) as Res;
  if (step === "editorial_te_guide") return await writeLifeGuide(admin, [readingId], { dryRun: false, pairedEnglish: false }) as Res;
  if (step === "decode") return await writeV7(admin, readingId, { dryRun: false, screens: ["decode"] }) as Res;
  // Jobs queued before MUH-25 may still list the retired steps: skip them.
  if (step === "life" || step.startsWith("sheet:")) return { ok: true, cost_usd: 0 };
  if (step === "tbc") return await writeV7(admin, readingId, { dryRun: false, queuedProToday: true, screens: ["today", "bond", "calendar"] }) as Res;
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
  // Audit P1 #126: the repair scan runs on EVERY tick (small batch), so a busy queue never starves missing jobs.
  const repair = await v7RepairScan(admin, { limit: 3 }).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }));
  const { data, error } = await admin.rpc("v7_job_claim");
  if (error) return { ok: false, error: error.message, repair };
  const job = ((data ?? []) as Job[])[0];
  if (!job) return { ok: true, idle: true, repair };
  const t0 = Date.now();
  let steps = job.steps ?? [];
  {
    // A reading replaced by a newer one (birth details edited, language switched) is not worth any model call.
    const { data: st, error: stErr } = await admin.from("readings").select("status").eq("id", job.reading_id).maybeSingle();
    // Audit B1: a read error is NOT a missing reading. Release the job for a later tick instead of skipping it.
    if (stErr) return await finish(admin, job, { status: "queued", last_error: "db_read:" + stErr.message.slice(0, 120), not_before: new Date(Date.now() + 60_000).toISOString() });
    const status = (st as { status?: string } | null)?.status;
    if (status === "superseded" || status === "failed" || !status) return await finish(admin, job, { status: "skipped", last_error: `reading_${status ?? "missing"}`, finished_at: new Date().toISOString() });
  }
  if (!steps.length) {
    const { data: r, error: rErr } = await admin.from("readings").select("facts, locale").eq("id", job.reading_id).maybeSingle();
    if (rErr) return await finish(admin, job, { status: "queued", last_error: "db_read:" + rErr.message.slice(0, 120), not_before: new Date(Date.now() + 60_000).toISOString() });
    const f = (r as { facts?: V2Facts | null } | null)?.facts;
    if (!f) return await finish(admin, job, { status: "failed", last_error: "no_facts" });
    if ((f as { is_child?: boolean }).is_child) return await finish(admin, job, { status: "skipped", last_error: "child_chart" });
    steps = pipelineSteps(String((r as { locale?: string } | null)?.locale ?? job.locale ?? "en"));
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
      // Audit B1: per-step retry budget (counted from this step's failures in the log), not one shared counter.
      const tries = stepFailures(log, s);
      const dead = tries >= MAX_STEP_ATTEMPTS || job.attempts >= MAX_ATTEMPTS * steps.length;
      return await finish(admin, job, { status: dead ? "failed" : "queued", steps, step: i, cost_usd: cost, ms, log, last_error: String(res.error ?? "failed").slice(0, 200), not_before: new Date(Date.now() + tries * 120_000).toISOString() });
    }
    i++;
    // Audit P1 #125: the completed step is persisted with retries; if every write fails the job is RELEASED at the next
    // step via finish(), so an expired lock never re-runs (and re-bills) a step that already succeeded.
    const upErr = await persistProgress(admin, job.reading_id, { steps, step: i, attempts: 1, cost_usd: cost, ms, log });
    if (upErr) return await finish(admin, job, { status: "queued", steps, step: i, attempts: 0, cost_usd: cost, ms, log, last_error: "progress_write:" + upErr.slice(0, 120), not_before: new Date(Date.now() + 30_000).toISOString() });
  } while (i < steps.length && Date.now() - t0 < (opts.youngMs ?? 90_000));
  if (i >= steps.length) return await finish(admin, job, { status: "done", steps, step: i, cost_usd: cost, ms, log, last_error: null, finished_at: new Date().toISOString() });
  return await finish(admin, job, { status: "queued", steps, step: i, attempts: 0, cost_usd: cost, ms, log, not_before: new Date().toISOString() });
}

async function finish(admin: SupabaseClient, job: Job, patch: Record<string, unknown>) {
  const { error } = await admin.from("v7_jobs").update({ ...patch, locked_until: null, updated_at: new Date().toISOString() }).eq("reading_id", job.reading_id);
  // Audit B1: a completion write that fails is reported, never treated as done (the lock expires and the job is re-claimed).
  if (error) return { ok: false, reading_id: job.reading_id, error: "finish_write:" + error.message.slice(0, 120), wanted: patch.status };
  return { ok: patch.status !== "failed", reading_id: job.reading_id, ...patch, log: undefined };
}
export const MAX_STEP_ATTEMPTS = 3;
export function stepFailures(log: unknown[], step: string) {
  return log.filter((x) => (x as { s?: string; ok?: boolean })?.s === step && (x as { ok?: boolean }).ok === false).length;
}
/** Audit B1 repair scan: eligible ready own-chart readings (created after the pipeline start) that have no job get one.
 *  Read errors and enqueue errors are returned, never swallowed. Never touches existing jobs. */
export async function v7RepairScan(admin: SupabaseClient, opts: { limit?: number; dryRun?: boolean } = {}) {
  const { data, error } = await admin.rpc("v7_missing_jobs", { lim: opts.limit ?? 20 });
  if (error) return { ok: false, error: "scan:" + error.message };
  const ids = ((data ?? []) as { reading_id: string; locale: string | null }[]);
  if (opts.dryRun || !ids.length) return { ok: true, missing: ids.length, queued: 0, dry_run: !!opts.dryRun };
  const { error: insErr } = await admin.from("v7_jobs").upsert(ids.map((x) => ({ reading_id: x.reading_id, locale: x.locale, status: "queued" })), { onConflict: "reading_id", ignoreDuplicates: true });
  if (insErr) return { ok: false, error: "enqueue:" + insErr.message, missing: ids.length };
  return { ok: true, missing: ids.length, queued: ids.length };
}

/** Write job progress up to 3 times; returns the last error message, or null on success. */
export async function persistProgress(admin: SupabaseClient, readingId: string, patch: Record<string, unknown>, tries = 3): Promise<string | null> {
  let last: string | null = null;
  for (let k = 0; k < tries; k++) {
    const { error } = await admin.from("v7_jobs").update({ ...patch, updated_at: new Date().toISOString() }).eq("reading_id", readingId);
    if (!error) return null;
    last = error.message;
    await new Promise((r) => setTimeout(r, 300 * (k + 1)));
  }
  return last;
}
