/**
 * deep1 model calls as resumable background responses, so a long single plan is not cut off by the
 * edge function's time limit. A stage that runs out of time returns its job ids; the caller sends the
 * same stage again with those ids and finished calls are reused.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { costUsd, createResponse, readingModel, type ResponseObject, retrieveResponse } from "./openai_responses.ts";
import { cleanText } from "./v7.ts";
import type { VoiceLocale } from "./plain_voice.ts";

export type Jobs = Record<string, string>;
export type LlmApi = { create: typeof createResponse; retrieve: typeof retrieveResponse; sleep: (ms: number) => Promise<void>; clock: () => number };
const REAL: LlmApi = { create: createResponse, retrieve: retrieveResponse, sleep: (ms) => new Promise((r) => setTimeout(r, ms)), clock: () => Date.now() };

export async function digest(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const KEEP = new Set(["id", "window", "through", "facts", "category", "screen", "depth", "locale", "kind"]);
function clean(v: unknown, L: VoiceLocale, key = ""): unknown {
  if (KEEP.has(key)) return v;
  if (typeof v === "string") return cleanText(v, L);
  if (Array.isArray(v)) return v.map((y) => clean(y, L, key));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, y]) => [k, clean(y, L, k)]));
  return v;
}

export function parseJobs(raw: unknown): Jobs {
  const out: Jobs = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 200)) if (typeof v === "string" && /^resp_[A-Za-z0-9_-]+$/.test(v)) out[k] = v;
  return out;
}

export function deepRunner(o: {
  admin: SupabaseClient | null; profileId: string; readingFor: (L: VoiceLocale) => string; source: string;
  jobs?: Jobs; deadline: number; api?: LlmApi;
}) {
  const api = o.api ?? REAL;
  const jobs: Jobs = { ...(o.jobs ?? {}) };
  const tot = { cost: 0, calls: 0 };
  const done: { L: VoiceLocale; name: string; r: ResponseObject | null; err: string; ok: boolean; attempt: number }[] = [];
  let pending = false;

  async function wait(id: string, first?: ResponseObject): Promise<ResponseObject> {
    let r = first ?? await api.retrieve(id);
    let gap = 3000;
    while (r.status === "queued" || r.status === "in_progress") {
      if (api.clock() + gap > o.deadline) return r;
      await api.sleep(gap);
      gap = Math.min(8000, gap + 1000);
      try { r = await api.retrieve(id); } catch { /* keep polling until the deadline */ }
    }
    return r;
  }

  async function gen(L: VoiceLocale, name: string, system: string, payload: string, schema: Record<string, unknown>, budget: number): Promise<Record<string, unknown> | null> {
    const key = `${name}:${L}:${await digest(o.source + system + payload + JSON.stringify(schema))}`;
    const effort = name === "deep_script_fix" || name === "deep_te_polish" ? "low" : "medium";
    const tag = key.slice(-24);
    const verbosity = name === "deep_review" || name === "deep_recheck" ? "low" : "medium";
    for (let attempt = 0; attempt < 2; attempt++) {
      const k = attempt ? `${key}#${attempt}` : key;
      let r: ResponseObject | null = null, err = "";
      try {
        if (jobs[k]) {
          r = await wait(jobs[k]);
          if (r.metadata?.deep !== tag) { delete jobs[k]; return null; }
        } else {
          if (pending || api.clock() + 5000 > o.deadline) { pending = true; return null; }
          const started = await api.create({
            system, user: payload, schemaName: name, schema, maxOutputTokens: budget, reasoningEffort: effort, verbosity,
            background: true, promptCacheKey: `deep:${L}`, metadata: { reading_id: o.readingFor(L), purpose: "deep", part: name, deep: tag },
          });
          jobs[k] = started.id;
          r = await wait(started.id, started);
        }
      } catch (e) { err = e instanceof Error ? e.message : String(e); }
      if (r && (r.status === "queued" || r.status === "in_progress")) { pending = true; return null; }
      let out: Record<string, unknown> | null = null;
      if (r?.status === "completed" && r.output_text) { try { out = clean(JSON.parse(r.output_text), L) as Record<string, unknown>; } catch { out = null; } }
      tot.cost += costUsd(r?.model ?? readingModel(), r?.usage ?? null); tot.calls += 1;
      done.push({ L, name, r, err, ok: !!out, attempt });
      if (out) return out;
    }
    return null;
  }

  async function flush() {
    if (!o.admin || !done.length) return;
    const rows = done.map((d) => {
      const model = d.r?.model ?? readingModel();
      return {
        job_id: null, profile_id: o.profileId, purpose: "reading_shard", provider: "openai", model, response_id: d.r?.id ?? null, locale: d.L,
        status: d.r?.status ?? "error", input_tokens: d.r?.usage?.input_tokens ?? 0, cached_tokens: d.r?.usage?.cached_tokens ?? 0, output_tokens: d.r?.usage?.output_tokens ?? 0,
        reasoning_tokens: d.r?.usage?.reasoning_tokens ?? 0, cost_usd: costUsd(model, d.r?.usage ?? null), latency_ms: 0, error: d.err ? d.err.slice(0, 300) : (d.ok ? null : "no_output"),
        meta: { v7: d.name, v: "deep1", attempt: d.attempt },
      };
    });
    await o.admin.from("llm_calls").insert(rows).then(() => {}, () => {});
  }

  return { gen, jobs, tot, flush, pending: () => pending };
}
