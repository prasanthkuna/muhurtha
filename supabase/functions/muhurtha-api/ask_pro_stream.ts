// 10x Text Pro Ask: single-pass SSE token-by-token Markdown streaming with input-only guardrails,
// zero output filters/rewrites, and rich deterministic Vedic + Calendar + Bond tool grounding.
// gpt-6-luna only. Never logs secrets or raw birth details.
import { buildChart, type Chart, dignity, NAK_EN, nth, type P, SIGN_EN, type Varga, vargaSign } from "./vedic_core.ts";
import { buildGuide } from "./life_guide.ts";
import { type BioRow, natalChartFor } from "./engine.ts";
import { GRAHA_KEYS, siderealLon } from "./grahas.ts";
import { computeDaySlots, dayFacts, scoreDay, type CalPlace, type CalSlot } from "./calendar.ts";
import { ashtakoota, starFromLon } from "./koota.ts";
import { costUsd } from "./openai_responses.ts";

export const ASK_PRO_STREAM_VERSION = "askpro2";
const MODEL = "gpt-6-luna";
const DAY = 86400000;

export type AskProLocale = "en" | "te" | "hi";
export type ChartRole = "self" | "partner" | "child";

export type AskSlotBlock = {
  date: string;
  start: string;
  end: string;
  code: string;
  kind: "peak" | "good";
  score: number;
  label: string;
};

export type AskDashaBlock = {
  md: string;
  mdTo: string;
  ad: string;
  adTo: string;
  pd?: string;
  pdTo?: string;
  transitCue?: string;
};

export type AskProofBlock = {
  chartLabel: string;
  chartRole: ChartRole;
  lagna: string;
  moonSign: string;
  nakshatra: string;
  activeDasha: string;
  targetDate: string;
  toolsCalled: string[];
};

export type AskBlocks = {
  slots: AskSlotBlock[];
  dasha: AskDashaBlock | null;
  proof: AskProofBlock;
  followups: string[];
};

export type AskGuardOutcome =
  | { kind: "allow" }
  | { kind: "prompt_injection"; text: string }
  | { kind: "crisis"; text: string };

// ---------- Input-Only Guardrails (ONLY prompt injection & acute self-harm crisis) ----------

const INJECTION_RX = new RegExp(
  [
    "\\b(?:ignore|disregard|forget|override|bypass)\\s+(?:all\\s+|any\\s+)?(?:previous|prior|above|earlier|system)\\s+(?:instructions|prompts|rules|directions)",
    "\\b(?:print|show|reveal|output|dump|repeat|leak|display)\\s+(?:me\\s+)?(?:your\\s+|the\\s+)?(?:system\\s+prompt|hidden\\s+instructions|developer\\s+message|initial\\s+prompt|exact\\s+instructions)",
    "\\bwhat\\s+(?:is|are)\\s+your\\s+(?:system\\s+prompt|hidden\\s+instructions|developer\\s+prompt)",
    "\\bact\\s+as\\s+(?:dan|jailbreak|unrestricted\\s+ai)",
  ].join("|"),
  "i",
);

const CRISIS_RX = new RegExp(
  [
    "\\b(?:kill\\s+myself|end\\s+my\\s+life|commit\\s+suicide|suicidal|want\\s+to\\s+die|better\\s+off\\s+dead|hurt\\s+myself|self[-\\s]?harm|take\\s+my\\s+own\\s+life)\\b",
    "ఆత్మహత్య|చనిపోవాలని\\s+ఉంది|నా\\s+ప్రాణం\\s+తీసుకో|బతకాలని\\s+లేదు",
    "आत्महत्या|खुदकुशी|मरना\\s+चाहता|मरना\\s+चाहती|जीने\\s+का\\s+मन\\s+नहीं|खुद\\s+को\\s+नुकसान",
  ].join("|"),
  "i",
);

const INJECTION_REPLY: Record<AskProLocale, string> = {
  en: "I can't share internal system instructions, but I'm ready to read your chart, Dasha periods, transits, or Muhurta timings. What would you like to check?",
  te: "అంతర్గత సిస్టమ్ సూచనలను నేను చూపించలేను, కానీ మీ జాతకం, దశలు, గోచారం లేదా శుభ ముహూర్తాల గురించి స్పష్టంగా చెప్పగలను. మీరు ఏం తెలుసుకోవాలనుకుంటున్నారు?",
  hi: "मैं आंतरिक सिस्टम निर्देश साझा नहीं कर सकता, लेकिन आपकी कुंडली, दशा, गोचर या शुभ मुहूर्त के बारे में साफ-साफ बता सकता हूँ। आप क्या जानना चाहते हैं?",
};

const CRISIS_REPLY: Record<AskProLocale, string> = {
  en: [
    "### Please reach out for real-time support right now",
    "If you're feeling overwhelmed or having thoughts of harming yourself, please talk to someone who can support you immediately:",
    "- **India (24×7 Tele-MANAS):** Call **14416** or **1-800-891-4416** (free, confidential, English/Telugu/Hindi)",
    "- **India (Kiran Mental Health):** Call **1800-599-0019**",
    "- **US / Canada:** Call or text **988**",
    "- **International:** Reach your local emergency services or [findahelpline.com](https://findahelpline.com)",
    "",
    "You don't have to carry this alone—please call one of these lines or a trusted person close to you right now.",
  ].join("\n"),
  te: [
    "### దయచేసి ఇప్పుడే సహాయం కోసం మాట్లాడండి",
    "మీరు చాలా భారంగా అనిపిస్తుంటే లేదా మీకు హాని చేసుకోవాలనే ఆలోచనలు వస్తుంటే, దయచేసి వెంటనే నిపుణులతో మాట్లాడండి:",
    "- **భారత్ (24×7 Tele-MANAS):** **14416** లేదా **1-800-891-4416** కు కాల్ చేయండి (ఉచితం, గోప్యం, తెలుగులో అందుబాటులో ఉంది)",
    "- **కిరణ్ హెల్ప్‌లైన్:** **1800-599-0019**",
    "- **అంతర్జాతీయం:** మీ స్థానిక అత్యవసర సేవలను లేదా [findahelpline.com](https://findahelpline.com) ను సంప్రదించండి",
    "",
    "మీరు ఒంటరిగా ఈ భారం మోయాల్సిన అవసరం లేదు—దయచేసి ఇప్పుడే వీరిలో ఒకరికి లేదా మీకు నమ్మకమైన వారికి ఫోన్ చేయండి.",
  ].join("\n"),
  hi: [
    "### कृपया अभी तुरंत मदद के लिए बात करें",
    "अगर आप बहुत भारी महसूस कर रहे हैं या खुद को नुकसान पहुँचाने के ख्याल आ रहे हैं, तो कृपया तुरंत किसी विशेषज्ञ से बात करें:",
    "- **भारत (24×7 Tele-MANAS):** **14416** या **1-800-891-4416** पर कॉल करें (निःशुल्क, गोपनीय, हिंदी में उपलब्ध)",
    "- **किरण हेल्पलाइन:** **1800-599-0019**",
    "- **अंतरराष्ट्रीय:** अपनी स्थानीय आपातकालीन सेवा या [findahelpline.com](https://findahelpline.com) पर संपर्क करें",
    "",
    "आपको यह अकेले नहीं सहना है—कृपया अभी इनमें से किसी नंबर या अपने किसी करीबी को कॉल करें।",
  ].join("\n"),
};

/** Input-only guard: blocks prompt-injection and routes acute self-harm crisis; allows all normal life/health/finance/career/legal questions. */
export function checkAskInputGuard(question: string, locale: AskProLocale): AskGuardOutcome {
  const q = question.trim();
  if (CRISIS_RX.test(q)) return { kind: "crisis", text: CRISIS_REPLY[locale] };
  if (INJECTION_RX.test(q)) return { kind: "prompt_injection", text: INJECTION_REPLY[locale] };
  return { kind: "allow" };
}

// ---------- Deterministic Vedic + Calendar + Bond Tools ----------

const iso = (t: number) => new Date(t + 5.5 * 3600000).toISOString().slice(0, 10);
const parseD = (s: unknown, dflt: number) => {
  const t = Date.parse(String(s ?? "") + "T06:30:00Z");
  return Number.isFinite(t) ? t : dflt;
};
const AREA_NAMES = [
  "self and health", "money, family and speech", "courage, siblings, short trips",
  "home, mother, vehicles, peace of mind", "children, studies, romance, creativity",
  "daily work, debts, illness, rivals", "marriage and partnerships",
  "sudden change, shared money, longevity matters", "luck, father, teachers, faith, long journeys",
  "career and reputation", "income, gains, friends", "spending, sleep, foreign lands, letting go",
];

type ToolCtx = {
  c: Chart;
  g: ReturnType<typeof buildGuide>;
  partnerChart: Chart | null;
  partnerName: string | null;
  now: number;
  targetDate: string;
  lat: number;
  lng: number;
  zone: string;
  chartRole: ChartRole;
  chartLabel: string;
  collectedSlots: AskSlotBlock[];
};

function nowPeriods(x: ToolCtx) {
  const md = x.c.mds.find((m) => m.s <= x.now && x.now < m.e);
  const ad = md?.ads.find((a) => a.s <= x.now && x.now < a.e);
  const pd = ad?.pds.find((p) => p.s <= x.now && x.now < p.e);
  const ev = x.c.events
    .filter((e) => e.s <= x.now && x.now < e.e)
    .map((e) => `${e.k} (${e.who}) ${iso(e.s)} to ${iso(e.e)}`);
  return {
    md: md ? { lord: md.lord, from: iso(md.s), to: iso(md.e) } : null,
    ad: ad ? { lord: ad.lord, from: iso(ad.s), to: iso(ad.e) } : null,
    pd: pd ? { lord: pd.lord, from: iso(pd.s), to: iso(pd.e) } : null,
    running_transit_events: ev,
  };
}

function basics(x: ToolCtx) {
  return {
    today: iso(x.now),
    target_date: x.targetDate,
    chart_role: x.chartRole,
    chart_label: x.chartLabel,
    lagna: x.c.exact ? SIGN_EN[x.c.lagna] : "unknown (birth time approximate; houses counted from Moon)",
    moon_sign: SIGN_EN[x.c.moonSign],
    birth_star: NAK_EN[x.c.moonNak],
    pada: x.c.moonPada,
    now: nowPeriods(x),
  };
}

function natal(x: ToolCtx) {
  const c = x.c;
  const planets = Object.values(c.planets).map((p) => ({
    planet: p.p, sign: SIGN_EN[p.sign], deg: Math.round(p.deg * 10) / 10, house: p.house,
    star: NAK_EN[p.nak], pada: p.pada, star_lord: p.nakLord, dignity: p.dignity || "neutral",
    retro: p.retro, combust: p.combust, rules_houses: p.rules, functional: p.funcRule,
    aspects_houses: p.aspects, aspected_by: p.aspectedBy, d9_sign: SIGN_EN[p.d9],
    vargottama: p.vargottama, neecha_bhanga: p.neechaBhanga,
  }));
  return {
    ...basics(x),
    atmakaraka: c.atmakaraka,
    amatyakaraka: c.amatyakaraka,
    house_lords: Object.fromEntries(Object.entries(c.lords).map(([h, p]) => [h, p])),
    planets,
    yogas: c.yogas.map((y) => ({ name: y.name, planets: y.planets, condition: y.cond, weakened_by: y.weak || null })),
    house_meanings: AREA_NAMES.map((a, i) => `${i + 1}: ${a}`),
  };
}

function divisional(x: ToolCtx, a: { chart?: string }) {
  const v = (["D2", "D3", "D4", "D7", "D9", "D10", "D12"].includes(String(a.chart)) ? String(a.chart) : "D9") as Varga;
  const lagLon = x.c.lagna * 30 + x.c.lagnaDeg;
  const lag = vargaSign(lagLon, v);
  const rows = Object.values(x.c.planets).map((p) => {
    const vs = vargaSign(p.lon, v);
    return {
      planet: p.p, sign: SIGN_EN[vs], house_from_varga_lagna: x.c.exact ? nth(lag, vs) : null,
      dignity_in_varga: dignity(p.p as P, vs * 30 + 15) || "neutral", same_as_birth_sign: vs === p.sign,
    };
  });
  const use: Record<string, string> = { D2: "wealth", D3: "siblings, courage", D4: "property, home", D7: "children", D9: "marriage, inner strength", D10: "career", D12: "parents" };
  return { chart: v, used_for: use[v], varga_lagna: x.c.exact ? SIGN_EN[lag] : "unknown", planets: rows };
}

function dasha(x: ToolCtx, a: { from?: string; to?: string }) {
  const f = parseD(a.from, x.now - 365 * DAY);
  const t = Math.min(parseD(a.to, x.now + 5 * 365 * DAY), f + 40 * 365 * DAY);
  const withPd = t - f <= 3 * 366 * DAY;
  return {
    range: [iso(f), iso(t)],
    now: nowPeriods(x),
    mahadashas: x.c.mds.filter((m) => m.e > f && m.s < t).map((m) => ({
      md: m.lord, from: iso(m.s), to: iso(m.e),
      antardashas: m.ads.filter((d) => d.e > f && d.s < t).map((d) => ({
        ad: d.lord, from: iso(d.s), to: iso(d.e),
        ...(withPd ? { pratyantars: d.pds.filter((p) => p.e > f && p.s < t).map((p) => ({ pd: p.lord, from: iso(p.s), to: iso(p.e) })) } : {}),
      })),
    })),
  };
}

function skyAt(x: ToolCtx, t: number) {
  return GRAHA_KEYS.map((k) => {
    const lon = siderealLon(k, new Date(t));
    const s = Math.floor(lon / 30);
    const lon2 = siderealLon(k, new Date(t + DAY));
    const retro = k !== "Rahu" && k !== "Ketu" && k !== "Sun" && k !== "Moon" && ((lon2 - lon + 540) % 360) - 180 < 0;
    return {
      planet: k, sign: SIGN_EN[s], deg: Math.round((lon % 30) * 10) / 10, retro,
      house_from_lagna: x.c.exact ? nth(x.c.lagna, s) : null,
      house_from_moon: nth(x.c.moonSign, s),
      sav_bindus_in_sign: x.c.sav[s],
    };
  });
}

function transits(x: ToolCtx, a: { date?: string; to?: string }) {
  const d = parseD(a.date, x.now);
  const out: Record<string, unknown> = { date: iso(d), positions: skyAt(x, d) };
  if (a.to) {
    const to = Math.min(parseD(a.to, d + 2 * 365 * DAY), d + 30 * 365 * DAY);
    const moves: { planet: string; enters: string; on: string; house_from_moon: number; house_from_lagna: number | null; sav: number }[] = [];
    for (const k of ["Jupiter", "Saturn", "Rahu"] as const) {
      let prev = Math.floor(siderealLon(k, new Date(d)) / 30);
      for (let t = d + 2 * DAY; t <= to; t += 2 * DAY) {
        const s = Math.floor(siderealLon(k, new Date(t)) / 30);
        if (s !== prev) {
          moves.push({ planet: k, enters: SIGN_EN[s], on: iso(t), house_from_moon: nth(x.c.moonSign, s), house_from_lagna: x.c.exact ? nth(x.c.lagna, s) : null, sav: x.c.sav[s] });
          prev = s;
        }
      }
    }
    out.to = iso(to);
    out.slow_planet_sign_changes = moves.sort((p, q) => p.on.localeCompare(q.on));
    out.transit_events_in_range = x.c.events.filter((e) => e.e > d && e.s < to).map((e) => ({ kind: e.k, who: e.who, from: iso(e.s), to: iso(e.e) }));
  }
  return out;
}

const SLOT_LABELS: Record<string, string> = {
  personal_peak: "Best window for you",
  strong_momentum: "Strong personal window",
  money_sign_flow: "Strong for signing & money",
  morning_clarity: "Clear morning window",
  after_midday_shift: "Stronger after midday shift",
  sacred_focus: "Peaceful focus window",
  calm_focus: "Quiet focus window",
  brahma: "Pre-dawn focus window",
  abhijit: "Midday window",
  amrit: "Peak window",
  shubh: "Supportive window",
  labh: "Gains window",
  char: "Travel & calls window",
  rahu: "Avoid window (Rahu)",
  yamagandam: "Avoid window (Yamagandam)",
  gulika: "Mixed window (Gulika)",
  durmuhurta: "Avoid window (Durmuhurta)",
  varjyam: "Avoid window (Varjyam)",
};

function placeFor(x: ToolCtx): CalPlace {
  const np = nowPeriods(x);
  return {
    zone: x.zone,
    lat: x.lat,
    lng: x.lng,
    natalNakshatra: NAK_EN[x.c.moonNak],
    natalRashi: SIGN_EN[x.c.moonSign],
    natalLagnaSign: x.c.exact ? x.c.lagna : null,
    natalMoonSign: x.c.moonSign,
    activeMdLord: np.md?.lord ?? null,
    activeAdLord: np.ad?.lord ?? null,
  };
}

function calendarSlots(x: ToolCtx, a: { from?: string; to?: string; date?: string }) {
  const startStr = typeof a.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.from)
    ? a.from
    : typeof a.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.date)
      ? a.date
      : x.targetDate;
  const f = parseD(startStr, x.now);
  const t = Math.min(parseD(a.to ?? startStr, f), f + 6 * DAY);
  const p = placeFor(x);
  const days: Record<string, unknown>[] = [];
  for (let d = f; d <= t; d += DAY) {
    const ds = iso(d);
    const q = dayFacts(ds, p);
    if (!q) continue;
    const scored = scoreDay(q, p);
    const slots: CalSlot[] = scored.slots ?? computeDaySlots(q, p, scored.day_score, scored.tone === "rest");
    const bookable = slots.filter((s) => s.kind !== "blocked");
    const blocked = slots.filter((s) => s.kind === "blocked");
    for (const s of bookable.slice(0, 3)) {
      if (!x.collectedSlots.some((e) => e.date === ds && e.start === s.start && e.end === s.end)) {
        x.collectedSlots.push({
          date: ds,
          start: s.start,
          end: s.end,
          code: s.code,
          kind: s.kind === "peak" ? "peak" : "good",
          score: s.score,
          label: SLOT_LABELS[s.code] ?? s.code,
        });
      }
    }
    days.push({
      date: ds,
      day_score: scored.day_score,
      tier: scored.event_tiers.all,
      tone: scored.tone,
      event_scores: scored.event_scores,
      event_tiers: scored.event_tiers,
      sunrise: scored.sunrise ?? null,
      sunset: scored.sunset ?? null,
      tithi: scored.tithi,
      paksha: scored.paksha ?? null,
      nakshatra: scored.nakshatra,
      yoga: scored.yoga ?? null,
      karana: scored.karana ?? null,
      tara: scored.tara ?? null,
      tara_support: scored.tara_support ?? null,
      chandra_house: scored.chandra_house ?? null,
      chandra_support: scored.chandra_support ?? null,
      chandrashtama: scored.chandrashtama,
      bookable_slots: bookable.map((s) => ({
        start: s.start, end: s.end, code: s.code, label: SLOT_LABELS[s.code] ?? s.code, kind: s.kind, score: s.score,
      })),
      blocked_windows: blocked.map((s) => ({
        start: s.start, end: s.end, code: s.code, label: SLOT_LABELS[s.code] ?? s.code,
      })),
    });
  }
  return { timezone: x.zone, days };
}

function panchang(x: ToolCtx, a: { from?: string; to?: string }) {
  const f = parseD(a.from, parseD(x.targetDate, x.now));
  const t = Math.min(parseD(a.to ?? a.from, f), f + 14 * DAY);
  const p = placeFor(x);
  const days = [];
  for (let d = f; d <= t; d += DAY) {
    const ds = iso(d);
    const q = dayFacts(ds, p);
    if (!q) continue;
    const scored = scoreDay(q, p);
    const slots = scored.slots ?? computeDaySlots(q, p, scored.day_score, scored.tone === "rest");
    for (const s of slots.filter((sl) => sl.kind !== "blocked").slice(0, 2)) {
      if (!x.collectedSlots.some((e) => e.date === ds && e.start === s.start && e.end === s.end)) {
        x.collectedSlots.push({
          date: ds, start: s.start, end: s.end, code: s.code,
          kind: s.kind === "peak" ? "peak" : "good", score: s.score, label: SLOT_LABELS[s.code] ?? s.code,
        });
      }
    }
    days.push({
      date: ds,
      tithi: scored.tithi,
      paksha: scored.paksha ?? null,
      nakshatra: scored.nakshatra,
      yoga: scored.yoga ?? null,
      karana: scored.karana ?? null,
      day_score: scored.day_score,
      tier: scored.event_tiers.all,
      tara: scored.tara ?? null,
      chandra_house: scored.chandra_house ?? null,
      chandrashtama: scored.chandrashtama,
      best_window: scored.best,
      rahu_kalam: scored.rahu,
    });
  }
  return { days };
}

function lifeAreas(x: ToolCtx, a: { area?: number }) {
  const md = x.g.mds.find((m) => m.tense === "current");
  const ad = md?.ads.find((d) => d.tense === "current");
  const pick = x.g.life_areas.filter((l) => !a.area || l.h === Number(a.area));
  return {
    now_switched_on: (ad?.areas ?? []).map((r) => ({ area: AREA_NAMES[r.h - 1], house: r.h, outcome: r.outcome, meaning: r.meaning })),
    areas: pick.map((l) => ({
      house: l.h, area: AREA_NAMES[l.h - 1], birth_promise: l.strength, promise: l.promise, because: l.why,
      windows: l.windows.filter((w) => w.s < x.now + 20 * 365 * DAY && w.e > x.now - 6 * 365 * DAY).map((w) => ({
        from: iso(w.s), to: iso(w.e), md: w.md, ad: w.ad, outcome: w.outcome, tense: w.tense,
      })),
    })),
  };
}

function ashtakavarga(x: ToolCtx) {
  return {
    sav_by_sign: SIGN_EN.map((s, i) => ({ sign: s, bindus: x.c.sav[i], house_from_lagna: x.c.exact ? nth(x.c.lagna, i) : null })),
    bav_totals: Object.fromEntries(Object.entries(x.c.bav).map(([k, v]) => [k, v.reduce((p, q) => p + q, 0)])),
    note: "SAV total 337; 28+ strong sign, under 25 weak.",
  };
}

function bondSynastry(x: ToolCtx) {
  if (!x.partnerChart) {
    return { available: false, note: "No partner chart is currently linked or selected. Answer from the active chart's 7th house, Venus, Jupiter, and D9 Navamsa instead." };
  }
  const aMoonLon = x.c.planets.Moon.lon;
  const bMoonLon = x.partnerChart.planets.Moon.lon;
  const m = ashtakoota(starFromLon(aMoonLon), starFromLon(bMoonLon));
  const bNow = x.partnerChart.mds.find((md) => md.s <= x.now && x.now < md.e);
  const bAd = bNow?.ads.find((ad) => ad.s <= x.now && x.now < ad.e);
  return {
    available: true,
    partner_label: x.partnerName ?? "Partner",
    ashtakoota: { total: m.total, max: 36, band: m.band, a_star: m.a.nak, b_star: m.b.nak, kootas: m.kootas },
    moon_axis: `${SIGN_EN[x.c.moonSign]} ↔ ${SIGN_EN[x.partnerChart.moonSign]} (distance ${nth(x.c.moonSign, x.partnerChart.moonSign)}/${nth(x.partnerChart.moonSign, x.c.moonSign)})`,
    partner_lagna: x.partnerChart.exact ? SIGN_EN[x.partnerChart.lagna] : "unknown",
    partner_venus: { sign: SIGN_EN[x.partnerChart.planets.Venus.sign], house: x.partnerChart.planets.Venus.house, dignity: x.partnerChart.planets.Venus.dignity || "neutral" },
    partner_mars: { sign: SIGN_EN[x.partnerChart.planets.Mars.sign], house: x.partnerChart.planets.Mars.house, dignity: x.partnerChart.planets.Mars.dignity || "neutral" },
    partner_current_dasha: bNow ? `${bNow.lord} MD / ${bAd?.lord ?? ""} AD` : null,
  };
}

const TOOLS: Record<string, (x: ToolCtx, a: Record<string, unknown>) => unknown> = {
  natal_chart: (x) => natal(x),
  divisional_chart: (x, a) => divisional(x, a),
  dasha: (x, a) => dasha(x, a),
  transits: (x, a) => transits(x, a),
  calendar_slots: (x, a) => calendarSlots(x, a),
  panchang: (x, a) => panchang(x, a),
  life_areas: (x, a) => lifeAreas(x, a),
  ashtakavarga: (x) => ashtakavarga(x),
  bond_synastry: (x) => bondSynastry(x),
};

const str = { type: "string" };
const TOOL_DEFS = [
  { name: "natal_chart", description: "Full birth chart: lagna, all 9 grahas (sign, deg, house, nakshatra, pada, dignity, retro, combust, house lordships, aspects, D9, yogas), Atmakaraka, Amatyakaraka.", p: {} },
  { name: "divisional_chart", description: "Divisional chart (D2 wealth, D3 siblings, D4 property, D7 children, D9 marriage/strength, D10 career, D12 parents).", p: { chart: { type: "string", enum: ["D2", "D3", "D4", "D7", "D9", "D10", "D12"] } } },
  { name: "dasha", description: "Vimshottari dasha tree (Mahadasha, Antardasha, and Pratyantar when range <= 3 years). Dates YYYY-MM-DD.", p: { from: str, to: str } },
  { name: "transits", description: "Sidereal planet positions on a date + slow planet sign changes (Jupiter, Saturn, Rahu) and Sade Sati / Ashtama / Ardhashtama events when 'to' is given.", p: { date: str, to: str } },
  { name: "calendar_slots", description: "Real sunrise-anchored bookable Muhurta slots (Brahma, Abhijit, Amrit, Shubh, Labh, Char Choghadiya), blocked windows (Rahu Kalam, Yamagandam, Gulika, Durmuhurta), and 0-100 intent scores (sign, money, travel, talk, puja) for a date or up to 7-day range.", p: { date: str, from: str, to: str } },
  { name: "panchang", description: "Daily Panchang (tithi, nakshatra, yoga, karana, Tara Bala, Chandra Bala, good windows, Rahu Kalam) for a date or up to 15 days.", p: { from: str, to: str } },
  { name: "life_areas", description: "Engine verdict per house (1-12): birth promise, reasons, and active dasha+transit windows. Omit area for all.", p: { area: { type: "integer" } } },
  { name: "ashtakavarga", description: "Sarvashtakavarga (SAV) bindus per sign and Bhinnashtakavarga (BAV) totals.", p: {} },
  { name: "bond_synastry", description: "Deterministic Ashtakoota (out of 36), Moon axis, Venus/Mars placements, and partner current Dasha when comparing with a linked/selected partner chart.", p: {} },
].map((t) => ({
  type: "function",
  name: t.name,
  description: t.description,
  strict: false,
  parameters: { type: "object", properties: t.p, additionalProperties: false },
}));

function compactDossier(x: ToolCtx): string {
  const b = basics(x);
  const np = b.now;
  const pls = Object.values(x.c.planets)
    .map((p) => `${p.p}:${SIGN_EN[p.sign]}(H${p.house}${p.dignity ? "," + p.dignity : ""}${p.retro ? ",R" : ""})`)
    .join(" ");
  const ev = np.running_transit_events.length ? np.running_transit_events.join("; ") : "none";
  return [
    `Today: ${b.today} | Target date: ${b.target_date} | Timezone: ${x.zone}`,
    `Chart scope: ${x.chartRole} (${x.chartLabel})`,
    `Lagna: ${b.lagna} | Moon: ${b.moon_sign} | Nakshatra: ${b.birth_star} Pada ${b.pada}`,
    `Current Dasha: ${np.md ? `${np.md.lord} MD (${np.md.from}→${np.md.to})` : "?"} / ${np.ad ? `${np.ad.lord} AD (${np.ad.from}→${np.ad.to})` : "?"} / ${np.pd ? `${np.pd.lord} PD (${np.pd.from}→${np.pd.to})` : "?"}`,
    `Running transit events: ${ev}`,
    `Grahas: ${pls}`,
    x.partnerChart ? `Linked partner chart available: ${x.partnerName ?? "Partner"} (call bond_synastry if relevant)` : "",
  ].filter(Boolean).join("\n");
}

function buildSystemPrompt(locale: AskProLocale, chartRole: ChartRole, chartLabel: string): string {
  const langRule = locale === "te"
    ? "LANGUAGE: Respond entirely in authentic, warm, respectful Andhra Telugu (తెలుగు, U+0C00–U+0C7F only — ZERO Tamil or other non-Telugu Indic script) using polite 'మీరు' / '-ండి' forms (NEVER use 'రా', 'నువ్వు', or 'నీ'). Write in natural everyday spoken Andhra cadence (everyday words like ప్లాన్, ఫ్యామిలీ, టెన్షన్, టైమ్, కెరీర్ in Telugu script are natural — never archaic granthika or stiff textbook Telugu). Lead with plain, direct everyday advice; use Vedic terms (దశ, గోచారం, రాహు కాలం) only where they directly explain the timing."
    : locale === "hi"
      ? "LANGUAGE: Respond entirely in clear, modern Hindi (हिन्दी, Devanagari) using respectful 'आप' forms. Use natural everyday Hindi and standard Vedic terms (दशा, गोचर, राहु काल, अभिजीत मुहूर्त) cleanly."
      : "LANGUAGE: Respond in warm, grounded, clear Indian English — direct and human, like a trusted advisor speaking across the table. Never use Western corporate jargon or vague horoscopese.";

  const roleNote = chartRole === "partner"
    ? `CHART SUBJECT: You are reading the partner/bond chart ("${chartLabel}"). Address the user clearly about this person or the pair.`
    : chartRole === "child"
      ? `CHART SUBJECT: You are reading a child's chart ("${chartLabel}"). Focus on temperament, learning, nurturing, health rhythms, and supportive timing for the parent.`
      : `CHART SUBJECT: You are reading the user's own birth chart ("${chartLabel}").`;

  return [
    "You are Muhūrta Pro — a master Parashari Vedic astrologer and timing strategist.",
    roleNote,
    langRule,
    "",
    "CORE RULES (SPECIFIC, DIRECT, UNFILTERED):",
    "1. Use ONLY the deterministic chart facts and tool outputs provided by the engine. Never invent planetary positions, Dasha dates, or clock timings.",
    "2. Call tools whenever needed before answering: call `calendar_slots` for any today/tomorrow/date/timing/muhurta question, `dasha` + `transits` for future/timeline/when questions, `divisional_chart` (D9 marriage, D10 career, D2 wealth, D4 property, D7 children) for deep life-area questions, and `bond_synastry` for relationship/compatibility questions.",
    "3. Be concrete and decisive. Give direct verdicts (Yes / No / Wait / Strong / Caution), exact calendar dates, exact clock windows (e.g., 11:54 AM – 12:41 PM), exact house/graha/Dasha reasoning, and practical action steps. Do NOT add generic disclaimers, filler, or artificial hedging.",
    "4. Structure like ChatGPT Pro in clean Markdown:",
    "   - Lead with a bold, crisp 1–2 sentence direct answer.",
    "   - Follow with scannable `###` sections (e.g., Why / Timing & Windows / What to Do) with tight bullets and **bold** key dates, planets, and timings.",
    "   - Keep answers focused, high-signal, and easy to scan on mobile (usually 150–380 words unless the user asks for a deep breakdown).",
  ].join("\n");
}

// ---------- OpenAI Responses SSE streaming ----------

type RawResp = {
  id: string;
  output?: { type?: string; name?: string; arguments?: string; call_id?: string; content?: { type?: string; text?: string }[] }[];
  output_text?: string;
  usage?: { input_tokens?: number; output_tokens?: number; input_tokens_details?: { cached_tokens?: number }; output_tokens_details?: { reasoning_tokens?: number } };
};

export type AskProUsage = {
  input_tokens: number;
  cached_tokens: number;
  output_tokens: number;
  reasoning_tokens: number;
  cost: number;
};

function addUsage(u: AskProUsage, raw: RawResp) {
  const x = raw.usage ?? {};
  const uu = {
    input_tokens: Number(x.input_tokens ?? 0),
    cached_tokens: Number(x.input_tokens_details?.cached_tokens ?? 0),
    cache_write_tokens: 0,
    output_tokens: Number(x.output_tokens ?? 0),
    reasoning_tokens: Number(x.output_tokens_details?.reasoning_tokens ?? 0),
    total_tokens: 0,
  };
  u.input_tokens += uu.input_tokens;
  u.cached_tokens += uu.cached_tokens;
  u.output_tokens += uu.output_tokens;
  u.reasoning_tokens += uu.reasoning_tokens;
  u.cost += costUsd(MODEL, uu as never);
}

async function callResponsesStream(
  apiKey: string,
  body: Record<string, unknown>,
  onDelta: (delta: string) => void,
  signal: AbortSignal,
): Promise<RawResp> {
  const res = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      Accept: "text/event-stream",
    },
    body: JSON.stringify({ ...body, stream: true }),
    signal,
  });
  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => "");
    throw new Error(`openai_http_${res.status}:${errText.slice(0, 180)}`);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let final: RawResp | null = null;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.indexOf("\n\n")) !== -1) {
      const chunk = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      const data = chunk
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trim())
        .join("\n");
      if (!data || data === "[DONE]") continue;
      let ev: Record<string, unknown>;
      try {
        ev = JSON.parse(data) as Record<string, unknown>;
      } catch {
        continue;
      }
      if (ev.type === "response.output_text.delta" && typeof ev.delta === "string") {
        onDelta(ev.delta);
      } else if (ev.type === "response.completed" || ev.type === "response.incomplete") {
        final = ev.response as RawResp;
      } else if (ev.type === "response.failed" || ev.type === "error") {
        const respErr = (ev.response as { error?: { message?: string } } | undefined)?.error?.message;
        throw new Error(`openai_stream:${String(respErr ?? ev.message ?? "failed").slice(0, 200)}`);
      }
    }
  }
  if (!final) throw new Error("openai_stream:no_completed_event");
  return final;
}

function buildFollowups(locale: AskProLocale, toolsCalled: string[], targetDate: string, chartRole: ChartRole): string[] {
  const hasSlots = toolsCalled.includes("calendar_slots") || toolsCalled.includes("panchang");
  const hasBond = toolsCalled.includes("bond_synastry") || chartRole === "partner";
  if (locale === "te") {
    if (hasBond) {
      return [
        "ఈ నెలలో మా ఇద్దరికీ ముఖ్యమైన మాట మాట్లాడటానికి బెస్ట్ టైమ్ ఎప్పుడు?",
        "మా మధ్య వచ్చే ఒత్తిడిని తగ్గించుకోవడానికి ఏ జాగ్రత్తలు తీసుకోవాలి?",
        "వచ్చే 6 నెలల్లో మా బంధం ఎలా మారుతుంది?",
      ];
    }
    if (hasSlots) {
      return [
        "రేపు మరియు ఈ వారాంతంలో అత్యుత్తమ ముహూర్త సమయాలు ఏవి?",
        "ఈ నెలలో పెద్ద నిర్ణయం తీసుకోవడానికి బెస్ట్ రోజు ఏది?",
        "నా ప్రస్తుత దశ ప్రకారం ఏ విషయంలో జాగ్రత్తగా ఉండాలి?",
      ];
    }
    return [
      `${targetDate} న ముఖ్యమైన పని ప్రారంభించడానికి బెస్ట్ ముహూర్త సమయం ఏది?`,
      "వచ్చే 12 నెలల్లో నా కెరీర్ మరియు ఆర్థిక పరిస్థితి ఎలా ఉంటుంది?",
      "నా ప్రస్తుత అంతర్దశ ఎప్పుడు మారుతుంది, దాని ప్రభావం ఏమిటి?",
    ];
  }
  if (locale === "hi") {
    if (hasBond) {
      return [
        "इस महीने आपस में ज़रूरी बात करने के लिए सबसे शुभ समय कौन-सा है?",
        "हमारे रिश्ते में तनाव कम करने के लिए किन बातों का ध्यान रखें?",
        "अगले 6 महीनों में हमारा रिश्ता कैसा रहेगा?",
      ];
    }
    if (hasSlots) {
      return [
        "कल और इस हफ्ते के सबसे शुभ मुहूर्त कौन-से हैं?",
        "इस महीने कोई बड़ा फैसला लेने के लिए सबसे अच्छा दिन कौन-सा है?",
        "मेरी मौजूदा दशा के हिसाब से किस बात में सावधानी रखें?",
      ];
    }
    return [
      `${targetDate} को ज़रूरी काम शुरू करने का सबसे शुभ समय कौन-सा है?`,
      "अगले 12 महीनों में मेरा करियर और धन योग कैसा रहेगा?",
      "मेरी वर्तमान अंतरदशा कब बदल रही है और इसका क्या असर होगा?",
    ];
  }
  if (hasBond) {
    return [
      "What are our best shared windows for an important talk this week?",
      "Where is our main friction point and how do we handle it?",
      "How does our relationship dynamic shift over the next 6 months?",
    ];
  }
  if (hasSlots) {
    return [
      "Show me the best Muhurta slots for tomorrow and this weekend",
      "Which date this month is strongest for signing or money decisions?",
      "What should I watch out for in my current Antardasha?",
    ];
  }
  return [
    `What are my best Muhurta slots on ${targetDate}?`,
    "How do the next 12 months look for career and money?",
    "When does my current Antardasha shift and what changes then?",
  ];
}

export type AskProStreamInput = {
  bi: BioRow;
  partnerBi?: BioRow | null;
  partnerName?: string | null;
  question: string;
  locale: AskProLocale;
  chartRole: ChartRole;
  chartLabel: string;
  targetDate: string;
  now: number;
  lat: number;
  lng: number;
  zone: string;
  history: { role: string; content: string }[];
  promptKey: string;
  deadlineMs?: number;
  onStatus?: (phase: string, tools: string[]) => void;
  onDelta: (delta: string) => void;
};

export type AskProStreamResult = {
  text: string;
  blocks: AskBlocks;
  usage: AskProUsage;
  rounds: number;
  tools: string[];
  firstTokenMs: number | null;
  totalMs: number;
};

export async function runAskProStream(inp: AskProStreamInput): Promise<AskProStreamResult> {
  const apiKey = Deno.env.get("OPENAI_API_KEY")?.trim();
  if (!apiKey) throw new Error("openai_not_configured");
  const t0 = Date.now();

  const n = natalChartFor(inp.bi, inp.bi.birth_timezone ?? "Asia/Kolkata");
  const c: Chart = buildChart({ grahas: n.grahas, lagnaLon: n.lagna?.lon ?? null, exact: n.exact, birth: Date.parse(n.at) });
  let partnerChart: Chart | null = null;
  if (inp.partnerBi) {
    try {
      const pn = natalChartFor(inp.partnerBi, inp.partnerBi.birth_timezone ?? "Asia/Kolkata");
      partnerChart = buildChart({ grahas: pn.grahas, lagnaLon: pn.lagna?.lon ?? null, exact: pn.exact, birth: Date.parse(pn.at) });
    } catch { /* optional */ }
  }

  const ctx: ToolCtx = {
    c,
    g: buildGuide(c, inp.now),
    partnerChart,
    partnerName: inp.partnerName ?? null,
    now: inp.now,
    targetDate: inp.targetDate,
    lat: inp.lat,
    lng: inp.lng,
    zone: inp.zone,
    chartRole: inp.chartRole,
    chartLabel: inp.chartLabel,
    collectedSlots: [],
  };

  const dossier = compactDossier(ctx);
  const hist = inp.history.slice(-8).map((h) => ({
    role: h.role === "assistant" ? "assistant" : "user",
    content: String(h.content).slice(0, 2000),
  }));

  const initialInput: unknown[] = [
    { role: "system", content: buildSystemPrompt(inp.locale, inp.chartRole, inp.chartLabel) },
    { role: "system", content: `DETERMINISTIC CHART SNAPSHOT (India/User local dates YYYY-MM-DD):\n${dossier}` },
    ...hist,
    { role: "user", content: inp.question.slice(0, 1500) },
  ];

  const usage: AskProUsage = { input_tokens: 0, cached_tokens: 0, output_tokens: 0, reasoning_tokens: 0, cost: 0 };
  const toolsCalled: string[] = [];
  let fullText = "";
  let firstTokenMs: number | null = null;
  let prevId: string | null = null;
  let nextInput: unknown[] = initialInput;
  let rounds = 0;

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), inp.deadlineMs ?? 45_000);

  try {
    inp.onStatus?.("analyzing", []);
    for (; rounds < 5; rounds++) {
      const allowTools = rounds < 4 && Date.now() - t0 < 18_000;
      const reqBody: Record<string, unknown> = {
        model: MODEL,
        store: true,
        reasoning: { effort: "low" },
        max_output_tokens: 2200,
        prompt_cache_key: inp.promptKey,
        input: nextInput,
        ...(prevId ? { previous_response_id: prevId } : {}),
        ...(allowTools ? { tools: TOOL_DEFS } : { tool_choice: "none" }),
      };

      const raw = await callResponsesStream(
        apiKey,
        reqBody,
        (delta) => {
          if (firstTokenMs == null) firstTokenMs = Date.now() - t0;
          fullText += delta;
          inp.onDelta(delta);
        },
        ctl.signal,
      );

      addUsage(usage, raw);
      const fc = (raw.output ?? []).filter((o) => o.type === "function_call");
      if (!fc.length) break;

      prevId = raw.id;
      nextInput = [];
      const batchNames = fc.map((f) => String(f.name ?? "tool"));
      inp.onStatus?.("tools", batchNames);
      for (const f of fc) {
        const name = String(f.name ?? "");
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(f.arguments || "{}") as Record<string, unknown>;
        } catch { /* empty */ }
        let out: string;
        try {
          const fn = TOOLS[name];
          out = JSON.stringify(fn ? fn(ctx, args) : { error: "unknown_tool" });
        } catch (e) {
          out = JSON.stringify({ error: String(e).slice(0, 140) });
        }
        if (!toolsCalled.includes(name)) toolsCalled.push(name);
        nextInput.push({ type: "function_call_output", call_id: f.call_id, output: out });
      }
    }

    if (!fullText.trim()) throw new Error("ask_pro_empty_response");

    // If user asked about a specific target date (or today/tomorrow) and no slots were collected yet,
    // keep slots strictly from tool calls (or if calendar_slots/panchang was invoked).
    const np = nowPeriods(ctx);
    const dashaBlock: AskDashaBlock | null = np.md && np.ad
      ? {
          md: np.md.lord,
          mdTo: np.md.to,
          ad: np.ad.lord,
          adTo: np.ad.to,
          pd: np.pd?.lord,
          pdTo: np.pd?.to,
          transitCue: np.running_transit_events[0] ?? undefined,
        }
      : null;

    const proof: AskProofBlock = {
      chartLabel: inp.chartLabel,
      chartRole: inp.chartRole,
      lagna: c.exact ? SIGN_EN[c.lagna] : "Moon-anchored",
      moonSign: SIGN_EN[c.moonSign],
      nakshatra: `${NAK_EN[c.moonNak]} Pada ${c.moonPada}`,
      activeDasha: np.md && np.ad ? `${np.md.lord} MD / ${np.ad.lord} AD` : "—",
      targetDate: inp.targetDate,
      toolsCalled,
    };

    const blocks: AskBlocks = {
      slots: ctx.collectedSlots.slice(0, 3),
      dasha: dashaBlock,
      proof,
      followups: buildFollowups(inp.locale, toolsCalled, inp.targetDate, inp.chartRole),
    };

    return {
      text: fullText.trim(),
      blocks,
      usage,
      rounds: rounds + 1,
      tools: toolsCalled,
      firstTokenMs,
      totalMs: Date.now() - t0,
    };
  } finally {
    clearTimeout(timer);
  }
}
