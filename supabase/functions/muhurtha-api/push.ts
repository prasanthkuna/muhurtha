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
import { sunriseSunset } from "./solar.ts";
import { resolveWindow, validTime, validPlace, nakIndexOf } from "./birth_resolution.ts";
import { NAKSHATRAS } from "./vimshottari.ts";
import { dayWindows, quickDayFacts, type QuickDayFacts } from "./panchanga.ts";
import { scoreDay } from "./calendar.ts";
import { festivalsBetween } from "./festivals.ts";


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
  /** Exact verified transits only; disabled until actual crossing implementation is validated. */
  transit?: boolean;
  /** Night-before Ekadashi / Purnima / Pradosham / Sankashti prep. */
  ritual?: boolean;
};

export const PRESET_PREFS: Record<PushPreset, PushPrefs> = {
  essential: {
    daily: false,
    good: false,
    rahu: false,
    chapter: false,
    child: false,
    friends: false,
    weekly: false,
    bond: false,
    events: true,
    monthly: false,
    purpose: false,
    caution: false,
    transit: false,
    ritual: false,
  },
  balanced: {
    daily: true,
    good: false,
    rahu: false,
    chapter: false,
    child: false,
    friends: false,
    weekly: false,
    bond: false,
    events: true,
    monthly: false,
    purpose: false,
    caution: false,
    transit: false,
    ritual: false,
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
    transit: false,
    ritual: true,
  },
};

export const DEFAULT_PUSH_PREFS: PushPrefs = { ...PRESET_PREFS.essential, events: false };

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
) => Promise<{ id: string; title: string; event_date: string; window_start: string | null; window_end: string | null; timezone?: string | null; remind_20m?: boolean | null; remind_evening?: boolean | null }[]>;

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

const DEFAULT_BRIEF_LOCAL = "07:00";
const DEFAULT_QUIET_START = "21:30";
const DEFAULT_QUIET_END = "06:30";
const VRATA_LOCAL = "19:30";
const CHANDRA_LOCAL = "20:00";
const CHART_MOMENT_LOCAL = "08:00";
const BOND_LOCAL = "19:30";
const WEEKLY_LOCAL = "19:00";
const PLAN_SLOTS = ["09:30", "19:00"] as const;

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
function clipGraphemes(raw: string, l: PushLocale, max: number): string {
  const clean = raw.replace(/\s+/g, " ").trim();
  const segments = [...new Intl.Segmenter(l, { granularity: "grapheme" }).segment(clean)];
  return segments.length <= max ? clean : segments.slice(0, max - 1).map((x) => x.segment).join("").trimEnd() + "…";
}
export function clipTitle(raw: string, l: PushLocale): string {
  return clipGraphemes(raw, l, l === "en" ? 38 : 34);
}
export function clipBody(raw: string, l: PushLocale): string {
  return clipGraphemes(raw, l, l === "en" ? 110 : 95);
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
  consented_at?: string | null;
  ready_only?: boolean;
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
  clickToken?: string;
  expiresAt?: string;
  reminderVariant?: "soon" | "tomorrow";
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
      retryable: false,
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
    testTitle: "Muhūrta test notification",
    testBody: "Open this to check your notification settings.",
    dailyTitle: (_tone: Tone, _tara: string | null) => "Today’s timing",
    dailyBody: (_tone: Tone, best: string, rahu: string) => "Traditional window: " + best + ". Rahu Kalam: " + rahu + ".",
    goodTitle: (t: string) => "Timing window at " + t,
    goodBody: (range: string) => "Traditional timing window: " + range + ". See your calendar.",
    rahuTitle: (t: string) => "Rahu Kalam at " + t,
    rahuBody: (range: string) => range + ". Routine work can continue.",
    weeklyTitle: "This week’s timing",
    weeklyBody: (rahuLine: string) => "Monday’s Rahu Kalam: " + rahuLine + ". See your calendar.",
    chandraTitle: "Tomorrow’s lunar note",
    chandraBody: "Tomorrow’s sunrise Moon is eighth from your birth Moon. See the traditional interpretation.",
    vrataTitle: (name: string) => "Tomorrow: " + name,
    vrataBody: (_name: string) => "See the traditional observance and local details.",
    transitTitle: (_planet: string, _house: number) => "A traditional transit note",
    transitBody: (planet: string, _house: number) => planet + " crosses a natal chart angle today. See its traditional meaning.",
    openToday: "See calendar",
    openTiming: "See times",
    openHouse: (_h: number) => "See chart",
    quietToday: "Mute today",
  },
  te: {
    testTitle: "ముహూర్త పరీక్ష నోటిఫికేషన్",
    testBody: "మీ నోటిఫికేషన్ సెట్టింగ్స్ చూడండి.",
    dailyTitle: (_tone: Tone, _tara: string | null) => "ఈరోజు సమయాలు",
    dailyBody: (_tone: Tone, best: string, rahu: string) => "సంప్రదాయ సమయం: " + best + ". రాహుకాలం: " + rahu + ".",
    goodTitle: (t: string) => t + "కి మంచి సమయం",
    goodBody: (range: string) => range + ". మీ క్యాలెండర్‌లో సమయాలు చూడండి.",
    rahuTitle: (t: string) => t + "కి రాహుకాలం",
    rahuBody: (range: string) => range + ". రోజువారీ పనులు కొనసాగించవచ్చు.",
    weeklyTitle: "ఈ వారం సమయాలు",
    weeklyBody: (rahuLine: string) => "సోమవారం రాహుకాలం: " + rahuLine + ". క్యాలెండర్ చూడండి.",
    chandraTitle: "రేపటి చంద్ర సంచారం",
    chandraBody: "రేపు సూర్యోదయానికి చంద్రుడు మీ జన్మరాశికి ఎనిమిదవ రాశిలో ఉంటారు. సంప్రదాయ అర్థం చూడండి.",
    vrataTitle: (name: string) => "రేపు " + name,
    vrataBody: (_name: string) => "సంప్రదాయ ఆచారం, స్థానిక సమయాలు చూడండి.",
    transitTitle: (_planet: string, _house: number) => "గ్రహ సంచార సూచన",
    transitBody: (planet: string, _house: number) => "ఈరోజు " + planet + " మీ జాతకంలోని ఒక బిందువును దాటుతారు. సంప్రదాయ అర్థం చూడండి.",
    openToday: "క్యాలెండర్ చూడండి",
    openTiming: "సమయాలు చూడండి",
    openHouse: (_h: number) => "జాతకం చూడండి",
    quietToday: "ఈరోజు వద్దు",
  },
  hi: {
    testTitle: "मुहूर्त परीक्षण सूचना",
    testBody: "अपनी सूचना सेटिंग देखें।",
    dailyTitle: (_tone: Tone, _tara: string | null) => "आज का समय",
    dailyBody: (_tone: Tone, best: string, rahu: string) => "पारंपरिक समय: " + best + "। राहुकाल: " + rahu + "।",
    goodTitle: (t: string) => t + " पर समय शुरू",
    goodBody: (range: string) => "पारंपरिक समय: " + range + "। कैलेंडर देखें।",
    rahuTitle: (t: string) => t + " पर राहुकाल",
    rahuBody: (range: string) => range + "। दैनिक काम जारी रख सकते हैं।",
    weeklyTitle: "इस सप्ताह के समय",
    weeklyBody: (rahuLine: string) => "सोमवार का राहुकाल: " + rahuLine + "। कैलेंडर देखें।",
    chandraTitle: "कल की चंद्र सूचना",
    chandraBody: "कल सूर्योदय पर चंद्रमा आपकी जन्मराशि से आठवें भाव में है। पारंपरिक अर्थ देखें।",
    vrataTitle: (name: string) => "कल " + name,
    vrataBody: (_name: string) => "पारंपरिक अनुष्ठान और स्थानीय समय देखें।",
    transitTitle: (_planet: string, _house: number) => "पारंपरिक गोचर सूचना",
    transitBody: (planet: string, _house: number) => "आज " + planet + " आपकी जन्म कुंडली के एक बिंदु को पार करेंगे। पारंपरिक अर्थ देखें।",
    openToday: "कैलेंडर देखें",
    openTiming: "समय देखें",
    openHouse: (_h: number) => "कुंडली देखें",
    quietToday: "आज शांत रखें",
  },
} as const;

function basePayload(kind: PushKind, l: PushLocale, tag?: string): Omit<NotificationPayload, "title" | "body" | "url" | "actions"> {
  return {
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    tag: tag || collapseTag(kind),
    renotify: false,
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
    url: "/settings?src=push_test",
    actions: [
      { action: "today", title: c.openToday, url: "/settings?src=push_test" },
      { action: "quiet_today", title: c.quietToday, url: "/settings" },
    ],
  };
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
  const url = "/calendar?focus=ritual&ritual=" + encodeURIComponent(pick.key) + "&date=" + tomorrow + "&src=push_vrata";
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
  const url = "/calendar?focus=chandra&date=" + tomorrow + "&chart=self&src=push_chandra";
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
  if (!Number.isFinite(sun.sunrise.getTime()) || !Number.isFinite(sun.sunset.getTime()) || sun.sunset <= sun.sunrise) return [];
  const weekday = day.weekday % 7;
  const { caution } = dayWindows(sun, weekday, tz);
  const rahu = caution.find((w) => w.label === "Rahu Kalam");
  const best = verdict?.best ?? null;
  const tone: Tone = verdict?.tone ?? null;

  const at = (hm: string) => DateTime.fromISO(`${dateStr}T${hm}`, { zone: tz }).toMillis();
  const briefHm = validHm(opts?.briefLocalTime, DEFAULT_BRIEF_LOCAL);
  const out: DueEvent[] = [];

  if (prefs.daily && verdict) {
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
        url: "/calendar?focus=windows&date=" + dateStr + "&chart=self&src=push_daily",
        actions: [
          { action: "today", title: c.openToday, url: "/calendar?focus=windows&date=" + dateStr + "&chart=self&src=push_daily" },
          { action: "quiet_today", title: c.quietToday, url: "/settings" },
        ],
      },
    });
  }

  // Golden window (Abhijit / Amrit): 20 min lead, High urgency to pierce Android Doze, skipped on rest days.
  if (prefs.good && best && tone !== "rest" && verdict?.best_kind === "go") {
    out.push({
      key: `good:${dateStr}:${best.start}`,
      at: at(best.start) - GOLDEN_LEAD_MINUTES * 60_000,
      urgency: "high",
      ttl: GOLDEN_LEAD_MINUTES * 60,
      payload: {
        ...basePayload("good_window", l, "muh-window"),
        title: clipTitle(c.goodTitle(clock12(best.start)), l),
        body: clipBody(c.goodBody(fmtRange(best.start, best.end)), l),
        url: "/calendar?focus=golden&date=" + dateStr + "&windowStart=" + encodeURIComponent(best.start) + "&windowEnd=" + encodeURIComponent(best.end) + "&chart=self&src=push_golden",
        actions: [
          { action: "today", title: c.openToday, url: "/calendar?focus=golden&date=" + dateStr + "&windowStart=" + encodeURIComponent(best.start) + "&windowEnd=" + encodeURIComponent(best.end) + "&chart=self&src=push_golden" },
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
      ttl: RAHU_LEAD_MINUTES * 60,
      payload: {
        ...basePayload("rahu_heads_up", l, "muh-caution"),
        title: clipTitle(c.rahuTitle(clock12(rahu.start)), l),
        body: clipBody(c.rahuBody(fmtRange(rahu.start, rahu.end)), l),
        url: "/calendar?focus=rahu&date=" + dateStr + "&windowStart=" + encodeURIComponent(rahu.start) + "&windowEnd=" + encodeURIComponent(rahu.end) + "&chart=self&src=push_rahu",
        actions: [
          { action: "today", title: c.openToday, url: "/calendar?focus=rahu&date=" + dateStr + "&windowStart=" + encodeURIComponent(rahu.start) + "&windowEnd=" + encodeURIComponent(rahu.end) + "&chart=self&src=push_rahu" },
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
    transit: false, // exact-transit producer is intentionally gated until verified crossings exist
    ritual: flag("ritual"),
  };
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
  if (!Number.isFinite(sun.sunrise.getTime()) || !Number.isFinite(sun.sunset.getTime()) || sun.sunset <= sun.sunrise) return null;
  const { caution } = dayWindows(sun, monday.weekday % 7, tz);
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
      url: "/calendar?date=" + monday.toISODate() + "&chart=self&src=push_weekly",
      actions: [
        { action: "today", title: c.openToday, url: "/calendar?date=" + monday.toISODate() + "&chart=self&src=push_weekly" },
        { action: "quiet_today", title: c.quietToday, url: "/settings" },
      ],
    },
  };
}

/** The claim RPC holds an account-scoped lock before any network I/O. Never resend when
 * the provider outcome is unknown, even if the lease eventually expires. */
type ClaimRow = {
  id: string; claimed: boolean; retry_count: number; lease_token: string;
  click_token: string; reason: string;
};
type StoredEnvelope = { notification: NotificationPayload; urgency: DueEvent["urgency"]; ttl: number; context?: string };
type DispatchResult = { result?: SendResult; reason: string; retried?: boolean };
const SUB_COLS = "id,profile_id,endpoint,p256dh,auth,locale,timezone,prefs,failure_count,created_at,consented_at,ready_only,preset,brief_local_time,quiet_start,quiet_end,paused_until,last_opened_today_at";
const EXPLICIT_KINDS = new Set<PushKind>(["saved_event", "reading_ready", "test"]);

function canSendKind(sub: SubscriptionRow, kind: PushKind): boolean {
  if (!sub.consented_at) return false;
  if (sub.ready_only) return kind === "reading_ready" || kind === "test";
  if (kind === "reading_ready" || kind === "test") return true;
  const p = normalizePrefs(sub.prefs);
  if (kind === "chapter_change") return p.chapter || p.child || p.friends;
  const flag: Partial<Record<PushKind, keyof PushPrefs>> = {
    daily_brief: "daily", good_window: "good", rahu_heads_up: "rahu",
    dasha_change: "chapter", child_milestone: "child",
    friend_birthday: "friends", weekly_outlook: "weekly", bond_month_ready: "bond",
    bond_heads_up: "bond", saved_event: "events", monthly_outlook: "monthly",
    purpose_opportunity: "purpose", caution_period: "caution", exact_transit: "transit", vrata_prep: "ritual",
  };
  return Boolean(flag[kind] && p[flag[kind]!]);
}

const PRIVACY_COPY: Record<PushLocale, Partial<Record<PushKind, [string, string]>>> = {
  en: {
    reading_ready: ["Your reading is ready", "Open your new reading."],
    saved_event: ["Your saved reminder", "Open your saved event for details."],
    bond_heads_up: ["A Bond update", "Open your private relationship reading."],
    bond_month_ready: ["Your Bond guide is ready", "Open your private guide."],
    chapter_change: ["A new chapter is near", "See the traditional reading in your chart."],
    dasha_change: ["Your next chart period", "Open your forecast for details."],
    child_milestone: ["A family reminder", "Open your saved family chart."],
    friend_birthday: ["A saved birthday reminder", "Open your saved chart."],
    purpose_opportunity: ["A date for your saved plan", "See the traditional calendar shortlist."],
  },
  te: {
    reading_ready: ["మీ రీడింగ్ సిద్ధమైంది", "మీ కొత్త రీడింగ్ చూడండి."],
    saved_event: ["మీ రిమైండర్", "సేవ్ చేసిన వివరాలు చూడండి."],
    bond_heads_up: ["బంధం గురించి సూచన", "మీ వ్యక్తిగత రీడింగ్ చూడండి."],
    bond_month_ready: ["మీ బంధం రీడింగ్ సిద్ధమైంది", "మీ వ్యక్తిగత రీడింగ్ చూడండి."],
    chapter_change: ["కొత్త దశ దగ్గరపడుతోంది", "మీ జాతకంలోని సంప్రదాయ అర్థం చూడండి."],
    dasha_change: ["మీ తదుపరి దశ", "వివరాలు చూడండి."],
    child_milestone: ["కుటుంబ రిమైండర్", "మీ కుటుంబ జాతకం చూడండి."],
    friend_birthday: ["పుట్టినరోజు రిమైండర్", "సేవ్ చేసిన జాతకం చూడండి."],
    purpose_opportunity: ["మీ పనికి ఓ తేదీ", "సంప్రదాయ తేదీల జాబితా చూడండి."],
  },
  hi: {
    reading_ready: ["आपकी रीडिंग तैयार है", "अपनी नई रीडिंग देखें।"],
    saved_event: ["आपका सहेजा रिमाइंडर", "सहेजे गए कार्यक्रम का विवरण देखें।"],
    bond_heads_up: ["रिश्ते की एक सूचना", "अपनी निजी रीडिंग देखें।"],
    bond_month_ready: ["रिश्ते की रीडिंग तैयार है", "अपनी निजी रीडिंग देखें।"],
    chapter_change: ["एक नया अध्याय निकट है", "कुंडली में पारंपरिक अर्थ देखें।"],
    dasha_change: ["आपकी अगली दशा", "अपना पूर्वानुमान देखें।"],
    child_milestone: ["परिवार का रिमाइंडर", "अपनी सहेजी पारिवारिक कुंडली देखें।"],
    friend_birthday: ["जन्मदिन का रिमाइंडर", "सहेजी कुंडली देखें।"],
    purpose_opportunity: ["आपके कार्यक्रम की एक तारीख", "पारंपरिक कैलेंडर की सूची देखें।"],
  },
};

/** Redact private user-authored text before persisting a delivery or sending a lock-screen payload. */
export function privateNotification(p: NotificationPayload): NotificationPayload {
  let copy = PRIVACY_COPY[p.lang]?.[p.kind];
  if (p.kind === "saved_event" && p.reminderVariant) {
    const variants = { en: { soon: "Your saved time starts soon.", tomorrow: "A saved event is tomorrow." }, te: { soon: "సేవ్ చేసిన సమయం దగ్గరపడుతోంది.", tomorrow: "రేపు మీరు సేవ్ చేసిన కార్యక్రమం ఉంది." }, hi: { soon: "आपका सहेजा समय निकट है।", tomorrow: "कल आपका सहेजा कार्यक्रम है।" } };
    copy = [copy?.[0] ?? p.title, variants[p.lang][p.reminderVariant]];
  }
  const title = clipTitle(copy?.[0] ?? p.title, p.lang);
  const body = clipBody(copy?.[1] ?? p.body, p.lang);
  const actions = [{ action: "open", title: p.kind === "reading_ready" ? READY_COPY[p.lang].open : COPY[p.lang].openTiming, url: p.url }];
  if (ROUTINE_KINDS.has(p.kind)) actions.push({ action: "quiet_today", title: COPY[p.lang].quietToday, url: "/settings" });
  return { ...p, title, body, image: undefined, renotify: false, actions };
}

function retryAt(r: SendResult, retries: number, now: number, expiry: number): string | null {
  if (r.ok || !r.retryable || r.status == null || retries >= MAX_RETRIES) return null;
  const next = now + RETRY_BACKOFF_MIN[Math.min(retries, RETRY_BACKOFF_MIN.length - 1)] * 60_000;
  return next < expiry ? new Date(next).toISOString() : null;
}

/** Key belongs to the account, not the device. A bare provider acceptance is never proof
 * of display or click. On a finalization failure the DB's unknown state prevents resending. */
async function claimAndSend(
  admin: SupabaseClient, sub: SubscriptionRow, ev: DueEvent, zone: string,
  nowMs: number, context?: string, expiresAt = ev.at + ev.ttl * 1000,
): Promise<DispatchResult> {
  const kind = ev.payload.kind;
  if (!canSendKind(sub, kind)) return { reason: "not_consented" };
  if (kind !== "test" && inQuietHours(nowMs, zone, sub.quiet_start, sub.quiet_end)) return { reason: "quiet_hours" };
  if (!Number.isFinite(expiresAt) || expiresAt - nowMs < 1000) return { reason: "expired" };
  const privatePayload = privateNotification(ev.payload);
  const envelope: StoredEnvelope = { notification: privatePayload, urgency: ev.urgency, ttl: ev.ttl, context };
  const { data, error } = await admin.rpc("claim_push_delivery", {
    p_subscription_id: sub.id, p_key: ev.key, p_kind: kind, p_category: kindCategory(kind),
    p_payload: envelope, p_scheduled_at: new Date(ev.at).toISOString(), p_expires_at: new Date(expiresAt).toISOString(),
    p_daily_cap: EXPLICIT_KINDS.has(kind) ? 0 : PRESET_DAILY_CAP[normalizePreset(sub.preset)],
    p_day_start: DateTime.fromMillis(nowMs, { zone }).startOf("day").toUTC().toISO(),
    p_now: new Date(nowMs).toISOString(),
  });
  if (error) throw error;
  const claim = (Array.isArray(data) ? data[0] : data) as ClaimRow | null;
  if (!claim?.claimed) return { reason: claim?.reason ?? "not_claimed" };

  const sendAt = Date.now();
  if (expiresAt - sendAt < 1000) {
    const { data: finished, error: finishError } = await admin.rpc("finish_push_delivery", {
      p_id: claim.id, p_lease_token: claim.lease_token, p_ok: false, p_status_code: 408,
      p_error: "expired before provider send", p_next_retry_at: null,
      p_now: new Date(sendAt).toISOString(),
    });
    if (finishError || finished !== true) throw new Error("push_delivery_finalization_failed");
    return { reason: "expired" };
  }
  const route = "/notifications/open?id=" + encodeURIComponent(claim.id);
  const payload = {
    ...privatePayload, nid: claim.id, sid: sub.id, clickToken: claim.click_token,
    url: route, timestamp: sendAt, expiresAt: new Date(expiresAt).toISOString(),
    actions: privatePayload.actions.map((a) => ({ ...a, url: a.action === "quiet_today" ? "/settings" : route })),
  };
  const r = await sendToSubscription(sub, payload, {
    ttl: Math.max(1, Math.floor((expiresAt - sendAt) / 1000)),
    urgency: ev.urgency,
    // Prevent a different event from replacing an unrelated event.
    topic: claim.id.replace(/-/g, ""),
  });
  const completed = Date.now();
  const { data: finished, error: finishError } = await admin.rpc("finish_push_delivery", {
    p_id: claim.id, p_lease_token: claim.lease_token, p_ok: r.ok, p_status_code: r.status,
    p_error: r.error ?? null, p_next_retry_at: retryAt(r, claim.retry_count, completed, expiresAt),
    p_now: new Date(completed).toISOString(),
  });
  if (finishError || finished !== true) throw new Error("push_delivery_finalization_failed");
  const now = new Date(completed).toISOString();
  const status = r.ok
    ? { last_success_at: now, last_status: r.status, last_error: null, failure_count: 0, updated_at: now }
    : { last_status: r.status, last_error: r.error ?? null, failure_count: (sub.failure_count ?? 0) + 1,
      ...(r.gone || (sub.failure_count ?? 0) + 1 >= MAX_FAILURES ? { disabled_at: now } : {}), updated_at: now };
  // Do not resurrect devices that have been disabled by the user concurrently.
  const updated = await admin.from("push_subscriptions").update(status).eq("id", sub.id).is("disabled_at", null);
  if (updated.error) console.warn("[push] device status update failed");
  return { result: r, reason: r.ok ? "accepted" : r.status == null ? "unknown" : "provider_failed", retried: claim.retry_count > 0 };
}

function zoneOrNull(raw: string | null | undefined): string | null {
  return raw && DateTime.now().setZone(raw).isValid ? raw : null;
}
async function activeSubscriptions(admin: SupabaseClient, profileId: string, ids?: string[], endpoint?: string): Promise<SubscriptionRow[]> {
  let q = admin.from("push_subscriptions").select(SUB_COLS).eq("profile_id", profileId)
    .is("disabled_at", null).not("consented_at", "is", null);
  if (ids) {
    if (!ids.length) return [];
    q = q.in("id", ids);
  }
  if (endpoint) q = q.eq("endpoint", endpoint);
  const { data, error } = await q.order("last_success_at", { ascending: false, nullsFirst: false });
  if (error) throw error;
  return (data ?? []) as SubscriptionRow[];
}
export async function sendTestToProfile(
  admin: SupabaseClient, profileId: string, localeRaw: string | null | undefined, endpoint?: string | null,
): Promise<SendResult[]> {
  if (!endpoint) return [];
  const results: SendResult[] = [];
  for (const sub of await activeSubscriptions(admin, profileId, undefined, endpoint)) {
    const now = Date.now();
    const zone = zoneOrNull(sub.timezone);
    if (!zone) continue;
    const payload = testPayload(localeRaw ?? sub.locale);
    const r = await claimAndSend(admin, sub, { key: "test:" + sub.id + ":" + Math.floor(now / 60_000), at: now, ttl: 600, urgency: "normal", payload }, zone, now);
    if (r.result) results.push(r.result);
  }
  return results;
}
const READY_COPY: Record<PushLocale, { open: string }> = {
  en: { open: "Open reading" }, te: { open: "రీడింగ్ చూడండి" }, hi: { open: "रीडिंग देखें" },
};
export async function sendReadingReadyToProfile(
  admin: SupabaseClient, profileId: string, readingId: string, localeRaw: string | null | undefined,
  _subjectLabel: string | null, url = "/you?src=push_ready", subscriptionIds?: string[], notificationKey?: string,
): Promise<SendResult[]> {
  // A one-shot notification requires an explicit reading/job/device request, not merely OS permission.
  if (!subscriptionIds?.length) return [];
  const results: SendResult[] = [];
  for (const sub of await activeSubscriptions(admin, profileId, subscriptionIds)) {
    const now = Date.now();
    const zone = zoneOrNull(sub.timezone);
    if (!zone || !canSendKind(sub, "reading_ready") || (sub.paused_until && Date.parse(sub.paused_until) > now) || inQuietHours(now, zone, sub.quiet_start, sub.quiet_end)) continue;
    const l = loc(localeRaw ?? sub.locale);
    const c = PRIVACY_COPY[l].reading_ready!;
    const payload: NotificationPayload = {
      ...basePayload("reading_ready", l), title: c[0], body: c[1], url,
      actions: [{ action: "open", title: READY_COPY[l].open, url }],
    };
    const r = await claimAndSend(admin, sub, { key: notificationKey ?? "ready:" + readingId, at: now, ttl: 6 * 3600, urgency: "normal", payload }, zone, now);
    if (r.result) results.push(r.result);
  }
  return results;
}
export async function sendOneOffToProfile(
  admin: SupabaseClient, profileId: string, key: string, kind: PushKind,
  build: (l: PushLocale) => { title: string; body: string; url: string; open: string },
  opts: { pref?: keyof PushPrefs; localeRaw?: string | null } = {},
): Promise<SendResult[]> {
  const results: SendResult[] = [];
  for (const sub of await activeSubscriptions(admin, profileId)) {
    const now = Date.now();
    const zone = zoneOrNull(sub.timezone);
    if (!zone || !canSendKind(sub, kind) || (sub.paused_until && Date.parse(sub.paused_until) > now)) continue;
    if (opts.pref && !normalizePrefs(sub.prefs)[opts.pref]) continue;
    if (inQuietHours(now, zone, sub.quiet_start, sub.quiet_end)) continue;
    const l = loc(opts.localeRaw ?? sub.locale);
    const c = build(l);
    const payload: NotificationPayload = { ...basePayload(kind, l), title: c.title, body: c.body, url: c.url, actions: [{ action: "open", title: c.open, url: c.url }] };
    const r = await claimAndSend(admin, sub, { key, at: now, ttl: 12 * 3600, urgency: "normal", payload }, zone, now);
    if (r.result) results.push(r.result);
  }
  return results;
}

type ProfileGeo = {
  id: string;
  current_city: string | null;
  current_lat: number | null;
  current_lng: number | null;
  current_timezone: string | null;
  language_code: string | null;
};
type BirthLite = {
  id: string; profile_id: string; date_of_birth: string; birth_place: string | null;
  birth_input_mode: string; exact_birth_time: string | null; time_bucket: string | null;
  janma_nakshatra: string | null; nakshatra_pada: number | null; birth_timezone: string | null;
  birth_lat: number | null; birth_lng: number | null;
};
const PROFILE_PUSH_COLS = "id,current_city,current_lat,current_lng,current_timezone,language_code";
const BIRTH_PUSH_COLS = "id,profile_id,date_of_birth,birth_place,birth_input_mode,exact_birth_time,time_bucket,janma_nakshatra,nakshatra_pada,birth_timezone,birth_lat,birth_lng,created_at";
const RASHI_KEYS = ["mesha","vrishabha","mithuna","karka","simha","kanya","tula","vrishchika","dhanu","makara","kumbha","meena"] as const;

export function notificationLocation(p: ProfileGeo | null | undefined) {
  const zone = zoneOrNull(p?.current_timezone);
  if (!zone || p?.current_lat == null || p?.current_lng == null) return null;
  const lat = Number(p.current_lat), lng = Number(p.current_lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null;
  return { zone, lat, lng };
}

const birthFactsCache = new Map<string, { nak: string | null; rashi: string | null; exact: boolean }>();
/** Only birth facts that survive the entire recorded window, with a known birth timezone,
 * enter notifications. Contradictory facts never become a definite lock-screen prediction. */
export function notificationBirthFacts(b: BirthLite | null | undefined, now = Date.now()) {
  if (!b || !zoneOrNull(b.birth_timezone) || !/^\d{4}-\d{2}-\d{2}$/.test(b.date_of_birth)) return null;
  const date = DateTime.fromISO(b.date_of_birth, { zone: b.birth_timezone! });
  if (!date.isValid || date.toMillis() > now) return null;
  const k = JSON.stringify(b);
  const hit = birthFactsCache.get(k);
  if (hit) return hit;
  try {
    const exact = validTime(b.exact_birth_time);
    const resolved = resolveWindow({
      date: b.date_of_birth, zone: b.birth_timezone, exactTime: exact ? b.exact_birth_time : null,
      bucket: b.time_bucket, nak: nakIndexOf(b.janma_nakshatra), pada: b.nakshatra_pada,
      placeKnown: validPlace(b),
    }, now);
    if (!resolved.samples.length || resolved.conflict || resolved.zoneAssumed) return null;
    const facts = {
      nak: resolved.stable.nak != null ? NAKSHATRAS[resolved.stable.nak] ?? null : null,
      rashi: resolved.stable.rashi != null ? RASHI_KEYS[resolved.stable.rashi] ?? null : null,
      exact: exact && validPlace(b),
    };
    if (birthFactsCache.size >= 1000) birthFactsCache.clear();
    birthFactsCache.set(k, facts);
    return facts;
  } catch { return null; }
}

const verdictCache = new Map<string, { q: QuickDayFacts; verdict: PushVerdict }>();
function stableDayVerdict(date: string, place: NonNullable<ReturnType<typeof notificationLocation>>, facts: ReturnType<typeof notificationBirthFacts>) {
  if (!facts?.nak || !facts.rashi) return null;
  const key = JSON.stringify([date, place, facts.nak, facts.rashi]);
  const hit = verdictCache.get(key);
  if (hit) return hit;
  const q = quickDayFacts({ date, zone: place.zone, latitude: place.lat, longitude: place.lng, natalNakshatra: facts.nak, natalRashi: facts.rashi });
  if (!q) return null;
  const cal = scoreDay(q);
  const result = { q, verdict: { tone: cal.tone, best: cal.best, best_kind: cal.best_kind } as PushVerdict };
  if (verdictCache.size >= 1000) verdictCache.clear();
  verdictCache.set(key, result);
  return result;
}

function nowDue(at: number, now: number) {
  return Number.isFinite(at) && at <= now && now - at <= DUE_LOOKBACK_MS;
}
export function eventExpiry(e: DueEvent) { return e.at + e.ttl * 1000; }
function isFreshDue(e: DueEvent, now: number) {
  const explicitSaved = e.payload.kind === "saved_event";
  return (explicitSaved ? Number.isFinite(e.at) && e.at <= now : nowDue(e.at, now)) && eventExpiry(e) > now;
}

type Context = { sub: SubscriptionRow; profile: ProfileGeo | undefined; birth: BirthLite | undefined };
type Extras = { briefLine?: BriefLineFn; savedEvents?: SavedEventsFn; verdict?: VerdictFn; planMoments?: PlanMomentsFn };
type RetryRow = {
  notification_key: string; kind: PushKind; scheduled_at: string; expires_at: string; payload: StoredEnvelope | null;
};
type Counts = { considered: number; sent: number; failed: number; suppressed: number; retried: number; reasons: Record<string, number> };
function counts(): Counts { return { considered: 0, sent: 0, failed: 0, suppressed: 0, retried: 0, reasons: {} }; }
function reason(c: Counts, k: string, suppressed = true) {
  c.reasons[k] = (c.reasons[k] ?? 0) + 1;
  if (suppressed) c.suppressed++;
}
function sameContextFingerprint(p: ProfileGeo | undefined, b: BirthLite | undefined) {
  // Persist a hash rather than private birth facts/coordinates to invalidate stale retries when
  // birth/location changes. Stable deterministic FNV-1a; no cryptographic claims.
  const raw = JSON.stringify([p?.current_lat,p?.current_lng,p?.current_timezone,b?.id,b?.date_of_birth,b?.exact_birth_time,b?.time_bucket,b?.janma_nakshatra,b?.nakshatra_pada,b?.birth_timezone,b?.birth_lat,b?.birth_lng]);
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) h = Math.imul(h ^ raw.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16);
}
export function planSlotDue(date: string, zone: string, now: number): string | null {
  return PLAN_SLOTS.find((s) => nowDue(DateTime.fromISO(date + "T" + s, { zone }).toMillis(), now)) ?? null;
}

function coreEvents(date: string, tz: string, profile: ProfileGeo | undefined, birth: BirthLite | undefined, prefs: PushPrefs, l: PushLocale, brief?: string | null) {
  const place = notificationLocation(profile);
  if (!place) return [];
  const facts = notificationBirthFacts(birth);
  const { zone, lat, lng } = place;
  // Use the event city timezone, not a stale browser timezone.
  if (zone !== tz) return [];
  const scored = stableDayVerdict(date, place, facts);
  const ev = eventsForDay(date, zone, lat, lng, l, prefs, scored?.verdict ?? null, { briefLocalTime: brief, taraName: scored?.q.tara });
  // Explicit caution/ritual are separate opt-ins. Never send personal transit alerts until
  // validated exact crossings are implemented; the old noon ±1.5° heuristic is not a crossing.
  if (prefs.caution && facts?.rashi) {
    const c = detectChandrashtamaPrep(date, zone, lat, lng, facts.nak, facts.rashi, l);
    if (c) ev.push(c);
  }
  if (prefs.ritual === true) {
    const r = detectVrataPrep(date, zone, lat, lng, l);
    if (r) ev.push(r);
  }
  if (prefs.weekly) {
    const w = weeklyEvent(date, zone, lat, lng, l);
    if (w) ev.push(w);
  }
  return ev;
}

type SavedReminder = Awaited<ReturnType<SavedEventsFn>>[number];
export function savedReminderEvents(e: SavedReminder, l: PushLocale): DueEvent[] {
  const zone = zoneOrNull(e.timezone);
  if (!zone || !/^\d{4}-\d{2}-\d{2}$/.test(e.event_date)) return [];
  const day = DateTime.fromISO(e.event_date, { zone });
  if (!day.isValid) return [];
  const out: DueEvent[] = [];
  const url = "/calendar?date=" + e.event_date + "&focus=event&event=" + encodeURIComponent(e.id) + "&src=push_event";
  const mk = (suffix: string, at: number, ttl: number) => {
    const copy = PRIVACY_COPY[l].saved_event!;
    out.push({ key: suffix + ":" + e.id + ":" + e.event_date + ":" + (e.window_start ?? ""), at, ttl,
      urgency: "normal", payload: {
        ...basePayload("saved_event", l), title: copy[0], body: copy[1], url, reminderVariant: suffix === "event20m" ? "soon" : "tomorrow",
        actions: [{ action: "open", title: COPY[l].openTiming, url }],
      } });
  };
  if (e.remind_20m === true && e.window_start && /^([01]?\d|2[0-3]):[0-5]\d$/.test(e.window_start)) {
    const start = DateTime.fromISO(e.event_date + "T" + e.window_start.padStart(5, "0"), { zone });
    if (start.isValid && start.toFormat("HH:mm") === e.window_start.padStart(5, "0") && start.getPossibleOffsets().length === 1) mk("event20m", start.minus({ minutes: 20 }).toMillis(), 20 * 60);
  }
  if (e.remind_evening === true) {
    mk("event", day.minus({ days: 1 }).set({ hour: 19, minute: 0 }).toMillis(), 4 * 3600);
  }
  return out;
}

async function loadSavedCandidates(admin: SupabaseClient, profileId: string, date: string, tz: string, l: PushLocale, get: SavedEventsFn) {
  // A saved event's immutable timezone can differ from the current profile/device timezone.
  // Include neighbouring calendar dates, then compare actual UTC instants.
  const base = DateTime.fromISO(date, { zone: tz });
  const dates = [-1,0,1,2].map((n) => base.plus({ days: n }).toISODate()!);
  const found = await Promise.all(dates.map((d) => get(admin, profileId, d)));
  const distinct = new Map(found.flat().map((e) => [e.id, e]));
  return [...distinct.values()].flatMap((e) => savedReminderEvents(e, l));
}

/** Common producer for preview and actual dispatch; policy is applied in both paths. */
async function candidatesFor(
  admin: SupabaseClient, ctx: Context, now: number, tz: string, date: string, l: PushLocale,
  chartMoments?: ChartMomentsFn, bondMoments?: BondMomentsFn, extras: Extras = {}, preview = false,
) {
  const { sub, profile, birth } = ctx;
  const prefs = normalizePrefs(sub.prefs);
  const place = notificationLocation(profile);
  const stable = notificationBirthFacts(birth);
  const isSlot = (hm: string) => preview || nowDue(DateTime.fromISO(date + "T" + hm, { zone: tz }).toMillis(), now);
  const at = (hm: string) => DateTime.fromISO(date + "T" + hm, { zone: tz }).toMillis();
  const all: DueEvent[] = sub.ready_only ? [] : coreEvents(date, tz, profile, birth, prefs, l, sub.brief_local_time);
  if (sub.ready_only) return all;
  if (prefs.events && extras.savedEvents) all.push(...await loadSavedCandidates(admin, sub.profile_id, date, tz, l, extras.savedEvents));

  if (place && stable?.nak && stable.rashi && prefs.bond && bondMoments && isSlot(BOND_LOCAL)) {
    for (const m of await bondMoments(admin, sub.profile_id, tz, date, l)) {
      all.push({ key: m.key, at: at(BOND_LOCAL), ttl: 4 * 3600, urgency: "normal", payload: {
        ...basePayload("bond_heads_up", l), title: m.title, body: m.body, url: m.url,
        actions: [{ action: "open", title: COPY[l].openToday, url: m.url }],
      } });
    }
  }
  if (place && stable?.nak && stable.rashi && extras.planMoments && (prefs.monthly || prefs.purpose) && (preview || planSlotDue(date, tz, now))) {
    // Single source for Chandrashtama above; do not schedule a duplicate producer.
    for (const m of await extras.planMoments(admin, sub.profile_id, tz, date, l, { ...prefs, caution: false })) {
      if (m.kind === "caution_period" || !isSlot(m.at)) continue;
      all.push({ key: m.key, at: at(m.at), urgency: "normal", ttl: 6 * 3600, payload: {
        ...basePayload(m.kind, l), title: m.title, body: m.body, url: m.url,
        actions: [{ action: "open", title: COPY[l].openTiming, url: m.url }],
      } });
    }
  }
  if (chartMoments && isSlot(CHART_MOMENT_LOCAL) && (prefs.chapter || prefs.child || prefs.friends)) {
    const moments = await chartMoments(admin, sub.profile_id, tz, date, l, prefs, "");
    for (const m of moments) {
      // The chart producer also checks each subject's own time certainty. Gate self-dasha
      // here as defence in depth; no estimated exact date reaches the lock screen.
      if ((m.kind === "dasha_change" || (m.kind === "chapter_change" && m.url.includes("chart=self"))) && !stable?.exact) continue;
      all.push({ key: m.key, at: at(CHART_MOMENT_LOCAL), ttl: 12 * 3600, urgency: "normal", payload: {
        ...basePayload(m.kind, l), title: m.title, body: m.body, url: m.url,
        actions: [{ action: "open", title: COPY[l].openToday, url: m.url }],
      } });
    }
  }
  return all;
}

function policyReason(e: DueEvent, sub: SubscriptionRow, tz: string, now: number): string | null {
  if (!canSendKind(sub, e.payload.kind)) return "not_consented";
  if (sub.paused_until && Date.parse(sub.paused_until) > now) return "paused";
  if (eventExpiry(e) <= now) return "expired";
  if (inQuietHours(now, tz, sub.quiet_start, sub.quiet_end)) return "quiet_hours";
  // Reading ready/saved reminders are not routine and never disappear simply because Calendar was opened.
  if (ROUTINE_KINDS.has(e.payload.kind) && openedTodayRecently(sub.last_opened_today_at, now, tz)) return "smart_silence";
  return null;
}

/** Preview respects actual stored preferences, missing facts, quiet hours and expiry; no send. */
export async function previewPushForProfile(
  admin: SupabaseClient, profileId: string, dateStrRaw?: string | null, localeOverride?: string | null,
) {
  const [prof, bi, subs] = await Promise.all([
    admin.from("profiles").select(PROFILE_PUSH_COLS).eq("id", profileId).maybeSingle(),
    admin.from("birth_inputs").select(BIRTH_PUSH_COLS).eq("profile_id", profileId).or("source.is.null,source.neq.chart_profile").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    activeSubscriptions(admin, profileId),
  ]);
  if (prof.error) throw prof.error;
  if (bi.error) throw bi.error;
  const p = (prof.data ?? undefined) as ProfileGeo | undefined;
  const s = subs.find((sub) => !sub.ready_only);
  const tz = zoneOrNull(p?.current_timezone) ?? zoneOrNull(s?.timezone);
  if (!tz || !s) return { dryRun: true, reason: !s ? "not_consented" : "timezone_unavailable", events: [] };
  const l = loc(localeOverride ?? s.locale ?? p?.language_code);
  const date = dateStrRaw || DateTime.now().setZone(tz).toISODate()!;
  const d = DateTime.fromISO(date, { zone: tz });
  if (!d.isValid || d.toISODate() !== date) throw new Error("invalid_preview_date");
  const now = Date.now();
  const ctx = { sub: s, profile: p, birth: (bi.data ?? undefined) as BirthLite | undefined };
  const events = await candidatesFor(admin, ctx, now, tz, date, l, undefined, undefined, {}, true);
  return {
    dryRun: true, date, locale: l, timezone: tz, preset: normalizePreset(s.preset),
    scope: "daily_calendar_only", smartSilenceActive: openedTodayRecently(s.last_opened_today_at, now, tz), pausedUntil: s.paused_until ?? null,
    events: events.map((e) => {
      const payload = privateNotification(e.payload);
      const policyAt = Math.max(now, e.at);
      return { key: e.key, kind: payload.kind, category: payload.category,
        scheduledLocal: DateTime.fromMillis(e.at, { zone: tz }).toFormat("HH:mm"),
        urgency: e.urgency, ttl: e.ttl, tag: payload.tag, title: payload.title, titleChars: payload.title.length,
        body: payload.body, bodyChars: payload.body.length, url: payload.url,
        actions: payload.actions.map((a) => a.title), suppressedReason: policyReason(e, s, tz, policyAt) };
    }),
  };
}

async function processSubscriber(
  admin: SupabaseClient, sub: SubscriptionRow, profile: ProfileGeo | undefined, birth: BirthLite | undefined,
  now: number, dryRun: boolean, chartMoments?: ChartMomentsFn, bondMoments?: BondMomentsFn, extras: Extras = {}, retryRows: RetryRow[] = [],
): Promise<Counts> {
  const c = counts();
  if (!sub.consented_at) { reason(c, "not_consented"); return c; }
  if (sub.paused_until && Date.parse(sub.paused_until) > now) { reason(c, "paused"); return c; }
  const tz = zoneOrNull(profile?.current_timezone) ?? zoneOrNull(sub.timezone);
  if (!tz) { reason(c, "timezone_unavailable"); return c; }
  const date = DateTime.fromMillis(now, { zone: tz }).toISODate();
  if (!date) { reason(c, "invalid_date"); return c; }
  const l = loc(sub.locale ?? profile?.language_code);
  const ctx = { sub, profile, birth };
  const fingerprint = sameContextFingerprint(profile, birth);
  const due = new Map<string, DueEvent>();
  const created = sub.created_at ? Date.parse(sub.created_at) : 0;
  // Give newly enabled routine alerts a quiet hour; explicit reminders remain eligible.
  const candidates = await candidatesFor(admin, ctx, now, tz, date, l, chartMoments, bondMoments, extras);
  for (const ev of candidates) {
    if (!isFreshDue(ev, now)) continue;
    if (created && now - created < NEW_SUBSCRIPTION_GRACE_MS && !EXPLICIT_KINDS.has(ev.payload.kind)) {
      reason(c, "new_subscription_grace"); continue;
    }
    due.set(ev.key, ev);
  }
  // Durable retries are fetched by next_retry_at, not regenerated from the 12-minute lookback.
  // Recheck preference, context and original expiry; never send stale windows or an edited reminder.
  for (const row of retryRows) {
    const env = row.payload, at = Date.parse(row.scheduled_at), expires = Date.parse(row.expires_at);
    if (!env?.notification || !Number.isFinite(at) || expires <= now) { reason(c, "expired_retry"); continue; }
    if ((env.context && env.context !== fingerprint || env.notification.lang !== l) && !EXPLICIT_KINDS.has(row.kind)) { reason(c, "changed_context"); continue; }
    if (row.kind === "saved_event") {
      if (!candidates.some((e) => e.key === row.notification_key && e.at === at)) { reason(c, "removed_or_changed_event"); continue; }
    }
    if (row.kind === "reading_ready") {
      const job = row.notification_key.startsWith("ready:") ? row.notification_key.slice(6) : "";
      const request = await admin.from("push_ready_requests").select("job_id").eq("job_id", job)
        .eq("subscription_id", sub.id).is("cancelled_at", null).is("notified_at", null).maybeSingle();
      if (request.error || !request.data) { reason(c, "ready_request_inactive"); continue; }
    }
    due.set(row.notification_key, {
      key: row.notification_key, at, ttl: Math.floor((expires - at) / 1000),
      urgency: env.urgency, payload: env.notification,
    });
  }

  for (const ev of [...due.values()].sort((a,b) => KIND_PRIORITY[a.payload.kind] - KIND_PRIORITY[b.payload.kind] || a.at - b.at)) {
    const why = policyReason(ev, sub, tz, now);
    if (why) { reason(c, why); continue; }
    c.considered++;
    if (dryRun) { reason(c, "dry_run", false); continue; }
    // Account-scoped deduplication and daily cap are atomically decided in the claim RPC.
    const r = await claimAndSend(admin, sub, ev, tz, Math.max(now, Date.now()), fingerprint);
    reason(c, r.reason, !r.result);
    if (r.retried) c.retried++;
    if (r.result?.ok) c.sent++;
    else if (r.result) c.failed++;
    if (r.result?.gone) break;
  }
  return c;
}

export async function dispatchDuePush(
  admin: SupabaseClient, nowMs = Date.now(), chartMoments?: ChartMomentsFn, bondMoments?: BondMomentsFn,
  extras: Extras & { dryRun?: boolean } = {},
) {
  if (!pushConfigured() && !extras.dryRun) return { subscriptions: 0, ...counts(), skipped: "not_configured" };
  let cursor = "";
  const result = counts();
  let subscriptions = 0;
  // Keyset paging avoids silently dropping subscriptions beyond Supabase's default row cap.
  while (true) {
    let q = admin.from("push_subscriptions").select(SUB_COLS).is("disabled_at", null).not("consented_at", "is", null)
      .order("id").limit(100);
    if (cursor) q = q.gt("id", cursor);
    const { data, error } = await q;
    if (error) throw error;
    const rows = (data ?? []) as SubscriptionRow[];
    if (!rows.length) break;
    cursor = rows[rows.length - 1].id;
    subscriptions += rows.length;
    const profileIds = [...new Set(rows.map((r) => r.profile_id))];
    const { data: profiles, error: profileError } = await admin.from("profiles").select(PROFILE_PUSH_COLS).in("id", profileIds);
    if (profileError) throw profileError;
    const profById = new Map(((profiles ?? []) as ProfileGeo[]).map((p) => [p.id,p]));
    // Resolve actual latest SELF birth, not the newest family chart. Independent queries are bounded
    // by the worker pool and explicit failures are never replaced with an invented chart.
    const birthByProfile = new Map<string, BirthLite>();
    for (let i=0; i<profileIds.length; i+=DISPATCH_CONCURRENCY) {
      const births = await Promise.all(profileIds.slice(i,i+DISPATCH_CONCURRENCY).map(async (id) => {
        const { data, error } = await admin.from("birth_inputs").select(BIRTH_PUSH_COLS).eq("profile_id", id)
          .or("source.is.null,source.neq.chart_profile").order("created_at", { ascending: false }).limit(1).maybeSingle();
        if (error) throw error;
        return [id,data] as const;
      }));
      for (const [id,b] of births) if (b) birthByProfile.set(id,b as BirthLite);
    }
    const { data: retries, error: retryError } = await admin.from("push_deliveries")
      .select("subscription_id,notification_key,kind,scheduled_at,expires_at,payload")
      .in("subscription_id", rows.map((r)=>r.id)).eq("status","retrying")
      .lte("next_retry_at", new Date(nowMs).toISOString()).gt("expires_at",new Date(nowMs).toISOString());
    if (retryError) throw retryError;
    const bySub = new Map<string,RetryRow[]>();
    for (const r of (retries??[]) as (RetryRow & {subscription_id:string})[]) {
      const list=bySub.get(r.subscription_id)??[]; list.push(r); bySub.set(r.subscription_id,list);
    }
    for (let i=0;i<rows.length;i+=DISPATCH_CONCURRENCY) {
      const settled=await Promise.allSettled(rows.slice(i,i+DISPATCH_CONCURRENCY).map(sub=>processSubscriber(
        admin,sub,profById.get(sub.profile_id),birthByProfile.get(sub.profile_id),nowMs,Boolean(extras.dryRun),
        chartMoments,bondMoments,extras,bySub.get(sub.id)??[],
      )));
      for (const r of settled) {
        if (r.status==="fulfilled") {
          for (const k of ["considered","sent","failed","suppressed","retried"] as const) result[k]+=r.value[k];
          for (const [k,v] of Object.entries(r.value.reasons)) result.reasons[k]=(result.reasons[k]??0)+v;
        } else { result.failed++; reason(result,"subscriber_error",false); console.warn("[push] subscriber processing failed"); }
      }
    }
    if (rows.length<100) break;
  }
  return { subscriptions, ...result, accepted: result.sent, dryRun: Boolean(extras.dryRun), at: new Date(nowMs).toISOString() };
}
