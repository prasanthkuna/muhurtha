/**
 * MUH-21 Telugu script/wording repair (t200u). The classic daily/weekly text and some v7 lines of a Telugu reading can
 * slip into Tamil or other scripts, English loanwords (ప్లాన్, సపోర్ట్, రిక్వెస్ట్), bookish words or stray joiners.
 * This pass finds only those lines, asks the model to rewrite just them (same meaning, same sentence count), checks the
 * result, and writes the fixed lines back by path. Lines that still fail the check are left untouched and reported.
 * Used as the last step of the new-user pipeline and by the admin action v7_script_repair (one reading at a time).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { call, type Ctx } from "./v7.ts";
import { TE_RULES, TE_TAIL } from "./life_guide.ts";
import { featureOn } from "./features.ts";

/** Display text leaves only; ids, planets, enums and code keys are never touched. */
const SKIP_LEAF = /^(basis|id|icon|hex|date|start_iso|end_iso|now_iso|at|locale|version|window_id|topic_id|planet|k|tense|tone|strength|outcome|md|ad|section|kind|grade|nature|from|to|key|variant|h|star|star_name|on|area_id|topic|moon_sign|lagna|atmakaraka|best|heavy|label_en|name_en|weekday|tara|tag|tags)$/;
const SKIP_PATH = /(^|\.)(basis|facts_used|stats|evidence_ids|topics|top|planets|ids|tara_key|rows_k)(\.|$)/;
const FOREIGN_TE = /[\u0900-\u097F\u0980-\u0DFF\u0E00-\u0FFF\u0D80-\u0DFF]|[\u0B80-\u0BFF]/;
const FOREIGN_RX = /[\u0900-\u0C00\u0C80-\u0DFF]/;
const LOAN_RX = /(మూడ్|ప్లాన్|ఫోకస్|ఆఫీస్|కెరీర్|ఓకే|టెన్షన్|ఫ్రెండ్|లైఫ్|వర్క్|మనీ|లవ్|హెల్త్|ఫ్యామిలీ|బిజీ|సూపర్|స్ట్రెస్|ప్రాజెక్ట్|టాస్క్|బడ్జెట్|డెడ్‌లైన్|రిలాక్స్|ఎనర్జీ|బ్యాలెన్స్|ఛాన్స్|మెసేజ్|బ్రేక్|వీకెండ్|బాస్|టీమ్|మీటింగ్|గోల్|రొటీన్|సపోర్ట్|ప్రెజర్|సీరియస్|కూల్|జోక్|రిక్వెస్ట్|క్యాలెండర్|ఇంటర్వ్యూ|పెండింగ్|ఫోన్‌కాల్|ఈమెయిల్|యాప్)/;
const BOOKISH_RX = /(కలదు|కలరు|అగును|వలెను|చేయుము|యొక్క|మరియు|తద్వారా|గలవారు|అయినప్పటికీ|ఎడల|శ్రద్ధగా|కృతజ్ఞత|పదోన్నతి|ప్రణాళిక|ఖచ్చితమైన|ఆందోళన|అనుకూలమైన)/;
const INFORMAL_RX = /(^|\s)(రా|నువ్వు|నీకు|నీ|రేయ్)(\s|[,.!?]|$)/;
const JOINER_RX = /[\u200c\u200d]/;
const LATIN_WORD = /[A-Za-z]{2,}/;

export function badTelugu(s: string): string[] {
  const r: string[] = [];
  if (FOREIGN_RX.test(s)) r.push("script");
  if (LOAN_RX.test(s)) r.push("loan");
  if (BOOKISH_RX.test(s)) r.push("bookish");
  if (INFORMAL_RX.test(s)) r.push("informal");
  if (JOINER_RX.test(s)) r.push("joiner");
  if (LATIN_WORD.test(s)) r.push("latin");
  if (/।/.test(s)) r.push("danda");
  // a tip that opens with a verb and a comma ("రాయండి, మీ లక్ష్యాలు…") is English word order; Telugu tips end with the verb
  if (/^[\u0C00-\u0C7F]+ండి,\s/.test(s.trim())) r.push("verbfirst");
  return r;
}
const sentenceCount = (t: string) => t.trim().split(/(?<=[.!?])\s+/).filter(Boolean).length;

type Hit = { path: string[]; text: string; why: string[] };
export function findHits(content: unknown): Hit[] {
  const out: Hit[] = [];
  const walk = (v: unknown, path: string[]) => {
    if (typeof v === "string") {
      const leaf = path[path.length - 1] ?? "";
      if (SKIP_LEAF.test(leaf) || SKIP_PATH.test(path.join("."))) return;
      if (!v.trim()) return;
      // Latin-only short strings are codes (ids, planet names); only real English sentences count as leakage.
      if (!/[\u0C00-\u0C7F]/.test(v) && !(LATIN_WORD.test(v) && /\s/.test(v.trim()) && v.length > 15) && !FOREIGN_RX.test(v)) return;
      const why = badTelugu(v);
      if (why.length) out.push({ path, text: v, why });
    } else if (Array.isArray(v)) v.forEach((e, i) => walk(e, [...path, String(i)]));
    else if (v && typeof v === "object") for (const [k, e] of Object.entries(v)) walk(e, [...path, k]);
  };
  walk(content, []);
  return out;
}

const SYS = [
  "You fix a few lines of a Telugu astrology app for a user in Hyderabad. Rewrite ONLY the numbered lines given, keeping the meaning, the facts, any month names with years and the number of sentences (a line with two sentences stays two sentences; a short label stays a short label).",
  TE_RULES,
  "Replace English loanwords with plain Telugu: ప్లాన్ = ఏర్పాటు, సపోర్ట్ = తోడ్పాటు, రిక్వెస్ట్ = విన్నపం, క్యాలెండర్ = తేదీల పట్టిక, ఇంటర్వ్యూ = ఉద్యోగ ముఖాముఖి, EMI = నెలవారీ కిస్తీ, పెండింగ్ = మిగిలిపోయిన, కృతజ్ఞత = ధన్యవాదం. If a line has words from another script (Tamil, Kannada, Latin), translate the whole line into clean Telugu. No digits for house numbers, no scores, no emoji, no semicolons, end every sentence with a full stop.",
  TE_TAIL,
].join("\n");
const SCHEMA = { type: "object", additionalProperties: false, required: ["items"], properties: { items: { type: "array", items: { type: "object", additionalProperties: false, required: ["i", "t"], properties: { i: { type: "integer" }, t: { type: "string" } } } } } };
const BATCH = 30;

export async function repairTeluguReading(admin: SupabaseClient, readingId: string, opts: { dryRun?: boolean } = {}) {
  if (!featureOn("V7_PIPELINE")) return { ok: false, error: "pipeline_off" };
  const { data } = await admin.from("readings").select("id, profile_id, locale, status, content, updated_at").eq("id", readingId).maybeSingle();
  const r = data as { id: string; profile_id: string; locale: string; status: string; content: Record<string, unknown> | null; updated_at: string } | null;
  if (!r || r.status !== "ready" || !r.content) return { ok: false, error: "not_ready" };
  if (r.locale !== "te") return { ok: true, skipped: "not_telugu", fixed: 0, left: 0, cost_usd: 0 };
  const t0 = Date.now();
  const hits = findHits(r.content);
  const ctx: Ctx = { admin, profileId: r.profile_id, readingId: r.id, L: "te", tot: { cost: 0, calls: 0 }, ids: [] };
  const fixes = new Map<number, string>();
  // Stray joiners alone are fixed in code, no model call.
  hits.forEach((h, i) => { if (h.why.length === 1 && h.why[0] === "joiner") fixes.set(i, h.text.replace(/[\u200c\u200d]/g, "")); });
  for (let round = 0; round < 2; round++) {
    const todo = hits.map((h, i) => ({ h, i })).filter((x) => !fixes.has(x.i));
    for (let b = 0; b < todo.length; b += BATCH) {
      const chunk = todo.slice(b, b + BATCH);
      const user = "Lines to fix (JSON: i = number, t = current text). Return every i with the fixed text.\n" + JSON.stringify(chunk.map((x) => ({ i: x.i, t: x.h.text })));
      const o = await call(ctx, SYS, user, "v7_te_repair", SCHEMA, 6000, () => [], "low", true);
      for (const it of ((o.out?.items ?? []) as { i: number; t: string }[])) {
        const src = hits[it.i];
        if (!src || typeof it.t !== "string") continue;
        let t = it.t.replace(/\s+/g, " ").trim().replace(/[\u200c\u200d]/g, "");
        // A label or title written without a final full stop stays that way.
        if (!/[.!?]$/.test(src.text.trim()) && /\.$/.test(t) && sentenceCount(src.text) === 1) t = t.replace(/\.$/, "");
        const ns = sentenceCount(src.text), nt = sentenceCount(t);
        if (!t || badTelugu(t).length || (ns <= 3 && nt !== ns) || t.length > src.text.length * 2.2 + 20) continue;
        fixes.set(it.i, t);
      }
    }
  }
  const left = hits.length - fixes.size;
  const summary = { ok: true, found: hits.length, fixed: fixes.size, left, cost_usd: Number(ctx.tot.cost.toFixed(5)), calls: ctx.tot.calls, ms: Date.now() - t0, left_why: hits.filter((_, i) => !fixes.has(i)).map((h) => `${h.path.join(".").replace(/\.\d+/g, ".#")}:${h.why.join("+")}`).slice(0, 20) };
  if (opts.dryRun || !fixes.size) return { ...summary, dry_run: !!opts.dryRun, preview: opts.dryRun ? hits.map((h, i) => ({ path: h.path.join("."), why: h.why, to: fixes.get(i) ?? null })).slice(0, 12) : undefined };
  let cur = { content: r.content, updated_at: r.updated_at };
  for (let attempt = 0; attempt < 3; attempt++) {
    const next = structuredClone(cur.content) as Record<string, unknown>;
    let applied = 0;
    hits.forEach((h, i) => {
      const fx = fixes.get(i); if (fx == null) return;
      let node: unknown = next;
      for (const k of h.path.slice(0, -1)) node = (node as Record<string, unknown>)?.[k];
      const last = h.path[h.path.length - 1];
      if (node && typeof node === "object" && (node as Record<string, unknown>)[last] === h.text) { (node as Record<string, unknown>)[last] = fx; applied++; }
    });
    const { data: upd } = await admin.from("readings").update({ content: next, updated_at: new Date().toISOString() }).eq("id", r.id).eq("updated_at", cur.updated_at).eq("status", "ready").select("id");
    if ((upd ?? []).length) return { ...summary, saved: true, applied };
    const { data: fresh } = await admin.from("readings").select("content, updated_at, status").eq("id", r.id).maybeSingle();
    const fr = fresh as { content: Record<string, unknown>; updated_at: string; status: string } | null;
    if (!fr || fr.status !== "ready") return { ...summary, ok: false, error: "not_ready_anymore" };
    cur = { content: fr.content, updated_at: fr.updated_at };
  }
  return { ...summary, ok: false, error: "concurrent_update" };
}
