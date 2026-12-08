/**
 * MUH-16 Ask "pro" fact sheet (t184u). Owner-only until approved (ASK_PRO_PROFILES).
 * Same shared engine as the Life map (vedic_core + life_guide): the question is routed to life areas in code, and the
 * sheet carries each area's birth-chart promise, whether the current main/sub-phase switches it on and how, the next
 * windows across life, and the transits touching it. luna only phrases an answer from this sheet; nothing is filtered after.
 */
import { buildChart, type Chart } from "./vedic_core.ts";
import { buildGuide } from "./life_guide.ts";
import { type BioRow, natalChartFor } from "./engine.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createResponse, readingModel } from "./openai_responses.ts";
import { classifyQuestion, type LiveContextInput, liveAskSchema, liveSystem, liveUserMessage } from "./live_ai.ts";

export const ASK_PRO_VERSION = "askpro1";
export const ASK_PRO_PROFILES = new Set(["d03368e2-0e1a-4587-a540-0bc26c697893"]);
export const askProAllowed = (profileId: string | null | undefined) => !!profileId && ASK_PRO_PROFILES.has(profileId);

/** Question -> life areas (houses), strongest match first. en / te / hi keywords. */
const ROUTES: { h: number[]; re: RegExp }[] = [
  { h: [10, 6], re: /\b(job|career|work|office|boss|promotion|business|startup|project|interview|resign)\w*|ఉద్యోగ|పని|ఆఫీస|వ్యాపార|ప్రమోష|नौकरी|काम|करियर|व्यापार|ऑफिस/i },
  { h: [2, 11], re: /\b(money|salary|income|savings?|invest\w*|loan|debt|buy|property|gold|stock|finance\w*)\b|డబ్బు|జీతం|ఆదాయ|పొదుపు|అప్పు|ఆస్తి|पैस|वेतन|आय|बचत|कर्ज|निवेश/i },
  { h: [7, 5], re: /\b(love|marriage|marry|wife|husband|partner|spouse|relationship|dating|girlfriend|boyfriend)\b|ప్రేమ|పెళ్లి|పెళ్ళి|భార్య|భర్త|భాగస్వా|प्यार|शादी|पत्नी|पति|रिश्ता/i },
  { h: [4, 2], re: /\b(home|house|mother|mom|family|parents|father|dad|flat|apartment)\b|ఇల్లు|ఇంటి|అమ్మ|కుటుంబ|నాన్న|తల్లి|घर|माँ|मां|परिवार|पिता/i },
  { h: [6, 1], re: /\b(health|sick|ill|illness|stress|sleep|diet|fitness|gym|doctor|pain)\b|ఆరోగ్య|నిద్ర|ఒత్తిడి|జబ్బు|డాక్టర|स्वास्थ्य|सेहत|नींद|तनाव|बीमार/i },
  { h: [5, 4, 9], re: /\b(study|studies|exam|college|school|course|learn\w*|kids?|child|children|son|daughter)\b|చదువు|పరీక్ష|కాలేజ|పిల్ల|కొడుకు|కూతురు|पढ़ाई|परीक्षा|बच्चे|बेटा|बेटी/i },
  { h: [12, 9, 3], re: /\b(travel|trip|abroad|foreign|visa|relocat\w*|move|moving|usa|uk|canada)\b|ప్రయాణ|విదేశ|వీసా|యాత్ర|यात्रा|विदेश|वीज़ा|वीजा/i },
  { h: [9], re: /\b(luck|lucky|guru|teacher|mentor|faith|spiritual\w*|temple)\b|అదృష్ట|గురువు|దేవాలయ|भाग्य|गुरु|मंदिर/i },
  { h: [3], re: /\b(brother|sister|sibling|courage|confidence|start\w*)\b|అన్న|తమ్ముడు|అక్క|చెల్లె|ధైర్య|भाई|बहन|हिम्मत/i },
  { h: [1], re: /\b(me|myself|personality|who am i|self)\b|నేను|నా గురించి|मैं|मेरे बारे/i },
];
export function routeAreas(q: string, fallback: number[]): number[] {
  const out: number[] = [];
  for (const r of ROUTES) if (r.re.test(q)) for (const h of r.h) if (!out.includes(h)) out.push(h);
  return (out.length ? out : fallback).slice(0, 3);
}

const mon = (t: number) => new Date(t).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const span = (s: number, e: number) => `${mon(s)} – ${mon(e)}`;

export function chartForBio(bi: BioRow): Chart {
  const n = natalChartFor(bi, bi.birth_timezone ?? "Asia/Kolkata");
  return buildChart({ grahas: n.grahas, lagnaLon: n.lagna?.lon ?? null, exact: n.exact, birth: Date.parse(n.at) });
}

/** Plain-language fact sheet for one question. No house numbers, no scores. */
export function askProSheet(c: Chart, question: string, nowMs: number): { areas: number[]; text: string } {
  const g = buildGuide(c, nowMs);
  const md = g.mds.find((m) => m.tense === "current");
  const ad = md?.ads.find((a) => a.tense === "current");
  const fallback = (ad?.areas ?? []).map((x) => x.h);
  const hs = routeAreas(question, fallback.length ? fallback : [1]);
  const lines: string[] = [];
  if (md && ad) lines.push(`NOW: main phase (Mahadasha) ${md.planet} ${span(md.s, md.e)}, overall ${md.tone === "support" ? "easier" : md.tone === "cost" ? "harder" : "mixed"}; sub-phase (Antardasha) ${ad.planet} ${span(ad.s, ad.e)}: ${ad.along}`);
  for (const h of hs) {
    const la = g.life_areas.find((x) => x.h === h)!;
    const onNow = ad?.areas.find((x) => x.h === h);
    const onMd = md?.areas.find((x) => x.h === h);
    const next = la.windows.filter((w) => w.e > nowMs).slice(0, 3).map((w) => `${span(Math.max(w.s, nowMs), w.e)} (${w.md}${w.ad !== w.md ? ` › ${w.ad}` : ""}): ${w.outcome}`);
    const past = la.windows.filter((w) => w.e <= nowMs).slice(-1).map((w) => `${span(w.s, w.e)}: ${w.outcome}`);
    lines.push([
      `AREA ${la.title.toUpperCase()} [a${h}]`,
      `- birth-chart promise: ${la.strength === "weak" ? "needs care" : la.strength}; "${la.promise}"${la.why.length ? ` (because ${la.why.join("; ")})` : ""}`,
      `- right now: ${onNow ? `switched on by the current sub-phase, it ${onNow.outcome}; meaning: "${onNow.meaning}"${onNow.timing ? `; timing: ${onNow.timing}` : ""}` : onMd ? `in the background of the main phase, it ${onMd.outcome}` : "not a focus of the current periods"}`,
      next.length ? `- next windows when this area is switched on: ${next.join("; ")}` : "- no strong window for this area ahead",
      past.length ? `- last window: ${past.join("")}` : "",
    ].filter(Boolean).join("\n"));
  }
  // transits from now to two years ahead that touch the routed areas (each named once)
  const sky = g.mds.flatMap((m) => m.ads.flatMap((a) => a.sky)).filter((k) => k.s >= nowMs - 365 * 86400000 && k.s < nowMs + 2 * 365 * 86400000);
  if (sky.length) lines.push(`SKY EVENTS NEAR NOW: ${sky.slice(0, 4).map((k) => `${k.event}, ${k.when}: ${k.meaning}`).join(" | ")}`);
  return { areas: hs, text: lines.join("\n") };
}

export const ASK_PRO_RULES = [
  "PRO FACTS RULES: answer from the CHART FACTS FOR THIS QUESTION block first. Say what the birth chart promises for the area, whether now is a switched-on time for it, and the next good window if now is not.",
  "Never invent events (no job offers, weddings, illness or moves happening); talk about tendencies and timing only. No house numbers, no scores or ratings, no movie words; Vedic terms only with a plain gloss.",
  "answer: exactly two short sentences (past reflects only; for now give the reading plus one gentle suggestion; for the future use may or can in at most one sentence). action_line: one tip.",
  "Keep each sentence short and friendly; do not repeat a verb, and avoid these words: effort, support, demanding, journey, energy, growth, navigate, embrace, thrive, steady, quiet.",
  "Never double-hedge: one may or can at most, and never pair it with 'though', 'no guarantee' or 'cannot promise'. Open with the area itself (for example 'Work recognition is…'), not with 'Your chart', 'మీ జాతకంలో' or 'आपकी कुंडली'.",
].join("\n");

/** Owner-only dry preview (admin route ask_pro_preview): the sheet plus one non-streamed answer. Nothing is stored. */
export async function askProPreview(admin: SupabaseClient, readingId: string, question: string, locale: "en" | "te" | "hi") {
  const { data: r } = await admin.from("readings").select("profile_id, birth_input_id").eq("id", readingId).maybeSingle();
  if (!r || !askProAllowed((r as { profile_id: string }).profile_id)) return { ok: false, error: "not_allowlisted" };
  const { data: bi } = await admin.from("birth_inputs").select("*").eq("id", (r as { birth_input_id: string }).birth_input_id).maybeSingle();
  if (!bi) return { ok: false, error: "no_birth_input" };
  const sh = askProSheet(chartForBio(bi as BioRow), question, Date.now());
  const today = new Date().toISOString().slice(0, 10);
  const ctx = { locale, facts: null, reading: null, subject: { name: null, isOwner: true, isChild: false }, date: today, nowIst: today, windows: [], screen: "ask",
    dailySummary: null, memory: [], history: [], upcomingDates: [], proSheet: sh.text, proRules: ASK_PRO_RULES } as unknown as LiveContextInput;
  const t0 = Date.now();
  const resp = await createResponse({ model: readingModel(), system: liveSystem(locale), user: liveUserMessage(ctx, question, classifyQuestion(question)),
    schemaName: "live_ask", schema: liveAskSchema({ windows: [], upcomingDates: [] }), background: false, reasoningEffort: "none", maxOutputTokens: 900, timeoutMs: 30_000 });
  return { ok: true, version: ASK_PRO_VERSION, areas: sh.areas, sheet: sh.text, answer: JSON.parse(resp.output_text ?? "{}"), ms: Date.now() - t0 };
}
