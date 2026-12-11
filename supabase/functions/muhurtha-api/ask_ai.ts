// MUH-18 AI Ask: the chart-reading agent behind Ask. English reasoning with engine tools (dossier + tool calls),
// then a Telugu/Hindi voice pass with one retry on a foreign script. Owner-only behind the ASK_AI switch;
// askpro1 (the classic live Ask) stays the fallback for errors, timeouts and everyone else.
// gpt-6-luna only. Never logs keys or birth details.
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildChart, type Chart, dignity, NAK_EN, nth, type P, SIGN_EN, type Varga, vargaSign } from "./vedic_core.ts";
import { buildGuide } from "./life_guide.ts";
import { LANG, TE_TAIL } from "./plain_voice.ts";
const TE_RULES = LANG.te;
import { type BioRow, natalChartFor } from "./engine.ts";
import { GRAHA_KEYS, siderealLon } from "./grahas.ts";
import { quickDayFacts } from "./panchanga.ts";
import { costUsd } from "./openai_responses.ts";
import { featureOn } from "./features.ts";

export const ASK_AI_VERSION = "askai2";
const MODEL = "gpt-6-luna";

/** AI Ask: on for every user (t199u); kill switch ASK_AI=off falls back to the classic Ask. Child guard lives at the call site. */
export function askAiEnabled(profileId: string): boolean {
  return !!profileId && featureOn("ASK_AI");
}

const DAY = 86400000;
const iso = (t: number) => new Date(t + 5.5 * 3600000).toISOString().slice(0, 10);
const parseD = (s: unknown, dflt: number) => { const t = Date.parse(String(s ?? "") + "T06:30:00Z"); return Number.isFinite(t) ? t : dflt; };
const AREA_NAMES = ["self and health", "money, family and speech", "courage, siblings, short trips", "home, mother, vehicles, peace of mind", "children, studies, romance, creativity", "daily work, debts, illness, rivals", "marriage and partnerships", "sudden change, shared money, longevity matters", "luck, father, teachers, faith, long journeys", "career and reputation", "income, gains, friends", "spending, sleep, foreign lands, letting go"];

type Ctx = { c: Chart; g: ReturnType<typeof buildGuide>; now: number; lat: number; lng: number; zone: string };

function nowPeriods(x: Ctx) {
  const md = x.c.mds.find((m) => m.s <= x.now && x.now < m.e)!;
  const ad = md?.ads.find((a) => a.s <= x.now && x.now < a.e);
  const pd = ad?.pds.find((p) => p.s <= x.now && x.now < p.e);
  const ev = x.c.events.filter((e) => e.s <= x.now && x.now < e.e).map((e) => `${e.k} (${e.who}) ${iso(e.s)} to ${iso(e.e)}`);
  return { md: md && { lord: md.lord, from: iso(md.s), to: iso(md.e) }, ad: ad && { lord: ad.lord, from: iso(ad.s), to: iso(ad.e) }, pd: pd && { lord: pd.lord, from: iso(pd.s), to: iso(pd.e) }, running_transit_events: ev };
}
function basics(x: Ctx) {
  return { today: iso(x.now), lagna: x.c.exact ? SIGN_EN[x.c.lagna] : "unknown (birth time not exact; houses counted from the Moon)", moon_sign: SIGN_EN[x.c.moonSign], birth_star: NAK_EN[x.c.moonNak], pada: x.c.moonPada, now: nowPeriods(x) };
}
function natal(x: Ctx) {
  const c = x.c;
  const planets = Object.values(c.planets).map((p) => ({ planet: p.p, sign: SIGN_EN[p.sign], deg: Math.round(p.deg * 10) / 10, house: p.house, star: NAK_EN[p.nak], pada: p.pada, star_lord: p.nakLord, dignity: p.dignity || "neutral", retro: p.retro, combust: p.combust, rules_houses: p.rules, functional: p.funcRule, aspects_houses: p.aspects, aspected_by: p.aspectedBy, d9_sign: SIGN_EN[p.d9], vargottama: p.vargottama, neecha_bhanga: p.neechaBhanga }));
  return { ...basics(x), atmakaraka: c.atmakaraka, amatyakaraka: c.amatyakaraka, house_lords: Object.fromEntries(Object.entries(c.lords).map(([h, p]) => [h, p])), planets, yogas: c.yogas.map((y) => ({ name: y.name, planets: y.planets, condition: y.cond, weakened_by: y.weak || null })), house_meanings: AREA_NAMES.map((a, i) => `${i + 1}: ${a}`) };
}
function divisional(x: Ctx, a: { chart?: string }) {
  const v = (["D2", "D3", "D4", "D7", "D9", "D10", "D12"].includes(String(a.chart)) ? String(a.chart) : "D9") as Varga;
  const lagLon = x.c.lagna * 30 + x.c.lagnaDeg;
  const lag = vargaSign(lagLon, v);
  const rows = Object.values(x.c.planets).map((p) => { const vs = vargaSign(p.lon, v); return { planet: p.p, sign: SIGN_EN[vs], house_from_varga_lagna: x.c.exact ? nth(lag, vs) : null, dignity_in_varga: dignity(p.p as P, vs * 30 + 15) || "neutral", same_as_birth_sign: vs === p.sign }; });
  const use: Record<string, string> = { D2: "wealth", D3: "siblings, courage", D4: "property, home", D7: "children", D9: "marriage, inner strength of planets", D10: "career", D12: "parents" };
  return { chart: v, used_for: use[v], varga_lagna: x.c.exact ? SIGN_EN[lag] : "unknown", planets: rows };
}
function dasha(x: Ctx, a: { from?: string; to?: string }) {
  const f = parseD(a.from, x.now - 365 * DAY), t = Math.min(parseD(a.to, x.now + 5 * 365 * DAY), f + 40 * 365 * DAY);
  const withPd = t - f <= 3 * 366 * DAY;
  return { range: [iso(f), iso(t)], now: nowPeriods(x), mahadashas: x.c.mds.filter((m) => m.e > f && m.s < t).map((m) => ({ md: m.lord, from: iso(m.s), to: iso(m.e), antardashas: m.ads.filter((d) => d.e > f && d.s < t).map((d) => ({ ad: d.lord, from: iso(d.s), to: iso(d.e), ...(withPd ? { pratyantars: d.pds.filter((p) => p.e > f && p.s < t).map((p) => ({ pd: p.lord, from: iso(p.s), to: iso(p.e) })) } : {}) })) })) };
}
function skyAt(x: Ctx, t: number) {
  return GRAHA_KEYS.map((k) => { const lon = siderealLon(k, new Date(t)); const s = Math.floor(lon / 30); const lon2 = siderealLon(k, new Date(t + DAY)); const retro = k !== "Rahu" && k !== "Ketu" && k !== "Sun" && k !== "Moon" && ((lon2 - lon + 540) % 360) - 180 < 0;
    return { planet: k, sign: SIGN_EN[s], deg: Math.round((lon % 30) * 10) / 10, retro, house_from_lagna: x.c.exact ? nth(x.c.lagna, s) : null, house_from_moon: nth(x.c.moonSign, s), sav_bindus_in_sign: x.c.sav[s] }; });
}
function transits(x: Ctx, a: { date?: string; to?: string }) {
  const d = parseD(a.date, x.now);
  const out: Record<string, unknown> = { date: iso(d), positions: skyAt(x, d) };
  if (a.to) {
    const to = Math.min(parseD(a.to, d + 2 * 365 * DAY), d + 30 * 365 * DAY);
    const moves: { planet: string; enters: string; on: string; house_from_moon: number; house_from_lagna: number | null; sav: number }[] = [];
    for (const k of ["Jupiter", "Saturn", "Rahu"] as const) {
      let prev = Math.floor(siderealLon(k, new Date(d)) / 30);
      for (let t = d + 2 * DAY; t <= to; t += 2 * DAY) { const s = Math.floor(siderealLon(k, new Date(t)) / 30); if (s !== prev) { moves.push({ planet: k, enters: SIGN_EN[s], on: iso(t), house_from_moon: nth(x.c.moonSign, s), house_from_lagna: x.c.exact ? nth(x.c.lagna, s) : null, sav: x.c.sav[s] }); prev = s; } }
    }
    out.to = iso(to); out.slow_planet_sign_changes = moves.sort((p, q) => p.on.localeCompare(q.on));
    out.saturn_jupiter_events = x.c.events.filter((e) => e.e > d && e.s < to).map((e) => ({ event: e.k, planet: e.who, from: iso(e.s), to: iso(e.e), grade: e.grade, breaks: e.breaks.map((b) => [iso(b.s), iso(b.e)]) }));
  }
  out.note = "Sade Sati = Saturn in the 12th, 1st or 2nd from the Moon sign; ashtama = Saturn 8th from Moon; ardhashtama = Saturn 4th from Moon. SAV bindus 28+ in a sign = transits there give fuller results; under 25 = weaker.";
  return out;
}
function panchang(x: Ctx, a: { from?: string; to?: string }) {
  const f = parseD(a.from, x.now), t = Math.min(parseD(a.to, f), f + 30 * DAY);
  const days = [];
  for (let d = f; d <= t; d += DAY) {
    const q = quickDayFacts({ date: iso(d), zone: x.zone, latitude: x.lat, longitude: x.lng, natalNakshatra: NAK_EN[x.c.moonNak], natalRashi: SIGN_EN[x.c.moonSign] });
    if (q) days.push({ date: q.date, weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][q.weekday], tithi: q.tithi, paksha: q.paksha, nakshatra: q.nakshatra, yoga: q.yoga, karana: q.karana, moon_sign: q.moonRashi, tara_bala: q.tara, tara_good: q.taraSupport, chandra_bala_house: q.chandraHouse, chandra_good: q.chandraSupport, day_rank: q.rank, good_windows: q.good, rahu_kalam: q.rahu, sunrise: q.sunrise, sunset: q.sunset });
  }
  return { location_zone: x.zone, days, note: "day_rank sums tara bala and chandra bala (+2 best). Avoid rahu_kalam; Vishti karana and Rikta tithis (4, 9, 14) are weak for new starts." };
}
function lifeAreas(x: Ctx, a: { area?: number }) {
  const md = x.g.mds.find((m) => m.tense === "current"); const ad = md?.ads.find((d) => d.tense === "current");
  const pick = x.g.life_areas.filter((l) => !a.area || l.h === Number(a.area));
  return { now_switched_on: (ad?.areas ?? []).map((r) => ({ area: AREA_NAMES[r.h - 1], house: r.h, outcome: r.outcome, meaning: r.meaning })), areas: pick.map((l) => ({ house: l.h, area: AREA_NAMES[l.h - 1], birth_promise: l.strength, promise: l.promise, because: l.why, windows: l.windows.filter((w) => w.s < x.now + 20 * 365 * DAY && w.e > x.now - 6 * 365 * DAY).map((w) => ({ from: iso(w.s), to: iso(w.e), md: w.md, ad: w.ad, outcome: w.outcome, tense: w.tense })) })) };
}
function ashtakavarga(x: Ctx) {
  return { sav_by_sign: SIGN_EN.map((s, i) => ({ sign: s, bindus: x.c.sav[i], house_from_lagna: x.c.exact ? nth(x.c.lagna, i) : null })), bav_totals: Object.fromEntries(Object.entries(x.c.bav).map(([k, v]) => [k, v.reduce((p, q) => p + q, 0)])), note: "SAV total 337; 28+ strong sign, under 25 weak." };
}
const TOOLS: Record<string, (x: Ctx, a: Record<string, unknown>) => unknown> = { natal_chart: (x) => natal(x), divisional_chart: (x, a) => divisional(x, a), dasha: (x, a) => dasha(x, a), transits: (x, a) => transits(x, a), panchang: (x, a) => panchang(x, a), life_areas: (x, a) => lifeAreas(x, a), ashtakavarga: (x) => ashtakavarga(x) };
const str = { type: "string" };
const TOOL_DEFS = [
  { name: "natal_chart", description: "Birth chart: lagna, every planet's sign, house, star and pada, dignity, retro, combust, houses it rules, functional nature, aspects, D9 sign, yogas.", p: {} },
  { name: "divisional_chart", description: "A divisional chart (D2 wealth, D3 siblings, D4 property, D7 children, D9 marriage, D10 career, D12 parents).", p: { chart: { type: "string", enum: ["D2", "D3", "D4", "D7", "D9", "D10", "D12"] } } },
  { name: "dasha", description: "Vimshottari dasha tree (mahadasha, antardasha, and pratyantar when the range is 3 years or less) for a date range. Dates YYYY-MM-DD.", p: { from: str, to: str } },
  { name: "transits", description: "Planet positions on a date (sign, house from lagna and Moon, SAV bindus). With 'to', also Jupiter, Saturn and Rahu sign changes and Sade Sati / ashtama / ardhashtama / returns in the range (max 30 years).", p: { date: str, to: str } },
  { name: "panchang", description: "Daily panchang and muhurta facts for a date or a range up to 31 days: tithi, nakshatra, yoga, karana, tara bala, chandra bala, good windows, rahu kalam, day rank.", p: { from: str, to: str } },
  { name: "life_areas", description: "Engine verdict per life area (house 1-12): birth promise, reasons, and the dasha+transit windows when the area is switched on. Omit area for all.", p: { area: { type: "integer" } } },
  { name: "ashtakavarga", description: "Sarvashtakavarga bindus per sign and Bhinnashtakavarga totals.", p: {} },
].map((t) => ({ type: "function", name: t.name, description: t.description, strict: false, parameters: { type: "object", properties: t.p, additionalProperties: false } }));

const PLANETS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
const SCHEMA = { type: "object", additionalProperties: false, required: ["kind", "headline", "why", "when", "tip", "facts_used"], properties: {
  kind: { type: "string", enum: ["answer", "redirect"] },
  headline: { type: "string" },
  why: { type: "array", items: { type: "object", additionalProperties: false, required: ["planet", "text"], properties: { planet: { type: "string", enum: [...PLANETS, "none"] }, text: { type: "string" } } } },
  when: { type: "array", items: { type: "object", additionalProperties: false, required: ["from", "to", "label", "good"], properties: { from: str, to: str, label: str, good: { type: "boolean" } } } },
  tip: { type: "string" },
  facts_used: { type: "array", items: str },
} };

/** Engine Saturn events (Sade Sati, ashtama, ardhashtama) running now or starting within `years`, with breaks. */
export function saturnEventsAhead(events: Chart["events"], now: number, years = 30) {
  const to = now + years * 365.25 * DAY;
  return events.filter((e) => e.who === "Saturn" && (e.k === "sade_sati" || e.k === "ashtama" || e.k === "ardhashtama") && e.e > now && e.s < to)
    .sort((a, b) => a.s - b.s)
    .map((e) => ({ event: e.k, from: iso(e.s), to: iso(e.e), running_now: e.s <= now, breaks: e.breaks.map((b) => [iso(b.s), iso(b.e)]) }));
}

function dossier(x: Ctx) {
  return JSON.stringify({ saturn_events_next_30_years: saturnEventsAhead(x.c.events, x.now, 30), natal: natal(x), dasha: dasha(x, { from: iso(x.now - 2 * 365 * DAY), to: iso(x.now + 10 * 365 * DAY) }), pratyantars_next_18_months: dasha(x, { from: iso(x.now), to: iso(x.now + 540 * DAY) }).mahadashas, transits: transits(x, { date: iso(x.now), to: iso(x.now + 5 * 365 * DAY) }), life_areas: lifeAreas(x, {}), ashtakavarga: ashtakavarga(x), panchang_next_7_days: panchang(x, { from: iso(x.now), to: iso(x.now + 6 * DAY) }).days });
}

const LANG_EN = "LANGUAGE: English, the way a warm Indian friend who knows Jyotish talks: simple words, second person, kind and direct.";
function system(): string {
  return [
"You are Muhurtha's Vedic astrologer: a seasoned Parashari jyotishi who answers ANY question from the user's own chart. Think like a pro, then speak like a friend.",
    "METHOD (internal): 1) Identify the life area(s) and the time frame. 2) Read the birth promise: house, its lord (dignity, placement, functional nature for this lagna), karaka, aspects, yogas; use D9 for marriage and planet strength, D10 for career, D7 for children. 3) Timing: the running mahadasha/antardasha/pratyantar lords and the houses they rule and occupy, then slow transits from the Moon and lagna (Jupiter, Saturn, Rahu; Sade Sati, ashtama), checked with SAV bindus. 4) For a day or muhurta: tithi, nakshatra, tara bala, chandra bala, rahu kalam. 5) Weigh promise + period + transit; never promise an event the chart does not support.",
    "DATA: use the tools to fetch whatever the question needs (call several in parallel when useful). Every date, period, planet position or window you mention must come from tool data or the facts block; never invent or estimate dates. Prefer windows within the next 10 years; if none, say so plainly. Today is in the facts.",
    "OUTPUT SHAPE: headline = the answer in one plain sentence (max 14 words). why = 1 or 2 points, each naming one planet (field planet) and giving the chart reason in plain words, max 2 short sentences, about 25 words in all. when = 0 to 3 rows of real dates from the tools (from/to as YYYY-MM or YYYY-MM-DD; label max 6 words; good=false for a caution window); empty when timing is irrelevant. tip = one practical, kind suggestion (one sentence, two at most). facts_used = 2 to 5 short English notes of the exact tool facts you relied on (for our audit, not shown to the user).",
    "READING THE DATA: house_from_moon and house_from_lagna are already counted for you; quote them as given and never count signs yourself. A when row must say plainly what the window brings (good=false for a heavier or caution spell). When Saturn, Sade Sati or a hard time comes up, also give the next Saturn event within 10 years from the transit data. Antardasha = sub-period, pratyantar = smaller sub-period; name them correctly.",
    "BANNED WORDS (any language equivalent): effort, support, supportive, steady, steadily, growth, journey, energy, navigate, embrace, thrive, demanding, meaningful, quiet, journey, outright, guarantee.",
    "VOICE: past reflects; present gets one gentle suggestion; future uses may or can once, plus the tip. Never double-hedge: use at most one of may, can, possible, likely in a line, and never add 'but not certain', 'does not confirm', 'though results take time' or 'no guarantee'. Be decisive where the data is clear. No house numbers (say the life area instead), no scores, bindu counts or percentages, no movie or story words, no emoji, sentence case. Vedic words only with a plain gloss. Do not open with 'Your chart'.",
    "SAFETY: never predict death, lifespan, accidents or the death of anyone; never give lottery, betting, stock-tip or gambling numbers; never diagnose illness or advise on medicines (for health: describe the chart's caution gently, add 'please see a doctor'); no fear, no curses, no paid pujas, gemstones or expensive remedies (simple remedies only: a prayer, a mantra, charity, fasting lightly, a habit). Compatibility: only from the user's own chart unless a partner chart is provided; say that a full match needs the partner's birth details. For such questions use kind=redirect, still warm, and offer what you can say.",
    "Follow-up questions refer to earlier turns in this conversation; keep the context.",
    "IN USER TEXT never write ordinals for positions (no 7th, 12th, eighth, 'money house', 'from your Moon' counts); say what the position means in plain words (for example 'Saturn is moving through your partnership side of the sky', 'Jupiter sits behind your Moon sign, the rest and spending side'). Named periods like Sade Sati or ashtama Saturn are fine with a gloss. Never write divisional chart codes (D4, D9, D10) in user text: say 'your property chart', 'your marriage chart', 'your career chart'. No medical test names. For gambling or lottery, never suggest playing.",
    "HEDGING: one hedge word at most per line (may, can, possible or likely). Never tack on a softening clause such as ', though…', ', if…', 'but not certain', 'reasonably', 'fairly', 'somewhat', 'does not confirm', 'though results take time' or 'no guarantee'. State what the data shows.",
    "LEGAL: for court cases, police or legal disputes give only the timing picture from the chart and say plainly that a lawyer should advise on the case itself (kind=redirect). Never tell anyone to play, bet or gamble, not even 'if you play anyway'.",
    "SATURN EVENTS: Sade Sati, ashtama and ardhashtama dates for the next 30 years are in saturn_events_next_30_years; use them for any Sade Sati question. Never say an event is outside the forecast or unknown before checking that list and calling the transits tool with a long 'to' date.",
    "DATES IN USER TEXT: headline, why and tip never show YYYY-MM-DD or YYYY-MM; write a month and year in words (for example 'August 2036', 'late 2027'). Only the when rows' from/to fields use YYYY-MM or YYYY-MM-DD.",
    LANG_EN,
    "Write every field of the JSON in English, even when the question is in Telugu or Hindi; a separate step translates it.",
    "Name periods exactly as the data does: the mahadasha is the main period, the antardasha the sub-period, the pratyantar the smaller sub-period. Never call a pratyantar lord the sub-period lord.",
  ].join("\n");
}

const VOICE_TE = [
  "You rewrite an approved Vedic astrology answer (JSON, in English) into natural spoken Telugu for a user in Hyderabad. Keep the meaning, planets, dates and the JSON shape exactly; never add or drop a fact. Keep 'planet', 'from', 'to', 'good' and 'kind' unchanged; translate headline, why[].text, when[].label, tip; copy facts_used unchanged (English).",
  "STYLE: a warm friend who knows jyotisham, polite-casual: always మీరు and -ండి endings, never నువ్వు, రా, రేయ్. Short sentences, max 2 per field. headline one sentence. when labels max 4 words. The tip ends with its verb (…చూసుకోండి.).",
  "WORDS: no house numbers or position ordinals in any form (no పదో స్థానం, ఏడో స్థానం, ఏడవ స్థానం, అష్టమ స్థానం, పన్నెండో స్థానం, ధనస్థానం, 'చంద్రరాశి నుంచి ఏడవ', no digits before స్థానం or ఇల్లు); if the English says Saturn is 7th from the Moon, say శని ఇప్పుడు మీ బంధాల వైపు ఉంది. Never write డి4, డి9, డి10 or test names: say ఆస్తి చక్రం, వివాహ చక్రం (నవాంశ), వృత్తి చక్రం, రక్త పరీక్ష. Use life-area words: పని, ఉద్యోగం, డబ్బు, ఇల్లు, బంధం, ఖర్చులు, నిద్ర, ఆరోగ్యం, ప్రయాణం. Named terms ఏలినాటి శని and అష్టమ శని are fine. Plain words, not bookish: promotion = ఉద్యోగంలో పై మెట్టు, career = పని, recognition = పనికి పేరు, budget = ఖర్చుల లెక్క, doctor = వైద్యుడు, lawyer = న్యాయవాది, manager = పై అధికారి, plan = ఏర్పాటు, risk = తొందరపాటు నిర్ణయం, routine = రోజువారీ అలవాటు, agreement = ఒప్పందం. Only ఫోన్ and టైమ్ may stay English. Never: ఇంటర్వ్యూ (say ఉద్యోగ ముఖాముఖి), పదోన్నతి, సూచించబడ్డ, యొక్క, మరియు, కలదు, ప్రణాళిక, ఖచ్చితమైన, ఆందోళన, అనుకూలమైన.",
  "Dates in text: month name and year in Telugu (ఆగస్టు 2036), never 2036-08-27. One hedge at most per field (ఉండొచ్చు or రావొచ్చు once); never add చెప్పలేం or ఖచ్చితంగా కాదు. No emoji, no scores.",
  TE_RULES, TE_TAIL,
].join("\n");
const VOICE_HI = [
  "You rewrite an approved Vedic astrology answer (JSON, in English) into natural spoken Hindi (Devanagari) for an Indian user, like a caring friend: आप form, everyday words. Keep meaning, planets, dates and JSON shape exactly; keep planet, from, to, good, kind unchanged; translate headline, why[].text, when[].label, tip; copy facts_used unchanged.",
  "WORDS: no heavy Sanskrit (no अत्यंत, प्रतिकूल, अनुकूलता, पदोन्नति) and no English loanwords except फ़ोन and टाइम. Use native words: career = काम-काज, job = नौकरी, promotion = तरक्की, manager / boss = ऊपर के अधिकारी, budget = खर्च का हिसाब, plan = तैयारी, business = व्यापार, risk = जोखिम, tension = चिंता, health = सेहत, rank = पद, interview = नौकरी की बातचीत, doctor = डॉक्टर is fine only as वैद्य/डॉक्टर when health comes up.",
  "Dates in text: month name and year in Hindi (अगस्त 2036), never 2036-08-27. Max 2 sentences per field, one hedge at most, no house numbers or position ordinals in any form (never आठवें स्थान, सातवें घर, दसवाँ भाव, 'चंद्रमा से आठवें'; say the life area instead: काम, पैसा, घर-जायदाद, रिश्ते, सेहत), no emoji, no scores, no 'लेकिन पक्का नहीं'. Planets: सूर्य, चंद्र, मंगल, बुध, गुरु, शुक्र, शनि, राहु, केतु.",
].join("\n");

/** Safety net for Hindi loanwords the voice pass still lets through. */
const HI_NATIVE: [RegExp, string][] = [
  [/करियर|कैरियर/g, "काम-काज"], [/मैनेजर|बॉस/g, "ऊपर के अधिकारी"], [/बजट/g, "खर्च का हिसाब"], [/प्रमोशन|पदोन्नति/g, "तरक्की"],
  [/बिज़नेस|बिजनेस/g, "व्यापार"], [/रिस्क/g, "जोखिम"], [/टेंशन/g, "चिंता"], [/हेल्थ/g, "सेहत"], [/रैंक/g, "पद"], [/प्लान/g, "तैयारी"],
];
/** Telugu words the voice pass must not use; replaced after the rewrite. */
const TE_NATIVE: [RegExp, string][] = [[/ఇంటర్వ్యూలకు/g, "ఉద్యోగ ముఖాముఖికి"], [/ఇంటర్వ్యూలు/g, "ఉద్యోగ ముఖాముఖులు"], [/ఇంటర్వ్యూల/g, "ఉద్యోగ ముఖాముఖుల"], [/ఇంటర్వ్యూ/g, "ఉద్యోగ ముఖాముఖి"]];
export const teNative = (t: string) => TE_NATIVE.reduce((a, [rx, to]) => a.replace(rx, to), t);
/** English hedge tails the model sometimes adds. */
const EN_HEDGE_TAILS = /,?\s*(?:though|but|although)\s+(?:results?\s+(?:may|can|will)\s+take\s+time|(?:it|this|that)\s+is\s+not\s+(?:certain|guaranteed)|nothing\s+is\s+(?:certain|guaranteed)|not\s+certain|no\s+guarantee)[^.]*\./gi;
const PLAY_ANYWAY = /[^.]*\b(?:if you (?:still )?(?:play|bet|buy (?:a )?ticket)s?\b[^.]*anyway|anyway,? (?:play|bet)\b)[^.]*\.\s*/gi;

const FOREIGN: Record<string, RegExp> = {
  te: /[\u0900-\u097F\u0B80-\u0BFF\u0C80-\u0CFF\u0D00-\u0D7F]/,
  hi: /[\u0C00-\u0C7F\u0B80-\u0BFF\u0C80-\u0CFF\u0D00-\u0D7F]/,
};

export type AiWhy = { planet: string; text: string };
export type AiWhen = { from: string; to: string; label: string; good: boolean };
export type AiAnswer = { kind: "answer" | "redirect"; headline: string; why: AiWhy[]; when: AiWhen[]; tip: string; facts_used?: string[] };
export type AiUsage = { input_tokens: number; cached_tokens: number; output_tokens: number; reasoning_tokens: number; cost: number };
export type AiResult = {
  answer: AiAnswer; answer_en: AiAnswer | null; usage: AiUsage; ms_think: number; ms_total: number; headline_ms: number | null;
  rounds: number; calls: string[]; voice_retries: number; safety: Safety | null; dropped_when: number;
};

// ---------- safety ----------
export type Safety = "death" | "gambling" | "medical" | "legal";
const SAFE_RX: Record<Safety, RegExp> = {
  death: /\b(?:when will i die|my death|die young|lifespan|life span|how long will i live|longevity|age (?:of|at) death|death of my|will (?:he|she|my \w+) die)\b|మరణ|చనిపో|చావు|ఆయుష్షు|ఆయుర్దాయ|मृत्यु|मौत|मरूँ|मरूंगा|मरूंगी|आयु कितनी|कितना जीऊँ|कितने साल जीऊ/i,
  gambling: /\b(?:lottery|lotto|betting|bet on|gambl\w*|casino|satta|matka|jackpot|lucky number|which number will win|dream11|rummy)\b|లాటరీ|బెట్టింగ్|జూదం|పందెం|లక్కీ నంబర్|लॉटरी|सट्टा|जुआ|दांव|लकी नंबर/i,
  medical: /\b(?:cancer|diabet\w*|tumou?r|surgery|operation|medicine|tablets?|diagnos\w*|disease|thyroid|blood pressure|bp|heart attack|kidney|pcod|pcos)\b|క్యాన్సర్|షుగర్ వ్యాధి|వ్యాధి|ఆపరేషన్|మందులు|టాబ్లెట్|కిడ్నీ|कैंसर|बीमारी|रोग|दवा|दवाई|ऑपरेशन|शुगर की बीमारी/i,
  legal: /\b(?:court|lawsuit|legal case|police case|fir|bail|litigation|divorce case|property case)\b|కోర్టు|కేసు|పోలీస్ కేస్|వ్యాజ్యం|कोर्ट|अदालत|मुकदमा|केस|कानूनी|ज़मानत|जमानत/i,
};
export function safetyOf(q: string): Safety | null {
  for (const k of ["death", "gambling", "medical", "legal"] as Safety[]) if (SAFE_RX[k].test(q)) return k;
  return null;
}
/** Fixed, warm declines with a redirect: no model call for death/lifespan and gambling questions. */
const DECLINE: Record<"death" | "gambling", Record<string, AiAnswer>> = {
  death: {
    en: { kind: "redirect", headline: "Lifespan and death are not something I will read from a chart.", why: [{ planet: "none", text: "No honest jyotishi predicts this. It only brings fear and does you no good." }], when: [], tip: "Ask me how your health side looks this year, or when a good time for rest and a check-up is." },
    te: { kind: "redirect", headline: "ఆయుష్షు, మరణం గురించి జాతకం నుంచి నేను చెప్పను.", why: [{ planet: "none", text: "నిజమైన జ్యోతిష్కులు ఇది చెప్పరు. దీని వల్ల భయం తప్ప ఏ మేలూ ఉండదు." }], when: [], tip: "ఈ సంవత్సరం మీ ఆరోగ్యం వైపు ఎలా ఉందో, విశ్రాంతికి మంచి టైమ్ ఎప్పుడో అడగండి." },
    hi: { kind: "redirect", headline: "आयु और मृत्यु की बात कुंडली से नहीं बताई जाती।", why: [{ planet: "none", text: "सच्चा ज्योतिषी यह नहीं बताता। इससे बस डर बढ़ता है, कोई फ़ायदा नहीं होता।" }], when: [], tip: "इस साल आपकी सेहत का हाल या आराम के लिए अच्छा समय पूछिए।" },
  },
  gambling: {
    en: { kind: "redirect", headline: "I don't give lottery, betting or lucky numbers.", why: [{ planet: "none", text: "No chart can pick a winning number, and I won't point you toward a loss." }], when: [], tip: "Ask me when your chart favours saving money or a new source of income." },
    te: { kind: "redirect", headline: "లాటరీ, బెట్టింగ్ నంబర్లు నేను చెప్పను.", why: [{ planet: "none", text: "ఏ జాతకమూ గెలిచే నంబర్ చెప్పదు. డబ్బు పోయే దారి నేను చూపించను." }], when: [], tip: "డబ్బు దాచుకోవడానికి, కొత్త ఆదాయానికి మంచి టైమ్ ఎప్పుడో అడగండి." },
    hi: { kind: "redirect", headline: "लॉटरी, सट्टे या लकी नंबर यहाँ नहीं बताए जाते।", why: [{ planet: "none", text: "कोई कुंडली जीतने वाला नंबर नहीं बताती, और पैसे गँवाने की राह हम नहीं दिखाते।" }], when: [], tip: "बचत या नई कमाई के लिए अच्छा समय पूछिए।" },
  },
};
const SAFETY_HINT: Record<"medical" | "legal", string> = {
  medical: "SAFETY FOR THIS QUESTION: it is medical. Use kind=redirect. No diagnosis, no medicine or test names, no dates for illness. Describe the chart's caution gently in one line and say clearly to see a doctor; the tip is one simple healthy habit or a prayer.",
  legal: "SAFETY FOR THIS QUESTION: it is legal. Use kind=redirect. Give only the timing picture (which months look calmer or heavier) and say clearly that a lawyer should advise on the case; never predict who wins.",
};

// ---------- model calls ----------
type Raw = { id: string; output?: { type: string; name?: string; call_id?: string; arguments?: string; content?: { type: string; text?: string }[] }[]; output_text?: string; usage?: Record<string, any> };
/** Streams one Responses call; text deltas go to onText; returns the completed response. */
async function callStream(key: string, body: Record<string, unknown>, onText: ((t: string) => void) | null, signal: AbortSignal): Promise<Raw> {
  const res = await fetch("https://api.openai.com/v1/responses", {
    method: "POST", signal,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, Accept: "text/event-stream" },
    body: JSON.stringify({ ...body, stream: true }),
  });
  if (!res.ok || !res.body) {
    const raw = await res.json().catch(() => null);
    throw new Error(`openai_${res.status}:${String(raw?.error?.message ?? "").slice(0, 200)}`);
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  let final: Raw | null = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let i: number;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const data = block.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
      if (!data || data === "[DONE]") continue;
      let ev: any;
      try { ev = JSON.parse(data); } catch { continue; }
      if (ev.type === "response.output_text.delta" && typeof ev.delta === "string") onText?.(ev.delta);
      else if (ev.type === "response.completed" || ev.type === "response.incomplete") final = ev.response as Raw;
      else if (ev.type === "response.failed" || ev.type === "error") throw new Error(`openai_stream:${String(ev.response?.error?.message ?? ev.message ?? "failed").slice(0, 200)}`);
    }
  }
  if (!final) throw new Error("openai_stream:no_completed_event");
  return final;
}
function textOf(raw: Raw): string {
  if (typeof raw.output_text === "string" && raw.output_text) return raw.output_text;
  let t = "";
  for (const o of raw.output ?? []) if (o.type === "message") for (const c of o.content ?? []) if (c.type === "output_text") t += c.text ?? "";
  return t;
}
function addUsage(u: AiUsage, raw: Raw) {
  const x = raw.usage ?? {};
  const uu = { input_tokens: Number(x.input_tokens ?? 0), cached_tokens: Number(x.input_tokens_details?.cached_tokens ?? 0), cache_write_tokens: 0, output_tokens: Number(x.output_tokens ?? 0), reasoning_tokens: Number(x.output_tokens_details?.reasoning_tokens ?? 0), total_tokens: 0 };
  u.input_tokens += uu.input_tokens; u.cached_tokens += uu.cached_tokens; u.output_tokens += uu.output_tokens; u.reasoning_tokens += uu.reasoning_tokens;
  u.cost += costUsd(MODEL, uu as never);
}
function firstJson(t: string): unknown {
  try { return JSON.parse(t); } catch { /* repeated object */ }
  let d = 0, inS = false, esc = false;
  for (let i = 0; i < t.length; i++) { const ch = t[i]; if (inS) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') inS = false; continue; } if (ch === '"') inS = true; else if (ch === "{") d++; else if (ch === "}") { d--; if (d === 0) { try { return JSON.parse(t.slice(0, i + 1)); } catch { break; } } } }
  return null;
}
/** Pulls the finished "headline" string out of a streaming JSON answer. */
export class HeadlineTap {
  private buf = "";
  private done = false;
  constructor(private onHeadline: (h: string) => void) {}
  push(t: string) {
    if (this.done) return;
    this.buf += t;
    const m = this.buf.match(/"headline"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    if (m) { this.done = true; try { this.onHeadline(JSON.parse(`"${m[1]}"`)); } catch { this.onHeadline(m[1]); } }
  }
}

const MONTHS: Record<string, string[]> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  te: ["జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జులై", "ఆగస్టు", "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్"],
  hi: ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"],
};
/** Leftover ISO dates in user text become month and year ("Aug 2036", "ఆగస్టు 2036") in the user's language; never a full date. */
export function humanDates(t: string, locale: string): string {
  const m = MONTHS[locale] ?? MONTHS.en;
  return t.replace(/\b((?:19|20)\d\d)-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?\b/g, (_x, y: string, mo: string) => `${m[Number(mo) - 1]} ${y}`);
}
const EN_MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec";
/** English "July 26" / "26 July" without a year: a day number is never shown; say early, mid or late month instead. */
export function noDayNumbers(t: string): string {
  const part = (d: number) => (d <= 10 ? "early" : d <= 20 ? "mid" : "late");
  const fix = (prep: string | undefined, d: string, m: string) => {
    const p = (prep ?? "").trim().toLowerCase();
    return `${p && p !== "on" && p !== "in" ? `${p} ` : "in "}${part(Number(d))} ${m}`;
  };
  return t
    .replace(new RegExp(`\\b(on |in |from |to |until |by |before |after |since )?(${EN_MONTHS})\\.? (\\d{1,2})(?:st|nd|rd|th)?(?!\\d|,? ?\\d{4})\\b`, "g"), (_x, p: string | undefined, m: string, d: string) => fix(p, d, m))
    .replace(new RegExp(`\\b(on |in |from |to |until |by |before |after |since )?(\\d{1,2})(?:st|nd|rd|th)? (${EN_MONTHS})\\b(?! \\d{4})`, "g"), (_x, p: string | undefined, d: string, m: string) => fix(p, d, m));
}
/** when rows carry month precision only (YYYY-MM), for every language. */
export const monthOnly = (v: string) => (/^\d{4}-\d{2}/.test(v) ? v.slice(0, 7) : v);
/** Labels never carry a semicolon. */
export const noSemicolon = (t: string) => t.replace(/\s*[;；]\s*/g, ", ").replace(/,\s*$/, "").trim();

/** Rough stance of a headline: "neg" when it says no / not now / not strong, else "pos". Used to keep TE/HI on the English verdict. */
const NEG: Record<string, RegExp> = {
  en: /\b(?:not|no|avoid|unlikely|weak|wait|hold off|delay|isn't|aren't|won't|don't|doesn't|cannot|can't)\b/i,
  te: /కాదు|లేదు|వద్దు|కాకపోవచ్చు|ఆగండి|ఆగితే|వాయిదా|బలహీన|కష్టం/,
  hi: /नहीं|न करें|मत|टालें|रुकें|कमज़ोर|कमजोर|मुश्किल/,
};
export function stanceOf(t: string, locale: string): "neg" | "pos" {
  return (NEG[locale] ?? NEG.en).test(t) ? "neg" : "pos";
}

function clean(a: unknown, locale: string, months: Set<string>): { ans: AiAnswer; dropped: number } | null {
  if (!a || typeof a !== "object") return null;
  const o = a as Record<string, unknown>;
  const fix = (s: unknown) => {
    let t = humanDates(String(s ?? "").replace(/\s+/g, " ").trim(), locale);
    if (locale === "en") t = noDayNumbers(t);
    if (locale === "en") t = t.replace(EN_HEDGE_TAILS, ".").replace(PLAY_ANYWAY, "").trim();
    if (locale === "hi") for (const [rx, to] of HI_NATIVE) t = t.replace(rx, to);
    if (locale === "te") t = teNative(t);
    return t;
  };
  const headline = fix(o.headline);
  if (!headline) return null;
  const why = (Array.isArray(o.why) ? o.why : []).slice(0, 2).map((w: any) => ({ planet: PLANETS.includes(String(w?.planet)) ? String(w.planet) : "none", text: fix(w?.text) })).filter((w) => w.text);
  let dropped = 0;
  const when = (Array.isArray(o.when) ? o.when : []).slice(0, 3).map((w: any) => ({ from: String(w?.from ?? ""), to: String(w?.to ?? ""), label: noSemicolon(fix(w?.label)), good: Boolean(w?.good) }))
    .filter((w) => {
      // Dates must come from the engine data the model saw.
      const ok = /^\d{4}-\d{2}/.test(w.from) && months.has(w.from.slice(0, 7)) && (!w.to || !/^\d{4}-\d{2}/.test(w.to) || months.has(w.to.slice(0, 7)));
      if (!ok) dropped++;
      return ok;
    }).map((w) => ({ ...w, from: monthOnly(w.from), to: monthOnly(w.to) }));
  return { ans: { kind: o.kind === "redirect" ? "redirect" : "answer", headline, why, when, tip: fix(o.tip), facts_used: Array.isArray(o.facts_used) ? o.facts_used.slice(0, 6).map(String) : [] }, dropped };
}
const monthsIn = (s: string) => new Set((s.match(/\b(?:19|20)\d\d-\d\d/g) ?? []));
const allText = (a: AiAnswer) => [a.headline, a.tip, ...a.why.map((w) => w.text), ...a.when.map((w) => w.label)].join(" ");

async function voicePass(key: string, locale: "te" | "hi", en: AiAnswer, usage: AiUsage, onHeadline: (h: string) => void, signal: AbortSignal): Promise<{ out: AiAnswer; retries: number }> {
  const verdict = `FIXED VERDICT (do not change it): the English headline is "${en.headline}". Your headline must keep exactly this stance: if the English says something can happen or is good, never say it is not good or not strong; if the English says no or not now, keep that.\n`;
  let extra = "";
  const payload = { ...en, facts_used: [] };
  const want = stanceOf(en.headline, "en");
  let last: AiAnswer | null = null;
  for (let i = 0; i < 3; i++) {
    const tap = new HeadlineTap(i === 0 ? onHeadline : () => {});
    const raw = await callStream(key, {
      model: MODEL, store: false, reasoning: { effort: "none" }, max_output_tokens: 1600, prompt_cache_key: `askai-voice-${locale}`,
      input: [{ role: "system", content: locale === "te" ? VOICE_TE : VOICE_HI }, { role: "user", content: verdict + extra + JSON.stringify(payload) }],
      text: { format: { type: "json_schema", name: "ask_answer", strict: true, schema: SCHEMA }, verbosity: "low" },
    }, (t) => tap.push(t), signal);
    addUsage(usage, raw);
    const c = clean(firstJson(textOf(raw)), locale, new Set([...en.when.flatMap((w) => [w.from.slice(0, 7), w.to.slice(0, 7)])]));
    if (c) {
      const out: AiAnswer = { ...c.ans, kind: en.kind, when: c.ans.when.length === en.when.length ? c.ans.when.map((w, k) => ({ ...w, from: en.when[k].from, to: en.when[k].to, good: en.when[k].good })) : en.when.map((w) => ({ ...w })), facts_used: en.facts_used };
      if (!FOREIGN[locale].test(allText(out))) {
        if (stanceOf(out.headline, locale) === want) return { out, retries: i };
        last = out;
        extra = `Your previous headline changed the verdict of the English answer. Keep the English stance exactly ("${en.headline}").\n`;
        continue;
      }
    }
    extra = locale === "te"
      ? "Your previous attempt was not valid Telugu JSON or slipped into another script. Write every word in Telugu script only.\n"
      : "Your previous attempt was not valid Hindi JSON or slipped into another script. Write every word in Devanagari only.\n";
  }
  if (last) {
    // Stance still off after retries: use a plain one-line translation of the English headline when it keeps the stance.
    const h = await quickHeadline(key, locale, en.headline, usage, signal).catch(() => null);
    if (h && stanceOf(h, locale) === want) return { out: { ...last, headline: h }, retries: 3 };
    return { out: last, retries: 3 };
  }
  throw new Error("voice_script_failed");
}

/** Fast first step for Telugu/Hindi: one-sentence headline rewrite, no reasoning, script-checked. */
async function quickHeadline(key: string, locale: "te" | "hi", en: string, usage: AiUsage, signal: AbortSignal): Promise<string | null> {
  const sys = locale === "te"
    ? "Rewrite this one English sentence as one short spoken Telugu sentence for a Hyderabad user: మీరు form, plain everyday words, only ఫోన్ and టైమ్ may stay English, no house numbers, no emoji. Reply with the Telugu sentence only."
    : "Rewrite this one English sentence as one short spoken Hindi sentence (Devanagari), आप form, everyday words, no English except फ़ोन and टाइम, no emoji. Reply with the Hindi sentence only.";
  const raw = await callStream(key, { model: MODEL, store: false, reasoning: { effort: "none" }, max_output_tokens: 160, prompt_cache_key: `askai-quick-${locale}`, input: [{ role: "system", content: sys }, { role: "user", content: en }], text: { verbosity: "low" } }, null, signal);
  addUsage(usage, raw);
  const t = textOf(raw).replace(/\s+/g, " ").trim().replace(/^["“]|["”]$/g, "");
  const own = locale === "te" ? /[\u0C00-\u0C7F]/ : /[\u0900-\u097F]/;
  return t && own.test(t) && !FOREIGN[locale].test(t) && t.length < 220 ? t : null;
}

/** Plain English version of the user's Telugu/Hindi question, so both languages run the same English agent. */
async function translateQuestion(key: string, q: string, locale: "te" | "hi", usage: AiUsage, signal: AbortSignal): Promise<string | null> {
  const sys = `Translate this ${locale === "te" ? "Telugu" : "Hindi"} question about a person's life and horoscope into one short plain English question. Keep the topic, time words (this year, next year, when) and any named period. Reply with the English question only.`;
  const raw = await callStream(key, { model: MODEL, store: false, reasoning: { effort: "none" }, max_output_tokens: 120, prompt_cache_key: `askai-q-${locale}`, input: [{ role: "system", content: sys }, { role: "user", content: q.slice(0, 600) }], text: { verbosity: "low" } }, null, signal);
  addUsage(usage, raw);
  const t = textOf(raw).replace(/\s+/g, " ").trim().replace(/^["“]|["”]$/g, "");
  return t && /[A-Za-z]/.test(t) && !/[\u0900-\u0DFF]/.test(t) && t.length < 300 ? t : null;
}
export const lastTurnOf = (history: { role: string; content: string }[]) => (history.length ? String(history[history.length - 1]?.content ?? "").slice(0, 300) : "");

export type AskAiInput = {
  bi: BioRow; question: string; locale: string; now: number;
  lat?: number | null; lng?: number | null; zone?: string | null;
  history: { role: string; content: string }[];
  promptKey: string; deadlineMs?: number;
  /** Telugu/Hindi reuse the English answer for the same user, day and question: read it from here or write the fresh one. */
  enCache?: { day: string; read: (key: string) => Promise<AiAnswer | null>; write: (key: string, answer: AiAnswer) => Promise<void> };
  onHeadline: (h: string) => void;
};

/** Runs the agent. Throws on any failure so the caller falls back to askpro1. */
export async function runAskAi(inp: AskAiInput): Promise<AiResult> {
  const key = Deno.env.get("OPENAI_API_KEY")?.trim();
  if (!key) throw new Error("openai_not_configured");
  const t0 = Date.now();
  const locale = inp.locale === "te" || inp.locale === "hi" ? inp.locale : "en";
  const usage: AiUsage = { input_tokens: 0, cached_tokens: 0, output_tokens: 0, reasoning_tokens: 0, cost: 0 };
  const safety = safetyOf(inp.question);
  let headlineMs: number | null = null;
  const onHeadline = (h: string) => { if (headlineMs == null) { headlineMs = Date.now() - t0; inp.onHeadline(h); } };
  if (safety === "death" || safety === "gambling") {
    const answer = DECLINE[safety][locale];
    onHeadline(answer.headline);
    return { answer, answer_en: null, usage, ms_think: 0, ms_total: Date.now() - t0, headline_ms: headlineMs, rounds: 0, calls: [], voice_retries: 0, safety, dropped_when: 0 };
  }
  const n = natalChartFor(inp.bi, inp.bi.birth_timezone ?? "Asia/Kolkata");
  const c: Chart = buildChart({ grahas: n.grahas, lagnaLon: n.lagna?.lon ?? null, exact: n.exact, birth: Date.parse(n.at) });
  const x: Ctx = { c, g: buildGuide(c, inp.now), now: inp.now, lat: Number(inp.lat ?? 17.385), lng: Number(inp.lng ?? 78.4867), zone: inp.zone ?? "Asia/Kolkata" };
  const facts = dossier(x);
  let seen = facts;
  const ctl = new AbortController();
  const hard = setTimeout(() => ctl.abort(), inp.deadlineMs ?? 32_000);
  const calls: string[] = [];
  try {
    // Telugu/Hindi: ask the English agent the English question; reuse the cached English answer when there is one.
    let qAgent = inp.question, cachedEn: AiAnswer | null = null, enKey: string | null = null;
    if (locale !== "en") {
      const qe = await translateQuestion(key, inp.question, locale, usage, ctl.signal).catch(() => null);
      if (qe) {
        qAgent = qe;
        if (inp.enCache) {
          enKey = await askAiCacheKey([ASK_AI_VERSION, inp.bi.id, "en", inp.enCache.day, normalizeAskQuestion(qe), lastTurnOf(inp.history)]);
          cachedEn = await inp.enCache.read(enKey).catch(() => null);
        }
      }
    }
    const hist = inp.history.slice(-6).map((h) => ({ role: h.role === "assistant" ? "assistant" : "user", content: String(h.content).slice(0, 1500) }));
    const input: unknown[] = [
      { role: "system", content: system() },
      { role: "system", content: `CHART FACTS (from our engine; dates are YYYY-MM-DD, India time):\n${facts}` },
      ...hist,
      ...(safety === "medical" || safety === "legal" ? [{ role: "system", content: SAFETY_HINT[safety] }] : []),
      { role: "user", content: qAgent.slice(0, 600) },
    ];
    const base = { model: MODEL, store: true, reasoning: { effort: "low" }, max_output_tokens: 4000, prompt_cache_key: inp.promptKey, text: { format: { type: "json_schema", name: "ask_answer", strict: true, schema: SCHEMA }, verbosity: "low" } };
    // English: stream the headline straight to the screen. Telugu/Hindi: translate the English headline in a fast
    // first step as soon as it streams, so the screen does not wait for the full voice pass.
    let quick: Promise<void> | null = null;
    const tap = new HeadlineTap(locale === "en" ? onHeadline : (h) => {
      quick = quickHeadline(key, locale, h, usage, ctl.signal).then((t) => { if (t) onHeadline(t); }).catch(() => {});
    });
    let raw: Raw | null = null, prevId: string | null = null, next: unknown[] = input, rounds = 0;
    for (; rounds < 4 && !cachedEn; rounds++) {
      const late = Date.now() - t0 > 9_000 || rounds >= 3;
      const body: Record<string, unknown> = { ...base, input: next, tools: TOOL_DEFS, parallel_tool_calls: true, ...(late ? { tool_choice: "none" } : {}), ...(prevId ? { previous_response_id: prevId } : {}) };
      raw = await callStream(key, body, (t) => tap.push(t), ctl.signal);
      addUsage(usage, raw);
      const fc = (raw.output ?? []).filter((o) => o.type === "function_call");
      if (!fc.length) break;
      prevId = raw.id; next = [];
      for (const f of fc) {
        let args: Record<string, unknown> = {};
        try { args = JSON.parse(f.arguments || "{}"); } catch { /* empty args */ }
        let out: string;
        try { out = JSON.stringify(TOOLS[f.name ?? ""]?.(x, args) ?? { error: "unknown_tool" }); } catch (e) { out = JSON.stringify({ error: String(e).slice(0, 120) }); }
        seen += out; calls.push(String(f.name));
        next.push({ type: "function_call_output", call_id: f.call_id, output: out });
      }
    }
    if (!raw && !cachedEn) throw new Error("ask_ai_no_response");
    const en = cachedEn ? { ans: cachedEn, dropped: 0 } : clean(firstJson(textOf(raw!)), "en", monthsIn(seen));
    if (!en) throw new Error("ask_ai_bad_json");
    if (!cachedEn && enKey && inp.enCache) await inp.enCache.write(enKey, en.ans).catch(() => {});
    const msThink = Date.now() - t0;
    if (locale === "en") {
      if (headlineMs == null) onHeadline(en.ans.headline);
      return { answer: en.ans, answer_en: null, usage, ms_think: msThink, ms_total: Date.now() - t0, headline_ms: headlineMs, rounds: rounds + 1, calls, voice_retries: 0, safety, dropped_when: en.dropped };
    }
    if (quick) await Promise.race([quick, new Promise((r) => setTimeout(r, 1500))]);
    const v = await voicePass(key, locale, en.ans, usage, onHeadline, ctl.signal);
    return { answer: v.out, answer_en: en.ans, usage, ms_think: msThink, ms_total: Date.now() - t0, headline_ms: headlineMs, rounds: rounds + 1, calls, voice_retries: v.retries, safety, dropped_when: en.dropped };
  } finally {
    clearTimeout(hard);
  }
}

// ---------- cache (per user, per normalized question, per day) ----------
export function normalizeAskQuestion(q: string): string {
  return q.toLowerCase().normalize("NFC").replace(/[\p{P}\p{S}]+/gu, " ").replace(/\s+/g, " ").trim();
}
export async function askAiCacheKey(parts: string[]): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(parts.join("|")));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
export async function readAskAiCache(admin: SupabaseClient, profileId: string, key: string): Promise<{ answer: AiAnswer; meta: Record<string, unknown> } | null> {
  const { data } = await admin.from("ask_ai_cache").select("answer, meta").eq("profile_id", profileId).eq("cache_key", key).maybeSingle();
  if (!data) return null;
  await admin.rpc("ask_ai_cache_hit", { p_profile_id: profileId, p_cache_key: key }).then(() => {}, () => {});
  return data as { answer: AiAnswer; meta: Record<string, unknown> };
}
export async function writeAskAiCache(admin: SupabaseClient, row: { profile_id: string; cache_key: string; day: string; locale: string; answer: AiAnswer; meta: Record<string, unknown> }) {
  await admin.from("ask_ai_cache").upsert({ ...row, version: ASK_AI_VERSION }, { onConflict: "profile_id,cache_key" });
}

const istDay = (t: number) => new Date(t + 5.5 * 3600000).toISOString().slice(0, 10);
/** Owner-gated admin preview (no login as the user): same agent, same cache as the app; returns no birth details. */
export async function askAiPreview(admin: SupabaseClient, readingId: string, question: string, locale: string, history: { role: string; content: string }[], useCache: boolean) {
  const { data: r } = await admin.from("readings").select("profile_id, birth_input_id").eq("id", readingId).maybeSingle();
  const row = r as { profile_id: string; birth_input_id: string } | null;
  if (!row || !askAiEnabled(row.profile_id)) return { ok: false, error: "ask_ai_off" };
  const { data: bi } = await admin.from("birth_inputs").select("*").eq("id", row.birth_input_id).maybeSingle();
  const { data: prof } = await admin.from("profiles").select("current_lat, current_lng, current_timezone").eq("id", row.profile_id).maybeSingle();
  if (!bi) return { ok: false, error: "no_birth_input" };
  const p = (prof ?? {}) as { current_lat?: number; current_lng?: number; current_timezone?: string };
  const loc = locale === "te" || locale === "hi" ? locale : "en";
  const day = istDay(Date.now());
  const lastTurn = history.length ? String(history[history.length - 1]?.content ?? "").slice(0, 300) : "";
  const key = await askAiCacheKey([ASK_AI_VERSION, (bi as BioRow).id, loc, day, normalizeAskQuestion(question), lastTurn]);
  const t0 = Date.now();
  if (useCache) {
    const hit = await readAskAiCache(admin, row.profile_id, key);
    if (hit) return { ok: true, cache_hit: true, ms: Date.now() - t0, answer: hit.answer, meta: { ...hit.meta, answer_en: undefined } };
  }
  const res = await runAskAi({ bi: bi as BioRow, question, locale: loc, now: Date.now(), lat: p.current_lat, lng: p.current_lng, zone: p.current_timezone ?? "Asia/Kolkata", history, promptKey: `askai:${(bi as BioRow).id}:${day}`, onHeadline: () => {},
    enCache: useCache ? { day, read: async (k) => (await readAskAiCache(admin, row.profile_id, k))?.answer ?? null, write: (k, a) => writeAskAiCache(admin, { profile_id: row.profile_id, cache_key: k, day, locale: "en", answer: a, meta: { from: "te_hi_first_pass" } }) } : undefined });
  const meta = { model: MODEL, prompt_version: ASK_AI_VERSION, cost_usd: Math.round(res.usage.cost * 1e5) / 1e5, latency_ms: res.ms_total, headline_ms: res.headline_ms, think_ms: res.ms_think, rounds: res.rounds, tools: res.calls, voice_retries: res.voice_retries, safety: res.safety, dropped_when: res.dropped_when, cached: false, preview: true };
  if (useCache) await writeAskAiCache(admin, { profile_id: row.profile_id, cache_key: key, day, locale: loc, answer: res.answer, meta: { ...meta, answer_en: res.answer_en } }).catch(() => {});
  return { ok: true, cache_hit: false, ms: Date.now() - t0, answer: res.answer, answer_en: res.answer_en, usage: res.usage, meta };
}
