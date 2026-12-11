/**
 * MUH-16 v7: chart-grounded content for every screen (Decode, Life map, Today, Calendar, Bond),
 * owner-only behind an allowlist. Every model-written line carries basis ids from the chart cards;
 * the validator checks the ids, the plain-language rules (no jargon, no numbers, Telugu script
 * only, no English in Telugu, no bookish words) and repeats inside and across screens. Stored as
 * content.v7 (new key); old content is untouched, so removing the key is a full rollback.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { costUsd, createResponse, readingModel, type ResponseObject } from "./openai_responses.ts";
import type { ReadingLocale, V2Facts } from "./reading_v2.ts";
import { decodeJargon, hasAlien, looksTruncated, wrongScript } from "./reading_v5.ts";
import { NUMBER_RE, stems, TE_BOOKISH, TE_LOANS, TOPICS } from "./decode_v6.ts";
import {
  buildCards, type Cards, FORCE, houseBasis, houseFacts, luckyFromChart, moonDays, type Planet, PURPOSE, signatures, whyLine,
} from "./v7_cards.ts";

export const V7_VERSION = "v7.2";
/** Owner-only rollout: profile ids allowed to get v7 content (and see the v7 screens). */
/** v7 writer gate: on for every user (t199u); kill switch V7=off (features.ts). */
import { featureOn } from "./features.ts";
export const v7Allowed = (profileId: string | null | undefined) => !!profileId && featureOn("V7");

type Line = { text: string; basis: string[]; why?: string[] };
export type Flag = { at: string; reason: string; hit?: string };
const TOPIC_IDS = TOPICS.map((t) => t.id);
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
export const BLOCKING = new Set(["missing", "jargon", "number", "wrong_script", "english_in_telugu", "bookish", "register", "not_full_sentence", "basis", "count", "cross_repeat", "repeat_heavy", "semicolon", "sentence_count", "long_sentence", "hard_words"]);
const _badness = (fs: Flag[]) => fs.reduce((s, f) => s + (BLOCKING.has(f.reason) ? 10 : 1), 0);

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
export const V7_LANG: Record<ReadingLocale, string> = {
  en: "LANGUAGE: English, warm and casual, like a close friend over tea. Plain grade-6 words, contractions fine.",
  te: "LANGUAGE: Telugu script only. Easy, natural Hyderabad Telugu, the way a friend talks. Always మీరు with polite spoken endings (-ండి, ఉంటారు, చేసేస్తారు, అనిపిస్తుంది). Never నువ్వు, రా or రేయ్. No bookish words (కలదు, యొక్క, మరియు, తద్వారా, వ్యక్తి, ప్రణాళిక, విశ్వాసం, ఆందోళన, తెలియజేయ, కేటాయించ, శ్రద్ధగా). Every single word is written in Telugu letters; the only English loans allowed are ఫోన్ and టైమ్. Say టైమ్ పెట్టండి, not సమయం కేటాయించండి; say చెప్పండి, not తెలియజేయండి; say జాగ్రత్తగా, not శ్రద్ధగా; say గుంపు, not వలయం. Never write దశ; say ఈ ఏళ్లు or ఈ కాలం. Do not force slang; కదా or అంతే only where natural. Say వాళ్లు for other people; in Telugu never write గురువు (say పెద్దలు).",
  hi: "LANGUAGE: natural spoken Hindi (देवनागरी), warm, casual and respectful (आप). Everyday words, no English sentences.",
};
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
    "2. Relatable: what THIS person does or feels in everyday life. Everyday situations are fine, invented past events are not.",
    "3. Plain: no planet names, signs, stars, houses, rulers, periods, chart words or their Telugu/Hindi words (రాశి, నక్షత్రం, లగ్నం, గ్రహం, దశ, జాతకం). No digits, numbers, ratings or scores.",
    "4. Two full sentences: every text field is exactly two complete sentences (about six to fourteen words each), never a fragment, no semicolons. Only titles, headlines, labels, do and avoid items are short phrases.",
    "4b. Never use these overused words: fuss, familiar, small wins, head-on, nerve.",
    "5. Each line adds a new idea; do not reuse a key word or image from another line.",
    "6. Kind and practical; no fear, no guarantees; never assume gender, job, marital status or past events.",
    V7_LANG[L],
    TONE_EXAMPLES[L],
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
const NO_CLEAN = new Set(["basis", "topic_id", "planet", "house", "variant", "chapter_id", "id", "src"]);
/** Free code-side cleanup (t148u): trim, semicolons to a sentence break, stray digits out. Never re-asks the model. */
const TE_SWAP: [RegExp, string][] = [
  [/తెలియజేయండి/g, "చెప్పండి"],
  [/తెలియజేస్తారు/g, "చెబుతారు"],
  [/తెలియజేయ/g, "చెప్ప"],
  [/సమయం కేటాయించండి/g, "టైమ్ పెట్టండి"],
  [/కేటాయించండి/g, "టైమ్ పెట్టండి"],
  [/కేటాయించ/g, "టైమ్ పెట్ట"],
  [/శ్రద్ధగా/g, "జాగ్రత్తగా"],
  [/వలయం/g, "గుంపు"],
  [/కెరీర్/g, "పని"],
];
const TE_FINITE = /^(.*? (?:ఉంటుంది|వస్తుంది|ఉంది|ఉంటారు|వస్తారు|చేస్తారు|చేస్తుంది|అనిపిస్తుంది|తెస్తాయి|వస్తాయి|ఉంటాయి|చేసేస్తారు|పెడతారు|ఇస్తుంది|ఇస్తారు|చూస్తారు|అవుతుంది|అవుతారు)[.!]?) +(.+)$/;
export function cleanText(t: string, L: ReadingLocale): string {
  let x = String(t ?? "").replace(/[\u200c\u200d]/g, "").replace(/\s+/g, " ").trim();
  x = x.replace(/\s*;\s*/g, ". ");
  if (L === "te") for (const [re, to] of TE_SWAP) x = x.replace(re, to);
  x = x.replace(/[0-9\u0C66-\u0C6F\u0966-\u096F]+/g, "").replace(/\s{2,}/g, " ").replace(/\s+([.,!?।])/g, "$1");
  x = x.replace(/\.{2,}/g, ".").replace(/^[.,\s]+/, "");
  if (L === "en") x = x.replace(/([.!?]\s+)([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());
  // Cheap split: a single long Telugu line that already has two finite-verb clauses becomes two sentences.
  if (L === "te" && sentences(x).length < 2) {
    const m = x.match(TE_FINITE);
    if (m && words(m[1]) >= 4 && words(m[2]) >= 4) {
      x = m[1].replace(/[.,]$/, "") + ". " + m[2];
      if (!/[.!?।]$/.test(x)) x += ".";
    }
  }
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
const HARD = new Set(["jargon", "number", "wrong_script", "english_in_telugu", "basis", "missing"]);
export async function call(ctx: Ctx, sys: string, user: string, name: string, schema: Record<string, unknown>, maxOut: number, flagsOf: (x: Record<string, unknown>) => Flag[], effort: "low" | "medium" = "low", raw = false): Promise<{ out: Record<string, unknown> | null; flags: Flag[] }> {
  const sch = withIdEnum(schema, ctx.ids) as Record<string, unknown>;
  // One call. A second attempt happens only when the provider errors or cuts the answer off (not for quality).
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
    if (r?.status === "completed" && r.output_text) { try { const j = JSON.parse(r.output_text); out = (raw ? j : cleanDeep(j, ctx.L)) as Record<string, unknown>; } catch { out = null; } }
    const callMs = Date.now() - t0;
    const rawFlags = out ? flagsOf(out).length : 0;
    // raw (t172u): the Life guide shows model text exactly as written: no digit strip, no rewrite pass.
    if (out && !raw) out = await scriptGuard(ctx, out, name);
    const flags = out ? flagsOf(out) : [];
    if (ctx.admin) {
      await ctx.admin.from("llm_calls").insert({
        job_id: null, profile_id: ctx.profileId, purpose: "reading_shard", provider: "openai", model, response_id: r?.id ?? null, locale: ctx.L,
        status: r?.status ?? "error", input_tokens: r?.usage?.input_tokens ?? 0, cached_tokens: r?.usage?.cached_tokens ?? 0, output_tokens: r?.usage?.output_tokens ?? 0,
        reasoning_tokens: r?.usage?.reasoning_tokens ?? 0, cost_usd: cost, latency_ms: callMs, error: err ? err.slice(0, 300) : (out ? null : "no_output"),
        meta: { v7: name, v: V7_VERSION, attempt, raw_flags: rawFlags, flags: flags.length, hard: flags.filter((f) => HARD.has(f.reason)).length, reasons: [...new Set(flags.map((f) => f.reason))] },
      }).then(() => {}, () => {});
    }
    if (out) return { out, flags };
  }
  return { out: null, flags: [{ at: name, reason: "missing" }] };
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
  const t0 = Date.now();
  let r: ResponseObject | null = null;
  try {
    r = await createResponse({
      system: "You fix Telugu app copy. Rewrite each line fully in easy, natural spoken Telugu, using Telugu letters for every word (only ఫోన్ and టైమ్ may stay as loans). Keep the meaning, the polite మీరు voice and the same number of sentences. JSON only.",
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
/** v7.2: no repair rounds. Flags are only logged (llm_calls.meta and content.v7.stats.flags). */
async function part(ctx: Ctx, sys: string, user: string, name: string, schema: Record<string, unknown>, maxOut: number, _effort: "low" | "medium", flagsOf: (x: Record<string, unknown>) => Flag[]) {
  return await call(ctx, sys, user, name, schema, maxOut, flagsOf);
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
  decode: {
    title: Line; hook: Line; sides: Record<"outer" | "inner" | "core", { headline: string; text: string; basis: string[]; why?: string[] }>;
    misread: { seen_as: string; really: string; basis: string[]; why?: string[] };
    forces: { planet: Planet; name: string; icon: string; text: string; basis: string[]; topic_id: string; why?: string[] }[];
    gift: Line; trap: { text: string; fix: string; basis: string[]; why?: string[] }; share: Line;
    topics: { topic_id: string; name: string; text: string; basis: string[]; why?: string[] }[]; top: string[];
    lucky: ReturnType<typeof luckyFromChart>;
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
};

// ---------------------------------------------------------------- screen builders
function decodeUser(c: Cards, sig: ReturnType<typeof signatures>, f: V2Facts) {
  const ll = lagnaLordOf(c);
  const arch = ((f.natal as Record<string, unknown>)?.archetype ?? null) as Record<string, string> | null;
  return [
    "TASK: write the Decode story (who they are) as JSON.",
    "- title (2-4 words): a warm, playful nickname for a PERSON, the way a close friend would tag them, from the STRONGEST signature (never from the minor note). It must describe a kind of person (Telugu: gender-neutral, usually ending in a person word like మనిషి or మనసు, pattern '<habit> మనిషి'). Never an object, wall, tree, animal, machine or place metaphor. title.basis = that signature's ids.",
    "- hook (two short sentences): the essence, a different angle from the title.",
    `- sides.outer: how they come across; basis must include one of: lagna${ll ? `, p:${ll.toLowerCase()}` : ""}, or a planet in house 1. headline 2-4 words, text two short sentences.`,
    "- sides.inner: their mind and feelings; basis must include p:moon (or a Moon combination / d9:moon). headline 2-4 words, text two short sentences.",
    "- sides.core: what drives them deep down, from a top signature NOT used by outer/inner. headline 2-4 words, text two short sentences.",
    "- misread: seen_as (two sentences: 'You come across as…' / Telugu '…లా కనిపిస్తారు') and really (two sentences): the surprising truth, a new angle.",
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
    ...TOPICS.map((t) => `- ${t.id} (${t.en}) [ids: ${houseBasis(c, t.house).join(", ")}]: ${houseFacts(c, t.house)}`),
    "VARY THE WORDS: no content word or verb root in more than two of the twelve lines.",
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

type FChapter = { chapter_id: number; md: string; ad?: string; period?: string; tense?: string; kind?: string; age_from?: number; age_to?: number; start_iso?: string; end_iso?: string; support?: string[]; pressure?: string[]; life_stage?: string; ad_theme?: { support?: string[]; pressure?: string[] } };
const pcLine = (c: Cards, p?: string) => { const x = p ? c.planets[p] : null; return x ? `${x.planet}: house ${x.house}${x.dignity ? `, ${x.dignity}` : ""}${x.rules.length ? `, rules houses ${x.rules.join(" & ")}` : ""} (${x.hint})` : ""; };
const stageOf = (age?: number) => (age ?? 0) < 20 ? "teen years and school" : (age ?? 0) < 26 ? "college and first work" : (age ?? 0) < 36 ? "building years" : (age ?? 0) < 50 ? "middle years" : "later years";
const chMust = (c: Cards, f: V2Facts, ch: FChapter) => [`p:${ch.md.toLowerCase()}`, `p:${(ch.ad ?? ch.md).toLowerCase()}`, ...(ch.chapter_id === f.current_chapter_id ? [c.time.md_id, c.time.ad_id].filter(Boolean) as string[] : [])];
function lifeUser(c: Cards, f: V2Facts, said: string) {
  const chs = (f.chapters ?? []) as unknown as FChapter[];
  const cur = chs.find((x) => x.chapter_id === f.current_chapter_id);
  return [
    "TASK: Life map as JSON. For EVERY chapter below write:",
    "- title (2-4 words): a warm, easy name for that stretch of life, like a friend naming a season of their life. No two titles alike.",
    "- text: exactly two short, easy sentences (a full stop after the first; never one long sentence) on what that stretch is (or was, or will be) about for this person, grounded in what the main and sub forces rule and where they sit (their life areas, in plain words). Match the tense: PAST chapters look back gently ('Those years…'), the CURRENT one talks about now, FUTURE ones say what is coming, softly. Fit the life stage given (a teen is at school, not running a business). Never mention ages or dates. basis must include p:<main> or p:<sub> (or md:/ad: ids for the current chapter).",
    "VARIETY: chapters that share a main force must still read differently: lead with what the SUB force brings; never open two lines the same way. In Telugu never write గురువు (it is also a planet's name): say పెద్దలు, నేర్పేవాళ్లు.",
    "Then `moves`: exactly three life areas the CURRENT chapter moves most (topic_id + text: two short sentences with a concrete everyday nudge), each with basis.",
    "CHAPTERS (id, tense, life stage, main/sub force, what helps, what pinches, facts):",
    ...chs.map((x) => `- ${x.chapter_id}${x.chapter_id === f.current_chapter_id ? " (CURRENT)" : ""}: ${x.tense ?? ""}, ${x.kind === "summary" ? "long summary stretch" : stageOf(x.age_from)}; main ${x.md} / sub ${x.ad ?? x.md}. Helps: ${(x.ad_theme?.support ?? []).join(", ")}. Pinches: ${(x.ad_theme?.pressure ?? []).join(", ")}. Main: ${pcLine(c, x.md)}. Sub: ${pcLine(c, x.ad ?? x.md)}.`),
    cur ? `CURRENT ids available: ${[c.time.md_id, c.time.ad_id].filter(Boolean).join(", ")}` : "",
    `topic_ids: ${TOPIC_IDS.join(", ")}`,
    "LABELS in sentence case: capitalise only the first word ('Practical backup', never 'Practical Backup'). Never use the words support or useful (say what the person actually does). VOICE: warm, like a close friend talking about how this person loves; never clinical or report-like, and never describe what a partner is like (there is no partner chart). Keep to their love style; do not talk about home pressure, children, studies or timing (the screen covers those areas separately). In Telugu write as a Hyderabad friend speaks, not translated from English.",
    "", "ALREADY SAID ON OTHER SCREENS (do not repeat):", said,
  ].join("\n");
}
const LIFE_SCHEMA = (n: number) => O({
  chapters: { type: "array", minItems: n, maxItems: n, items: O({ chapter_id: { type: "integer" }, title: S(), text: S(), basis: B() }) },
  moves: { type: "array", minItems: 3, maxItems: 3, items: O({ topic_id: { type: "string", enum: TOPIC_IDS }, text: S(), basis: B() }) },
});
function lifeFlags(c: Cards, f: V2Facts, x: Record<string, unknown>, L: ReadingLocale): Flag[] {
  const chs = (f.chapters ?? []) as unknown as FChapter[];
  const got = (x.chapters ?? []) as { chapter_id: number; title?: string; text: string; basis: string[] }[];
  const out: Flag[] = [];
  for (const ch of chs) {
    const g = got.find((y) => y.chapter_id === ch.chapter_id);
    if (!g) { out.push({ at: `chapter.${ch.chapter_id}`, reason: "missing" }); continue; }
    checkLine(out, `chapter.${ch.chapter_id}.title`, g.title, L, 4, "head");
    checkLine(out, `chapter.${ch.chapter_id}`, g.text, L, 24);
    if (!basisOk(c, g.basis, chMust(c, f, ch))) out.push({ at: `chapter.${ch.chapter_id}`, reason: "basis" });
  }
  // Chapter lines must not all open the same way: a content word root in more than a quarter of the chapters is a repeat.
  const n = Math.max(1, got.length);
  const where = new Map<string, number[]>();
  for (const g of got) for (const st of new Set(stems(`${g.title ?? ""} ${g.text}`, L).filter((z) => !V7_SOFT.has(z)))) where.set(st, [...(where.get(st) ?? []), g.chapter_id]);
  for (const [st, ids] of where) if (ids.length > Math.max(4, Math.ceil(n / 4))) {
    const w = (got.find((g) => g.chapter_id === ids[0])?.text ?? "").split(/\s+/).find((z) => z.startsWith(st)) ?? st;
    out.push({ at: ids.map((i) => `chapter.${i}`).join("+"), reason: "repeat_heavy", hit: w });
  }
  ((x.moves ?? []) as { topic_id: string; text: string; basis: string[] }[]).forEach((m, i) => { checkLine(out, `move.${i}`, m.text, L, 24); if (!basisOk(c, m.basis)) out.push({ at: `move.${i}`, reason: "basis" }); const th = TOPICS.find((t) => t.id === m.topic_id)?.house; const hs = (m.basis ?? []).filter((b) => /^h\d+$/.test(b)).map((b) => Number(b.slice(1))); if (th && hs.length && !hs.includes(th)) out.push({ at: `move.${i}`, reason: "basis_topic" }); });
  return out;
}

/** Chapter sheet (t143u): a few easy paragraphs per detailed chapter, written in batches of ten. */
export const SHEET_BATCH = 6;
/** Number of sheet batches a reading needs (queue runs them one by one). */
export const sheetBatchCount = (f: V2Facts) => Math.ceil(sheetChapters(f).length / SHEET_BATCH);
const sheetChapters = (f: V2Facts) => ((f.chapters ?? []) as unknown as FChapter[]).filter((x) => x.kind !== "summary");
function sheetUser(c: Cards, f: V2Facts, chs: FChapter[], life: V7["life"] | undefined, said: string) {
  return [
    "TASK: the chapter sheet for each chapter below, as JSON. For each chapter:",
    "- story: exactly four short, easy sentences (two small paragraphs of two sentences), like a friend explaining that stretch of life to them. Match the tense (PAST looks back gently, CURRENT is about now, FUTURE says what is coming, softly). Grounded in what the main and sub forces rule and where they sit; fit the life stage. Never mention ages, dates or numbers. Do not repeat the chapter's short line given below.",
    "- helps: one item of exactly two sentences: what helps (or helped) in that stretch.",
    "- pinches: one item of exactly two sentences: what can pinch (or pinched) in that stretch.",
    "- try: exactly two sentences. For CURRENT and FUTURE chapters a doable nudge that starts with a verb. For PAST chapters what that stretch taught them.",
    "- basis: one to three ids, must include p:<main> or p:<sub> (or md:/ad: ids for the current chapter).",
    "CHAPTERS:",
    ...chs.map((x) => {
      const l = life?.chapters.find((y) => y.chapter_id === x.chapter_id);
      return `- ${x.chapter_id}${x.chapter_id === f.current_chapter_id ? " (CURRENT)" : ""}: ${x.tense ?? ""}, ${stageOf(x.age_from)}; main ${x.md} / sub ${x.ad ?? x.md}. Short line already shown: "${l?.text ?? ""}". Helps: ${[...(x.ad_theme?.support ?? []), ...(x.support ?? [])].join(", ")}. Pinches: ${[...(x.ad_theme?.pressure ?? []), ...(x.pressure ?? [])].join(", ")}. Main: ${pcLine(c, x.md)}. Sub: ${pcLine(c, x.ad ?? x.md)}.`;
    }),
    f.current_chapter_id != null ? `CURRENT ids available: ${[c.time.md_id, c.time.ad_id].filter(Boolean).join(", ")}` : "",
    "", "ALREADY SAID ON OTHER SCREENS (do not repeat):", said,
  ].join("\n");
}
const SHEET_SCHEMA = (n: number) => O({
  sheets: { type: "array", minItems: n, maxItems: n, items: O({ chapter_id: { type: "integer" }, story: S(), helps: { type: "array", minItems: 1, maxItems: 1, items: S() }, pinches: { type: "array", minItems: 1, maxItems: 1, items: S() }, try: S(), basis: B() }) },
});
type Sheet = { story: string; helps: string[]; pinches: string[]; try: string; basis: string[]; why?: string[] };
function sheetFlags(c: Cards, f: V2Facts, chs: FChapter[], got: (Sheet & { chapter_id: number })[], L: ReadingLocale): Flag[] {
  const out: Flag[] = [];
  for (const ch of chs) {
    const g = got.find((y) => y.chapter_id === ch.chapter_id);
    if (!g) { out.push({ at: `sheet.${ch.chapter_id}`, reason: "missing" }); continue; }
    checkLine(out, `sheet.${ch.chapter_id}.story`, g.story, L, 48, "para");
    (g.helps ?? []).forEach((t, i) => checkLine(out, `sheet.${ch.chapter_id}.helps.${i}`, t, L, 24));
    (g.pinches ?? []).forEach((t, i) => checkLine(out, `sheet.${ch.chapter_id}.pinches.${i}`, t, L, 24));
    checkLine(out, `sheet.${ch.chapter_id}.try`, g.try, L, 24);
    if (!basisOk(c, g.basis, chMust(c, f, ch))) out.push({ at: `sheet.${ch.chapter_id}`, reason: "basis" });
  }
  return out;
}
/** Life areas a chapter touches (deterministic): where its sub and main forces sit, then what the sub force rules. */
function chapterTopics(c: Cards, ch: FChapter): string[] {
  const hs = [c.planets[ch.ad ?? ch.md]?.house, c.planets[ch.md]?.house, ...(c.planets[ch.ad ?? ch.md]?.rules ?? [])].filter(Boolean) as number[];
  return [...new Set(hs.map((h) => TOPICS.find((t) => t.house === h)?.id).filter(Boolean) as string[])].slice(0, 3);
}
const STAGES: { key: string; from: number; to: number; en: string; te: string; hi: string }[] = [
  { key: "teen", from: 12, to: 20, en: "Growing-up years", te: "ఎదిగే రోజులు", hi: "बढ़ने के साल" },
  { key: "first", from: 20, to: 26, en: "First steps out", te: "మొదటి అడుగులు", hi: "पहले क़दम" },
  { key: "settle", from: 26, to: 30, en: "Settling-in years", te: "కుదురుకునే రోజులు", hi: "जमने के साल" },
];
function lifeStages(f: V2Facts, L: ReadingLocale) {
  const chs = (f.chapters ?? []) as unknown as FChapter[];
  return STAGES.map((st) => ({ key: st.key, label: st[L], age_from: st.from, age_to: st.to,
    chapter_ids: chs.filter((x) => x.kind !== "summary" && x.tense === "past" && (x.age_from ?? -1) >= st.from && (x.age_from ?? -1) < st.to).map((x) => x.chapter_id) }))
    .filter((x) => x.chapter_ids.length > 0);
}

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
    "TASK: the Bond screen for this person, without a partner yet: their love blueprint as JSON, from their own chart only.",
    "- headline (two short sentences): how they are in a close relationship.",
    "- needs (two short sentences): what they need from a partner.",
    "- click: exactly two {label (2-3 words), text (two short sentences)}: where they shine with a partner.",
    "- rub: {label (2-3 words), text (two short sentences), fix (4-8 words, verb-first phrase)}: where friction usually comes from, and one fix.",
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

export function groundingStats(c: Cards, f: V2Facts, v: Partial<V7>) {
  const st: V7["stats"] = {} as V7["stats"];
  const L = v.locale ?? "en";
  const count = (name: string, fl: Flag[], total: number) => {
    const bad = new Set(fl.filter((x) => x.reason === "basis").map((x) => x.at)).size;
    st[name] = { lines: total, grounded: total - bad, share: total ? Math.round(((total - bad) / total) * 1000) / 10 : 0 };
  };
  if (v.decode) {
    const d = v.decode;
    const raw = { title: d.title, hook: d.hook, sides: d.sides, misread: d.misread, forces: d.forces, gift: d.gift, trap: d.trap, share: d.share } as unknown as Record<string, unknown>;
    count("decode", decodeFlags(c, raw, L, d.forces.map((x) => x.planet)), 9 + d.forces.length);
    count("topics", topicsFlags(c, { topics: d.topics }, L), 12);
  }
  if (v.life) {
    count("life", lifeFlags(c, f, v.life as unknown as Record<string, unknown>, L), v.life.chapters.length + v.life.moves.length);
    const sh = v.life.chapters.filter((x) => x.sheet);
    if (sh.length) count("sheet", sheetFlags(c, f, sheetChapters(f).filter((x) => sh.some((y) => y.chapter_id === x.chapter_id)), sh.map((x) => ({ ...x.sheet!, chapter_id: x.chapter_id })), L), sh.length);
  }
  if (v.today) count("today", todayFlags(c, v.today as unknown as Record<string, unknown>, L), (v.today.days?.length ?? 0) + (v.today.weeks?.length ?? 0));
  if (v.bond) count("bond", bondFlags(c, v.bond as unknown as Record<string, unknown>, L), 5);
  if (v.calendar) st.calendar = { lines: v.calendar.days.length + v.calendar.months.length, grounded: v.calendar.days.length + v.calendar.months.length, share: 100 };
  return st;
}

function withWhy<T extends { basis: string[] }>(x: T, c: Cards, L: ReadingLocale): T & { why: string[] } {
  return { ...x, basis: x.basis.filter((b) => c.ids.has(b)), why: [...new Set(x.basis.map((b) => whyLine(b, c, L)).filter(Boolean) as string[])].slice(0, 3) };
}

export type V7Screen = "decode" | "life" | "sheet" | "today" | "bond" | "calendar";
export async function writeV7(admin: SupabaseClient, readingId: string, opts: { dryRun?: boolean; screens?: V7Screen[]; today?: string; batch?: number } = {}) {
  const { data } = await admin.from("readings").select("id, profile_id, locale, status, content, facts, updated_at").eq("id", readingId).maybeSingle();
  const r = data as { id: string; profile_id: string; locale: ReadingLocale; status: string; content: Record<string, unknown> | null; facts: V2Facts | null; updated_at: string } | null;
  if (!r || r.status !== "ready" || !r.content || !r.facts?.chart) return { ok: false, error: "not_ready_or_no_chart" };
  if (!v7Allowed(r.profile_id)) return { ok: false, error: "v7_off" };
  if (r.facts.is_child) return { ok: false, error: "child_chart" };
  const L = r.locale, f = r.facts, c = buildCards(f);
  const sig = signatures(c, 6);
  const sigP = sig.map((s) => s.planet);
  const screens = new Set<V7Screen>(opts.screens?.length ? opts.screens : ["decode", "life", "sheet", "today", "bond", "calendar"]);
  const prev = (r.content.v7 ?? {}) as Partial<V7>;
  const v: Partial<V7> = { ...prev, version: V7_VERSION, locale: L, at: new Date().toISOString() };
  const ctx: Ctx = { admin, profileId: r.profile_id, readingId: r.id, L, tot: { cost: 0, calls: 0 }, ids: [...c.ids] };
  const timings: Record<string, number> = {};
  const timed = async <T>(k: string, fn: () => Promise<T>): Promise<T> => { const t0 = Date.now(); try { return await fn(); } finally { timings[k] = Date.now() - t0; } };
  const allFlags: Flag[] = [];
  const topicName = (id: string) => TOPICS.find((t) => t.id === id)?.[L] ?? id;

  const tDec = Date.now();
  if (screens.has("decode")) {
    const sys = system(L, "Decode (who you are)");
    const p1 = await part(ctx, sys, decodeUser(c, sig, f), "v7_decode", DECODE_SCHEMA(sigP), 16000, "low", (x) => decodeFlags(c, x, L, sigP));
    if (!p1.out) return { ok: false, error: "decode_failed", cost_usd: ctx.tot.cost, calls: ctx.tot.calls };
    const d = p1.out as unknown as V7["decode"] & { forces: { planet: Planet; text: string; basis: string[] }[] };
    const said = [d.title.text, d.hook.text, d.sides.outer.text, d.sides.inner.text, d.sides.core.text, d.misread.really, ...d.forces.map((x) => x.text), d.gift.text, d.trap.text].map((t) => `- ${t}`).join("\n");
    const p2 = await part(ctx, system(L, "Decode life topics"), topicsUser(c, said), "v7_topics", TOPICS_SCHEMA, 5000, "low", (x) => [
      ...topicsFlags(c, x, L),
      // Repeats against the story lines and across the twelve area lines (the repair sees the exact words).
      ...repeatFlags({ decode: { ...d, topics: (x.topics ?? []) as never } } as never, L).filter((f) => f.at.includes("topic.") && BLOCKING.has(f.reason)),
    ]);
    if (!p2.out) return { ok: false, error: "topics_failed", cost_usd: ctx.tot.cost, calls: ctx.tot.calls };
    allFlags.push(...p1.flags, ...p2.flags);
    const ts = (p2.out.topics as { topic_id: string; text: string; basis: string[] }[]).sort((a, b) => TOPIC_IDS.indexOf(a.topic_id) - TOPIC_IDS.indexOf(b.topic_id));
    // Topics a signature force lives in open first (top 4), then the rest.
    const seat = (p: Planet) => TOPICS.find((t) => t.house === c.planets[p]?.house)?.id ?? "self";
    const top = [...new Set([...sigP.map(seat), ...TOPIC_IDS])].slice(0, 12);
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
    };
  }
  timings.decode = Date.now() - tDec;
  const runLife = async () => { if (screens.has("life")) await timed("life", async () => {
    const n = (f.chapters ?? []).length;
    const p = await part(ctx, system(L, "Life map"), lifeUser(c, f, alreadySaid({ decode: v.decode })), "v7_life", LIFE_SCHEMA(n), 14000, "low", (x) => [...lifeFlags(c, f, x, L), ...repeatFlags({ decode: v.decode, life: { chapters: (x.chapters ?? []) as never, moves: (x.moves ?? []) as never, current_chapter_id: null } }, L).filter((q) => q.at.startsWith("life."))]);
    if (p.out) {
      allFlags.push(...p.flags);
      const fch = (f.chapters ?? []) as unknown as FChapter[];
      const old = new Map((prev.life?.chapters ?? []).map((x) => [x.chapter_id, x.sheet]));
      v.life = {
        chapters: (p.out.chapters as { chapter_id: number; title: string; text: string; basis: string[] }[]).sort((a, b) => a.chapter_id - b.chapter_id).map((x) => {
          const ch = fch.find((y) => y.chapter_id === x.chapter_id);
          const sheet = old.get(x.chapter_id);
          return { ...withWhy(x, c, L), tense: ch?.tense, kind: ch?.kind, age_from: ch?.age_from, age_to: ch?.age_to, start_iso: ch?.start_iso, end_iso: ch?.end_iso, md: ch?.md, ad: ch?.ad, topics: ch ? chapterTopics(c, ch) : [], ...(sheet ? { sheet } : {}) };
        }),
        moves: (p.out.moves as { topic_id: string; text: string; basis: string[] }[]).map((x) => withWhy({ ...x, name: topicName(x.topic_id) }, c, L)),
        current_chapter_id: (f.current_chapter_id as number | undefined) ?? null,
        stages: lifeStages(f, L),
      };
    } else allFlags.push({ at: "life", reason: "missing" });
  });
  if (screens.has("sheet") && v.life) await timed("sheet", async () => {
    const all = sheetChapters(f);
    const batches = opts.batch != null ? [opts.batch] : Array.from({ length: Math.ceil(all.length / SHEET_BATCH) }, (_, i) => i);
    await Promise.all(batches.map(async (b) => {
    const chs = all.slice(b * SHEET_BATCH, (b + 1) * SHEET_BATCH);
    if (chs.length && v.life) {
      const others: Partial<V7> = { decode: v.decode, life: { ...v.life, chapters: v.life.chapters.map((x) => ({ ...x, sheet: undefined })) } };
      const p = await part(ctx, system(L, "Life chapter sheet"), sheetUser(c, f, chs, v.life, alreadySaid(others)), "v7_sheet", SHEET_SCHEMA(chs.length), 16000, "low", (x) => {
        const got = (x.sheets ?? []) as (Sheet & { chapter_id: number })[];
        const tmp: Partial<V7> = { decode: v.decode, today: undefined, life: { ...v.life!, chapters: v.life!.chapters.map((y) => ({ ...y, text: "", title: "", sheet: got.find((g) => g.chapter_id === y.chapter_id) })) } };
        return [...sheetFlags(c, f, chs, got, L), ...repeatFlags(tmp, L).filter((q) => q.at.startsWith("life.sheet"))];
      });
      if (p.out) {
        allFlags.push(...p.flags);
        const got = p.out.sheets as (Sheet & { chapter_id: number })[];
        v.life = { ...v.life!, chapters: v.life!.chapters.map((x) => {
          const g = got.find((y) => y.chapter_id === x.chapter_id);
          if (!g) return x;
          const { chapter_id: _id, ...sh } = withWhy(g, c, L);
          return { ...x, sheet: sh };
        }) };
      } else allFlags.push({ at: "sheet", reason: "missing" });
    }
    }));
  });
  };
  const runToday = async () => { if (screens.has("today")) await timed("today", async () => {
    const p = await part(ctx, system(L, "Today"), todayUser(c, alreadySaid({ decode: v.decode })), "v7_today", TODAY_SCHEMA, 8000, "low", (x) => [...todayFlags(c, x, L), ...repeatFlags({ ...v, today: x as never }, L).filter((q) => q.at.startsWith("today."))]);
    if (p.out) {
      allFlags.push(...p.flags);
      const weeks = (p.out.weeks as Line[]).map((x) => withWhy(x, c, L));
      v.today = { days: (p.out.days as V7["today"]["days"]).sort((a, b) => a.house - b.house || (a.variant ?? 0) - (b.variant ?? 0)).map((x) => withWhy(x, c, L)), period: weeks[0], weeks };
    } else allFlags.push({ at: "today", reason: "missing" });
  }); };
  const runBond = async () => { if (screens.has("bond")) await timed("bond", async () => {
    const p = await part(ctx, system(L, "Bond (relationships)"), bondUser(c, alreadySaid({ decode: v.decode })), "v7_bond", BOND_SCHEMA, 5000, "low", (x) => [...bondFlags(c, x, L), ...repeatFlags({ ...v, bond: x as never }, L).filter((q) => q.at.startsWith("bond."))]);
    if (p.out) {
      allFlags.push(...p.flags);
      const b = p.out as unknown as V7["bond"];
      v.bond = { headline: withWhy(b.headline, c, L), needs: withWhy(b.needs, c, L), click: b.click.map((x) => withWhy(x, c, L)), rub: withWhy(b.rub, c, L) };
    } else allFlags.push({ at: "bond", reason: "missing" });
  }); };
  await Promise.all([runLife(), runToday(), runBond()]);
  if (screens.has("calendar") || !v.calendar) {
    const start = opts.today ?? new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
    const days = moonDays(c, start.slice(0, 8) + "01", 120);
    v.calendar = { days, purposes: Object.fromEntries(Object.entries(PURPOSE).map(([h, p]) => [h, { icon: p.icon, label: p[L] }])) as never, months: monthLines(days, L) };
  }
  const rep = repeatFlags(v, L);
  const finalFlags = [...rep];
  for (const [name, fn] of [["decode", () => v.decode ? decodeFlags(c, v.decode as never, L, sigP) : []], ["topics", () => v.decode ? topicsFlags(c, { topics: v.decode.topics }, L) : []], ["life", () => v.life ? lifeFlags(c, f, v.life as never, L) : []], ["sheet", () => v.life ? sheetFlags(c, f, sheetChapters(f).filter((x) => v.life!.chapters.some((y) => y.chapter_id === x.chapter_id && y.sheet)), v.life.chapters.filter((y) => y.sheet).map((y) => ({ ...y.sheet!, chapter_id: y.chapter_id })), L) : []], ["today", () => v.today ? todayFlags(c, v.today as never, L) : []], ["bond", () => v.bond ? bondFlags(c, v.bond as never, L) : []]] as const) {
    finalFlags.push(...(fn() as Flag[]).map((x) => ({ ...x, at: x.at.startsWith(name) ? x.at : `${name}:${x.at}` })));
  }
  v.stats = { ...groundingStats(c, f, v), flags: finalFlags.map((x) => `${x.at}:${x.reason}${x.hit ? `(${x.hit})` : ""}`), cost_usd: Number(ctx.tot.cost.toFixed(5)) } as V7["stats"];
  const blocking = finalFlags.filter((x) => BLOCKING.has(x.reason) && x.reason !== "basis");
  const byReason: Record<string, number> = {};
  for (const x of finalFlags) byReason[x.reason] = (byReason[x.reason] ?? 0) + 1;
  const res = { timings, logged_flags: finalFlags.length, by_reason: byReason, cost_usd: Number(ctx.tot.cost.toFixed(5)), calls: ctx.tot.calls, signatures: sig.map((s) => `${s.planet}:${s.score}`), stats: v.stats, blocking: blocking.map((x) => `${x.at}:${x.reason}${x.hit ? `(${x.hit})` : ""}`) };
  if (opts.dryRun) return { ok: true, ...res, preview: v };
  let cur = { content: r.content, updated_at: r.updated_at };
  for (let i = 0; i < 3; i++) {
    const { data: upd } = await admin.from("readings").update({ content: { ...cur.content, v7: v }, updated_at: new Date().toISOString() }).eq("id", r.id).eq("updated_at", cur.updated_at).eq("status", "ready").select("id");
    if ((upd ?? []).length) return { ok: true, saved: true, ...res };
    const { data: fresh } = await admin.from("readings").select("content, updated_at, status").eq("id", r.id).maybeSingle();
    const fr = fresh as { content: Record<string, unknown>; updated_at: string; status: string } | null;
    if (!fr || fr.status !== "ready") return { ok: false, error: "not_ready_anymore", ...res };
    cur = { content: fr.content, updated_at: fr.updated_at };
  }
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
