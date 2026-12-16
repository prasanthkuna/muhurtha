/**
 * MUH-16 v7: chart-grounded content for every screen (Decode, Life map, Today, Calendar, Bond),
 * owner-only behind an allowlist. Every model-written line carries basis ids from the chart cards;
 * the validator checks the ids, the plain-language rules (no jargon, no numbers, Telugu script
 * only, no English in Telugu, no bookish words) and repeats inside and across screens. Stored as
 * content.v7 (new key); old content is untouched, so removing the key is a full rollback.
 * MUH-25: the Life map is the guide (life_guide.ts); the old chapter list and sheets are no longer written. Checks run
 * once at the end and are only logged. Telugu: one script guard per call here, one repair pass at the end (v7_repair.ts).
 */
import { composeBook, type Consultation } from "./consultation.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { costUsd, createResponse, readingModel, type ResponseObject } from "./openai_responses.ts";
import type { ReadingLocale, V2Facts } from "./reading_v2.ts";
import { decodeJargon, hasAlien, looksTruncated, wrongScript } from "./reading_v5.ts";
import { NUMBER_RE, stems, TE_BOOKISH, TE_LOANS, TOPICS } from "./decode_v6.ts";
import { EXAMPLES, LANG, PLAIN, TE_FIX_SYS } from "./plain_voice.ts";
import {
  buildCards, type Cards, FORCE, houseBasis, houseFacts, luckyFromChart, moonDays, type Planet, PURPOSE, signatures, whyLine,
} from "./v7_cards.ts";

export const V7_VERSION = "v7.2";
/** Owner-only rollout: profile ids allowed to get v7 content (and see the v7 screens). */
/** v7 writer gate: on for every user (t199u); kill switch V7=off (features.ts). */
import { featureOn } from "./features.ts";
import { chartForReading } from "./life_guide.ts";
import { classicalFacts, type Fact } from "./classical.ts";
import { type RemedyPlan, selectRemedies } from "./remedy_engine.ts";
import { buildSpine, type Spine, spineText } from "./spine.ts";
export const v7Allowed = (profileId: string | null | undefined) => !!profileId && featureOn("V7");

type Line = { text: string; basis: string[]; why?: string[] };
export type Flag = { at: string; reason: string; hit?: string };
export const DECODE_CONTENT_REVISION = "editorial1";
const TOPIC_IDS = TOPICS.map((t) => t.id);
const TOPIC_ANGLE = [
  "personal decisions and responsibility, not symptoms or diagnoses",
  "own saving habits or family obligations, not shared assets or income promises",
  "how they speak up or take initiative; siblings only with specific support",
  "what makes home restful, not work performance or a claim about their mother",
  "choose one supported focus: courtship, study, creativity or caregiving; no fertility claims",
  "a workday, routine or response to friction, not status or recognition",
  "what this person brings to commitments; never infer a partner’s feelings",
  "shared resources or decisions when plans change, not personal saving or public standing",
  "how they use advice or learn; no invented mentors or guarantees of luck",
  "work role or how they contribute; do not recycle a claim about being overlooked",
  "how they engage in groups; no reuse of the Career story or promise of profit",
  "choose one of rest, expenses or distance; no generic health tips or predicted travel",
];
const words = (t: string) => (t ?? "").trim().split(/\s+/).filter(Boolean).length;
const sentences = (t: string) => (t ?? "").trim().split(/(?<=[.!?।])\s+/).filter(Boolean);
const PLANET_EN = /\b(Sun|Moon|Mars|Mercury|Jupiter|Venus|Saturn|Rahu|Ketu|ascendant|nakshatra|lagna|dasha|zodiac|horoscope|planet)s?\b/i;
const PLANET_TE = /(సూర్యుడు|సూర్యుని|చంద్రుడు|చంద్రుని|కుజుడు|అంగారక|బుధుడు|బుధుని|గురుడు|బృహస్పతి|శుక్రుడు|శుక్రుని|శని(?!వారం)|రాహు|కేతు|లగ్న|రాశి|నక్షత్ర|గ్రహ|జాతక|తిథి|దశ(?!ల))/;
const PLANET_HI = /(सूर्य|चंद्र|मंगल(?!वार)|बुध(?!वार)|बृहस्पति|शुक्र(?!वार)|शनि(?!वार)|राहु|केतु|लग्न|राशि|नक्षत्र|ग्रह|कुंडली|दशा)/;
const TE_EXTRA_BOOKISH = /(అసంపూర్ణత|బహిరంగంగా|ప్రణాళిక|సంప్రదించ|తెలియజేయ|కేటాయించ|శ్రద్ధగా|వ్యక్తి(?!గత)|సన్నిహిత|విశ్వాసం|సహనశీల|ఆందోళన|వలయం)/;

// Readability (t143u): two short easy sentences per line, grade-6 English, no semicolons.
const SENT_MAX: Record<ReadingLocale, number> = { en: 14, te: 12, hi: 14 };
const syll = (w: string) => {
  const x = w.toLowerCase().replace(/[^a-z]/g, "");
  if (!x) return 0;
  if (x.length <= 3) return 1;
  const m = x.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "").match(/[aeiouy]{1,2}/g);
  return Math.max(1, m ? m.length : 1);
};
export function fkGrade(t: string): number {
  const ws = (t ?? "").split(/\s+/).filter((w) => /[a-z]/i.test(w));
  const ss = Math.max(1, sentences(t).length);
  if (!ws.length) return 0;
  const sy = ws.reduce((n, w) => n + syll(w), 0);
  return 0.39 * (ws.length / ss) + 11.8 * (sy / ws.length) - 15.59;
}
// Only fully naturalised loans are fine in Telugu (ఫోన్, టైమ్).
const TE_OK_LOANS = /(ఫోన్|టైమ్|టైం)/g;
type Kind = "two" | "one" | "head" | "para";
export function checkLine(out: Flag[], at: string, text: string | undefined, L: ReadingLocale, maxW: number, kind: Kind = "two") {
  const t = String(text ?? "").trim();
  if (!t) { out.push({ at, reason: "missing" }); return; }
  const j = decodeJargon(t, L);
  if (j.length) out.push({ at, reason: "jargon", hit: j.join(",") });
  const pj = (L === "en" ? PLANET_EN : L === "te" ? PLANET_TE : PLANET_HI).exec(t) ?? (L !== "en" ? PLANET_EN.exec(t) : null);
  if (pj) out.push({ at, reason: "jargon", hit: pj[0] });
  if (NUMBER_RE.test(t)) out.push({ at, reason: "number", hit: (t.match(NUMBER_RE) ?? [""])[0] });
  if (L !== "en" && (wrongScript(t, L) || hasAlien(t, L) || /[\u0B80-\u0BFF]/.test(t))) out.push({ at, reason: "wrong_script" });
  if (L === "te" && /[A-Za-z]/.test(t)) out.push({ at, reason: "english_in_telugu", hit: (t.match(/[A-Za-z]+/) ?? [""])[0] });
  const tl = L === "te" ? t.replace(TE_OK_LOANS, "") : t;
  if (L === "te" && TE_LOANS.test(tl)) out.push({ at, reason: "english_in_telugu", hit: (tl.match(TE_LOANS) ?? [""])[0] });
  if (L === "te" && /గురువు|గురుడు|గురు /.test(t)) out.push({ at, reason: "jargon", hit: "గురువు" });
  if (L === "te" && (TE_BOOKISH.test(t) || TE_EXTRA_BOOKISH.test(t))) out.push({ at, reason: "bookish", hit: (t.match(TE_BOOKISH) ?? t.match(TE_EXTRA_BOOKISH) ?? [""])[0] });
  if (L === "te" && (/నువ్వు|నీకు|నీవు|నిన్ను|రేయ్|బేయ్/.test(t) || /(^|\s)రా([\s,.!?]|$)/.test(t))) out.push({ at, reason: "register", hit: "నువ్వు/రా" });
  if (/;/.test(t)) out.push({ at, reason: "semicolon" });
  if (words(t) > Math.ceil(maxW * 1.3)) out.push({ at, reason: "too_long", hit: String(words(t)) });
  if (kind === "head") return;
  if (looksTruncated(t)) out.push({ at, reason: "not_full_sentence" });
  const ss = sentences(t);
  const want = kind === "two" ? [2, 2] : kind === "one" ? [1, 1] : [4, 4];
  if (ss.length < want[0] || ss.length > want[1]) out.push({ at, reason: "sentence_count", hit: String(ss.length) });
  const long = ss.find((x) => words(x) > SENT_MAX[L] + 2);
  if (long) out.push({ at, reason: "long_sentence", hit: String(words(long)) });
  if (L === "en" && words(t) >= 8 && fkGrade(t) > 8) out.push({ at, reason: "hard_words", hit: fkGrade(t).toFixed(1) });
}

// ---------------------------------------------------------------- basis rules
function basisOk(c: Cards, basis: unknown, mustAny?: string[]): boolean {
  const b = (Array.isArray(basis) ? basis : []).map(String).filter((x) => c.ids.has(x));
  if (!b.length || b.length > 4) return false;
  return mustAny?.length ? b.some((x) => mustAny.includes(x)) : true;
}
const lagnaLordOf = (c: Cards) => {
  const m = (c.refs["lagna"] ?? "").match(/lord (\w+)/i);
  return m ? m[1] : null;
};

// ---------------------------------------------------------------- prompts
export const V7_LANG: Record<ReadingLocale, string> = { en: LANG.en, te: LANG.te, hi: LANG.hi };
const TONE_EXAMPLES: Record<ReadingLocale, string> = {
  en: "TONE EXAMPLES (style only, never copy; each is grounded in one chart fact): title 'Old soul, young face'. 'You love deeply and privately. Big public fuss is not your style.' 'People notice your ideas before your title. The credit may come late, but it stays.' 'Work stress slips into your home easily. Draw a clear line at the door.'",
  te: "TONE EXAMPLES (style only, never copy; each is grounded in one chart fact): title 'చిన్న వయసులోనే పెద్దరికం'. 'నచ్చితే లోతుగా, గుట్టుగా ప్రేమిస్తారు. అందరిముందు హడావుడి మీకు నచ్చదు.' 'పదవికన్నా ముందు మీ ఆలోచనకే పేరొస్తుంది. గుర్తింపు ఆలస్యమైనా నిలుస్తుంది.' 'పని ఒత్తిడి ఇంట్లోకి సులువుగా దూరుతుంది. ఇంటికి ఒక గీత గీయండి.'",
  hi: "",
};
function system(L: ReadingLocale, screen: string): string {
  return [
    `You write the ${screen} screen of a personal-insight app built on the reader's own birth chart. Output JSON only, matching the schema.`,
    "RULES:",
    "1. Grounded: every line comes from the chart facts given. `basis` lists one to three fact ids the line is truly based on. Never invent facts or write lines that fit anyone.",
    "2. Real life, no inventions: what THIS person does or feels day to day. Never invent an event, purchase, job, person or past incident.",
    "3. Two full sentences: every text field is exactly two complete sentences, six to fourteen words each, never a fragment. Only titles, headlines, labels, do and avoid items are short phrases. No digits, numbers, ratings or scores.",
    "4. Each line adds a new idea. Do not reuse a key word or image from another line.",
    "5. Kind and practical. No fear, no guarantees, never assume gender, job, marital status or past events.",
    V7_LANG[L],
    PLAIN[L],
    TONE_EXAMPLES[L],
    EXAMPLES[L],
  ].filter(Boolean).join("\n");
}
const S = (d?: string) => ({ type: "string", ...(d ? { description: d } : {}) });
const B = () => ({ type: "array", minItems: 1, maxItems: 3, items: { type: "string" } });
const O = (props: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(props), properties: props });
const lineObj = () => O({ text: S(), basis: B() });

function factsList(c: Cards): string {
  const rows: string[] = [];
  for (const [id, ref] of Object.entries(c.refs)) {
    if (id.startsWith("t:") && !/^t:\w+$/.test(id)) continue;
    let extra = "";
    const p = Object.values(c.planets).find((x) => x.id === id);
    if (p) extra = ` | meaning: ${p.hint}`;
    rows.push(`${id}: ${ref}${extra}`);
  }
  return rows.join("\n");
}

// ---------------------------------------------------------------- parts
export type Ctx = { admin: SupabaseClient | null; profileId: string; readingId: string; L: ReadingLocale; tot: { cost: number; calls: number }; ids: string[] };
// "id"/"src" are code keys: the Telugu script guard must never rewrite them (it turned sub-phase ids into Telugu, so stories went unmatched).
const NO_CLEAN = new Set(["basis", "topic_id", "planet", "house", "variant", "chapter_id", "id", "src", "key"]);
/** Free code-side cleanup: whitespace and stray joiners, a semicolon becomes a sentence break. Never changes words. */
export function cleanText(t: string, L: ReadingLocale): string {
  let x = String(t ?? "").replace(/[\u200c\u200d]/g, "").replace(/\s+/g, " ").trim();
  x = x.replace(/\s*;\s*/g, ". ").replace(/\s+([.,!?।])/g, "$1").replace(/\.{2,}/g, ".").replace(/^[.,\s]+/, "");
  if (L === "en") x = x.replace(/([.!?]\s+)([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());
  return x.trim();
}
function cleanDeep(v: unknown, L: ReadingLocale, key = ""): unknown {
  if (NO_CLEAN.has(key)) return v;
  if (typeof v === "string") return cleanText(v, L);
  if (Array.isArray(v)) return v.map((y) => cleanDeep(y, L, key));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, y]) => [k, cleanDeep(y, L, k)]));
  return v;
}
/** basis arrays may only hold real fact ids: the schema itself lists them (structured output enum). */
function withIdEnum(schema: unknown, ids: string[]): unknown {
  if (Array.isArray(schema)) return schema.map((x) => withIdEnum(x, ids));
  if (!schema || typeof schema !== "object") return schema;
  const o = schema as Record<string, unknown>;
  const props = o.properties as Record<string, unknown> | undefined;
  const out: Record<string, unknown> = { ...o };
  if (props) out.properties = Object.fromEntries(Object.entries(props).map(([k, y]) => [k, k === "basis" && ids.length ? { type: "array", minItems: 1, maxItems: 3, items: { type: "string", enum: ids } } : withIdEnum(y, ids)]));
  if (o.items) out.items = withIdEnum(o.items, ids);
  return out;
}
/** One model call: structured output, code cleanup, and (Telugu) the script guard. A second attempt only when the
 * provider errors or cuts the answer off, never for quality. Checks are not run here (they run once at the end). */
export async function call(ctx: Ctx, sys: string, user: string, name: string, schema: Record<string, unknown>, maxOut: number, effort: "low" | "medium" = "low", opts: { guard?: boolean } = {}): Promise<{ out: Record<string, unknown> | null }> {
  const sch = withIdEnum(schema, ctx.ids) as Record<string, unknown>;
  for (let attempt = 0; attempt < 2; attempt++) {
    const t0 = Date.now();
    let r: ResponseObject | null = null;
    let err = "";
    try {
      r = await createResponse({ system: sys, user, schemaName: name, schema: sch, maxOutputTokens: maxOut, reasoningEffort: effort, background: false, timeoutMs: 150_000, promptCacheKey: `v7:${ctx.L}`, metadata: { reading_id: ctx.readingId, purpose: "v7", part: name } });
    } catch (e) { err = e instanceof Error ? e.message : String(e); }
    const model = r?.model ?? readingModel();
    const cost = costUsd(model, r?.usage ?? null);
    ctx.tot.cost += cost; ctx.tot.calls += 1;
    let out: Record<string, unknown> | null = null;
    if (r?.status === "completed" && r.output_text) { try { out = cleanDeep(JSON.parse(r.output_text), ctx.L) as Record<string, unknown>; } catch { out = null; } }
    if (ctx.admin) {
      await ctx.admin.from("llm_calls").insert({
        job_id: null, profile_id: ctx.profileId, purpose: "reading_shard", provider: "openai", model, response_id: r?.id ?? null, locale: ctx.L,
        status: r?.status ?? "error", input_tokens: r?.usage?.input_tokens ?? 0, cached_tokens: r?.usage?.cached_tokens ?? 0, output_tokens: r?.usage?.output_tokens ?? 0,
        reasoning_tokens: r?.usage?.reasoning_tokens ?? 0, cost_usd: cost, latency_ms: Date.now() - t0, error: err ? err.slice(0, 300) : (out ? null : "no_output"),
        meta: { v7: name, v: V7_VERSION, attempt },
      }).then(() => {}, () => {});
    }
    // English output must be English letters only: one fresh try when an Indic script slips in.
    if (out && ctx.L === "en" && attempt === 0 && /[\u0900-\u0DFF]/.test(JSON.stringify(out))) continue;
    if (out && opts.guard !== false) out = await scriptGuard(ctx, out, name);
    if (out) return { out };
  }
  return { out: null };
}
/** Translate only prose; code-owned ids, dates, and evidence are never model outputs here. */
export async function localizeEditorial<T>(ctx: Ctx, original: T, keys: Set<string>, name: string): Promise<T | null> {
  const result: T = structuredClone(original);
  const lines: { text: string; set: (text: string) => void }[] = [];
  const walk = (o: unknown) => {
    if (!o || typeof o !== "object") return;
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === "string" && v.trim() && keys.has(k)) {
        lines.push({ text: v, set: (value) => { (o as Record<string, unknown>)[k] = value; } });
      } else if (typeof v === "object") walk(v);
    }
  };
  walk(result);
  if (!lines.length) return result;
  const { out } = await call(ctx,
    "Localize each source line into natural, respectful spoken Telugu. Preserve its exact claim, level of certainty, recommendation and example. Do not add a new interpretation, date, claim or suggestion. Return each index exactly once.",
    JSON.stringify(lines.map((x, i) => ({ i, text: x.text }))), name,
    O({ lines: { type: "array", items: O({ i: { type: "integer" }, text: S() }) } }),
    Math.min(14000, Math.max(1800, lines.length * 130)));
  const rendered = out?.lines;
  if (!Array.isArray(rendered) || rendered.length !== lines.length) return null;
  const seen = new Set();
  for (const x of rendered) {
    if (!Number.isInteger(x?.i) || !lines[x.i] || seen.has(x.i) || typeof x.text !== "string" || !x.text.trim() || ALIEN.test(x.text)) return null;
    seen.add(x.i);
    lines[x.i].set(x.text);
  }
  return result;
}

export async function editorialEnglish(admin: SupabaseClient, profileId: string, birthId: string) {
  const { data, error } = await admin.from("readings").select("content")
    .eq("profile_id", profileId).eq("birth_input_id", birthId).eq("locale", "en").eq("status", "ready")
    .order("updated_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return (data?.content?.v7 ?? null) as (Partial<V7> & { life?: Record<string, unknown> }) | null;
}

const ALIEN = /(?![\u0C00-\u0C7F])\p{L}/u;
/** Script guard (te only): a line with letters from another script (Tamil, Latin, Kannada...) is not readable at all,
 * so only those lines get one small "rewrite in Telugu letters" call. Style and readability flags are never re-asked. */
async function scriptGuard(ctx: Ctx, out: Record<string, unknown>, name: string): Promise<Record<string, unknown>> {
  if (ctx.L !== "te" || Deno.env.get("V7_SCRIPT_GUARD") === "off") return out;
  const bad: { set: (t: string) => void; text: string }[] = [];
  const walk = (o: unknown, k = "") => {
    if (NO_CLEAN.has(k) || !o || typeof o !== "object") return;
    for (const [kk, val] of Object.entries(o as Record<string, unknown>)) {
      if (typeof val === "string") { if (!NO_CLEAN.has(kk) && ALIEN.test(val)) bad.push({ text: val, set: (t) => { (o as Record<string, unknown>)[kk] = t; } }); }
      else walk(val, kk);
    }
  };
  walk(out);
  if (!bad.length) return out;
  if (name.startsWith("book_")) {
    // Repair only failed prose. Preserve each paragraph independently and
    // keep the original if the replacement still fails the script check.
    const pending = [...bad];
    await Promise.all(Array.from({ length: Math.min(4, bad.length) }, async () => {
      while (pending.length) {
        const line = pending.shift()!;
        for (let attempt = 0; attempt < 3; attempt++) {
          const { out: corrected } = await call(ctx,
            "Rewrite the supplied passage entirely in Telugu script. Copy its meaning and length. Preserve all Jyotisha names, qualifications and numbers. Use Telugu script exclusively for every word, including loanwords. No other scripts or commentary. Return JSON.",
            JSON.stringify({ passage: line.text, foreign: line.text.match(/(?![\u0C00-\u0C7F])\p{L}/gu) }),
            "book_script", O({ text: S() }), 2400, "low", { guard: false });
          const t = corrected?.text;
          if (typeof t === "string" && t.trim() && !ALIEN.test(t) &&
              t.length >= line.text.length * 0.55 && t.length <= line.text.length * 2 + 15) {
            line.set(t);
            break;
          }
        }
      }
    }));
    return out;
  }
  const t0 = Date.now();
  let r: ResponseObject | null = null;
  try {
    r = await createResponse({
      system: `${TE_FIX_SYS}\nJSON only.`,
      user: bad.map((b, i) => `${i}: ${b.text}`).join("\n"),
      schemaName: "v7_script_fix", schema: { type: "object", additionalProperties: false, required: ["lines"], properties: { lines: { type: "array", items: { type: "object", additionalProperties: false, required: ["i", "text"], properties: { i: { type: "integer" }, text: { type: "string" } } } } } },
      maxOutputTokens: 4000, reasoningEffort: "low", background: false, timeoutMs: 90_000, metadata: { reading_id: ctx.readingId, purpose: "v7", part: `${name}_script` },
    });
  } catch { r = null; }
  const model = r?.model ?? readingModel();
  const cost = costUsd(model, r?.usage ?? null);
  ctx.tot.cost += cost; ctx.tot.calls += 1;
  let fixed = 0;
  try {
    const got = JSON.parse(r?.output_text ?? "{}").lines as { i: number; text: string }[];
    for (const g of got ?? []) { const b = bad[g.i]; const t = cleanText(g.text, ctx.L); if (b && t && !ALIEN.test(t)) { b.set(t); fixed++; } }
  } catch { /* keep original lines; they stay flagged */ }
  if (ctx.admin) {
    await ctx.admin.from("llm_calls").insert({
      job_id: null, profile_id: ctx.profileId, purpose: "reading_shard", provider: "openai", model, response_id: r?.id ?? null, locale: ctx.L,
      status: r?.status ?? "error", input_tokens: r?.usage?.input_tokens ?? 0, cached_tokens: r?.usage?.cached_tokens ?? 0, output_tokens: r?.usage?.output_tokens ?? 0,
      reasoning_tokens: r?.usage?.reasoning_tokens ?? 0, cost_usd: cost, latency_ms: Date.now() - t0, error: null,
      meta: { v7: `${name}_script`, v: V7_VERSION, lines: bad.length, fixed },
    }).then(() => {}, () => {});
  }
  return out;
}
// ---------------------------------------------------------------- repeat ledger
type Claim = { screen: string; at: string; text: string };
function claimsOf(v: Partial<V7>): Claim[] {
  const cl: Claim[] = [];
  const add = (screen: string, at: string, t?: string) => t && cl.push({ screen, at, text: t });
  const d = v.decode;
  if (d) {
    add("decode", "hook", `${d.title?.text ?? ""} ${d.hook?.text ?? ""}`);
    for (const k of ["outer", "inner", "core"] as const) add("decode", k, `${d.sides?.[k]?.headline ?? ""} ${d.sides?.[k]?.text ?? ""}`);
    add("decode", "misread", `${d.misread?.seen_as ?? ""} ${d.misread?.really ?? ""}`);
    (d.forces ?? []).forEach((f) => add("decode", `force.${f.planet}`, f.text));
    add("decode", "gift", d.gift?.text); add("decode", "trap", `${d.trap?.text ?? ""} ${d.trap?.fix ?? ""}`); add("decode", "share", d.share?.text);
    (d.topics ?? []).forEach((t) => add("decode", `topic.${t.topic_id}`, t.text));
  }
  (v.life?.chapters ?? []).forEach((c) => {
    add("life", `chapter.${c.chapter_id}`, `${c.title ?? ""} ${c.text}`);
    if (c.sheet) add("life", `sheet.${c.chapter_id}`, `${c.sheet.story} ${c.sheet.helps.join(" ")} ${c.sheet.pinches.join(" ")} ${c.sheet.try}`);
  });
  (v.life?.moves ?? []).forEach((m, i) => add("life", `move.${i}`, m.text));
  (v.today?.days ?? []).forEach((x) => add("today", `day.${x.house}.${x.variant ?? 0}`, `${x.title} ${x.text}`));
  if (v.today?.weeks?.length) v.today.weeks.forEach((w, i) => add("today", `week.${i}`, w.text)); else add("today", "period", v.today?.period?.text);
  if (v.bond) {
    add("bond", "headline", v.bond.headline?.text); add("bond", "needs", v.bond.needs?.text);
    (v.bond.click ?? []).forEach((x, i) => add("bond", `click.${i}`, x.text)); add("bond", "rub", `${v.bond.rub?.text ?? ""} ${v.bond.rub?.fix ?? ""}`);
  }
  return cl;
}
// Filler stems that carry no idea (a little, new, first, quick, middle, except, small, good...): never counted as repeats.
const V7_SOFT = new Set(["కాస్త", "కొత్త", "మొదట", "త్వరగ", "త్వరప", "మధ్య", "తప్ప", "చిన్న", "మంచి", "అసలు", "నిజంగ", "కొన్ని", "ఎంతో", "నెమ్మ", "మెల్ల", "అందరి", "పెద్ద", "దాని", "దాన్ని", "అది", "ఇది", "share", "useful", "small", "first", "quick", "about", "their", "other", "every", "thing", "people", "little", "start"].map((x) => [...x].slice(0, x.match(/[a-z]/) ? 5 : 4).join("")));
function repeatFlags(v: Partial<V7>, L: ReadingLocale): Flag[] {
  const cl = claimsOf(v).map((c) => ({ ...c, st: new Set(stems(c.text, L).filter((x) => !V7_SOFT.has(x))) }));
  const out: Flag[] = [];
  // Cross-screen: two lines on different screens sharing most of their content words.
  for (let i = 0; i < cl.length; i++) for (let j = i + 1; j < cl.length; j++) {
    const a = cl[i], b = cl[j];
    if (a.screen === b.screen) continue;
    const shared = [...a.st].filter((x) => b.st.has(x)).length;
    const jac = shared / Math.max(1, new Set([...a.st, ...b.st]).size);
    if (shared >= 3 && jac >= 0.4) out.push({ at: `${b.screen}.${b.at}~${a.screen}.${a.at}`, reason: "cross_repeat" });
  }
  // Within Decode: a content stem in more than three sections.
  const where = new Map<string, string[]>();
  const word = new Map<string, string>();
  for (const c of cl.filter((x) => x.screen === "decode")) for (const s of c.st) {
    where.set(s, [...(where.get(s) ?? []), c.at]);
    if (!word.has(s)) { const w = c.text.split(/[\s,.!?;:'"()\-–—‘’“”।]+/).find((x) => x.replace(/[\u200c\u200d]/g, "").toLowerCase().startsWith(s)); if (w) word.set(s, w); }
  }
  for (const [s, secs] of where) {
    const main = secs.filter((x) => !x.startsWith("topic."));
    // Story lines: a word root in three lines is a reused verb/idea; with the twelve area lines, four.
    if (main.length >= 3 || secs.length >= 4) out.push({ at: secs.join("+"), reason: "repeat_heavy", hit: word.get(s) ?? s });
    else if (secs.length === 3) out.push({ at: secs.join("+"), reason: "repeat", hit: word.get(s) ?? s });
  }
  return out;
}
const alreadySaid = (v: Partial<V7>) => claimsOf(v).filter((c) => c.screen === "decode" && !c.at.startsWith("topic.")).slice(0, 10).map((c) => `- ${c.text}`).join("\n");

// ---------------------------------------------------------------- types
export type V7 = {
  version: string; locale: ReadingLocale; at: string;
  book?: Consultation;
  decode: {
    title: Line; hook: Line; sides: Record<"outer" | "inner" | "core", { headline: string; text: string; basis: string[]; why?: string[] }>;
    misread: { seen_as: string; really: string; basis: string[]; why?: string[] };
    forces: { planet: Planet; name: string; icon: string; text: string; basis: string[]; topic_id: string; why?: string[] }[];
    gift: Line; trap: { text: string; fix: string; basis: string[]; why?: string[] }; share: Line;
    topics: { topic_id: string; name: string; text: string; basis: string[]; why?: string[] }[]; top: string[];
    lucky: ReturnType<typeof luckyFromChart>;
    balance?: RemedyPlan;
    evidence?: { id: string; kind: string; tradition: string; version: string; precision: string; assumptions: string[]; rarity: number | null; text: string }[];
    precision?: { lagna_known: boolean; birth_state: string | null; label: string | null } | null;
  };
  life: {
    chapters: { chapter_id: number; title?: string; text: string; basis: string[]; why?: string[]; tense?: string; kind?: string; age_from?: number; age_to?: number; start_iso?: string; end_iso?: string; md?: string; ad?: string; topics?: string[]; sheet?: Sheet }[];
    moves: { topic_id: string; name: string; text: string; basis: string[]; why?: string[] }[]; current_chapter_id: number | null;
    stages?: { key: string; label: string; age_from: number; age_to: number; chapter_ids: number[] }[];
  };
  today: { days: { house: number; variant?: number; title: string; text: string; do: string[]; avoid: string; basis: string[]; why?: string[] }[]; period: Line; weeks?: Line[] };
  calendar: { days: { date: string; house: number; from_moon: number }[]; purposes: Record<number, { icon: string; label: string }>; months: { key: string; text: string; runs?: { house: number; from: number; to: number }[] }[] };
  bond: { headline: Line; needs: Line; click: { label: string; text: string; basis: string[]; why?: string[] }[]; rub: { label: string; text: string; fix: string; basis: string[]; why?: string[] } };
  stats: Record<string, { lines: number; grounded: number; share: number }> & { flags?: string[]; cost_usd?: number };
  spine?: Spine;
  decode_revision?: string;
};

// ---------------------------------------------------------------- screen builders
function decodeUser(c: Cards, sig: ReturnType<typeof signatures>, f: V2Facts, deep: Fact[] = []) {
  const ll = lagnaLordOf(c);
  const arch = ((f.natal as Record<string, unknown>)?.archetype ?? null) as Record<string, string> | null;
  return [
    "TASK: write the Decode story (who they are) as JSON.",
    "- title (2-4 words): a warm, playful nickname for a PERSON, the way a close friend would tag them, from the STRONGEST signature (never from the minor note). It must describe a kind of person, written in the reading's language (only when the reading is Telugu: gender-neutral, usually ending in a person word like మనిషి or మనసు, pattern '<habit> మనిషి'. In English: plain English words such as 'Quiet planner'). Never an object, wall, tree, animal, machine or place metaphor. title.basis = that signature's ids.",
    "- hook: one possible pattern and one ordinary scene, not a compliment or a claim about an event that happened. Do not use the misread contrast here.",
    `- sides.outer: describe first impression without a status or recognition claim; basis must include one of: lagna${ll ? `, p:${ll.toLowerCase()}` : ""}, or a planet in house 1. headline 2-4 words, text two short sentences.`,
    "- sides.inner: their mind and feelings; basis must include p:moon (or a Moon combination / d9:moon). headline 2-4 words, text two short sentences.",
    "- sides.core: what drives them deep down, from a top signature NOT used by outer/inner. headline 2-4 words, text two short sentences.",
    "- misread owns any contrast about recognition or being underestimated. seen_as (two sentences: 'You come across as…' / Telugu '…లా కనిపిస్తారు') and really (two sentences): the surprising truth, a new angle.",
    "- forces: two short sentences for EACH signature planet listed below, in that order: a habit or reaction showing how that force works for them. The life area only says WHERE it shows. Everyday situations are fine, invented events are not. basis must include that planet's p: id.",
    "- gift (two short sentences): a strength not yet said. trap (two short sentences): its shadow, not yet said; fix: two sentences, a doable fix that starts with a verb.",
    "- share (two short sentences): first person ('I …'), a self-aware, witty one-liner about one of their own habits that makes full sense to a stranger reading it alone (no story, no 'and then something comes along'). Postable as-is.",
    "- VERBS: never use the same verb or word root in two different lines (e.g. if one line says stand firm / నిలబెట్టు, no other line may); vary the vocabulary across all lines.",
    "",
    "SIGNATURES (strongest first; each with its ids):",
    ...sig.map((s, i) => `${i + 1}. ${s.planet} [ids: ${s.basis.join(", ")}] ${s.facts.join(" ")}`),
    arch ? `MINOR NOTE (birth-star style, use at most as colour, never for the title): ${arch.core}; ${arch.strength}.` : "",
    "",
    "FACTS (id: fact):", factsList(c),
    ...(deep.length ? ["", "DEEPER SIGNALS (classical read; rare for other people, so these make the lines unmistakable; never quote their wording or name any technique; turn each into a plain everyday observation):",
      ...deep.map((x) => `- [id: ${x.id}] [${x.kind}] ${x.en}`),
      "USE THEM: misread (seen_as and really) must be built on a [jaimini] signal when one is given (the gap between how people see them and who they are). gift and trap must use a [jaimini] or [avastha] signal about their core talent. One force line may carry an [avastha] texture. Keep the basis ids from FACTS as usual, and when a line is built on a deeper signal ALSO put its cl: id in that line's basis (max 3 ids in total)."] : []),
  ].join("\n");
}
const DECODE_SCHEMA = (sig: string[]) => O({
  title: lineObj(), hook: lineObj(),
  sides: O({ outer: O({ headline: S(), text: S(), basis: B() }), inner: O({ headline: S(), text: S(), basis: B() }), core: O({ headline: S(), text: S(), basis: B() }) }),
  misread: O({ seen_as: S(), really: S(), basis: B() }),
  forces: { type: "array", minItems: sig.length, maxItems: sig.length, items: O({ planet: { type: "string", enum: sig }, text: S(), basis: B() }) },
  gift: lineObj(), trap: O({ text: S(), fix: S(), basis: B() }), share: lineObj(),
});
function decodeFlags(c: Cards, x: Record<string, unknown>, L: ReadingLocale, sig: string[]): Flag[] {
  const d = x as unknown as V7["decode"] & { forces: { planet: string; text: string; basis: string[] }[] };
  const out: Flag[] = [];
  const ll = lagnaLordOf(c);
  checkLine(out, "title", d.title?.text, L, 4, "head"); if (!basisOk(c, d.title?.basis)) out.push({ at: "title", reason: "basis" });
  checkLine(out, "hook", d.hook?.text, L, 24); if (!basisOk(c, d.hook?.basis)) out.push({ at: "hook", reason: "basis" });
  const outerIds = ["lagna", ...(ll ? [`p:${ll.toLowerCase()}`] : []), ...c.houses[0].occupants.map((p) => `p:${p.toLowerCase()}`)];
  const innerIds = [...c.ids].filter((i) => /moon/.test(i) || i === "y:gajakesari");
  for (const k of ["outer", "inner", "core"] as const) {
    checkLine(out, `${k}.headline`, d.sides?.[k]?.headline, L, 4, "head"); checkLine(out, `${k}.text`, d.sides?.[k]?.text, L, 24);
    if (!basisOk(c, d.sides?.[k]?.basis, k === "outer" ? outerIds : k === "inner" ? innerIds : undefined)) out.push({ at: k, reason: "basis" });
  }
  checkLine(out, "misread.seen_as", d.misread?.seen_as, L, 24); checkLine(out, "misread.really", d.misread?.really, L, 24);
  if (!basisOk(c, d.misread?.basis)) out.push({ at: "misread", reason: "basis" });
  const fp: string[] = (d.forces ?? []).map((f) => String(f.planet));
  if (sig.some((p) => !fp.includes(p))) out.push({ at: "forces", reason: "count" });
  for (const f of d.forces ?? []) { checkLine(out, `force.${f.planet}`, f.text, L, 24); if (!basisOk(c, f.basis, [`p:${String(f.planet).toLowerCase()}`])) out.push({ at: `force.${f.planet}`, reason: "basis" }); }
  checkLine(out, "gift", d.gift?.text, L, 24); if (!basisOk(c, d.gift?.basis)) out.push({ at: "gift", reason: "basis" });
  checkLine(out, "trap", d.trap?.text, L, 24); checkLine(out, "trap.fix", d.trap?.fix, L, 24); if (!basisOk(c, d.trap?.basis)) out.push({ at: "trap", reason: "basis" });
  checkLine(out, "share", d.share?.text, L, 22); if (!basisOk(c, d.share?.basis)) out.push({ at: "share", reason: "basis" });
  return out;
}

function topicsUser(c: Cards, said: string) {
  return [
    "TASK: twelve life topics as JSON, one per topic_id in this order. text: two short, easy sentences on how this person behaves in THAT area, built from that area's own facts (who sits there, where its ruler sits and how strong, who watches it). basis must include at least one of that topic's ids.",
    ...TOPICS.map((t) => `- ${t.id} (${t.en}) [ids: ${houseBasis(c, t.house).join(", ")}]: ${houseFacts(c, t.house)}. This section alone owns this angle: ${TOPIC_ANGLE[t.house - 1]}.`),
    "Do not paraphrase the same observation elsewhere. For each category, give one concrete everyday situation framed as a possibility and one distinct implication. If evidence is weak, explain the narrower aspect, never fill space with a generic tip.",
    "", "ALREADY SAID ON DECODE (do not repeat these ideas or words):", said,
  ].join("\n");
}
const TOPICS_SCHEMA = O({ topics: { type: "array", minItems: 12, maxItems: 12, items: O({ topic_id: { type: "string", enum: TOPIC_IDS }, text: S(), basis: B() }) } });
function topicsFlags(c: Cards, x: Record<string, unknown>, L: ReadingLocale): Flag[] {
  const ts = (x.topics ?? []) as { topic_id: string; text: string; basis: string[] }[];
  const out: Flag[] = [];
  for (const id of TOPIC_IDS) if (!ts.some((t) => t.topic_id === id)) out.push({ at: `topic.${id}`, reason: "missing" });
  for (const t of ts) {
    const h = TOPICS.find((x) => x.id === t.topic_id)?.house ?? 0;
    checkLine(out, `topic.${t.topic_id}`, t.text, L, 24);
    if (!h || !basisOk(c, t.basis, houseBasis(c, h))) out.push({ at: `topic.${t.topic_id}`, reason: "basis" });
  }
  return out;
}

type Sheet = { story: string; helps: string[]; pinches: string[]; try: string; basis: string[]; why?: string[] };

function todayUser(c: Cards, said: string) {
  return [
    "TASK: a Today library as JSON. For EACH of the twelve life areas (house 1-12) write TWO cards (variant 0 and variant 1): what a day feels like when today's mood falls on that area for THIS person, shaped by that area's facts (who sits there, its ruler). Variant 1 is shown when the same area comes again the next day, so it must take a different angle with different actions and words.",
    "Fields: title (2-4 words), text (exactly two short, easy sentences: the feel of the day, then a practical nudge), do (exactly two short verb-first phrases, 2-8 words each), avoid (a short phrase, 6 words max). basis must include tm:hN for that house (plus the area's facts).",
    "Then weeks: exactly four lines for the current life stretch, one per week of the month, each two short, easy sentences with a different small focus for that week. basis must include the current period ids.",
    ...Array.from({ length: 12 }, (_, i) => `- house ${i + 1} (${TOPICS[i].en}) [ids: tm:h${i + 1}, ${houseBasis(c, i + 1).join(", ")}]: ${houseFacts(c, i + 1)}`),
    `CURRENT PERIOD ids: ${[c.time.md_id, c.time.ad_id].filter(Boolean).join(", ")}; main ${c.time.md}, sub ${c.time.ad}. Sub-force facts: ${c.time.ad ? c.planets[c.time.ad]?.hint ?? "" : ""}`,
    "", "ALREADY SAID ON OTHER SCREENS (do not repeat):", said,
  ].join("\n");
}
const TODAY_SCHEMA = O({
  days: { type: "array", minItems: 24, maxItems: 24, items: O({ house: { type: "integer" }, variant: { type: "integer", enum: [0, 1] }, title: S(), text: S(), do: { type: "array", minItems: 2, maxItems: 2, items: S() }, avoid: S(), basis: B() }) },
  weeks: { type: "array", minItems: 4, maxItems: 4, items: lineObj() },
});
function todayFlags(c: Cards, x: Record<string, unknown>, L: ReadingLocale): Flag[] {
  const out: Flag[] = [];
  const ds = (x.days ?? []) as { house: number; variant?: number; title: string; text: string; do: string[]; avoid: string; basis: string[] }[];
  for (let h = 1; h <= 12; h++) for (const vv of [0, 1]) {
    const d = ds.find((y) => y.house === h && (y.variant ?? 0) === vv);
    const k = `day.${h}.${vv}`;
    if (!d) { out.push({ at: k, reason: "missing" }); continue; }
    checkLine(out, `${k}.title`, d.title, L, 4, "head"); checkLine(out, `${k}.text`, d.text, L, 24);
    (d.do ?? []).forEach((t, i) => checkLine(out, `${k}.do.${i}`, t, L, 8, "head")); checkLine(out, `${k}.avoid`, d.avoid, L, 6, "head");
    if (!basisOk(c, d.basis, [`tm:h${h}`])) out.push({ at: k, reason: "basis" });
  }
  const ws = (x.weeks ?? []) as Line[];
  if (ws.length !== 4) out.push({ at: "weeks", reason: "count" });
  ws.forEach((w, i) => {
    checkLine(out, `week.${i}`, w?.text, L, 24);
    if (!basisOk(c, w?.basis, [c.time.md_id, c.time.ad_id].filter(Boolean) as string[])) out.push({ at: `week.${i}`, reason: "basis" });
  });
  return out;
}

const BOND_IDS = (c: Cards) => [...c.ids].filter((i) => ["h5", "h7", "p:venus", "p:moon", "p:mars", "h4", "h8"].includes(i) || /^a:\w+>(5|7)$/.test(i) || /^c:.*(venus|moon|mars)/.test(i));
function bondUser(c: Cards, said: string) {
  return [
    "Interpret close relationships using only this person's chart. No assumptions about their relationship status or anyone else's personality.",
    "- headline: the central tension in how the reader gives and receives affection. Keep it brief.",
    "- needs: explain one emotional need with a chart reason and a conditional example.",
    "- click: exactly two distinct examples of how connection can develop, one about communication and one about shared responsibilities. Give each a short label.",
    "- rub: give a short label and describe a misunderstanding. In fix, write a line the reader could actually say to repair it.",
    `Every item has basis from these ids: ${BOND_IDS(c).join(", ")}.`,
    `FACTS: love area: ${houseFacts(c, 5)} Partnership area: ${houseFacts(c, 7)} Home area: ${houseFacts(c, 4)}`,
    `Planet notes: ${["Venus", "Moon", "Mars"].map((p) => c.planets[p] ? `${p}: house ${c.planets[p].house}${c.planets[p].dignity ? `, ${c.planets[p].dignity}` : ""} (${c.planets[p].hint})` : "").join("; ")}`,
    "", "ALREADY SAID ON OTHER SCREENS (do not repeat):", said,
  ].join("\n");
}
const BOND_SCHEMA = O({ headline: lineObj(), needs: lineObj(), click: { type: "array", minItems: 2, maxItems: 2, items: O({ label: S(), text: S(), basis: B() }) }, rub: O({ label: S(), text: S(), fix: S(), basis: B() }) });
function bondFlags(c: Cards, x: Record<string, unknown>, L: ReadingLocale): Flag[] {
  const out: Flag[] = [];
  const ids = BOND_IDS(c);
  const b = x as unknown as V7["bond"];
  checkLine(out, "bond.headline", b.headline?.text, L, 24); if (!basisOk(c, b.headline?.basis, ids)) out.push({ at: "bond.headline", reason: "basis" });
  checkLine(out, "bond.needs", b.needs?.text, L, 24); if (!basisOk(c, b.needs?.basis, ids)) out.push({ at: "bond.needs", reason: "basis" });
  (b.click ?? []).forEach((k, i) => { checkLine(out, `bond.click.${i}.label`, k.label, L, 3, "head"); checkLine(out, `bond.click.${i}`, k.text, L, 24); if (!basisOk(c, k.basis, ids)) out.push({ at: `bond.click.${i}`, reason: "basis" }); });
  checkLine(out, "bond.rub.label", b.rub?.label, L, 3, "head"); checkLine(out, "bond.rub", b.rub?.text, L, 24); checkLine(out, "bond.rub.fix", b.rub?.fix, L, 8, "head");
  if (!basisOk(c, b.rub?.basis, ids)) out.push({ at: "bond.rub", reason: "basis" });
  return out;
}

// ---------------------------------------------------------------- deterministic parts
function monthLines(days: V7["calendar"]["days"], L: ReadingLocale): V7["calendar"]["months"] {
  const byMonth = new Map<string, V7["calendar"]["days"]>();
  for (const d of days) byMonth.set(d.date.slice(0, 7), [...(byMonth.get(d.date.slice(0, 7)) ?? []), d]);
  const out: V7["calendar"]["months"] = [];
  for (const [key, ds] of byMonth) {
    // Contiguous runs only (the Moon comes back to the same place about every 27 days).
    const runs: { house: number; from: number; to: number }[] = [];
    for (const h of [1, 10, 11, 12]) {
      const xs = ds.filter((d) => d.house === h).map((d) => Number(d.date.slice(8)));
      for (const x of xs) { const r = runs[runs.length - 1]; if (r && r.house === h && x === r.to + 1) r.to = x; else runs.push({ house: h, from: x, to: x }); }
    }
    const text = [1, 10, 11, 12].map((h) => [h, runs.filter((r) => r.house === h).map((r) => (r.to > r.from ? `${r.from}–${r.to}` : `${r.from}`)).join(", ")] as const)
      .filter(([, sp]) => sp).map(([h, sp]) => `${PURPOSE[h][L]}: ${sp}`).join(" · ");
    out.push({ key, text, runs });
  }
  return out;
}

/** Share of lines whose basis ids check out, per screen (from the flags computed once at the end). */
function groundingStats(v: Partial<V7>, by: Record<string, Flag[]>) {
  const st: V7["stats"] = { ...(v.stats ?? {}) } as V7["stats"];
  const total: Record<string, number> = {
    decode: v.decode ? 9 + v.decode.forces.length : 0, topics: 12,
    today: (v.today?.days?.length ?? 0) + (v.today?.weeks?.length ?? 0), bond: 5,
  };
  for (const [name, fl] of Object.entries(by)) {
    const n = total[name] ?? 0, bad = new Set(fl.filter((x) => x.reason === "basis").map((x) => x.at)).size;
    st[name] = { lines: n, grounded: n - bad, share: n ? Math.round(((n - bad) / n) * 1000) / 10 : 0 };
  }
  if (v.calendar) st.calendar = { lines: v.calendar.days.length + v.calendar.months.length, grounded: v.calendar.days.length + v.calendar.months.length, share: 100 };
  return st;
}

function withWhy<T extends { basis: string[] }>(x: T, c: Cards, L: ReadingLocale): T & { why: string[] } {
  // Vary the why wording per card so the same chart fact does not read the same everywhere.
  const r = x as unknown as Record<string, unknown>;
  const salt = String(r.text ?? r.title ?? r.label ?? r.name ?? "");
  // Audit P1: typed classical facts are valid sources, their link is persisted in basis and explained in why.
  const cl = (c as unknown as { cl?: Map<string, Fact> }).cl;
  const why = (b: string) => b.startsWith("cl:") ? (cl?.get(b) ? (L === "te" ? cl.get(b)!.te : (L as string) === "hi" ? (cl.get(b)!.hi ?? null) : cl.get(b)!.en) : null) : whyLine(b, c, L, salt);
  return { ...x, basis: x.basis.filter((b) => c.ids.has(b)), why: [...new Set(x.basis.map(why).filter(Boolean) as string[])].slice(0, 3) };
}

export type V7Screen = "decode" | "today" | "bond" | "calendar";
export type V7Row = { id: string; profile_id: string; locale: ReadingLocale; status: string; content: Record<string, unknown> | null; facts: V2Facts | null; updated_at: string };
/** `row` (test only): an in-memory reading for a synthetic chart; never saved, nothing logged to llm_calls. */
export async function writeV7(admin: SupabaseClient | null, readingId: string, opts: { dryRun?: boolean; screens?: V7Screen[]; today?: string; row?: V7Row; pairedEnglish?: boolean; queuedProToday?: boolean } = {}) {
  let r: V7Row | null = opts.row ?? null;
  if (!r) { const { data } = await admin!.from("readings").select("id, profile_id, locale, status, content, facts, updated_at").eq("id", readingId).maybeSingle(); r = data as V7Row | null; }
  if (!r || r.status !== "ready" || !r.content || !r.facts?.chart) return { ok: false, error: "not_ready_or_no_chart" };
  if (!opts.row && !v7Allowed(r.profile_id)) return { ok: false, error: "v7_off" };
  if (r.facts.is_child) return { ok: false, error: "child_chart" };
  const L = r.locale, f = r.facts, c = buildCards(f);
  const sig = signatures(c, 6);
  const sigP = sig.map((s) => s.planet);
  const screens = new Set<V7Screen>(opts.screens?.length ? opts.screens : ["decode", "today", "bond", "calendar"]);
  const prev = (r.content.v7 ?? {}) as Partial<V7>;
  const v: Partial<V7> = { ...prev, version: V7_VERSION, locale: L, at: new Date().toISOString() };
  const ctx: Ctx = { admin: opts.row ? null : admin, profileId: r.profile_id, readingId: r.id, L, tot: { cost: 0, calls: 0 }, ids: [...c.ids] };
  const timings: Record<string, number> = {};
  const timed = async <T>(k: string, fn: () => Promise<T>): Promise<T> => { const t0 = Date.now(); try { return await fn(); } finally { timings[k] = Date.now() - t0; } };
  const missing: string[] = [];
  const topicName = (id: string) => TOPICS.find((t) => t.id === id)?.[L] ?? id;

  // V2 One Brain: one real chart + one shared Spine for every screen written in this call.
  let vc: Awaited<ReturnType<typeof chartForReading>> = null, spine: Spine | null = null;
  try {
    const { data: bi } = admin ? await admin.from("readings").select("birth_input_id").eq("id", r.id).maybeSingle() : { data: null };
    const bid = (bi as { birth_input_id?: string } | null)?.birth_input_id;
    vc = admin && bid ? await chartForReading(admin, bid) : null;
    if (vc) { spine = buildSpine(vc, Date.now()); v.spine = spine; }
  } catch (e) { console.log("[v7] spine skipped", String(e).slice(0, 120)); }
  const tDec = Date.now();
  if (screens.has("decode") && vc?.exact && vc.resolution?.state !== "conflict" &&
      (L === "en" || L === "te") && (f.age ?? 0) >= 18) {
    const book = await composeBook(vc, L, async (name, system, payload, schema, limit) =>
      (await call({ ...ctx, ids: [] }, system, payload, name, schema, limit, "low", { guard: name !== "book_outline" })).out
    );
    if (!book) return { ok: false, error: "consultation_validation", cost_usd: ctx.tot.cost, calls: ctx.tot.calls };
    v.book = book;
    v.decode_revision = book.version;
    delete v.decode;
  } else if (screens.has("decode")) {
    if (!vc && v.book) return { ok: false, error: "chart_unavailable" };
    delete v.book;
    let localizeFrom: V7["decode"] | undefined;
    if (opts.pairedEnglish && admin && L === "te") {
      const { data, error } = await admin.from("readings").select("birth_input_id").eq("id", readingId).maybeSingle();
      if (error || !data?.birth_input_id) return { ok: false, error: "editorial_birth_missing" };
      const en = await editorialEnglish(admin, r.profile_id, data.birth_input_id);
      if (en?.decode_revision !== DECODE_CONTENT_REVISION || !en.decode) return { ok: false, error: "editorial_english_pending" };
      localizeFrom = en.decode;
    }
    // V2: classical signal layer + remedy engine from the real chart (pure code, never model-chosen).
    let deep: Fact[] = [], balance: RemedyPlan | undefined;
    if (vc) { const now = Date.now(); deep = classicalFacts(vc, now).filter((x) => x.hero).slice(0, 8); balance = selectRemedies(vc, now, L === "hi" ? "hi" : L === "te" ? "te" : "en"); }
    for (const x of deep) { c.ids.add(x.id); ctx.ids.push(x.id); }
    (c as unknown as { cl?: Map<string, Fact> }).cl = new Map(deep.map((x) => [x.id, x]));
    const localized = localizeFrom ? await localizeEditorial(ctx, localizeFrom, new Set(["text", "headline", "seen_as", "really", "fix"]), "editorial_decode_te") : null;
    if (localizeFrom && !localized) return { ok: false, error: "editorial_decode_translation" };
    const p1 = localized ? { out: localized as unknown as Record<string, unknown> } : await call(ctx, system(L, "Decode (who you are)"), decodeUser(c, sig, f, deep) + spineText(spine), "v7_decode", DECODE_SCHEMA(sigP), 16000);
    if (!p1.out) return { ok: false, error: "decode_failed", cost_usd: ctx.tot.cost, calls: ctx.tot.calls };
    const d = p1.out as unknown as V7["decode"] & { forces: { planet: Planet; text: string; basis: string[] }[] };
    const said = [d.title.text, d.hook.text, d.sides.outer.text, d.sides.inner.text, d.sides.core.text, d.misread.really, ...d.forces.map((x) => x.text), d.gift.text, d.trap.text].map((t) => `- ${t}`).join("\n");
    const p2 = localized ? { out: { topics: localized.topics } } : await call(ctx, system(L, "Decode life topics"), topicsUser(c, said) + spineText(spine), "v7_topics", TOPICS_SCHEMA, 5000);
    if (!p2.out) return { ok: false, error: "topics_failed", cost_usd: ctx.tot.cost, calls: ctx.tot.calls };
    const blocked = [...decodeFlags(c, p1.out, L, sigP), ...topicsFlags(c, p2.out, L)].filter((f) => ["basis", "missing", "wrong_script"].includes(f.reason));
    if (blocked.length) return { ok: false, error: "decode_grounding:" + blocked.slice(0, 5).map((f) => f.at + ":" + f.reason).join(","), cost_usd: ctx.tot.cost, calls: ctx.tot.calls };
    const ts = (p2.out.topics as { topic_id: string; text: string; basis: string[] }[]).sort((a, b) => TOPIC_IDS.indexOf(a.topic_id) - TOPIC_IDS.indexOf(b.topic_id));
    // Topics a signature force lives in open first (top 4), then the rest.
    const seat = (p: Planet) => TOPICS.find((t) => t.house === c.planets[p]?.house)?.id ?? "self";
    const top = [...new Set([...sigP.map(seat), ...TOPIC_IDS])].slice(0, 12);
    v.decode_revision = DECODE_CONTENT_REVISION;
    v.decode = {
      title: withWhy(d.title, c, L), hook: withWhy(d.hook, c, L),
      sides: { outer: withWhy(d.sides.outer, c, L), inner: withWhy(d.sides.inner, c, L), core: withWhy(d.sides.core, c, L) },
      misread: withWhy(d.misread, c, L),
      forces: sigP.map((p) => {
        const x = d.forces.find((y) => y.planet === p) ?? { planet: p, text: "", basis: [`p:${p.toLowerCase()}`] };
        return withWhy({ planet: p, name: FORCE[p][L], icon: FORCE[p].icon, text: x.text, basis: x.basis, topic_id: seat(p) }, c, L);
      }),
      gift: withWhy(d.gift, c, L), trap: withWhy(d.trap, c, L), share: withWhy(d.share, c, L),
      topics: ts.map((t) => withWhy({ topic_id: t.topic_id, name: topicName(t.topic_id), text: t.text, basis: t.basis }, c, L)), top,
      lucky: luckyFromChart(c, L),
      ...(balance ? { balance } : {}),
      // Audit P1: the typed classical facts behind cl: ids in any basis (tradition, version, precision, assumptions).
      ...(deep.length ? { evidence: deep.map((x) => ({ id: x.id, kind: x.kind, tradition: x.tradition, version: x.version, precision: x.precision, assumptions: x.assumptions, rarity: x.rarity, text: L === "te" ? x.te : x.en })) } : {}),
      precision: vc ? { lagna_known: vc.exact, birth_state: vc.resolution?.state ?? null, label: vc.exact ? null : "moon_based" } : null,
    };
  }
  const prior = v.book?.chapters.map(ch => ch.id === "relationship"
    ? [ch.title, ...ch.paragraphs].join("\n") : ch.title).join("\n") || alreadySaid({ decode: v.decode });
  timings.decode = Date.now() - tDec;
  const runToday = async () => { if (screens.has("today") && !(opts.queuedProToday && v.book && featureOn("SCREENS_PRO"))) await timed("today", async () => {
    const p = await call(ctx, system(L, "Today"), todayUser(c, prior) + spineText(spine), "v7_today", TODAY_SCHEMA, 8000);
    if (p.out) {
      const weeks = (p.out.weeks as Line[]).map((x) => withWhy(x, c, L));
      v.today = { days: (p.out.days as V7["today"]["days"]).sort((a, b) => a.house - b.house || (a.variant ?? 0) - (b.variant ?? 0)).map((x) => withWhy(x, c, L)), period: weeks[0], weeks };
    } else missing.push("today");
  }); };
  const runBond = async () => { if (screens.has("bond")) await timed("bond", async () => {
    const bondVoice = [
      "Return a grounded Jyotisha relationship reading as JSON. Use one to three supplied fact IDs per basis. Connect the symbolism to a recognizable moment. No predictions, diagnoses or stereotypes.",
      L === "te" ? "సహజమైన తెలుగులో, మీరు అని సంబోధిస్తూ రాయండి. సంభాషణ రోజువారీ మాటల్లా ఉండాలి. తెలుగు లిపినే వాడండి." : L === "hi" ? V7_LANG.hi : "Write natural English in Latin script.",
    ].join("\n");
    const p = await call({ ...ctx, ids: BOND_IDS(c) }, bondVoice, bondUser(c, prior) + spineText(spine), "v7_bond", BOND_SCHEMA, 5000);
    if (p.out) {
      const b = p.out as unknown as V7["bond"];
      v.bond = { headline: withWhy(b.headline, c, L), needs: withWhy(b.needs, c, L), click: b.click.map((x) => withWhy(x, c, L)), rub: withWhy(b.rub, c, L) };
    } else missing.push("bond");
  }); };
  await Promise.all([runToday(), runBond()]);
  if (screens.has("calendar") || !v.calendar) {
    const start = opts.today ?? new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
    const days = moonDays(c, start.slice(0, 8) + "01", 120);
    v.calendar = { days, purposes: Object.fromEntries(Object.entries(PURPOSE).map(([h, p]) => [h, { icon: p.icon, label: p[L] }])) as never, months: monthLines(days, L) };
  }
  // Checks run once, here, on what was written this run (logged in stats, never rewritten).
  const by: Record<string, Flag[]> = {};
  if (screens.has("decode") && v.decode) { by.decode = decodeFlags(c, v.decode as never, L, sigP); by.topics = topicsFlags(c, { topics: v.decode.topics }, L); }
  if (screens.has("today") && v.today) by.today = todayFlags(c, v.today as never, L);
  if (screens.has("bond") && v.bond) by.bond = bondFlags(c, v.bond as never, L);
  const finalFlags: Flag[] = [...repeatFlags(v, L), ...missing.map((m) => ({ at: m, reason: "missing" }))];
  for (const [name, fl] of Object.entries(by)) finalFlags.push(...fl.map((x) => ({ ...x, at: x.at.startsWith(name) ? x.at : `${name}:${x.at}` })));
  v.stats = { ...groundingStats(v, by), flags: finalFlags.map((x) => `${x.at}:${x.reason}${x.hit ? `(${x.hit})` : ""}`), cost_usd: Number(ctx.tot.cost.toFixed(5)) } as V7["stats"];
  const byReason: Record<string, number> = {};
  for (const x of finalFlags) byReason[x.reason] = (byReason[x.reason] ?? 0) + 1;
  const res = { timings, logged_flags: finalFlags.length, by_reason: byReason, cost_usd: Number(ctx.tot.cost.toFixed(5)), calls: ctx.tot.calls, signatures: sig.map((s) => `${s.planet}:${s.score}`), stats: v.stats };
  if (missing.length && !opts.dryRun && admin) return { ok: false, error: "missing_" + missing.join("_"), ...res };
  if (opts.dryRun || opts.row || !admin) return { ok: true, ...res, preview: v };
  // A blind retry would replace newer chapters or periods from a different worker.
  const { data: upd } = await admin.from("readings")
    .update({ content: { ...r.content, v7: v }, updated_at: new Date().toISOString() })
    .eq("id", r.id).eq("updated_at", r.updated_at).eq("status", "ready").select("id");
  if (upd?.length) return { ok: true, saved: true, ...res };
  return { ok: false, error: "concurrent_update", ...res };
}

/** One-step rollback: drop content.v7 (screens fall back to the current versions). */
export async function removeV7(admin: SupabaseClient, readingId: string) {
  const { data } = await admin.from("readings").select("id, profile_id, content, updated_at").eq("id", readingId).maybeSingle();
  const r = data as { id: string; profile_id: string; content: Record<string, unknown> | null; updated_at: string } | null;
  if (!r?.content?.v7) return { ok: false, error: "no_v7" };
  const { v7: _x, ...rest } = r.content;
  const { data: upd } = await admin.from("readings").update({ content: rest, updated_at: new Date().toISOString() }).eq("id", r.id).eq("updated_at", r.updated_at).select("id");
  return (upd ?? []).length ? { ok: true } : { ok: false, error: "concurrent_update" };
}
