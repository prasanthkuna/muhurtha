/**
 * Web Push (RFC 8030/8291/8292) — 10× Notification Engine for the Muhūrta PWA.
 * - Subscriptions live in public.push_subscriptions (service-role access only).
 * - pg_cron calls `push_dispatch` every 5 minutes; due alerts are computed live from the
 *   subscriber's saved city & natal chart (zero extra LLM calls, concurrent batches of 20).
 * - Smart Silence skips routine pings when /today was already opened recently.
 * - Every delivery persists title, body, url, category, and retry state in push_deliveries
 *   to power the 14-day In-App Notification Inbox and bounded 429/5xx retries.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import * as webpush from "jsr:@negrel/webpush@0.3";
import { divideDaylight, goodAndCautionWindows, sunriseSunset } from "./solar.ts";
import { dayWindows, quickDayFacts, type QuickDayFacts } from "./panchanga.ts";
import { scoreDay } from "./calendar.ts";
import { festivalsBetween } from "./festivals.ts";
import { grahasAt, natalGrahas, type GrahaKey } from "./grahas.ts";

export type PushLocale = "en" | "te" | "hi";
export type PushPreset = "essential" | "balanced" | "full";
export type PushCategory =
  | "brief"
  | "transit"
  | "caution"
  | "window"
  | "ritual"
  | "bond"
  | "milestone"
  | "system";

export type PushKind =
  | "test"
  | "daily_brief"
  | "good_window"
  | "rahu_heads_up"
  | "chapter_change"
  | "child_milestone"
  | "friend_birthday"
  | "weekly_outlook"
  | "reading_ready"
  | "bond_month_ready"
  | "bond_heads_up"
  | "saved_event"
  | "dasha_change"
  | "monthly_outlook"
  | "purpose_opportunity"
  | "caution_period"
  | "exact_transit"
  | "vrata_prep";

export type PushPrefs = {
  daily: boolean;
  good: boolean;
  rahu: boolean;
  chapter: boolean;
  child: boolean;
  friends: boolean;
  weekly: boolean;
  /** Bond: monthly couple guide + day-before heads-up for key couple days */
  bond: boolean;
  /** Day-before reminder for events the user saved ("Remind me"). */
  events: boolean;
  /** Monthly outlook on the 1st. */
  monthly: boolean;
  /** A favourable day is coming for a purpose the user follows. */
  purpose: boolean;
  /** Evening-before note for a quieter (Chandrashtama) stretch. */
  caution: boolean;
  /** Rare exact natal transit hits (Venus/Jupiter/Mars within 1.5 deg of 1st/7th/10th). */
  transit?: boolean;
  /** Night-before Ekadashi / Purnima / Pradosham / Sankashti prep. */
  ritual?: boolean;
};

export const PRESET_PREFS: Record<PushPreset, PushPrefs> = {
  essential: {
    daily: false,
    good: false,
    rahu: false,
    chapter: true,
    child: true,
    friends: false,
    weekly: false,
    bond: true,
    events: true,
    monthly: true,
    purpose: false,
    caution: true,
    transit: true,
    ritual: false,
  },
  balanced: {
    daily: true,
    good: false,
    rahu: false,
    chapter: true,
    child: true,
    friends: false,
    weekly: false,
    bond: true,
    events: true,
    monthly: true,
    purpose: true,
    caution: true,
    transit: true,
    ritual: true,
  },
  full: {
    daily: true,
    good: true,
    rahu: true,
    chapter: true,
    child: true,
    friends: true,
    weekly: true,
    bond: true,
    events: true,
    monthly: true,
    purpose: true,
    caution: true,
    transit: true,
    ritual: true,
  },
};

export const DEFAULT_PUSH_PREFS: PushPrefs = { ...PRESET_PREFS.balanced };

/** Legacy optional hook (kept for API compatibility; cron no longer blocks on LLM). */
export type BriefLineFn = (
  admin: SupabaseClient,
  profileId: string,
  locale: PushLocale,
  dateStr: string,
) => Promise<{ title?: string; line?: string; verdict?: PushVerdict | null } | null>;

export type PushVerdict = {
  tone: "supportive" | "mixed" | "rest";
  best: { start: string; end: string } | null;
  best_kind?: "go" | "calm";
};

export type VerdictFn = (admin: SupabaseClient, profileId: string, dateStr: string) => Promise<PushVerdict | null>;

export type SavedEventsFn = (
  admin: SupabaseClient,
  profileId: string,
  dateStr: string,
) => Promise<{ id: string; title: string; event_date: string; window_start: string | null; window_end: string | null }[]>;

export type ChartMomentsFn = (
  admin: SupabaseClient,
  ownerProfileId: string,
  tz: string,
  dateStr: string,
  locale: string | null,
  prefs: { chapter: boolean; child: boolean; friends: boolean },
  goodWindowText: string,
) => Promise<
  { key: string; kind: "chapter_change" | "child_milestone" | "friend_birthday" | "dasha_change"; title: string; body: string; url: string; image: string }[]
>;

export type BondMomentsFn = (
  admin: SupabaseClient,
  profileId: string,
  tz: string,
  dateStr: string,
  locale: PushLocale,
) => Promise<{ key: string; title: string; body: string; url: string }[]>;

export type PlanMoment = {
  key: string;
  kind: "monthly_outlook" | "purpose_opportunity" | "caution_period";
  at: string;
  title: string;
  body: string;
  url: string;
};

export type PlanMomentsFn = (
  admin: SupabaseClient,
  profileId: string,
  tz: string,
  dateStr: string,
  locale: PushLocale,
  prefs: PushPrefs,
) => Promise<PlanMoment[]>;

const DEFAULT_BRIEF_LOCAL = "06:45";
const DEFAULT_QUIET_START = "21:30";
const DEFAULT_QUIET_END = "06:30";
const EVENT_LOCAL = "19:00";
const VRATA_LOCAL = "19:30";
const CHANDRA_LOCAL = "20:00";
const TRANSIT_LOCAL = "08:30";
const CHART_MOMENT_LOCAL = "08:00";
const BOND_LOCAL = "19:30";
const WEEKLY_LOCAL = "19:00";
const PLAN_SLOTS = ["08:00", "18:00", "20:00"] as const;

const GOLDEN_LEAD_MINUTES = 20;
const RAHU_LEAD_MINUTES = 10;
const DUE_LOOKBACK_MS = 12 * 60 * 1000;
const NEW_SUBSCRIPTION_GRACE_MS = 60 * 60 * 1000;
const SMART_SILENCE_MS = 6 * 60 * 60 * 1000;
const MAX_FAILURES = 5;
const MAX_RETRIES = 3;
const RETRY_BACKOFF_MIN = [10, 30, 90] as const;
const DISPATCH_CONCURRENCY = 20;

const PRESET_DAILY_CAP: Record<PushPreset, number> = {
  essential: 1,
  balanced: 2,
  full: 3,
};

const KIND_PRIORITY: Record<PushKind, number> = {
  test: 0,
  reading_ready: 0,
  bond_month_ready: 0,
  dasha_change: 1,
  chapter_change: 1,
  exact_transit: 2,
  caution_period: 2,
  daily_brief: 3,
  saved_event: 3,
  vrata_prep: 4,
  bond_heads_up: 4,
  child_milestone: 4,
  purpose_opportunity: 5,
  good_window: 5,
  monthly_outlook: 5,
  friend_birthday: 6,
  rahu_heads_up: 6,
  weekly_outlook: 7,
};

const ROUTINE_KINDS = new Set<PushKind>(["daily_brief", "good_window", "rahu_heads_up", "weekly_outlook"]);

export function kindCategory(kind: PushKind): PushCategory {
  switch (kind) {
    case "daily_brief":
    case "weekly_outlook":
    case "monthly_outlook":
      return "brief";
    case "exact_transit":
    case "dasha_change":
    case "chapter_change":
      return "transit";
    case "caution_period":
    case "rahu_heads_up":
      return "caution";
    case "good_window":
    case "purpose_opportunity":
      return "window";
    case "vrata_prep":
    case "saved_event":
      return "ritual";
    case "bond_heads_up":
    case "bond_month_ready":
      return "bond";
    case "child_milestone":
    case "friend_birthday":
      return "milestone";
    default:
      return "system";
  }
}

function collapseTag(kind: PushKind): string {
  switch (kindCategory(kind)) {
    case "brief": return "muh-daily";
    case "window": return "muh-window";
    case "transit": return "muh-transit";
    case "caution": return "muh-caution";
    case "ritual": return "muh-ritual";
    case "bond": return "muh-bond";
    case "milestone": return "muh-milestone";
    default: return "muh-system";
  }
}

/** Strict width guard: Indic scripts (TE/HI) render ~22% wider on Android/iOS lock screens. */
export function clipTitle(raw: string, l: PushLocale): string {
  const clean = raw.replace(/\s+/g, " ").trim();
  const max = l === "en" ? 38 : 34;
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).trimEnd() + "…";
}

export function clipBody(raw: string, l: PushLocale): string {
  const clean = raw.replace(/\s+/g, " ").trim();
  const max = l === "en" ? 110 : 95;
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).trimEnd() + "…";
}

export type SubscriptionRow = {
  id: string;
  profile_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  locale: string | null;
  timezone: string | null;
  prefs: Partial<PushPrefs> | null;
  failure_count: number | null;
  created_at?: string | null;
  preset?: PushPreset | null;
  brief_local_time?: string | null;
  quiet_start?: string | null;
  quiet_end?: string | null;
  paused_until?: string | null;
  last_opened_today_at?: string | null;
};

export type NotificationPayload = {
  title: string;
  body: string;
  icon: string;
  badge: string;
  image?: string;
  tag: string;
  renotify: boolean;
  url: string;
  lang: PushLocale;
  timestamp: number;
  actions: { action: string; title: string; url: string }[];
  kind: PushKind;
  category?: PushCategory;
  nid?: string;
  sid?: string;
};

export type SendResult = {
  subscriptionId: string;
  ok: boolean;
  status: number | null;
  gone: boolean;
  retryable: boolean;
  error?: string;
  host: string;
};

export type DueEvent = {
  key: string;
  at: number;
  urgency: "high" | "normal" | "low";
  ttl: number;
  payload: NotificationPayload;
};

function b64urlToBytes(s: string): Uint8Array {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function bytesToB64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function vapidJson(): webpush.ExportedVapidKeys | null {
  const raw = Deno.env.get("VAPID_KEYS_JSON") ?? "";
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as webpush.ExportedVapidKeys;
    return parsed?.publicKey?.x && parsed?.privateKey?.d ? parsed : null;
  } catch {
    return null;
  }
}

export function pushConfigured(): boolean {
  return vapidJson() !== null;
}

export function vapidPublicKey(): string | null {
  const keys = vapidJson();
  if (!keys?.publicKey.x || !keys.publicKey.y) return null;
  const x = b64urlToBytes(keys.publicKey.x);
  const y = b64urlToBytes(keys.publicKey.y);
  const out = new Uint8Array(65);
  out[0] = 4;
  out.set(x, 1);
  out.set(y, 33);
  return bytesToB64url(out);
}

let appServerPromise: Promise<webpush.ApplicationServer> | null = null;
function appServer(): Promise<webpush.ApplicationServer> {
  if (!appServerPromise) {
    const keys = vapidJson();
    if (!keys) throw new Error("VAPID keys are not configured");
    appServerPromise = (async () =>
      await webpush.ApplicationServer.new({
        contactInformation: Deno.env.get("VAPID_SUBJECT") ?? "https://muhurtha-app.vercel.app",
        vapidKeys: await webpush.importVapidKeys(keys, { extractable: false }),
      }))();
    appServerPromise.catch(() => {
      appServerPromise = null;
    });
  }
  return appServerPromise;
}

function endpointHost(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return "invalid";
  }
}

/** Clean Web Push send — no global fetch monkey-patch; reads HTTP status directly from PushMessageError. */
export async function sendToSubscription(
  sub: Pick<SubscriptionRow, "id" | "endpoint" | "p256dh" | "auth">,
  payload: NotificationPayload,
  opts: { ttl: number; urgency: "high" | "normal" | "low"; topic?: string },
): Promise<SendResult> {
  const host = endpointHost(sub.endpoint);
  try {
    const server = await appServer();
    const subscriber = server.subscribe({
      endpoint: sub.endpoint,
      keys: { p256dh: sub.p256dh, auth: sub.auth },
    });
    await subscriber.pushTextMessage(JSON.stringify(payload), {
      ttl: opts.ttl,
      urgency: opts.urgency === "high"
        ? webpush.Urgency.High
        : opts.urgency === "low"
        ? webpush.Urgency.Low
        : webpush.Urgency.Normal,
      topic: opts.topic?.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || undefined,
    });
    return { subscriptionId: sub.id, ok: true, status: 201, gone: false, retryable: false, host };
  } catch (e) {
    if (e instanceof webpush.PushMessageError) {
      const status = e.response.status;
      const text = await e.response.text().catch(() => "");
      const gone = status === 404 || status === 410;
      const retryable = status === 429 || status >= 500;
      return {
        subscriptionId: sub.id,
        ok: false,
        status,
        gone,
        retryable,
        error: `${status} ${text}`.slice(0, 300),
        host,
      };
    }
    return {
      subscriptionId: sub.id,
      ok: false,
      status: null,
      gone: false,
      retryable: true,
      error: (e instanceof Error ? e.message : String(e)).slice(0, 300),
      host,
    };
  }
}

function loc(raw: string | null | undefined): PushLocale {
  return raw === "en" || raw === "hi" ? raw : "te";
}

function normalizePreset(raw: unknown): PushPreset {
  return raw === "essential" || raw === "full" ? raw : "balanced";
}

function validHm(raw: unknown, fallback: string): string {
  const s = typeof raw === "string" ? raw.trim() : "";
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : fallback;
}

function clock12(hm: string): string {
  const [hStr, mStr] = hm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hm;
  const ap = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return m === 0 ? `${h12} ${ap}` : `${h12}:${String(m).padStart(2, "0")} ${ap}`;
}

function fmtRange(start: string, end: string): string {
  return `${clock12(start)}–${clock12(end)}`;
}

type Tone = PushVerdict["tone"] | null;

const COPY = {
  en: {
    testTitle: "Muhūrta alerts are live ✦",
    testBody: "Smart timing alerts work on this phone. Quiet hours & Smart Silence are active.",
    dailyTitle: (tone: Tone, tara: string | null) =>
      tone === "supportive"
        ? (tara ? `${tara} Tara · Strong day` : "Strong chart alignment today")
        : tone === "rest"
        ? "Keep today light & unhurried"
        : tone === "mixed"
        ? "Steady day · finish what's started"
        : "Your Muhūrta timing is ready",
    dailyBody: (tone: Tone, best: string, rahu: string) =>
      tone === "rest"
        ? `Calm window ${best}. Skip big starts. Rahu ${rahu}.`
        : tone === "mixed"
        ? `Best window ${best} for follow-ups. Rahu ${rahu}.`
        : `Peak window ${best} for key moves. Rahu ${rahu}.`,
    goodTitle: (t: string) => `Golden window opens at ${t}`,
    goodBody: (range: string) => `${range} — Abhijit/Amrit stretch. Put today's #1 move here.`,
    rahuTitle: (t: string) => `Rahu Kalam begins at ${t}`,
    rahuBody: (range: string) => `${range}. Pause new launches; routine work is fine.`,
    weeklyTitle: "Your week's timing map is ready",
    weeklyBody: (rahuLine: string) => `Peak days and Rahu Kalam are set. Monday Rahu: ${rahuLine}.`,
    chandraTitle: "Chandrashtama starts tomorrow",
    chandraBody: "Moon enters your 8th from Janma Rashi. Keep commitments light and skip big launches.",
    vrataTitle: (name: string) => `Tomorrow is ${name}`,
    vrataBody: (name: string) => `Prepare tonight for ${name}. Check sunrise timings and sankalpa in Today.`,
    transitTitle: (planet: string, house: number) =>
      house === 10 ? `${planet} hits your 10th house`
      : house === 7 ? `${planet} touches your 7th house`
      : `${planet} crosses your Lagna`,
    transitBody: (planet: string, house: number) =>
      house === 10 ? `Exact ${planet} alignment on your career degree today. Ideal for pitches & key talks.`
      : house === 7 ? `Exact ${planet} alignment on your partnership degree. Great for agreements & warmth.`
      : `Exact ${planet} alignment on your rising degree today. High visibility & clarity.`,
    openToday: "Open Today",
    openTiming: "See Windows",
    openHouse: (h: number) => `Open ${h === 10 ? "10th" : h === 7 ? "7th" : "1st"} House`,
    quietToday: "Quiet today",
  },
  te: {
    testTitle: "ముహూర్త అలర్ట్స్ సిద్ధంగా ఉన్నాయి ✦",
    testBody: "మీ ఫోన్‌లో అలర్ట్స్ పనిచేస్తున్నాయి. స్మార్ట్ సైలెన్స్ & నిశ్శబ్ద సమయం ఆన్‌లో ఉన్నాయి.",
    dailyTitle: (tone: Tone, tara: string | null) =>
      tone === "supportive"
        ? (tara ? `${tara} తార · శుభ సమయం` : "ఈరోజు మీ జాతకానికి శుభ బలం")
        : tone === "rest"
        ? "ఈరోజు ప్రశాంతంగా సాగనివ్వండి"
        : tone === "mixed"
        ? "మిశ్రమ రోజు · పెండింగ్ పనులకు మంచిది"
        : "ఈరోజు మీ ముహూర్త సమయాలు",
    dailyBody: (tone: Tone, best: string, rahu: string) =>
      tone === "rest"
        ? `ప్రశాంత సమయం ${best}. పెద్ద ఆరంభాలు వద్దు. రాహు ${rahu}.`
        : tone === "mixed"
        ? `మంచి సమయం ${best}. ఉన్న పనులు పూర్తి చేయండి. రాహు ${rahu}.`
        : `శుభ సమయం ${best} ముఖ్య పనులకు. రాహు ${rahu}.`,
    goodTitle: (t: string) => `${t} కు శుభ ముహూర్తం మొదలవుతుంది`,
    goodBody: (range: string) => `${range} — ఈరోజు ముఖ్యమైన పనిని ఈ సమయంలో చేయండి.`,
    rahuTitle: (t: string) => `${t} కు రాహుకాలం మొదలవుతుంది`,
    rahuBody: (range: string) => `${range}. కొత్త ఆరంభాలు ఆపి, మామూలు పనులు చేసుకోండి.`,
    weeklyTitle: "ఈ వారం శుభ సమయాలు సిద్ధం",
    weeklyBody: (rahuLine: string) => `వారమంతా మంచి టైమ్స్ రెడీ. సోమవారం రాహుకాలం: ${rahuLine}.`,
    chandraTitle: "రేపు చంద్రాష్టమం మొదలవుతుంది",
    chandraBody: "చంద్రుడు మీ అష్టమ రాశిలోకి వస్తున్నారు. రేపు పెద్ద నిర్ణయాలు వాయిదా వేసి ప్రశాంతంగా ఉండండి.",
    vrataTitle: (name: string) => `రేపు ${name}`,
    vrataBody: (name: string) => `${name} కోసం ఈ రాత్రే సిద్ధం చేసుకోండి. సూర్యోదయ సమయం యాప్‌లో చూడండి.`,
    transitTitle: (planet: string, house: number) =>
      house === 10 ? `మీ దశమ స్థానంలో ${planet} సంచారం`
      : house === 7 ? `మీ సప్తమ స్థానంలో ${planet} సంచారం`
      : `మీ లగ్నంపై ${planet} సంచారం`,
    transitBody: (planet: string, house: number) =>
      house === 10 ? `ఈరోజు ${planet} మీ కెరీర్ అంశాన్ని తాకుతున్నారు. చర్చలు, ఆఫర్స్‌కు అద్భుత సమయం.`
      : house === 7 ? `ఈరోజు ${planet} మీ భాగస్వామ్య అంశాన్ని తాకుతున్నారు. ఒప్పందాలకు శుభ సమయం.`
      : `ఈరోజు ${planet} మీ లగ్న డిగ్రీపై ఉన్నారు. స్పష్టత, ఆత్మవిశ్వాసం పెరుగుతాయి.`,
    openToday: "ఈరోజు చూడండి",
    openTiming: "సమయాలు చూడండి",
    openHouse: (h: number) => `${h}వ ఇల్లు చూడండి`,
    quietToday: "ఈరోజు సైలెంట్",
  },
  hi: {
    testTitle: "मुहूर्त अलर्ट सक्रिय हैं ✦",
    testBody: "इस फ़ोन पर अलर्ट काम कर रहे हैं। स्मार्ट साइलेंस और शांत घंटे चालू हैं।",
    dailyTitle: (tone: Tone, tara: string | null) =>
      tone === "supportive"
        ? (tara ? `${tara} तारा · शुभ दिन` : "आज आपकी कुंडली का बल प्रबल है")
        : tone === "rest"
        ? "आज का दिन सहज और शांत रखें"
        : tone === "mixed"
        ? "मिला-जुला दिन · अधूरे काम निपटाएं"
        : "आज के मुहूर्त समय तैयार हैं",
    dailyBody: (tone: Tone, best: string, rahu: string) =>
      tone === "rest"
        ? `शांत समय ${best}। बड़ी शुरुआत टालें। राहु ${rahu}।`
        : tone === "mixed"
        ? `शुभ समय ${best}। चल रहे काम पूरे करें। राहु ${rahu}।`
        : `उत्तम समय ${best} मुख्य कार्यों के लिए। राहु ${rahu}।`,
    goodTitle: (t: string) => `${t} पर शुभ मुहूर्त शुरू होगा`,
    goodBody: (range: string) => `${range} — आज का सबसे महत्वपूर्ण कार्य इसी समय करें।`,
    rahuTitle: (t: string) => `${t} पर राहुकाल शुरू होगा`,
    rahuBody: (range: string) => `${range}। नई शुरुआत रोकें; नियमित काम जारी रखें।`,
    weeklyTitle: "इस सप्ताह का समय मानचित्र तैयार",
    weeklyBody: (rahuLine: string) => `शुभ दिन और राहुकाल तैयार हैं। सोमवार राहुकाल: ${rahuLine}।`,
    chandraTitle: "कल चंद्राष्टम शुरू हो रहा है",
    chandraBody: "चंद्रमा आपकी अष्टम राशि में प्रवेश करेंगे। कल बड़े निर्णय टालें और सहज रहें।",
    vrataTitle: (name: string) => `कल ${name} है`,
    vrataBody: (name: string) => `${name} की तैयारी आज रात कर लें। सूर्योदय व संकल्प समय ऐप में देखें।`,
    transitTitle: (planet: string, house: number) =>
      house === 10 ? `आपके दशम भाव पर ${planet} योग`
      : house === 7 ? `आपके सप्तम भाव पर ${planet} योग`
      : `आपके लग्न पर ${planet} का गोचर`,
    transitBody: (planet: string, house: number) =>
      house === 10 ? `आज ${planet} आपके करियर अंश पर हैं। बातचीत, डील या प्रस्तुति के लिए उत्तम।`
      : house === 7 ? `आज ${planet} आपके साझेदारी अंश पर हैं। समझौतों और संवाद के लिए शुभ।`
      : `आज ${planet} आपके लग्न अंश पर हैं। स्पष्टता और आत्मविश्वास बढ़ेगा।`,
    openToday: "आज देखें",
    openTiming: "समय देखें",
    openHouse: (h: number) => `${h === 10 ? "दशम" : h === 7 ? "सप्तम" : "प्रथम"} भाव खोलें`,
    quietToday: "आज शांत रखें",
  },
} as const;

const PLANET_NAMES: Record<PushLocale, Partial<Record<GrahaKey, string>>> = {
  en: { Venus: "Venus", Jupiter: "Jupiter", Mars: "Mars" },
  te: { Venus: "శుక్రుడు", Jupiter: "గురువు", Mars: "కుజుడు" },
  hi: { Venus: "शुक्र", Jupiter: "गुरु", Mars: "मंगल" },
};

function basePayload(kind: PushKind, l: PushLocale, tag?: string): Omit<NotificationPayload, "title" | "body" | "url" | "actions"> {
  return {
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    tag: tag || collapseTag(kind),
    renotify: kind === "good_window" || kind === "rahu_heads_up" || kind === "test" || kind === "dasha_change",
    lang: l,
    timestamp: Date.now(),
    kind,
    category: kindCategory(kind),
  };
}

function testPayload(localeRaw: string | null | undefined): NotificationPayload {
  const l = loc(localeRaw);
  const c = COPY[l];
  return {
    ...basePayload("test", l, "muh-test"),
    title: clipTitle(c.testTitle, l),
    body: clipBody(c.testBody, l),
    image: "/notifications/daily.png",
    url: "/today?focus=windows&src=push_test",
    actions: [
      { action: "today", title: c.openToday, url: "/today?focus=windows&src=push_test" },
      { action: "quiet_today", title: c.quietToday, url: "/settings" },
    ],
  };
}

function angleDiffDeg(a: number, b: number): number {
  const d = Math.abs(((a - b + 540) % 360) - 180);
  return d;
}

/** Deterministic Exact Natal Transit Hit (Venus/Jupiter/Mars within 1.5° of natal Lagna, 7th, or 10th). */
function detectExactTransit(
  birthUtcIso: string | null | undefined,
  birthLat: number | null | undefined,
  birthLng: number | null | undefined,
  dateStr: string,
  tz: string,
  l: PushLocale,
): DueEvent | null {
  if (!birthUtcIso || birthLat == null || birthLng == null) return null;
  const birthDate = new Date(birthUtcIso);
  if (!Number.isFinite(birthDate.getTime())) return null;
  const natal = natalGrahas(birthDate, birthLat, birthLng, true);
  const lagnaLon = natal.lagna?.lon;
  if (lagnaLon == null) return null;
  const noonUtc = DateTime.fromISO(`${dateStr}T12:00:00`, { zone: tz }).toJSDate();
  const transit = grahasAt(noonUtc);
  const targets: { house: 1 | 7 | 10; deg: number; lens: string }[] = [
    { house: 10, deg: (lagnaLon + 270) % 360, lens: "career" },
    { house: 7, deg: (lagnaLon + 180) % 360, lens: "love" },
    { house: 1, deg: lagnaLon % 360, lens: "self" },
  ];
  const planets: GrahaKey[] = ["Jupiter", "Venus", "Mars"];
  for (const p of planets) {
    const tLon = transit[p]?.lon;
    if (tLon == null) continue;
    for (const target of targets) {
      if (angleDiffDeg(tLon, target.deg) <= 1.5) {
        const c = COPY[l];
        const pName = PLANET_NAMES[l][p] ?? p;
        const url = `/me?house=${target.house}&lens=${target.lens}&src=push_transit`;
        const atMs = DateTime.fromISO(`${dateStr}T${TRANSIT_LOCAL}`, { zone: tz }).toMillis();
        return {
          key: `transit:${dateStr}:${p}:h${target.house}`,
          at: atMs,
          urgency: "normal",
          ttl: 6 * 60 * 60,
          payload: {
            ...basePayload("exact_transit", l, "muh-transit"),
            title: clipTitle(c.transitTitle(pName, target.house), l),
            body: clipBody(c.transitBody(pName, target.house), l),
            image: "/notifications/chart.png",
            url,
            actions: [
              { action: "open", title: c.openHouse(target.house), url },
              { action: "quiet_today", title: c.quietToday, url: "/settings" },
            ],
          },
        };
      }
    }
  }
  return null;
}

/** Deterministic Night-Before Vrata / Sacred Day Prep (Ekadashi, Purnima, Pradosham, Sankashti, etc.). */
function detectVrataPrep(
  dateStr: string,
  tz: string,
  lat: number,
  lng: number,
  l: PushLocale,
): DueEvent | null {
  const tomorrow = DateTime.fromISO(dateStr, { zone: tz }).plus({ days: 1 }).toISODate();
  if (!tomorrow) return null;
  const fests = festivalsBetween(tomorrow, tomorrow, { zone: tz, lat, lng });
  const pick = fests.find((f) => f.kind === "vrat") ?? fests[0];
  if (!pick) return null;
  const c = COPY[l];
  const name = pick.name[l] || pick.name.en;
  const url = `/today?ritual=vrata&date=${tomorrow}&src=push_vrata`;
  return {
    key: `vrata:${tomorrow}:${pick.key}`,
    at: DateTime.fromISO(`${dateStr}T${VRATA_LOCAL}`, { zone: tz }).toMillis(),
    urgency: "normal",
    ttl: 10 * 60 * 60,
    payload: {
      ...basePayload("vrata_prep", l, "muh-ritual"),
      title: clipTitle(c.vrataTitle(name), l),
      body: clipBody(c.vrataBody(name), l),
      image: "/notifications/daily.png",
      url,
      actions: [
        { action: "today", title: c.openToday, url },
        { action: "quiet_today", title: c.quietToday, url: "/settings" },
      ],
    },
  };
}

/** Deterministic Night-Before Chandrashtama Heads-Up (Moon entering 8th from Janma Rashi tomorrow). */
function detectChandrashtamaPrep(
  dateStr: string,
  tz: string,
  lat: number,
  lng: number,
  natalNak: string | null,
  natalRashi: string | null,
  l: PushLocale,
): DueEvent | null {
  if (!natalRashi) return null;
  const todayQ = quickDayFacts({ date: dateStr, zone: tz, latitude: lat, longitude: lng, natalNakshatra: natalNak, natalRashi });
  const tomorrow = DateTime.fromISO(dateStr, { zone: tz }).plus({ days: 1 }).toISODate();
  if (!tomorrow) return null;
  const tomorrowQ = quickDayFacts({ date: tomorrow, zone: tz, latitude: lat, longitude: lng, natalNakshatra: natalNak, natalRashi });
  if (!tomorrowQ || tomorrowQ.chandraHouse !== 8) return null;
  // Only alert on the evening before it STARTS (not on day 2 of the same stretch).
  if (todayQ?.chandraHouse === 8) return null;
  const c = COPY[l];
  const url = `/today?focus=chandra&date=${tomorrow}&src=push_chandra`;
  return {
    key: `chandra8:${tomorrow}`,
    at: DateTime.fromISO(`${dateStr}T${CHANDRA_LOCAL}`, { zone: tz }).toMillis(),
    urgency: "normal",
    ttl: 10 * 60 * 60,
    payload: {
      ...basePayload("caution_period", l, "muh-caution"),
      title: clipTitle(c.chandraTitle, l),
      body: clipBody(c.chandraBody, l),
      image: "/notifications/daily.png",
      url,
      actions: [
        { action: "today", title: c.openToday, url },
        { action: "quiet_today", title: c.quietToday, url: "/settings" },
      ],
    },
  };
}

/** Build the day's core timing events (Morning Brief, Golden Window, Rahu Kalam). */
export function eventsForDay(
  dateStr: string,
  tz: string,
  lat: number,
  lng: number,
  localeRaw: string | null | undefined,
  prefs: PushPrefs,
  verdict?: PushVerdict | null,
  opts?: { briefLocalTime?: string | null; taraName?: string | null },
): DueEvent[] {
  const l = loc(localeRaw);
  const c = COPY[l];
  const day = DateTime.fromISO(dateStr, { zone: tz });
  if (!day.isValid) return [];
  const sun = sunriseSunset(day.set({ hour: 12 }).toJSDate(), lat, lng);
  if (!Number.isFinite(sun.sunrise.getTime())) return [];
  const weekday = day.weekday % 7;
  const { good, caution } = dayWindows(sun, weekday, tz);
  const rahu = caution.find((w) => w.label === "Rahu Kalam") ?? caution[0];
  const best = verdict?.best ?? (good[0] ? { start: good[0].start, end: good[0].end } : null);
  const tone: Tone = verdict?.tone ?? null;

  const at = (hm: string) => DateTime.fromISO(`${dateStr}T${hm}`, { zone: tz }).toMillis();
  const briefHm = validHm(opts?.briefLocalTime, DEFAULT_BRIEF_LOCAL);
  const out: DueEvent[] = [];

  if (prefs.daily) {
    const bestTxt = best ? fmtRange(best.start, best.end) : "—";
    const rahuTxt = rahu ? fmtRange(rahu.start, rahu.end) : "—";
    out.push({
      key: `daily:${dateStr}`,
      at: at(briefHm),
      urgency: "normal",
      ttl: 3 * 60 * 60,
      payload: {
        ...basePayload("daily_brief", l, "muh-daily"),
        title: clipTitle(c.dailyTitle(tone, opts?.taraName ?? null), l),
        body: clipBody(c.dailyBody(tone, bestTxt, rahuTxt), l),
        image: "/notifications/daily.png",
        url: "/today?focus=windows&src=push_daily",
        actions: [
          { action: "today", title: c.openToday, url: "/today?focus=windows&src=push_daily" },
          { action: "quiet_today", title: c.quietToday, url: "/settings" },
        ],
      },
    });
  }

  // Golden window (Abhijit / Amrit): 20 min lead, High urgency to pierce Android Doze, skipped on rest days.
  if (prefs.good && best && tone !== "rest" && verdict?.best_kind !== "calm") {
    out.push({
      key: `good:${dateStr}:${best.start}`,
      at: at(best.start) - GOLDEN_LEAD_MINUTES * 60_000,
      urgency: "high",
      ttl: 25 * 60,
      payload: {
        ...basePayload("good_window", l, "muh-window"),
        title: clipTitle(c.goodTitle(clock12(best.start)), l),
        body: clipBody(c.goodBody(fmtRange(best.start, best.end)), l),
        image: "/notifications/good.png",
        url: "/today?focus=windows&src=push_golden",
        actions: [
          { action: "today", title: c.openToday, url: "/today?focus=windows&src=push_golden" },
          { action: "quiet_today", title: c.quietToday, url: "/settings" },
        ],
      },
    });
  }

  if (prefs.rahu && rahu) {
    out.push({
      key: `rahu:${dateStr}:${rahu.start}`,
      at: at(rahu.start) - RAHU_LEAD_MINUTES * 60_000,
      urgency: "high",
      ttl: 20 * 60,
      payload: {
        ...basePayload("rahu_heads_up", l, "muh-caution"),
        title: clipTitle(c.rahuTitle(clock12(rahu.start)), l),
        body: clipBody(c.rahuBody(fmtRange(rahu.start, rahu.end)), l),
        image: "/notifications/rahu.png",
        url: "/today?focus=windows&src=push_rahu",
        actions: [
          { action: "today", title: c.openToday, url: "/today?focus=windows&src=push_rahu" },
          { action: "quiet_today", title: c.quietToday, url: "/settings" },
        ],
      },
    });
  }
  return out;
}

export function normalizePrefs(raw: unknown): PushPrefs {
  const p = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const flag = (k: keyof PushPrefs) => (typeof p[k] === "boolean" ? (p[k] as boolean) : Boolean(DEFAULT_PUSH_PREFS[k]));
  return {
    daily: flag("daily"),
    good: flag("good"),
    rahu: flag("rahu"),
    chapter: flag("chapter"),
    child: flag("child"),
    friends: flag("friends"),
    weekly: flag("weekly"),
    bond: flag("bond"),
    events: flag("events"),
    monthly: flag("monthly"),
    purpose: flag("purpose"),
    caution: flag("caution"),
    transit: flag("transit"),
    ritual: flag("ritual"),
  };
}

function firstGoodWindowText(dateStr: string, tz: string, lat: number, lng: number): string {
  const day = DateTime.fromISO(dateStr, { zone: tz });
  const sun = sunriseSunset(day.set({ hour: 12 }).toJSDate(), lat, lng);
  if (!Number.isFinite(sun.sunrise.getTime())) return "";
  const { good } = dayWindows(sun, day.weekday % 7, tz);
  return good[0] ? fmtRange(good[0].start, good[0].end) : "";
}

function inQuietHours(atMs: number, tz: string, quietStartRaw?: string | null, quietEndRaw?: string | null): boolean {
  const start = validHm(quietStartRaw, DEFAULT_QUIET_START);
  const end = validHm(quietEndRaw, DEFAULT_QUIET_END);
  if (start === end) return false;
  const hm = DateTime.fromMillis(atMs, { zone: tz }).toFormat("HH:mm");
  if (start > end) {
    // Wraps midnight, e.g. 21:30 .. 06:30
    return hm >= start || hm < end;
  }
  return hm >= start && hm < end;
}

function openedTodayRecently(lastOpenedIso: string | null | undefined, nowMs: number, tz: string): boolean {
  if (!lastOpenedIso) return false;
  const openedMs = Date.parse(lastOpenedIso);
  if (!Number.isFinite(openedMs)) return false;
  if (nowMs - openedMs <= SMART_SILENCE_MS) return true;
  // Also treat any open after 4:00 AM local today as "opened today"
  const today4am = DateTime.fromMillis(nowMs, { zone: tz }).set({ hour: 4, minute: 0, second: 0, millisecond: 0 }).toMillis();
  return openedMs >= today4am;
}

function weeklyEvent(dateStr: string, tz: string, lat: number, lng: number, l: PushLocale): DueEvent | null {
  const day = DateTime.fromISO(dateStr, { zone: tz });
  if (day.weekday !== 7) return null;
  const monday = day.plus({ days: 1 });
  const sun = sunriseSunset(monday.set({ hour: 12 }).toJSDate(), lat, lng);
  const { caution } = goodAndCautionWindows(divideDaylight(sun, 1), tz);
  const rahu = caution.find((w) => w.label === "Rahu Kalam");
  const c = COPY[l];
  return {
    key: `weekly:${dateStr}`,
    at: DateTime.fromISO(`${dateStr}T${WEEKLY_LOCAL}`, { zone: tz }).toMillis(),
    urgency: "normal",
    ttl: 6 * 60 * 60,
    payload: {
      ...basePayload("weekly_outlook", l, "muh-daily"),
      renotify: false,
      title: clipTitle(c.weeklyTitle, l),
      body: clipBody(c.weeklyBody(rahu ? fmtRange(rahu.start, rahu.end) : "—"), l),
      image: "/notifications/daily.png",
      url: "/forecast?src=push_weekly",
      actions: [
        { action: "today", title: c.openToday, url: "/forecast?src=push_weekly" },
        { action: "quiet_today", title: c.quietToday, url: "/settings" },
      ],
    },
  };
}

async function recordResult(
  admin: SupabaseClient,
  sub: SubscriptionRow,
  key: string,
  kind: PushKind,
  r: SendResult,
  payload?: NotificationPayload,
  prevRetryCount = 0,
) {
  const now = new Date().toISOString();
  const nextRetry = !r.ok && r.retryable && prevRetryCount < MAX_RETRIES
    ? new Date(Date.now() + RETRY_BACKOFF_MIN[Math.min(prevRetryCount, RETRY_BACKOFF_MIN.length - 1)] * 60_000).toISOString()
    : null;
  const deliveryStatus = r.ok ? "sent" : nextRetry ? "retrying" : "failed";

  await admin.from("push_deliveries").upsert({
    subscription_id: sub.id,
    profile_id: sub.profile_id,
    notification_key: key,
    kind,
    category: kindCategory(kind),
    title: payload?.title ?? null,
    body: payload?.body ?? null,
    url: payload?.url ?? null,
    status_code: r.status,
    ok: r.ok,
    status: deliveryStatus,
    retry_count: r.ok ? prevRetryCount : prevRetryCount + 1,
    next_retry_at: nextRetry,
    error: r.error ?? null,
    sent_at: now,
  }, { onConflict: "subscription_id,notification_key" });

  if (r.ok) {
    await admin.from("push_subscriptions").update({
      last_success_at: now,
      last_status: r.status,
      last_error: null,
      failure_count: 0,
      updated_at: now,
    }).eq("id", sub.id);
  } else if (r.gone || (sub.failure_count ?? 0) + 1 >= MAX_FAILURES) {
    await admin.from("push_subscriptions").update({
      disabled_at: now,
      last_status: r.status,
      last_error: r.error ?? null,
      failure_count: (sub.failure_count ?? 0) + 1,
      updated_at: now,
    }).eq("id", sub.id);
  } else {
    await admin.from("push_subscriptions").update({
      last_status: r.status,
      last_error: r.error ?? null,
      failure_count: (sub.failure_count ?? 0) + 1,
      updated_at: now,
    }).eq("id", sub.id);
  }
}

export async function sendTestToProfile(
  admin: SupabaseClient,
  profileId: string,
  localeRaw: string | null | undefined,
): Promise<SendResult[]> {
  const { data, error } = await admin
    .from("push_subscriptions")
    .select("id, profile_id, endpoint, p256dh, auth, locale, timezone, prefs, failure_count")
    .eq("profile_id", profileId)
    .is("disabled_at", null);
  if (error) throw error;
  const subs = (data ?? []) as SubscriptionRow[];
  const results: SendResult[] = [];
  for (const sub of subs) {
    const key = `test:${Date.now()}`;
    const payload = { ...testPayload(localeRaw ?? sub.locale), nid: key, sid: sub.id };
    const r = await sendToSubscription(sub, payload, { ttl: 600, urgency: "high", topic: "muhtest" });
    await recordResult(admin, sub, key, "test", r, payload);
    results.push(r);
  }
  return results;
}

const READY_COPY: Record<PushLocale, { title: string; body: (who: string | null) => string; open: string }> = {
  en: {
    title: "Your reading is ready ✦",
    body: (who) => who ? `${who}'s chart, chapter, and today's windows are ready.` : "Your chapter, Kundli insights, and today's windows are ready.",
    open: "Open reading",
  },
  te: {
    title: "మీ రీడింగ్ సిద్ధంగా ఉంది ✦",
    body: (who) => who ? `${who} జాతకం, చాప్టర్, ఈరోజు శుభ సమయాలు సిద్ధం.` : "మీ లైఫ్ చాప్టర్, కుండలి, ఈరోజు శుభ సమయాలు — అన్నీ సిద్ధం.",
    open: "ఓపెన్ చేయండి",
  },
  hi: {
    title: "आपकी रीडिंग तैयार है ✦",
    body: (who) => who ? `${who} की कुंडली, अध्याय और आज का समय तैयार है।` : "आपका जीवन अध्याय, कुंडली और आज का शुभ समय तैयार है।",
    open: "खोलें",
  },
};

export async function sendReadingReadyToProfile(
  admin: SupabaseClient,
  profileId: string,
  readingId: string,
  localeRaw: string | null | undefined,
  subjectLabel: string | null,
  url = "/me?src=push_ready",
): Promise<SendResult[]> {
  const { data, error } = await admin
    .from("push_subscriptions")
    .select("id, profile_id, endpoint, p256dh, auth, locale, timezone, prefs, failure_count")
    .eq("profile_id", profileId)
    .is("disabled_at", null);
  if (error) throw error;
  const subs = (data ?? []) as SubscriptionRow[];
  const results: SendResult[] = [];
  const key = `ready:${readingId}`;
  for (const sub of subs) {
    const { data: done } = await admin.from("push_deliveries").select("notification_key")
      .eq("subscription_id", sub.id).eq("notification_key", key).eq("ok", true).maybeSingle();
    if (done) continue;
    const l = loc(localeRaw ?? sub.locale);
    const c = READY_COPY[l];
    const payload: NotificationPayload = {
      ...basePayload("reading_ready", l, "muh-system"),
      renotify: true,
      title: clipTitle(c.title, l),
      body: clipBody(c.body(subjectLabel), l),
      image: "/notifications/daily.png",
      url,
      nid: key,
      sid: sub.id,
      actions: [{ action: "open", title: c.open, url }],
    };
    const r = await sendToSubscription(sub, payload, { ttl: 6 * 60 * 60, urgency: "high", topic: "muhready" });
    await recordResult(admin, sub, key, "reading_ready", r, payload);
    results.push(r);
  }
  return results;
}

export async function sendOneOffToProfile(
  admin: SupabaseClient,
  profileId: string,
  key: string,
  kind: PushKind,
  build: (l: PushLocale) => { title: string; body: string; url: string; open: string },
  opts: { pref?: keyof PushPrefs; localeRaw?: string | null } = {},
): Promise<SendResult[]> {
  const { data, error } = await admin
    .from("push_subscriptions")
    .select("id, profile_id, endpoint, p256dh, auth, locale, timezone, prefs, failure_count, quiet_start, quiet_end, paused_until")
    .eq("profile_id", profileId)
    .is("disabled_at", null);
  if (error) throw error;
  const results: SendResult[] = [];
  const nowMs = Date.now();
  for (const sub of (data ?? []) as SubscriptionRow[]) {
    if (sub.paused_until && Date.parse(sub.paused_until) > nowMs) continue;
    if (opts.pref && !normalizePrefs(sub.prefs)[opts.pref]) continue;
    const tz = sub.timezone || "Asia/Kolkata";
    if (inQuietHours(nowMs, tz, sub.quiet_start, sub.quiet_end)) continue;
    const { data: done } = await admin.from("push_deliveries").select("notification_key")
      .eq("subscription_id", sub.id).eq("notification_key", key).eq("ok", true).maybeSingle();
    if (done) continue;
    const l = loc(opts.localeRaw ?? sub.locale);
    const c = build(l);
    const payload: NotificationPayload = {
      ...basePayload(kind, l),
      renotify: true,
      title: clipTitle(c.title, l),
      body: clipBody(c.body, l),
      image: "/notifications/daily.png",
      url: c.url,
      nid: key,
      sid: sub.id,
      actions: [
        { action: "open", title: c.open, url: c.url },
        { action: "quiet_today", title: COPY[l].quietToday, url: "/settings" },
      ],
    };
    const r = await sendToSubscription(sub, payload, { ttl: 12 * 60 * 60, urgency: "normal", topic: collapseTag(kind) });
    await recordResult(admin, sub, key, kind, r, payload);
    results.push(r);
  }
  return results;
}

const EVENT_COPY: Record<PushLocale, { title: (t: string) => string; body: (when: string) => string }> = {
  en: {
    title: (t) => `Tomorrow: ${t}`,
    body: (w) => w ? `Your saved good time is ${w}. Get things ready tonight.` : "You saved this for tomorrow. Get things ready tonight.",
  },
  te: {
    title: (t) => `రేపు: ${t}`,
    body: (w) => w ? `మీరు సేవ్ చేసిన మంచి సమయం ${w}. ఈ రాత్రే సిద్ధం చేసుకోండి.` : "రేపటి కోసం మీరు సేవ్ చేశారు. ఈ రాత్రే సిద్ధం చేసుకోండి.",
  },
  hi: {
    title: (t) => `कल: ${t}`,
    body: (w) => w ? `आपका चुना शुभ समय ${w} है। आज रात तैयारी कर लें।` : "आपने कल के लिए यह सहेजा है। आज रात तैयारी कर लें।",
  },
};

const EVENT_20M_COPY: Record<PushLocale, { title: (t: string) => string; body: (when: string) => string }> = {
  en: {
    title: (t) => `In 20 min: ${t}`,
    body: (w) => w ? `Your locked Muhurta (${w}) begins in 20 minutes.` : "Your locked Muhurta begins in 20 minutes.",
  },
  te: {
    title: (t) => `20 నిమిషాల్లో: ${t}`,
    body: (w) => w ? `మీరు లాక్ చేసిన ముహూర్తం (${w}) 20 నిమిషాల్లో మొదలవుతుంది.` : "మీరు లాక్ చేసిన ముహూర్తం 20 నిమిషాల్లో మొదలవుతుంది.",
  },
  hi: {
    title: (t) => `20 मिनट में: ${t}`,
    body: (w) => w ? `आपका लॉक मुहूर्त (${w}) 20 मिनट में शुरू होगा।` : "आपका लॉक मुहूर्त 20 मिनट में शुरू होगा।",
  },
};

export async function recordPushClick(
  admin: SupabaseClient,
  subscriptionId: string,
  notificationKey: string,
  clickAction: string,
): Promise<boolean> {
  if (!subscriptionId || !notificationKey) return false;
  const now = new Date().toISOString();
  const { error } = await admin
    .from("push_deliveries")
    .update({
      clicked_at: now,
      read_at: now,
      click_action: (clickAction || "open").slice(0, 40),
    })
    .eq("subscription_id", subscriptionId)
    .eq("notification_key", notificationKey);
  if (clickAction === "quiet_today") {
    await snoozeSubscriptionToday(admin, subscriptionId);
  }
  return !error;
}

/** Mute a subscription until tomorrow 06:30 local (triggered by SW "Quiet today" button). */
export async function snoozeSubscriptionToday(admin: SupabaseClient, subscriptionId: string): Promise<boolean> {
  if (!subscriptionId) return false;
  const { data: sub } = await admin
    .from("push_subscriptions")
    .select("timezone, quiet_end")
    .eq("id", subscriptionId)
    .maybeSingle();
  const tz = (sub as { timezone?: string | null } | null)?.timezone || "Asia/Kolkata";
  const quietEnd = validHm((sub as { quiet_end?: string | null } | null)?.quiet_end, DEFAULT_QUIET_END);
  const [hh, mm] = quietEnd.split(":").map(Number);
  const until = DateTime.now().setZone(tz).plus({ days: 1 }).set({ hour: hh || 6, minute: mm || 30, second: 0 }).toUTC().toISO();
  const { error } = await admin
    .from("push_subscriptions")
    .update({ paused_until: until, updated_at: new Date().toISOString() })
    .eq("id", subscriptionId);
  return !error;
}

/** Last 14 days of successfully delivered notifications for the In-App Notification Inbox. */
export async function getNotificationInbox(admin: SupabaseClient, profileId: string, limit = 30) {
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await admin
    .from("push_deliveries")
    .select("id, notification_key, kind, category, title, body, url, sent_at, read_at, clicked_at")
    .eq("profile_id", profileId)
    .eq("ok", true)
    .gte("sent_at", since)
    .order("sent_at", { ascending: false })
    .limit(Math.min(Math.max(limit, 1), 50));
  if (error) throw error;
  const items = (data ?? []) as {
    id: string;
    notification_key: string;
    kind: string;
    category: string | null;
    title: string | null;
    body: string | null;
    url: string | null;
    sent_at: string;
    read_at: string | null;
    clicked_at: string | null;
  }[];
  const unreadCount = items.filter((i) => !i.read_at).length;
  return { items, unreadCount };
}

export async function markNotificationsRead(admin: SupabaseClient, profileId: string, ids?: string[]) {
  const now = new Date().toISOString();
  let q = admin
    .from("push_deliveries")
    .update({ read_at: now })
    .eq("profile_id", profileId)
    .is("read_at", null);
  if (ids && ids.length > 0) q = q.in("id", ids.slice(0, 100));
  const { error } = await q;
  if (error) throw error;
  return { ok: true, readAt: now };
}

export async function pingTodayOpened(admin: SupabaseClient, profileId: string) {
  const now = new Date().toISOString();
  await admin
    .from("push_subscriptions")
    .update({ last_opened_today_at: now })
    .eq("profile_id", profileId)
    .is("disabled_at", null);
  return { ok: true };
}

export async function updatePushSettings(
  admin: SupabaseClient,
  profileId: string,
  endpoint: string | null,
  patch: {
    preset?: PushPreset;
    prefs?: Partial<PushPrefs>;
    briefLocalTime?: string;
    quietStart?: string;
    quietEnd?: string;
    pausedUntil?: string | null;
  },
) {
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.preset && ["essential", "balanced", "full"].includes(patch.preset)) {
    update.preset = patch.preset;
    update.prefs = patch.prefs ? normalizePrefs({ ...PRESET_PREFS[patch.preset], ...patch.prefs }) : PRESET_PREFS[patch.preset];
  } else if (patch.prefs) {
    update.prefs = normalizePrefs(patch.prefs);
  }
  if (patch.briefLocalTime) update.brief_local_time = validHm(patch.briefLocalTime, DEFAULT_BRIEF_LOCAL);
  if (patch.quietStart) update.quiet_start = validHm(patch.quietStart, DEFAULT_QUIET_START);
  if (patch.quietEnd) update.quiet_end = validHm(patch.quietEnd, DEFAULT_QUIET_END);
  if (patch.pausedUntil !== undefined) update.paused_until = patch.pausedUntil;

  let q = admin.from("push_subscriptions").update(update).eq("profile_id", profileId).is("disabled_at", null);
  if (endpoint) q = q.eq("endpoint", endpoint);
  const { error } = await q;
  if (error) throw error;
  return { ok: true, ...update };
}

type ProfileGeo = {
  id: string;
  current_lat: number | null;
  current_lng: number | null;
  current_timezone: string | null;
  preferred_language: string | null;
};

type BirthLite = {
  profile_id: string;
  birth_utc_iso: string | null;
  birth_lat: number | null;
  birth_lng: number | null;
  moon_nakshatra: string | null;
  moon_rashi: string | null;
};

/** Safe dry-run / preview: computes all candidate notifications for a profile on dateStr without sending. */
export async function previewPushForProfile(
  admin: SupabaseClient,
  profileId: string,
  dateStrRaw?: string | null,
  localeOverride?: string | null,
) {
  const [{ data: prof }, { data: bi }, { data: sub }] = await Promise.all([
    admin.from("profiles").select("id, current_lat, current_lng, current_timezone, preferred_language").eq("id", profileId).maybeSingle(),
    admin.from("birth_inputs").select("profile_id, birth_utc_iso, birth_lat, birth_lng, moon_nakshatra, moon_rashi").eq("profile_id", profileId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    admin.from("push_subscriptions").select("locale, timezone, prefs, preset, brief_local_time, quiet_start, quiet_end, paused_until, last_opened_today_at").eq("profile_id", profileId).is("disabled_at", null).limit(1).maybeSingle(),
  ]);
  const p = prof as ProfileGeo | null;
  const b = bi as BirthLite | null;
  const s = sub as Partial<SubscriptionRow> | null;
  const tz = s?.timezone || p?.current_timezone || "Asia/Kolkata";
  const lat = p?.current_lat ?? 17.385;
  const lng = p?.current_lng ?? 78.4867;
  const l = loc(localeOverride ?? s?.locale ?? p?.preferred_language);
  const dateStr = dateStrRaw || DateTime.now().setZone(tz).toISODate() || "2026-12-19";
  const prefs = normalizePrefs(s?.prefs ?? PRESET_PREFS.full);
  const q = quickDayFacts({
    date: dateStr,
    zone: tz,
    latitude: lat,
    longitude: lng,
    natalNakshatra: b?.moon_nakshatra ?? null,
    natalRashi: b?.moon_rashi ?? null,
  });
  const cal = q ? scoreDay(q) : null;
  const verdict: PushVerdict | null = cal ? { tone: cal.tone, best: cal.best, best_kind: cal.best_kind } : null;
  const events: DueEvent[] = [
    ...eventsForDay(dateStr, tz, lat, lng, l, { ...prefs, daily: true, good: true }, verdict, {
      briefLocalTime: s?.brief_local_time,
      taraName: q?.tara ?? null,
    }),
  ];
  const transitEv = detectExactTransit(b?.birth_utc_iso, b?.birth_lat, b?.birth_lng, dateStr, tz, l);
  if (transitEv) events.push(transitEv);
  const vrataEv = detectVrataPrep(dateStr, tz, lat, lng, l);
  if (vrataEv) events.push(vrataEv);
  const chandraEv = detectChandrashtamaPrep(dateStr, tz, lat, lng, b?.moon_nakshatra ?? null, b?.moon_rashi ?? null, l);
  if (chandraEv) events.push(chandraEv);

  return {
    dryRun: true,
    date: dateStr,
    locale: l,
    timezone: tz,
    preset: normalizePreset(s?.preset),
    smartSilenceActive: openedTodayRecently(s?.last_opened_today_at, Date.now(), tz),
    pausedUntil: s?.paused_until ?? null,
    events: events.map((e) => ({
      key: e.key,
      kind: e.payload.kind,
      category: e.payload.category,
      scheduledLocal: DateTime.fromMillis(e.at, { zone: tz }).toFormat("HH:mm"),
      urgency: e.urgency,
      ttl: e.ttl,
      tag: e.payload.tag,
      title: e.payload.title,
      titleChars: e.payload.title.length,
      body: e.payload.body,
      bodyChars: e.payload.body.length,
      url: e.payload.url,
      actions: e.payload.actions.map((a) => a.title),
    })),
  };
}

/** Process one subscriber inside the concurrent worker pool. */
async function processSubscriber(
  admin: SupabaseClient,
  sub: SubscriptionRow,
  prof: ProfileGeo | undefined,
  bi: BirthLite | undefined,
  nowMs: number,
  dryRun: boolean,
  chartMoments?: ChartMomentsFn,
  bondMoments?: BondMomentsFn,
  extras: {
    briefLine?: BriefLineFn;
    savedEvents?: SavedEventsFn;
    verdict?: VerdictFn;
    planMoments?: PlanMomentsFn;
  } = {},
): Promise<{ considered: number; sent: number; failed: number; suppressed: number; retried: number }> {
  let considered = 0, sent = 0, failed = 0, suppressed = 0, retried = 0;

  if (sub.paused_until && Date.parse(sub.paused_until) > nowMs) {
    return { considered, sent, failed, suppressed: 1, retried };
  }
  const createdMs = sub.created_at ? Date.parse(sub.created_at) : 0;
  if (createdMs && nowMs - createdMs < NEW_SUBSCRIPTION_GRACE_MS) {
    return { considered, sent, failed, suppressed: 1, retried };
  }

  const tz = sub.timezone || prof?.current_timezone || "Asia/Kolkata";
  const lat = prof?.current_lat ?? 17.385;
  const lng = prof?.current_lng ?? 78.4867;
  const localNow = DateTime.fromMillis(nowMs, { zone: tz });
  const dateStr = localNow.toISODate();
  if (!dateStr) return { considered, sent, failed, suppressed, retried };

  const preset = normalizePreset(sub.preset);
  const prefs = normalizePrefs(sub.prefs);
  const l = loc(sub.locale ?? prof?.preferred_language);
  const isDue = (atMs: number) => atMs <= nowMs && nowMs - atMs <= DUE_LOOKBACK_MS;

  // Compute deterministic chart verdict & Tarabala locally (zero extra DB/LLM round-trip!)
  const q: QuickDayFacts | null = quickDayFacts({
    date: dateStr,
    zone: tz,
    latitude: lat,
    longitude: lng,
    natalNakshatra: bi?.moon_nakshatra ?? null,
    natalRashi: bi?.moon_rashi ?? null,
  });
  const cal = q ? scoreDay(q) : null;
  const verdict: PushVerdict | null = cal ? { tone: cal.tone, best: cal.best, best_kind: cal.best_kind } : null;

  const candidates: DueEvent[] = eventsForDay(dateStr, tz, lat, lng, l, prefs, verdict, {
    briefLocalTime: sub.brief_local_time,
    taraName: q?.tara ?? null,
  });

  if (prefs.transit !== false) {
    const tEv = detectExactTransit(bi?.birth_utc_iso, bi?.birth_lat, bi?.birth_lng, dateStr, tz, l);
    if (tEv) candidates.push(tEv);
  }
  if (prefs.ritual !== false) {
    const vEv = detectVrataPrep(dateStr, tz, lat, lng, l);
    if (vEv) candidates.push(vEv);
  }
  if (prefs.caution) {
    const cEv = detectChandrashtamaPrep(dateStr, tz, lat, lng, bi?.moon_nakshatra ?? null, bi?.moon_rashi ?? null, l);
    if (cEv) candidates.push(cEv);
  }
  if (prefs.weekly) {
    const wk = weeklyEvent(dateStr, tz, lat, lng, l);
    if (wk) candidates.push(wk);
  }

  let due = candidates.filter((e) => isDue(e.at));

  // 20-minute-before reminder for today's locked Muhurta slots (saved_events with remind = true)
  if (prefs.events && extras.savedEvents) {
    const todayEvs = await extras.savedEvents(admin, sub.profile_id, dateStr).catch(() => []);
    for (const e of todayEvs) {
      if (!e.window_start || !/^\d{1,2}:\d{2}$/.test(e.window_start)) continue;
      const [hh, mm] = e.window_start.split(":").map(Number);
      const startDt = DateTime.fromISO(dateStr, { zone: tz }).set({ hour: hh || 0, minute: mm || 0, second: 0, millisecond: 0 });
      if (!startDt.isValid) continue;
      const remindAt = startDt.minus({ minutes: 20 }).toMillis();
      if (!isDue(remindAt)) continue;
      const when = e.window_end ? fmtRange(e.window_start, e.window_end) : e.window_start;
      due.push({
        key: `event20m:${e.id}`,
        at: remindAt,
        urgency: "high",
        ttl: 30 * 60,
        payload: {
          ...basePayload("saved_event", l, "muh-ritual"),
          title: clipTitle(EVENT_20M_COPY[l].title(e.title), l),
          body: clipBody(EVENT_20M_COPY[l].body(when), l),
          image: "/notifications/good.png",
          url: `/calendar?date=${dateStr}&src=push_muhurta`,
          actions: [
            { action: "calendar", title: COPY[l].openTiming, url: `/calendar?date=${dateStr}&src=push_muhurta` },
            { action: "quiet_today", title: COPY[l].quietToday, url: "/settings" },
          ],
        },
      });
    }
  }

  // Slot-gated async sources (only called on their exact 12-min window!)
  const evAt = DateTime.fromISO(`${dateStr}T${EVENT_LOCAL}`, { zone: tz }).toMillis();
  if (prefs.events && extras.savedEvents && isDue(evAt)) {
    const tomorrow = localNow.plus({ days: 1 }).toISODate();
    if (tomorrow) {
      const evs = await extras.savedEvents(admin, sub.profile_id, tomorrow).catch(() => []);
      for (const e of evs) {
        const when = e.window_start && e.window_end ? fmtRange(e.window_start, e.window_end) : "";
        due.push({
          key: `event:${e.id}`,
          at: evAt,
          urgency: "normal",
          ttl: 8 * 60 * 60,
          payload: {
            ...basePayload("saved_event", l, "muh-ritual"),
            title: clipTitle(EVENT_COPY[l].title(e.title), l),
            body: clipBody(EVENT_COPY[l].body(when), l),
            image: "/notifications/good.png",
            url: "/today?src=push_event",
            actions: [
              { action: "today", title: COPY[l].openToday, url: "/today?src=push_event" },
              { action: "quiet_today", title: COPY[l].quietToday, url: "/settings" },
            ],
          },
        });
      }
    }
  }

  const bondAt = DateTime.fromISO(`${dateStr}T${BOND_LOCAL}`, { zone: tz }).toMillis();
  if (prefs.bond && bondMoments && isDue(bondAt)) {
    const bms = await bondMoments(admin, sub.profile_id, tz, dateStr, l).catch(() => []);
    for (const m of bms) {
      due.push({
        key: m.key,
        at: bondAt,
        urgency: "normal",
        ttl: 8 * 60 * 60,
        payload: {
          ...basePayload("bond_heads_up", l, "muh-bond"),
          title: clipTitle(m.title, l),
          body: clipBody(m.body, l),
          image: "/notifications/daily.png",
          url: m.url,
          actions: [
            { action: "open", title: COPY[l].openToday, url: m.url },
            { action: "quiet_today", title: COPY[l].quietToday, url: "/settings" },
          ],
        },
      });
    }
  }

  if (extras.planMoments && (prefs.monthly || prefs.purpose || prefs.caution)) {
    const slot = PLAN_SLOTS.find((s) => isDue(DateTime.fromISO(`${dateStr}T${s}`, { zone: tz }).toMillis()));
    if (slot) {
      const ms = await extras.planMoments(admin, sub.profile_id, tz, dateStr, l, prefs).catch(() => []);
      for (const m of ms.filter((x) => x.at === slot)) {
        // Avoid duplicating Chandrashtama if already queued by detectChandrashtamaPrep
        if (m.kind === "caution_period" && due.some((d) => d.payload.kind === "caution_period")) continue;
        due.push({
          key: m.key,
          at: DateTime.fromISO(`${dateStr}T${slot}`, { zone: tz }).toMillis(),
          urgency: "normal",
          ttl: 6 * 60 * 60,
          payload: {
            ...basePayload(m.kind, l),
            title: clipTitle(m.title, l),
            body: clipBody(m.body, l),
            image: m.kind === "caution_period" ? "/notifications/daily.png" : "/notifications/good.png",
            url: m.url,
            actions: [
              { action: "open", title: COPY[l].openTiming, url: m.url },
              { action: "quiet_today", title: COPY[l].quietToday, url: "/settings" },
            ],
          },
        });
      }
    }
  }

  const momentAt = DateTime.fromISO(`${dateStr}T${CHART_MOMENT_LOCAL}`, { zone: tz }).toMillis();
  if (chartMoments && isDue(momentAt) && (prefs.chapter || prefs.child || prefs.friends)) {
    const goodTxt = firstGoodWindowText(dateStr, tz, lat, lng);
    const moments = await chartMoments(admin, sub.profile_id, tz, dateStr, l, prefs, goodTxt).catch(() => []);
    for (const m of moments) {
      due.push({
        key: m.key,
        at: momentAt,
        urgency: m.kind === "dasha_change" || m.kind === "chapter_change" ? "high" : "normal",
        ttl: 12 * 60 * 60,
        payload: {
          ...basePayload(m.kind, l),
          title: clipTitle(m.title, l),
          body: clipBody(m.body, l),
          image: m.image,
          url: m.url,
          actions: [
            { action: "open", title: COPY[l].openToday, url: m.url },
            { action: "quiet_today", title: COPY[l].quietToday, url: "/settings" },
          ],
        },
      });
    }
  }

  // Quiet hours & Smart Silence filtering
  const smartSilenced = openedTodayRecently(sub.last_opened_today_at, nowMs, tz);
  due = due.filter((e) => {
    if (inQuietHours(e.at, tz, sub.quiet_start, sub.quiet_end)) {
      suppressed++;
      return false;
    }
    if (smartSilenced && ROUTINE_KINDS.has(e.payload.kind)) {
      suppressed++;
      return false;
    }
    return true;
  });

  if (!due.length) return { considered, sent, failed, suppressed, retried };

  // Check already-delivered or permanently-failed keys (allow 'retrying' rows whose next_retry_at <= now)
  const { data: existing } = await admin
    .from("push_deliveries")
    .select("notification_key, ok, status, retry_count, next_retry_at")
    .eq("subscription_id", sub.id)
    .in("notification_key", due.map((e) => e.key));

  const existingMap = new Map(
    ((existing ?? []) as { notification_key: string; ok: boolean; status: string | null; retry_count: number | null; next_retry_at: string | null }[])
      .map((d) => [d.notification_key, d]),
  );

  due = due.filter((e) => {
    const prev = existingMap.get(e.key);
    if (!prev) return true;
    if (prev.ok || prev.status !== "retrying") return false;
    return prev.next_retry_at ? Date.parse(prev.next_retry_at) <= nowMs : false;
  });
  if (!due.length) return { considered, sent, failed, suppressed, retried };

  // Daily fatigue cap by preset
  const dayStartIso = localNow.startOf("day").toUTC().toISO();
  const { count: sentToday } = await admin
    .from("push_deliveries")
    .select("id", { count: "exact", head: true })
    .eq("subscription_id", sub.id)
    .eq("ok", true)
    .neq("kind", "test")
    .gte("sent_at", dayStartIso ?? new Date(nowMs - 86400_000).toISOString());

  let budget = Math.max(0, PRESET_DAILY_CAP[preset] - (sentToday ?? 0));
  due.sort((a, b) => KIND_PRIORITY[a.payload.kind] - KIND_PRIORITY[b.payload.kind]);

  for (const ev of due) {
    if (budget <= 0) {
      suppressed++;
      continue;
    }
    considered++;
    if (dryRun) continue;
    const prevRetry = existingMap.get(ev.key)?.retry_count ?? 0;
    const payload: NotificationPayload = { ...ev.payload, nid: ev.key, sid: sub.id };
    const r = await sendToSubscription(sub, payload, {
      ttl: ev.ttl,
      urgency: ev.urgency,
      topic: ev.payload.tag,
    });
    await recordResult(admin, sub, ev.key, ev.payload.kind, r, payload, prevRetry);
    if (prevRetry > 0) retried++;
    if (r.ok) {
      sent++;
      budget--;
    } else {
      failed++;
    }
    if (r.gone) break;
  }

  return { considered, sent, failed, suppressed, retried };
}

export async function dispatchDuePush(
  admin: SupabaseClient,
  nowMs = Date.now(),
  chartMoments?: ChartMomentsFn,
  bondMoments?: BondMomentsFn,
  extras: {
    briefLine?: BriefLineFn;
    savedEvents?: SavedEventsFn;
    verdict?: VerdictFn;
    planMoments?: PlanMomentsFn;
    dryRun?: boolean;
  } = {},
) {
  if (!pushConfigured() && !extras.dryRun) {
    return { subscriptions: 0, considered: 0, sent: 0, failed: 0, suppressed: 0, retried: 0, skipped: "not_configured" };
  }
  const { data: subs, error } = await admin
    .from("push_subscriptions")
    .select("id, profile_id, endpoint, p256dh, auth, locale, timezone, prefs, failure_count, created_at, preset, brief_local_time, quiet_start, quiet_end, paused_until, last_opened_today_at")
    .is("disabled_at", null)
    .limit(2000);
  if (error) throw error;
  const rows = (subs ?? []) as SubscriptionRow[];
  if (!rows.length) {
    return { subscriptions: 0, considered: 0, sent: 0, failed: 0, suppressed: 0, retried: 0, at: new Date(nowMs).toISOString() };
  }

  // Batch-load profiles and latest birth_inputs in 2 queries (eliminates N+1 scale cliff)
  const profileIds = [...new Set(rows.map((r) => r.profile_id))];
  const [{ data: profiles }, { data: births }] = await Promise.all([
    admin.from("profiles").select("id, current_lat, current_lng, current_timezone, preferred_language").in("id", profileIds),
    admin.from("birth_inputs").select("profile_id, birth_utc_iso, birth_lat, birth_lng, moon_nakshatra, moon_rashi, created_at").in("profile_id", profileIds).order("created_at", { ascending: false }),
  ]);

  const profById = new Map(((profiles ?? []) as ProfileGeo[]).map((p) => [p.id, p]));
  const birthByProfile = new Map<string, BirthLite>();
  for (const b of (births ?? []) as BirthLite[]) {
    if (!birthByProfile.has(b.profile_id)) birthByProfile.set(b.profile_id, b);
  }

  let considered = 0, sent = 0, failed = 0, suppressed = 0, retried = 0;

  // Bounded concurrent batch execution (20 at a time)
  for (let i = 0; i < rows.length; i += DISPATCH_CONCURRENCY) {
    const chunk = rows.slice(i, i + DISPATCH_CONCURRENCY);
    const settled = await Promise.allSettled(
      chunk.map((sub) =>
        processSubscriber(
          admin,
          sub,
          profById.get(sub.profile_id),
          birthByProfile.get(sub.profile_id),
          nowMs,
          Boolean(extras.dryRun),
          chartMoments,
          bondMoments,
          extras,
        )
      ),
    );
    for (const res of settled) {
      if (res.status === "fulfilled") {
        considered += res.value.considered;
        sent += res.value.sent;
        failed += res.value.failed;
        suppressed += res.value.suppressed;
        retried += res.value.retried;
      } else {
        failed++;
      }
    }
  }

  return {
    subscriptions: rows.length,
    considered,
    sent,
    failed,
    suppressed,
    retried,
    dryRun: Boolean(extras.dryRun),
    at: new Date(nowMs).toISOString(),
  };
}
