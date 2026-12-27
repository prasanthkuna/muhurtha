import { resolveWindow } from "./birth_resolution.ts";
import { nakshatraMetaFromSiderealLon as nakMetaBR } from "./ephemeris.ts";
import { sweepDecode6 } from "./decode_v6.ts";
import { ASK_PRO_RULES, askProAllowed, askProSheet, chartForBio } from "./ask_pro.ts";
import { type AiAnswer, ASK_AI_VERSION, askAiCacheKey, askAiEnabled, normalizeAskQuestion, readAskAiCache, runAskAi, writeAskAiCache } from "./ask_ai.ts";
import { ASK_PRO_STREAM_VERSION, checkAskInputGuard, runAskProStream, type AskBlocks, type AskProLocale, type ChartRole } from "./ask_pro_stream.ts";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { birthCertainty } from "./birth_certainty.ts";
import { estimateTimeline, type TimelineEstimate } from "./timeline_estimate.ts";
import { nakshatraIndex, NAKSHATRAS as VIM_NAKSHATRAS } from "./vimshottari.ts";
import { DateTime } from "luxon";
import { antardashaFallbackCopy, plainPeriodLabel } from "./copy.ts";
import { resolveBirthPlace, resolveCoordinates } from "./geo_resolver.ts";
import { attachNatalLuckToContent, buildNatalLuck } from "./natal_luck.ts";
import { sunriseSunset } from "./solar.ts";
import { dayWindows, evaluateDay, fullPanchang, type QuickDayFacts, quickDayFacts } from "./panchanga.ts";
import { buildForecast } from "./forecast.ts";
import { AD_THEME, horaLord, horaTheme, nakGoodFor, nakMeaning, taraMeaning, tithiBase, tithiGoodFor, tithiMeaning, yogaMeaning } from "./meanings.ts";
import { planDayAngles } from "./angles.ts";
import { grahasAt, natalGrahas } from "./grahas.ts";
import { buildChartPack } from "./jyotisha.ts";
import { buildStory, chartFacts, readingV4Enabled } from "./reading_v4.ts";
import { enrichChapters, readingV5Enabled } from "./reading_v5.ts";
import { SCREEN_JOB, starName, valueMeaning } from "./engine_copy.ts";
import { localizeGrahaNames } from "./planner.ts";
import { scoreDay } from "./calendar.ts";
import {
  BOND_ACTIONS,
  type BondDeps,
  bondMomentsFor,
  type BioLite,
  calendarDayForBirth,
  personFrom,
  moonDatesForBirth,
  handleBondAction,
  prepareBondMonths,
  sweepPairReadings,
} from "./bond.ts";
import {
  ADULT_AREAS,
  BANNED_PHRASES,
  buildReadingView,
  CHILD_AREAS,
  legacyPackToV2,
  READING_SCHEMA_VERSION,
  sanitizeContent,
  validateContent,
  WEEKDAYS,
  type V2ChapterFact,
  type V2DayFact,
  type V2Facts,
  type V2Meanings,
  type V2PeriodFact,
  type V2WeekdayFact,
  type V2WindowFact,
} from "./reading_v2.ts";
import {
  advanceJob,
  findReading,
  jobProgress,
  latestJob,
  logLlmCall,
  startReading,
  sweepReadingJobs,
  sweepFillsV4,
  writeChaptersV4,
  type JobProgress,
  type JobRow,
  type ReadingRow,
  type ReadyHook,
} from "./reading_jobs.ts";
import { createResponse, llmConfigured, providerOf, readingModel, streamResponse, type ResponseObject } from "./openai_responses.ts";
import {
  allowedDates, chartCard, classifyQuestion, followupChips, guardText, JsonFieldStream, LIVE_PROMPT_VERSION, liveAskSchema,
  liveSystem, liveUserMessage, normalizeScreen, StreamGuard, alienScript, type GuardHit, type LiveLocale, type LiveContextInput, type LiveWindow,
} from "./live_ai.ts";
import { BOND_TERMS, glossEntry } from "./glossary.ts";
import { isQuotaCap, isTransientLlmError } from "./llm_policy.ts";
import { ASK_V2_PROMPT_VERSION, askWithLlm, normalizeQuestion, type AskContext, type AskLlmAnswer } from "./ask_v2.ts";
import { type PushVerdict, sendReadingReadyToProfile } from "./push.ts";
import {
  PRESET_PREFS,
  previewPushForProfile,
  pushConfigured,
  sendTestToProfile,
  vapidPublicKey,
  type PushPreset,
} from "./push.ts";
import { accountPrefs, explicitPrefs, validPushEndpoint, validSubscriptionKeys, validTimezone, UUID_RE, CLOCK_RE } from "./notification_controls.ts";
import {
  allAntardashasFromMahadashas,
  antardashasInMahadasha,
  type AdSegment,
  type MdSegment,
  recentAntardashasClipped,
  segmentAt,
  segmentAtAntardasha,
  vimshottariLordsAt,
  vimshottariMahadashas,
} from "./vimshottari.ts";
import { ageAt, ageYears, lifeTimelineRows } from "./timeline_window.ts";
import {
  moonSiderealLongitudeDeg,
  nakshatraPadaFromSiderealLon,
  siderealMetaFromNameOrMoon,
  sunTropicalLongitudeDeg,
} from "./ephemeris.ts";
import { generateJourneyLlmCards, generateProofLlmCards } from "./journey_llm.ts";
import {
  CONTENT_PROMPT_VERSION,
  generateNarrativeCopy,
} from "./content_llm.ts";
import { ASK_PROMPT_VERSION } from "./ask_llm.ts";
import { formatAskWindow, normalizeAskTemplates, resolveAskFromPack, type AskAnswerCopy } from "./ask_pack.ts";
import { type AskLocale, askSources, askTopic, groundedFallback, personalExplain, verdictCard } from "./ask_grounded.ts";
import {
  BIRTH_PACK_VERSION,
  type BirthIntelligencePackContent,
  getPackScreensReady,
  packHasLlmReadingBody,
  type PackJourneyPhase,
  type PackRangeCard,
  type PackTimingWindowCopy,
  type PackTodayCard,
  validateBirthPackQuality,
} from "./birth_intelligence_pack.ts";
import {
  advanceBirthPackPhases,
  BIRTH_PACK_PHASE_ORDER,
  birthPackPhasesRemaining,
  isPhaseAdvanceLocked,
  nextBirthPackPhase,
} from "./birth_pack_multiturn.ts";
import { fallbackPackStrings } from "./fallback_pack_copy.ts";
import {
  buildFactSignature,
  buildPhasePlan,
  buildPurposePlan,
  buildRangePlan,
  buildTodayPlan,
  type GenerationProvenance,
  type PhasePlan,
  PLANNER_VERSION,
} from "./planner.ts";
import {
  buildPersonalizationKernel,
  KERNEL_VERSION,
  type PersonalizationKernel,
} from "./personalization_kernel.ts";
import { buildShareCard } from "./share_copy.ts";
import { verifyRevenueCatSubscription } from "./revenuecat_verify.ts";
import {
  applySubscriptionEntity,
  ensurePlan,
  isPlanCode,
  PRO_PLANS,
  razorpayConfig,
  type RazorpaySubscriptionEntity,
  rzp,
  verifyCheckoutSignature,
} from "./razorpay.ts";
import {
  type AppLocale,
  normalizeLocale,
  rashiDisplay,
  rashiKeyFromSiderealLon,
  westernSignDisplayFromTropicalLon,
} from "./vedic_labels.ts";
import {
  inferLifeSignals,
  intentFingerprint,
} from "./inferred_life_signals.ts";

const ENGINE_V = "v5";
const JOURNEY_LOOKBACK_YEARS = 15;
const DEFAULT_LAT = 19.076;
const BIRTH_EDIT_TYPO_MS = 15 * 60_000;
const BIRTH_EDIT_LIMIT_30 = 2;
const BIRTH_EDIT_LIMIT_365 = 5;
const DEFAULT_LNG = 72.8777;
const NARRATIVE_CACHE_VERSION = 12;
const PACK_DAILY_DAYS = 30;
const PACK_WEEKLY_WEEKS = 8;
const PACK_MONTHLY_MONTHS = 12;
/** Daily limits (IST calendar day). Pro Ask is a fair-use cap, not a sales limit. */
const LIMITS = {
  free: { ask: 3, timing_check: 3, timing_find: 3 },
  pro: { ask: 30, timing_check: null, timing_find: null },
} as const;
type QuotaFeature = "ask" | "timing_check" | "timing_find";
const PACK_GENERATION_STALE_MS = 10 * 60 * 1000;
/** Empty `{}` generating rows reclaim after this — unblocks stuck LLM tasks. */
const PACK_GENERATION_EMPTY_STALE_MS = 3 * 60 * 1000;
const PACK_GENERATION_WAIT_MS = 140_000;
const PACK_GENERATION_EMPTY_WAIT_MS = 12_000;
const PACK_GENERATION_POLL_MS = 1_500;
/** Min gap between phased LLM steps (debounce duplicate polls). */
const PACK_ADVANCE_DEBOUNCE_MS = 8_000;
/** Stalled generating pack — next poll runs phase synchronously. */
const PACK_ADVANCE_STALL_MS = 90_000;
const PACK_ADVANCE_MAX_PHASES = 1;
/** Exclusive lock while one edge worker runs a phase LLM call. */
const PACK_PHASE_LOCK_MS = 150_000;

export type BioRow = {
  id: string;
  profile_id: string;
  date_of_birth: string;
  birth_place: string | null;
  birth_input_mode: string;
  exact_birth_time: string | null;
  time_bucket: string | null;
  janma_nakshatra: string | null;
  nakshatra_pada: number | null;
  birth_timezone: string | null;
  birth_lat: number | null;
  birth_lng: number | null;
};

export type ProfRow = {
  id: string;
  current_city: string | null;
  current_timezone: string | null;
  current_lat: number | null;
  current_lng: number | null;
  display_name: string | null;
  language_code: string | null;
  explanation_mode: string | null;
  onboarding_intent?: Record<string, unknown> | null;
};

class ActionError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ActionError";
  }
}

function requestLocale(body: Record<string, unknown>, prof: ProfRow): AppLocale {
  return normalizeLocale(String(body.locale ?? prof.language_code ?? "te"));
}

function requireProfile(prof: ProfRow | null, action: string): ProfRow {
  if (prof == null) {
    throw new ActionError(
      "profile_required",
      `Profile required for action: ${action}`,
      409,
    );
  }
  return prof;
}


export function resolveEngineMode(bi: BioRow): string {
  const hasExact = bi.exact_birth_time != null;
  // "unknown" is the explicit "Don't know my time" answer: same as no window (date-only path,
  // or the star when known); the range estimate then samples the whole day.
  const hasBucket = bi.time_bucket != null && bi.time_bucket !== "" && bi.time_bucket !== "unknown";
  const hasNak = bi.janma_nakshatra != null && bi.janma_nakshatra.length > 0;
  if (hasExact) return "full_chart";
  if (hasBucket && hasNak) return "strong_phase";
  if (hasBucket && !hasNak) return "window_chart";
  if (!hasBucket && hasNak) return "nakshatra_dasha";
  return "general_panchanga";
}

export function todayInTimezone(tz: string): string {
  return DateTime.now().setZone(tz).toISODate()!;
}

export function calculateAge(dob: string): number {
  const birth = DateTime.fromISO(dob);
  const now = DateTime.now();
  const diff = now.diff(birth, "years").years;
  return Math.floor(diff);
}

/** JS Sunday=0 .. Saturday=6 from calendar date in zone. */
function jsWeekday(dateStr: string, tz: string): number {
  const wd = DateTime.fromISO(dateStr, { zone: tz }).weekday; // 1 Mon .. 7 Sun
  return wd % 7;
}

function zonedNoonJsDate(dateStr: string, tz: string): Date {
  return DateTime.fromISO(dateStr, { zone: tz })
    .set({ hour: 12, minute: 0, second: 0, millisecond: 0 })
    .toJSDate();
}

function parseDateAsUtcInstant(dateStr: string, tz: string): Date {
  return DateTime.fromISO(dateStr, { zone: tz })
    .set({ hour: 12, minute: 0, second: 0, millisecond: 0 })
    .toUTC()
    .toJSDate();
}

function moonRashiAt(utc: Date): { key: string } {
  const siderealLon = moonSiderealLongitudeDeg(utc);
  return { key: rashiKeyFromSiderealLon(siderealLon) };
}

function moonNakshatraAt(utc: Date): { name: string; pada: number } {
  const siderealLon = moonSiderealLongitudeDeg(utc);
  const meta = nakshatraPadaFromSiderealLon(siderealLon);
  return { name: meta.name, pada: meta.pada };
}

function sunSignAt(utc: Date, locale: AppLocale) {
  return westernSignDisplayFromTropicalLon(sunTropicalLongitudeDeg(utc), locale);
}

function birthMoonDetails(
  bi: BioRow | null,
  profileTimezone: string,
  locale: AppLocale,
): {
  sign: ReturnType<typeof rashiDisplay>;
  nakshatra: string;
  pada: number;
} | null {
  if (!bi) return null;
  const zone = resolveBirthZone(bi, profileTimezone);
  const birthUtc = birthInstantUtc(bi, zone);
  if (!birthUtc) return null;
  const siderealLon = moonSiderealLongitudeDeg(birthUtc);
  const sign = rashiDisplay(rashiKeyFromSiderealLon(siderealLon), locale);
  const meta = nakshatraPadaFromSiderealLon(siderealLon);
  return {
    sign,
    nakshatra: meta.name,
    pada: meta.pada,
  };
}

/**
 * Moon sign for the Lucky numbers/days/colours tile. Exact birth time: the ephemeris Moon.
 * Otherwise the same star + pada the Calendar uses (stored star, or the birth-time-range
 * estimate): the pada's midpoint fixes the sign. Language-independent, so en/te/hi agree.
 */
function luckMoonSign(bi: BioRow | null, profileTimezone: string, locale: AppLocale) {
  const exact = birthMoonDetails(bi, profileTimezone, locale)?.sign;
  if (exact || !bi?.date_of_birth) return exact ?? null;
  try {
    const star = personFrom(bi as never, "", { zone: resolveBirthZone(bi, profileTimezone), lat: 0, lng: 0 }).star;
    const lon = star.nak * (360 / 27) + (star.pada - 0.5) * (360 / 108);
    return rashiDisplay(rashiKeyFromSiderealLon(lon), locale);
  } catch {
    return null;
  }
}

/** Languages this birth chart already has a ready reading in (other than [locale]), unless one is already being written in [locale]. */
async function readyReadingLocales(admin: SupabaseClient, profileId: string, birthInputId: string, locale: string): Promise<string[]> {
  try {
    const { data } = await admin.from("readings").select("locale, status")
      .eq("profile_id", profileId).eq("birth_input_id", birthInputId).neq("status", "superseded").limit(30);
    const rows = (data ?? []) as { locale: string; status: string }[];
    if (rows.some((r) => r.locale === locale)) return [];
    return [...new Set(rows.filter((r) => r.status === "ready").map((r) => r.locale))];
  } catch {
    return [];
  }
}

/** Birth star, Moon sign and the current dasha, for the "writing your reading" screen. */
export function generationChartFacts(bi: BioRow, profile: ProfRow, dateStr: string, locale: AppLocale): Record<string, string | null> | null {
  try {
    const tz = profile.current_timezone ?? "Asia/Kolkata";
    const natal = birthMoonDetails(bi, tz, "en");
    const { segments } = computeTimeline(bi, tz);
    const at = parseDateAsUtcInstant(dateStr, tz);
    const md = segments.length ? segmentAt(segments, at) : null;
    const ad = md ? segmentAtAntardasha(antardashasInMahadasha(md), at) : null;
    const nak = bi.janma_nakshatra ?? natal?.nakshatra ?? null;
    const signKey = (natal?.sign as { key?: string } | undefined)?.key ?? null;
    return {
      nakshatra: nak,
      nakshatraLabel: nak ? starName(nak, locale) : null,
      moonSign: signKey,
      moonSignLabel: signKey ? rashiDisplay(signKey, locale).label : null,
      md: md?.lord ?? null, ad: ad?.adLord ?? null,
      mdLabel: md ? localizeGrahaNames(md.lord, locale) : null,
      adLabel: ad ? localizeGrahaNames(ad.adLord, locale) : null,
      adUntil: ad ? ad.end.toISOString().slice(0, 7) : null,
    };
  } catch {
    return null;
  }
}

function birthSunDetails(
  bi: BioRow | null,
  profileTimezone: string,
  locale: AppLocale,
) {
  if (!bi) return null;
  const zone = resolveBirthZone(bi, profileTimezone);
  const birthUtc = birthInstantUtc(bi, zone) ??
    DateTime.fromISO(String(bi.date_of_birth).slice(0, 10), { zone })
      .set({ hour: 12, minute: 0, second: 0, millisecond: 0 })
      .toUTC()
      .toJSDate();
  return sunSignAt(birthUtc, locale);
}

function planetLabel(lord: string | null | undefined, loc: AppLocale): string {
  const map: Record<string, Record<AppLocale, string>> = {
    Rahu: { en: "Rahu", te: "రాహు", hi: "राहु" },
    Ketu: { en: "Ketu", te: "కేతు", hi: "केतु" },
    Jupiter: { en: "Jupiter", te: "గురు", hi: "गुरु" },
    Saturn: { en: "Saturn", te: "శని", hi: "शनि" },
    Mercury: { en: "Mercury", te: "బుధుడు", hi: "बुध" },
    Venus: { en: "Venus", te: "శుక్రుడు", hi: "शुक्र" },
    Mars: { en: "Mars", te: "కుజుడు", hi: "मंगल" },
    Moon: { en: "Moon", te: "చంద్రుడు", hi: "चंद्र" },
    Sun: { en: "Sun", te: "సూర్యుడు", hi: "सूर्य" },
  };
  return map[lord ?? ""]?.[loc] ?? lord ?? "";
}

function lifeChapterInfo(
  kernel: PersonalizationKernel | undefined,
  loc: AppLocale,
) {
  if (!kernel) return null;
  const md = planetLabel(kernel.period.mahadashaLord, loc);
  const ad = planetLabel(kernel.period.antardashaLord, loc);
  const next = planetLabel(kernel.period.nextMahadashaLord, loc);
  const months = kernel.period.remainingMonths ?? null;
  // Only call a chapter "closing" when it really ends soon (was hard-coded for everyone).
  const closing = months != null && months <= 18;
  const phaseSpan = kernel.period.startLabel && kernel.period.endLabel
    ? `${kernel.period.startLabel} - ${kernel.period.endLabel}`
    : "";
  const stage = kernel.lifeStage ?? "";
  const isInfant = stage.startsWith("infancy");
  if (isInfant || stage.startsWith("childhood")) {
    // Under-13 charts are read by a parent: no "close old loops / big move" adult framing.
    const monthsLeft = months != null && months <= 18 ? Math.max(1, Math.round(months)) : null;
    if (loc === "te") {
      return {
        title: `${md} చాప్టర్: ఎదిగే వయసు`,
        summary: isInfant
          ? `ఈ చిన్న వయసుకి ${md} దశ బేస్ వేస్తోంది; ఇప్పుడు ${ad} చిన్న దశ నడుస్తోంది. ఇప్పుడు ముఖ్యమైనవి: నిద్ర, టైమ్‌కి పాలు/ఆహారం, హెల్త్ చెకప్స్, ప్రశాంతంగా, ప్రేమగా ఉండే ఇల్లు.`
          : `ఈ వయసుకి ${md} దశ దారి చూపిస్తోంది; ఇప్పుడు ${ad} చిన్న దశ నడుస్తోంది. ఇప్పుడు ముఖ్యమైనవి: ఆటలతో నేర్చుకోవడం, ఫిక్స్‌డ్ రొటీన్, మంచి హెల్త్ అలవాట్లు, ఇంట్లో ఎంకరేజ్‌మెంట్.`,
        qualityLabel: "ఎదిగే వయసు",
        timelineLabel: monthsLeft != null
          ? `${phaseSpan ? `${phaseSpan}. ` : ""}ఈ దశ ఇంకా దాదాపు ${monthsLeft} నెలలు; తర్వాత ${next} దశ.`
          : "ఈ దశ ఇంకా నడుస్తోంది.",
        currentChapterLabel: `${md} పెద్ద చాప్టర్`,
        currentEpisodeLabel: `${ad} ఇప్పటి భాగం`,
        nextChapterLabel: next ? `${next} నెక్స్ట్ చాప్టర్` : "",
        actionLine: isInfant
          ? "రోజు రొటీన్ సాఫ్ట్‌గా, ముందే తెలిసేలా ఉంచండి; ఇప్పుడు చిన్న అలవాట్లే ముఖ్యం."
          : "క్యూరియాసిటీని ఎంకరేజ్ చేయండి, రొటీన్ ఫిక్స్‌డ్‌గా ఉంచండి; రిజల్ట్ కంటే ప్రయత్నాన్ని మెచ్చుకోండి.",
        traditionalWhy: kernel.period.line,
      };
    }
    if (loc === "hi") {
      return {
        title: `${md} अध्याय: बढ़ती उम्र`,
        summary: isInfant
          ? `इन शुरुआती सालों की नींव ${md} रख रहा है; अभी ${ad} का हिस्सा चल रहा है। इस समय सबसे ज़रूरी है: नींद और दूध/खाने की नियमित लय, स्वास्थ्य जांच, और शांत, प्यार भरा घर।`
          : `इस बचपन को ${md} दिशा दे रहा है; अभी ${ad} का हिस्सा चल रहा है। इस समय सबसे ज़रूरी है: खेल-खेल में सीखना, नियमित दिनचर्या, अच्छी सेहत की आदतें और घर में हौसला।`,
        qualityLabel: "बढ़ती उम्र",
        timelineLabel: monthsLeft != null
          ? `${phaseSpan ? `${phaseSpan}. ` : ""}यह दशा लगभग ${monthsLeft} महीने और; फिर ${next} की दशा।`
          : "यह अध्याय अभी चल रहा है।",
        currentChapterLabel: `${md} बड़ा अध्याय`,
        currentEpisodeLabel: `${ad} अभी का हिस्सा`,
        nextChapterLabel: next ? `${next} अगला अध्याय` : "",
        actionLine: isInfant
          ? "दिन की लय कोमल और तय रखें; अभी छोटी-छोटी आदतें ही सबसे अहम हैं।"
          : "जिज्ञासा को बढ़ावा दें, दिनचर्या नियमित रखें; नतीजे से ज़्यादा मेहनत की तारीफ़ करें।",
        traditionalWhy: kernel.period.line,
      };
    }
    return {
      title: `${md} chapter: the growing-up years`,
      summary: isInfant
        ? `${md} sets the tone for these early years, and ${ad} is the current mini-chapter. What matters most now: regular sleep and feeds, health check-ups, and a calm, loving home.`
        : `${md} is guiding these childhood years, and ${ad} is the current mini-chapter. What matters most now: learning through play, steady routines, good health habits and lots of encouragement.`,
      qualityLabel: "Growing years",
      timelineLabel: monthsLeft != null
        ? `${phaseSpan ? `${phaseSpan}. ` : ""}About ${monthsLeft} months of this period remain; ${next} follows.`
        : "This chapter is still going.",
      currentChapterLabel: `${md} big chapter`,
      currentEpisodeLabel: `${ad} right now`,
      nextChapterLabel: next ? `${next} next chapter` : "",
      actionLine: isInfant
        ? "Keep the day calm and predictable. Small routines matter most right now."
        : "Feed their curiosity and keep routines steady. Praise the effort more than the result.",
      traditionalWhy: kernel.period.line,
    };
  }
  const closeLineEn = months != null && months <= 18
    ? `${phaseSpan ? `${phaseSpan}. ` : ""}About ${
      Math.max(1, Math.round(months))
    } months of this chapter are left.`
    : "This chapter is still going.";
  if (loc === "te") {
    const left = months != null && months <= 18
      ? `${phaseSpan ? `${phaseSpan}. ` : ""}ఇంకా దాదాపు ${
        Math.max(1, Math.round(months))
      } నెలలు మాత్రమే ఉన్నాయి.`
      : "ఈ దశ ఇంకా నడుస్తోంది.";
    return {
      title: closing ? `${md} చాప్టర్ ఎండింగ్‌లో ఉంది` : `${md} చాప్టర్ నడుస్తోంది`,
      summary: closing
        ? `${md} దశ మీ లైఫ్‌లో ఒక పెద్ద చాప్టర్. ఇప్పుడు అది ఎండింగ్ వైపు వెళ్తోంది; తర్వాత ${next} దశ స్టార్ట్ అవుతుంది. మంచా చెడా అని కాదు — పాత పనులు పూర్తి చేసే టైమ్ అనుకోండి.`
        : `ఇప్పుడు ${md} దశ మీ లైఫ్‌లో ఈ భాగాన్ని నడిపిస్తోంది; ${ad} ఇప్పటి చిన్న దశ. ${next} దశకి ఇంకా చాలా టైమ్ ఉంది.`,
      qualityLabel: closing ? "మార్పు టైమ్" : "నడుస్తున్న దశ",
      timelineLabel: left,
      currentChapterLabel: `${md} పెద్ద చాప్టర్`,
      currentEpisodeLabel: `${ad} ఇప్పటి భాగం`,
      nextChapterLabel: next ? `${next} నెక్స్ట్ చాప్టర్` : "",
      actionLine: closing
        ? "కొత్త పెద్ద పని ముందు, పెండింగ్ పనులు క్లియర్ చేయండి."
        : "ఈ దశ నేర్పిస్తున్నది పట్టుకుని, స్టడీగా ముందుకెళ్లండి.",
      traditionalWhy: kernel.period.line,
    };
  }
  if (loc === "hi") {
    const left = months != null && months <= 18
      ? `${phaseSpan ? `${phaseSpan}. ` : ""}लगभग ${Math.max(1, Math.round(months))} महीने बचे हैं।`
      : "यह अध्याय अभी चल रहा है।";
    return {
      title: closing ? `${md} अध्याय समाप्ति की ओर` : `${md} अध्याय जारी है`,
      summary: closing
        ? `${md} आपके जीवन का बड़ा अध्याय है। यह अब समाप्ति की तरफ है; अगला अध्याय ${next} है। इसे सिर्फ अच्छा/बुरा न मानें. अभी पुराने काम साफ करने का समय है।`
        : `अभी ${md} का बड़ा अध्याय चल रहा है और ${ad} इसका मौजूदा हिस्सा है। ${next} का अध्याय अभी दूर है।`,
      qualityLabel: closing ? "बदलाव का समय" : "चलता अध्याय",
      timelineLabel: left,
      currentChapterLabel: `${md} बड़ा अध्याय`,
      currentEpisodeLabel: `${ad} अभी का हिस्सा`,
      nextChapterLabel: next ? `${next} अगला अध्याय` : "",
      actionLine: closing
        ? "नई बड़ी छलांग से पहले अधूरे काम साफ करें।"
        : "यह अध्याय जो सिखा रहा है, उस पर लगातार आगे बढ़ें।",
      traditionalWhy: kernel.period.line,
    };
  }
  return {
    title: closing ? `${md} chapter is wrapping up` : `${md} chapter is on`,
    summary: closing
      ? `${md} has been the big chapter of this part of your life, and it's wrapping up now. ${next} is next. It's not good or bad, it's a handover: finish old stuff before you chase one more big move.`
      : `${md} is the big chapter of your life right now, and ${ad} is the current mini-chapter. ${next} is still a long way off, so keep building on what this one's teaching you.`,
    qualityLabel: closing ? "Transition phase" : "Active chapter",
    timelineLabel: closeLineEn,
    currentChapterLabel: `${md} big chapter`,
    currentEpisodeLabel: `${ad} right now`,
    nextChapterLabel: next ? `${next} next chapter` : "",
    actionLine: closing
      ? "Clear pending work before you start the next big thing."
      : "Keep building on what this chapter's teaching you.",
    traditionalWhy: kernel.period.line,
  };
}

function remedyCategoryKey(remedyKey: string, remedyType: string): string {
  const keyMap: Record<string, string> = {
    quiet_journal_10: "mind_reset",
    simplify_one_commitment: "mind_reset",
    breath_before_words: "speech_discipline",
    walk_after_sunrise: "body_reset",
    early_sleep_window: "body_reset",
    small_charity_food: "quiet_seva",
  };
  if (keyMap[remedyKey]) return keyMap[remedyKey]!;
  if (remedyType === "discipline") return "body_reset";
  if (remedyType === "charity") return "quiet_seva";
  return "mind_reset";
}

function remedyCategoryLabel(categoryKey: string, locale: AppLocale): string {
  const labels = {
    en: {
      mind_reset: "Mind reset",
      speech_discipline: "Speech discipline",
      body_reset: "Body reset",
      quiet_seva: "Quiet seva",
      fallback: "Daily remedy",
    },
    te: {
      mind_reset: "\u0c2e\u0c28\u0c38\u0c41 \u0c38\u0c30\u0c4d\u0c26\u0c41\u0c2c\u0c3e\u0c1f\u0c41",
      speech_discipline: "\u0c2e\u0c3e\u0c1f \u0c1c\u0c3e\u0c17\u0c4d\u0c30\u0c24\u0c4d\u0c24",
      body_reset: "\u0c36\u0c30\u0c40\u0c30 \u0c30\u0c40\u0c38\u0c46\u0c1f\u0c4d",
      quiet_seva: "\u0c28\u0c3f\u0c36\u0c4d\u0c36\u0c2c\u0c4d\u0c26 \u0c38\u0c47\u0c35",
      fallback: "\u0c30\u0c4b\u0c1c\u0c41 \u0c2a\u0c30\u0c3f\u0c39\u0c3e\u0c30\u0c02",
    },
    hi: {
      mind_reset: "\u092e\u0928 \u0938\u0902\u0924\u0941\u0932\u0928",
      speech_discipline: "\u0935\u093e\u0923\u0940 \u0938\u0902\u092f\u092e",
      body_reset: "\u0936\u0930\u0940\u0930 \u0930\u0940\u0938\u0947\u091f",
      quiet_seva: "\u0936\u093e\u0902\u0924 \u0938\u0947\u0935\u093e",
      fallback: "\u0926\u0948\u0928\u093f\u0915 \u0909\u092a\u093e\u092f",
    },
  } as const;
  const row = labels[locale] ?? labels.en;
  return row[categoryKey as keyof typeof row] ?? row.fallback;
}

function remedyTypeLabel(remedyType: string, locale: AppLocale): string {
  const labels = {
    en: {
      behavioral: "Mind reset",
      discipline: "Body reset",
      charity: "Quiet seva",
      fallback: "Daily remedy",
    },
    te: {
      behavioral: "మైండ్ సెట్",
      discipline: "శరీర రీసెట్",
      charity: "సైలెంట్ సాయం",
      fallback: "ఈరోజు పరిహారం",
    },
    hi: {
      behavioral: "मन संतुलन",
      discipline: "शरीर रीसेट",
      charity: "शांत सेवा",
      fallback: "दैनिक उपाय",
    },
  } as const;
  const row = labels[locale] ?? labels.en;
  return row[remedyType as keyof typeof row] ?? row.fallback;
}

function remedyWhyNow(remedyType: string, activeLord: string, locale: AppLocale): string {
  const lordText = activeLord
    ? locale === "te"
      ? `${activeLord} దశ`
      : locale === "hi"
      ? `${activeLord} चरण`
      : `${activeLord} period`
    : locale === "te"
    ? "ఇప్పటి రిథమ్"
    : locale === "hi"
    ? "मौजूदा लय"
    : "current rhythm";
  switch (remedyType) {
    case "behavioral":
      return locale === "te"
        ? `${lordText}లో పెద్ద పనుల కంటే చిన్న మైండ్ సెట్ మార్పులే ఇప్పుడు ఎక్కువ పనికొస్తాయి.`
        : locale === "hi"
        ? `${lordText} में इस समय बड़े कदमों से ज्यादा छोटे मानसिक सुधार काम आते हैं।`
        : `Why this, during ${lordText}: small mindset tweaks help more than big moves right now.`;
    case "discipline":
      return locale === "te"
        ? `${lordText}లో నిద్ర, బాడీ రిథమ్, పని స్పీడ్ స్టడీగా ఉంటే అనవసరమైన తప్పులు తగ్గుతాయి.`
        : locale === "hi"
        ? `${lordText} में नींद, शरीर की लय और काम की गति स्थिर रखने से टाली जा सकने वाली गलतियां कम होती हैं।`
        : `Why this, during ${lordText}: steadier sleep, pace and body rhythm cut down silly mistakes.`;
    case "charity":
      return locale === "te"
        ? `${lordText}లో సైలెంట్‌గా చేసే సాయం, అన్నీ పట్టుకోవాలనే ఆరాటాన్ని తగ్గించి, మనసుని బ్యాలెన్స్ చేస్తుంది.`
        : locale === "hi"
        ? `${lordText} में शांत दान पकड़ और लालसा को ठंडा करके नजरिया वापस संतुलित करता है।`
        : `Why this, during ${lordText}: giving quietly cools the urge to grab at everything and puts things back in perspective.`;
    default:
      return locale === "te"
        ? `${lordText}లో ఓవర్ థింకింగ్ కంటే సింపుల్, స్టడీ పనులే ఇప్పుడు బాగా వర్కౌట్ అవుతాయి.`
        : locale === "hi"
        ? `${lordText} में ज्यादा सोचने से बेहतर अभी सरल और स्थिर कदम काम करते हैं।`
        : `Why this, during ${lordText}: simple, grounded actions beat overthinking right now.`;
  }
}

function remedyKeepSimple(remedyType: string, locale: AppLocale): string {
  switch (remedyType) {
    case "behavioral":
      return locale === "te"
        ? "పది నిమిషాల సైలెంట్ టైమ్ చాలు. పర్ఫెక్ట్‌గా కాదు, సింపుల్‌గా చేయండి."
        : locale === "hi"
        ? "दस शांत मिनट काफी हैं। इसे परफेक्ट नहीं, बस सादगी से करें।"
        : "Ten quiet minutes is enough. Keep it plain, not perfect.";
    case "discipline":
      return locale === "te"
        ? "మూడు రోజులు చిన్నగా, మళ్లీ మళ్లీ చేయగలిగేలా ఉంచండి. కాంప్లికేట్ చేయక్కర్లేదు."
        : locale === "hi"
        ? "इसे तीन दिन छोटा और दोहराने लायक रखें। इसे जरूरत से ज्यादा जटिल न बनाएं।"
        : "Keep it small and doable for three days. Don't overcomplicate it.";
    case "charity":
      return locale === "te"
        ? "సైలెంట్‌గా, నిజాయితీగా చేస్తే చాలు. షో కోసం చేయకండి."
        : locale === "hi"
        ? "शांत और सच्चे मन से करना काफी है। इसे दिखावे में मत बदलें।"
        : "Quiet and sincere is enough. It's not a performance.";
    default:
      return locale === "te"
        ? "ఈజీగా, పనికొచ్చేలా ఉంచండి. ఒక్కసారి గట్టిగా చేయడం కంటే రోజూ కొంచెం చేయడం ముఖ్యం."
        : locale === "hi"
        ? "इसे सरल और व्यावहारिक रखें। एक बार बहुत करने से ज्यादा छोटी निरंतरता काम आती है।"
        : "Keep it simple and useful. A little every day beats one big burst.";
  }
}

function buildProvenance(
  input: Omit<GenerationProvenance, "engineVersion" | "plannerVersion">,
): GenerationProvenance {
  return {
    engineVersion: ENGINE_V,
    plannerVersion: PLANNER_VERSION,
    ...input,
  };
}

function narrativeCacheOk(
  cached: Record<string, unknown> | null,
  birthInputId: string | null,
  factSignature: string,
  promptVersion: string,
) {
  if (!cached) return false;
  if ((cached.birthInputId ?? null) !== birthInputId) return false;
  const provenance = cached.provenance as Record<string, unknown> | undefined;
  if (!provenance) return false;
  return provenance.engineVersion === ENGINE_V &&
    provenance.plannerVersion === PLANNER_VERSION &&
    provenance.promptVersion === promptVersion &&
    provenance.factSignature === factSignature;
}

type BirthPackRow = {
  id: string;
  /** v2 readings: id + updated_at, so in-place text fixes also bust client caches. */
  content_version?: string;
  content: BirthIntelligencePackContent;
  provider: string;
  model: string;
  status?: string;
  fact_signature: string;
  generated_for_date: string;
  expires_on: string | null;
};

type DailyTimingFact = {
  date: string;
  good: { start: string; end: string; label: string }[];
  caution: { start: string; end: string; label: string }[];
};

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : [];
}

function safeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isoDateOrUndefined(value: unknown): string | undefined {
  const text = safeString(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : undefined;
}

function weekCardKey(dateStr: string, tz: string): string {
  return DateTime.fromISO(dateStr, { zone: tz }).startOf("week").toISODate()!;
}

function monthCardKey(dateStr: string): string {
  return String(dateStr).slice(0, 7);
}

function packRangeCard(
  pack: BirthPackRow | null,
  scope: "weekly" | "monthly",
  dateStr: string,
  tz: string,
): PackRangeCard | null {
  const cards = scope === "weekly"
    ? asArray<PackRangeCard>(pack?.content.weekly_cards)
    : asArray<PackRangeCard>(pack?.content.monthly_cards);
  const key = scope === "weekly" ? weekCardKey(dateStr, tz) : monthCardKey(dateStr);
  return cards.find((c) => safeString(c.key) === key) ?? null;
}

function packTodayCard(pack: BirthPackRow | null, dateStr: string): PackTodayCard | null {
  const cards = asArray<PackTodayCard>(pack?.content.today_cards);
  return cards.find((c) => safeString(c.key) === dateStr) ?? null;
}

const CAUTION_WINDOW_LABEL: Record<"te" | "hi", Record<string, string>> = {
  te: { "Rahu Kalam": "రాహుకాలం", Yamagandam: "యమగండం", Gulika: "గుళిక కాలం", Caution: "జాగ్రత్త టైమ్" },
  hi: { "Rahu Kalam": "राहु काल", Yamagandam: "यमगंड", Gulika: "गुलिक काल", Caution: "सावधानी का समय" },
};

function normalizeWindowCopy(
  note: PackTimingWindowCopy | undefined,
  fallbackLabel: string,
  windowType: "good" | "caution",
  locale: AppLocale = "en",
) {
  const fallback = windowType === "good"
    ? (locale === "en" ? "Useful window" : fallbackPackStrings(locale).goodCategory)
    : locale === "en"
    ? fallbackLabel || "Caution"
    : CAUTION_WINDOW_LABEL[locale][fallbackLabel || "Caution"] ?? CAUTION_WINDOW_LABEL[locale].Caution;
  return {
    category: safeString(note?.category) || fallback,
    why: safeString(note?.why_it_works),
    bestFor: asArray<string>(note?.best_for).map((s) => String(s).trim()).filter(Boolean),
    avoidFor: asArray<string>(note?.avoid_for).map((s) => String(s).trim()).filter(Boolean),
    shareLine: safeString(note?.share_line),
  };
}

function decorateWindows(
  windows: { start: string; end: string; label: string }[],
  notes: PackTimingWindowCopy[] | undefined,
  windowType: "good" | "caution",
  locale: AppLocale = "en",
) {
  return windows.map((w, i) => {
    const copy = normalizeWindowCopy(notes?.[i], w.label, windowType, locale);
    return {
      start: w.start,
      end: w.end,
      label: copy.category || w.label,
      originalLabel: w.label,
      category: copy.category,
      whyItWorks: copy.why,
      bestFor: copy.bestFor,
      avoidFor: copy.avoidFor,
      shareLine: copy.shareLine,
      confidence: windowType === "good" ? "medium" : "high",
    };
  });
}

async function saveNarrativeCache(
  _supabase: SupabaseClient,
  _profileId: string,
  _targetDate: string,
  _locale: AppLocale,
  _narrativeType: string,
  _content: Record<string, unknown>,
) {
  // V4: daily_narrative_cache table removed — narratives are computed live.
}

function dailyTimingFacts(
  profile: ProfRow,
  startDate: string,
  days: number,
  tz: string,
): DailyTimingFact[] {
  const lat = Number(profile.current_lat ?? DEFAULT_LAT);
  const lng = Number(profile.current_lng ?? DEFAULT_LNG);
  return Array.from({ length: days }, (_, idx) => {
    const date = DateTime.fromISO(startDate, { zone: tz }).plus({ days: idx }).toISODate()!;
    const ref = parseDateAsUtcInstant(date, tz);
    const sun = sunriseSunset(ref, lat, lng);
    const { good, caution } = dayWindows(sun, jsWeekday(date, tz), tz);
    return {
      date,
      good: good.map((w) => ({ start: w.start, end: w.end, label: w.label })),
      caution: caution.map((w) => ({ start: w.start, end: w.end, label: w.label })),
    };
  });
}

function buildPackPhasePlans(
  bi: BioRow,
  profile: ProfRow,
  locale: AppLocale,
  refInstant: Date,
  kernel: PersonalizationKernel | undefined,
): (PhasePlan & { startIso?: string; endIso?: string })[] {
  const { segments, nk } = computeTimeline(bi, profile.current_timezone ?? "Asia/Kolkata");
  if (nk === null || !segments.length) return [];
  const ads = allAntardashasFromMahadashas(segments);
  const currentAd = segmentAtAntardasha(ads, refInstant);
  const recent = recentAntardashasClipped(ads, refInstant, JOURNEY_LOOKBACK_YEARS)
    .filter((seg) => {
      if (!currentAd) return true;
      // Drop the clipped tail of the live antardasha — we add the full segment below.
      return !(
        seg.mdLord === currentAd.mdLord &&
        seg.adLord === currentAd.adLord &&
        seg.start.getTime() >= currentAd.start.getTime()
      );
    });
  const futureStart = currentAd?.end.getTime() ?? refInstant.getTime();
  const future = ads
    .filter((seg) => seg.start.getTime() >= futureStart)
    .slice(0, 16);
  const seen = new Set<string>();
  const merged: AdSegment[] = [...recent];
  if (currentAd) merged.push(currentAd);
  merged.push(...future);
  const deduped = merged.filter((seg) => {
    const key = `${seg.mdLord}-${seg.adLord}-${seg.start.toISOString()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return deduped.map((seg, idx) => {
    const fallback = antardashaFallbackCopy(
      seg.mdLord,
      seg.adLord,
      seg.start,
      seg.end,
      idx,
      locale,
    );
    const plan = buildPhasePlan(seg, idx, locale, {
      now: refInstant,
      previous: idx > 0 ? deduped[idx - 1] ?? null : null,
      confidenceLabel: resolveEngineMode(bi) === "full_chart" ? "high" : "medium",
      periodLabel: plainPeriodLabel(seg.start, seg.end),
      fallbackTitle: fallback.title,
      fallbackSentences: fallback.sentences,
      kernel,
    });
    return Object.assign(plan, { startIso: seg.start.toISOString(), endIso: seg.end.toISOString() });
  });
}

type TimelinePlan = PhasePlan & {
  startIso?: string;
  endIso?: string;
  kind: "detail" | "summary";
  mdLords?: string[];
  early?: boolean;
  ageFrom?: number;
  ageTo?: number;
};

/**
 * v2 Life timeline: the dasha window from timeline_window.ts (previous + current + next
 * mahadasha as full antardasha chapters from age 12, one "early years" row before that,
 * one summary row per later mahadasha to age 80). Ids are 0..n-1 in date order.
 */
function buildLifeTimelinePlans(
  bi: BioRow,
  profile: ProfRow,
  locale: AppLocale,
  refInstant: Date,
  kernel: PersonalizationKernel | undefined,
): TimelinePlan[] {
  const { segments, nk } = computeTimeline(bi, profile.current_timezone ?? "Asia/Kolkata");
  if (nk === null || !segments.length) return [];
  const birth = segments[0].start;
  const rows = lifeTimelineRows(segments, refInstant);
  const confidence = resolveEngineMode(bi) === "full_chart" ? "high" : "medium";
  let prevSeg: AdSegment | null = null;
  return rows.map((row, idx) => {
    const seg: AdSegment = row.kind === "detail"
      ? row.seg
      : { mdLord: row.mdLord, adLord: row.mdLord, start: row.start, end: row.end };
    const fallback = antardashaFallbackCopy(seg.mdLord, seg.adLord, seg.start, seg.end, idx, locale);
    const plan = buildPhasePlan(seg, idx, locale, {
      now: refInstant,
      previous: prevSeg,
      confidenceLabel: confidence,
      periodLabel: plainPeriodLabel(seg.start, seg.end),
      fallbackTitle: fallback.title,
      fallbackSentences: fallback.sentences,
      kernel,
    });
    prevSeg = seg;
    const extra = {
      startIso: seg.start.toISOString(),
      endIso: seg.end.toISOString(),
      // Completed years (the age he/she is), never rounded: 22.6 is "22", not "23".
      ageFrom: ageYears(birth, seg.start),
      ageTo: ageYears(birth, seg.end),
    };
    if (row.kind === "detail") return Object.assign(plan, extra, { kind: "detail" as const });
    return Object.assign(plan, extra, {
      kind: "summary" as const,
      antardashaLord: "",
      mdLords: row.mdLords,
      early: row.early,
      phasePulse: row.early
        ? (locale === "te" ? "తొలి సంవత్సరాలు" : locale === "hi" ? "शुरुआती साल" : "Early years")
        : (locale === "te" ? "పెద్ద దశ" : locale === "hi" ? "बड़ा दौर" : "Long period"),
    });
  });
}

/** Rows of the Life timeline for scripts/tests (lord, period, ages, kind). */
export function lifeTimelineForBirth(bi: BioRow, tz: string, at: Date) {
  const { segments } = computeTimeline(bi, tz);
  if (!segments.length) return [];
  const birth = segments[0].start;
  return lifeTimelineRows(segments, at).map((r) => ({
    kind: r.kind,
    lords: r.kind === "detail" ? `${r.mdLord}-${r.adLord}` : r.mdLords.join("+") + (r.early ? " (early)" : ""),
    period: plainPeriodLabel(r.start, r.end),
    ages: `${ageAt(birth, r.start).toFixed(1)}-${ageAt(birth, r.end).toFixed(1)}`,
    start: r.start.toISOString(),
    end: r.end.toISOString(),
  }));
}

function fallbackTodayCard(
  day: DailyTimingFact,
  locale: AppLocale,
  facts: {
    kernel?: PersonalizationKernel;
    lifeChapter: ReturnType<typeof lifeChapterInfo>;
    oneLine: string;
    copy: ReturnType<typeof fallbackPackStrings>;
    dayIndex: number;
  },
): PackTodayCard {
  const lens = facts.kernel?.screenLenses.today?.[facts.dayIndex % 3];
  return {
    key: day.date,
    title: facts.copy.todayTitle(day.date),
    body: facts.lifeChapter?.actionLine || facts.oneLine,
    one_line: facts.oneLine,
    share_hook: facts.oneLine,
    better_for: lens?.actions?.length
      ? lens.actions
      : facts.kernel?.screenLenses.today?.[0]?.actions ?? [],
    be_careful: lens?.cautions?.length
      ? lens.cautions
      : facts.kernel?.screenLenses.today?.[0]?.cautions ?? [],
    good_window_notes: day.good.map(() => ({
      category: facts.copy.goodCategory,
      why_it_works: facts.copy.goodWhy,
      best_for: facts.copy.goodBestFor,
      avoid_for: facts.copy.goodAvoid,
      share_line: facts.oneLine,
    })),
    caution_window_notes: day.caution.map((w) => ({
      category: w.label,
      why_it_works: facts.copy.cautionWhy,
      best_for: facts.copy.cautionBestFor,
      avoid_for: facts.copy.cautionAvoid,
      share_line: facts.copy.cautionShare,
    })),
  };
}

function fallbackPackContent(
  locale: AppLocale,
  facts: {
    profile: ProfRow;
    bi: BioRow;
    dateStr: string;
    kernel?: PersonalizationKernel;
    phasePlans: PhasePlan[];
    timing: DailyTimingFact[];
    lifeChapter: ReturnType<typeof lifeChapterInfo>;
    weeklyKeys: string[];
    monthlyKeys: string[];
  },
): BirthIntelligencePackContent {
  const copy = fallbackPackStrings(locale);
  const oneLine = facts.kernel?.shareSeed || copy.oneLine;
  const weeklyLens = facts.kernel?.screenLenses.weekly ?? [];
  const monthlyLens = facts.kernel?.screenLenses.monthly ?? [];
  const weeklyCards: PackRangeCard[] = facts.weeklyKeys.map((key, idx) => ({
    key,
    title: copy.weeklyTitle,
    body: facts.lifeChapter?.summary || oneLine,
    share_hook: oneLine,
    better_for: weeklyLens[idx % weeklyLens.length]?.actions ??
      weeklyLens[0]?.actions ?? [],
    be_careful: weeklyLens[idx % weeklyLens.length]?.cautions ??
      weeklyLens[0]?.cautions ?? [],
  }));
  const monthlyCards: PackRangeCard[] = facts.monthlyKeys.map((key, idx) => ({
    key,
    title: copy.monthlyTitle,
    body: facts.lifeChapter?.summary || oneLine,
    share_hook: oneLine,
    better_for: monthlyLens[idx % monthlyLens.length]?.actions ??
      monthlyLens[0]?.actions ?? [],
    be_careful: monthlyLens[idx % monthlyLens.length]?.cautions ??
      monthlyLens[0]?.cautions ?? [],
  }));
  const firstWeekly = weeklyCards[0];
  const firstMonthly = monthlyCards[0];
  return {
    me_profile: {
      title: facts.kernel?.natal.archetype.key || "Your pattern",
      summary: facts.kernel?.natal.archetype.core || "Your reading is based on your birth chart.",
      share_hook: oneLine,
      strengths: facts.kernel ? [facts.kernel.natal.archetype.strength] : [],
      watchouts: facts.kernel ? [facts.kernel.natal.archetype.shadow] : [],
      daily_style: facts.kernel?.natal.archetype.resetStyle,
      characteristics: facts.kernel
        ? [
          facts.kernel.natal.archetype.workStyle,
          facts.kernel.natal.archetype.speechStyle,
          facts.kernel.natal.archetype.relationshipStyle,
        ]
        : [],
      relationship_pattern: facts.kernel?.natal.archetype.relationshipStyle,
      work_money_pattern: facts.kernel?.natal.archetype.workStyle,
      stress_reset_pattern: facts.kernel?.natal.archetype.resetStyle,
    },
    likely_life_events: facts.phasePlans.slice(0, 8).map((plan) => ({
      period_label: plan.periodLabel,
      event_theme: plan.activeDomains.slice(0, 2).join(" / "),
      why_it_may_fit: plan.evidenceLine,
      confidence: "soft" as const,
      pro_locked: false,
    })),
    current_phase: facts.lifeChapter
      ? {
        title: facts.lifeChapter.title,
        summary: facts.lifeChapter.summary,
        quality_label: facts.lifeChapter.qualityLabel,
        timeline_label: facts.lifeChapter.timelineLabel,
        action_line: facts.lifeChapter.actionLine,
        share_hook: oneLine,
      }
      : undefined,
    today_cards: facts.timing.map((day, idx) =>
      fallbackTodayCard(day, locale, {
        kernel: facts.kernel,
        lifeChapter: facts.lifeChapter,
        oneLine,
        copy,
        dayIndex: idx,
      })
    ),
    weekly_cards: weeklyCards,
    monthly_cards: monthlyCards,
    horizons: {
      week: {
        headline: firstWeekly?.title ?? copy.weeklyTitle,
        action_focus: firstWeekly?.body ?? oneLine,
        caution: firstWeekly?.be_careful?.[0] ?? "",
        share_line: firstWeekly?.share_hook ?? oneLine,
      },
      month: {
        headline: firstMonthly?.title ?? copy.monthlyTitle,
        strategy: firstMonthly?.body ?? oneLine,
        caution: firstMonthly?.be_careful?.[0] ?? "",
        share_line: firstMonthly?.share_hook ?? oneLine,
      },
    },
    journey_phases: facts.phasePlans.map((plan) => ({
      sortOrder: plan.id,
      periodLabel: plan.periodLabel,
      mahadashaLord: plan.mahadashaLord,
      antardashaLord: plan.antardashaLord,
      title: plan.fallbackTitle,
      highlight: plan.evidenceLine,
      sentences: plan.fallbackSentences.slice(0, 2),
      focusAreas: plan.activeDomains,
      tone: plan.supportThemes,
      pressureThemes: plan.pressureThemes,
      phasePulse: plan.phasePulse,
      transitionNote: plan.transitionNote,
      evidenceLine: plan.evidenceLine,
      shareHook: plan.shareHook,
      kernelSignals: plan.kernelSignals,
      domainLenses: plan.domainLenses,
      proLocked: false,
      subPhases: [],
    })),
    ask_knowledge: {
      compact_summary: facts.lifeChapter?.summary || oneLine,
      common_answers: [],
      boundaries: copy.boundaries,
    },
    pro_teasers: copy.proTeasers,
  };
}

function countTodayCards(content: Record<string, unknown> | BirthIntelligencePackContent): number {
  return asArray<PackTodayCard>((content as BirthIntelligencePackContent).today_cards).length;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Promote packs stuck on `generating` after all LLM phases finished (e.g. partial today_cards). */
async function tryPromoteBackfilledPack(
  supabase: SupabaseClient,
  profile: ProfRow,
  bi: BioRow,
  locale: AppLocale,
  factSignature: string,
  dateStr: string,
  expiresOn: string,
  partial: BirthIntelligencePackContent,
  expected: Parameters<typeof validateBirthPackQuality>[1],
  llm: { provider: string; model: string },
  timing: DailyTimingFact[],
): Promise<boolean> {
  if (birthPackPhasesRemaining(partial).length > 0) return false;

  let merged: BirthIntelligencePackContent = {
    ...partial,
    _generation: {
      phases_done: partial._generation?.phases_done ?? [],
      screens_ready: getPackScreensReady(partial),
      updated_at: new Date().toISOString(),
    },
  };

  if (!packHasLlmReadingBody(merged)) return false;

  attachNatalLuckToContent(
    merged as Record<string, unknown>,
    luckMoonSign(bi, profile.current_timezone ?? "Asia/Kolkata", locale),
    locale,
  );

  const { data: saved, error: saveError } = await supabase
    .from("birth_intelligence_packs")
    .upsert({
      profile_id: profile.id,
      birth_input_id: bi.id,
      locale,
      pack_version: BIRTH_PACK_VERSION,
      engine_version: ENGINE_V,
      planner_version: PLANNER_VERSION,
      kernel_version: KERNEL_VERSION,
      provider: llm.provider,
      model: llm.model,
      status: "ready",
      fact_signature: factSignature,
      content: merged,
      generated_for_date: dateStr,
      expires_on: expiresOn,
      updated_at: new Date().toISOString(),
    }, {
      onConflict: "profile_id,birth_input_id,locale,pack_version,fact_signature",
    })
    .select("id")
    .maybeSingle();
  if (saveError) {
    console.warn(`[birth-pack] promote upsert failed: ${saveError.message}`);
    return false;
  }
  if (!saved?.id) return false;

  await pruneStalePacks(supabase, profile.id, bi.id, locale, saved.id as string);
  await persistNotificationScheduleBestEffort(
    supabase,
    { id: saved.id, content: merged } as BirthPackRow,
    profile,
    bi,
    locale,
    timing,
  );
  await logAppEvent(
    supabase,
    profile.id,
    "birth_pack",
    "info",
    "birth_pack_promoted_ready",
    undefined,
    { locale, reason: "calendar_backfill" },
  );
  return true;
}

function isStaleGeneration(
  updatedAt: string | null | undefined,
  staleMs: number = PACK_GENERATION_STALE_MS,
): boolean {
  if (!updatedAt) return true;
  const ts = Date.parse(updatedAt);
  if (!Number.isFinite(ts)) return true;
  return Date.now() - ts > staleMs;
}

function isEmptyGeneratingPack(
  row: BirthPackRow | null | undefined,
): boolean {
  if (!row || row.status !== "generating") return false;
  return getPackScreensReady(row.content as BirthIntelligencePackContent).length === 0;
}

function isEmptyGeneratingStale(
  row: BirthPackRow & { updated_at?: string },
): boolean {
  return isEmptyGeneratingPack(row) &&
    isStaleGeneration(row.updated_at, PACK_GENERATION_EMPTY_STALE_MS);
}

function isAllowedBirthPackProvider(provider: string | null | undefined): boolean {
  const p = (provider ?? "").trim().toLowerCase();
  return p === "openai" || p === "openrouter" || p === "gemini" || p === "pending";
}

/** Serve LLM packs to the client: full `ready` or partial `generating` with unlockable screens. */
function isClientServablePack(
  row: BirthPackRow | null | undefined,
): row is BirthPackRow {
  if (!row) return false;
  if (isV2Pack(row)) return row.status === "ready";
  if (row.status === "fallback") return false;
  if (!isAllowedBirthPackProvider(row.provider)) return false;
  if (row.status === "ready") return true;
  if (row.status === "generating") {
    const phases = (row.content as BirthIntelligencePackContent)?._generation
      ?.phases_done ?? [];
    if (phases.includes("deterministic_seed")) return false;
    const content = row.content as BirthIntelligencePackContent;
    if (!packHasLlmReadingBody(content)) return false;
    const screens = getPackScreensReady(content);
    if (screens.length === 0) return false;
    if (
      row.provider === "pending" &&
      row.model === "pending" &&
      phases.length === 0
    ) {
      return false;
    }
    return true;
  }
  return false;
}

async function fetchPackByFactSignature(
  supabase: SupabaseClient,
  profileId: string,
  birthInputId: string,
  locale: AppLocale,
  factSignature: string,
  dateStr: string,
): Promise<BirthPackRow | null> {
  const { data, error } = await supabase
    .from("birth_intelligence_packs")
    .select("id, content, provider, model, status, fact_signature, generated_for_date, expires_on, updated_at")
    .eq("profile_id", profileId)
    .eq("birth_input_id", birthInputId)
    .eq("locale", locale)
    .eq("pack_version", BIRTH_PACK_VERSION)
    .eq("engine_version", ENGINE_V)
    .eq("fact_signature", factSignature)
    .in("status", ["ready", "fallback", "generating"])
    .gte("expires_on", dateStr)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data as BirthPackRow | null;
}

async function waitForPackCompletion(
  supabase: SupabaseClient,
  profileId: string,
  birthInputId: string,
  locale: AppLocale,
  factSignature: string,
  dateStr: string,
  maxWaitMs: number = PACK_GENERATION_WAIT_MS,
): Promise<BirthPackRow | null> {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    const row = await fetchPackByFactSignature(
      supabase,
      profileId,
      birthInputId,
      locale,
      factSignature,
      dateStr,
    );
    if (row && row.status === "ready") {
      return row;
    }
    if (!row || row.status !== "generating" || isStaleGeneration(
      (row as BirthPackRow & { updated_at?: string }).updated_at,
    )) {
      break;
    }
    await sleep(PACK_GENERATION_POLL_MS);
  }
  return findBestExistingPack(supabase, profileId, birthInputId, locale);
}

async function clearStalePackGenerations(
  supabase: SupabaseClient,
  profileId: string,
  birthInputId: string,
  locale: AppLocale,
) {
  const emptyStaleBefore = new Date(Date.now() - PACK_GENERATION_EMPTY_STALE_MS)
    .toISOString();
  await supabase
    .from("birth_intelligence_packs")
    .delete()
    .eq("profile_id", profileId)
    .eq("birth_input_id", birthInputId)
    .eq("locale", locale)
    .eq("pack_version", BIRTH_PACK_VERSION)
    .eq("status", "generating")
    .lt("updated_at", emptyStaleBefore);

  const staleBefore = new Date(Date.now() - PACK_GENERATION_STALE_MS).toISOString();
  const { data: staleRows, error: staleError } = await supabase
    .from("birth_intelligence_packs")
    .select("id, content")
    .eq("profile_id", profileId)
    .eq("birth_input_id", birthInputId)
    .eq("locale", locale)
    .eq("pack_version", BIRTH_PACK_VERSION)
    .eq("status", "generating")
    .lt("updated_at", staleBefore);
  if (staleError) throw staleError;
  for (const row of staleRows ?? []) {
    const screens = getPackScreensReady(
      (row.content ?? {}) as BirthIntelligencePackContent,
    );
    if (screens.length > 0) continue;
    await supabase
      .from("birth_intelligence_packs")
      .delete()
      .eq("id", row.id);
  }
}

async function tryClaimPackGeneration(
  supabase: SupabaseClient,
  profile: ProfRow,
  bi: BioRow,
  locale: AppLocale,
  dateStr: string,
  factSignature: string,
  expiresOn: string,
): Promise<boolean> {
  await clearStalePackGenerations(supabase, profile.id, bi.id, locale);

  const { data: inFlight, error: inFlightError } = await supabase
    .from("birth_intelligence_packs")
    .select("id, updated_at, content, status")
    .eq("profile_id", profile.id)
    .eq("birth_input_id", bi.id)
    .eq("locale", locale)
    .eq("pack_version", BIRTH_PACK_VERSION)
    .eq("status", "generating")
    .maybeSingle();
  if (inFlightError) throw inFlightError;
  if (
    inFlight &&
    !isStaleGeneration(inFlight.updated_at as string) &&
    !isEmptyGeneratingStale(inFlight as BirthPackRow & { updated_at?: string })
  ) {
    return false;
  }

  if (inFlight?.id) {
    const screens = getPackScreensReady(
      (inFlight.content ?? {}) as BirthIntelligencePackContent,
    );
    const emptyStale = isEmptyGeneratingStale(
      inFlight as BirthPackRow & { updated_at?: string },
    );
    const fullStale = isStaleGeneration(inFlight.updated_at as string);
    if (emptyStale || (fullStale && screens.length === 0)) {
      await supabase
        .from("birth_intelligence_packs")
        .delete()
        .eq("id", inFlight.id);
    } else if (inFlight) {
      return false;
    }
  }

  const nowIso = new Date().toISOString();
  const { error: insertError } = await supabase
    .from("birth_intelligence_packs")
    .insert({
      profile_id: profile.id,
      birth_input_id: bi.id,
      locale,
      pack_version: BIRTH_PACK_VERSION,
      engine_version: ENGINE_V,
      planner_version: PLANNER_VERSION,
      kernel_version: KERNEL_VERSION,
      provider: "pending",
      model: "pending",
      status: "generating",
      fact_signature: factSignature,
      content: {},
      generated_for_date: dateStr,
      expires_on: expiresOn,
      updated_at: nowIso,
    });
  if (insertError) {
    if (insertError.code === "23505") return false;
    throw insertError;
  }
  return true;
}

/** Read cached pack only — never starts OpenAI / Groq generation. */
async function loadBirthPack(
  supabase: SupabaseClient,
  profile: ProfRow,
  bi: BioRow | null,
  locale: AppLocale,
  dateStr: string,
): Promise<BirthPackRow | null> {
  if (!bi) return null;
  if (readingPipeline() === "v2") {
    const v2 = await loadV2Pack(supabase, profile, bi, locale, dateStr);
    if (v2) {
      attachNatalLuckToContent(
        v2.content as Record<string, unknown>,
        luckMoonSign(bi, profile.current_timezone ?? "Asia/Kolkata", locale),
        locale,
      );
      return v2;
    }
  }
  const best = await findBestExistingPack(supabase, profile.id, bi.id, locale);
  if (best) {
    attachNatalLuckToContent(
      best.content as Record<string, unknown>,
      luckMoonSign(bi, profile.current_timezone ?? "Asia/Kolkata", locale),
      locale,
    );
    return best;
  }
  return null;
}

async function findBestExistingPack(
  supabase: SupabaseClient,
  profileId: string,
  birthInputId: string,
  locale: AppLocale,
): Promise<BirthPackRow | null> {
  // List candidate ids first (tiny payload), then pull full content one row at a time.
  // Usually the newest ready pack qualifies, so this is 2 light queries instead of
  // shipping up to 8 full packs (~100 kB each) on every read.
  const { data: ids, error } = await supabase
    .from("birth_intelligence_packs")
    .select("id")
    .eq("profile_id", profileId)
    .eq("birth_input_id", birthInputId)
    .eq("locale", locale)
    .eq("pack_version", BIRTH_PACK_VERSION)
    .eq("status", "ready")
    .order("created_at", { ascending: false })
    .limit(8);
  if (error) throw error;
  for (const candidate of (ids ?? []) as { id: string }[]) {
    const { data: row, error: rowError } = await supabase
      .from("birth_intelligence_packs")
      .select("id, content, provider, model, status, fact_signature, generated_for_date, expires_on")
      .eq("id", candidate.id)
      .eq("profile_id", profileId)
      .maybeSingle();
    if (rowError) throw rowError;
    const pack = row as BirthPackRow | null;
    if (
      pack && pack.status === "ready" &&
      packHasLlmReadingBody(pack.content as BirthIntelligencePackContent)
    ) {
      return pack;
    }
  }
  return null;
}

async function pruneStalePacks(
  supabase: SupabaseClient,
  profileId: string,
  birthInputId: string,
  locale: AppLocale,
  keepId: string,
) {
  await supabase
    .from("birth_intelligence_packs")
    .delete()
    .eq("profile_id", profileId)
    .eq("birth_input_id", birthInputId)
    .eq("locale", locale)
    .eq("pack_version", BIRTH_PACK_VERSION)
    .neq("id", keepId);
}

function lifeMapChapterHasQuality(chapter: Record<string, unknown>): boolean {
  const theme = safeString(chapter.theme);
  const career = safeString(chapter.career);
  if (theme.length < 6 || career.length < 6) return false;
  if (
    career.includes("Career / Work / Business") ||
    career.includes("పని / కెరీర్ / వ్యాపారం") ||
    safeString(chapter.money).includes("turns messy details into something usable")
  ) {
    return false;
  }
  return true;
}

function phasePlanLifeMapChapter(plan: PhasePlan, locked = false): Record<string, unknown> {
  return {
    period: plan.periodLabel,
    theme: plan.fallbackTitle,
    career: plan.activeDomains.slice(0, 2).join(" / "),
    money: plan.supportThemes[0] ?? plan.evidenceLine,
    family_relationship: plan.domainLenses?.slice(0, 2).join(" / ") ||
      plan.kernelSignals?.slice(0, 2).join(" / ") ||
      plan.evidenceLine,
    avoid: plan.pressureThemes.slice(0, 2).join(" / "),
    share_line: plan.shareHook ?? plan.evidenceLine,
    locked,
  };
}

function ensureLifeMapCoverage(
  content: BirthIntelligencePackContent,
  phasePlans: PhasePlan[],
  locale: AppLocale,
) {
  const currentLifeMap = typeof content.life_map === "object" && content.life_map
    ? content.life_map as Record<string, unknown>
    : {};
  const existingPast = asArray<Record<string, unknown>>(currentLifeMap.past_chapters);
  const existingFuture = asArray<Record<string, unknown>>(currentLifeMap.future_chapters);
  const existingCurrent = typeof currentLifeMap.current_chapter === "object" &&
      currentLifeMap.current_chapter
    ? currentLifeMap.current_chapter as Record<string, unknown>
    : undefined;

  const byPeriod = (rows: Record<string, unknown>[]) =>
    new Map(rows.map((row) => [safeString(row.period), row]));
  const pastByPeriod = byPeriod(existingPast);
  const futureByPeriod = byPeriod(existingFuture);
  const pastPlans = phasePlans.filter((plan) => plan.tense === "past");
  const futurePlans = phasePlans.filter((plan) => plan.tense === "future");
  const currentPlan = phasePlans.find((plan) => plan.tense === "current");
  const currentPeriod = currentPlan?.periodLabel ?? safeString(existingCurrent?.period);

  content.life_map = {
    ...currentLifeMap,
    past_chapters: pastPlans.map((plan, idx) => {
      const fromPeriod = pastByPeriod.get(plan.periodLabel);
      if (fromPeriod && lifeMapChapterHasQuality(fromPeriod)) return fromPeriod;
      const fromIndex = existingPast[idx];
      if (fromIndex && lifeMapChapterHasQuality(fromIndex)) {
        return { ...fromIndex, period: plan.periodLabel };
      }
      return fromPeriod ?? fromIndex ?? phasePlanLifeMapChapter(plan);
    }).filter((row) => safeString(row.period) !== currentPeriod),
    current_chapter: existingCurrent && Object.keys(existingCurrent).length > 0
      ? existingCurrent
      : currentPlan
      ? {
        ...phasePlanLifeMapChapter(currentPlan),
        use_it_for: currentPlan.activeDomains.slice(0, 3).join(" / "),
      }
      : currentLifeMap.current_chapter,
    future_chapters: fillLifeMapFutureGaps(
      futurePlans.map((plan, idx) => {
        const fromPeriod = futureByPeriod.get(plan.periodLabel);
        if (fromPeriod && lifeMapChapterHasQuality(fromPeriod)) {
          return { ...fromPeriod, locked: fromPeriod.locked ?? idx > 0 };
        }
        const fromIndex = existingFuture[idx];
        if (fromIndex && lifeMapChapterHasQuality(fromIndex)) {
          return { ...fromIndex, period: plan.periodLabel, locked: fromIndex.locked ?? idx > 0 };
        }
        return fromPeriod ?? fromIndex ?? phasePlanLifeMapChapter(plan, idx > 0);
      }),
      locale,
    ),
  };
}

function phasePlanToJourneyPhase(
  plan: PhasePlan,
  sortOrder: number,
  proLocked: boolean,
): PackJourneyPhase {
  return {
    sortOrder,
    periodLabel: plan.periodLabel,
    mahadashaLord: plan.mahadashaLord,
    antardashaLord: plan.antardashaLord,
    title: plan.fallbackTitle,
    highlight: plan.evidenceLine,
    sentences: plan.fallbackSentences.slice(0, 2),
    focusAreas: plan.activeDomains,
    tone: plan.supportThemes,
    pressureThemes: plan.pressureThemes,
    phasePulse: plan.phasePulse,
    transitionNote: plan.transitionNote,
    evidenceLine: plan.evidenceLine,
    shareHook: plan.shareHook,
    kernelSignals: plan.kernelSignals,
    domainLenses: plan.domainLenses,
    proLocked,
    subPhases: [],
  };
}

/** Reading-v2+ packs (built by readingToPack) own their Life timeline: never re-map it. */
export function packOwnsTimeline(pack: { fact_signature?: string | null }): boolean {
  return String(pack.fact_signature ?? "").startsWith("v2:");
}

/** Backfill missing journey phases / facts when planner timeline advances. */
function repairPackTimelineCoverage(
  content: BirthIntelligencePackContent,
  phasePlans: PhasePlan[],
  locale: AppLocale,
): boolean {
  if (!phasePlans.length) return false;

  const existing = asArray<PackJourneyPhase>(content.journey_phases);
  const byPeriod = new Map(
    existing.map((phase) => [safeString(phase.periodLabel), phase]),
  );
  let futureSeen = false;

  const repaired = phasePlans.map((plan, idx) => {
    const kept = byPeriod.get(plan.periodLabel);
    let defaultLocked = false;
    if (plan.tense === "future") {
      defaultLocked = futureSeen;
      futureSeen = true;
    }
    if (kept) {
      return {
        ...kept,
        sortOrder: idx,
        proLocked: kept.proLocked ?? defaultLocked,
      };
    }
    return phasePlanToJourneyPhase(plan, idx, defaultLocked);
  });

  const changed = repaired.length !== existing.length ||
    repaired.some((phase, idx) =>
      safeString(existing[idx]?.periodLabel) !== phase.periodLabel
    );

  content.journey_phases = repaired;
  content.journey_phase_facts = phasePlans.map((plan, idx) => ({
    sortOrder: idx,
    periodLabel: plan.periodLabel,
    mahadashaLord: plan.mahadashaLord,
    antardashaLord: plan.antardashaLord,
    tense: plan.tense,
    phasePulse: plan.phasePulse,
    transitionNote: plan.transitionNote,
    supportThemes: plan.supportThemes.slice(0, 3),
    pressureThemes: plan.pressureThemes.slice(0, 2),
  }));
  ensureLifeMapCoverage(content, phasePlans, locale);
  return changed;
}

function parsePeriodEndMonth(period: string): DateTime | null {
  const parts = period.split(" - ");
  const tail = parts.length > 1 ? parts[parts.length - 1] : parts[0];
  const dt = DateTime.fromFormat(tail.trim(), "LLL yyyy");
  return dt.isValid ? dt.endOf("month") : null;
}

function parsePeriodStartMonth(period: string): DateTime | null {
  const head = period.split(" - ")[0]?.trim() ?? period;
  const dt = DateTime.fromFormat(head, "LLL yyyy");
  return dt.isValid ? dt.startOf("month") : null;
}

function fillLifeMapFutureGaps(
  chapters: Record<string, unknown>[],
  locale: AppLocale,
): Record<string, unknown>[] {
  if (chapters.length < 2) return chapters;
  const bridgeCopy: Record<AppLocale, { theme: string; career: string; avoid: string }> = {
    en: {
      theme: "Transition stretch",
      career: "Wrap up loose ends before the next big chapter opens.",
      avoid: "Forcing a big new start before things settle.",
    },
    te: {
      theme: "మధ్యలో ఉన్న టైమ్",
      career: "నెక్స్ట్ పెద్ద దశ ముందు పెండింగ్ పనులు పూర్తి చేయండి.",
      avoid: "రిథమ్ సెట్ అవ్వకముందే పెద్ద కొత్త పని ఫోర్స్ చేయకండి.",
    },
    hi: {
      theme: "बीच का समय",
      career: "अगले बड़े दौर से पहले pending काम पूरे करें.",
      avoid: "लय बैठने से पहले बड़ी नई शुरुआत ज़बरदस्ती न करें.",
    },
  };
  const copy = bridgeCopy[locale] ?? bridgeCopy.en;
  const out: Record<string, unknown>[] = [];
  for (let i = 0; i < chapters.length; i++) {
    out.push(chapters[i]);
    const next = chapters[i + 1];
    if (!next) continue;
    const end = parsePeriodEndMonth(safeString(chapters[i].period));
    const start = parsePeriodStartMonth(safeString(next.period));
    if (!end || !start) continue;
    const gapMonths = start.diff(end, "months").months;
    if (gapMonths >= 4) {
      const bridgeStart = end.plus({ months: 1 }).toFormat("LLL yyyy");
      const bridgeEnd = start.minus({ months: 1 }).toFormat("LLL yyyy");
      out.push({
        period: `${bridgeStart} - ${bridgeEnd}`,
        theme: copy.theme,
        career: copy.career,
        money: copy.career,
        family_relationship: copy.career,
        avoid: copy.avoid,
        share_line: copy.career,
        locked: false,
      });
    }
  }
  return out;
}

const NOTIFY_FALLBACK: Record<AppLocale, Record<string, { title: string; body: string }>> = {
  en: {
    today_ready: { title: "Today's card is ready ☀️", body: "Peek at your timing card before the day gets busy." },
    good_time_reminder: { title: "Good time in 10 minutes", body: "Keep one important task ready for it." },
    good_time_start: { title: "Good time starts now", body: "Do the thing that matters most today." },
    caution_time_reminder: { title: "Careful time in 10 minutes", body: "Ease off soon. Save new starts for later." },
    caution_start: { title: "Ease off now", body: "Don't force a new start right now." },
  },
  te: {
    today_ready: { title: "ఈరోజు కార్డ్ రెడీ ☀️", body: "రోజు హడావిడి స్టార్ట్ అయ్యే ముందే మీ టైమ్ కార్డ్ చూసేయండి." },
    good_time_reminder: { title: "10 నిమిషాల్లో మంచి టైమ్", body: "ఒక ముఖ్యమైన పని దాని కోసం రెడీగా పెట్టుకోండి." },
    good_time_start: { title: "మంచి టైమ్ ఇప్పుడే", body: "ఈరోజు ముఖ్యమైన పని ఇప్పుడే చేసేయండి." },
    caution_time_reminder: { title: "10 నిమిషాల్లో జాగ్రత్త టైమ్", body: "కొత్తవి స్టార్ట్ చేయడం కాసేపు ఆపండి." },
    caution_start: { title: "ఇప్పుడు కాస్త స్లో", body: "ఈ టైమ్‌లో కొత్త పనులు ఫోర్స్ చేసి స్టార్ట్ చేయకండి." },
  },
  hi: {
    today_ready: { title: "आज का कार्ड तैयार है", body: "दिन की भागदौड़ से पहले अपना समय कार्ड देखें।" },
    good_time_reminder: { title: "10 मिनट में शुभ समय", body: "एक ज़रूरी काम इसके लिए तैयार रखें।" },
    good_time_start: { title: "शुभ समय अभी शुरू", body: "आज के सबसे ज़रूरी काम के लिए इसका उपयोग करें।" },
    caution_time_reminder: { title: "10 मिनट में सावधानी का समय", body: "कुछ देर नई शुरुआत टालें।" },
    caution_start: { title: "अब हल्के चलें", body: "इस समय में कोई नई शुरुआत ज़बरदस्ती न करें।" },
  },
};

async function persistNotificationSchedule(
  supabase: SupabaseClient,
  pack: BirthPackRow,
  profile: ProfRow,
  bi: BioRow,
  locale: AppLocale,
  timing: DailyTimingFact[],
) {
  // Retired: 10x Web Push engine computes live schedules & persists inbox in push_deliveries.
  void supabase; void pack; void profile; void bi; void locale; void timing;
  return;
  const notifications = (pack.content.notification_copy ?? {}) as Record<string, { title?: unknown; body?: unknown } | undefined>;
  const fb = NOTIFY_FALLBACK[locale] ?? NOTIFY_FALLBACK.en;
  const copy = (key: string) => ({
    title: safeString(notifications?.[key]?.title) || fb[key].title,
    body: safeString(notifications?.[key]?.body) || fb[key].body,
  });
  // v2 readings live in public.readings; the legacy FK only points at birth_intelligence_packs.
  const packId = isV2Pack(pack) ? null : pack.id;
  const zone = profile.current_timezone ?? "Asia/Kolkata";
  const nowIso = new Date().toISOString();
  const notificationRows = timing.slice(0, 7).flatMap((day) => {
    const date = DateTime.fromISO(day.date, { zone });
    const base = { profile_id: profile.id, birth_input_id: bi.id, pack_id: packId, locale, updated_at: nowIso };
    const rows: Record<string, unknown>[] = [{
      ...base,
      notification_key: `today-ready:${day.date}`,
      notification_type: "today_ready",
      scheduled_at: date.set({ hour: 6, minute: 30 }).toUTC().toISO(),
      ...copy("today_ready"),
      deep_link: "muhurtha://today",
      payload: { date: day.date },
    }];
    const goodFirst = day.good[0];
    if (goodFirst) {
      const start = DateTime.fromISO(`${day.date}T${goodFirst.start}`, { zone });
      const reminder = start.minus({ minutes: 10 });
      if (reminder > DateTime.now().setZone(zone)) {
        rows.push({
          ...base,
          notification_key: `good-reminder:${day.date}:${goodFirst.start}`,
          notification_type: "good_time_reminder",
          scheduled_at: reminder.toUTC().toISO(),
          ...copy("good_time_reminder"),
          deep_link: "muhurtha://timing",
          payload: { date: day.date, window: goodFirst, minutes_before: 10 },
        });
      }
      rows.push({
        ...base,
        notification_key: `good-start:${day.date}:${goodFirst.start}`,
        notification_type: "good_time_start",
        scheduled_at: start.toUTC().toISO(),
        ...copy("good_time_start"),
        deep_link: "muhurtha://timing",
        payload: { date: day.date, window: goodFirst },
      });
    }
    const cautionFirst = day.caution[0];
    if (cautionFirst) {
      const start = DateTime.fromISO(`${day.date}T${cautionFirst.start}`, { zone });
      const reminder = start.minus({ minutes: 10 });
      if (reminder > DateTime.now().setZone(zone)) {
        rows.push({
          ...base,
          notification_key: `caution-reminder:${day.date}:${cautionFirst.start}`,
          notification_type: "caution_time_reminder",
          scheduled_at: reminder.toUTC().toISO(),
          ...copy("caution_time_reminder"),
          deep_link: "muhurtha://today",
          payload: { date: day.date, window: cautionFirst, minutes_before: 10 },
        });
      }
      rows.push({
        ...base,
        notification_key: `caution-start:${day.date}:${cautionFirst.start}`,
        notification_type: "caution_start",
        scheduled_at: start.toUTC().toISO(),
        ...copy("caution_start"),
        deep_link: "muhurtha://today",
        payload: { date: day.date, window: cautionFirst },
      });
    }
    return rows;
  });
  // Legacy table: nothing reads these rows (push.ts builds alerts live from the day verdict).
  // Writes are off; NOTIFICATION_SCHEDULE_WRITES=1 turns them back on.
  if (notificationRows.length && Deno.env.get("NOTIFICATION_SCHEDULE_WRITES") === "1") {
    const { error } = await supabase.from("notification_schedule").upsert(
      notificationRows,
      { onConflict: "profile_id,notification_key,locale" },
    );
    if (error) throw error;
  }
}

async function persistPartialBirthPack(
  supabase: SupabaseClient,
  profileId: string,
  birthInputId: string,
  locale: AppLocale,
  factSignature: string,
  partial: BirthIntelligencePackContent,
  llm?: { provider: string; model: string },
): Promise<void> {
  const update: Record<string, unknown> = {
    content: partial,
    updated_at: new Date().toISOString(),
  };
  if (llm?.provider) {
    update.provider = llm.provider;
    if (llm.model) update.model = llm.model;
  }
  const { error } = await supabase
    .from("birth_intelligence_packs")
    .update(update)
    .eq("profile_id", profileId)
    .eq("birth_input_id", birthInputId)
    .eq("locale", locale)
    .eq("pack_version", BIRTH_PACK_VERSION)
    .eq("fact_signature", factSignature)
    .eq("status", "generating");
  if (error) {
    console.warn(`[birth-pack] partial persist failed: ${error.message}`);
    await logAppEvent(
      supabase,
      profileId,
      "birth_pack",
      "warn",
      "partial_persist_failed",
      undefined,
      { locale, factSignature: factSignature.slice(0, 80), error: error.message },
    );
  }
}

async function persistNotificationScheduleBestEffort(
  supabase: SupabaseClient,
  pack: BirthPackRow,
  profile: ProfRow,
  bi: BioRow,
  locale: AppLocale,
  timing: DailyTimingFact[],
) {
  try {
    await persistNotificationSchedule(supabase, pack, profile, bi, locale, timing);
  } catch (error) {
    await logAppEvent(
      supabase,
      profile.id,
      "birth_pack",
      "warn",
      errorMessage(error),
      error instanceof Error ? error.stack : undefined,
      {
        stage: "persist_notification_schedule",
        packId: pack.id,
        locale,
      },
    );
  }
}

function packAdvanceAgeMs(
  row: BirthPackRow & { updated_at?: string },
): number {
  const ts = Date.parse(row.updated_at ?? "");
  if (!Number.isFinite(ts)) return Number.POSITIVE_INFINITY;
  return Date.now() - ts;
}

function shouldSchedulePackAdvance(
  row: BirthPackRow & { updated_at?: string },
): boolean {
  if (row.status !== "generating") return false;
  const content = row.content as BirthIntelligencePackContent;
  if (isPhaseAdvanceLocked(content)) return false;
  const remaining = birthPackPhasesRemaining(content);
  if (remaining.length === 0) return false;
  return packAdvanceAgeMs(row) >= PACK_ADVANCE_DEBOUNCE_MS;
}

function isPackGenerationStalled(
  row: BirthPackRow & { updated_at?: string },
): boolean {
  if (row.status !== "generating") return false;
  const content = row.content as BirthIntelligencePackContent;
  if (isPhaseAdvanceLocked(content)) return false;
  const remaining = birthPackPhasesRemaining(content);
  if (remaining.length === 0) return false;
  return packAdvanceAgeMs(row) >= PACK_ADVANCE_STALL_MS;
}

async function tryAcquirePhaseLock(
  supabase: SupabaseClient,
  profileId: string,
  birthInputId: string,
  locale: AppLocale,
  factSignature: string,
  row: BirthPackRow & { updated_at?: string },
): Promise<boolean> {
  const content = (row.content ?? {}) as BirthIntelligencePackContent;
  if (isPhaseAdvanceLocked(content)) return false;

  const nextPhase = nextBirthPackPhase(content);
  if (!nextPhase) return false;

  const until = new Date(Date.now() + PACK_PHASE_LOCK_MS).toISOString();
  const nowIso = new Date().toISOString();
  const lockedContent: BirthIntelligencePackContent = {
    ...content,
    _generation: {
      phases_done: content._generation?.phases_done ?? [],
      screens_ready: getPackScreensReady(content),
      updated_at: nowIso,
      advancing_phase: nextPhase,
      advancing_until: until,
    },
  };

  let query = supabase
    .from("birth_intelligence_packs")
    .update({ content: lockedContent, updated_at: nowIso })
    .eq("profile_id", profileId)
    .eq("birth_input_id", birthInputId)
    .eq("locale", locale)
    .eq("pack_version", BIRTH_PACK_VERSION)
    .eq("fact_signature", factSignature)
    .eq("status", "generating");

  if (row.updated_at) {
    query = query.eq("updated_at", row.updated_at);
  }

  const { data, error } = await query.select("id").maybeSingle();
  if (error) {
    console.warn(`[birth-pack] phase lock acquire failed: ${error.message}`);
    return false;
  }
  return Boolean(data);
}

async function releasePhaseLock(
  supabase: SupabaseClient,
  profileId: string,
  birthInputId: string,
  locale: AppLocale,
  factSignature: string,
  dateStr: string,
): Promise<void> {
  const row = await fetchPackByFactSignature(
    supabase,
    profileId,
    birthInputId,
    locale,
    factSignature,
    dateStr,
  );
  if (!row) return;
  const content = (row.content ?? {}) as BirthIntelligencePackContent;
  if (!content._generation?.advancing_until) return;

  const cleared: BirthIntelligencePackContent = {
    ...content,
    _generation: {
      phases_done: content._generation?.phases_done ?? [],
      screens_ready: getPackScreensReady(content),
      updated_at: new Date().toISOString(),
    },
  };

  await supabase
    .from("birth_intelligence_packs")
    .update({
      content: cleared,
      updated_at: new Date().toISOString(),
    })
    .eq("profile_id", profileId)
    .eq("birth_input_id", birthInputId)
    .eq("locale", locale)
    .eq("pack_version", BIRTH_PACK_VERSION)
    .eq("fact_signature", factSignature)
    .eq("status", "generating");
}

type BirthPackContinuationContext = {
  supabase: SupabaseClient;
  profile: ProfRow;
  bi: BioRow;
  locale: AppLocale;
  dateStr: string;
  factSignature: string;
  expiresOn: string;
  packFacts: Record<string, unknown>;
  packQualityExpected: Parameters<typeof validateBirthPackQuality>[1];
  timing: DailyTimingFact[];
};

function scheduleBirthPackAdvanceIfNeeded(
  ctx: BirthPackContinuationContext,
  row: BirthPackRow | null | undefined,
): void {
  if (!row || row.status !== "generating") return;
  const remaining = birthPackPhasesRemaining(
    row.content as BirthIntelligencePackContent,
  );
  if (remaining.length === 0) return;
  scheduleBirthPackAdvance(ctx);
}

function scheduleBirthPackAdvance(ctx: BirthPackContinuationContext): void {
  const task = continueBirthPackGeneration(ctx, {
    maxPhases: PACK_ADVANCE_MAX_PHASES,
  });
  const edgeRuntime = (globalThis as {
    EdgeRuntime?: { waitUntil?: (promise: Promise<unknown>) => void };
  }).EdgeRuntime;
  if (edgeRuntime?.waitUntil) {
    edgeRuntime.waitUntil(task);
  } else {
    task.catch((error) => {
      console.error("[birth-pack] phased advance failed", error);
    });
  }
}

async function maybeResumeBirthPackGeneration(
  ctx: BirthPackContinuationContext,
  row: BirthPackRow & { updated_at?: string },
): Promise<BirthPackRow | null> {
  if (!shouldSchedulePackAdvance(row)) return row;

  if (isPackGenerationStalled(row)) {
    await continueBirthPackGeneration(ctx, { maxPhases: PACK_ADVANCE_MAX_PHASES });
    const refreshed = await fetchPackByFactSignature(
      ctx.supabase,
      ctx.profile.id,
      ctx.bi.id,
      ctx.locale,
      ctx.factSignature,
      ctx.dateStr,
    );
    return refreshed;
  }

  scheduleBirthPackAdvance(ctx);
  return row;
}

async function continueBirthPackGeneration(
  ctx: BirthPackContinuationContext,
  opts?: { maxPhases?: number },
): Promise<void> {
  const {
    supabase,
    profile,
    bi,
    locale,
    dateStr,
    factSignature,
    expiresOn,
    packFacts,
    packQualityExpected,
    timing,
  } = ctx;
  const maxPhases = opts?.maxPhases ?? PACK_ADVANCE_MAX_PHASES;

  try {
    const row = await fetchPackByFactSignature(
      supabase,
      profile.id,
      bi.id,
      locale,
      factSignature,
      dateStr,
    );
    if (!row || row.status !== "generating") return;

    const rowWithTs = row as BirthPackRow & { updated_at?: string };
    const existing = (row.content ?? {}) as BirthIntelligencePackContent;
    if (isPhaseAdvanceLocked(existing)) return;

    if (!(await tryAcquirePhaseLock(
      supabase,
      profile.id,
      bi.id,
      locale,
      factSignature,
      rowWithTs,
    ))) {
      return;
    }

    try {
      const lockedRow = await fetchPackByFactSignature(
        supabase,
        profile.id,
        bi.id,
        locale,
        factSignature,
        dateStr,
      );
      const lockedContent = (lockedRow?.content ?? existing) as BirthIntelligencePackContent;

      const result = await advanceBirthPackPhases(locale, packFacts, {
        supabase,
        profileId: profile.id,
        existingContent: lockedContent,
        maxPhases,
        onPhaseComplete: async (_phase, merged, llm) => {
          await persistPartialBirthPack(
            supabase,
            profile.id,
            bi.id,
            locale,
            factSignature,
            merged,
            llm,
          );
        },
      });

      if (result.complete && result.envelope) {
      const content = result.merged;
      const provider = result.envelope.provider;
      const model = result.envelope.model;
      attachNatalLuckToContent(
        content as Record<string, unknown>,
        luckMoonSign(bi, profile.current_timezone ?? "Asia/Kolkata", locale),
        locale,
      );
      const { data: saved, error: saveError } = await supabase
        .from("birth_intelligence_packs")
        .upsert({
          profile_id: profile.id,
          birth_input_id: bi.id,
          locale,
          pack_version: BIRTH_PACK_VERSION,
          engine_version: ENGINE_V,
          planner_version: PLANNER_VERSION,
          kernel_version: KERNEL_VERSION,
          provider,
          model,
          status: "ready",
          fact_signature: factSignature,
          content,
          generated_for_date: dateStr,
          expires_on: expiresOn,
          updated_at: new Date().toISOString(),
        }, {
          onConflict: "profile_id,birth_input_id,locale,pack_version,fact_signature",
        })
        .select("id, content, provider, model, status, fact_signature, generated_for_date, expires_on")
        .single();
      if (saveError) throw saveError;
      const pack = saved as BirthPackRow;
      await pruneStalePacks(supabase, profile.id, bi.id, locale, pack.id);
      await persistNotificationScheduleBestEffort(
        supabase,
        pack,
        profile,
        bi,
        locale,
        timing,
      );
      return;
    }

    if (
      !result.complete &&
      birthPackPhasesRemaining(result.merged).length === 0
    ) {
      const rowProvider = lockedRow?.provider ?? "openai";
      const rowModel = lockedRow?.model ?? "gpt-5.4-mini";
      const promoted = await tryPromoteBackfilledPack(
        supabase,
        profile,
        bi,
        locale,
        factSignature,
        dateStr,
        expiresOn,
        result.merged,
        packQualityExpected,
        { provider: rowProvider, model: rowModel },
        timing,
      );
      if (promoted) return;
    }

    if (result.failedPhase) {
      await logAppEvent(
        supabase,
        profile.id,
        "birth_pack",
        "warn",
        "birth_pack_phase_failed",
        undefined,
        {
          locale,
          phase: result.failedPhase,
          phasesRun: result.phasesRun,
        },
      );
    }
    } finally {
      await releasePhaseLock(
        supabase,
        profile.id,
        bi.id,
        locale,
        factSignature,
        dateStr,
      );
    }
  } catch (error) {
    await logAppEvent(
      supabase,
      profile.id,
      "birth_pack",
      "error",
      "birth_pack_generation_failed",
      error instanceof Error ? error.stack : undefined,
      { locale, error: errorMessage(error) },
    );
    const current = await fetchPackByFactSignature(
      supabase,
      profile.id,
      bi.id,
      locale,
      factSignature,
      dateStr,
    );
    if (!isClientServablePack(current)) {
      await supabase
        .from("birth_intelligence_packs")
        .delete()
        .eq("profile_id", profile.id)
        .eq("birth_input_id", bi.id)
        .eq("locale", locale)
        .eq("pack_version", BIRTH_PACK_VERSION)
        .eq("status", "generating")
        .eq("fact_signature", factSignature);
    }
  }
}

/** Label of the partner/friend chart this birth input belongs to (null for the owner). */
async function chartSubjectName(
  supabase: SupabaseClient,
  profile: ProfRow,
  bi: BioRow,
): Promise<string | null> {
  // Look up by birth_input_id: BioRow selects don't include `source`, so a source check
  // silently returned null and friend charts were written with the owner's name.
  const { data } = await supabase
    .from("chart_profiles")
    .select("label")
    .eq("owner_profile_id", profile.id)
    .eq("birth_input_id", bi.id)
    .maybeSingle();
  return (data?.label as string | undefined)?.trim() || null;
}

/** Children (incl. infants) need parent-facing copy, not career/romance/money advice. */
function lifeStageNote(age: number): string | null {
  if (!Number.isFinite(age) || age >= 13) return null;
  if (age < 3) {
    return "Subject is an infant/toddler. Write for a parent reading about their child: temperament, care rhythm, sleep/feeding/health routines, family harmony and blessings. No career, money, romance, marriage or exam advice.";
  }
  return "Subject is a child. Write for a parent: temperament, learning style, play, health routine and family harmony. No career, money, romance or marriage advice.";
}

function runInBackground(task: Promise<unknown>, label: string): void {
  const edgeRuntime = (globalThis as {
    EdgeRuntime?: { waitUntil?: (promise: Promise<unknown>) => void };
  }).EdgeRuntime;
  const guarded = task.catch((error) => console.error(`[bg] ${label} failed`, error));
  if (edgeRuntime?.waitUntil) edgeRuntime.waitUntil(guarded);
}

/** Phases a background worker runs per kick (each is one LLM call). */
const PACK_KICK_PHASES = 2;
/** Do not re-kick a generating row that was touched this recently. */
const PACK_KICK_DEBOUNCE_MS = 4_000;

type PackProgress = { state: "started" | "generating" | "queued" | "ready" | "failed"; done: number; total: number };

/**
 * Non-blocking generation driver for the client poll loop: starts (or nudges) phased pack
 * generation in the background and returns progress immediately. Safe to call repeatedly;
 * the claim row + phase lock make concurrent kicks no-ops.
 */
async function kickBirthPackGeneration(
  supabase: SupabaseClient,
  profile: ProfRow,
  bi: BioRow,
  locale: AppLocale,
  dateStr: string,
  v2opts?: { fromClient?: boolean; retry?: boolean },
): Promise<PackProgress> {
  if (readingPipeline() === "v2") {
    const r = await ensureV2Reading(supabase, profile, bi, locale, dateStr, v2opts ?? {});
    return v2ProgressToPack(r.pack ? null : r.progress);
  }
  const total = BIRTH_PACK_PHASE_ORDER.length;
  const subjectName = await chartSubjectName(supabase, profile, bi);
  const ctx = buildBirthPackContext(supabase, profile, bi, locale, dateStr, subjectName);
  const row = await fetchPackByFactSignature(
    supabase,
    profile.id,
    bi.id,
    locale,
    ctx.factSignature,
    dateStr,
  ) as (BirthPackRow & { updated_at?: string }) | null;

  if (!row || row.status === "fallback") {
    const claimed = await tryClaimPackGeneration(
      supabase,
      profile,
      bi,
      locale,
      dateStr,
      ctx.factSignature,
      ctx.expiresOn,
    );
    if (!claimed) return { state: "queued", done: 0, total };
    await logAppEvent(
      supabase,
      profile.id,
      "birth_pack",
      "info",
      "birth_pack_llm_started",
      undefined,
      { locale, factSignature: ctx.factSignature.slice(0, 120), mode: "kick-background" },
    );
    runInBackground(continueBirthPackGeneration(ctx, { maxPhases: PACK_KICK_PHASES }), "pack kick");
    return { state: "started", done: 0, total };
  }

  if (row.status === "ready") return { state: "ready", done: total, total };

  const content = (row.content ?? {}) as BirthIntelligencePackContent;
  const remaining = birthPackPhasesRemaining(content);
  const done = Math.max(0, total - remaining.length);
  if (!isPhaseAdvanceLocked(content) && packAdvanceAgeMs(row) >= PACK_KICK_DEBOUNCE_MS) {
    // remaining === 0 → continueBirthPackGeneration promotes the backfilled pack to ready.
    runInBackground(continueBirthPackGeneration(ctx, { maxPhases: PACK_KICK_PHASES }), "pack advance");
  }
  return { state: "generating", done, total };
}

/** A generating pack untouched this long has lost its driver (client closed or stopped polling). */
const PACK_SWEEP_IDLE_MS = 45_000;
/** Only rescue recent generations; older orphans are cleaned up by the normal stale logic. */
const PACK_SWEEP_MAX_AGE_MS = 2 * 24 * 60 * 60 * 1000;

/**
 * Server-side safety net (pg_cron): phased packs only advance while a client request drives
 * them, so a new user who closes onboarding mid-generation was left with a half-built pack.
 * Nudge every recent, idle `generating` pack forward a couple of phases in the background.
 */
export async function sweepStalledBirthPacks(
  adminSupabase: SupabaseClient,
  opts?: { limit?: number },
): Promise<Record<string, unknown>> {
  const idleBefore = new Date(Date.now() - PACK_SWEEP_IDLE_MS).toISOString();
  const createdAfter = new Date(Date.now() - PACK_SWEEP_MAX_AGE_MS).toISOString();
  const { data: rows, error } = await adminSupabase
    .from("birth_intelligence_packs")
    .select("id, profile_id, birth_input_id, locale, fact_signature")
    .eq("pack_version", BIRTH_PACK_VERSION)
    .eq("status", "generating")
    .lt("updated_at", idleBefore)
    .gt("created_at", createdAfter)
    .order("updated_at", { ascending: true })
    .limit(opts?.limit ?? 5);
  if (error) throw error;
  const results: Record<string, unknown>[] = [];
  for (const row of (rows ?? []) as {
    id: string;
    profile_id: string;
    birth_input_id: string;
    locale: string;
    fact_signature: string | null;
  }[]) {
    try {
      const { data: profile } = await adminSupabase
        .from("profiles")
        .select(
          "id, current_city, current_timezone, current_lat, current_lng, display_name, language_code, explanation_mode, onboarding_intent",
        )
        .eq("id", row.profile_id)
        .maybeSingle();
      if (!profile) continue;
      const bi = await withBirthPlacePrecision(
        await getBirthInput(adminSupabase, row.birth_input_id, row.profile_id),
      );
      if (!bi) continue;
      const prof = profile as ProfRow;
      const locale = normalizeLocale(row.locale);
      const dateStr = todayInTimezone(prof.current_timezone ?? "Asia/Kolkata");
      // Only drive the exact row that stalled; never start a brand-new (paid) generation here.
      const subjectName = await chartSubjectName(adminSupabase, prof, bi);
      const ctx = buildBirthPackContext(adminSupabase, prof, bi, locale, dateStr, subjectName);
      if (ctx.factSignature !== row.fact_signature) {
        results.push({ id: row.id, skipped: "signature_changed" });
        continue;
      }
      const progress = await kickBirthPackGeneration(adminSupabase, prof, bi, locale, dateStr);
      results.push({ id: row.id, ...progress });
    } catch (e) {
      results.push({ id: row.id, error: errorMessage(e) });
    }
  }
  return { considered: rows?.length ?? 0, results };
}

/** Deterministic facts + signature for a birth pack (no I/O). */
function buildBirthPackContext(
  supabase: SupabaseClient,
  profile: ProfRow,
  bi: BioRow,
  locale: AppLocale,
  dateStr: string,
  subjectName?: string | null,
): BirthPackContinuationContext {
  const tz = profile.current_timezone ?? "Asia/Kolkata";
  const refInstant = parseDateAsUtcInstant(dateStr, tz);
  const { segments } = computeTimeline(bi, tz);
  const currentLords = segments.length ? vimshottariLordsAt(segments, refInstant) : null;
  const kernel = buildKernelForBirthInput(
    bi,
    profile,
    locale,
    refInstant,
    currentLords?.mdLord,
    currentLords?.adLord,
  );
  const timing = dailyTimingFacts(profile, dateStr, PACK_DAILY_DAYS, tz);
  const phasePlans = buildPackPhasePlans(bi, profile, locale, refInstant, kernel);
  const intent = profile.onboarding_intent ?? {};
  const factSignature = buildFactSignature([
    profile.id,
    bi.id,
    locale,
    BIRTH_PACK_VERSION,
    ENGINE_V,
    PLANNER_VERSION,
    KERNEL_VERSION,
    currentLords?.mdLord,
    currentLords?.adLord,
    kernel?.natal.archetype.key,
    kernel?.period.line,
    intentFingerprint(intent),
    phasePlans.map((p) => `${p.periodLabel}:${p.mahadashaLord}-${p.antardashaLord}:${p.tense}`)
      .join("|"),
    ...(subjectName ? [`subject:${subjectName}`] : []),
  ]);

  const lifeChapter = lifeChapterInfo(kernel, locale);
  const packFacts = {
    profile: {
      // For a partner/friend chart the reading is about that person, not the account owner.
      display_name: subjectName || profile.display_name,
      subject_is_account_owner: !subjectName,
      current_city: profile.current_city,
      language_code: profile.language_code,
      explanation_mode: profile.explanation_mode,
    },
    inferred_life_signals: inferLifeSignals(
      kernel,
      calculateAge(bi.date_of_birth),
      intent,
    ),
    birth: {
      date_of_birth: bi.date_of_birth,
      birth_place: bi.birth_place,
      birth_input_mode: bi.birth_input_mode,
      has_exact_time: bi.exact_birth_time != null,
      janma_nakshatra: bi.janma_nakshatra,
      nakshatra_pada: bi.nakshatra_pada,
      timezone: bi.birth_timezone,
      age: calculateAge(bi.date_of_birth),
      ...(lifeStageNote(calculateAge(bi.date_of_birth))
        ? { life_stage_note: lifeStageNote(calculateAge(bi.date_of_birth)) }
        : {}),
    },
    locale,
    generation_date: dateStr,
    date_range: {
      daily_days: PACK_DAILY_DAYS,
      weekly_weeks: PACK_WEEKLY_WEEKS,
      monthly_months: PACK_MONTHLY_MONTHS,
    },
    personalization_kernel: kernel,
    current_life_chapter: lifeChapter,
    daily_timing_facts: timing,
    weekly_keys: Array.from({ length: PACK_WEEKLY_WEEKS }, (_, idx) =>
      weekCardKey(
        DateTime.fromISO(dateStr, { zone: tz }).plus({ weeks: idx }).toISODate()!,
        tz,
      )),
    monthly_keys: Array.from(
      { length: PACK_MONTHLY_MONTHS },
      (_, idx) =>
        monthCardKey(DateTime.fromISO(dateStr, { zone: tz }).plus({ months: idx }).toISODate()!),
    ),
    journey_phase_facts: phasePlans.map((p) => ({
      sortOrder: p.id,
      periodLabel: p.periodLabel,
      mahadashaLord: p.mahadashaLord,
      antardashaLord: p.antardashaLord,
      tense: p.tense,
      activeDomains: p.activeDomains,
      supportThemes: p.supportThemes,
      pressureThemes: p.pressureThemes,
      phasePulse: p.phasePulse,
      transitionNote: p.transitionNote,
      evidenceLine: p.evidenceLine,
      domainLenses: p.domainLenses,
      kernelSignals: p.kernelSignals,
      proLocked: false,
    })),
  };

  const weeklyKeys = packFacts.weekly_keys as string[];
  const monthlyKeys = packFacts.monthly_keys as string[];
  const packQualityExpected = {
    dailyCount: timing.length,
    weeklyCount: weeklyKeys.length,
    monthlyCount: monthlyKeys.length,
    dailyKeys: timing.map((day) => day.date),
    weeklyKeys,
    monthlyKeys,
    journeyPhaseCount: phasePlans.length,
    pastChapterCount: phasePlans.filter((plan) => plan.tense === "past").length,
    futureChapterCount: phasePlans.filter((plan) => plan.tense === "future").length,
  };

  const expiresOn = DateTime.fromISO(dateStr, { zone: tz }).plus({ days: PACK_DAILY_DAYS - 1 })
    .toISODate()!;

  const continuationCtx: BirthPackContinuationContext = {
    supabase,
    profile,
    bi,
    locale,
    dateStr,
    factSignature,
    expiresOn,
    packFacts,
    packQualityExpected,
    timing,
  };
  return continuationCtx;
}

async function ensureBirthPack(
  supabase: SupabaseClient,
  profile: ProfRow,
  bi: BioRow | null,
  locale: AppLocale,
  dateStr: string,
): Promise<BirthPackRow | null> {
  if (!bi) return null;
  if (readingPipeline() === "v2") {
    const r = await ensureV2Reading(supabase, profile, bi, locale, dateStr);
    if (r.pack) {
      attachNatalLuckToContent(
        r.pack.content as Record<string, unknown>,
        luckMoonSign(bi, profile.current_timezone ?? "Asia/Kolkata", locale),
        locale,
      );
    }
    return r.pack;
  }
  const subjectName = await chartSubjectName(supabase, profile, bi);
  const continuationCtx = buildBirthPackContext(supabase, profile, bi, locale, dateStr, subjectName);
  const { factSignature, expiresOn, timing, packQualityExpected } = continuationCtx;
  const { data: existing, error: existingError } = await supabase
    .from("birth_intelligence_packs")
    .select("id, content, provider, model, status, fact_signature, generated_for_date, expires_on")
    .eq("profile_id", profile.id)
    .eq("birth_input_id", bi.id)
    .eq("locale", locale)
    .eq("pack_version", BIRTH_PACK_VERSION)
    .eq("engine_version", ENGINE_V)
    .eq("fact_signature", factSignature)
    .eq("status", "ready")
    .gte("expires_on", dateStr)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existingError) throw existingError;
  if (existing) {
    const pack = existing as BirthPackRow;
    attachNatalLuckToContent(
      pack.content as Record<string, unknown>,
      luckMoonSign(bi, profile.current_timezone ?? "Asia/Kolkata", locale),
      locale,
    );
    await persistNotificationScheduleBestEffort(supabase, pack, profile, bi, locale, timing);
    return pack;
  }

  const cached = await findBestExistingPack(supabase, profile.id, bi.id, locale);
  if (cached && countTodayCards(cached.content) >= PACK_DAILY_DAYS) {
    attachNatalLuckToContent(
      cached.content as Record<string, unknown>,
      luckMoonSign(bi, profile.current_timezone ?? "Asia/Kolkata", locale),
      locale,
    );
    await persistNotificationScheduleBestEffort(supabase, cached, profile, bi, locale, timing);
    return cached;
  }


  const exactRow = await fetchPackByFactSignature(
    supabase,
    profile.id,
    bi.id,
    locale,
    factSignature,
    dateStr,
  );
  if (isClientServablePack(exactRow)) {
    attachNatalLuckToContent(
      exactRow.content as Record<string, unknown>,
      luckMoonSign(bi, profile.current_timezone ?? "Asia/Kolkata", locale),
      locale,
    );
    await persistNotificationScheduleBestEffort(supabase, exactRow, profile, bi, locale, timing);
    if (exactRow.status === "generating") {
      if (birthPackPhasesRemaining(exactRow.content as BirthIntelligencePackContent).length === 0) {
        await tryPromoteBackfilledPack(
          supabase,
          profile,
          bi,
          locale,
          factSignature,
          dateStr,
          expiresOn,
          exactRow.content as BirthIntelligencePackContent,
          packQualityExpected,
          {
            provider: exactRow.provider ?? "openai",
            model: exactRow.model ?? "gpt-5.4-mini",
          },
          timing,
        );
        const promotedRow = await fetchPackByFactSignature(
          supabase,
          profile.id,
          bi.id,
          locale,
          factSignature,
          dateStr,
        );
        if (promotedRow?.status === "ready") {
          attachNatalLuckToContent(
            promotedRow.content as Record<string, unknown>,
            luckMoonSign(bi, profile.current_timezone ?? "Asia/Kolkata", locale),
            locale,
          );
          await persistNotificationScheduleBestEffort(
            supabase,
            promotedRow,
            profile,
            bi,
            locale,
            timing,
          );
          return promotedRow;
        }
      }
      const resumed = await maybeResumeBirthPackGeneration(continuationCtx, exactRow);
      if (resumed && isClientServablePack(resumed)) {
        attachNatalLuckToContent(
          resumed.content as Record<string, unknown>,
          luckMoonSign(bi, profile.current_timezone ?? "Asia/Kolkata", locale),
          locale,
        );
        return resumed;
      }
    }
    return exactRow;
  }

  const claimed = await tryClaimPackGeneration(
    supabase,
    profile,
    bi,
    locale,
    dateStr,
    factSignature,
    expiresOn,
  );
  if (!claimed) {
    const inFlight = await fetchPackByFactSignature(
      supabase,
      profile.id,
      bi.id,
      locale,
      factSignature,
      dateStr,
    );
    if (isClientServablePack(inFlight)) {
      attachNatalLuckToContent(
        inFlight.content as Record<string, unknown>,
        luckMoonSign(bi, profile.current_timezone ?? "Asia/Kolkata", locale),
        locale,
      );
      const resumed = await maybeResumeBirthPackGeneration(continuationCtx, inFlight);
      if (resumed && isClientServablePack(resumed)) {
        attachNatalLuckToContent(
          resumed.content as Record<string, unknown>,
          luckMoonSign(bi, profile.current_timezone ?? "Asia/Kolkata", locale),
          locale,
        );
        return resumed;
      }
      return inFlight;
    }

    const waited = await waitForPackCompletion(
      supabase,
      profile.id,
      bi.id,
      locale,
      factSignature,
      dateStr,
      isEmptyGeneratingPack(inFlight) ? PACK_GENERATION_EMPTY_WAIT_MS : PACK_GENERATION_WAIT_MS,
    );
    if (isClientServablePack(waited)) {
      attachNatalLuckToContent(
        waited.content as Record<string, unknown>,
        luckMoonSign(bi, profile.current_timezone ?? "Asia/Kolkata", locale),
        locale,
      );
      await persistNotificationScheduleBestEffort(supabase, waited, profile, bi, locale, timing);
      return waited;
    }
    const bestAfterWait = await findBestExistingPack(supabase, profile.id, bi.id, locale);
    if (isClientServablePack(bestAfterWait)) {
      attachNatalLuckToContent(
        bestAfterWait.content as Record<string, unknown>,
        luckMoonSign(bi, profile.current_timezone ?? "Asia/Kolkata", locale),
        locale,
      );
      await persistNotificationScheduleBestEffort(supabase, bestAfterWait, profile, bi, locale, timing);
      return bestAfterWait;
    }
    return null;
  }

  await logAppEvent(
    supabase,
    profile.id,
    "birth_pack",
    "info",
    "birth_pack_llm_started",
    undefined,
    { locale, factSignature: factSignature.slice(0, 120), mode: "phased" },
  );

  await continueBirthPackGeneration(continuationCtx, {
    maxPhases: PACK_ADVANCE_MAX_PHASES,
  });

  const afterFirstPhase = await fetchPackByFactSignature(
    supabase,
    profile.id,
    bi.id,
    locale,
    factSignature,
    dateStr,
  );
  if (isClientServablePack(afterFirstPhase)) {
    attachNatalLuckToContent(
      afterFirstPhase.content as Record<string, unknown>,
      luckMoonSign(bi, profile.current_timezone ?? "Asia/Kolkata", locale),
      locale,
    );
    scheduleBirthPackAdvanceIfNeeded(continuationCtx, afterFirstPhase);
    return afterFirstPhase;
  }

  scheduleBirthPackAdvanceIfNeeded(continuationCtx, afterFirstPhase);

  const partial = await fetchPackByFactSignature(
    supabase,
    profile.id,
    bi.id,
    locale,
    factSignature,
    dateStr,
  );
  if (isClientServablePack(partial)) {
    attachNatalLuckToContent(
      partial.content as Record<string, unknown>,
      luckMoonSign(bi, profile.current_timezone ?? "Asia/Kolkata", locale),
      locale,
    );
    return partial;
  }

  const bestAfterGeneration = await findBestExistingPack(supabase, profile.id, bi.id, locale);
  if (isClientServablePack(bestAfterGeneration)) {
    attachNatalLuckToContent(
      bestAfterGeneration.content as Record<string, unknown>,
      luckMoonSign(bi, profile.current_timezone ?? "Asia/Kolkata", locale),
      locale,
    );
    await persistNotificationScheduleBestEffort(
      supabase,
      bestAfterGeneration,
      profile,
      bi,
      locale,
      timing,
    );
    return bestAfterGeneration;
  }
  return null;
}

type AccessTier = "free" | "plus" | "pro";

type SubscriptionAccess = {
  planCode: string;
  tier: AccessTier;
  isPlus: boolean;
  isPro: boolean;
  provider: string | null;
  status: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  planInterval: string | null;
  /** Row id + creation time of the granting subscription (drives the one-time Pro welcome). */
  subscriptionId?: string | null;
  startedAt?: string | null;
};

type SubRow = {
  id?: string | null;
  created_at?: string | null;
  plan_code: string | null;
  status: string | null;
  provider: string | null;
  current_period_end: string | null;
  cancel_at_period_end?: boolean | null;
  plan_interval?: string | null;
  updated_at?: string | null;
};

/** Same rule as public.is_pro(): active/trialing in period, cancelled but paid-through, or
 * past_due inside a 3-day grace. 'plus' is a legacy alias of Pro (single Pro tier). */
function subscriptionGrantsPro(row: SubRow, nowMs = Date.now()): boolean {
  const code = String(row.plan_code ?? "").toLowerCase();
  if (code !== "pro" && code !== "plus") return false;
  const status = String(row.status ?? "").toLowerCase();
  const end = row.current_period_end ? Date.parse(row.current_period_end) : NaN;
  if (status === "active" || status === "trialing") return !Number.isFinite(end) || end >= nowMs;
  if (status === "cancelled") return Number.isFinite(end) && end >= nowMs;
  if (status === "past_due") return Number.isFinite(end) && end + 3 * 86_400_000 >= nowMs;
  return false;
}

const FREE_ACCESS: SubscriptionAccess = {
  planCode: "free",
  tier: "free",
  isPlus: false,
  isPro: false,
  provider: null,
  status: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  planInterval: null,
};

/** Temporary "everyone is Pro" switch: public.app_flags.free_pro_for_all (read via the
 * public.free_pro_for_all() RPC, cached 30 s per isolate). Real subscriptions still win, and no
 * rows are written, so switching the flag off restores paid behaviour exactly. */
const PROMO_ACCESS: SubscriptionAccess = {
  planCode: "pro",
  tier: "pro",
  isPlus: true,
  isPro: true,
  provider: "promo",
  status: "promo",
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  planInterval: null,
  subscriptionId: null,
  startedAt: null,
};
let freeProCache: { value: boolean; at: number } | null = null;
async function freeProForAll(supabase: SupabaseClient): Promise<boolean> {
  if (freeProCache && Date.now() - freeProCache.at < 30_000) return freeProCache.value;
  try {
    const { data, error } = await supabase.rpc("free_pro_for_all");
    if (error) return freeProCache?.value ?? false;
    freeProCache = { value: data === true, at: Date.now() };
    return freeProCache.value;
  } catch {
    return freeProCache?.value ?? false;
  }
}

async function getSubscriptionAccess(
  supabase: SupabaseClient,
  profileId: string,
): Promise<SubscriptionAccess> {
  const real = await getPaidSubscriptionAccess(supabase, profileId);
  if (real.isPro) return real;
  return (await freeProForAll(supabase)) ? { ...PROMO_ACCESS } : real;
}

async function getPaidSubscriptionAccess(
  supabase: SupabaseClient,
  profileId: string,
): Promise<SubscriptionAccess> {
  let { data, error } = await supabase
    .from("subscriptions")
    .select("id, created_at, plan_code, status, provider, current_period_end, cancel_at_period_end, plan_interval, updated_at")
    .eq("profile_id", profileId)
    .limit(20);
  if (error && /cancel_at_period_end|plan_interval/.test(error.message ?? "")) {
    // Billing migration not applied yet: fall back to the original columns.
    ({ data, error } = await supabase
      .from("subscriptions")
      .select("id, created_at, plan_code, status, provider, current_period_end, updated_at")
      .eq("profile_id", profileId)
      .limit(20) as unknown as { data: typeof data; error: typeof error });
  }
  if (error) {
    await logAppEvent(
      supabase,
      profileId,
      "subscriptions",
      "warn",
      "Unable to read subscription status; treating as free",
      undefined,
      { error: error.message },
    );
    return { ...FREE_ACCESS };
  }
  const rows = (data ?? []) as SubRow[];
  const granting = rows.filter((r) => subscriptionGrantsPro(r)).sort((a, b) => {
    const ea = a.current_period_end ? Date.parse(a.current_period_end) : Infinity;
    const eb = b.current_period_end ? Date.parse(b.current_period_end) : Infinity;
    return eb - ea;
  });
  const best = granting[0];
  if (!best) return { ...FREE_ACCESS };
  return {
    planCode: "pro",
    tier: "pro",
    isPlus: true,
    isPro: true,
    provider: best.provider ?? null,
    status: best.status ?? null,
    currentPeriodEnd: best.current_period_end ?? null,
    cancelAtPeriodEnd: Boolean(best.cancel_at_period_end) || best.status === "cancelled",
    planInterval: best.plan_interval ?? null,
    subscriptionId: best.id ?? null,
    startedAt: best.created_at ?? null,
  };
}

function buildAccessPayload(access: SubscriptionAccess) {
  const limits = access.isPro ? LIMITS.pro : LIMITS.free;
  return {
    isPro: access.isPro,
    isPlus: access.isPlus,
    planCode: access.planCode,
    tier: access.isPro ? "pro" : "free",
    provider: access.provider,
    status: access.status,
    currentPeriodEnd: access.currentPeriodEnd,
    cancelAtPeriodEnd: access.cancelAtPeriodEnd,
    planInterval: access.planInterval,
    subscriptionId: access.subscriptionId ?? null,
    startedAt: access.startedAt ?? null,
    promo: access.provider === "promo",
    limits: {
      askPerDay: limits.ask,
      timingChecksPerDay: limits.timing_check,
      findDatePerDay: limits.timing_find,
      familyCharts: access.isPro,
      languageSwitch: access.isPro,
    },
  };
}

/** Notifications (daily brief and timing alerts) are free for everyone. */
function notificationAllowed(_tier: AccessTier, _notificationType: string): boolean {
  return true;
}

function lockedTeaser(locale: AppLocale) {
  if (locale === "te") {
    return "ఈ దశ పూర్తి వివరాలు Pro లో ఓపెన్ అవుతాయి.";
  }
  if (locale === "hi") {
    return "इस चरण का पूरा विवरण Pro में खुलता है.";
  }
  return "The full details for this phase unlock with Pro.";
}

// ============================================================================
// Reading v2 (single strict-schema call). Behind READING_PIPELINE=v2.
// ============================================================================

function readingPipeline(): "legacy" | "v2" {
  return (Deno.env.get("READING_PIPELINE") ?? "legacy").trim().toLowerCase() === "v2" ? "v2" : "legacy";
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Stable fingerprint of the birth details a reading was written for. */
async function birthHashFor(bi: BioRow, subjectName: string | null): Promise<string> {
  const n = (v: unknown, dp = 4) => (v == null || v === "" ? "" : Number(v).toFixed(dp));
  return (await sha256Hex([
    bi.date_of_birth,
    bi.exact_birth_time ?? "",
    bi.time_bucket ?? "",
    bi.birth_input_mode ?? "",
    (bi.janma_nakshatra ?? "").toLowerCase(),
    bi.nakshatra_pada ?? "",
    n(bi.birth_lat),
    n(bi.birth_lng),
    bi.birth_timezone ?? "",
    subjectName ? `subject:${subjectName.trim().toLowerCase()}` : "self",
  ].join("|"))).slice(0, 32);
}

const NOTABLE_TITHI = /(Ekadashi|Purnima|Amavasya|Chaturthi|Ashtami)/;

export const READING_DAYS_V3 = 45;
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
function seedOf(id: string): number {
  let h = 0;
  for (const ch of id ?? "") h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 35;
}

/** Engine windows with hora lord + reason (v3). */
export function v3Windows(d: QuickDayFacts, best: { start: string } | null = null): V2WindowFact[] {
  const hora = (start: string, end: string) =>
    d.sunrise && d.sunset ? horaLord(d.weekday, toMin(d.sunrise), toMin(d.sunset), (toMin(start) + toMin(end)) / 2) : undefined;
  return [
    ...d.good.slice(0, 3).map((w, i) => ({
      id: `g${i + 1}`, kind: "good" as const, part: partOfDay(w.start), hora: hora(w.start, w.end), why: "clean" as const,
      ...(best && best.start === w.start ? { best: true } : {}),
    })),
    ...(d.rahu ? [{ id: "c1", kind: "caution" as const, part: partOfDay(d.rahu.start), hora: hora(d.rahu.start, d.rahu.end), why: "rahu" as const }] : []),
  ];
}

/** v3 dated days: engine windows, calendar tags and the per-day angle ledger. */
export function v3Days(list: QuickDayFacts[], isChild: boolean, seed: number): V2DayFact[] {
  const base = list.map((d) => {
    const c = scoreDay(d);
    return {
      date: d.date,
      weekday: WEEKDAYS[d.weekday],
      tithi: d.tithi,
      nakshatra: d.nakshatra,
      yoga: d.yoga,
      moon_sign: d.moonRashi,
      tara: d.tara,
      // One verdict: the Calendar's tone (rest -> careful), never a second rank-based guess.
      day_tone: (c.tone === "rest" ? "careful" : c.tone) as V2DayFact["day_tone"],
      windows: v3Windows(d, c.best),
      calendar: { favours: c.favours as string[], avoid: c.avoid as string | null, why: c.why },
      verdict: { tone: c.tone, best: c.best, best_kind: c.best_kind ?? "go", favours: c.favours as string[], avoid: c.avoid as string | null },
    };
  });
  const angles = planDayAngles(list.map((d, i) => ({
    date: d.date, weekday: d.weekday, tithi: d.tithi, tithiIndex: d.tithiIndex, nakshatra: d.nakshatra, yoga: d.yoga,
    tara: d.tara, rank: d.rank, favours: base[i].calendar.favours, windows: base[i].windows,
    tone: base[i].verdict.tone, avoid: base[i].calendar.avoid,
  })), isChild, seed);
  return base.map((d, i) => ({
    ...d,
    angle: angles[i],
    windows: d.windows.map((w) => ({ ...w, writer: w.id === angles[i].slot ? "llm" as const : "engine" as const })),
  }));
}

/** Meaning tables for just the stars/tithis/yogas/taras/horas these days use (English; the model localizes). */
export function meaningsFor(days: V2DayFact[]): V2Meanings {
  const m: V2Meanings = { stars: {}, tithis: {}, yogas: {}, taras: {}, horas: {} };
  for (const d of days) {
    m.stars[d.nakshatra] ??= `${nakMeaning(d.nakshatra, "en")}; good for ${nakGoodFor(d.nakshatra, "en")}`;
    const tb = tithiBase(d.tithi);
    if (tb) m.tithis[tb] ??= `${tithiMeaning(d.tithi, "en")}; good for ${tithiGoodFor(d.tithi, "en")}`;
    if (yogaMeaning(d.yoga, "en")) m.yogas[d.yoga] ??= yogaMeaning(d.yoga, "en");
    if (d.tara) m.taras[d.tara] ??= taraMeaning(d.tara, "en");
    for (const w of d.windows) if (w.hora) m.horas[w.hora] ??= horaTheme(w.hora, "en");
  }
  return m;
}

function partOfDay(hhmm: string): string {
  const h = Number(hhmm.slice(0, 2));
  if (h < 8) return "early morning";
  if (h < 11) return "morning";
  if (h < 14) return "midday";
  if (h < 17) return "afternoon";
  return "evening";
}

/** Natal chart for the rule engine: exact instant + birth place when known, else local noon (no Lagna). */
/** Middle of the plausible birth window from the shared resolver (never a guessed clock time shown to anyone). */
export function resolvedInstant(bi: BioRow, zone: string): Date {
  const date = String(bi.date_of_birth).slice(0, 10);
  const w = resolveWindow({ date, zone, bucket: bi.time_bucket ?? null, nak: nakshatraIndex(bi.janma_nakshatra), pada: bi.nakshatra_pada ?? null });
  const pool = w.samples.length ? w.samples : resolveWindow({ date, zone, bucket: bi.time_bucket ?? null }).samples;
  return pool.length ? new Date(pool[Math.floor(pool.length / 2)].t) : DateTime.fromISO(date + "T12:00:00", { zone }).toUTC().toJSDate();
}
export function natalChartFor(bi: BioRow, tz: string) {
  const zone = resolveBirthZone(bi, tz);
  const exact = birthInstantUtc(bi, zone);
  const lat = bi.birth_lat != null ? Number(bi.birth_lat) : null;
  const lng = bi.birth_lng != null ? Number(bi.birth_lng) : null;
  const precise = Boolean(exact) && resolveEngineMode(bi) === "full_chart" && lat != null && lng != null;
  // Audit P0 #5/#7: no local-noon chart; without an exact time the instant comes from the shared Birth Resolver
  // (rough window intersected with the entered star), so Ask, Today and every engine screen agree with the Life Map.
  const at = exact ?? resolvedInstant(bi, zone);
  return natalGrahas(at, lat, lng, precise);
}

export function buildReadingFacts(
  profile: ProfRow,
  bi: BioRow,
  locale: AppLocale,
  dateStr: string,
  subjectName: string | null,
  opts: { v4?: boolean; v5?: boolean } = {},
): V2Facts {
  const tz = profile.current_timezone ?? "Asia/Kolkata";
  const refInstant = parseDateAsUtcInstant(dateStr, tz);
  const { segments } = computeTimeline(bi, tz);
  const lords = segments.length ? vimshottariLordsAt(segments, refInstant) : null;
  const kernel = buildKernelForBirthInput(bi, profile, locale, refInstant, lords?.mdLord, lords?.adLord);
  const plans = buildLifeTimelinePlans(bi, profile, locale, refInstant, kernel);
  const timelineEstimate = computeTimeline(bi, profile.current_timezone ?? "Asia/Kolkata").estimate ?? null;
  const natal = birthMoonDetails(bi, tz, locale);
  const age = calculateAge(bi.date_of_birth);
  const isChild = Number.isFinite(age) && age < 13;
  const lat = Number(profile.current_lat ?? DEFAULT_LAT);
  const lng = Number(profile.current_lng ?? DEFAULT_LNG);
  const start = DateTime.fromISO(dateStr, { zone: tz });
  // Same natal star/sign the Calendar, Today and push use (stored star first), so every
  // screen gets one verdict for a day, including star-only and time-bucket charts.
  const calPlace = (() => {
    try {
      return personFrom(bi as never, "", { zone: tz, lat, lng }).place;
    } catch {
      return null;
    }
  })();

  const quick = Array.from({ length: 64 }, (_, i) =>
    quickDayFacts({
      date: start.plus({ days: i }).toISODate()!,
      zone: tz,
      latitude: lat,
      longitude: lng,
      natalNakshatra: calPlace?.natalNakshatra ?? natal?.nakshatra ?? bi.janma_nakshatra ?? null,
      natalRashi: calPlace?.natalRashi ?? natal?.sign.key ?? null,
    })
  ).filter((d): d is NonNullable<typeof d> => d != null);

  const days = v3Days(quick.slice(0, READING_DAYS_V3), isChild, seedOf(bi.id));
  // v3: 45 real dated days replace the evergreen weekday cards (no weekday copies on screen).
  const weekdays: V2WeekdayFact[] = [];

  const chapterAt = (iso: string): number | null => {
    const t = Date.parse(iso);
    const p = plans.find((pl) => pl.startIso && pl.endIso && Date.parse(pl.startIso) <= t && t < Date.parse(pl.endIso));
    return p ? p.id : null;
  };
  const dayLabel = (d: (typeof quick)[number]) => `${DateTime.fromISO(d.date).toFormat("cccc")} (${d.nakshatra})`;
  // Best/light days come from the same day verdict the Calendar and Today show.
  const verdictOf = new Map(quick.map((q) => [q.date, scoreDay(q)]));
  const toneOf = (d: (typeof quick)[number]) => verdictOf.get(d.date)?.tone ?? "mixed";
  const periodFrom = (key: string, label: string, list: typeof quick): V2PeriodFact => ({
    period_key: key,
    best_days: list.filter((d) => toneOf(d) === "supportive")
      .sort((a, b) => (verdictOf.get(b.date)?.peak ?? 0) - (verdictOf.get(a.date)?.peak ?? 0) || a.date.localeCompare(b.date)).slice(0, 2).map(dayLabel),
    light_days: list.filter((d) => toneOf(d) === "rest").slice(0, 2).map(dayLabel),
    label,
    supportive_days: list.filter((d) => toneOf(d) === "supportive").length,
    careful_days: list.filter((d) => toneOf(d) === "rest").length,
    notable: list.filter((d) => NOTABLE_TITHI.test(d.tithi))
      .map((d) => `${d.tithi} (${WEEKDAYS[d.weekday]})`).slice(0, 4),
    chapter_id: list[0] ? chapterAt(DateTime.fromISO(list[0].date, { zone: tz }).toUTC().toISO()!) : null,
  });
  const weeks: V2PeriodFact[] = Array.from({ length: 5 }, (_, i) => {
    const ws = start.startOf("week").plus({ weeks: i });
    const key = ws.toISODate()!;
    const list = quick.filter((d) => d.date >= key && d.date < ws.plus({ weeks: 1 }).toISODate()!);
    return periodFrom(key, `${ws.toFormat("d LLL")} – ${ws.plus({ days: 6 }).toFormat("d LLL")}`, list);
  });
  const months: V2PeriodFact[] = Array.from({ length: 2 }, (_, i) => {
    const ms = start.startOf("month").plus({ months: i });
    const key = ms.toFormat("yyyy-MM");
    return periodFrom(key, ms.toFormat("LLLL yyyy"), quick.filter((d) => d.date.startsWith(key)));
  });
  const natalStrings = new Set(
    [...(kernel?.natal.signals ?? []), ...Object.values(kernel?.natal.archetype ?? {})]
      .filter((x): x is string => typeof x === "string").map((x) => x.toLowerCase()),
  );
  const banned = new Set(BANNED_PHRASES.en);
  const themeList = (xs: string[], extra: string[]) => {
    const out: string[] = [];
    for (const x of [...extra, ...xs]) {
      const k = x.toLowerCase();
      if (natalStrings.has(k) || banned.has(k) || out.some((o) => o.toLowerCase() === k)) continue;
      out.push(x);
    }
    return out.slice(0, 3);
  };
  const dedupeEvidence = (line: string) =>
    line.replace(/(first in )(.+?)\.$/, (_m, pre: string, list: string) => {
      const items = list.split(/,\s*|\s+and\s+/).map((x) => x.trim()).filter(Boolean);
      const uniq = items.filter((x, i) => items.indexOf(x) === i);
      return `${pre}${uniq.length > 1 ? `${uniq.slice(0, -1).join(", ")} and ${uniq[uniq.length - 1]}` : uniq[0] ?? list}.`;
    });
  const chapters: V2ChapterFact[] = plans.map((p) => ({
    chapter_id: p.id,
    period: p.periodLabel,
    start_iso: p.startIso ?? null,
    end_iso: p.endIso ?? null,
    md: p.mahadashaLord,
    ad: p.antardashaLord,
    kind: p.kind,
    ...(p.kind === "summary" ? { md_lords: p.mdLords ?? [p.mahadashaLord], early: Boolean(p.early) } : {}),
    age_from: p.ageFrom ?? null,
    age_to: p.ageTo ?? null,
    tense: p.tense,
    domains: [...new Set(p.activeDomains)].slice(0, 4),
    support: themeList(p.supportThemes, p.kind === "summary" ? [] : AD_THEME[p.antardashaLord?.toLowerCase()]?.support.slice(0, 1) ?? []),
    pressure: themeList(p.pressureThemes, p.kind === "summary" ? [] : AD_THEME[p.antardashaLord?.toLowerCase()]?.pressure.slice(0, 1) ?? []),
    pulse: p.phasePulse,
    transition: p.transitionNote,
    evidence: dedupeEvidence(p.evidenceLine ?? ""),
    lenses: [...new Set(p.domainLenses ?? [])].slice(0, 3),
    ...(p.kind === "summary" || !AD_THEME[p.antardashaLord?.toLowerCase()] ? {} : { ad_theme: AD_THEME[p.antardashaLord.toLowerCase()] }),
  }));
  const arch = kernel?.natal.archetype;
  const intent = profile.onboarding_intent ?? {};
  const v5 = opts.v5 ?? readingV5Enabled(locale);
  const v4 = opts.v4 ?? (v5 || readingV4Enabled());
  const areaIds = isChild ? [...CHILD_AREAS] : [...ADULT_AREAS];
  let chart: V2Facts["chart"];
  let story: V2Facts["story"];
  if (v4) {
    try {
      const pack = buildChartPack(natalChartFor(bi, tz), { md: lords?.mdLord ?? null, ad: lords?.adLord ?? null, transit: grahasAt(refInstant) });
      chart = chartFacts(pack, areaIds);
      const archPhrases = [arch?.core, arch?.strength, arch?.shadow, arch?.stressPattern].filter((x): x is string => typeof x === "string");
      story = buildStory({ chapters, current_chapter_id: plans.find((p) => p.tense === "current")?.id ?? null, is_child: isChild }, chart, archPhrases);
    } catch (e) {
      console.warn("[reading] chart pack failed", e instanceof Error ? e.message : e);
    }
  }
  const useV5 = Boolean(chart && v5);
  return {
    schema_version: 2,
    facts_version: chart ? (useV5 ? 5 : 4) : 3,
    ...(timelineEstimate ? { timeline_estimate: timelineEstimate } : {}),
    ...(chart ? { chart, story } : {}),
    meanings: meaningsFor(days),
    locale: locale as V2Facts["locale"],
    generation_date: dateStr,
    timezone: tz,
    is_child: isChild,
    age: Number.isFinite(age) ? age : null,
    life_stage: kernel?.lifeStage ?? (isChild ? "child" : "adult"),
    subject: { name: subjectName || profile.display_name || null, is_account_owner: !subjectName },
    natal: {
      moon_sign: natal?.sign.key ?? null,
      nakshatra: natal?.nakshatra ?? bi.janma_nakshatra ?? (timelineEstimate ? VIM_NAKSHATRAS[timelineEstimate.nak] ?? null : null),
      pada: natal?.pada ?? bi.nakshatra_pada ?? timelineEstimate?.pada ?? null,
      sun_sign: kernel?.natal.sunSign ?? null,
      birth_time_known: bi.exact_birth_time != null,
      archetype: arch
        ? {
          core: arch.core,
          strength: arch.strength,
          shadow: arch.shadow,
          work_style: arch.workStyle,
          relationship_style: arch.relationshipStyle,
          stress_pattern: arch.stressPattern,
          reset_style: arch.resetStyle,
        }
        : null,
      signals: kernel?.natal.signals?.slice(0, 6) ?? [],
      current_period: kernel?.period.line ?? null,
      focus: subjectName ? null : (intent as Record<string, unknown>).focus_areas ?? (intent as Record<string, unknown>).focus ?? null,
    },
    current_chapter_id: plans.find((p) => p.tense === "current")?.id ?? null,
    chapters: useV5 ? enrichChapters(chapters, chart) : chapters,
    days,
    weekdays,
    weeks,
    months,
    area_ids: isChild ? [...CHILD_AREAS] : [...ADULT_AREAS],
  };
}

function readingToPack(r: ReadingRow, profile: ProfRow, dateStr: string): BirthPackRow {
  const tz = profile.current_timezone ?? "Asia/Kolkata";
  const natal = (r.facts?.natal ?? {}) as { nakshatra?: string | null; moon_sign?: string | null };
  const engineDay = (date: string): V2DayFact | null => {
    const q = quickDayFacts({
      date, zone: tz, latitude: Number(profile.current_lat ?? DEFAULT_LAT), longitude: Number(profile.current_lng ?? DEFAULT_LNG),
      natalNakshatra: natal.nakshatra ?? null, natalRashi: natal.moon_sign ?? null,
    });
    return q ? v3Days([q], Boolean(r.facts?.is_child), seedOf(date))[0] ?? null : null;
  };
  const view = buildReadingView(r.content!, r.facts!, { dateStr, tz, locale: r.locale, engineDay });
  return {
    id: r.id,
    content_version: `${r.id}:${r.updated_at ?? r.ready_at ?? ""}`,
    content: view as unknown as BirthIntelligencePackContent,
    provider: r.source === "migrated" ? "migrated" : (r.provider ?? "openai"),
    model: r.model ?? "",
    status: "ready",
    fact_signature: `v2:${r.birth_hash}`,
    generated_for_date: r.generated_for_date ?? dateStr,
    expires_on: null,
  };
}

function isV2Pack(pack: BirthPackRow | null | undefined): boolean {
  return Boolean(pack?.fact_signature?.startsWith("v2:"));
}

async function loadV2Pack(
  admin: SupabaseClient,
  profile: ProfRow,
  bi: BioRow,
  locale: AppLocale,
  dateStr: string,
): Promise<BirthPackRow | null> {
  const subject = await chartSubjectName(admin, profile, bi);
  const hash = await birthHashFor(bi, subject);
  const r = await findReading(admin, bi.id, locale, hash);
  if (!r || r.status !== "ready" || !r.content || !r.facts) return null;
  return readingToPack(r, profile, dateStr);
}

type V2Progress = JobProgress;

/** Resolve the actual latest chart reading, never trust a client supplied job ID. */
async function currentPushReading(admin:SupabaseClient,profile:ProfRow,chartId:string|null,locale:AppLocale):Promise<ReadingRow|null> {
  const biRaw = chartId && chartId!=="self"
    ? await getBirthInput(admin,(await getChartProfile(admin,chartId,profile.id)).birth_input_id,profile.id)
    : await getLatestBirthInput(admin,profile.id);
  const bi = await withBirthPlacePrecision(biRaw);
  if(!bi) return null;
  const subject = await chartSubjectName(admin,profile,bi);
  return await findReading(admin,bi.id,locale,await birthHashFor(bi,subject),{withContent:false});
}
async function requestReadingReady(admin:SupabaseClient,profile:ProfRow,body:Record<string,unknown>,locale:AppLocale,subscriptionId:string) {
  const chartId=typeof body.chart_profile_id==="string"?body.chart_profile_id.trim():null;
  if(chartId && chartId!=="self" && !UUID_RE.test(chartId)) throw new ActionError("chart_profile_not_found","Chart profile not found",404);
  const reading=await currentPushReading(admin,profile,chartId,locale);
  if(!reading) return {readyRequested:false,reason:"reading_not_pending"};
  if(reading.status==="ready") return {readyRequested:false,readyAlreadyComplete:true};
  const job=await latestJob(admin,reading.id);
  if(!job || job.profile_id!==profile.id || !["queued","running","processing","succeeded"].includes(job.status)) return {readyRequested:false,reason:"reading_not_pending"};
  const {error}=await admin.from("push_ready_requests").upsert({
    job_id:job.id,profile_id:profile.id,subscription_id:subscriptionId,requested_at:new Date().toISOString(),cancelled_at:null,
  },{onConflict:"job_id,subscription_id"});
  if(error) throw error;
  // A completion racing this request is picked up by the cron flush, even when its
  // onReady hook already finished. No background generation is started here.
  if(job.status==="succeeded") await deliverPushReadyJob(admin,job.id);
  return {readyRequested:true,jobId:job.id};
}

async function deliverPushReadyJob(admin:SupabaseClient,jobId:string):Promise<number> {
  const {data:job,error:je}=await admin.from("generation_jobs").select("id,profile_id,reading_id,status,finished_at").eq("id",jobId).maybeSingle();
  if(je) throw je;
  if(!job || job.status!=="succeeded" || !job.finished_at) return 0;
  const {data:reqs,error:re}=await admin.from("push_ready_requests").select("subscription_id,profile_id,requested_at")
    .eq("job_id",jobId).eq("profile_id",job.profile_id).is("notified_at",null).is("cancelled_at",null);
  if(re) throw re;
  if(!reqs?.length) return 0;
  const cancel=async()=>{
    const {error}=await admin.from("push_ready_requests").update({cancelled_at:new Date().toISOString()}).eq("job_id",jobId).is("notified_at",null);
    if(error) throw error;
  };
  const key="ready:"+jobId;
  // An accepted durable retry may have completed since the last hook.
  const {data:accepted,error:ae}=await admin.from("push_deliveries").select("sent_at").eq("profile_id",job.profile_id).eq("notification_key",key).eq("ok",true).limit(1).maybeSingle();
  if(ae) throw ae;
  async function markNotified(at:string) {
    const {error:rerr}=await admin.from("push_ready_requests").update({notified_at:at}).eq("job_id",jobId).is("notified_at",null).is("cancelled_at",null);
    if(rerr) throw rerr;
    const {error:jerr}=await admin.from("generation_jobs").update({notified_at:at,updated_at:new Date().toISOString()}).eq("id",jobId);
    if(jerr) throw jerr;
  }
  if(accepted?.sent_at){await markNotified(accepted.sent_at);return 0;}
  if(Date.now()-Date.parse(job.finished_at)>6*3600_000){await cancel();return 0;}
  const {data:read,error:rerr}=await admin.from("readings").select("id,profile_id,birth_input_id,locale,status").eq("id",job.reading_id).eq("profile_id",job.profile_id).maybeSingle();
  if(rerr) throw rerr;
  if(!read || read.status!=="ready"){await cancel();return 0;}
  const {data:p,error:pe}=await admin.from("profiles").select("id,current_timezone,display_name,language_code,explanation_mode").eq("id",job.profile_id).maybeSingle();
  if(pe) throw pe;
  if(!p){await cancel();return 0;}
  const {data:chart,error:ce}=await admin.from("chart_profiles").select("id").eq("owner_profile_id",job.profile_id).eq("birth_input_id",read.birth_input_id).maybeSingle();
  if(ce) throw ce;
  const chartId=chart?.id??"self";
  const current=await currentPushReading(admin,p as ProfRow,chartId,normalizeLocale(read.locale));
  if(!current || current.id!==read.id || current.status!=="ready"){await cancel();return 0;}
  const {data:attempt,error:de}=await admin.from("push_deliveries").select("status").eq("profile_id",job.profile_id).eq("notification_key",key).eq("status","unknown").limit(1).maybeSingle();
  if(de) throw de;
  if(attempt){await cancel();return 0;}
  const url=`/you?chart=${encodeURIComponent(chartId)}&reading=${read.id}&src=push_ready`;
  const results=await sendReadingReadyToProfile(admin,job.profile_id,read.id,read.locale,null,url,reqs.map(r=>String(r.subscription_id)),key);
  const sent=results.filter(r=>r.ok).length;
  if(sent) await markNotified(new Date().toISOString());
  return sent;
}

/** Cron retry for ready requests with quiet hours / a lost hook / a durable retry.
 * Unknown provider outcomes stay terminal and never trigger another device send. */
export async function flushPushReadyRequests(admin:SupabaseClient):Promise<number> {
  const {data,error}=await admin.from("push_ready_requests").select("job_id,generation_jobs!inner(status)")
    .is("notified_at",null).is("cancelled_at",null).eq("generation_jobs.status","succeeded")
    .gt("requested_at",new Date(Date.now()-2*86400000).toISOString()).order("requested_at").limit(40);
  if(error) throw error;
  let sent=0;
  for(const jobId of new Set((data??[]).map(x=>String(x.job_id)))) {
    try{sent+=await deliverPushReadyJob(admin,jobId);}catch(e){console.warn("[push] ready request failed",errorMessage(e));}
  }
  return sent;
}

const onReadingReady: ReadyHook = async (admin, _reading, job) => {
  await deliverPushReadyJob(admin,job.id);
};

/**
 * v2 entry: return the ready reading, or start/advance its generation and report progress.
 * Never generates twice for the same birth details + language.
 */
async function ensureV2Reading(
  admin: SupabaseClient,
  profile: ProfRow,
  bi: BioRow,
  locale: AppLocale,
  dateStr: string,
  opts: { fromClient?: boolean; retry?: boolean; notify?: boolean } = {},
): Promise<{ pack: BirthPackRow | null; progress: V2Progress | null }> {
  const subject = await chartSubjectName(admin, profile, bi);
  const hash = await birthHashFor(bi, subject);
  let reading = await findReading(admin, bi.id, locale, hash);
  if (reading?.status === "ready" && reading.content && reading.facts) {
    return { pack: readingToPack(reading, profile, dateStr), progress: null };
  }
  let job: JobRow | null = null;
  if (!reading) {
    if (!opts.retry) {
      // Don't silently loop on a chart that keeps failing; the user retries explicitly.
      const { data: failed } = await admin.from("readings").select("id, created_at, updated_at, status, locale, birth_hash, profile_id, birth_input_id, schema_version, source, provider, model, prompt_version, generated_for_date, ready_at")
        .eq("birth_input_id", bi.id).eq("locale", locale).eq("birth_hash", hash).eq("status", "failed")
        .gt("updated_at", new Date(Date.now() - 15 * 60_000).toISOString())
        .order("updated_at", { ascending: false }).limit(1).maybeSingle();
      if (failed) {
        const fr = failed as unknown as ReadingRow;
        return { pack: null, progress: jobProgress(fr, await latestJob(admin, fr.id)) };
      }
    }
    if (!llmConfigured()) throw new ActionError("llm_unavailable", "Reading service is not configured", 503);
    const facts = buildReadingFacts(profile, bi, locale, dateStr, subject);
    const started = await startReading(admin, {
      profileId: profile.id,
      birthInputId: bi.id,
      locale: locale as ReadingRow["locale"],
      birthHash: hash,
      facts,
      notify: opts.notify,
    });
    reading = started.reading;
    job = started.job;
    if (started.created) {
      await logAppEvent(admin, profile.id, "reading", "info", "reading_v2_started", undefined, {
        reading_id: reading.id, locale, job_id: job?.id,
      });
    }
  } else {
    job = await latestJob(admin, reading.id);
  }
  if (job) job = await advanceJob(admin, job, { fromClient: opts.fromClient, onReady: onReadingReady });
  if (job?.status === "succeeded") {
    const fresh = await findReading(admin, bi.id, locale, hash);
    if (fresh?.status === "ready") return { pack: readingToPack(fresh, profile, dateStr), progress: null };
  }
  const { data: meta } = await admin.from("readings").select("id, status, locale, created_at").eq("id", reading.id).maybeSingle();
  return { pack: null, progress: jobProgress({ ...reading, ...(meta ?? {}) } as ReadingRow, job) };
}

function v2ProgressToPack(p: V2Progress | null): PackProgress & Record<string, unknown> {
  if (!p) return { state: "ready", done: 100, total: 100 };
  return {
    ...p,
    state: p.state === "failed" ? "failed" : p.state === "ready" ? "ready" : p.state === "queued" ? "queued" : "generating",
    done: p.pct,
    total: 100,
  } as PackProgress & Record<string, unknown>;
}

/** Internal: start a golden-test reading for an existing profile/birth input (service path). */
export async function startGoldenReading(
  admin: SupabaseClient,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const profileId = String(body.profile_id ?? "");
  const birthInputId = String(body.birth_input_id ?? "");
  const locale = normalizeLocale(String(body.locale ?? "te"));
  const { data: profile } = await admin.from("profiles").select(
    "id, current_city, current_timezone, current_lat, current_lng, display_name, language_code, explanation_mode, onboarding_intent",
  ).eq("id", profileId).maybeSingle();
  if (!profile) throw new ActionError("profile_not_found", "Profile not found", 404);
  const bi = await withBirthPlacePrecision(await getBirthInput(admin, birthInputId, profileId));
  if (!bi) throw new ActionError("birth_input_missing", "No birth input", 404);
  const prof = profile as ProfRow;
  const dateStr = (body.date as string) ?? todayInTimezone(prof.current_timezone ?? "Asia/Kolkata");
  if (body.dry_run === true) {
    const subject = await chartSubjectName(admin, prof, bi);
    const facts = buildReadingFacts(prof, bi, locale, dateStr, subject);
    const { buildReadingSchema, buildSystemPrompt, buildUserPrompt } = await import("./reading_v2.ts");
    return {
      facts,
      system: buildSystemPrompt(facts),
      user_chars: buildUserPrompt(facts).length,
      schema_chars: JSON.stringify(buildReadingSchema(facts, { withLengths: true })).length,
    };
  }
  const r = await ensureV2Reading(admin, prof, bi, locale, dateStr, { retry: body.retry === true, notify: false });
  return { ready: Boolean(r.pack), progress: r.progress, reading_id: r.pack?.id ?? r.progress?.reading_id ?? null };
}

export async function sweepReadings(admin: SupabaseClient, body: Record<string, unknown>) {
  const responseId = typeof body.response_id === "string" ? body.response_id : undefined;
  const readings = await sweepReadingJobs(admin, onReadingReady, { responseId });
  const fills = responseId ? [] : await sweepFillsV4(admin).catch((e) => [{ error: errorMessage(e) }]);
  const pairs = await sweepPairReadings(admin, { responseId }).catch((e) => ({ considered: 0, error: errorMessage(e) }));
  // Decode v6 backstop only when nothing else ran this tick (keeps one sweep inside its compute budget).
  const decode6 = responseId || fills.length || Number(readings.considered ?? 0) ? [] : await sweepDecode6(admin).catch((e) => [{ error: errorMessage(e) }]);
  return {
    ...readings,
    considered: Number(readings.considered ?? 0) + Number(pairs.considered ?? 0) + fills.length + decode6.length,
    pairs,
    ...(fills.length ? { fills } : {}),
    ...(decode6.length ? { decode6 } : {}),
  };
}

/** Engine helpers for bond.ts (Pro check + dasha segments). */
function bondDeps(admin: SupabaseClient): BondDeps {
  return {
    isPro: async (profileId: string) => (await getSubscriptionAccess(admin, profileId)).isPro,
    segmentsFor: (bi, tz) => computeTimeline(bi as BioRow, tz).segments,
  };
}

export async function bondMonthPrepare(admin: SupabaseClient) {
  return await prepareBondMonths(admin, bondDeps(admin));
}

export async function pushBondMoments(
  admin: SupabaseClient,
  profileId: string,
  tz: string,
  dateStr: string,
  locale: string | null,
) {
  return await bondMomentsFor(admin, bondDeps(admin), profileId, tz, dateStr, locale);
}

/** Zero-LLM migration of ready legacy packs into v2 readings (source = migrated). */
export async function migrateLegacyPacks(
  admin: SupabaseClient,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const { data: packs, error } = await admin.from("birth_intelligence_packs")
    .select("id, profile_id, birth_input_id, locale, provider, model, content, generated_for_date, status")
    .eq("pack_version", BIRTH_PACK_VERSION).eq("status", "ready")
    .order("created_at", { ascending: false });
  if (error) throw error;
  const seen = new Set<string>();
  const out: Record<string, unknown>[] = [];
  for (const p of (packs ?? []) as Record<string, unknown>[]) {
    const key = `${p.birth_input_id}:${p.locale}`;
    if (seen.has(key)) continue;
    seen.add(key);
    try {
      const { data: profile } = await admin.from("profiles").select(
        "id, current_city, current_timezone, current_lat, current_lng, display_name, language_code, explanation_mode, onboarding_intent",
      ).eq("id", p.profile_id as string).maybeSingle();
      if (!profile) continue;
      const prof = profile as ProfRow;
      const bi = await withBirthPlacePrecision(await getBirthInput(admin, p.birth_input_id as string, prof.id));
      if (!bi) continue;
      const locale = normalizeLocale(String(p.locale));
      const subject = await chartSubjectName(admin, prof, bi);
      const hash = await birthHashFor(bi, subject);
      const existing = await findReading(admin, bi.id, locale, hash, { withContent: false });
      if (existing) {
        out.push({ pack: p.id, skipped: `exists:${existing.status}`, reading: existing.id });
        continue;
      }
      const dateStr = String(p.generated_for_date ?? todayInTimezone(prof.current_timezone ?? "Asia/Kolkata"));
      const facts = buildReadingFacts(prof, bi, locale, dateStr, subject);
      const content = sanitizeContent(legacyPackToV2(p.content as Record<string, unknown>, facts), facts);
      const validation = validateContent(content, facts);
      if (body.dry_run === true) {
        out.push({ pack: p.id, locale, dry_run: true, fatal: validation.fatal, flagged: validation.flags.length, days: content.days.length });
        continue;
      }
      const { data: row, error: insErr } = await admin.from("readings").insert({
        profile_id: prof.id,
        birth_input_id: bi.id,
        locale,
        schema_version: READING_SCHEMA_VERSION,
        birth_hash: hash,
        status: "ready",
        content,
        facts,
        source: "migrated",
        provider: "migrated",
        model: String(p.model ?? ""),
        prompt_version: "legacy:" + BIRTH_PACK_VERSION,
        legacy_pack_id: p.id,
        generated_for_date: dateStr,
        validation: { ...validation, original_provider: p.provider },
        ready_at: new Date().toISOString(),
      }).select("id").single();
      if (insErr) throw insErr;
      out.push({ pack: p.id, locale, reading: row?.id, fatal: validation.fatal, flagged: validation.flags.length });
    } catch (e) {
      out.push({ pack: p.id, error: errorMessage(e) });
    }
  }
  return { migrated: out };
}

const TIMING_COPY: Record<AppLocale, {
  headline: Record<string, string>;
  summaryIntro: string;
  actionLine: string;
  generalFactors: string;
  selectedCity: string;
  tarabala: string;
  chandrabala: string;
  supportive: string;
  mixed: string;
  janmaMixed: string;
  noWindow: string;
  lines: Record<string, string>;
}> = {
  en: {
    headline: {
      limited_assessment: "General panchang factors",
      matched: "The panchang is on your side",
      not_matched: "A few panchang red flags",
      partly_matched: "Mixed panchang signals",
    },
    summaryIntro: "This compares traditional panchang factors. It doesn't predict the result.",
    actionLine: "Think about availability, prep and expert advice first.",
    generalFactors: "General panchang for your location",
    selectedCity: "Selected city",
    tarabala: "Tarabala",
    chandrabala: "Chandrabala",
    supportive: "traditionally supportive",
    mixed: "traditionally mixed",
    janmaMixed: "Tarabala: Janma (mixed)",
    noWindow: "No good daytime slot found today",
    lines: {},
  },
  te: {
    headline: {
      limited_assessment: "జనరల్ పంచాంగం విషయాలు",
      matched: "పంచాంగం కలిసొస్తోంది",
      not_matched: "పంచాంగంలో కొన్ని జాగ్రత్తలు",
      partly_matched: "పంచాంగం అటూ ఇటూ",
    },
    summaryIntro: "ఇది పంచాంగం లెక్క మాత్రమే, రిజల్ట్ ఇదే అని చెప్పడం కాదు.",
    actionLine: "ముందు మీ వీలు, ప్రిపరేషన్, ఎక్స్‌పర్ట్ సలహా చూసుకోండి.",
    generalFactors: "మీ ఊరి జనరల్ పంచాంగం",
    selectedCity: "ఎంచుకున్న ఊరు",
    tarabala: "తారాబలం",
    chandrabala: "చంద్రబలం",
    supportive: "సంప్రదాయంగా బాగుంది",
    mixed: "సంప్రదాయంగా అటూ ఇటూ",
    janmaMixed: "తారాబలం: జన్మ (అటూ ఇటూ)",
    noWindow: "ఈరోజు పగలు మంచి టైమ్ దొరకలేదు",
    lines: {
      "Basic panchang factors. Not a priest-checked muhurtam for this specific task.":
        "బేసిక్ పంచాంగం విషయాలు; ఇది ఈ పనికి స్పెషల్ ముహూర్తం కాదు.",
      "General daytime slots don't promise good results for you personally.":
        "జనరల్ పగటి టైమ్స్ మీకు మంచి రిజల్ట్ గ్యారంటీ చేయవు.",
      "No birth star on file, so we skipped Tarabala.":
        "జన్మ నక్షత్రం లేదు కాబట్టి తారాబలం చూడలేదు.",
      "No Moon sign on file, so we skipped Chandrabala.":
        "జన్మ రాశి లేదు కాబట్టి చంద్రబలం చూడలేదు.",
      "Weddings, ceremonies and big binding decisions need a specialist muhurtam.":
        "శుభకార్యాలు, పెద్ద నిర్ణయాలకి స్పెషల్ ముహూర్తం రూల్స్ ఉంటాయి.",
      "For the ceremony itself, confirm the final muhurtam with your family priest.":
        "ఫంక్షన్ ముహూర్తం మీ ఫ్యామిలీ పురోహితుడితో కన్ఫర్మ్ చేసుకోండి.",
      "Never delay a vaccine or medical care for timing. Use this only to pick a calmer slot from what your doctor offers.":
        "టైమ్ కోసం వ్యాక్సిన్ లేదా ట్రీట్‌మెంట్ ఎప్పుడూ ఆపకండి; డాక్టర్ ఇచ్చిన స్లాట్స్‌లో కూల్ టైమ్ ఎంచుకోవడానికి మాత్రమే వాడండి.",
    },
  },
  hi: {
    headline: {
      limited_assessment: "सामान्य पारंपरिक समय कारक",
      matched: "अनुकूल पारंपरिक कारक",
      not_matched: "कई पारंपरिक सावधानियाँ",
      partly_matched: "मिश्रित पारंपरिक कारक",
    },
    summaryIntro: "यह पारंपरिक पंचांग तुलना है, परिणाम की भविष्यवाणी नहीं।",
    actionLine: "पहले उपलब्धता, तैयारी और विशेषज्ञ सलाह पर विचार करें।",
    generalFactors: "स्थान आधारित सामान्य पारंपरिक कारक",
    selectedCity: "चुना हुआ शहर",
    tarabala: "ताराबल",
    chandrabala: "चंद्रबल",
    supportive: "पारंपरिक रूप से अनुकूल",
    mixed: "पारंपरिक रूप से मिश्रित",
    janmaMixed: "ताराबल: जन्म (मिश्रित)",
    noWindow: "दिन में कोई आकलित शुभ समय नहीं",
    lines: {
      "Basic panchang factors. Not a priest-checked muhurtam for this specific task.":
        "प्रारंभिक पारंपरिक पंचांग कारक; यह कार्य-विशेष मुहूर्त नहीं है।",
      "General daytime slots don't promise good results for you personally.":
        "सामान्य दिन के समय व्यक्तिगत शुभ परिणाम की गारंटी नहीं हैं।",
      "No birth star on file, so we skipped Tarabala.":
        "जन्म नक्षत्र उपलब्ध नहीं; ताराबल नहीं देखा गया।",
      "No Moon sign on file, so we skipped Chandrabala.":
        "जन्म राशि उपलब्ध नहीं; चंद्रबल नहीं देखा गया।",
      "Weddings, ceremonies and big binding decisions need a specialist muhurtam.":
        "संस्कारों और बड़े निर्णयों के लिए विशेष मुहूर्त नियम ज़रूरी हैं।",
      "For the ceremony itself, confirm the final muhurtam with your family priest.":
        "समारोह का अंतिम मुहूर्त अपने कुल पुरोहित से पक्का करें।",
      "Never delay a vaccine or medical care for timing. Use this only to pick a calmer slot from what your doctor offers.":
        "समय के लिए टीका या इलाज कभी न टालें; इसे केवल डॉक्टर के समय में शांत स्लॉट चुनने के लिए उपयोग करें।",
    },
  },
};

/** Localize the engine's fixed English Panchanga reason/limitation lines. */
function localizeTimingLine(line: string, locale: AppLocale): string {
  if (locale === "en") return line;
  const c = TIMING_COPY[locale];
  if (c.lines[line]) return c.lines[line];
  if (line === "Tarabala: Janma (mixed)") return c.janmaMixed;
  if (line === "No good daytime slot found today") return c.noWindow;
  let m = /^Tarabala: (.+)$/.exec(line);
  if (m) return `${c.tarabala}: ${m[1]}`;
  m = /^Chandrabala: traditionally (supportive|mixed)$/.exec(line);
  if (m) return `${c.chandrabala}: ${m[1] === "supportive" ? c.supportive : c.mixed}`;
  return line;
}

function askLlmEnabled(): boolean {
  const mode = (Deno.env.get("ASK_MODE") ?? "").trim().toLowerCase();
  if (mode === "template") return false;
  return llmConfigured() && (mode === "llm" || readingPipeline() === "v2");
}

async function recentChatHistory(
  supabase: SupabaseClient,
  sessionId: string,
  profileId: string,
): Promise<{ role: string; content: string }[]> {
  const { data } = await supabase.from("chat_messages").select("role, content, created_at")
    .eq("session_id", sessionId).eq("profile_id", profileId)
    .order("created_at", { ascending: false }).limit(6);
  return ((data ?? []) as { role: string; content: string }[]).reverse()
    .map((m) => ({ role: m.role, content: String(m.content ?? "") }));
}

async function findCachedAsk(
  admin: SupabaseClient,
  profileId: string,
  cacheKey: string,
): Promise<{ answer: AskAnswerCopy; meta: Record<string, unknown> } | null> {
  const since = DateTime.now().setZone("Asia/Kolkata").startOf("day").toUTC().toISO()!;
  const { data } = await admin.from("chat_messages").select("payload")
    .eq("profile_id", profileId).eq("role", "assistant")
    .eq("payload->>cache_key", cacheKey).gte("created_at", since)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  const payload = (data as { payload?: Record<string, unknown> } | null)?.payload;
  if (!payload?.llm || !payload.answer) return null;
  return { answer: payload.answer as AskAnswerCopy, meta: payload.llm as Record<string, unknown> };
}

function buildAskContext(
  pack: BirthPackRow,
  locale: AppLocale,
  date: string,
  good: { start: string; end: string; label: string }[],
  caution: { start: string; end: string; label: string }[],
  bi: BioRow | null,
  profile: ProfRow,
  subjectName: string | null,
): AskContext {
  const c = pack.content as Record<string, unknown>;
  const me = (c.me_profile ?? {}) as Record<string, unknown>;
  const phases = asArray<Record<string, unknown>>(c.journey_phases);
  const facts = asArray<Record<string, unknown>>(c.journey_phase_facts);
  const cur = phases.find((p) =>
    safeString(p.tense) === "current" ||
    safeString(facts.find((f) => Number(f.sortOrder) === Number(p.sortOrder))?.tense) === "current"
  );
  const cards = asArray<Record<string, unknown>>(c.today_cards);
  const card = cards.find((x) => safeString(x.key) === date);
  const age = bi ? calculateAge(bi.date_of_birth) : 30;
  const upcoming = cards.filter((x) => safeString(x.key) > date).slice(0, 7).map((x) => ({
    date: safeString(x.key),
    weekday: DateTime.fromISO(safeString(x.key)).toFormat("ccc"),
    tone: safeString(x.tone) || undefined,
    title: safeString(x.title),
  }));
  return {
    locale: locale as AskContext["locale"],
    subject: { name: subjectName ?? profile.display_name ?? null, is_account_owner: !subjectName, is_child: age < 13 },
    date,
    profile: {
      title: safeString(me.title),
      summary: safeString(me.summary),
      strengths: asArray<string>(me.strengths).slice(0, 3),
      watchouts: asArray<string>(me.watchouts).slice(0, 3),
    },
    chapter: cur
      ? {
        title: safeString(cur.title),
        highlight: safeString(cur.highlight),
        body: asArray<string>(cur.sentences).join(" ").slice(0, 700),
        period: safeString(cur.periodLabel),
        lords: [safeString(cur.mahadashaLord), safeString(cur.antardashaLord)].filter(Boolean).join("–"),
      }
      : null,
    today: card
      ? {
        title: safeString(card.title),
        line: safeString(card.one_line),
        body: safeString(card.body),
        do: asArray<string>(card.better_for).slice(0, 3),
        avoid: asArray<string>(card.be_careful).slice(0, 3),
      }
      : null,
    upcoming,
    windows: [
      ...good.slice(0, 2).map((w, i) => ({ id: `g${i + 1}`, kind: "good" as const, start: w.start, end: w.end })),
      ...caution.slice(0, 1).map((w) => ({ id: "c1", kind: "caution" as const, start: w.start, end: w.end })),
    ],
  };
}

const RAHU_LABEL: Record<AppLocale, string> = { en: "Rahu Kalam", te: "రాహుకాలం", hi: "राहु काल" };

function composeAskCopy(
  a: AskLlmAnswer,
  fallback: AskAnswerCopy,
  good: { start: string; end: string; label: string }[],
  caution: { start: string; end: string; label: string }[],
  locale: AppLocale,
): AskAnswerCopy {
  const prefix = locale === "te"
    ? { good: "మంచి టైమ్", caution: "జాగ్రత్త టైమ్" }
    : locale === "hi"
    ? { good: "अच्छा समय", caution: "सावधानी समय" }
    : { good: "Good time", caution: "Caution time" };
  const pick = a.best_window === "g2" ? good[1] ?? good[0] : a.best_window === "g1" ? good[0] : null;
  const c = a.caution_window === "c1" ? caution[0] : null;
  // Wrong-script text (e.g. Tamil in a Telugu answer) is dropped, so the grounded fallback shows instead.
  const strip = (t: string, max: number) => {
    const v = safeString(t).replace(/\b\d{1,2}[:.]\d{2}\s*(am|pm)?/gi, "").slice(0, max);
    return alienScript(v, locale as LiveLocale) ? "" : v;
  };
  return {
    direct_answer: strip(a.direct_answer, 700) || fallback.direct_answer,
    best_time: pick ? `${prefix.good}: ${formatAskWindow(pick)}` : fallback.best_time,
    caution_time: c
      ? `${prefix.caution}: ${formatAskWindow({ ...c, label: RAHU_LABEL[locale] ?? c.label }, true)}`
      : fallback.caution_time,
    better_option: strip(a.better_option, 200) || fallback.better_option,
    simple_why: strip(a.simple_why, 300) || fallback.simple_why,
    action_line: strip(a.action_line, 200) || fallback.action_line,
    share_hook: strip(a.share_hook, 140) || fallback.share_hook,
  };
}

function applyAccessMask(
  content: Record<string, unknown>,
  locale: AppLocale,
  tier: AccessTier,
): Record<string, unknown> {
  if (tier === "pro") return content;
  const out = { ...content };
  const teaser = lockedTeaser(locale);
  const lifeEventLimit = tier === "plus" ? 2 : 1;

  const lifeMap = typeof out.life_map === "object" && out.life_map
    ? { ...(out.life_map as Record<string, unknown>) }
    : undefined;
  if (lifeMap && Array.isArray(lifeMap.future_chapters)) {
    lifeMap.future_chapters = (lifeMap.future_chapters as Record<string, unknown>[]).map(
      (row, idx) => idx === 0
        ? { ...row, locked: false }
        : {
          ...row,
          locked: true,
          career: teaser,
          money: "",
          family_relationship: "",
          avoid: "",
        },
    );
    out.life_map = lifeMap;
  }

  const timingPlan = typeof out.timing_plan === "object" && out.timing_plan
    ? { ...(out.timing_plan as Record<string, unknown>) }
    : undefined;
  if (tier === "free" && timingPlan?.month && typeof timingPlan.month === "object") {
    const month = { ...(timingPlan.month as Record<string, unknown>) };
    month.strategy = teaser;
    month.caution = safeString(month.caution);
    timingPlan.month = month;
    out.timing_plan = timingPlan;
  }

  if (tier === "free" && Array.isArray(out.weekly_cards)) {
    out.weekly_cards = (out.weekly_cards as Record<string, unknown>[]).map(
      (row, idx) => idx === 0 ? row : { ...row, body: teaser, pro_locked: true },
    );
  }
  if (Array.isArray(out.monthly_cards)) {
    out.monthly_cards = (out.monthly_cards as Record<string, unknown>[]).map(
      (row) => ({ ...row, body: teaser, pro_locked: true }),
    );
  }

  // Life chapters: Free sees the current chapter and the next one; the rest are Pro.
  // Masked server-side so locked text never reaches the client.
  if (Array.isArray(out.journey_phases)) {
    const facts = Array.isArray(out.journey_phase_facts)
      ? out.journey_phase_facts as Record<string, unknown>[]
      : [];
    const tenseOf = (row: Record<string, unknown>) =>
      safeString(row.tense) ||
      safeString(facts.find((f) => Number(f.sortOrder) === Number(row.sortOrder))?.tense);
    const phases = [...(out.journey_phases as Record<string, unknown>[])];
    const order = phases.map((row, idx) => ({ idx, sort: Number(row.sortOrder ?? idx), tense: tenseOf(row) }))
      .sort((a, b) => a.sort - b.sort);
    const currentPos = order.findIndex((o) => o.tense === "current");
    const unlocked = new Set<number>();
    if (currentPos >= 0) {
      unlocked.add(order[currentPos].idx);
      if (order[currentPos + 1]) unlocked.add(order[currentPos + 1].idx);
    } else {
      const firstFuture = order.find((o) => o.tense === "future");
      if (firstFuture) unlocked.add(firstFuture.idx);
    }
    out.journey_phases = phases.map((row, idx) =>
      unlocked.has(idx)
        ? { ...row, proLocked: false }
        : {
          ...row,
          proLocked: true,
          highlight: teaser,
          sentences: [],
          evidenceLine: "",
          shareHook: "",
          transitionNote: "",
        }
    );
  }
  if (tier === "free" && out.horizons && typeof out.horizons === "object") {
    const h = { ...(out.horizons as Record<string, unknown>) };
    if (h.month && typeof h.month === "object") {
      h.month = { ...(h.month as Record<string, unknown>), body: teaser, caution: "", pro_locked: true };
    }
    out.horizons = h;
  }

  if (Array.isArray(out.likely_life_events)) {
    out.likely_life_events = (out.likely_life_events as Record<string, unknown>[]).map(
      (row, idx) => idx < lifeEventLimit
        ? row
        : { ...row, pro_locked: true, why_it_may_fit: teaser },
    );
  }

  return out;
}

type QuotaResult = {
  allowed: boolean;
  used: number;
  limit: number | null;
  remaining: number | null;
  repeat?: boolean;
  key?: string;
};

/** Atomic per-IST-day quota (public.consume_quota). Repeating a usage key is free. */
async function consumeQuota(
  admin: SupabaseClient,
  profileId: string,
  feature: QuotaFeature,
  isPro: boolean,
  key?: string,
): Promise<QuotaResult> {
  const limit = (isPro ? LIMITS.pro : LIMITS.free)[feature];
  const { data, error } = await admin.rpc("consume_quota", {
    p_profile_id: profileId,
    p_feature: feature,
    p_key: key ?? null,
    p_limit: limit,
  });
  if (error) throw error;
  const r = (data ?? {}) as Record<string, unknown>;
  return {
    allowed: r.allowed === true,
    used: Number(r.used ?? 0),
    limit: r.limit == null ? null : Number(r.limit),
    remaining: r.remaining == null ? null : Number(r.remaining),
    repeat: r.repeat === true,
    key: typeof r.key === "string" ? r.key : undefined,
  };
}

async function releaseQuota(
  admin: SupabaseClient,
  profileId: string,
  feature: QuotaFeature,
  key: string | undefined,
) {
  if (!key) return;
  try {
    await admin.rpc("release_quota", { p_profile_id: profileId, p_feature: feature, p_key: key });
  } catch {
    /* best effort */
  }
}

async function usageToday(admin: SupabaseClient, profileId: string) {
  const today = DateTime.now().setZone("Asia/Kolkata").toISODate();
  const { data } = await admin
    .from("usage_events")
    .select("feature")
    .eq("profile_id", profileId)
    .eq("usage_date", today);
  const counts: Record<string, number> = { ask: 0, timing_check: 0, timing_find: 0 };
  for (const row of (data ?? []) as { feature: string }[]) {
    counts[row.feature] = (counts[row.feature] ?? 0) + 1;
  }
  return { date: today, ...counts };
}

const LOG_PII_KEYS = new Set([
  "displayname",
  "display_name",
  "birthplace",
  "birth_place",
  "currentcity",
  "current_city",
  "dateofbirth",
  "date_of_birth",
  "draft",
  "body",
  "phone",
  "email",
  "name",
  "lat",
  "lng",
  "timezone",
]);

function sanitizeLogContext(
  value: unknown,
  depth = 0,
): unknown {
  if (depth > 4) return "[truncated]";
  if (value == null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeLogContext(item, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (LOG_PII_KEYS.has(key.toLowerCase())) {
      out[key] = "[redacted]";
    } else {
      out[key] = sanitizeLogContext(val, depth + 1);
    }
  }
  return out;
}

export async function logAppEvent(
  supabase: SupabaseClient,
  profileId: string | null,
  service: string,
  level: string,
  message: string,
  stack?: string,
  context?: Record<string, unknown>,
) {
  try {
    await supabase.from("app_logs").insert({
      profile_id: profileId,
      service,
      level,
      message,
      stack_trace: stack,
      context: sanitizeLogContext(context ?? {}) as Record<string, unknown>,
    });
  } catch (e) {
    console.error("Failed to log to DB:", e);
  }
}

async function getProfileForUser(
  supabase: SupabaseClient,
  user: User,
): Promise<ProfRow> {
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, current_city, current_timezone, current_lat, current_lng, display_name, language_code, explanation_mode, onboarding_intent",
    )
    .eq("user_id", user.id)
    .single();
  if (error || !data) throw new Error("Profile not found");
  return data as ProfRow;
}

async function getBirthInput(
  supabase: SupabaseClient,
  id: string,
  profileId: string,
): Promise<BioRow> {
  const { data, error } = await supabase
    .from("birth_inputs")
    .select(
      "id, profile_id, date_of_birth, birth_place, birth_input_mode, exact_birth_time, time_bucket, janma_nakshatra, nakshatra_pada, birth_timezone, birth_lat, birth_lng",
    )
    .eq("id", id)
    .single();
  if (error || !data) throw new Error("Birth input not found");
  if (data.profile_id !== profileId) throw new Error("Forbidden");
  return data as BioRow;
}

async function getLatestBirthInput(
  supabase: SupabaseClient,
  profileId: string,
): Promise<BioRow | null> {
  const { data, error } = await supabase
    .from("birth_inputs")
    .select(
      "id, profile_id, date_of_birth, birth_place, birth_input_mode, exact_birth_time, time_bucket, janma_nakshatra, nakshatra_pada, birth_timezone, birth_lat, birth_lng",
    )
    .eq("profile_id", profileId)
    .or("source.is.null,source.neq.chart_profile")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data as BioRow | null;
}

type ChartProfileRow = {
  id: string;
  label: string;
  birth_input_id: string;
};

function chartProfileIdFromBody(body: Record<string, unknown>): string | null {
  const raw = body.chart_profile_id;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function getChartProfile(
  supabase: SupabaseClient,
  chartProfileId: string,
  ownerProfileId: string,
): Promise<ChartProfileRow> {
  const { data, error } = await supabase
    .from("chart_profiles")
    .select("id, label, birth_input_id")
    .eq("id", chartProfileId)
    .eq("owner_profile_id", ownerProfileId)
    .single();
  if (error || !data) {
    throw new ActionError(
      "chart_profile_not_found",
      "Chart profile not found",
      404,
    );
  }
  return data as ChartProfileRow;
}

async function resolveSubjectDisplayName(
  supabase: SupabaseClient,
  ownerProfileId: string,
  ownerDisplayName: string | null | undefined,
  body: Record<string, unknown>,
): Promise<string> {
  const chartProfileId = chartProfileIdFromBody(body);
  if (!chartProfileId) return String(ownerDisplayName ?? "").trim();
  const chartProfile = await getChartProfile(
    supabase,
    chartProfileId,
    ownerProfileId,
  );
  return chartProfile.label;
}

async function resolveBirthInputForRequest(
  supabase: SupabaseClient,
  profileId: string,
  body: Record<string, unknown>,
): Promise<BioRow | null> {
  const chartProfileId = chartProfileIdFromBody(body);
  if (chartProfileId) {
    const chartProfile = await getChartProfile(
      supabase,
      chartProfileId,
      profileId,
    );
    return await getBirthInput(
      supabase,
      chartProfile.birth_input_id,
      profileId,
    );
  }
  return await getLatestBirthInput(supabase, profileId);
}

type ChatScope = {
  /** Birth input new chats are stored against (friend chart or the owner's own chart). */
  birthInputId: string | null;
  isFriend: boolean;
  /** Owner scope only: friend-chart birth inputs to exclude from "my" history. */
  friendBirthInputIds: string[];
};

/** Ask history is per chart: a friend chart only sees its own chats, "me" sees the rest. */
async function resolveChatScope(
  supabase: SupabaseClient,
  profileId: string,
  body: Record<string, unknown>,
): Promise<ChatScope> {
  const chartProfileId = chartProfileIdFromBody(body);
  if (chartProfileId) {
    const chartProfile = await getChartProfile(supabase, chartProfileId, profileId);
    return { birthInputId: chartProfile.birth_input_id, isFriend: true, friendBirthInputIds: [] };
  }
  const [own, friends] = await Promise.all([
    getLatestBirthInput(supabase, profileId),
    supabase.from("chart_profiles").select("birth_input_id").eq("owner_profile_id", profileId),
  ]);
  return {
    birthInputId: own?.id ?? null,
    isFriend: false,
    friendBirthInputIds: ((friends.data ?? []) as { birth_input_id: string | null }[])
      .map((r) => r.birth_input_id)
      .filter((id): id is string => typeof id === "string" && id.length > 0),
  };
}

function chatSessionInScope(sessionBirthInputId: string | null | undefined, scope: ChatScope): boolean {
  const sid = sessionBirthInputId ?? null;
  if (scope.isFriend) return sid !== null && sid === scope.birthInputId;
  return sid === null || !scope.friendBirthInputIds.includes(sid);
}

/** chat_sessions.birth_input_id ships in a migration applied right after this function. */
function isMissingChatScopeColumn(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42703" || error.code === "PGRST204" ||
    (/birth_input_id/.test(error.message ?? "") && /column/i.test(error.message ?? ""));
}

async function getChartProfileLimit(
  supabase: SupabaseClient,
  profileId: string,
): Promise<number> {
  const { data, error } = await supabase
    .from("profiles")
    .select("chart_profile_limit")
    .eq("id", profileId)
    .single();
  if (error || !data) return 10;
  const limit = Number(data.chart_profile_limit);
  return Number.isFinite(limit) && limit > 0 ? limit : 10;
}

function parseBirthDate(isoDate: string): Date {
  const d = String(isoDate).slice(0, 10);
  return new Date(`${d}T12:00:00.000Z`);
}

function resolveBirthZone(bi: BioRow, profileTimezone: string): string {
  return bi.birth_timezone ?? profileTimezone ?? "Asia/Kolkata";
}

/** Wall-clock birth in [zone] → UTC. Requires exact_birth_time + date_of_birth. */
function birthInstantUtc(bi: BioRow, zone: string): Date | null {
  if (!bi.exact_birth_time) return null;
  const dateStr = String(bi.date_of_birth).slice(0, 10);
  let timeStr = String(bi.exact_birth_time).trim();
  if (/^\d{1,2}:\d{2}$/.test(timeStr)) timeStr += ":00";
  const isoLocal = `${dateStr}T${timeStr}`;
  const dt = DateTime.fromISO(isoLocal, { zone });
  if (!dt.isValid) return null;
  return dt.toUTC().toJSDate();
}

function vimshottariEpochUtc(bi: BioRow, zone: string): Date {
  const exact = birthInstantUtc(bi, zone);
  if (exact && resolveEngineMode(bi) === "full_chart") return exact;
  return parseBirthDate(String(bi.date_of_birth).slice(0, 10));
}

const estimateCache = new Map<string, ReturnType<typeof estimateTimeline>>();

/** Birth-time range (or unknown time) and no star: the sampled majority-star estimate. */
function timelineEstimateFor(bi: BioRow, zone: string) {
  if (bi.exact_birth_time || nakshatraIndex(bi.janma_nakshatra) != null || !bi.date_of_birth) return null;
  // Day-level key: the current-mahadasha share only moves on period boundaries.
  const key = [bi.date_of_birth, bi.time_bucket ?? "", zone, new Date().toISOString().slice(0, 10)].join("|");
  if (!estimateCache.has(key)) {
    if (estimateCache.size > 500) estimateCache.clear();
    estimateCache.set(key, estimateTimeline(String(bi.date_of_birth), zone, bi.time_bucket));
  }
  return estimateCache.get(key) ?? null;
}

function computeTimeline(
  bi: BioRow,
  profileTimezone: string,
): { segments: MdSegment[]; nk: number | null; moonFraction: number | null; estimate?: TimelineEstimate } {
  const zone = resolveBirthZone(bi, profileTimezone);
  const est = timelineEstimateFor(bi, zone);
  if (!birthInstantUtc(bi, zone)) {
    // Audit P0 #5/#18: no exact time -> the shared resolver's window (and entered star) gives the Moon, so the stored
    // star is never paired with an invented pada 2 and the timeline matches the Life Map.
    const at = resolvedInstant(bi, zone), lon = moonSiderealLongitudeDeg(at), m = nakMetaBR(lon);
    return { segments: vimshottariMahadashas(at, m.idx, m.pada, m.withinFraction), nk: m.idx, moonFraction: m.withinFraction, ...(est ? { estimate: est.estimate } : {}) };
  }
  if (est) return { segments: est.segments, nk: est.nk, moonFraction: est.moonFraction, estimate: est.estimate };
  const epoch = vimshottariEpochUtc(bi, zone);
  const moonUtc = birthInstantUtc(bi, zone);
  const moonLon = moonUtc != null ? moonSiderealLongitudeDeg(moonUtc) : null;
  const meta = siderealMetaFromNameOrMoon(
    bi.janma_nakshatra,
    bi.nakshatra_pada,
    moonLon,
  );
  if (!meta) return { segments: [], nk: null, moonFraction: null };
  return {
    segments: vimshottariMahadashas(
      epoch,
      meta.idx,
      meta.pada,
      meta.withinFraction ?? null,
    ),
    nk: meta.idx,
    moonFraction: meta.withinFraction ?? null,
  };
}

/** Read-only variant: resolves missing birth coordinates in memory, never writes. */
async function withBirthPlacePrecision(bi: BioRow | null): Promise<BioRow | null> {
  if (!bi) return null;
  if (bi.birth_lat != null && bi.birth_lng != null && bi.birth_timezone) return bi;
  const resolved = await resolveBirthPlace(bi.birth_place);
  if (!resolved) return bi;
  return {
    ...bi,
    birth_lat: resolved.lat,
    birth_lng: resolved.lng,
    birth_timezone: resolved.timezone,
  };
}

async function ensureBirthPlacePrecision(
  supabase: SupabaseClient,
  bi: BioRow | null,
): Promise<BioRow | null> {
  if (!bi) return null;
  if (bi.birth_lat != null && bi.birth_lng != null && bi.birth_timezone) {
    return bi;
  }
  const resolved = await resolveBirthPlace(bi.birth_place);
  if (!resolved) return bi;
  await supabase.from("birth_inputs").update({
    birth_lat: resolved.lat,
    birth_lng: resolved.lng,
    birth_timezone: resolved.timezone,
    updated_at: new Date().toISOString(),
  }).eq("id", bi.id);
  return {
    ...bi,
    birth_lat: resolved.lat,
    birth_lng: resolved.lng,
    birth_timezone: resolved.timezone,
  };
}

function nextMahadashaLord(
  segments: MdSegment[],
  current: MdSegment | null,
): string | null {
  if (!current) return null;
  const idx = segments.findIndex((s) =>
    s.start.getTime() === current.start.getTime() &&
    s.end.getTime() === current.end.getTime() &&
    s.lord === current.lord
  );
  return idx >= 0 ? segments[idx + 1]?.lord ?? null : null;
}

function buildKernelForBirthInput(
  bi: BioRow | null,
  profile: ProfRow,
  locale: AppLocale,
  refInstant: Date,
  mdLord?: string | null,
  adLord?: string | null,
): PersonalizationKernel | undefined {
  if (!bi) return undefined;
  const tz = profile.current_timezone ?? "Asia/Kolkata";
  const natalMoon = birthMoonDetails(bi, tz, locale);
  const birthSun = birthSunDetails(bi, tz, locale);
  const { segments } = computeTimeline(bi, tz);
  const mdSeg = segments.length ? segmentAt(segments, refInstant) : null;
  return buildPersonalizationKernel({
    locale,
    age: calculateAge(bi.date_of_birth),
    birthMoonSign: natalMoon?.sign.label,
    birthMoonNakshatra: natalMoon?.nakshatra ?? bi.janma_nakshatra,
    nakshatraPada: natalMoon?.pada ?? bi.nakshatra_pada,
    sunSign: birthSun?.label,
    mahadashaLord: mdLord ?? mdSeg?.lord,
    antardashaLord: adLord ?? mdLord ?? mdSeg?.lord,
    mahadashaStart: mdSeg?.start ?? null,
    mahadashaEnd: mdSeg?.end ?? null,
    nextMahadashaLord: nextMahadashaLord(segments, mdSeg),
    refDate: refInstant,
  });
}

const purposeRules: Record<string, { favor: string[]; caution: string[] }> = {
  career_interview: { favor: ["Mercury", "Jupiter"], caution: ["Rahu", "Mars"] },
  business_launch: {
    favor: ["Mercury", "Jupiter", "Venus"],
    caution: ["Rahu", "Saturn"],
  },
  money_talk: { favor: ["Jupiter", "Venus", "Mercury"], caution: ["Rahu"] },
  property_vehicle: { favor: ["Mars", "Saturn"], caution: ["Rahu"] },
  relationship_marriage_talk: {
    favor: ["Venus", "Jupiter", "Moon"],
    caution: ["Mars", "Rahu"],
  },
  family_discussion: { favor: ["Moon", "Jupiter"], caution: ["Mars"] },
  travel: { favor: ["Moon", "Jupiter"], caution: ["Rahu"] },
  study_exam: { favor: ["Mercury", "Jupiter"], caution: ["Rahu"] },
  health_routine: { favor: ["Saturn", "Sun"], caution: ["Rahu"] },
  legal_dispute: { favor: ["Saturn", "Mars", "Mercury"], caution: ["Rahu"] },
  spiritual_puja: { favor: ["Jupiter", "Moon"], caution: ["Rahu"] },
  creative_public: { favor: ["Venus", "Mercury", "Moon"], caution: ["Rahu"] },
  // Child purposes (charts under 13). `travel` is shared with the adult set.
  child_naming: { favor: ["Jupiter", "Moon", "Mercury"], caution: ["Rahu"] },
  child_first_food: { favor: ["Moon", "Jupiter", "Venus"], caution: ["Rahu", "Mars"] },
  child_first_haircut: { favor: ["Moon", "Jupiter"], caution: ["Rahu", "Mars"] },
  child_doctor_visit: { favor: ["Sun", "Moon"], caution: ["Rahu"] },
  child_school_start: { favor: ["Mercury", "Jupiter"], caution: ["Rahu"] },
};

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error);
  } catch (_e) {
    return String(error);
  }
}

type AskPrep = Awaited<ReturnType<typeof prepareAsk>>;

/** Shared first half of an Ask turn (quota, chat session, live windows, reading, history, user message). */
async function prepareAsk(
  supabase: SupabaseClient,
  adminSupabase: SupabaseClient,
  profile: ProfRow,
  body: Record<string, unknown>,
) {
  const locale = requestLocale(body, profile);
  const question = String(body.question ?? "").trim();
  if (question.length < 3) {
    throw new ActionError("missing_question", "question required", 400);
  }
  if (question.length > 1500) {
    throw new ActionError("question_too_long", "question is too long (max 1,500 characters)", 400);
  }

  const tz = profile.current_timezone ?? "Asia/Kolkata";
  const reqDate = typeof body.target_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.target_date.trim())
    ? body.target_date.trim()
    : null;
  const targetDate = reqDate ?? todayInTimezone(tz);
  const access = await getSubscriptionAccess(supabase, profile.id);
  const askQuotaResult = await consumeQuota(adminSupabase, profile.id, "ask", access.isPro);
  if (!askQuotaResult.allowed) {
    throw access.isPro
      ? new ActionError(
        "ask_fair_use_reached",
        "You've asked 30 questions today. Pro Ask resets at midnight IST.",
        429,
      )
      : new ActionError(
        "free_ask_limit_reached",
        "Free includes 3 Ask questions a day. Pro gives you up to 30.",
        429,
      );
  }
  const askQuota = {
    planCode: access.isPro ? "pro" : "free",
    remaining: askQuotaResult.remaining,
    key: askQuotaResult.key,
  };

  // Active chart (friend chart or own) decides both the reading and where the chat is stored.
  const rawBi = await resolveBirthInputForRequest(supabase, profile.id, body);
  const bi = await ensureBirthPlacePrecision(supabase, rawBi);
  const scope = await resolveChatScope(supabase, profile.id, body);
  if (scope.isFriend && bi) scope.birthInputId = bi.id;

  const requestedSessionId = body.session_id == null ? "" : String(body.session_id);
  let sessionId = requestedSessionId;
  if (sessionId) {
    let { data: session, error: sessionError } = await supabase
      .from("chat_sessions")
      .select("id, birth_input_id")
      .eq("id", sessionId)
      .eq("profile_id", profile.id)
      .maybeSingle();
    if (isMissingChatScopeColumn(sessionError)) {
      ({ data: session, error: sessionError } = await supabase
        .from("chat_sessions")
        .select("id")
        .eq("id", sessionId)
        .eq("profile_id", profile.id)
        .maybeSingle() as unknown as { data: typeof session; error: typeof sessionError });
    }
    if (sessionError) throw sessionError;
    if (!session) {
      throw new ActionError("chat_session_not_found", "Chat session not found", 404);
    }
    // A chat started on another chart never continues here: start a fresh one instead.
    if (!chatSessionInScope((session as { birth_input_id?: string | null }).birth_input_id, scope)) {
      sessionId = "";
    }
  }
  const chartRole: ChartRole = bi && calculateAge(bi.date_of_birth) < 13
    ? "child"
    : scope.isFriend
      ? "partner"
      : "self";
  const subjectNameForSession = scope.isFriend && bi
    ? await chartSubjectName(adminSupabase, profile, bi)
    : null;
  const chartLabel = subjectNameForSession
    ? subjectNameForSession
    : chartRole === "self"
      ? (profile.display_name ? String(profile.display_name).trim().split(/\s+/)[0] : "You")
      : "Chart";

  if (!sessionId) {
    const cleanTitle = question.replace(/\s+/g, " ").trim().slice(0, 80);
    const insertRow = {
      profile_id: profile.id,
      title: cleanTitle,
      language_code: locale,
    };
    let { data: session, error: sessionError } = await supabase
      .from("chat_sessions")
      .insert({
        ...insertRow,
        birth_input_id: scope.birthInputId,
        chart_scope: chartRole,
        chart_label: chartLabel,
      })
      .select("id")
      .single();
    if (isMissingChatScopeColumn(sessionError)) {
      ({ data: session, error: sessionError } = await supabase
        .from("chat_sessions")
        .insert(insertRow)
        .select("id")
        .single());
    }
    if (sessionError) throw sessionError;
    sessionId = session!.id as string;
  }

  const day = zonedNoonJsDate(targetDate, tz);
  const lat = profile.current_lat != null ? Number(profile.current_lat) : DEFAULT_LAT;
  const lng = profile.current_lng != null ? Number(profile.current_lng) : DEFAULT_LNG;
  const sun = sunriseSunset(day, lat, lng);
  const { good, caution } = dayWindows(sun, jsWeekday(targetDate, tz), tz);
  const goodWindows = good.slice(0, 2).map((w) => ({
    start: w.start,
    end: w.end,
    label: locale === "en" ? "Good time" : fallbackPackStrings(locale).goodCategory,
  }));
  const cautionWindows = caution.slice(0, 2).map((w) => ({
    start: w.start,
    end: w.end,
    label: locale === "en" ? w.label : CAUTION_WINDOW_LABEL[locale][w.label] ?? w.label,
  }));

  let currentLord = "";
  let currentSubLord = "";
  if (bi) {
    const { segments, nk } = computeTimeline(bi, profile.current_timezone ?? "Asia/Kolkata");
    if (nk != null && segments.length) {
      const current = vimshottariLordsAt(segments, new Date());
      currentLord = current?.mdLord ?? "";
      currentSubLord = current?.adLord ?? "";
    }
  }
  const pack = await loadBirthPack(adminSupabase, profile, bi, locale, targetDate);
  // Last 3 turns of this chat (read before the new question is stored).
  const history = askLlmEnabled() && requestedSessionId && sessionId === requestedSessionId
    ? await recentChatHistory(supabase, sessionId, profile.id)
    : [];

  const { error: userMessageError } = await supabase.from("chat_messages").insert({
    session_id: sessionId,
    profile_id: profile.id,
    role: "user",
    content: question,
    payload: { locale },
  });
  if (userMessageError) throw userMessageError;
  return {
    locale, question, tz, targetDate, access, askQuotaResult, askQuota, bi, scope, sessionId, requestedSessionId,
    chartRole, chartLabel,
    good, caution, goodWindows, cautionWindows, currentLord, currentSubLord, pack, history,
  };
}

export async function handleRequest(
  supabase: SupabaseClient,
  user: User,
  body: Record<string, unknown>,
  loggingSupabase: SupabaseClient = supabase,
): Promise<unknown> {
  const action = body.action as string;
  if (!action) {
    throw new ActionError("missing_action", "Missing action", 400);
  }

  let prof: ProfRow | null = null;
  try {
    prof = await getProfileForUser(supabase, user);
  } catch (_e) {
    // Some actions like chart_initialize might run before profile is fully hydrated
    // but usually user is there.
  }

  if (action === "log_app_event") {
    const service = (body.service as string) ?? "app";
    const level = (body.level as string) ?? "info";
    const message = (body.message as string) ?? "";
    const stack = (body.stack_trace as string) ?? "";
    const ctx = (body.context as Record<string, unknown>) ?? {};
    await logAppEvent(loggingSupabase, prof?.id ?? null, service, level, message, stack, ctx);
    return { success: true };
  }

  try {
    return await _handleInternal(supabase, prof, body, loggingSupabase, user);
  } catch (e) {
    const msg = errorMessage(e);
    const stack = e instanceof Error ? e.stack : "";
    await logAppEvent(loggingSupabase, prof?.id ?? null, "api", "error", msg, stack, {
      action,
    });
    throw e;
  }
}

async function _handleInternal(
  supabase: SupabaseClient,
  prof: ProfRow | null,
  body: Record<string, unknown>,
  adminSupabase: SupabaseClient = supabase,
  user?: User,
): Promise<unknown> {
  const action = body.action as string;

  // Language is Pro after onboarding: switching regenerates the whole reading (LLM cost).
  // A Free account always gets content in its saved language, whatever the client asks for.
  if (prof && typeof body.locale === "string" && body.locale) {
    const asked = normalizeLocale(body.locale);
    const saved = normalizeLocale(String(prof.language_code ?? "te"));
    if (asked !== saved) {
      const access = await getSubscriptionAccess(supabase, prof.id);
      if (!access.isPro) body.locale = saved;
    }
  }

  const DEPRECATED_ACTIONS = new Set([
    "quick_proof_generate",
    "validation_submit",
    "journey_get",
    "weekly_get",
    "monthly_get",
  ]);
  if (DEPRECATED_ACTIONS.has(action)) {
    throw new ActionError(
      "action_deprecated",
      `${action} is no longer available`,
      410,
    );
  }

  if (action.startsWith("push_") || action.startsWith("notifications_") || action === "notification_resolve") {
    return await handlePushAction(action, body, prof, adminSupabase);
  }

  if (BOND_ACTIONS.has(action)) {
    const profile = requireProfile(prof, action);
    return await handleBondAction(action, body, profile.id, adminSupabase, bondDeps(adminSupabase));
  }

  if (LIVE_ACTIONS.has(action)) {
    return await handleLiveAction(action, supabase, adminSupabase, requireProfile(prof, action), body);
  }

  if (action === "birth_place_search") {
    const query = String(body.query ?? body.place ?? "").trim();
    const limit = Math.min(10, Math.max(1, Number(body.limit) || 8));
    const { searchBirthPlaces } = await import("./geo_resolver.ts");
    const suggestions = await searchBirthPlaces(query, limit);
    return {
      suggestions: suggestions.map((s) => ({
        label: s.resolvedLabel,
        lat: s.lat,
        lng: s.lng,
        timezone: s.timezone,
        place: s.place,
      })),
    };
  }

  if (action === "birth_place_resolve") {
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      const resolved = await resolveCoordinates(lat, lng);
      if (!resolved) {
        throw new ActionError(
          "birth_place_not_resolved",
          "Could not resolve coordinates",
          422,
        );
      }
      return resolved;
    }
    const place = String(body.place ?? "").trim();
    const resolved = await resolveBirthPlace(place);
    if (!resolved) {
      throw new ActionError(
        "birth_place_not_resolved",
        "Could not resolve birth place",
        422,
      );
    }
    return resolved;
  }

  if (action === "chart_initialize") {
    const birthInputId = body.birth_input_id as string;
    if (!birthInputId) {
      throw new ActionError(
        "missing_birth_input_id",
        "birth_input_id required",
        400,
      );
    }
    const profile = requireProfile(prof, action);
    const rawBi = await getBirthInput(supabase, birthInputId, profile.id);
    const bi = await ensureBirthPlacePrecision(supabase, rawBi);
    if (!bi) {
      throw new ActionError("birth_input_missing", "No birth input", 409);
    }
    const engineMode = resolveEngineMode(bi);
    const tz = resolveBirthZone(bi, profile.current_timezone ?? "Asia/Kolkata");
    const moonUtc = birthInstantUtc(bi, tz);
    const moonLon = moonUtc != null ? moonSiderealLongitudeDeg(moonUtc) : null;
    const meta = siderealMetaFromNameOrMoon(
      bi.janma_nakshatra,
      bi.nakshatra_pada,
      moonLon,
    );
    const rashiKey = moonLon != null ? rashiKeyFromSiderealLon(moonLon) : null;
    const janmaOut = meta?.name ?? bi.janma_nakshatra;
    const padaOut = meta?.pada ?? bi.nakshatra_pada;

    if (meta && !bi.janma_nakshatra) {
      await supabase.from("birth_inputs").update({
        janma_nakshatra: meta.name,
        nakshatra_pada: meta.pada,
        updated_at: new Date().toISOString(),
      }).eq("id", bi.id);
    }

    const raw = {
      birth_input_id: bi.id,
      birth_input_mode: bi.birth_input_mode,
      resolved_engine_mode: engineMode,
      derived_from_ephemeris: !bi.janma_nakshatra && meta != null,
      moon_fraction_within_nakshatra: meta?.withinFraction ?? null,
    };
    const { data: chart, error } = await supabase
      .from("chart_runs")
      .insert({
        profile_id: profile.id,
        birth_input_id: bi.id,
        engine_mode: engineMode,
        engine_version: ENGINE_V,
        rashi: rashiKey,
        janma_nakshatra: janmaOut,
        nakshatra_pada: padaOut,
        raw_context: raw,
        calculation_status: "complete",
      })
      .select("id")
      .single();
    if (error) throw error;
    const nk = meta?.idx ?? null;
    const canQuick = nk != null &&
      engineMode !== "general_panchanga" &&
      engineMode !== "window_chart";
    return {
      chartRunId: chart.id,
      engineMode,
      confidenceLabel: canQuick ? "structured" : "general_day",
      canShowQuickProof: canQuick,
      canShowPurposeTiming: true,
      canShowPersonalJourney: canQuick,
    };
  }

  const profile = requireProfile(prof, action);

  if (action === "subscription_sync") {
    // Server-authoritative: verify with RevenueCat API or webhook only — never trust client plan_code.
    const verified = await verifyRevenueCatSubscription(profile.id);
    if (verified) {
      const status = verified.planCode === "free" ? "expired" : "active";
      const { error } = await adminSupabase.from("subscriptions").upsert(
        {
          profile_id: profile.id,
          plan_code: verified.planCode,
          status,
          provider: "revenuecat",
          provider_subscription_id: verified.productId ?? "revenuecat_active",
          current_period_end: verified.expirationAt,
          entitlement: {
            source: "revenuecat_verify",
            product_id: verified.productId,
          },
          updated_at: new Date().toISOString(),
        },
        { onConflict: "profile_id,provider,provider_subscription_id" },
      );
      if (error) throw error;
    }
    const access = await getSubscriptionAccess(supabase, profile.id);
    return { access: buildAccessPayload(access) };
  }

  if (action === "billing_status") {
    const access = await getSubscriptionAccess(supabase, profile.id);
    const cfg = razorpayConfig();
    return {
      access: buildAccessPayload(access),
      usage: await usageToday(adminSupabase, profile.id),
      languageCode: normalizeLocale(String(profile.language_code ?? "te")),
      payments: {
        enabled: Boolean(cfg),
        provider: "razorpay",
        mode: cfg?.mode ?? null,
        plans: (Object.keys(PRO_PLANS) as (keyof typeof PRO_PLANS)[]).map((code) => ({
          code,
          period: PRO_PLANS[code].period,
          amountPaise: PRO_PLANS[code].amountPaise,
          currency: "INR",
        })),
      },
    };
  }

  if (action === "language_set") {
    const next = normalizeLocale(String(body.language_code ?? body.locale_target ?? ""));
    const saved = normalizeLocale(String(profile.language_code ?? "te"));
    if (next === saved) return { languageCode: saved, changed: false };
    const access = await getSubscriptionAccess(supabase, profile.id);
    // Before the first birth chart is saved (onboarding) the language is free to pick.
    const { count: birthCount } = await adminSupabase.from("birth_inputs")
      .select("id", { count: "exact", head: true }).eq("profile_id", profile.id);
    if (!access.isPro && (birthCount ?? 0) > 0) {
      throw new ActionError(
        "pro_required_language",
        "Switching languages is a Pro thing. Your reading stays in its current language.",
        403,
      );
    }
    const { error } = await adminSupabase
      .from("profiles")
      .update({ language_code: next, updated_at: new Date().toISOString() })
      .eq("id", profile.id);
    if (error) throw error;
    return { languageCode: next, changed: true, access: buildAccessPayload(access) };
  }

  if (action === "billing_create_subscription") {
    const cfg = razorpayConfig();
    if (!cfg) {
      throw new ActionError("payments_unavailable", "Payments are opening soon.", 503);
    }
    const planCode = body.plan_code;
    if (!isPlanCode(planCode)) {
      throw new ActionError("invalid_plan", "Choose monthly or yearly", 400);
    }
    const access = await getSubscriptionAccess(supabase, profile.id);
    if (access.isPro && access.provider !== "promo" && !access.cancelAtPeriodEnd) {
      throw new ActionError("already_pro", "You already have Pro.", 409);
    }
    const plan = PRO_PLANS[planCode];
    const planId = await ensurePlan(adminSupabase, cfg, planCode);

    // Reuse a checkout started in the last 30 minutes for the same plan (no duplicate mandates).
    const since = new Date(Date.now() - 30 * 60_000).toISOString();
    const { data: recent } = await adminSupabase
      .from("subscriptions")
      .select("provider_subscription_id, provider_plan_id, status, created_at")
      .eq("profile_id", profile.id)
      .eq("provider", "razorpay")
      .eq("status", "free")
      .eq("provider_plan_id", planId)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    let subscriptionId = recent?.provider_subscription_id as string | undefined;
    if (subscriptionId) {
      try {
        const live = await rzp<RazorpaySubscriptionEntity>(
          cfg, "GET", `/subscriptions/${subscriptionId}`,
        );
        if ((live.status ?? "") !== "created") subscriptionId = undefined;
      } catch {
        subscriptionId = undefined;
      }
    }
    if (!subscriptionId) {
      const created = await rzp<RazorpaySubscriptionEntity>(cfg, "POST", "/subscriptions", {
        plan_id: planId,
        total_count: plan.totalCount,
        quantity: 1,
        customer_notify: 1,
        notes: { profile_id: profile.id, plan_code: planCode, app: "muhurta-pwa" },
      });
      subscriptionId = created.id;
      const { error: subErr } = await adminSupabase.from("subscriptions").insert({
        profile_id: profile.id,
        plan_code: "pro",
        status: "free",
        provider: "razorpay",
        provider_subscription_id: subscriptionId,
        provider_plan_id: planId,
        plan_interval: plan.period,
        amount_paise: plan.amountPaise,
        entitlement: { source: "checkout_created", razorpay_status: created.status ?? "created" },
        updated_at: new Date().toISOString(),
      });
      if (subErr) throw subErr;
    }
    return {
      keyId: cfg.keyId,
      mode: cfg.mode,
      subscriptionId,
      planCode,
      amountPaise: plan.amountPaise,
      name: "Muhūrta Pro",
      prefill: {
        email: user?.email ?? undefined,
        contact: user?.phone ? `+${String(user.phone).replace(/^\+/, "")}` : undefined,
        name: profile.display_name ?? undefined,
      },
    };
  }

  if (action === "billing_verify") {
    const cfg = razorpayConfig();
    if (!cfg) throw new ActionError("payments_unavailable", "Payments are opening soon.", 503);
    const paymentId = String(body.razorpay_payment_id ?? "");
    const subscriptionId = String(body.razorpay_subscription_id ?? "");
    const signature = String(body.razorpay_signature ?? "");
    const { data: own } = await adminSupabase
      .from("subscriptions")
      .select("id")
      .eq("profile_id", profile.id)
      .eq("provider", "razorpay")
      .eq("provider_subscription_id", subscriptionId)
      .maybeSingle();
    if (!own) throw new ActionError("subscription_not_found", "Subscription not found", 404);
    const valid = await verifyCheckoutSignature(paymentId, subscriptionId, signature, cfg.keySecret);
    if (!valid) throw new ActionError("invalid_signature", "Payment could not be verified", 400);
    const entity = await rzp<RazorpaySubscriptionEntity>(
      cfg, "GET", `/subscriptions/${subscriptionId}`,
    );
    // Signature proves the payment went through; Razorpay may still report "created" for a
    // moment, so treat a verified checkout as active until the webhook brings the snapshot.
    const snapshot: RazorpaySubscriptionEntity = {
      ...entity,
      status: ["created", "authenticated", ""].includes(String(entity.status ?? ""))
        ? "active"
        : entity.status,
    };
    await applySubscriptionEntity(adminSupabase, snapshot, {
      source: "checkout_verified",
      profileId: profile.id,
      eventAt: new Date(Date.now() - 1000).toISOString(),
    });
    await adminSupabase.from("payment_events").insert({
      provider: "razorpay",
      event_id: `checkout:${paymentId}`,
      event_type: "checkout.verified",
      profile_id: profile.id,
      provider_subscription_id: subscriptionId,
      provider_payment_id: paymentId,
      payload: { status: entity.status ?? null },
      processed_at: new Date().toISOString(),
    });
    const access = await getSubscriptionAccess(supabase, profile.id);
    return { ok: true, access: buildAccessPayload(access) };
  }

  if (action === "billing_cancel") {
    const cfg = razorpayConfig();
    const access = await getSubscriptionAccess(supabase, profile.id);
    if (!access.isPro || access.provider === "promo") throw new ActionError("not_subscribed", "No active plan", 400);
    if (access.provider !== "razorpay") {
      throw new ActionError(
        "manage_elsewhere",
        access.provider === "revenuecat" || access.provider === "play"
          ? "This plan is billed by Google Play. Cancel it in Play Store > Payments & subscriptions."
          : "This plan was added manually and won't renew.",
        400,
      );
    }
    if (!cfg) throw new ActionError("payments_unavailable", "Payments are unavailable.", 503);
    const { data: row } = await adminSupabase
      .from("subscriptions")
      .select("provider_subscription_id")
      .eq("profile_id", profile.id)
      .eq("provider", "razorpay")
      .in("status", ["active", "trialing", "past_due"])
      .order("current_period_end", { ascending: false, nullsFirst: false })
      .limit(1)
      .maybeSingle();
    const subId = row?.provider_subscription_id as string | undefined;
    if (!subId) throw new ActionError("not_subscribed", "No renewing plan", 400);
    let entity: RazorpaySubscriptionEntity;
    try {
      entity = await rzp<RazorpaySubscriptionEntity>(cfg, "POST", `/subscriptions/${subId}/cancel`, {
        cancel_at_cycle_end: 1,
      });
    } catch (_e) {
      // Some mandates cannot schedule a cycle-end cancel: cancel now, keep paid-through access.
      entity = await rzp<RazorpaySubscriptionEntity>(cfg, "POST", `/subscriptions/${subId}/cancel`, {
        cancel_at_cycle_end: 0,
      });
    }
    const keepEnd = access.currentPeriodEnd;
    await applySubscriptionEntity(adminSupabase, {
      ...entity,
      current_end: entity.current_end ?? (keepEnd ? Math.floor(Date.parse(keepEnd) / 1000) : null),
    }, { source: "user_cancel", profileId: profile.id, cancelAtPeriodEnd: true });
    const after = await getSubscriptionAccess(supabase, profile.id);
    return { ok: true, access: buildAccessPayload(after) };
  }

  if (action === "chart_profile_list") {
    const profile = requireProfile(prof, action);
    const { data, error } = await supabase
      .from("chart_profiles")
      .select(
        "id, label, birth_input_id, created_at, birth_inputs(date_of_birth, birth_place, janma_nakshatra, birth_input_mode, exact_birth_time, time_bucket)",
      )
      .eq("owner_profile_id", profile.id)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return { profiles: data ?? [] };
  }

  if (action === "chart_profile_save") {
    const profile = requireProfile(prof, action);
    const label = String(body.label ?? "").trim();
    if (!label) {
      throw new ActionError("missing_label", "label is required", 400);
    }
    const dateOfBirth = String(body.date_of_birth ?? "").slice(0, 10);
    if (!dateOfBirth) {
      throw new ActionError(
        "missing_date_of_birth",
        "date_of_birth is required",
        400,
      );
    }

    const limit = await getChartProfileLimit(supabase, profile.id);
    const chartProfileId = chartProfileIdFromBody(body);
    if (!chartProfileId) {
      const chartAccess = await getSubscriptionAccess(supabase, profile.id);
      if (!chartAccess.isPro) {
        throw new ActionError(
          "pro_required_charts",
          "Adding family and friends is a Pro thing.",
          403,
        );
      }
      const { count, error: countError } = await supabase
        .from("chart_profiles")
        .select("id", { count: "exact", head: true })
        .eq("owner_profile_id", profile.id);
      if (countError) throw countError;
      if ((count ?? 0) >= limit) {
        throw new ActionError(
          "chart_profile_limit",
          `You can save up to ${limit} charts`,
          403,
        );
      }
    }

    let birthPlace = String(body.birth_place ?? "").trim();
    let birthLat = body.birth_lat != null ? Number(body.birth_lat) : null;
    let birthLng = body.birth_lng != null ? Number(body.birth_lng) : null;
    let birthTimezone = typeof body.birth_timezone === "string"
      ? body.birth_timezone
      : null;
    if (birthPlace && (birthLat == null || birthLng == null)) {
      const resolved = await resolveBirthPlace(birthPlace);
      if (resolved) {
        birthPlace = resolved.resolvedLabel ?? birthPlace;
        birthLat = resolved.lat;
        birthLng = resolved.lng;
        birthTimezone = resolved.timezone;
      }
    }

    const birthPayload = {
      profile_id: profile.id,
      date_of_birth: dateOfBirth,
      birth_place: birthPlace || null,
      birth_input_mode: String(body.birth_input_mode ?? "time_bucket"),
      exact_birth_time: (body.exact_birth_time as string) ?? null,
      time_bucket: (body.time_bucket as string) ?? null,
      janma_nakshatra: (body.janma_nakshatra as string) ?? null,
      nakshatra_pada: body.nakshatra_pada != null
        ? Number(body.nakshatra_pada)
        : null,
      birth_lat: birthLat,
      birth_lng: birthLng,
      birth_timezone: birthTimezone,
      source: "chart_profile",
      updated_at: new Date().toISOString(),
    };

    let birthInputId: string;
    if (chartProfileId) {
      const existing = await getChartProfile(
        supabase,
        chartProfileId,
        profile.id,
      );
      birthInputId = existing.birth_input_id;
      await supabase
        .from("birth_inputs")
        .update(birthPayload)
        .eq("id", birthInputId);
      await supabase
        .from("chart_profiles")
        .update({
          label,
          updated_at: new Date().toISOString(),
        })
        .eq("id", chartProfileId);
      return { id: chartProfileId, birth_input_id: birthInputId, label };
    }

    const { data: birthRow, error: birthError } = await supabase
      .from("birth_inputs")
      .insert(birthPayload)
      .select("id")
      .single();
    if (birthError || !birthRow) throw birthError;

    const { data: chartRow, error: chartError } = await supabase
      .from("chart_profiles")
      .insert({
        owner_profile_id: profile.id,
        label,
        birth_input_id: birthRow.id,
      })
      .select("id")
      .single();
    if (chartError || !chartRow) throw chartError;

    return {
      id: chartRow.id,
      birth_input_id: birthRow.id,
      label,
    };
  }

  if (action === "birth_edit") {
    // Own birth details only (friend charts are edited via chart_profile_save).
    const profile = requireProfile(prof, action);
    const { data: own, error: ownErr } = await adminSupabase.from("birth_inputs")
      .select("id, created_at, source, date_of_birth, exact_birth_time, time_bucket, birth_place, birth_lat, birth_lng, birth_timezone, birth_input_mode, janma_nakshatra, nakshatra_pada")
      .eq("profile_id", profile.id).or("source.is.null,source.neq.chart_profile")
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (ownErr) throw ownErr;
    if (!own) throw new ActionError("birth_input_missing", "No birth input", 409);
    const access = await getSubscriptionAccess(supabase, profile.id);
    const createdMs = Date.parse(String(own.created_at));
    const typoEndsAt = new Date(createdMs + BIRTH_EDIT_TYPO_MS);
    const withinTypo = Date.now() < typoEndsAt.getTime();
    const since30 = new Date(Date.now() - 30 * 86400_000).toISOString();
    const since365 = new Date(Date.now() - 365 * 86400_000).toISOString();
    const { data: versions } = await adminSupabase.from("birth_input_versions")
      .select("created_at, reason").eq("birth_input_id", own.id).eq("reason", "birth_edit")
      .gte("created_at", since365);
    const used365 = (versions ?? []).length;
    const used30 = (versions ?? []).filter((v) => String(v.created_at) >= since30).length;
    const limits = {
      isPro: access.isPro,
      withinTypoWindow: withinTypo,
      typoWindowEndsAt: typoEndsAt.toISOString(),
      used30,
      used365,
      limit30: BIRTH_EDIT_LIMIT_30,
      limit365: BIRTH_EDIT_LIMIT_365,
      allowed: withinTypo || (access.isPro && used30 < BIRTH_EDIT_LIMIT_30 && used365 < BIRTH_EDIT_LIMIT_365),
      reason: withinTypo
        ? "typo_window"
        : !access.isPro
        ? "pro_required"
        : used30 >= BIRTH_EDIT_LIMIT_30
        ? "limit_30"
        : used365 >= BIRTH_EDIT_LIMIT_365
        ? "limit_365"
        : "ok",
      current: {
        date_of_birth: own.date_of_birth,
        exact_birth_time: own.exact_birth_time,
        time_bucket: own.time_bucket,
        birth_place: own.birth_place,
        birth_lat: own.birth_lat,
        birth_lng: own.birth_lng,
        birth_timezone: own.birth_timezone,
        janma_nakshatra: own.janma_nakshatra,
        birth_input_mode: own.birth_input_mode,
      },
    };
    if (body.check === true) return { limits };
    if (!limits.allowed) {
      const code = limits.reason === "pro_required" ? "pro_required_birth_edit" : "birth_edit_limit_reached";
      throw new ActionError(
        code,
        limits.reason === "pro_required"
          ? "Editing birth details is a Pro thing."
          : "You've reached the birth-detail edit limit (2 per 30 days, 5 per year).",
        limits.reason === "pro_required" ? 403 : 429,
      );
    }
    const dob = String(body.date_of_birth ?? own.date_of_birth).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || !DateTime.fromISO(dob).isValid || DateTime.fromISO(dob) > DateTime.now()) {
      throw new ActionError("invalid_date_of_birth", "Enter a valid date of birth", 400);
    }
    const exact = body.exact_birth_time === undefined
      ? own.exact_birth_time
      : (safeString(body.exact_birth_time) || null);
    if (exact && !/^\d{1,2}:\d{2}(:\d{2})?$/.test(exact)) {
      throw new ActionError("invalid_birth_time", "Enter a valid birth time", 400);
    }
    const bucket = exact ? null : (body.time_bucket === undefined ? own.time_bucket : (safeString(body.time_bucket) || null));
    let place = body.birth_place === undefined ? own.birth_place : (safeString(body.birth_place) || null);
    let lat = body.birth_lat != null ? Number(body.birth_lat) : (body.birth_place === undefined ? own.birth_lat : null);
    let lng = body.birth_lng != null ? Number(body.birth_lng) : (body.birth_place === undefined ? own.birth_lng : null);
    let btz = typeof body.birth_timezone === "string" ? body.birth_timezone : (body.birth_place === undefined ? own.birth_timezone : null);
    if (place && (lat == null || lng == null)) {
      const resolved = await resolveBirthPlace(place);
      if (!resolved) throw new ActionError("birth_place_unresolved", "We couldn't find that place", 400);
      place = resolved.resolvedLabel ?? place;
      lat = resolved.lat;
      lng = resolved.lng;
      btz = resolved.timezone;
    }
    const userNak = safeString(body.janma_nakshatra) || null;
    const hasExact = Boolean(exact);
    const hasBucket = Boolean(bucket && bucket !== "unknown");
    const mode = hasExact ? "exact_time" : hasBucket && userNak ? "time_bucket_plus_nakshatra" : hasBucket ? "time_bucket" : userNak ? "nakshatra_only" : "unknown";
    const patch: Record<string, unknown> = {
      date_of_birth: dob,
      exact_birth_time: exact ?? "",
      time_bucket: bucket ?? "",
      birth_place: place ?? "",
      birth_timezone: btz ?? "",
      birth_input_mode: mode,
      janma_nakshatra: userNak ?? "",
      nakshatra_pada: "",
    };
    if (lat != null && lng != null) {
      patch.birth_lat = lat;
      patch.birth_lng = lng;
    }
    const norm = (v: Record<string, unknown>) => JSON.stringify([
      String(v.date_of_birth ?? ""),
      String(v.exact_birth_time ?? "").slice(0, 5),
      String(v.time_bucket ?? ""),
      String(v.birth_place ?? ""),
      v.birth_lat == null || v.birth_lat === "" ? "" : Number(v.birth_lat).toFixed(4),
      v.birth_lng == null || v.birth_lng === "" ? "" : Number(v.birth_lng).toFixed(4),
      mode.includes("nakshatra") || String(v.birth_input_mode ?? "").includes("nakshatra")
        ? String(v.janma_nakshatra ?? "").toLowerCase()
        : "",
    ]);
    const changed = norm({ ...patch, janma_nakshatra: userNak ?? "" }) !== norm(own as Record<string, unknown>);
    if (!changed) return { ok: true, changed: false, limits };
    const { error: applyErr } = await adminSupabase.rpc("birth_edit_apply", {
      p_birth_input_id: own.id,
      p_patch: patch,
      p_reason: withinTypo ? "typo_window" : "birth_edit",
    });
    if (applyErr) throw applyErr;
    // Re-derive the janma nakshatra from the new birth moment (same as chart_initialize).
    const fresh = await getBirthInput(adminSupabase, own.id, profile.id);
    const btzResolved = resolveBirthZone(fresh, profile.current_timezone ?? "Asia/Kolkata");
    const moonUtc = birthInstantUtc(fresh, btzResolved);
    const moonLon = moonUtc != null ? moonSiderealLongitudeDeg(moonUtc) : null;
    const meta = siderealMetaFromNameOrMoon(fresh.janma_nakshatra, fresh.nakshatra_pada, moonLon);
    if (meta && (!fresh.janma_nakshatra || moonLon != null)) {
      await adminSupabase.from("birth_inputs").update({
        janma_nakshatra: meta.name,
        nakshatra_pada: meta.pada,
        updated_at: new Date().toISOString(),
      }).eq("id", own.id);
    }
    // Old readings are replaced (Ask chats are kept); pending alerts are rebuilt with the new reading.
    const nowIso = new Date().toISOString();
    await adminSupabase.from("readings").update({ status: "superseded", updated_at: nowIso })
      .eq("birth_input_id", own.id).in("status", ["ready", "generating"]);
    await adminSupabase.from("notification_schedule").delete()
      .eq("birth_input_id", own.id).gt("scheduled_at", nowIso);
    await logAppEvent(adminSupabase, profile.id, "birth_edit", "info", "birth_details_edited", undefined, {
      reason: withinTypo ? "typo_window" : "birth_edit",
      used30: used30 + (withinTypo ? 0 : 1),
    });
    const locale = requestLocale(body, profile);
    const tz = profile.current_timezone ?? "Asia/Kolkata";
    const bi2 = await withBirthPlacePrecision(await getBirthInput(adminSupabase, own.id, profile.id));
    let progress: unknown = null;
    if (bi2 && readingPipeline() === "v2") {
      const r = await ensureV2Reading(adminSupabase, profile, bi2, locale, todayInTimezone(tz), { fromClient: true, retry: true });
      progress = r.pack ? { state: "ready" } : r.progress;
    } else if (bi2) {
      progress = await kickBirthPackGeneration(adminSupabase, profile, bi2, locale, todayInTimezone(tz));
    }
    return {
      ok: true,
      changed: true,
      birthInputId: own.id,
      progress,
      limits: { ...limits, used30: used30 + (withinTypo ? 0 : 1), used365: used365 + (withinTypo ? 0 : 1) },
    };
  }

  if (action === "chart_profile_delete") {
    const profile = requireProfile(prof, action);
    const chartProfileId = chartProfileIdFromBody(body);
    if (!chartProfileId) {
      throw new ActionError(
        "missing_chart_profile_id",
        "chart_profile_id is required",
        400,
      );
    }
    const existing = await getChartProfile(
      supabase,
      chartProfileId,
      profile.id,
    );
    const { error: chartDeleteError } = await supabase
      .from("chart_profiles")
      .delete()
      .eq("id", chartProfileId);
    if (chartDeleteError) throw chartDeleteError;
    await supabase
      .from("birth_inputs")
      .delete()
      .eq("id", existing.birth_input_id);
    return { deleted: true, id: chartProfileId };
  }

  if (action === "chart_generate") {
    const locale = requestLocale(body, profile);
    const tz = profile.current_timezone ?? "Asia/Kolkata";
    const dateStr = (body.date as string) ?? todayInTimezone(tz);
    const rawBi = await resolveBirthInputForRequest(supabase, profile.id, body);
    const bi = await ensureBirthPlacePrecision(supabase, rawBi);
    if (!bi) {
      throw new ActionError("birth_input_missing", "No birth input", 409);
    }
    const pack = await ensureBirthPack(adminSupabase, profile, bi, locale, dateStr);
    const packStatus = pack?.status ?? "generating";
    return {
      ok: pack != null,
      status: packStatus,
      locale,
      date: dateStr,
      birthInputId: bi.id,
      screensReady: pack
        ? getPackScreensReady(pack.content as BirthIntelligencePackContent)
        : [],
      provider: pack?.provider ?? null,
    };
  }

  if (action === "birth_pack_get") {
    const locale = requestLocale(body, profile);
    const tz = profile.current_timezone ?? "Asia/Kolkata";
    const dateStr = (body.date as string) ?? todayInTimezone(tz);
    const mayGenerate = body.may_generate === true;
    const rawBi = await resolveBirthInputForRequest(supabase, profile.id, body);
    // Read path stays side-effect free: precision is resolved in memory only.
    const bi = mayGenerate
      ? await ensureBirthPlacePrecision(supabase, rawBi)
      : await withBirthPlacePrecision(rawBi);
    if (!bi) {
      throw new ActionError("birth_input_missing", "No birth input", 409);
    }
    const subjectName = await resolveSubjectDisplayName(
      supabase,
      profile.id,
      profile.display_name,
      body,
    );
    let pack = await loadBirthPack(adminSupabase, profile, bi, locale, dateStr);
    // Another language of your own reading is written only when asked for (the app shows a
    // "Write it in <language>" button), not just because the UI language changed.
    if ((!pack || !isClientServablePack(pack)) && body.ensure === true && !mayGenerate && !chartProfileIdFromBody(body) && body.generate_locale !== true) {
      const other = await readyReadingLocales(adminSupabase, profile.id, bi.id, locale);
      if (other.length) {
        return { not_written: true, status: "not_written", locale, otherLocales: other, date: dateStr, birthInputId: bi.id, chart: generationChartFacts(bi, profile, dateStr, locale) };
      }
    }
    if ((!pack || !isClientServablePack(pack)) && body.ensure === true && !mayGenerate) {
      // Background generation for the client poll loop (partner/friend charts and any
      // reading that was never generated): never blocks the request.
      const progress = await kickBirthPackGeneration(adminSupabase, profile, bi, locale, dateStr, {
        fromClient: true,
        retry: body.retry === true,
      });
      if (progress.state === "ready") {
        pack = await loadBirthPack(adminSupabase, profile, bi, locale, dateStr);
      }
      if (!pack || !isClientServablePack(pack)) {
        const access = await getSubscriptionAccess(supabase, profile.id);
        return {
          generating: true,
          status: "generating",
          progress,
          date: dateStr,
          locale,
          displayName: subjectName,
          birthInputId: bi.id,
          // Chart facts are engine-only and instant: shown while the words are written.
          chart: generationChartFacts(bi, profile, dateStr, locale),
          access: buildAccessPayload(access),
        };
      }
    }
    // Friend/family chart packs written before the subject-name fix (or before a rename)
    // carry another person's name. Keep serving the old reading, regenerate in the
    // background, and tell the client to poll silently until the new one lands.
    let refreshing: PackProgress | null = null;
    if (
      pack && isClientServablePack(pack) && !isV2Pack(pack) && body.ensure === true && !mayGenerate &&
      chartProfileIdFromBody(body) && subjectName &&
      !String(pack.fact_signature ?? "").includes(`subject:${subjectName}`)
    ) {
      try {
        const progress = await kickBirthPackGeneration(adminSupabase, profile, bi, locale, dateStr);
        if (progress.state === "ready") {
          pack = await loadBirthPack(adminSupabase, profile, bi, locale, dateStr) ?? pack;
        } else {
          refreshing = progress;
        }
      } catch (e) {
        console.warn("[birth_pack_get] subject refresh kick failed", e);
      }
    }
    if ((!pack || !isClientServablePack(pack)) && mayGenerate) {
      pack = await ensureBirthPack(adminSupabase, profile, bi, locale, dateStr);
    }
    if (!pack) {
      throw new ActionError(
        "birth_pack_not_ready",
        "Your reading isn't ready yet",
        503,
      );
    }

    if (!isClientServablePack(pack)) {
      throw new ActionError(
        "birth_pack_not_ready",
        "Your reading isn't ready yet",
        503,
      );
    }

    const refInstant = parseDateAsUtcInstant(dateStr, tz);
    const { segments } = computeTimeline(bi, tz);
    const currentLords = segments.length ? vimshottariLordsAt(segments, refInstant) : null;
    const kernel = buildKernelForBirthInput(
      bi,
      profile,
      locale,
      refInstant,
      currentLords?.mdLord,
      currentLords?.adLord,
    );
    const phasePlans = buildPackPhasePlans(bi, profile, locale, refInstant, kernel);
    const packContent = pack.content as BirthIntelligencePackContent;
    // Coverage repair is applied to the response only; persistence happens on the
    // generation path (chart_initialize / ensureBirthPack), never on a read.
    // Legacy packs only: a reading-v2+ pack (fact_signature "v2:…") owns its Life timeline
    // (early years + full chapters + summaries). Re-mapping it onto the legacy 25-row window
    // dropped its first chapters, added a stray legacy row and renumbered sortOrder, so the
    // Life map arcs pointed at the wrong chapters (Jupiter chapters under "Rahu years").
    if (!packOwnsTimeline(pack) && repairPackTimelineCoverage(packContent, phasePlans, locale)) {
      pack.content = packContent;
    }

    const packStatus = pack.status ?? "ready";
    const screensReady = getPackScreensReady(
      pack.content as BirthIntelligencePackContent,
    );

    const access = await getSubscriptionAccess(supabase, profile.id);
    const maskedContent = applyAccessMask(
      pack.content as Record<string, unknown>,
      locale,
      access.tier,
    );
    const { buildPackCoverageMeta } = await import("./birth_intelligence_pack.ts");
    const packMeta = buildPackCoverageMeta(
      pack.content as BirthIntelligencePackContent,
      { status: packStatus },
    );
    if (maskedContent && typeof maskedContent === "object") {
      (maskedContent as Record<string, unknown>).pack_meta = packMeta;
    }

    return {
      date: dateStr,
      locale,
      displayName: subjectName,
      locationLabel: profile.current_city ?? "India",
      birthInputId: bi.id,
      packVersion: BIRTH_PACK_VERSION,
      // Lets the app drop a cached Today/pack the moment a regenerated reading lands.
      readingId: pack.id ?? null,
      readingVersion: pack.content_version ?? pack.id ?? null,
      ...(refreshing ? { refreshing } : {}),
      provider: pack.provider,
      model: pack.model,
      status: packStatus,
      screensReady,
      content: maskedContent,
      packMeta,
      access: buildAccessPayload(access),
      natalLuck: buildNatalLuck(
        luckMoonSign(bi, profile.current_timezone ?? "Asia/Kolkata", locale),
        locale,
      ),
    };
  }

  if (action === "notification_schedule_get") {
    const locale = requestLocale(body, profile);
    const tz = profile.current_timezone ?? "Asia/Kolkata";
    const dateStr = (body.date as string) ?? todayInTimezone(tz);
    const nowIso = new Date().toISOString();
    const untilIso = DateTime.fromISO(dateStr, { zone: tz }).plus({ days: 7 }).toUTC().toISO();
    const access = await getSubscriptionAccess(supabase, profile.id);
    const { data, error } = await supabase
      .from("notification_schedule")
      .select(
        "id, notification_key, notification_type, scheduled_at, title, body, deep_link, payload",
      )
      .eq("profile_id", profile.id)
      .eq("locale", locale)
      .gte("scheduled_at", nowIso)
      .lte("scheduled_at", untilIso)
      .order("scheduled_at", { ascending: true })
      .limit(32);
    if (error) throw error;
    const rows = (data ?? []).filter((row) =>
      notificationAllowed(
        access.tier,
        String(row.notification_type ?? ""),
      )
    );
    return { notifications: rows, locale, access: buildAccessPayload(access) };
  }

  // quick_proof_generate / validation_submit were removed with phase_runs,
  // phase_segments and validation_feedback; DEPRECATED_ACTIONS answers them with 410.

  if (action === "today_get") {
    const locale = requestLocale(body, profile);
    const tz = profile.current_timezone ?? "Asia/Kolkata";
    const dateStr = (body.date as string) ?? todayInTimezone(tz);

    const refInstant = parseDateAsUtcInstant(dateStr, tz);
    const lat = profile.current_lat == null ? NaN : Number(profile.current_lat);
    const lng = profile.current_lng == null ? NaN : Number(profile.current_lng);
    const locationVerified = Number.isFinite(lat) && Number.isFinite(lng);
    const sun = locationVerified ? sunriseSunset(refInstant, lat, lng) : null;
    const { good, caution } = sun
      ? dayWindows(sun, jsWeekday(dateStr, tz), tz)
      : { good: [], caution: [] };

    const rawBi = await resolveBirthInputForRequest(supabase, profile.id, body);
    const bi = await ensureBirthPlacePrecision(supabase, rawBi);
    const subjectName = await resolveSubjectDisplayName(
      supabase,
      profile.id,
      profile.display_name,
      body,
    );
    const moonSign = moonRashiAt(refInstant);
    const moonNak = moonNakshatraAt(refInstant);
    const rashiInfo = rashiDisplay(moonSign.key, locale);
    const natalMoon = bi ? birthMoonDetails(bi, tz, locale) : null;
    const birthSun = birthSunDetails(bi, tz, locale);

    let engineMode = "general_panchanga";
    if (bi) {
      const { data: chart } = await supabase
        .from("chart_runs")
        .select("engine_mode")
        .eq("birth_input_id", bi.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      engineMode = (chart?.engine_mode as string) ??
        resolveEngineMode(bi);
    }

    let mdLordFact = "";
    let adLordFact = "";

    if (bi) {
      const { segments } = computeTimeline(bi, tz);
      if (segments.length) {
        const lords = vimshottariLordsAt(segments, refInstant);
        if (lords) {
          mdLordFact = lords.mdLord;
          adLordFact = lords.adLord;
        }
      }
    }

    const kernel = buildKernelForBirthInput(
      bi,
      profile,
      locale,
      refInstant,
      mdLordFact,
      adLordFact,
    );
    const planner = buildTodayPlan(mdLordFact, adLordFact, locale, kernel, "today");
    const factSignature = buildFactSignature([
      profile.id,
      bi?.id,
      dateStr,
      locale,
      KERNEL_VERSION,
      engineMode,
      rashiInfo.key,
      natalMoon?.sign.key,
      birthSun?.key,
      mdLordFact,
      adLordFact,
      planner.activeDomains.join(","),
      planner.pressureThemes.join(","),
      planner.personalSignals.join(","),
      planner.domainLenses.join(","),
    ]);
    let betterFor = planner.actionBias.slice(0, 2);
    let beCareful = planner.cautionBias.slice(0, 2);
    let oneLine = planner.oneLineSeed;
    let shareHook = planner.shareHook;
    let currentLifePeriod: { label: string; summary: string } | undefined;

    const pastFeedback = await getValidationFeedback(supabase, profile.id);
    const lifeChapter = lifeChapterInfo(kernel, locale);
    const pack = await loadBirthPack(adminSupabase, profile, bi, locale, dateStr);
    const packCard = packTodayCard(pack, dateStr);
    let provenance = pack
      ? buildProvenance({
        promptVersion: BIRTH_PACK_VERSION,
        provider: pack.provider,
        model: pack.model,
        source: pack.provider === "deterministic" ? "fallback" : "llm",
        factSignature: pack.fact_signature,
      })
      : null;

    if (packCard) {
      betterFor = asArray<string>(packCard.better_for).map((s) => String(s).trim()).filter(Boolean)
        .slice(0, 4);
      beCareful = asArray<string>(packCard.be_careful).map((s) => String(s).trim()).filter(Boolean)
        .slice(0, 3);
      oneLine = safeString(packCard.one_line) || oneLine;
      shareHook = safeString(packCard.share_hook) || shareHook;
      if (safeString(packCard.title) && safeString(packCard.body)) {
        currentLifePeriod = {
          label: safeString(packCard.title),
          summary: safeString(packCard.body),
        };
      }
    } else {
      provenance = buildProvenance({
        promptVersion: CONTENT_PROMPT_VERSION,
        provider: "deterministic",
        model: "none",
        source: "fallback",
        factSignature,
      });
    }

    const panchanga = locationVerified
      ? evaluateDay({
          date: dateStr, zone: tz, latitude: lat, longitude: lng,
          purpose: "today_general",
          natalNakshatra: natalMoon?.nakshatra ?? bi?.janma_nakshatra ?? null,
          natalRashi: natalMoon?.sign.key ?? null,
        })
      : null;

    // Same verdict the Calendar tab shows for this date, so Today and Calendar never disagree.
    const calendar = bi ? calendarDayForBirth(bi as unknown as BioLite, profile, dateStr) : null;
    const moonDates = bi ? moonDatesForBirth(bi as unknown as BioLite, profile, dateStr) : null;
    const birthStarToday = Boolean(
      natalMoon?.nakshatra && panchanga?.nakshatra?.value && natalMoon.nakshatra === panchanga.nakshatra.value,
    );

    const result = {
      cacheVersion: NARRATIVE_CACHE_VERSION,
      locationVerified,
      panchanga,
      calendar,
      moonDates,
      birthStarToday,
      readingId: pack?.id ?? null,
      readingVersion: pack?.content_version ?? pack?.id ?? null,
      locale,
      displayName: subjectName,
      date: dateStr,
      locationLabel: profile.current_city ?? "India reference",
      engineMode,
      birthInputId: bi?.id ?? null,
      moonSign: rashiInfo,
      moonNakshatra: moonNak.name,
      birthMoonSign: natalMoon?.sign ?? null,
      birthMoonNakshatra: natalMoon?.nakshatra ?? null,
      sunSign: birthSun ?? null,
      lifeChapter,
      oneLine,
      shareHook,
      betterFor,
      beCarefulWith: beCareful,
      goodWindows: decorateWindows(
        good.map((w) => ({ start: w.start, end: w.end, label: w.label })),
        asArray<PackTimingWindowCopy>(packCard?.good_window_notes),
        "good",
        locale,
      ),
      cautionWindows: decorateWindows(
        caution.map((w) => ({ start: w.start, end: w.end, label: w.label })),
        asArray<PackTimingWindowCopy>(packCard?.caution_window_notes),
        "caution",
        locale,
      ),
      currentLifePeriod,
      mahadashaLord: mdLordFact,
      antardashaLord: adLordFact,
      personalSignals: planner.personalSignals,
      domainLenses: planner.domainLenses,
      planner,
      provenance: provenance!,
      natalLuck: buildNatalLuck(natalMoon?.sign ?? luckMoonSign(bi, tz, locale), locale),
      panchang: locationVerified
        ? fullPanchang({
          date: dateStr, zone: tz, latitude: lat, longitude: lng,
          natalNakshatra: natalMoon?.nakshatra ?? bi?.janma_nakshatra ?? null,
          natalRashi: natalMoon?.sign.key ?? null,
        })
        : null,
    };

    return result;
  }

  if (action === "forecast_get") {
    const rawBi = await resolveBirthInputForRequest(supabase, profile.id, body);
    const bi = rawBi ? await ensureBirthPlacePrecision(supabase, rawBi) : null;
    if (!bi) throw new ActionError("birth_missing", "Add your birth details first", 400);
    const c = chartForBio(bi);
    return buildForecast(c, Date.now(), {
      zone: profile.current_timezone ?? "Asia/Kolkata",
      latitude: Number(profile.current_lat ?? bi.birth_lat ?? 17.385),
      longitude: Number(profile.current_lng ?? bi.birth_lng ?? 78.4867),
    });
  }

  if (action === "weekly_get" || action === "monthly_get") {
    const locale = requestLocale(body, profile);
    const tz = profile.current_timezone ?? "Asia/Kolkata";
    const dateStr = (body.date as string) ?? todayInTimezone(tz);
    const scope = action === "weekly_get" ? "weekly" : "monthly";

    const refInstant = parseDateAsUtcInstant(dateStr, tz);

    const rawBi = await getLatestBirthInput(supabase, profile.id);
    const bi = await ensureBirthPlacePrecision(supabase, rawBi);
    const moonSign = moonRashiAt(refInstant);
    const rashiInfo = rashiDisplay(moonSign.key, locale);
    const natalMoon = birthMoonDetails(bi, tz, locale);
    const birthSun = birthSunDetails(bi, tz, locale);

    let mdLord = "";
    let adLord = "";
    let rhythm_title = scope === "weekly"
      ? locale === "te" ? "ఈ వారం రిథమ్" : locale === "hi" ? "इस हफ्ते की लय" : "Weekly Rhythm"
      : locale === "te"
      ? "ఈ నెల ఫోకస్"
      : locale === "hi"
      ? "इस महीने का स्वर"
      : "Monthly Outlook";
    let rhythm_body = locale === "te"
      ? "ఈ టైమ్ స్టడీ ప్రోగ్రెస్ వైపు వెళ్తున్నట్టు ఉంది."
      : locale === "hi"
      ? "यह दौर स्थिर प्रगति की ओर जाता हुआ दिखता है।"
      : "This stretch looks set for slow, steady progress.";
    let betterFor = scope === "weekly"
      ? (locale === "te"
        ? ["పని ప్లాన్", "డబ్బు లెక్కలు", "ఫ్యామిలీ పనులు పూర్తి చేయడం"]
        : locale === "hi"
        ? ["काम की योजना", "पैसे में अनुशासन", "परिवार में निरंतरता"]
        : ["Work planning", "Money discipline", "Family follow-through"])
      : (locale === "te"
        ? ["లాంగ్-టర్మ్ ప్లాన్", "డబ్బులో బ్యాలెన్స్", "రిలేషన్‌లో స్టెబిలిటీ"]
        : locale === "hi"
        ? ["लंबी योजना", "पैसे का संतुलन", "रिश्तों में स्थिरता"]
        : ["Long-term planning", "Money balance", "Relationship steadiness"]);
    let beCarefulWith = scope === "weekly"
      ? (locale === "te"
        ? ["ఆవేశంతో రియాక్ట్ అవ్వడం", "ఎక్కువ ప్రామిస్‌లు"]
        : locale === "hi"
        ? ["आवेग वाली प्रतिक्रिया", "ज्यादा वादे"]
        : ["Impulsive reactions", "Overpromising"])
      : (locale === "te"
        ? ["ఎనర్జీ తినేసే బాధ్యతలు", "ఈగో గొడవలు"]
        : locale === "hi"
        ? ["ऊर्जा खींचने वाली जिम्मेदारियां", "अहम टकराव"]
        : ["Draining commitments", "Ego clashes"]);

    if (bi) {
      const { segments } = computeTimeline(bi, tz);
      if (segments.length) {
        const lords = vimshottariLordsAt(segments, refInstant);
        if (lords) {
          mdLord = lords.mdLord;
          adLord = lords.adLord;
        }
      }
    }

    const kernel = buildKernelForBirthInput(
      bi,
      profile,
      locale,
      refInstant,
      mdLord,
      adLord,
    );
    const planner = buildRangePlan(scope, mdLord, adLord, locale, kernel);
    betterFor = planner.activeDomains.slice(0, 3);
    beCarefulWith = planner.pressureThemes.slice(0, 2);
    let shareHook = planner.shareHook;
    const factSignature = buildFactSignature([
      profile.id,
      bi?.id,
      dateStr,
      locale,
      KERNEL_VERSION,
      scope,
      rashiInfo.key,
      natalMoon?.sign.key,
      birthSun?.key,
      mdLord,
      adLord,
      betterFor.join(","),
      beCarefulWith.join(","),
      planner.personalSignals.join(","),
      planner.domainLenses.join(","),
    ]);
    const cached = await getCachedNarrative(
      supabase,
      profile.id,
      dateStr,
      scope,
      locale,
    );
    if (
      narrativeCacheOk(
        cached,
        bi?.id ?? null,
        factSignature,
        CONTENT_PROMPT_VERSION,
      )
    ) {
      return cached;
    }

    const pastFeedback = await getValidationFeedback(supabase, profile.id);
    const lifeChapter = lifeChapterInfo(kernel, locale);
    const pack = await ensureBirthPack(adminSupabase, profile, bi, locale, dateStr);
    const packCard = packRangeCard(pack, scope, dateStr, tz);
    let provenance = pack
      ? buildProvenance({
        promptVersion: BIRTH_PACK_VERSION,
        provider: pack.provider,
        model: pack.model,
        source: pack.provider === "deterministic" ? "fallback" : "llm",
        factSignature: pack.fact_signature,
      })
      : null;

    if (packCard) {
      rhythm_title = safeString(packCard.title) || rhythm_title;
      rhythm_body = safeString(packCard.body) || rhythm_body;
      shareHook = safeString(packCard.share_hook) || shareHook;
      const packBetter = asArray<string>(packCard.better_for).map((s) => String(s).trim())
        .filter(Boolean);
      const packCareful = asArray<string>(packCard.be_careful).map((s) => String(s).trim())
        .filter(Boolean);
      if (packBetter.length > 0) betterFor = packBetter;
      if (packCareful.length > 0) beCarefulWith = packCareful;
    } else {
      const narrative = await generateNarrativeCopy(locale, scope, {
        date: dateStr,
        age: bi ? calculateAge(bi.date_of_birth) : undefined,
        moon_rashi: rashiInfo.label,
        birth_moon_sign: natalMoon?.sign.label,
        mahadasha_lord: mdLord || undefined,
        antardasha_lord: adLord || undefined,
        explanation_mode: profile.explanation_mode,
        planner,
        personalization_kernel: kernel,
        life_chapter: lifeChapter,
        screen_intent: planner.screenIntent,
        domain_lenses: planner.domainLenses,
        past_feedback: pastFeedback.length ? pastFeedback : undefined,
      }, { supabase, profileId: profile.id });

      if (narrative) {
        rhythm_title = narrative.title;
        rhythm_body = narrative.body;
        if (narrative.shareHook?.trim()) shareHook = narrative.shareHook.trim();
        if (narrative.betterFor.length > 0) betterFor = narrative.betterFor;
        if (narrative.beCareful.length > 0) beCarefulWith = narrative.beCareful;
      }

      provenance = narrative
        ? buildProvenance({
          promptVersion: narrative.promptVersion,
          provider: narrative.provider,
          model: narrative.model,
          source: "llm",
          factSignature,
        })
        : buildProvenance({
          promptVersion: CONTENT_PROMPT_VERSION,
          provider: "deterministic",
          model: "none",
          source: "fallback",
          factSignature,
        });
    }

    const result = {
      cacheVersion: NARRATIVE_CACHE_VERSION,
      locale,
      birthInputId: bi?.id ?? null,
      date: dateStr,
      locationLabel: profile.current_city || "Current Location",
      displayName: await resolveSubjectDisplayName(supabase, profile.id, profile.display_name, body),
      moonSign: rashiInfo,
      birthMoonSign: natalMoon?.sign ?? null,
      birthMoonNakshatra: natalMoon?.nakshatra ?? null,
      sunSign: birthSun ?? null,
      lifeChapter,
      shareHook,
      currentLifePeriod: {
        label: rhythm_title,
        summary: rhythm_body,
      },
      betterFor,
      beCarefulWith,
      goodWindows: [],
      cautionWindows: [],
      mahadashaLord: mdLord,
      antardashaLord: adLord,
      personalSignals: planner.personalSignals,
      domainLenses: planner.domainLenses,
      planner,
      provenance: provenance!,
    };

    await saveNarrativeCache(supabase, profile.id, dateStr, locale, scope, result);

    return result;
  }

  if (action === "chat_session_list") {
    const { data, error } = await supabase
      .from("chat_sessions")
      .select("id, title, updated_at, language_code, birth_input_id, chart_scope, chart_label")
      .eq("profile_id", profile.id)
      .order("updated_at", { ascending: false })
      .limit(40);
    if (error) throw error;
    return {
      sessions: (data ?? []).map((row) => ({
        id: row.id,
        title: row.title ?? "Chat",
        updatedAt: row.updated_at,
        languageCode: row.language_code,
        birthInputId: row.birth_input_id ?? null,
        chartScope: (row as { chart_scope?: string | null }).chart_scope ?? "self",
        chartLabel: (row as { chart_label?: string | null }).chart_label ?? null,
      })),
    };
  }

  if (action === "chat_session_load" || action === "chat_session_get") {
    const sessionId = String(body.session_id ?? "").trim();
    if (!sessionId) {
      throw new ActionError("missing_session_id", "session_id required", 400);
    }
    const { data: session, error: sessionError } = await supabase
      .from("chat_sessions")
      .select("id, title, birth_input_id, chart_scope, chart_label, language_code")
      .eq("id", sessionId)
      .eq("profile_id", profile.id)
      .maybeSingle();
    if (sessionError) throw sessionError;
    if (!session) {
      throw new ActionError("chat_session_not_found", "Chat session not found", 404);
    }
    const { data: messages, error: msgError } = await supabase
      .from("chat_messages")
      .select("id, role, content, payload, created_at")
      .eq("session_id", sessionId)
      .eq("profile_id", profile.id)
      .order("created_at", { ascending: true })
      .limit(100);
    if (msgError) throw msgError;
    return {
      sessionId: session.id,
      title: session.title,
      birthInputId: session.birth_input_id ?? null,
      chartScope: (session as { chart_scope?: string | null }).chart_scope ?? "self",
      chartLabel: (session as { chart_label?: string | null }).chart_label ?? null,
      messages: (messages ?? []).map((m) => {
        const p = (m.payload && typeof m.payload === "object" ? m.payload : {}) as Record<string, unknown>;
        return {
          id: m.id,
          role: m.role,
          text: m.content,
          createdAt: m.created_at,
          blocks: (p.blocks as AskBlocks | undefined) ?? null,
        };
      }),
    };
  }

  if (action === "chat_session_delete") {
    const sessionId = String(body.session_id ?? "").trim();
    if (!sessionId) {
      throw new ActionError("missing_session_id", "session_id required", 400);
    }
    const { error: msgDelErr } = await supabase
      .from("chat_messages")
      .delete()
      .eq("session_id", sessionId)
      .eq("profile_id", profile.id);
    if (msgDelErr) throw msgDelErr;
    const { error: sessDelErr } = await supabase
      .from("chat_sessions")
      .delete()
      .eq("id", sessionId)
      .eq("profile_id", profile.id);
    if (sessDelErr) throw sessDelErr;
    return { deleted: true, sessionId };
  }

  if (action === "chat_session_clear") {
    const { error: msgDelErr } = await supabase
      .from("chat_messages")
      .delete()
      .eq("profile_id", profile.id);
    if (msgDelErr) throw msgDelErr;
    const { error: sessDelErr } = await supabase
      .from("chat_sessions")
      .delete()
      .eq("profile_id", profile.id);
    if (sessDelErr) throw sessDelErr;
    return { cleared: true };
  }

  if (action === "ask") {
    const {
      locale, question, targetDate, access, askQuotaResult, askQuota, bi, scope, sessionId,
      good, caution, goodWindows, cautionWindows, currentLord, currentSubLord, pack, history,
    } = await prepareAsk(supabase, adminSupabase, profile, body);

    let copy = resolveAskFromPack(
      pack?.content,
      question,
      locale,
      goodWindows,
      cautionWindows,
    );
    // Same fallback as ask_stream: answer the question asked from the verdict, dates and chapter.
    try {
      const subjectA = scope.isFriend && bi ? await chartSubjectName(adminSupabase, profile, bi) : null;
      const groundedA = groundedFallback(question, locale as AskLocale, liveFacts(profile, bi, locale, targetDate, subjectA), targetDate, liveReadingCopy(pack, targetDate));
      if (groundedA) copy = { ...copy, direct_answer: groundedA };
    } catch { /* keep the pack template */ }
    // Real AI answer grounded in the reading + live windows; the template above is the
    // fallback when the model is unavailable (quota is refunded then).
    let askLlm: Record<string, unknown> | null = null;
    let askBusy = false;
    let askCacheKey: string | null = null;
    if (askLlmEnabled() && pack) {
      askCacheKey = await sha256Hex([bi?.id ?? "none", locale, targetDate, normalizeQuestion(question)].join("|"));
      const cached = await findCachedAsk(adminSupabase, profile.id, askCacheKey);
      if (cached) {
        copy = cached.answer;
        askLlm = { ...cached.meta, cached: true };
        await releaseQuota(adminSupabase, profile.id, "ask", askQuotaResult.key);
      } else {
        try {
          const ctx = buildAskContext(pack, locale, targetDate, good, caution, bi, profile, scope.isFriend ? (await chartSubjectName(adminSupabase, profile, bi!)) : null);
          const r = await askWithLlm(question, ctx, history);
          copy = composeAskCopy(r.answer, copy, good, caution, locale);
          const cost = await logLlmCall(adminSupabase, {
            job_id: null, profile_id: profile.id, purpose: "ask", model: r.model, response_id: r.resp.id,
            locale, status: "completed", usage: r.resp.usage, latency_ms: r.latencyMs, meta: { topic: r.answer.topic },
          });
          askLlm = {
            model: r.model,
            response_id: r.resp.id,
            topic: r.answer.topic,
            suggested_date: r.answer.suggested_date || null,
            cost_usd: cost,
            latency_ms: r.latencyMs,
          };
        } catch (e) {
          const em = errorMessage(e);
          askBusy = isQuotaCap(em) || isTransientLlmError(em);
          await logLlmCall(adminSupabase, {
            job_id: null, profile_id: profile.id, purpose: "ask", model: readingModel(), locale,
            status: "error", error: errorMessage(e).slice(0, 300),
          }).catch(() => 0);
          await releaseQuota(adminSupabase, profile.id, "ask", askQuotaResult.key);
          askQuota.remaining = askQuota.remaining == null ? null : askQuota.remaining + 1;
        }
      }
    }
    const hadPackAnswer = Boolean(
      pack?.content &&
        (normalizeAskTemplates(pack.content, locale).length > 0 ||
          safeString(pack.content.ask_knowledge?.compact_summary) ||
          safeString((pack.content.ask_knowledge as Record<string, unknown> | undefined)?.body)),
    );
    const provenance = askLlm && pack
      ? buildProvenance({
        promptVersion: ASK_V2_PROMPT_VERSION,
        provider: providerOf(String(askLlm.model ?? readingModel())),
        model: String(askLlm.model ?? readingModel()),
        source: "llm",
        factSignature: askCacheKey ?? "",
      })
      : hadPackAnswer && pack
      ? buildProvenance({
        promptVersion: BIRTH_PACK_VERSION,
        provider: pack.provider,
        model: pack.model,
        source: "deterministic",
        factSignature: pack.fact_signature,
      })
      : buildProvenance({
        promptVersion: ASK_PROMPT_VERSION,
        provider: "cached_pack",
        model: "none",
        source: "deterministic",
        factSignature: buildFactSignature([
          profile.id,
          bi?.id,
          sessionId,
          locale,
          question,
          currentLord,
          currentSubLord,
          JSON.stringify(goodWindows),
          JSON.stringify(cautionWindows),
        ]),
      });

    const assistantPayload = {
      answer: copy,
      provenance,
      ...(askCacheKey ? { cache_key: askCacheKey } : {}),
      ...(askLlm ? { llm: askLlm } : {}),
      context: {
        goodWindows,
        cautionWindows,
        currentLord,
        currentSubLord,
        engineMode: bi ? resolveEngineMode(bi) : "general_panchanga",
      },
    };
    const { data: savedAnswer, error: answerError } = await supabase
      .from("chat_messages")
      .insert({
        session_id: sessionId,
        profile_id: profile.id,
        role: "assistant",
        content: copy.direct_answer,
        payload: assistantPayload,
      })
      .select("id")
      .single();
    if (answerError) throw answerError;

    await supabase.from("chat_sessions").update({
      updated_at: new Date().toISOString(),
      language_code: locale,
    }).eq("id", sessionId).eq("profile_id", profile.id);

    return {
      sessionId,
      birthInputId: scope.birthInputId,
      answerId: savedAnswer.id,
      directAnswer: copy.direct_answer,
      bestTime: copy.best_time,
      cautionTime: copy.caution_time,
      betterOption: copy.better_option,
      simpleWhy: copy.simple_why,
      actionLine: copy.action_line,
      shareHook: copy.share_hook,
      goodWindows,
      cautionWindows,
      provenance,
      suggestedDate: askLlm?.suggested_date ?? null,
      aiAnswer: Boolean(askLlm),
      // The model was busy/rate-limited: the app shows the quick answer plus a "try again" nudge.
      ...(askBusy ? { llmBusy: true, retryAfterS: 30 } : {}),
      locale,
      askAccess: {
        planCode: askQuota.planCode,
        freeRemainingToday: askQuota.remaining,
        isPlus: access.isPlus,
        isPro: access.isPro,
      },
      access: buildAccessPayload(access),
    };
  }

  if (action === "purpose_check" || action === "purpose_compare") {
    const locale = requestLocale(body, profile);
    const access = await getSubscriptionAccess(supabase, profile.id);
    const purposeType = String(body.purpose_type ?? "").trim();
    if (!purposeType || !Object.hasOwn(purposeRules, purposeType)) {
      throw new ActionError("invalid_purpose_type", "Choose a supported activity", 400);
    }
    const tz = profile.current_timezone ?? "Asia/Kolkata";
    const targetDate = String(body.target_date ?? todayInTimezone(tz));
    const local = DateTime.fromISO(targetDate, { zone: tz });
    if (!local.isValid || local.toISODate() !== targetDate) {
      throw new ActionError("invalid_target_date", "Choose a valid date", 400);
    }
    const lat = profile.current_lat == null ? NaN : Number(profile.current_lat);
    const lng = profile.current_lng == null ? NaN : Number(profile.current_lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new ActionError("location_required",
        "Pick and save your current city in Settings so we can work out local times.", 422);
    }
    const bi = await resolveBirthInputForRequest(supabase, profile.id, body);
    const natal = birthMoonDetails(bi, tz, locale);
    const compare = action === "purpose_compare";
    const length = compare
      ? Math.min(30, Math.max(1, Number(body.days) || 7))
      : 1;
    // Free: 3 distinct checks and 3 Find-a-date searches per IST day; re-opening the same
    // check (same activity, date and chart) never counts twice.
    const timingQuota = await consumeQuota(
      adminSupabase,
      profile.id,
      compare ? "timing_find" : "timing_check",
      access.isPro,
      [purposeType, targetDate, bi?.id ?? "self", compare ? String(length) : ""].join(":"),
    );
    if (!timingQuota.allowed) {
      throw new ActionError(
        "timing_limit_reached",
        compare
          ? "Free includes 3 Find-a-date searches a day. Pro is unlimited."
          : "Free includes 3 timing checks a day. Pro is unlimited.",
        429,
      );
    }
    const evaluations = Array.from({ length }, (_, i) =>
      evaluateDay({
        date: local.plus({ days: i }).toISODate()!,
        zone: tz, latitude: lat, longitude: lng, purpose: purposeType,
        natalNakshatra: natal?.nakshatra ?? bi?.janma_nakshatra ?? null,
        natalRashi: natal?.sign.key ?? null,
      })
    );
    const sorted = [...evaluations].sort((a, b) =>
      b.rank - a.rank ||
      b.best_windows.length - a.best_windows.length ||
      a.date.localeCompare(b.date)
    );
    const selected = compare ? sorted[0]! : evaluations[0]!;
    const status = selected.status;
    const TC = TIMING_COPY[locale] ?? TIMING_COPY.en;
    const headline = TC.headline[status] ?? TC.headline.partly_matched;
    const summary = `${TC.summaryIntro} ${selected.tithi.value}; ${selected.nakshatra.value}; ${selected.yoga.value}.`;
    const lords = bi ? computeTimeline(bi, tz) : null;
    const at = zonedNoonJsDate(selected.date, tz);
    const period = lords?.segments.length
      ? vimshottariLordsAt(lords.segments, at)
      : null;
    const kernel = buildKernelForBirthInput(
      bi, profile, locale, at, period?.mdLord ?? "", period?.adLord ?? "",
    );
    const plan = buildPurposePlan(
      purposeType, status, 0, period?.mdLord ?? "", period?.adLord ?? "", locale, kernel,
    );
    const candidates = compare ? sorted.slice(0, 5) : [];
    const better_options = candidates.slice(1).map(e=>({
      label:e.date,
      detail:[...e.support,...e.caution].slice(0,2).map((l) => localizeTimingLine(l, locale)).join("; ") ||
        TC.generalFactors,
    }));
    return {
      id:crypto.randomUUID(),status,headline,summary,
      action_line: TC.actionLine,
      timing_note: selected.limitations.map((l) => localizeTimingLine(l, locale)).join(" "),
      shareHook: plan.shareHook,
      best_windows:selected.best_windows,
      caution_windows:selected.caution_windows,
      better_options,
      domainLenses:plan.domainLenses,
      personalSignals:plan.personalSignals,
      factors:[
        selected.tithi, selected.nakshatra, selected.yoga,
        selected.karana, selected.vara,
        ...(selected.tarabala ? [selected.tarabala] : []),
        ...(selected.chandrabala ? [selected.chandrabala] : []),
      ],
      supportingFactors:selected.support.map((l) => localizeTimingLine(l, locale)),
      cautionFactors:selected.caution.map((l) => localizeTimingLine(l, locale)),
      limitations:selected.limitations.map((l) => localizeTimingLine(l, locale)),
      targetDate:selected.date, timezone:tz,
      locationLabel:profile.current_city ?? TC.selectedCity,
      method:selected.method,
      candidateDates:candidates.map(e=>({
        date:e.date,status:e.status,
        tithi:e.tithi.value,nakshatra:e.nakshatra.value,
        support:e.support,caution:e.caution,rank:e.rank,
        best_windows:e.best_windows.slice(0,2),
        limitations:e.limitations,
      })),
      provenance:buildProvenance({
        promptVersion:"panchanga-v1",provider:"deterministic",model:"none",
        source:"fallback",factSignature:buildFactSignature([
          profile.id,bi?.id,purposeType,selected.date,tz,lat.toString(),lng.toString(),selected.method
        ]),
      }),
      locale,access:buildAccessPayload(access),
    };
  }

  if (action === "referral_attribution") {
    const profile = requireProfile(prof, action);
    const referrerId = String(body.referrer_profile_id ?? "").trim();
    if (!referrerId || referrerId === profile.id) {
      return { ok: true, skipped: true };
    }
    const { data: row } = await supabase
      .from("profiles")
      .select("referred_by_profile_id")
      .eq("id", profile.id)
      .maybeSingle();
    if (row?.referred_by_profile_id) {
      return { ok: true, already_set: true };
    }
    const { error } = await adminSupabase
      .from("profiles")
      .update({
        referred_by_profile_id: referrerId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", profile.id);
    if (error) throw error;
    await logAppEvent(
      adminSupabase,
      profile.id,
      "referral",
      "info",
      "referral_attributed",
      undefined,
      { referrer_profile_id: referrerId },
    );
    return { ok: true };
  }

  if (action === "share_card_generate") {
    // Older Android binaries called this action before showing their confirmation.
    // Do not create a public row. Return a local-only preview with a generic invitation;
    // updated Android and PWA use the explicit-consent /api/share endpoint instead.
    const profile = requireProfile(prof, action);
    const locale = requestLocale(body, profile);
    const sourceType = String(body.source_type ?? "").trim();
    if (!sourceType) throw new ActionError("missing_source_type", "source_type required", 400);
    if (sourceType === "ask_answer" || body.chart_profile_id) {
      throw new ActionError("upgrade_to_share", "Update Muhūrta to share private readings safely.", 409);
    }
    const payloadRaw = body.payload;
    if (payloadRaw == null || typeof payloadRaw !== "object" || Array.isArray(payloadRaw)) {
      throw new ActionError("invalid_share_payload", "payload must be an object", 400);
    }
    const sourceId = body.source_id == null ? null : String(body.source_id);
    const previewId = crypto.randomUUID();
    const built = buildShareCard(previewId, locale, sourceType, payloadRaw as Record<string, unknown>);
    const previewText = [built.shareTitle, built.shareBody, built.shareContext].join(" ").normalize("NFKC");
    // Legacy callers have no server-backed approved preview, so reject obvious sensitive
    // strings rather than trying to infer redactions. No raw payload is persisted.
    const privateText = /[\w.+-]+@[\w.-]+\.[a-z]{2,}|https?:\/\/|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|(?:\d[ .()+-]?){10}|date of birth|birth date|birth time|birthplace|born on|born at|aadhaar|bank account|phone number|పుట్టిన\s*(తేదీ|తేది|సమయం|చోటు|ఊరు)|జన్మ\s*(తేదీ|సమయం)|जन्म\s*(तिथि|तारीख|समय|स्थान)/iu;
    const ownerName = String(profile.display_name ?? "").trim().split(/\s+/)[0] ?? "";
    if (privateText.test(previewText) || (ownerName.length >= 3 && previewText.toLocaleLowerCase().includes(ownerName.toLocaleLowerCase()))) {
      throw new ActionError("upgrade_to_share", "Update Muhūrta to share private readings safely.", 409);
    }
    const deepLink = "https://muhurtha-app.vercel.app/welcome?src=legacy_share";
    const invite = locale === "te" ? "మీ రీడింగ్ కూడా చూడండి" : locale === "hi" ? "अपनी रीडिंग देखें" : "Explore your own reading";
    return {
      id: previewId, sourceType, sourceId,
      shareTitle: built.shareTitle.slice(0, 110),
      shareBody: built.shareBody.slice(0, 360),
      shareContext: built.shareContext.slice(0, 100),
      shareText: `${invite}\n${deepLink}`,
      deepLink, brandVariant: built.brandVariant, locale, localOnly: true,
    };
  }

  if (action === "journey_get") {
    const locale = requestLocale(body, profile);
    const cacheDate = todayInTimezone(profile.current_timezone ?? "Asia/Kolkata");
    const rawBi = await getLatestBirthInput(supabase, profile.id);
    const bi = await ensureBirthPlacePrecision(supabase, rawBi);
    if (!bi) return { phases: [] };
    const { segments, nk } = computeTimeline(
      bi,
      profile.current_timezone ?? "Asia/Kolkata",
    );
    if (nk === null || !segments.length) return { phases: [] };
    const now = new Date();
    const ads = allAntardashasFromMahadashas(segments);
    const clipped = recentAntardashasClipped(ads, now, JOURNEY_LOOKBACK_YEARS);
    if (!clipped.length) return { phases: [] };
    const currentLords = vimshottariLordsAt(segments, now);
    const kernel = buildKernelForBirthInput(
      bi,
      profile,
      locale,
      now,
      currentLords?.mdLord,
      currentLords?.adLord,
    );
    const plans = clipped.map((seg, idx) => {
      const fallback = antardashaFallbackCopy(
        seg.mdLord,
        seg.adLord,
        seg.start,
        seg.end,
        idx,
        locale,
      );
      return buildPhasePlan(seg, idx, locale, {
        now,
        previous: idx > 0 ? clipped[idx - 1] ?? null : null,
        confidenceLabel: resolveEngineMode(bi) === "full_chart" ? "high" : "medium",
        periodLabel: plainPeriodLabel(seg.start, seg.end),
        fallbackTitle: fallback.title,
        fallbackSentences: fallback.sentences,
        kernel,
      });
    });
    const factSignature = buildFactSignature([
      profile.id,
      bi.id,
      locale,
      KERNEL_VERSION,
      plans.map((p) => `${p.mahadashaLord}-${p.antardashaLord}-${p.phasePulse}`).join(";"),
      plans.map((p) => p.kernelSignals?.join(",") ?? "").join(";"),
      kernel?.period.line,
    ]);
    const cached = await getCachedNarrative(
      supabase,
      profile.id,
      cacheDate,
      "journey",
      locale,
    );
    if (
      narrativeCacheOk(
        cached,
        bi.id,
        factSignature,
        "journey:" + PLANNER_VERSION,
      )
    ) {
      return cached;
    }

    const pack = await ensureBirthPack(adminSupabase, profile, bi, locale, cacheDate);
    const packPhases = asArray<PackJourneyPhase>(pack?.content.journey_phases);
    if (pack && packPhases.length) {
      const phases = packPhases.map((phase, idx) => ({
        sortOrder: Number.isFinite(Number(phase.sortOrder)) ? Number(phase.sortOrder) : idx,
        periodLabel: safeString(phase.periodLabel) || plans[idx]?.periodLabel || "",
        mahadashaLord: safeString(phase.mahadashaLord) || plans[idx]?.mahadashaLord || "",
        antardashaLord: safeString(phase.antardashaLord) || plans[idx]?.antardashaLord || "",
        focusAreas: asArray<string>(phase.focusAreas).map((s) => String(s).trim()).filter(Boolean),
        tone: asArray<string>(phase.tone).map((s) => String(s).trim()).filter(Boolean),
        pressureThemes: asArray<string>(phase.pressureThemes).map((s) => String(s).trim()).filter(
          Boolean,
        ),
        phasePulse: safeString(phase.phasePulse) || plans[idx]?.phasePulse || "",
        domainLenses: asArray<string>(phase.domainLenses).map((s) => String(s).trim()).filter(
          Boolean,
        ),
        kernelSignals: asArray<string>(phase.kernelSignals).map((s) => String(s).trim()).filter(
          Boolean,
        ),
        shareHook: safeString(phase.shareHook) || plans[idx]?.shareHook,
        transitionNote: safeString(phase.transitionNote) || plans[idx]?.transitionNote || "",
        evidenceLine: safeString(phase.evidenceLine) || plans[idx]?.evidenceLine || "",
        title: safeString(phase.title) || plans[idx]?.fallbackTitle || "",
        highlight: safeString(phase.highlight) || plans[idx]?.evidenceLine || "",
        sentences: asArray<string>(phase.sentences).map((line) => String(line).trim()).filter(
          Boolean,
        ).slice(0, 3),
        proLocked: false,
        subPhases: asArray<PackJourneyPhase>(phase.subPhases),
      }));
      const result = {
        cacheVersion: NARRATIVE_CACHE_VERSION,
        birthInputId: bi.id,
        engineVersion: ENGINE_V,
        phases,
        locale,
        plannerVersion: PLANNER_VERSION,
        copySource: pack.provider === "deterministic" ? "fallback" : "llm",
        provenance: buildProvenance({
          promptVersion: BIRTH_PACK_VERSION,
          provider: pack.provider,
          model: pack.model,
          source: pack.provider === "deterministic" ? "fallback" : "llm",
          factSignature: pack.fact_signature,
        }),
      };
      await saveNarrativeCache(supabase, profile.id, cacheDate, locale, "journey", result);
      return result;
    }

    const age = bi ? calculateAge(bi.date_of_birth) : undefined;
    const llmEnvelope = await generateJourneyLlmCards(plans, locale, age, {
      supabase,
      profileId: profile.id,
    });
    const phases = plans.map((plan) => {
      const fromLlm = llmEnvelope?.cards.get(plan.id);
      const llmSentences = fromLlm?.sentences
        .map((line) => String(line).trim())
        .filter(Boolean) ?? [];
      const sentences = [
        ...llmSentences,
        ...plan.fallbackSentences.map((line) => String(line).trim()).filter(Boolean),
      ].slice(0, 2);
      return {
        sortOrder: plan.id,
        periodLabel: plan.periodLabel,
        mahadashaLord: plan.mahadashaLord,
        antardashaLord: plan.antardashaLord,
        focusAreas: plan.activeDomains,
        tone: plan.supportThemes,
        pressureThemes: plan.pressureThemes,
        phasePulse: plan.phasePulse,
        domainLenses: plan.domainLenses,
        kernelSignals: plan.kernelSignals,
        shareHook: fromLlm?.share_hook ?? plan.shareHook,
        transitionNote: plan.transitionNote,
        evidenceLine: plan.evidenceLine,
        title: fromLlm?.title?.trim() || plan.fallbackTitle,
        highlight: fromLlm?.highlight?.trim() || plan.evidenceLine,
        sentences,
      };
    });
    const provenance = llmEnvelope
      ? buildProvenance({
        promptVersion: `journey:${llmEnvelope.promptVersion}`,
        provider: llmEnvelope.provider,
        model: llmEnvelope.model,
        source: "llm",
        factSignature,
      })
      : buildProvenance({
        promptVersion: "journey:" + PLANNER_VERSION,
        provider: "deterministic",
        model: "none",
        source: "fallback",
        factSignature,
      });
    const result = {
      cacheVersion: NARRATIVE_CACHE_VERSION,
      birthInputId: bi.id,
      engineVersion: ENGINE_V,
      phases,
      locale,
      plannerVersion: PLANNER_VERSION,
      copySource: llmEnvelope ? "llm" : "fallback",
      provenance,
    };
    await saveNarrativeCache(supabase, profile.id, cacheDate, locale, "journey", result);
    return result;
  }

  if (action === "remedy_today") {
    const locale = requestLocale(body, profile);
    const tz = profile.current_timezone ?? "Asia/Kolkata";
    const dateStr = todayInTimezone(tz);
    const rawBi = await resolveBirthInputForRequest(supabase, profile.id, body);
    const bi = await ensureBirthPlacePrecision(supabase, rawBi);
    // remedy_catalog (6 unused seed rows) was dropped 2026-10-23; remedies come from the reading.
    const catalog: Record<string, unknown>[] = [];
    let lord = "";
    if (bi) {
      const { segments, nk } = computeTimeline(
        bi,
        profile.current_timezone ?? "Asia/Kolkata",
      );
      if (nk != null && segments.length) {
        const cur = segmentAt(segments, new Date());
        if (cur) lord = cur.lord;
      }
    }
    const rows = (catalog ?? []).filter((r: Record<string, unknown>) => {
      const p = r.applicable_planets as string[] | null;
      if (!p || p.length === 0) return true;
      return lord && p.includes(lord);
    }).slice(0, 5);

    const base = rows.map((r: Record<string, unknown>) => ({
      id: r.id as string,
      remedy_key: r.remedy_key as string,
      title: r.title as string,
      simple_line: r.simple_line as string,
      remedyType: r.remedy_type as string,
    }));
    const factSignature = buildFactSignature([
      profile.id,
      bi?.id,
      dateStr,
      locale,
      KERNEL_VERSION,
      lord,
      base.map((b: { id: string }) => b.id).join(","),
      base.map((b: { remedy_key: string }) => b.remedy_key).join(","),
    ]);
    const cached = await getCachedNarrative(
      supabase,
      profile.id,
      dateStr,
      "remedy",
      locale,
    );
    if (
      narrativeCacheOk(
        cached,
        bi?.id ?? null,
        factSignature,
        CONTENT_PROMPT_VERSION,
      )
    ) {
      return cached;
    }

    let remedies = base.map((b: {
      id: string;
      remedy_key: string;
      title: string;
      simple_line: string;
      remedyType: string;
    }) => {
      const categoryKey = remedyCategoryKey(b.remedy_key, b.remedyType);
      return {
        id: b.id,
        title: b.title,
        simpleLine: b.simple_line,
        remedyType: remedyTypeLabel(b.remedyType, locale),
        remedyCategoryKey: categoryKey,
        remedyCategoryLabel: remedyCategoryLabel(categoryKey, locale),
        whyNow: remedyWhyNow(b.remedyType, lord, locale),
        keepItSimple: remedyKeepSimple(b.remedyType, locale),
      };
    });
    const pack = await loadBirthPack(adminSupabase, profile, bi, locale, dateStr);
    const packRemedies = asArray<Record<string, unknown>>(pack?.content.remedy_cards);
    let remedyProvenance = pack
      ? buildProvenance({
        promptVersion: BIRTH_PACK_VERSION,
        provider: pack.provider,
        model: pack.model,
        source: pack.provider === "deterministic" ? "fallback" : "llm",
        factSignature: pack.fact_signature,
      })
      : null;

    if (packRemedies.length) {
      remedies = base.map((b: {
        id: string;
        remedy_key: string;
        title: string;
        simple_line: string;
        remedyType: string;
      }, i: number) => {
        const rc = packRemedies.find((item) => safeString(item.id) === b.id) ??
          packRemedies[i] ?? {};
        const categoryKey = remedyCategoryKey(b.remedy_key, b.remedyType);
        return {
          id: safeString(rc.id) || b.id,
          title: safeString(rc.title) || b.title,
          simpleLine: safeString(rc.simple_line) || b.simple_line,
          remedyType: remedyTypeLabel(b.remedyType, locale),
          remedyCategoryKey: categoryKey,
          remedyCategoryLabel: remedyCategoryLabel(categoryKey, locale),
          whyNow: safeString(rc.why_now) || remedyWhyNow(b.remedyType, lord, locale),
          keepItSimple: safeString(rc.keep_it_simple) || remedyKeepSimple(b.remedyType, locale),
          shareHook: safeString(rc.share_hook),
        };
      });
    } else {
      remedyProvenance = buildProvenance({
        promptVersion: CONTENT_PROMPT_VERSION,
        provider: "deterministic",
        model: "none",
        source: "fallback",
        factSignature: buildFactSignature([
          profile.id,
          bi?.id,
          dateStr,
          locale,
          KERNEL_VERSION,
          lord,
          base.map((b: { id: string }) => b.id).join(","),
          base.map((b: { remedy_key: string }) => b.remedy_key).join(","),
        ]),
      });
    }

    const result = {
      cacheVersion: NARRATIVE_CACHE_VERSION,
      birthInputId: bi?.id ?? null,
      date: dateStr,
      locale,
      remedies,
      provenance: remedyProvenance!,
    };

    await saveNarrativeCache(supabase, profile.id, dateStr, locale, "remedy", result);

    return result;
  }

  throw new ActionError("unknown_action", `Unknown action: ${action}`, 400);
}

export async function getCachedNarrative(
  _supabase: SupabaseClient,
  _profileId: string,
  _dateStr: string,
  _type: string,
  _locale: string,
) {
  return null;
}

export async function getValidationFeedback(
  _supabase: SupabaseClient,
  _profileId: string,
): Promise<string[]> {
  return [];
}

/** Service-role only: kick off or resume birth-pack LLM generation for any birth input. */
export async function warmBirthPack(
  adminSupabase: SupabaseClient,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const profileId = String(body.profile_id ?? "").trim();
  const birthInputId = String(body.birth_input_id ?? "").trim();
  const locale = (body.locale as AppLocale) ?? "te";
  if (!profileId || !birthInputId) {
    throw new ActionError(
      "missing_params",
      "profile_id and birth_input_id required",
      400,
    );
  }

  const { data: profile, error: profileError } = await adminSupabase
    .from("profiles")
    .select(
      "id, display_name, current_city, current_timezone, current_lat, current_lng, language_code, explanation_mode",
    )
    .eq("id", profileId)
    .single();
  if (profileError || !profile) {
    throw new ActionError("profile_not_found", "Profile not found", 404);
  }

  const rawBi = await getBirthInput(adminSupabase, birthInputId, profileId);
  const bi = await ensureBirthPlacePrecision(adminSupabase, rawBi);
  if (!bi) {
    throw new ActionError("birth_input_missing", "No birth input", 404);
  }

  const tz = (profile as ProfRow).current_timezone ?? "Asia/Kolkata";
  const dateStr = (body.date as string) ?? todayInTimezone(tz);
  const pack = await ensureBirthPack(
    adminSupabase,
    profile as ProfRow,
    bi,
    locale,
    dateStr,
  );

  return {
    ok: true,
    profileId,
    birthInputId: bi.id,
    locale,
    status: pack?.status ?? "generating",
    screensReady: pack
      ? getPackScreensReady(pack.content as BirthIntelligencePackContent)
      : [],
    provider: pack?.provider ?? null,
  };
}


/** Web Push: account-level choices, explicit device consent, exact-owner inbox operations. */
async function handlePushAction(
  action: string,
  body: Record<string, unknown>,
  prof: ProfRow | null,
  admin: SupabaseClient,
): Promise<unknown> {
  if (action === "push_config") return { configured: pushConfigured(), publicKey: vapidPublicKey() };
  if (!prof) throw new ActionError("profile_missing", "Profile not found", 404);
  const endpoint = typeof body.endpoint === "string" ? body.endpoint.trim() : "";

  async function ownDevice(ep: string) {
    if (!ep || ep.length > 1000) throw new ActionError("device_missing", "A device endpoint is required", 400);
    const { data, error } = await admin.from("push_subscriptions").select("id,disabled_at,consented_at,ready_only,prefs")
      .eq("profile_id", prof!.id).eq("endpoint", ep).maybeSingle();
    if (error) throw error;
    if (!data) throw new ActionError("device_not_found", "Device not found", 404);
    return data;
  }
  function settingsView(row: Record<string, unknown> | null | undefined) {
    return {
      prefs: accountPrefs(row?.prefs), preset: row?.preset ?? "balanced",
      briefLocalTime: row?.brief_local_time ?? "07:00", quietStart: row?.quiet_start ?? "21:30",
      quietEnd: row?.quiet_end ?? "06:30", pausedUntil: row?.paused_until ?? null,
    };
  }

  if (action === "push_subscribe") {
    const sub = (body.subscription ?? {}) as Record<string, unknown>;
    const keys = (sub.keys ?? {}) as Record<string, unknown>;
    const ep = validPushEndpoint(sub.endpoint);
    if (!ep || !validSubscriptionKeys(keys.p256dh, keys.auth)) throw new ActionError("invalid_subscription", "Invalid push subscription", 400);
    const consented = body.consented === true;
    const purpose = consented && ["daily","events","ready"].includes(String(body.purpose)) ? String(body.purpose) : null;
    if (consented && !purpose) throw new ActionError("purpose_required", "Choose which notifications to enable", 400);
    const tz = validTimezone(body.timezone) ?? validTimezone(prof.current_timezone);
    if (!tz) throw new ActionError("timezone_required", "A valid timezone is required", 400);
    const locale = normalizeLocale(String(body.locale ?? prof.language_code ?? "en"));
    const { data, error } = await admin.rpc("bind_push_device", {
      p_profile_id: prof.id, p_endpoint: ep, p_p256dh: String(keys.p256dh), p_auth: String(keys.auth),
      p_locale: locale, p_timezone: tz, p_user_agent: String(body.user_agent ?? "").slice(0,300) || null,
      p_installed: typeof body.installed === "boolean" ? body.installed : null,
      p_consented: consented, p_purpose: purpose, p_prefs: explicitPrefs(body.prefs),
    });
    if (error) throw error;
    if (!data?.active) {
      const code = data?.reason === "device_bound" ? "device_bound" : "consent_required";
      throw new ActionError(code, "Explicit permission is required on this device", 409);
    }
    let ready = {};
    if (consented && purpose === "ready") ready = await requestReadingReady(admin, prof, body, locale, String(data.id));
    return { subscribed: true, id: data.id, readyOnly: data.ready_only === true, ...ready };
  }

  if (action === "push_unsubscribe" || action === "push_device_logout") {
    await ownDevice(endpoint);
    const { data, error } = await admin.rpc("disable_push_device", { p_profile_id: prof.id, p_endpoint: endpoint });
    if (error) throw error;
    if (!data) throw new ActionError("device_not_found", "Device not found", 404);
    return { ok: true, subscribed: false };
  }

  if (action === "push_status") {
    const aq = admin.from("push_account_settings").select("*").eq("profile_id", prof.id).maybeSingle();
    const dq = endpoint
      ? admin.from("push_subscriptions").select("id,disabled_at,consented_at,ready_only,last_success_at,last_status,last_error,prefs,preset,brief_local_time,quiet_start,quiet_end,paused_until").eq("profile_id", prof.id).eq("endpoint",endpoint).maybeSingle()
      : Promise.resolve({ data: null, error: null });
    const [acc, dev, count, last, inbox] = await Promise.all([
      aq, dq,
      admin.from("push_subscriptions").select("id", { count:"exact",head:true }).eq("profile_id",prof.id).is("disabled_at",null).not("consented_at","is",null),
      admin.from("push_deliveries").select("sent_at,kind").eq("profile_id",prof.id).eq("ok",true).order("sent_at",{ascending:false}).limit(1).maybeSingle(),
      admin.rpc("get_push_inbox",{p_profile_id:prof.id,p_limit:1}),
    ]);
    for (const r of [acc,dev,count,last,inbox]) if (r.error) throw r.error;
    const mine = dev.data as Record<string,unknown> | null;
    const active = !!mine && !!mine.consented_at && !mine.disabled_at;
    let readyRequested=false;
    if(active && mine && typeof body.chart_profile_id==="string" && typeof body.locale==="string") {
      const chart=body.chart_profile_id.trim();
      if(chart!=="self" && !UUID_RE.test(chart)) throw new ActionError("chart_profile_not_found","Chart profile not found",404);
      const reading=await currentPushReading(admin,prof,chart,normalizeLocale(body.locale));
      if(reading?.status==="generating") {
        const job=await latestJob(admin,reading.id);
        if(job && ["queued","running","processing","succeeded"].includes(job.status)) {
          const {data:req,error:rr}=await admin.from("push_ready_requests").select("job_id")
            .eq("job_id",job.id).eq("profile_id",prof.id).eq("subscription_id",mine.id).is("cancelled_at",null).is("notified_at",null).maybeSingle();
          if(rr) throw rr;
          readyRequested=!!req;
        }
      }
    }
    return {
      readyRequested,
      configured: pushConfigured(), publicKey: vapidPublicKey(),
      accountSettings: settingsView(acc.data),
      thisDevice: mine ? {
        active, consented: !!mine.consented_at, readyOnly: mine.ready_only === true,
        recurringActive: active && mine.ready_only !== true,
        lastSuccessAt: mine.last_success_at ?? null,lastStatus:mine.last_status ?? null,lastError:mine.last_error ?? null,
        ...settingsView(mine),
      } : null,
      devices: count.count ?? 0,lastDeliveredAt:last.data?.sent_at ?? null,lastDeliveredKind:last.data?.kind ?? null,
      unreadCount: Number(inbox.data?.unreadCount ?? 0),
    };
  }

  if (action === "push_settings") {
    if (endpoint) await ownDevice(endpoint);
    const patch: Record<string,unknown> = {};
    if (body.preset !== undefined) {
      if (!["essential","balanced","full"].includes(String(body.preset))) throw new ActionError("invalid_preset","Choose a valid preset",400);
      patch.preset = body.preset;
      patch.prefs = { ...PRESET_PREFS[body.preset as PushPreset], ...explicitPrefs(body.prefs) };
    } else if (body.prefs !== undefined) {
      if (!body.prefs || typeof body.prefs !== "object" || Array.isArray(body.prefs)) throw new ActionError("invalid_prefs","Invalid choices",400);
      patch.prefs = explicitPrefs(body.prefs); // merge, not replacement
    }
    for (const [ui,db] of [["briefLocalTime","brief_local_time"],["quietStart","quiet_start"],["quietEnd","quiet_end"]]) {
      if (body[ui] !== undefined) {
        if (!CLOCK_RE.test(String(body[ui]))) throw new ActionError("invalid_time","Use a valid HH:mm time",400);
        patch[db] = body[ui];
      }
    }
    if (body.pausedUntil !== undefined) {
      if (body.pausedUntil !== null && (typeof body.pausedUntil !== "string" || !Number.isFinite(Date.parse(body.pausedUntil)) || Date.parse(body.pausedUntil)>Date.now()+366*86400000)) throw new ActionError("invalid_pause","Invalid pause date",400);
      patch.paused_until = body.pausedUntil;
    }
    const { data,error } = await admin.rpc("update_push_account_settings",{p_profile_id:prof.id,p_patch:patch});
    if (error) throw error;
    if (!data) throw new ActionError("settings_failed","Could not save settings",500);
    return { ok:true,...settingsView(data),accountSettings:settingsView(data) };
  }

  if (action === "notifications_inbox") {
    const limit = Math.max(1,Math.min(100,Math.floor(Number(body.limit)||30)));
    const { data,error } = await admin.rpc("get_push_inbox",{p_profile_id:prof.id,p_limit:limit});
    if (error) throw error;
    return data;
  }
  if (action === "notifications_read") {
    const ids = body.ids === undefined ? null : Array.isArray(body.ids) ? body.ids : null;
    if (body.ids !== undefined && (!ids || ids.length>100 || ids.some(id=>typeof id!=="string" || !UUID_RE.test(id)))) throw new ActionError("invalid_ids","Invalid notification IDs",400);
    const { data,error } = await admin.rpc("read_push_inbox",{p_profile_id:prof.id,p_ids:ids});
    if (error) throw error;
    return { ok:true,readAt:new Date().toISOString(),updated:Number(data) };
  }
  if (action === "notifications_ping_opened") {
    const { data,error } = await admin.rpc("update_push_account_settings",{p_profile_id:prof.id,p_patch:{last_opened_today_at:new Date().toISOString()}});
    if (error || !data) throw error ?? new ActionError("ping_failed","Could not save activity",500);
    return {ok:true};
  }
  if (action === "notification_resolve") {
    const id=String(body.id??"");
    if(!UUID_RE.test(id)) throw new ActionError("invalid_id","Invalid notification ID",400);
    const {data:item,error}=await admin.from("push_deliveries").select("id,notification_key,url,read_at,expires_at,kind,category")
      .eq("profile_id",prof.id).eq("id",id).eq("ok",true).eq("status","sent").gt("sent_at",new Date(Date.now()-14*86400000).toISOString()).maybeSingle();
    if(error) throw error;
    if(!item || typeof item.url!=="string" || !/^\/(?!\/)/.test(item.url)) throw new ActionError("notification_unavailable","Notification unavailable",404);
    const target=new URL(item.url,"https://muhurtha-app.vercel.app");
    if(target.origin!=="https://muhurtha-app.vercel.app") throw new ActionError("notification_unavailable","Notification unavailable",404);
    const chart=target.searchParams.get("chart");
    if(chart && chart!=="self") {
      if(!UUID_RE.test(chart)) throw new ActionError("notification_unavailable","Notification unavailable",404);
      await getChartProfile(admin,chart,prof.id);
    }
    const eventId=target.searchParams.get("event");
    if(eventId) {
      if(!UUID_RE.test(eventId)) throw new ActionError("notification_unavailable","Notification unavailable",404);
      const {data:e,error:ee}=await admin.from("saved_events").select("id").eq("profile_id",prof.id).eq("id",eventId).maybeSingle();
      if(ee) throw ee;
      if(!e) throw new ActionError("notification_unavailable","Notification unavailable",404);
    }
    if(item.kind==="reading_ready") {
      const rid=target.searchParams.get("reading");
      if(!rid || !UUID_RE.test(rid)) throw new ActionError("notification_unavailable","Reading unavailable",404);
      const {data:r,error:rr}=await admin.from("readings").select("id,locale,status").eq("profile_id",prof.id).eq("id",rid).maybeSingle();
      if(rr) throw rr;
      const current=r && r.status==="ready" ? await currentPushReading(admin,prof,chart,normalizeLocale(r.locale)) : null;
      if(current?.id!==rid || current.status!=="ready") throw new ActionError("notification_unavailable","Reading unavailable",404);
      return {item:{...item,reading_locale:current.locale}};
    }
    return {item};
  }
  if (action === "push_preview") {
    return await previewPushForProfile(admin, prof.id, typeof body.date==="string"?body.date.slice(0,10):null, typeof body.locale==="string"?body.locale:null);
  }
  if (action === "push_test") {
    const d = await ownDevice(endpoint);
    if (!d.consented_at || d.disabled_at) throw new ActionError("consent_required","Enable notifications on this device first",409);
    if (!pushConfigured()) throw new ActionError("push_not_configured","Push is not configured on the server",503);
    const results = await sendTestToProfile(admin, prof.id, String(body.locale??""),endpoint);
    return {sent:results.filter(r=>r.ok).length,total:results.length,results:results.map(r=>({ok:r.ok,status:r.status,error:r.error??null}))};
  }
  throw new ActionError("unknown_action", `Unknown action ${action}`,400);
}

// ---------------------------------------------------------------------------
// Chart moments for Web Push (called by push.ts via index.ts, once per day slot).
// ---------------------------------------------------------------------------

export type ChartMomentKind = "chapter_change" | "child_milestone" | "friend_birthday" | "dasha_change";
export type ChartMoment = {
  key: string;
  kind: ChartMomentKind;
  title: string;
  body: string;
  url: string;
  image: string;
};

const CHILD_MILESTONES: {
  id: string;
  /** Child age in days on which we send the heads-up. */
  notifyAtDay: number;
  purpose: string;
  name: Record<AppLocale, string>;
}[] = [
  { id: "naming", notifyAtDay: 7, purpose: "child_naming", name: { en: "Naming ceremony", te: "నామకరణం", hi: "नामकरण" } },
  { id: "first_food", notifyAtDay: 150, purpose: "child_first_food", name: { en: "Annaprashana (first rice)", te: "అన్నప్రాశన", hi: "अन्नप्राशन" } },
  { id: "first_haircut", notifyAtDay: 330, purpose: "child_first_haircut", name: { en: "First haircut", te: "పుట్టు వెంట్రుకలు", hi: "मुंडन" } },
  { id: "school_start", notifyAtDay: 3 * 365 - 45, purpose: "child_school_start", name: { en: "Starting school", te: "అక్షరాభ్యాసం / స్కూల్ స్టార్ట్", hi: "विद्यारंभ" } },
];

const MOMENT_COPY: Record<AppLocale, {
  chapterSoonTitle: (who: string, lord: string) => string;
  chapterMonthTitle: (who: string, lord: string) => string;
  chapterMonthBody: (date: string, lord: string) => string;
  adTitle: (lord: string) => string;
  adBody: (date: string, md: string, lord: string, approx: boolean) => string;
  chapterSoonBody: (date: string, lord: string) => string;
  chapterTodayTitle: (who: string, lord: string) => string;
  chapterTodayBody: (lord: string) => string;
  milestoneTitle: (name: string, child: string) => string;
  milestoneBody: (child: string) => string;
  bdayTitle: (who: string) => string;
  bdayBody: (window: string) => string;
  bdayChildTitle: (who: string, age: number) => string;
  you: string;
}> = {
  en: {
    chapterSoonTitle: (who, lord) => who ? `${who}'s ${lord} chapter begins next week` : `Your ${lord} chapter begins next week`,
    chapterMonthTitle: (who, lord) => who ? `${who}'s ${lord} chapter is a month away` : `Your ${lord} chapter is a month away`,
    chapterMonthBody: (date, lord) => `A new ${lord} chapter begins around ${date}. There's time to read about it and plan calmly.`,
    adTitle: (lord) => `A new ${lord} sub-period begins next week`,
    adBody: (date, md, lord, approx) => `${approx ? "Around" : "From"} ${date}, ${lord} colours your ${md} chapter. Your Life page shows what shifts.`,
    chapterSoonBody: (date, lord) => `A new ${lord} chapter starts on ${date}. See what it brings and plan your first steps.`,
    chapterTodayTitle: (who, lord) => who ? `${who}'s ${lord} chapter begins today` : `Your ${lord} chapter starts today ✨`,
    chapterTodayBody: (lord) => `The ${lord} chapter starts today. Your Life page has what it's about.`,
    milestoneTitle: (name, child) => `${name} for ${child}`,
    milestoneBody: (child) => `The usual time for this is coming up. Find a good date for ${child} in a few taps.`,
    bdayTitle: (who) => `It's ${who}'s birthday 🎂`,
    bdayBody: (w) => w ? `Good time for wishes or a small puja: ${w}.` : `Open Muhūrta for today's good time.`,
    bdayChildTitle: (who, age) => `${who} turns ${age} today 🎉`,
    you: "",
  },
  te: {
    chapterSoonTitle: (who, lord) => who ? `${who}కి వచ్చే వారం ${lord} దశ స్టార్ట్` : `వచ్చే వారం మీ ${lord} దశ స్టార్ట్`,
    chapterMonthTitle: (who, lord) => who ? `${who}కి ఇంకో నెలలో ${lord} దశ` : `ఇంకో నెలలో మీ ${lord} దశ`,
    chapterMonthBody: (date, lord) => `${date} ప్రాంతంలో కొత్త ${lord} దశ మొదలవుతుంది. ప్రశాంతంగా చదివి ప్లాన్ చేసుకోవడానికి సమయం ఉంది.`,
    adTitle: (lord) => `వచ్చే వారం కొత్త ${lord} అంతర్దశ`,
    adBody: (date, md, lord, approx) => `${date} ${approx ? "ప్రాంతం నుంచి" : "నుంచి"} మీ ${md} దశలో ${lord} అంతర్దశ. ఏం మారుతుందో లైఫ్ పేజీలో చూడండి.`,
    chapterSoonBody: (date, lord) => `${date} నుంచి కొత్త ${lord} దశ. ఏం తెస్తుందో చదివి, మొదటి స్టెప్స్ ప్లాన్ చేసుకోండి.`,
    chapterTodayTitle: (who, lord) => who ? `ఈరోజు ${who}కి ${lord} దశ స్టార్ట్` : `ఈరోజు మీ ${lord} దశ స్టార్ట్ ✨`,
    chapterTodayBody: (lord) => `${lord} దశ ఈరోజే స్టార్ట్. ఈ చాప్టర్ వివరాలు లైఫ్ పేజీలో ఉన్నాయి.`,
    milestoneTitle: (name, child) => `${child}కి ${name}`,
    milestoneBody: (child) => `దీనికి మామూలు టైమ్ దగ్గర పడుతోంది. ${child}కి మంచి తేదీ ఈజీగా వెతకండి.`,
    bdayTitle: (who) => `ఈరోజు ${who} బర్త్‌డే 🎂`,
    bdayBody: (w) => w ? `విషెస్ లేదా చిన్న పూజకి మంచి టైమ్: ${w}.` : `ఈరోజు మంచి టైమ్ కోసం Muhūrta ఓపెన్ చేయండి.`,
    bdayChildTitle: (who, age) => `ఈరోజు ${who}కి ${age} ఏళ్లు 🎉`,
    you: "",
  },
  hi: {
    chapterSoonTitle: (who, lord) => who ? `${who} की ${lord} दशा अगले हफ़्ते शुरू` : `आपकी ${lord} दशा अगले हफ़्ते शुरू`,
    chapterMonthTitle: (who, lord) => who ? `${who} की ${lord} दशा एक महीने में` : `आपकी ${lord} दशा एक महीने में`,
    chapterMonthBody: (date, lord) => `${date} के आसपास नई ${lord} दशा शुरू होगी। आराम से पढ़कर योजना बनाने का समय है।`,
    adTitle: (lord) => `अगले हफ़्ते नई ${lord} अंतर्दशा`,
    adBody: (date, md, lord, approx) => `${date} ${approx ? "के आसपास" : "से"} आपकी ${md} दशा में ${lord} अंतर्दशा। क्या बदलता है, जीवन पेज पर देखें।`,
    chapterSoonBody: (date, lord) => `${date} से नया ${lord} काल। पढ़ें यह क्या लाता है और पहले कदम तय करें।`,
    chapterTodayTitle: (who, lord) => who ? `${who} की ${lord} दशा आज से` : `आपकी ${lord} दशा आज से`,
    chapterTodayBody: (lord) => `${lord} काल आज शुरू होता है। इस अध्याय की बातें जीवन पेज पर हैं।`,
    milestoneTitle: (name, child) => `${child} का ${name}`,
    milestoneBody: (child) => `इसका सामान्य समय पास है। ${child} के लिए शुभ तिथि कुछ ही टैप में देखें।`,
    bdayTitle: (who) => `आज ${who} का जन्मदिन`,
    bdayBody: (w) => w ? `शुभकामना या छोटी पूजा के लिए अच्छा समय: ${w}.` : `आज का शुभ समय देखने के लिए मुहूर्त खोलें।`,
    bdayChildTitle: (who, age) => `आज ${who} का ${age}वाँ जन्मदिन`,
    you: "",
  },
};

function shortDateLocalized(iso: string, loc: AppLocale): string {
  const d = DateTime.fromISO(iso);
  if (!d.isValid) return iso;
  return d.setLocale(loc === "te" ? "te-IN" : loc === "hi" ? "hi-IN" : "en-IN").toFormat("d LLL");
}

/**
 * Chart-specific push moments for one owner on `dateStr` (owner's local date):
 * mahadasha changes (7 days before + on the day) for you and saved charts, child ceremony
 * heads-ups, and birthdays of saved charts. Cheap: dates only, no LLM, no writes.
 */
export async function pushChartMoments(
  admin: SupabaseClient,
  ownerProfileId: string,
  ownerTimezone: string,
  dateStr: string,
  localeRaw: string | null | undefined,
  prefs: { chapter: boolean; child: boolean; friends: boolean },
  goodWindowText: string,
): Promise<ChartMoment[]> {
  const loc = normalizeLocale(localeRaw ?? "te");
  const c = MOMENT_COPY[loc];
  const out: ChartMoment[] = [];
  const today = DateTime.fromISO(dateStr, { zone: ownerTimezone }).startOf("day");
  if (!today.isValid) return out;

  type Subject = { chartId: string | null; label: string; bi: BioRow };
  const subjects: Subject[] = [];
  const own = await getLatestBirthInput(admin, ownerProfileId).catch(() => null);
  if (own) subjects.push({ chartId: null, label: "", bi: own });
  const { data: charts } = await admin
    .from("chart_profiles")
    .select("id, label, birth_input_id")
    .eq("owner_profile_id", ownerProfileId)
    .limit(20);
  const chartRows = (charts ?? []) as ChartProfileRow[];
  if (chartRows.length) {
    const { data: bis } = await admin
      .from("birth_inputs")
      .select(
        "id, profile_id, date_of_birth, birth_place, birth_input_mode, exact_birth_time, time_bucket, janma_nakshatra, nakshatra_pada, birth_timezone, birth_lat, birth_lng",
      )
      .in("id", chartRows.map((r) => r.birth_input_id));
    const byId = new Map(((bis ?? []) as BioRow[]).map((b) => [b.id, b]));
    for (const r of chartRows) {
      const bi = byId.get(r.birth_input_id);
      if (bi) subjects.push({ chartId: r.id, label: String(r.label ?? "").trim().split(/\s+/)[0] ?? "", bi });
    }
  }

  for (const s of subjects) {
    const dob = DateTime.fromISO(String(s.bi.date_of_birth).slice(0, 10), { zone: ownerTimezone }).startOf("day");
    if (!dob.isValid) continue;
    const ageDays = Math.round(today.diff(dob, "days").days);
    const ageYears = Math.floor(today.diff(dob, "years").years);
    const isChild = ageYears < 13;
    const chartQ = s.chartId ? `chart=${s.chartId}` : "chart=self";
    const allowChapter = s.chartId == null ? prefs.chapter : isChild ? prefs.child : prefs.friends;

    if (allowChapter && birthCertainty(s.bi, ownerTimezone).time === "exact" && birthCertainty(s.bi, ownerTimezone).star_status === "confirmed") {
      try {
        const { segments, estimate } = computeTimeline(s.bi, ownerTimezone);
        if (estimate) continue;
        for (const seg of segments) {
          const start = DateTime.fromJSDate(seg.start, { zone: ownerTimezone }).startOf("day");
          const daysTo = Math.round(start.diff(today, "days").days);
          if (daysTo !== 30 && daysTo !== 7 && daysTo !== 0) continue;
          if (seg.start.getTime() <= dob.toMillis() + 86400_000) continue; // birth segment
          const lord = planetLabel(seg.lord, loc);
          const startIso = start.toISODate() ?? dateStr;
          const sd = shortDateLocalized(startIso, loc);
          out.push({
            key: `chapter:${s.bi.id}:${startIso}:${daysTo === 0 ? "day" : daysTo === 30 ? "pre30" : "pre"}`,
            kind: "chapter_change",
            title: daysTo === 0 ? c.chapterTodayTitle(s.label, lord) : daysTo === 30 ? c.chapterMonthTitle(s.label, lord) : c.chapterSoonTitle(s.label, lord),
            body: daysTo === 0 ? c.chapterTodayBody(lord) : daysTo === 30 ? c.chapterMonthBody(sd, lord) : c.chapterSoonBody(sd, lord),
            url: `/forecast?${chartQ}&src=push_chapter`,
            image: "/notifications/chart.png",
          });
        }
        // Dasha change (sub-period), own chart only, a week ahead.
        if (s.chartId == null) {
          const nowMd = segments.find((m) => m.start.getTime() <= today.plus({ days: 7 }).toMillis() && m.end.getTime() > today.plus({ days: 7 }).toMillis());
          for (const ad of nowMd ? antardashasInMahadasha(nowMd) : []) {
            const start = DateTime.fromJSDate(ad.start, { zone: ownerTimezone }).startOf("day");
            if (Math.round(start.diff(today, "days").days) !== 7) continue;
            if (ad.adLord === ad.mdLord) continue; // the chapter alert already covers it
            const startIso = start.toISODate() ?? dateStr;
            out.push({
              key: `dasha:${s.bi.id}:${startIso}`,
              kind: "dasha_change",
              title: c.adTitle(planetLabel(ad.adLord, loc)),
              body: c.adBody(shortDateLocalized(startIso, loc), planetLabel(ad.mdLord, loc), planetLabel(ad.adLord, loc), !!estimate),
              url: `/forecast?${chartQ}&src=push_dasha`,
              image: "/notifications/chart.png",
            });
          }
        }
      } catch (_e) {
        // No nakshatra / timeline for this chart; skip.
      }
    }

    if (s.chartId && isChild && prefs.child) {
      for (const m of CHILD_MILESTONES) {
        if (ageDays !== m.notifyAtDay) continue;
        out.push({
          key: `child:${s.chartId}:${m.id}`,
          kind: "child_milestone",
          title: c.milestoneTitle(m.name[loc], s.label),
          body: c.milestoneBody(s.label),
          url: `/timing?purpose=${m.purpose}&${chartQ}&src=push_child`,
          image: "/notifications/chart.png",
        });
      }
    }

    const isBirthday = ageDays > 0 && dob.month === today.month && dob.day === today.day;
    if (s.chartId && isBirthday && (isChild ? prefs.child : prefs.friends)) {
      out.push({
        key: `bday:${s.chartId}:${today.year}`,
        kind: isChild ? "child_milestone" : "friend_birthday",
        title: isChild ? c.bdayChildTitle(s.label, ageYears) : c.bdayTitle(s.label),
        body: c.bdayBody(goodWindowText),
        url: `/today?${chartQ}&src=push_bday`,
        image: "/notifications/good.png",
      });
    }
  }
  return out;
}

// =================================================================== Live AI (gpt-6-luna)
// Streaming Ask, explain-on-every-screen, the daily context summary, consent-based memory and
// server-side saved events. Engine owns every date/time/dasha; Luna writes the words.

const liveFactsCache = new Map<string, { at: number; facts: V2Facts }>();

/** Engine facts for live calls (pure, ~20 ms warm); cached per isolate for 6 h. */
export function liveFacts(profile: ProfRow, bi: BioRow | null, locale: AppLocale, date: string, subject: string | null, opts: { v4?: boolean; v5?: boolean } = {}): V2Facts | null {
  if (!bi) return null;
  const key = [opts.v4 ?? "", opts.v5 ?? "", bi.id, bi.date_of_birth, bi.exact_birth_time, bi.time_bucket, bi.birth_lat, bi.birth_lng, locale, date, profile.current_timezone, subject ?? ""].join("|");
  const hit = liveFactsCache.get(key);
  if (hit && Date.now() - hit.at < 6 * 3600_000) return hit.facts;
  try {
    const facts = buildReadingFacts(profile, bi, locale, date, subject, opts);
    if (liveFactsCache.size > 300) liveFactsCache.clear();
    liveFactsCache.set(key, { at: Date.now(), facts });
    return facts;
  } catch (_e) {
    return null;
  }
}

function liveReadingCopy(pack: BirthPackRow | null, date: string): LiveContextInput["reading"] {
  if (!pack?.content) return null;
  const c = pack.content as Record<string, unknown>;
  const me = (c.me_profile ?? {}) as Record<string, unknown>;
  const phases = asArray<Record<string, unknown>>(c.journey_phases);
  const pf = asArray<Record<string, unknown>>(c.journey_phase_facts);
  const cur = phases.find((p) =>
    safeString(p.tense) === "current" ||
    safeString(pf.find((f) => Number(f.sortOrder) === Number(p.sortOrder))?.tense) === "current"
  );
  const card = asArray<Record<string, unknown>>(c.today_cards).find((x) => safeString(x.key) === date);
  return {
    profileTitle: safeString(me.title), profileSummary: safeString(me.summary).slice(0, 400),
    strengths: asArray<string>(me.strengths).slice(0, 3), watchouts: asArray<string>(me.watchouts).slice(0, 3),
    chapterTitle: cur ? safeString(cur.title) : undefined, chapterHighlight: cur ? safeString(cur.highlight) : undefined,
    chapterWhy: cur ? safeString(cur.why) || safeString(cur.evidenceLine) || undefined : undefined, chapterAction: cur ? safeString(cur.action) || undefined : undefined,
    todayTitle: card ? safeString(card.title) : undefined, todayLine: card ? safeString(card.one_line) : undefined,
  };
}

function liveWindowsFrom(
  good: { start: string; end: string; label: string }[],
  caution: { start: string; end: string; label: string }[],
  bestStart?: string | null,
): LiveWindow[] {
  const n = bestStart && good.findIndex((w) => w.start === bestStart) === 2 ? 3 : 2;
  return [
    ...good.slice(0, n).map((w, i) => ({ id: `g${i + 1}`, kind: "good" as const, start: w.start, end: w.end, ...(bestStart && w.start === bestStart ? { best: true } : {}) })),
    ...caution.slice(0, 1).map((w) => ({ id: "c1", kind: "caution" as const, start: w.start, end: w.end, label: w.label })),
  ];
}

async function memoryFacts(admin: SupabaseClient, profileId: string): Promise<string[]> {
  const { data, error } = await admin.from("user_memory").select("fact").eq("profile_id", profileId)
    .order("created_at", { ascending: false }).limit(8);
  if (error) return [];
  return ((data ?? []) as { fact: string }[]).map((r) => r.fact);
}

function upcomingFrom(facts: V2Facts | null, date: string, n = 10): string[] {
  return (facts?.days ?? []).map((d) => d.date).filter((d) => d > date).slice(0, n);
}

function nowIstLabel(tz: string): string {
  return DateTime.now().setZone(tz).toFormat("ccc d LLL yyyy, HH:mm");
}

export function todayWindows(profile: ProfRow, date: string) {
  const tz = profile.current_timezone ?? "Asia/Kolkata";
  const lat = profile.current_lat != null ? Number(profile.current_lat) : DEFAULT_LAT;
  const lng = profile.current_lng != null ? Number(profile.current_lng) : DEFAULT_LNG;
  const sun = sunriseSunset(zonedNoonJsDate(date, tz), lat, lng);
  return dayWindows(sun, jsWeekday(date, tz), tz);
}

// ---------------------------------------------------------------- daily context summary

export type DailySummary = { headline: string; line: string; focus: string; go_slow: string; why_today: string };

function dailyFallback(pack: BirthPackRow | null, facts: V2Facts | null, date: string, locale: AppLocale): DailySummary {
  const c = (pack?.content ?? {}) as Record<string, unknown>;
  const card = asArray<Record<string, unknown>>(c.today_cards).find((x) => safeString(x.key) === date);
  const d = facts?.days.find((x) => x.date === date);
  const T = {
    en: { h: "Today at a glance", f: "Use the good time for the one thing that matters most.", g: "Keep big starts out of the caution time.", w: "Moon in" },
    te: { h: "ఈరోజు ఒక్క చూపులో", f: "ముఖ్యమైన ఒక్క పనిని మంచి టైమ్‌లో చేయండి.", g: "పెద్ద మొదలుపెట్టడాలు జాగ్రత్త టైమ్‌లో వద్దు.", w: "చంద్రుడు" },
    hi: { h: "आज एक नज़र में", f: "सबसे ज़रूरी काम अच्छे समय में कीजिए।", g: "बड़ी शुरुआत सावधानी वाले समय में मत कीजिए।", w: "चंद्रमा" },
  }[locale] ?? { h: "Today at a glance", f: "", g: "", w: "" };
  return {
    headline: safeString(card?.title) || T.h,
    line: safeString(card?.one_line) || "",
    focus: safeString(asArray<string>(card?.better_for)[0]) || T.f,
    go_slow: safeString(asArray<string>(card?.be_careful)[0]) || T.g,
    why_today: d ? `${d.tithi} · ${d.nakshatra} · Tara ${d.tara}` : "",
  };
}

const DAILY_SCHEMA = {
  type: "object",
  properties: {
    headline: { type: "string", description: "max 60 characters, the day's theme" },
    line: { type: "string", description: "one sentence, max 160 characters" },
    focus: { type: "string", description: "what to lean into today, max 90 characters" },
    go_slow: { type: "string", description: "what to keep light today, max 90 characters" },
    why_today: { type: "string", description: "the traditional reason in plain words (tithi / nakshatra / tara / chapter), max 200 characters" },
  },
  required: ["headline", "line", "focus", "go_slow", "why_today"],
  additionalProperties: false,
};

/**
 * One short daily summary per profile + chart + language + date + goals, reused by Today,
 * Decode, Calendar, Life, Ask and the morning brief. `generate:false` only reads.
 */
export async function getDailyContext(
  admin: SupabaseClient,
  profile: ProfRow,
  bi: BioRow | null,
  locale: AppLocale,
  date: string,
  opts: { generate: boolean; pack?: BirthPackRow | null; subject?: string | null; timeoutMs?: number },
): Promise<{ summary: DailySummary; source: string } | null> {
  if (!bi) return null;
  const subject = opts.subject ?? null;
  const memory = subject ? [] : await memoryFacts(admin, profile.id);
  const chartHash = (await birthHashFor(bi, subject)).slice(0, 24);
  const goalsHash = memory.length ? (await sha256Hex(memory.join("|"))).slice(0, 16) : "";
  const { data: row } = await admin.from("daily_context").select("summary, source")
    .eq("profile_id", profile.id).eq("birth_input_id", bi.id).eq("locale", locale).eq("for_date", date)
    .eq("chart_hash", chartHash).eq("goals_hash", goalsHash).maybeSingle();
  if (row) return row as { summary: DailySummary; source: string };
  if (!opts.generate) return null;
  const pack = opts.pack !== undefined ? opts.pack : await loadBirthPack(admin, profile, bi, locale, date);
  const facts = liveFacts(profile, bi, locale, date, subject);
  const fallback = dailyFallback(pack, facts, date, locale);
  if (!llmConfigured()) return { summary: fallback, source: "deterministic" };
  const { good, caution } = todayWindows(profile, date);
  const ctx: LiveContextInput = {
    locale, facts, reading: liveReadingCopy(pack, date),
    subject: { name: subject ?? profile.display_name ?? null, isOwner: !subject, isChild: calculateAge(bi.date_of_birth) < 13 },
    date, nowIst: nowIstLabel(profile.current_timezone ?? "Asia/Kolkata"), windows: liveWindowsFrom(good, caution),
    screen: "today", memory, history: [], upcomingDates: upcomingFrom(facts, date),
    certainty: bi ? birthCertainty(bi, profile.current_timezone ?? "Asia/Kolkata") : undefined,
  };
  const t0 = Date.now();
  try {
    const r = await createResponse({
      system: liveSystem(locale, [
        "TASK: write today's short context summary for this person (shown on every screen and in the morning notification).",
        "Ground it in today's day row in the CHART CARD and the current chapter. No clock times, no dates. Keep each field short.",
      ]),
      prefix: chartCard(ctx),
      user: liveUserMessage(ctx, "Summarise today for me.", { intent: "other", sensitive: null }),
      schemaName: "daily_context", schema: DAILY_SCHEMA, reasoningEffort: "none", maxOutputTokens: 500,
      timeoutMs: opts.timeoutMs ?? 15_000, promptCacheKey: `dc:${bi.id}:${date}`,
    });
    const parsed = JSON.parse(r.output_text ?? "{}") as Partial<DailySummary>;
    const allowed = allowedDates(facts, date, ctx.upcomingDates);
    const out = { ...fallback };
    let hits = 0;
    for (const k of Object.keys(fallback) as (keyof DailySummary)[]) {
      const g = guardText(safeString(parsed[k]).slice(0, 220), locale, allowed);
      if (g.hits.length || !g.text) hits += g.hits.length;
      else out[k] = g.text;
    }
    await logLlmCall(admin, {
      job_id: null, profile_id: profile.id, purpose: "daily_context", model: r.model ?? readingModel(), response_id: r.id, locale,
      status: "completed", usage: r.usage, latency_ms: Date.now() - t0, meta: { guard_hits: hits },
    }).catch(() => 0);
    await admin.from("daily_context").upsert({
      profile_id: profile.id, birth_input_id: bi.id, locale, for_date: date, chart_hash: chartHash, goals_hash: goalsHash,
      summary: out, source: "llm", model: r.model ?? readingModel(),
    }, { onConflict: "profile_id,birth_input_id,locale,for_date,chart_hash,goals_hash", ignoreDuplicates: true });
    return { summary: out, source: "llm" };
  } catch (e) {
    await logLlmCall(admin, {
      job_id: null, profile_id: profile.id, purpose: "daily_context", model: readingModel(), locale,
      status: "error", error: errorMessage(e).slice(0, 300), latency_ms: Date.now() - t0,
    }).catch(() => 0);
    return { summary: fallback, source: "deterministic" };
  }
}

// ---------------------------------------------------------------- explain (three layers)

const EXPLAIN_SCHEMA = {
  type: "object",
  properties: {
    simple: { type: "string", description: "what it means for this person, 1-2 short sentences" },
    practical: { type: "string", description: "what to do with it today, 1-2 short sentences" },
  },
  required: ["simple", "practical"],
  additionalProperties: false,
};

async function explainTerm(admin: SupabaseClient, supabase: SupabaseClient, profile: ProfRow, body: Record<string, unknown>) {
  const locale = requestLocale(body, profile);
  const term = String(body.term ?? "");
  const base = glossEntry(term, locale);
  if (!base) throw new ActionError("unknown_term", "Unknown term", 400);
  const screen = normalizeScreen(body.screen);
  const value = safeString(body.value).slice(0, 80);
  // Item-specific traditional layer: what THIS star / tithi / tara on screen means (engine table), not just the term.
  const itemMeaning = valueMeaning(term, value, locale as "en" | "te" | "hi");
  const traditional = itemMeaning ? `${itemMeaning} ${base.traditional}` : base.traditional;
  const tz = profile.current_timezone ?? "Asia/Kolkata";
  const date = todayInTimezone(tz);
  const rawBi = await resolveBirthInputForRequest(supabase, profile.id, body);
  const bi = rawBi ? await ensureBirthPlacePrecision(supabase, rawBi) : null;
  // Personal layer from the engine (no LLM): what this term is for THIS person today.
  const forYou = bi ? personalExplain(term, liveFacts(profile, bi, locale, date, null), date, locale as AskLocale) : null;
  const out = { term, screen, title: base.title, simple: base.simple, traditional, practical: base.practical, source: "glossary", ...(forYou ? { for_you: forYou } : {}) };
  if (!askLlmEnabled()) return out;
  const key = "explain:" + (await sha256Hex([term, screen, value, bi?.id ?? "none", locale, date, LIVE_PROMPT_VERSION, "ex2"].join("|")));
  const { data: hit } = await admin.from("ai_cache").select("value").eq("key", key).maybeSingle();
  if (hit) return { ...out, ...(hit as { value: Record<string, string> }).value, source: "llm_cached" };
  const scope = await resolveChatScope(supabase, profile.id, body);
  const subject = scope.isFriend && bi ? await chartSubjectName(admin, profile, bi) : null;
  const facts = liveFacts(profile, bi, locale, date, subject);
  const { good, caution } = todayWindows(profile, date);
  const ctx: LiveContextInput = {
    locale, facts, reading: null,
    subject: { name: subject ?? profile.display_name ?? null, isOwner: !subject, isChild: bi ? calculateAge(bi.date_of_birth) < 13 : false },
    date, nowIst: nowIstLabel(tz), windows: liveWindowsFrom(good, caution), screen, memory: [], history: [], upcomingDates: upcomingFrom(facts, date),
    certainty: bi ? birthCertainty(bi, profile.current_timezone ?? "Asia/Kolkata") : undefined,
  };
  const bond = BOND_TERMS.has(term as never);
  const t0 = Date.now();
  try {
    const r = await createResponse({
      system: liveSystem(locale, [
        `TASK: explain "${base.title}" to this person on the ${screen} screen. Keep the traditional term; explain it plainly.`,
        `GLOSSARY ENTRY (truth, do not contradict): simple=${base.simple} | traditional=${base.traditional} | practical=${base.practical}`,
        ...(itemMeaning ? [`VALUE MEANING (engine table for the value on screen): ${itemMeaning}`] : []),
        SCREEN_JOB[screen] ?? "",
        "'simple' and 'practical' must be about THIS value on THIS screen; do not restate the glossary sentence or the traditional layer.",
        bond
          ? "This is a compatibility (koota) factor: explain what it looks at and how to use it in a calm conversation. Never predict whether a relationship will succeed or fail; no verdicts, no 'good match'/'bad match'."
          : "Tie 'simple' to the value shown on screen and today's row in the CHART CARD when relevant; 'practical' is one small, real-world step.",
      ]),
      prefix: chartCard(ctx),
      user: JSON.stringify({ term: base.title, value_on_screen: value || null, today: date }),
      schemaName: "explain", schema: EXPLAIN_SCHEMA, reasoningEffort: "none", maxOutputTokens: 400, timeoutMs: 12_000,
      promptCacheKey: `ex:${bi?.id ?? profile.id}:${date}`,
    });
    const p = JSON.parse(r.output_text ?? "{}") as { simple?: string; practical?: string };
    const allowed = allowedDates(facts, date, ctx.upcomingDates);
    const s = guardText(safeString(p.simple).slice(0, 400), locale, allowed);
    const pr = guardText(safeString(p.practical).slice(0, 400), locale, allowed);
    const value2 = {
      simple: s.hits.length || !s.text ? base.simple : s.text,
      practical: pr.hits.length || !pr.text ? base.practical : pr.text,
    };
    await logLlmCall(admin, {
      job_id: null, profile_id: profile.id, purpose: "explain", model: r.model ?? readingModel(), response_id: r.id, locale,
      status: "completed", usage: r.usage, latency_ms: Date.now() - t0, meta: { term, screen },
    }).catch(() => 0);
    await admin.from("ai_cache").upsert({ key, value: value2 }, { onConflict: "key" });
    return { ...out, ...value2, source: "llm" };
  } catch (e) {
    await logLlmCall(admin, {
      job_id: null, profile_id: profile.id, purpose: "explain", model: readingModel(), locale,
      status: "error", error: errorMessage(e).slice(0, 300),
    }).catch(() => 0);
    return out;
  }
}

// ---------------------------------------------------------------- memory + saved events

async function liveCrudAction(action: string, admin: SupabaseClient, profile: ProfRow, body: Record<string, unknown>): Promise<unknown> {
  if (action === "memory_list") {
    const { data, error } = await admin.from("user_memory").select("id, fact, source, created_at")
      .eq("profile_id", profile.id).order("created_at", { ascending: false }).limit(50);
    if (error) throw error;
    return { items: data ?? [] };
  }
  if (action === "memory_save") {
    const fact = safeString(body.fact).replace(/\s+/g, " ").trim().slice(0, 200);
    if (fact.length < 2) throw new ActionError("invalid_fact", "Write a short fact to remember", 400);
    const { count } = await admin.from("user_memory").select("id", { count: "exact", head: true }).eq("profile_id", profile.id);
    if ((count ?? 0) >= 50) throw new ActionError("memory_full", "You can keep up to 50 remembered facts", 400);
    const { data: dup } = await admin.from("user_memory").select("id").eq("profile_id", profile.id).eq("fact", fact).maybeSingle();
    if (dup) return { item: dup, duplicate: true };
    const source = body.source === "settings" ? "settings" : "ask";
    const { data, error } = await admin.from("user_memory").insert({ profile_id: profile.id, fact, source }).select("id, fact, source, created_at").single();
    if (error) throw error;
    return { item: data };
  }
  if (action === "memory_delete") {
    const id = String(body.id ?? "");
    const { error } = await admin.from("user_memory").delete().eq("id", id).eq("profile_id", profile.id);
    if (error) throw error;
    return { ok: true };
  }
  const eventCols="id,title,event_date,purpose,window_start,window_end,client_id,remind,remind_20m,remind_evening,timezone,created_at";
  if (action === "saved_event_list") {
    const from = DateTime.utc().minus({ days: 2 }).toISODate()!;
    const { data,error } = await admin.from("saved_events").select(eventCols)
      .eq("profile_id",profile.id).gte("event_date",from).order("event_date").limit(100);
    if(error) throw error;
    return {items:data??[]};
  }
  if (action === "saved_event_save") {
    const title=safeString(body.title).trim().slice(0,120),eventDate=String(body.event_date??"");
    if(!title || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || !DateTime.fromISO(eventDate,{zone:"UTC"}).isValid) {
      throw new ActionError("invalid_event","A title and a valid date are needed",400);
    }
    const t=(v:unknown):string|null=>{
      if(v==null || v==="") return null;
      if(typeof v!=="string" || !/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(v)) throw new ActionError("invalid_event_time","Use a valid local HH:mm time",400);
      const [h,m]=v.split(":");return h.padStart(2,"0")+":"+m;
    };
    const start=t(body.window_start),end=t(body.window_end);
    if(!start&&end)throw new ActionError("invalid_event_time","A start time is required",400);
    if(body.remind_20m!==undefined && typeof body.remind_20m!=="boolean" || body.remind_evening!==undefined && typeof body.remind_evening!=="boolean") throw new ActionError("invalid_reminder","Choose valid reminder settings",400);
    const explicitFlags=body.remind_20m!==undefined || body.remind_evening!==undefined;
    const remind20m=explicitFlags?body.remind_20m===true:body.remind===true&&!!start;
    const remindEvening=explicitFlags&&body.remind_evening===true;
    if(remind20m&&!start)throw new ActionError("missing_event_time","20-minute reminders need a start time",400);
    const clientId=safeString(body.client_id).slice(0,64)||crypto.randomUUID();
    const {data:prior,error:pre}=await admin.from("saved_events").select("timezone").eq("profile_id",profile.id).eq("client_id",clientId).maybeSingle();
    if(pre)throw pre;
    if(body.timezone!=null&&!validTimezone(body.timezone))throw new ActionError("timezone_required","Use a valid event timezone",400);
    const tz=validTimezone(body.timezone)??validTimezone(prior?.timezone)??validTimezone(profile.current_timezone);
    if((remind20m||remindEvening)&&!tz)throw new ActionError("timezone_required","Set the event timezone before enabling reminders",400);
    if(tz&&start&&!DateTime.fromISO(eventDate+"T"+start,{zone:tz}).isValid)throw new ActionError("invalid_event_time","This local time is unavailable",400);
    const row={profile_id:profile.id,title,event_date:eventDate,purpose:safeString(body.purpose).slice(0,40)||null,
      window_start:start,window_end:end,client_id:clientId,timezone:tz,remind:remind20m||remindEvening,remind_20m:remind20m,remind_evening:remindEvening};
    const {data,error}=await admin.from("saved_events").upsert(row,{onConflict:"profile_id,client_id"}).select(eventCols).single();
    if(error)throw error;
    if(!data)throw new ActionError("event_save_failed","Could not save event",500);
    return {ok:true,item:data};
  }
  if (action === "saved_event_delete") {
    let q=admin.from("saved_events").delete().eq("profile_id",profile.id);
    if(body.id && UUID_RE.test(String(body.id)))q=q.eq("id",String(body.id));
    else if(body.client_id)q=q.eq("client_id",String(body.client_id));
    else throw new ActionError("missing_id","Valid id or client_id required",400);
    const {data,error}=await q.select("id");
    if(error)throw error;
    if(!data?.length)throw new ActionError("event_not_found","Saved event not found",404);
    return {ok:true};
  }
  throw new ActionError("unknown_action", "Unknown action", 400);
}

export const LIVE_ACTIONS = new Set([
  "explain_get", "daily_context_get", "memory_list", "memory_save", "memory_delete",
  "saved_event_list", "saved_event_save", "saved_event_delete", "reading_chapter",
]);

async function handleLiveAction(action: string, supabase: SupabaseClient, admin: SupabaseClient, profile: ProfRow, body: Record<string, unknown>) {
  if (action === "explain_get") return await explainTerm(admin, supabase, profile, body);
  if (action === "reading_chapter") {
    // v4: write a life chapter (and its neighbours) the first time it is opened.
    const readingId = String(body.pack_id ?? body.reading_id ?? "");
    const chapterId = Number(body.chapter_id);
    if (!readingId || !Number.isInteger(chapterId)) throw new ActionError("missing_id", "pack_id and chapter_id required", 400);
    const { data: r } = await admin.from("readings").select("id, profile_id, status").eq("id", readingId).maybeSingle();
    if (!r || (r as { profile_id: string }).profile_id !== profile.id) throw new ActionError("not_found", "Reading not found", 404);
    // Free plans see only the current + next chapter, which part B already wrote.
    if (!(await getSubscriptionAccess(admin, profile.id)).isPro) throw new ActionError("pro_required", "Pro unlocks every chapter", 402);
    return await writeChaptersV4(admin, readingId, chapterId);
  }
  if (action === "daily_context_get") {
    const locale = requestLocale(body, profile);
    const tz = profile.current_timezone ?? "Asia/Kolkata";
    const date = todayInTimezone(tz);
    const rawBi = await resolveBirthInputForRequest(supabase, profile.id, body);
    const bi = rawBi ? await ensureBirthPlacePrecision(supabase, rawBi) : null;
    const scope = await resolveChatScope(supabase, profile.id, body);
    const subject = scope.isFriend && bi ? await chartSubjectName(admin, profile, bi) : null;
    const r = await getDailyContext(admin, profile, bi, locale, date, { generate: true, subject });
    const { good, caution } = todayWindows(profile, date);
    return {
      date, locale, source: r?.source ?? "none", summary: r?.summary ?? null,
      windows: { good: good.slice(0, 2), caution: caution.slice(0, 1) },
    };
  }
  return await liveCrudAction(action, admin, profile, body);
}

// ---------------------------------------------------------------- streaming Ask (SSE)

function sseHeaders(cors: Record<string, string>): Record<string, string> {
  return { ...cors, "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" };
}

const ASK_STREAM_NOTE: Record<AppLocale, string> = {
  en: "Traditional timing is one view; check the practical side too.",
  te: "సంప్రదాయ టైమింగ్ ఒక దృష్టి మాత్రమే; ప్రాక్టికల్ విషయాలు కూడా చూసుకోండి.",
  hi: "पारंपरिक समय एक नज़रिया है; व्यावहारिक बातें भी ज़रूर देखिए।",
};

/**
 * Streamed Ask. Events: `meta` (session + live windows), `delta` (guarded text to append),
 * `done` (the saved card, chips, remember candidates, timings), `error`. The saved answer is
 * exactly the text the user saw.
 */
export async function askStreamResponse(
  supabase: SupabaseClient,
  user: User,
  body: Record<string, unknown>,
  admin: SupabaseClient,
  cors: Record<string, string>,
): Promise<Response> {
  const t0 = Date.now();
  const profile = requireProfile(await getProfileForUser(supabase, user), "ask_stream");
  if (typeof body.locale === "string" && body.locale) {
    const asked = normalizeLocale(body.locale);
    const saved = normalizeLocale(String(profile.language_code ?? "te"));
    if (asked !== saved) {
      const acc = await getSubscriptionAccess(supabase, profile.id);
      if (!acc.isPro) body.locale = saved;
    }
  }
  const p = await prepareAsk(supabase, admin, profile, body);
  const { locale, question, targetDate, access, askQuotaResult, askQuota, bi, scope, sessionId, chartRole, chartLabel, history } = p;
  const loc: AskProLocale = locale === "te" || locale === "hi" ? locale : "en";
  const tz = profile.current_timezone ?? "Asia/Kolkata";
  const lat = profile.current_lat != null ? Number(profile.current_lat) : DEFAULT_LAT;
  const lng = profile.current_lng != null ? Number(profile.current_lng) : DEFAULT_LNG;
  const enc = new TextEncoder();

  // Resolve optional partner chart for bond_synastry tool grounding.
  let partnerBi: BioRow | null = null;
  let partnerName: string | null = null;
  try {
    if (scope.isFriend) {
      // Reading a friend/partner chart: pass the user's own chart as the comparison pair.
      partnerBi = await getLatestBirthInput(supabase, profile.id);
      partnerName = profile.display_name ? String(profile.display_name).trim().split(/\s+/)[0] : "You";
    } else {
      const { data: link } = await admin
        .from("partner_links")
        .select("owner_profile_id, partner_profile_id, partner_name, partner_birth_input_id")
        .or(`owner_profile_id.eq.${profile.id},partner_profile_id.eq.${profile.id}`)
        .eq("status", "linked")
        .limit(1)
        .maybeSingle();
      if (link) {
        const l = link as { owner_profile_id: string; partner_profile_id?: string | null; partner_name?: string | null; partner_birth_input_id?: string | null };
        if (l.partner_birth_input_id) {
          const { data: pbi } = await admin.from("birth_inputs").select("*").eq("id", l.partner_birth_input_id).maybeSingle();
          if (pbi) partnerBi = pbi as BioRow;
        } else {
          const otherId = l.owner_profile_id === profile.id ? l.partner_profile_id : l.owner_profile_id;
          if (otherId) partnerBi = await getLatestBirthInput(admin, otherId).catch(() => null);
        }
        partnerName = l.partner_name ? String(l.partner_name).trim() : "Partner";
      }
    }
  } catch { /* partner synastry is optional */ }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          closed = true;
        }
      };

      send("meta", {
        sessionId,
        locale: loc,
        targetDate,
        chartRole,
        chartLabel,
        prepMs: Date.now() - t0,
      });

      let shown = "";
      let firstShownMs: number | null = null;
      const emit = (t: string) => {
        if (!t) return;
        if (firstShownMs == null) firstShownMs = Date.now() - t0;
        shown += t;
        send("delta", { t });
      };

      try {
        // 1. Input-only guardrail (prompt injection & acute self-harm crisis ONLY).
        const guard = checkAskInputGuard(question, loc);
        if (guard.kind !== "allow") {
          await releaseQuota(admin, profile.id, "ask", askQuotaResult.key);
          askQuota.remaining = askQuota.remaining == null ? null : askQuota.remaining + 1;
          emit(guard.text);
          const { data: saved } = await supabase.from("chat_messages").insert({
            session_id: sessionId,
            profile_id: profile.id,
            role: "assistant",
            content: guard.text,
            payload: { v: ASK_PRO_STREAM_VERSION, guard: guard.kind, locale: loc },
          }).select("id").single();
          await supabase.from("chat_sessions").update({ updated_at: new Date().toISOString(), language_code: loc })
            .eq("id", sessionId).eq("profile_id", profile.id);
          send("done", {
            sessionId,
            answerId: (saved as { id: string } | null)?.id ?? null,
            text: guard.text,
            directAnswer: guard.text,
            blocks: null,
            locale: loc,
            timing: { first_shown_ms: firstShownMs, total_ms: Date.now() - t0 },
            askAccess: { planCode: askQuota.planCode, freeRemainingToday: askQuota.remaining, isPlus: access.isPlus, isPro: access.isPro },
            access: buildAccessPayload(access),
          });
          return;
        }

        if (!bi) {
          await releaseQuota(admin, profile.id, "ask", askQuotaResult.key);
          send("error", {
            error: loc === "te"
              ? "దయచేసి ముందుగా మీ పుట్టిన వివరాలను సేవ్ చేయండి."
              : loc === "hi"
                ? "कृपया पहले अपना जन्म विवरण सहेजें।"
                : "Please add your birth details first to ask about your chart.",
            error_code: "no_birth_input",
            retryable: false,
            shown: false,
          });
          return;
        }

        // 2. Single-pass unfiltered token-by-token Pro streaming with Vedic + Calendar + Bond tools.
        const result = await runAskProStream({
          bi,
          partnerBi,
          partnerName,
          question,
          locale: loc,
          chartRole,
          chartLabel,
          targetDate,
          now: Date.now(),
          lat,
          lng,
          zone: tz,
          history,
          promptKey: `askpro2:${bi.id}:${targetDate}:${loc}`,
          onStatus: (phase, tools) => send("status", { phase, tools }),
          onDelta: (delta) => emit(delta),
        });

        send("blocks", result.blocks);

        const usage = {
          input_tokens: result.usage.input_tokens,
          cached_tokens: result.usage.cached_tokens,
          cache_write_tokens: 0,
          output_tokens: result.usage.output_tokens,
          reasoning_tokens: result.usage.reasoning_tokens,
          total_tokens: result.usage.input_tokens + result.usage.output_tokens,
        };
        const timing = {
          first_shown_ms: firstShownMs,
          first_token_ms: result.firstTokenMs,
          total_ms: Date.now() - t0,
        };
        await logLlmCall(admin, {
          job_id: null,
          profile_id: profile.id,
          purpose: "ask",
          model: "gpt-6-luna",
          locale: loc,
          status: "completed",
          usage: usage as never,
          latency_ms: timing.total_ms,
          meta: {
            v: ASK_PRO_STREAM_VERSION,
            rounds: result.rounds,
            tools: result.tools,
            chartRole,
            cost_usd: Math.round(result.usage.cost * 1e5) / 1e5,
          },
        }).catch(() => 0);

        const { data: saved, error: saveErr } = await supabase.from("chat_messages").insert({
          session_id: sessionId,
          profile_id: profile.id,
          role: "assistant",
          content: result.text,
          payload: {
            v: ASK_PRO_STREAM_VERSION,
            blocks: result.blocks,
            timing,
            tools: result.tools,
            locale: loc,
            targetDate,
            chartRole,
            chartLabel,
          },
        }).select("id").single();
        if (saveErr) throw saveErr;

        await supabase.from("chat_sessions").update({
          updated_at: new Date().toISOString(),
          language_code: loc,
          chart_scope: chartRole,
          chart_label: chartLabel,
        }).eq("id", sessionId).eq("profile_id", profile.id);

        send("done", {
          sessionId,
          birthInputId: scope.birthInputId,
          answerId: (saved as { id: string }).id,
          text: result.text,
          directAnswer: result.text,
          blocks: result.blocks,
          timing,
          locale: loc,
          chartRole,
          chartLabel,
          askAccess: { planCode: askQuota.planCode, freeRemainingToday: askQuota.remaining, isPlus: access.isPlus, isPro: access.isPro },
          access: buildAccessPayload(access),
        });
      } catch (e) {
        const em = errorMessage(e).slice(0, 240);
        await releaseQuota(admin, profile.id, "ask", askQuotaResult.key).catch(() => {});
        await logLlmCall(admin, {
          job_id: null,
          profile_id: profile.id,
          purpose: "ask",
          model: "gpt-6-luna",
          locale: loc,
          status: "error",
          error: em,
          latency_ms: Date.now() - t0,
          meta: { v: ASK_PRO_STREAM_VERSION, stream: true, shown: Boolean(shown) },
        }).catch(() => 0);
        await logAppEvent(admin, profile.id, "api", "error", em, e instanceof Error ? e.stack ?? "" : "", { action: "ask_stream" }).catch(() => {});
        send("error", {
          error: loc === "te"
            ? "సమాధానం పొందడంలో తాత్కాలిక అంతరాయం కలిగింది. దయచేసి మళ్ళీ ప్రయత్నించండి."
            : loc === "hi"
              ? "उत्तर प्राप्त करने में अस्थायी समस्या आई। कृपया फिर से प्रयास करें।"
              : "Could not complete the response right now. Tap retry to try again.",
          error_code: "llm_unavailable",
          retryable: true,
          shown: Boolean(shown),
        });
      } finally {
        closed = true;
        try {
          controller.close();
        } catch { /* already closed */ }
      }
    },
  });
  return new Response(stream, { headers: sseHeaders(cors) });
}

// ---------------------------------------------------------------- push hooks (injected by index.ts)

const PROFILE_COLS = "id, current_city, current_timezone, current_lat, current_lng, display_name, language_code, explanation_mode";

/** Morning brief line from the daily context summary (generated on time; null = template). */
/**
 * Morning brief line: the reading's own card for today (already written to the engine's day
 * verdict), so the alert says what Today says. No extra model call; template copy when the
 * day is not written yet.
 */
export async function pushBriefLine(admin: SupabaseClient, profileId: string, localeRaw: string, dateStr: string): Promise<{ title?: string; line?: string; verdict?: PushVerdict | null } | null> {
  const { data: prof } = await admin.from("profiles").select(PROFILE_COLS).eq("id", profileId).maybeSingle();
  if (!prof) return null;
  const bi = await getLatestBirthInput(admin, profileId).catch(() => null);
  if (!bi) return null;
  const locale = normalizeLocale(localeRaw);
  const pack = await loadBirthPack(admin, prof as ProfRow, bi, locale, dateStr).catch(() => null);
  const card = packTodayCard(pack, dateStr);
  const line = card ? safeString(card.one_line) : "";
  return line ? { line } : null;
}

/** The one day verdict for a profile's own chart (calendar.ts scoreDay), for push. No LLM. */
export async function pushVerdict(admin: SupabaseClient, profileId: string, dateStr: string): Promise<PushVerdict | null> {
  const { data: prof } = await admin.from("profiles").select(PROFILE_COLS).eq("id", profileId).maybeSingle();
  if (!prof) return null;
  const bi = await getLatestBirthInput(admin, profileId).catch(() => null);
  if (!bi) return null;
  const cal = calendarDayForBirth(bi as unknown as BioLite, prof as ProfRow, dateStr);
  return cal ? { tone: cal.tone, best: cal.best, best_kind: cal.best_kind } : null;
}

export async function pushSavedEvents(admin: SupabaseClient, profileId: string, dateStr: string) {
  // Look one day on either side; the saved event's own IANA timezone determines
  // the absolute due instant, not the current device or profile location.
  const date=DateTime.fromISO(dateStr,{zone:"UTC"});
  if(!date.isValid)return [];
  const {data,error}=await admin.from("saved_events").select("id,title,event_date,window_start,window_end,timezone,remind_20m,remind_evening")
    .eq("profile_id",profileId).gte("event_date",date.minus({days:1}).toISODate()!).lte("event_date",date.plus({days:2}).toISODate()!)
    .or("remind_20m.eq.true,remind_evening.eq.true").not("timezone","is",null).limit(100);
  if(error)throw error;
  return (data??[]).filter(e=>validTimezone(e.timezone)) as {id:string;title:string;event_date:string;window_start:string|null;window_end:string|null;timezone:string;remind_20m:boolean;remind_evening:boolean}[];
}
