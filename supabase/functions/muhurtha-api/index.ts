import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  bondMonthPrepare,
  askStreamResponse,
  handleRequest,
  pushBondMoments,
  pushBriefLine,
  pushVerdict,
  pushSavedEvents,
  flushPushReadyRequests,
  migrateLegacyPacks,
  pushChartMoments,
  startGoldenReading,
  sweepReadings,
  sweepStalledBirthPacks,
  warmBirthPack,
} from "./engine.ts";
import { runWarmup } from "./warmup.ts";
import { restoreDecodePrev, rewriteDecodeV51, writeChaptersV4 } from "./reading_jobs.ts";
import { removeDecode6, writeDecode6 } from "./decode_v6.ts";
import { removeV7, writeV7, type V7Screen } from "./v7.ts";
import { removeLifeGuide, writeLifeGuide } from "./life_guide.ts";
import { removeStory, writeStory } from "./story.ts";
import { removeDeep, writeDeep } from "./deep.ts";
import { askAiPreview } from "./ask_ai.ts";
import { removeScreensPro, writeScreensPro } from "./screens_pro.ts";
import { v7QueueTick } from "./v7_queue.ts";
import { repairTeluguReading } from "./v7_repair.ts";
import { runTestChart } from "./test_chart.ts";
import { featureState } from "./features.ts";
import { lunaProbe, primaryProvider, readingModel } from "./openai_responses.ts";
import { maxAttempts, openAiAllowed } from "./llm_policy.ts";
import { readingEffort } from "./reading_shards.ts";
import { runLunaEval } from "./luna_eval.ts";

/** Internal: Luna key + latency probe (no secrets out; booleans and timings only). */
async function runLlmProbe(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {
    primary: primaryProvider(), reading_model: readingModel(), openai_allowed: openAiAllowed(), max_attempts: maxAttempts(),
    reading_effort: readingEffort(),
  };
  out.none = await lunaProbe("none");
  if (body.low !== false) out.low = await lunaProbe("low");
  return out;
}
import { dispatchDuePush } from "./push.ts";
import { UUID_RE } from "./notification_controls.ts";
import { flushBondReadyNotifications, invitePreview, pushPlanMoments, quickMatch } from "./bond.ts";
import { panchangToday, StarInputError, starTeaser } from "./star_public.ts";
import { ensurePlan, type PlanCode, PRO_PLANS, razorpayConfig } from "./razorpay.ts";
import type { AppLocale } from "./vedic_labels.ts";

const FUNNEL_EVENTS = new Set([
  "welcome_view", "welcome_locale", "teaser_submit", "teaser_result", "signin_click", "onboarding_view",
  "onboarding_submit", "reading_ready", "install_prompt_view", "install_accept", "share_landing_view",
  "share_opened", "share_published", "share_action", "share_revoked", "share_cta", "share_whatsapp", "match_prefill", "paywall_view", "paywall_cta", "pro_purchased",
  "pro_welcome_view", "pro_welcome_cta", "moved_sheet_view", "moved_sheet_action",
  "push_prompt_view", "push_prompt_accept", "push_prompt_later", "push_prompt_fail", "push_auto_enabled",
]);

const cors: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function createRequestClient(authHeader: string): SupabaseClient {
  return createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    { global: { headers: { Authorization: authHeader } } },
  );
}

function createLoggingClient(authHeader: string): SupabaseClient {
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!serviceRoleKey) return createRequestClient(authHeader);
  return createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    serviceRoleKey,
  );
}

function isServiceRoleRequest(req: Request, serviceKey: string): boolean {
  if (!serviceKey) return false;
  const apiKey = req.headers.get("apikey") ?? "";
  if (apiKey === serviceKey) return true;
  const auth = req.headers.get("Authorization") ?? "";
  const bearer = auth.replace(/^Bearer\s+/i, "").trim();
  if (bearer === serviceKey) return true;
  // Platform may rotate stored secrets; accept any service_role JWT for this project.
  try {
    const segment = bearer.split(".")[1];
    if (!segment) return false;
    const payload = JSON.parse(atob(segment.replace(/-/g, "+").replace(/_/g, "/")));
    const projectRef = (Deno.env.get("SUPABASE_URL") ?? "").match(
      /https:\/\/([^.]+)\.supabase\.co/,
    )?.[1];
    return payload?.role === "service_role" &&
      (!projectRef || payload?.ref === projectRef);
  } catch {
    return false;
  }
}

async function serveRequest(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }
  try {
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    if (req.method === "GET") {
      const url = new URL(req.url);
      if (url.searchParams.get("warmup") === "1" || url.pathname.endsWith("/warmup")) {
        if (!isServiceRoleRequest(req, serviceKey)) {
          return new Response(JSON.stringify({ error: "forbidden" }), {
            status: 403,
            headers: { ...cors, "Content-Type": "application/json" },
          });
        }
        const probeLlm = url.searchParams.get("probe_llm") !== "0";
        const result = await runWarmup({ probeLlm });
        return new Response(JSON.stringify(result), {
          status: result.ok ? 200 : 503,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
    }

    const body = await req.json().catch(() => ({})) as Record<string, unknown>;

    if (body.action === "warmup") {
      if (!isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), {
          status: 403,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      const result = await runWarmup({
        probeLlm: body.probe_llm !== false,
      });
      return new Response(JSON.stringify(result), {
        status: result.ok ? 200 : 503,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    if (body.action === "birth_pack_warm") {
      // Service role, or the shared cron secret (pg_net from SQL, same as the sweeps).
      const warmCronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const warmGiven = req.headers.get("x-push-cron-secret") ?? "";
      if (!(warmCronSecret && warmGiven === warmCronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), {
          status: 403,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      const adminSupabase = createClient(
        Deno.env.get("SUPABASE_URL") ?? "",
        serviceKey,
      );
      const result = await warmBirthPack(adminSupabase, body);
      return new Response(JSON.stringify(result), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    if (body.action === "pack_sweep") {
      // pg_cron safety net: finish birth packs whose client stopped polling mid-generation.
      const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const given = req.headers.get("x-push-cron-secret") ?? "";
      if (!(cronSecret && given === cronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), {
          status: 403,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      const adminSupabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
      const result = await sweepStalledBirthPacks(adminSupabase);
      if ((result.considered as number) > 0) console.log("[pack_sweep]", JSON.stringify(result));
      return new Response(JSON.stringify(result), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    if (
      body.action === "reading_sweep" || body.action === "reading_golden" ||
      body.action === "reading_migrate_legacy" || body.action === "llm_probe" || body.action === "luna_eval"
    ) {
      // Internal reading v2 entry points: pg_cron sweep, OpenAI webhook relay, golden tests
      // and the zero-LLM legacy migration. Shared cron secret or the service role only.
      const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const given = req.headers.get("x-push-cron-secret") ?? "";
      if (!(cronSecret && given === cronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), {
          status: 403,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      const adminSupabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
      if (body.action === "llm_probe") {
        const probe = await runLlmProbe(body);
        console.log("[llm_probe]", JSON.stringify(probe).slice(0, 3000));
        return new Response(JSON.stringify(probe), { headers: { ...cors, "Content-Type": "application/json" } });
      }
      if (body.action === "luna_eval") {
        // Synthetic profiles only; runs in the background and writes llm_evals.
        const task = runLunaEval(adminSupabase, body)
          .then((r) => console.log("[luna_eval]", JSON.stringify(r)))
          .catch((e) => console.warn("[luna_eval] failed", e instanceof Error ? e.message : e));
        // deno-lint-ignore no-explicit-any
        const rt = (globalThis as any).EdgeRuntime;
        if (rt?.waitUntil) rt.waitUntil(task);
        else await task;
        return new Response(JSON.stringify({ started: true, run_id: body.run_id ?? null }), { headers: { ...cors, "Content-Type": "application/json" } });
      }
      const result = body.action === "reading_sweep"
        ? await sweepReadings(adminSupabase, body)
        : body.action === "reading_golden"
        ? await startGoldenReading(adminSupabase, body)
        : await migrateLegacyPacks(adminSupabase, body);
      if (body.action !== "reading_sweep" || (result.considered as number) > 0) {
        console.log(`[${body.action}]`, JSON.stringify(result).slice(0, 2000));
      }
      return new Response(JSON.stringify(result), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    if (body.action === "star_quick_public" || body.action === "panchang_today_public") {
      // Public, zero-LLM birth-star teaser and today's panchang (Welcome + shared-link landing). Nothing stored.
      try {
        const out = body.action === "star_quick_public"
          ? starTeaser(body as Record<string, unknown>)
          : panchangToday(body as Record<string, unknown>);
        return new Response(JSON.stringify(out), {
          headers: { ...cors, "Content-Type": "application/json" },
        });
      } catch (e) {
        const msg = e instanceof StarInputError ? e.message : "Could not read that date";
        return new Response(JSON.stringify({ error: msg, error_code: "invalid_input" }), {
          status: 400,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
    }

    if (body.action === "notification_click") {
      // Capability is scoped to one accepted delivery; no account/subscription-only mutation.
      const id=String(body.delivery_id??""), token=String(body.click_token??""), action=String(body.click_action??"open");
      const reply=(ok:boolean,status:number)=>new Response(JSON.stringify({ok}),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
      if(!UUID_RE.test(id)||!UUID_RE.test(token)||!["open","quiet_today"].includes(action)) return reply(false,400);
      const admin=createClient(Deno.env.get("SUPABASE_URL")??"",serviceKey);
      const {data,error}=await admin.rpc("record_push_click",{p_delivery_id:id,p_click_token:token,p_action:action});
      if(error) return reply(false,503);
      return reply(data===true,data===true?200:404);
    }

    if (body.action === "funnel_event") {
      // Public, best-effort product/funnel event (allowlisted names, primitive props only).
      const name = String(body.name ?? "");
      if (!FUNNEL_EVENTS.has(name)) {
        return new Response(JSON.stringify({ ok: false }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } });
      }
      const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
      const props: Record<string, string | number | boolean> = {};
      const raw = (body.props && typeof body.props === "object") ? body.props as Record<string, unknown> : {};
      for (const [k, v] of Object.entries(raw).slice(0, 12)) {
        if (!/^[a-z_]{1,24}$/.test(k)) continue;
        if (typeof v === "string") props[k] = v.slice(0, 80);
        else if (typeof v === "number" && Number.isFinite(v)) props[k] = v;
        else if (typeof v === "boolean") props[k] = v;
      }
      const anon = typeof body.anon_id === "string" ? body.anon_id.slice(0, 40) : null;
      let profileId: string | null = null;
      const bearer = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
      if (bearer && bearer !== (Deno.env.get("SUPABASE_ANON_KEY") ?? "") && bearer.split(".").length === 3) {
        try {
          const { data: u } = await admin.auth.getUser(bearer);
          if (u?.user?.id) {
            const { data: p } = await admin.from("profiles").select("id").eq("user_id", u.user.id).maybeSingle();
            profileId = (p as { id?: string } | null)?.id ?? null;
          }
        } catch { /* anonymous */ }
      }
      await admin.from("app_logs").insert({
        profile_id: profileId, service: "product", level: "info", message: name, context: { ...props, anon_id: anon, funnel: true },
      });
      return new Response(JSON.stringify({ ok: true }), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    if (body.action === "match_quick_public" || body.action === "invite_preview") {
      // Public, zero-LLM: the /match share page and the /join invite preview (no birth data out).
      const result = body.action === "match_quick_public"
        ? quickMatch((body.a ?? {}) as Record<string, unknown>, (body.b ?? {}) as Record<string, unknown>)
        : await invitePreview(createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey), String(body.token ?? ""));
      return new Response(JSON.stringify(result), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    if (body.action === "reading_chapters_prepare") {
      // Write every still-pending v4 life chapter of one reading, the same way opening each
      // chapter in Life does (writeChaptersV4). Shared cron secret or the service role only.
      const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const given = req.headers.get("x-push-cron-secret") ?? "";
      if (!(cronSecret && given === cronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), {
          status: 403,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      const adminSupabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
      const readingId = String(body.reading_id ?? "");
      const task = (async () => {
        const { data } = await adminSupabase.from("readings").select("facts, content").eq("id", readingId).maybeSingle();
        const facts = (data?.facts ?? {}) as { chapters?: { chapter_id: number }[]; current_chapter_id?: number | null };
        const cur = facts.current_chapter_id ?? 0;
        const ids = (facts.chapters ?? []).map((c) => Number(c.chapter_id))
          .sort((a, b) => Math.abs(a - cur) - Math.abs(b - cur) || a - b);
        const log: unknown[] = [];
        for (const id of ids) {
          const { data: now } = await adminSupabase.from("readings").select("content").eq("id", readingId).maybeSingle();
          const have = new Set((((now?.content ?? {}) as { chapters?: { chapter_id: number }[] }).chapters ?? []).map((c) => Number(c.chapter_id)));
          if (have.has(id)) continue;
          const r = await writeChaptersV4(adminSupabase, readingId, id).catch((e) => ({ written: [], error: String(e) }));
          log.push({ id, ...r });
        }
        console.log("[reading_chapters_prepare]", readingId, JSON.stringify(log).slice(0, 3000));
      })();
      // deno-lint-ignore no-explicit-any
      const rt = (globalThis as any).EdgeRuntime;
      if (rt?.waitUntil) rt.waitUntil(task);
      else await task;
      return new Response(JSON.stringify({ started: true, reading_id: readingId }), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    if (body.action === "v7_test_chart") {
      // MUH-25: admin-only dry run on a synthetic chart. Saves nothing, logs nothing to user tables.
      const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const given = req.headers.get("x-push-cron-secret") ?? "";
      if (!(cronSecret && given === cronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
      }
      const L = (["en", "te", "hi"].includes(String(body.locale)) ? String(body.locale) : "en") as "en" | "te" | "hi";
      const result = await runTestChart({ date: String(body.date ?? ""), time: String(body.time ?? ""), lat: Number(body.lat), lng: Number(body.lng), tz: body.tz ? String(body.tz) : undefined, locale: L, now: body.now ? String(body.now) : undefined, parts: Array.isArray(body.parts) ? body.parts.map(String) : undefined })
        .catch((e) => ({ ok: false, error: String(e).slice(0, 300) }));
      return new Response(JSON.stringify(result), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    if (body.action === "v7_generate" || body.action === "v7_remove") {
      // MUH-16 v7: admin-only, features.ts V7 gate inside writeV7; dry_run returns the text unsaved.
      const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const given = req.headers.get("x-push-cron-secret") ?? "";
      if (!(cronSecret && given === cronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
      }
      const adminSupabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
      const id = String(body.reading_id ?? "");
      const screens = (Array.isArray(body.screens) ? body.screens : []).map(String).filter((x: string) => ["decode", "today", "bond", "calendar"].includes(x)) as V7Screen[];
      const result = body.action === "v7_remove" ? await removeV7(adminSupabase, id) : await writeV7(adminSupabase, id, { dryRun: body.dry_run !== false, screens });
      console.log("[v7]", body.action, id.slice(0, 8), JSON.stringify({ ok: result.ok, error: (result as { error?: string }).error }));
      return new Response(JSON.stringify(result), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    if (body.action === "v7_queue_tick") {
      // MUH-19 new-user pipeline tick (pg_cron): one job at a time; V7_PIPELINE=off stops it.
      const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const given = req.headers.get("x-push-cron-secret") ?? "";
      if (!(cronSecret && given === cronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
      }
      const adminSupabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
      const result = await v7QueueTick(adminSupabase);
      console.log("[v7_queue]", JSON.stringify(result).slice(0, 400));
      return new Response(JSON.stringify(result), { headers: { ...cors, "Content-Type": "application/json" } });
    }
    if (body.action === "v7_script_repair") {
      // MUH-21: admin-only Telugu script/wording repair of one reading (dry_run by default).
      const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const given = req.headers.get("x-push-cron-secret") ?? "";
      if (!(cronSecret && given === cronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
      }
      const adminSupabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
      const result = await repairTeluguReading(adminSupabase, String(body.reading_id ?? ""), { dryRun: body.dry_run !== false });
      return new Response(JSON.stringify(result), { headers: { ...cors, "Content-Type": "application/json" } });
    }
    if (body.action === "feature_flags") {
      // MUH-19: admin read of the edge kill switches (no secrets, just on/off).
      const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const given = req.headers.get("x-push-cron-secret") ?? "";
      if (!(cronSecret && given === cronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
      }
      return new Response(JSON.stringify({ ok: true, flags: featureState() }), { headers: { ...cors, "Content-Type": "application/json" } });
    }
    if (body.action === "v7_screens_pro" || body.action === "v7_screens_pro_remove") {
      // MUH-16 pro1 Today/Calendar/Bond: admin-only; on for every user (features.ts SCREENS_PRO), never a child chart. New keys only.
      const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const given = req.headers.get("x-push-cron-secret") ?? "";
      if (!(cronSecret && given === cronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
      }
      const adminSupabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
      const ids = (Array.isArray(body.reading_ids) ? body.reading_ids : [body.reading_id]).map(String).filter(Boolean).slice(0, 3);
      const result = body.action === "v7_screens_pro_remove" ? await removeScreensPro(adminSupabase, ids[0] ?? "") : await writeScreensPro(adminSupabase, ids, { dryRun: body.dry_run !== false, only: body.only === "today" ? "today" : body.only === "bond" ? "bond" : body.only === "calendar" ? "calendar" : undefined });
      return new Response(JSON.stringify(result), { headers: { ...cors, "Content-Type": "application/json" } });
    }
    if (body.action === "ask_ai_preview") {
      // MUH-18 AI Ask preview: admin-only, owner allowlist inside (ASK_AI switch); shares the app's answer cache.
      const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const given = req.headers.get("x-push-cron-secret") ?? "";
      if (!(cronSecret && given === cronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
      }
      const adminSupabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
      const loc = body.locale === "te" || body.locale === "hi" ? body.locale : "en";
      const hist = (Array.isArray(body.history) ? body.history : []).slice(-6).map((h: { role?: string; text?: string }) => ({ role: String(h?.role ?? "user"), content: String(h?.text ?? "").slice(0, 1500) }));
      const result = await askAiPreview(adminSupabase, String(body.reading_id ?? ""), String(body.question ?? "").slice(0, 600), loc, hist, body.use_cache !== false);
      return new Response(JSON.stringify(result), { headers: { ...cors, "Content-Type": "application/json" } });
    }
    if (body.action === "v7_life_guide" || body.action === "v7_life_guide_remove") {
      // MUH-16 Life map Vedic Guide: admin-only; owner allowlist inside. One writer call per reading id.
      const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const given = req.headers.get("x-push-cron-secret") ?? "";
      if (!(cronSecret && given === cronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
      }
      const adminSupabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
      const ids = (Array.isArray(body.reading_ids) ? body.reading_ids : [body.reading_id]).map(String).filter(Boolean).slice(0, 3);
      const result = body.action === "v7_life_guide_remove"
        ? await removeLifeGuide(adminSupabase, ids[0] ?? "")
        : await writeLifeGuide(adminSupabase, ids, { dryRun: body.dry_run !== false, now: typeof body.now === "string" ? body.now : undefined });
      console.log("[v7_guide]", body.action, ids.map((x: string) => x.slice(0, 8)).join(","), JSON.stringify({ ok: result.ok, error: (result as { error?: string }).error }));
      return new Response(JSON.stringify(result), { headers: { ...cors, "Content-Type": "application/json" } });
    }
    if (body.action === "story_generate" || body.action === "story_remove") {
      // story1: admin-only trial writer. dry_run defaults true. Does not touch book or guide.
      const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const given = req.headers.get("x-push-cron-secret") ?? "";
      if (!(cronSecret && given === cronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
      }
      const adminSupabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
      const ids = (Array.isArray(body.reading_ids) ? body.reading_ids : [body.reading_id]).map(String).filter(Boolean).slice(0, 3);
      const result = body.action === "story_remove"
        ? await removeStory(adminSupabase, ids[0] ?? "")
        : await writeStory(adminSupabase, ids, { dryRun: body.dry_run !== false, now: typeof body.now === "string" ? body.now : undefined, preview: body.preview, englishPreview: body.english_preview });
      console.log("[story]", body.action, ids.map((x: string) => x.slice(0, 8)).join(","), JSON.stringify({ ok: result.ok, error: (result as { error?: string }).error }));
      return new Response(JSON.stringify(result), { headers: { ...cors, "Content-Type": "application/json" } });
    }
    if (body.action === "deep_generate" || body.action === "deep_remove") {
      // deep1: admin-only owner trial. dry_run defaults true. Stored beside story, never over it.
      const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const given = req.headers.get("x-push-cron-secret") ?? "";
      if (!(cronSecret && given === cronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
      }
      const adminSupabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
      const ids = (Array.isArray(body.reading_ids) ? body.reading_ids : [body.reading_id]).map(String).filter(Boolean).slice(0, 3);
      const result = body.action === "deep_remove"
        ? await removeDeep(adminSupabase, ids[0] ?? "")
        : await writeDeep(adminSupabase, ids, {
          dryRun: body.dry_run !== false, now: typeof body.now === "string" ? body.now : undefined,
          stage: typeof body.stage === "string" ? body.stage : undefined, plan: body.plan, preview: body.preview, issues: body.issues, locales: body.locales, jobs: body.jobs,
        });
      console.log("[deep]", body.action, ids.map((x: string) => x.slice(0, 8)).join(","), JSON.stringify({ ok: result.ok, error: (result as { error?: string }).error }));
      return new Response(JSON.stringify(result), { headers: { ...cors, "Content-Type": "application/json" } });
    }
    if (body.action === "reading_decode6" || body.action === "reading_decode6_remove") {
      // MUH-12 Decode v6: admin-only, one reading at a time; dry_run returns the text unsaved.
      const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const given = req.headers.get("x-push-cron-secret") ?? "";
      if (!(cronSecret && given === cronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
      }
      const adminSupabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
      const id = String(body.reading_id ?? "");
      const result = body.action === "reading_decode6_remove"
        ? await removeDecode6(adminSupabase, id)
        : await writeDecode6(adminSupabase, id, {
          dryRun: body.dry_run !== false,
          ...(["en", "te", "hi"].includes(String(body.locale)) ? { locale: body.locale as "en" | "te" | "hi" } : {}),
        });
      console.log("[decode6]", body.action, id.slice(0, 8), JSON.stringify({ ok: result.ok, error: (result as { error?: string }).error }));
      return new Response(JSON.stringify(result), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    if (body.action === "reading_decode_rewrite" || body.action === "reading_decode_restore") {
      // MUH-12: admin-only, one reading at a time (never a batch); dry_run returns the text unsaved.
      const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const given = req.headers.get("x-push-cron-secret") ?? "";
      if (!(cronSecret && given === cronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
      }
      const adminSupabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
      const id = String(body.reading_id ?? "");
      const result = body.action === "reading_decode_restore"
        ? await restoreDecodePrev(adminSupabase, id)
        : await rewriteDecodeV51(adminSupabase, id, { dryRun: body.dry_run === true });
      console.log("[reading_decode]", body.action, id.slice(0, 8), JSON.stringify({ ok: result.ok, error: (result as { error?: string }).error }));
      return new Response(JSON.stringify(result), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    if (body.action === "bond_month_prepare") {
      const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const given = req.headers.get("x-push-cron-secret") ?? "";
      if (!(cronSecret && given === cronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), {
          status: 403,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      const adminSupabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
      const result = await bondMonthPrepare(adminSupabase);
      console.log("[bond_month_prepare]", JSON.stringify(result).slice(0, 2000));
      return new Response(JSON.stringify(result), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    if (body.action === "billing_ensure_plans") {
      // Idempotent: find or create the Razorpay plans for the configured key mode (billing_plans).
      const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const given = req.headers.get("x-push-cron-secret") ?? "";
      if (!(cronSecret && given === cronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), {
          status: 403,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      const cfg = razorpayConfig();
      if (!cfg) {
        return new Response(JSON.stringify({ error: "payments_unavailable" }), {
          status: 503,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      const adminSupabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
      const plans: Record<string, string> = {};
      for (const code of Object.keys(PRO_PLANS) as PlanCode[]) {
        plans[code] = await ensurePlan(adminSupabase, cfg, code);
      }
      return new Response(JSON.stringify({ mode: cfg.mode, plans }), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }
    if (body.action === "push_dispatch") {
      // Called by pg_cron every 5 minutes (shared secret) or manually with the service role.
      const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
      const given = req.headers.get("x-push-cron-secret") ?? "";
      if (!(cronSecret && given === cronSecret) && !isServiceRoleRequest(req, serviceKey)) {
        return new Response(JSON.stringify({ error: "forbidden" }), {
          status: 403,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      const adminSupabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
      if (!body.dry_run) {
        const {error}=await adminSupabase.rpc("expire_push_deliveries",{p_now:new Date().toISOString()});
        if(error) throw error;
      }
      const result = await dispatchDuePush(adminSupabase, Date.now(), pushChartMoments, pushBondMoments, {
        briefLine: pushBriefLine,
        savedEvents: pushSavedEvents,
        verdict: pushVerdict,
        planMoments: pushPlanMoments,
        dryRun: Boolean(body.dry_run),
      });
      if (!body.dry_run) {
        try { await flushPushReadyRequests(adminSupabase); }
        catch (e) { console.warn("[push_dispatch] ready requests failed", e instanceof Error ? e.message : String(e)); }
        try { await flushBondReadyNotifications(adminSupabase); }
        catch (e) { console.warn("[push_dispatch] bond ready requests failed", e instanceof Error ? e.message : String(e)); }
      }
      if (result.considered > 0 || result.suppressed > 0) console.log("[push_dispatch]", JSON.stringify(result));
      return new Response(JSON.stringify(result), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    const supabase = createRequestClient(authHeader);
    const loggingSupabase = createLoggingClient(authHeader);
    const { data: { user }, error: uerr } = await supabase.auth.getUser();
    if (uerr || !user) {
      return new Response(
        JSON.stringify({
          error: "Unauthorized",
          error_code: "unauthenticated",
        }),
        {
          status: 401,
          headers: { ...cors, "Content-Type": "application/json" },
        },
      );
    }
    if (body.action === "ask_stream") {
      // Server-sent events: meta -> delta* -> done (or error).
      return await askStreamResponse(supabase, user, body, loggingSupabase, cors);
    }
    const result = await handleRequest(supabase, user, body, loggingSupabase);
    return new Response(JSON.stringify(result), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const maybe = e as { code?: string; status?: number } | undefined;
    return new Response(
      JSON.stringify({
        error: msg,
        error_code: maybe?.code ?? "internal_error",
      }),
      {
        status: maybe?.status ?? 500,
        headers: { ...cors, "Content-Type": "application/json" },
      },
    );
  }
}


// t148u: one log line per request with the action and its duration (no body, no user data).
Deno.serve(async (req) => {
  const t0 = Date.now();
  let action = req.method;
  if (req.method === "POST") {
    try { const b = await req.clone().json() as Record<string, unknown>; action = String(b?.action ?? "none").slice(0, 40); } catch { action = "unparsed"; }
  }
  const res = await serveRequest(req);
  console.log(JSON.stringify({ t: "req", action, ms: Date.now() - t0, status: res.status }));
  return res;
});
