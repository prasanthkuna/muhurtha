/**
 * Web Push (RFC 8030/8291/8292) for the Muhurta PWA.
 * - Subscriptions live in public.push_subscriptions (service-role access only).
 * - pg_cron calls `push_dispatch` every 5 minutes; due alerts are computed live from the
 *   subscriber's saved city (sunrise-based windows), so delivery never depends on app opens.
 * - Every attempt is logged in public.push_deliveries (unique per subscription + key).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import * as webpush from "jsr:@negrel/webpush@0.3";
import { divideDaylight, goodAndCautionWindows, sunriseSunset } from "./solar.ts";

export type PushLocale = "en" | "te" | "hi";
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
  | "caution_period";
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
};

export const DEFAULT_PUSH_PREFS: PushPrefs = {
  daily: true,
  good: true,
  rahu: true,
  chapter: true,
  child: true,
  friends: false,
  weekly: false,
  bond: true,
  events: true,
  monthly: true,
  purpose: true,
  caution: true,
};
// Lighter by default: the morning brief already carries the day's best window, so the separate
// good-window and Rahu alerts are opt-in for new subscriptions (stored prefs always win).
DEFAULT_PUSH_PREFS.good = false;
DEFAULT_PUSH_PREFS.rahu = false;

/** AI line for the morning brief (daily context summary; engine.ts injects it). Times stay engine-owned. */
export type BriefLineFn = (
  admin: SupabaseClient,
  profileId: string,
  locale: PushLocale,
  dateStr: string,
) => Promise<{ title?: string; line?: string; verdict?: PushVerdict | null } | null>;

/** The engine's one day verdict (calendar.ts scoreDay), shared by Today, Calendar, Ask and push. */
export type PushVerdict = {
  tone: "supportive" | "mixed" | "rest";
  best: { start: string; end: string } | null;
  best_kind?: "go" | "calm";
};

/** The day verdict for a profile's own chart (no LLM). */
export type VerdictFn = (admin: SupabaseClient, profileId: string, dateStr: string) => Promise<PushVerdict | null>;

/** Events the user saved for `dateStr` (tomorrow), for the 19:00 day-before reminder. */
export type SavedEventsFn = (
  admin: SupabaseClient,
  profileId: string,
  dateStr: string,
) => Promise<{ id: string; title: string; event_date: string; window_start: string | null; window_end: string | null }[]>;

const EVENT_LOCAL = "19:00";
const BRIEF_AI_TIMEOUT_MS = 8_000;

/** Chart-specific moments come from engine.ts (injected by index.ts to avoid an import cycle). */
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

/** Bond heads-up for tomorrow (engine.ts / bond.ts, injected like chart moments). */
export type BondMomentsFn = (
  admin: SupabaseClient,
  profileId: string,
  tz: string,
  dateStr: string,
  locale: string | null,
) => Promise<{ key: string; title: string; body: string; url: string }[]>;
const BOND_LOCAL = "19:30";

/**
 * Plan moments (bond.ts, injected): monthly outlook on the 1st, purpose opportunities and the
 * evening-before caution note. `at` is a local HH:mm slot. Deterministic engine data, no LLM.
 */
export type PlanMoment = { key: string; kind: "monthly_outlook" | "purpose_opportunity" | "caution_period"; at: string; title: string; body: string; url: string };
export type PlanMomentsFn = (
  admin: SupabaseClient,
  profileId: string,
  tz: string,
  dateStr: string,
  locale: PushLocale,
  prefs: { monthly: boolean; purpose: boolean; caution: boolean },
) => Promise<PlanMoment[]>;
export const PLAN_SLOTS = ["09:30", "19:00"] as const;

// Spam-safety rules (Chrome's on-device classifier and plain good manners):
/** No scheduled alert in the first hour after someone turns notifications on. */
const NEW_SUBSCRIPTION_GRACE_MS = 60 * 60 * 1000;
/** Local quiet hours: nothing between 21:30 and 06:30. */
const QUIET_START = "21:30";
const QUIET_END = "06:30";
/** Never more than this many scheduled alerts per local day per device. */
const DAILY_CAP = 3;
/** A good-window alert this soon after the brief repeats it; skip. */
const BRIEF_OVERLAP_MS = 45 * 60 * 1000;
const CHART_MOMENT_LOCAL = "09:00";
const WEEKLY_LOCAL = "19:00";
/** Lower number = more important when the cap bites. */
const KIND_PRIORITY: Record<PushKind, number> = {
  test: 0,
  daily_brief: 1,
  chapter_change: 2,
  child_milestone: 2,
  friend_birthday: 3,
  rahu_heads_up: 4,
  good_window: 5,
  weekly_outlook: 6,
  reading_ready: 0,
  bond_month_ready: 0,
  bond_heads_up: 3,
  saved_event: 2,
  dasha_change: 2,
  monthly_outlook: 3,
  purpose_opportunity: 3,
  caution_period: 4,
};
const DAILY_BRIEF_LOCAL = "06:45";
const LEAD_MINUTES = 10;
/** Cron runs every 5 min; anything due in the last 12 min and not yet sent goes out. */
const DUE_LOOKBACK_MS = 12 * 60 * 1000;
const MAX_FAILURES = 5;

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
  /** Click tracking: notification key + subscription id (the SW reports taps). */
  nid?: string;
  sid?: string;
};

export type SendResult = {
  subscriptionId: string;
  ok: boolean;
  status: number | null;
  gone: boolean;
  error?: string;
  host: string;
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

/** Uncompressed P-256 point (base64url) for PushManager.subscribe({applicationServerKey}). */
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

// The library throws on non-2xx but doesn't return the status; remember it per endpoint.
const lastStatus = new Map<string, number>();
const baseFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const res = await baseFetch(input, init);
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (init?.method === "POST" && lastStatus.has(url)) lastStatus.set(url, res.status);
  return res;
}) as typeof fetch;

function endpointHost(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return "invalid";
  }
}

export async function sendToSubscription(
  sub: Pick<SubscriptionRow, "id" | "endpoint" | "p256dh" | "auth">,
  payload: NotificationPayload,
  opts: { ttl: number; urgency: "high" | "normal" | "low"; topic?: string },
): Promise<SendResult> {
  const host = endpointHost(sub.endpoint);
  lastStatus.set(sub.endpoint, 0);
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
      // Topic: max 32 url-safe chars; collapses an undelivered older alert of the same kind.
      topic: opts.topic?.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || undefined,
    });
    const status = lastStatus.get(sub.endpoint) || 201;
    return { subscriptionId: sub.id, ok: true, status, gone: false, host };
  } catch (e) {
    if (e instanceof webpush.PushMessageError) {
      const status = e.response.status;
      const text = await e.response.text().catch(() => "");
      return {
        subscriptionId: sub.id,
        ok: false,
        status,
        gone: status === 404 || status === 410,
        error: `${status} ${text}`.slice(0, 300),
        host,
      };
    }
    return {
      subscriptionId: sub.id,
      ok: false,
      status: lastStatus.get(sub.endpoint) || null,
      gone: false,
      error: (e instanceof Error ? e.message : String(e)).slice(0, 300),
      host,
    };
  } finally {
    lastStatus.delete(sub.endpoint);
  }
}

function loc(raw: string | null | undefined): PushLocale {
  return raw === "en" || raw === "hi" ? raw : "te";
}

type Tone = PushVerdict["tone"] | null;
const COPY = {
  en: {
    testTitle: "Test notification ✅",
    testBody: "Muhūrta alerts work on this phone. Your daily brief lands at 6:45 AM.",
    dailyTitle: (tone: Tone) =>
      tone === "supportive" ? "Good day: go for it" : tone === "rest" ? "Keep today light" : tone === "mixed" ? "Mixed day: push on what's started" : "Here's your day",
    dailyBody: (tone: Tone, best: string, rahu: string) =>
      tone === "rest" ? `Calmest time ${best}. Skip big starts. Rahu Kalam ${rahu}.`
      : tone === "mixed" ? `Best time ${best}. Not for big starts. Rahu Kalam ${rahu}.`
      : `Best time ${best}. Rahu Kalam ${rahu}.`,
    goodTitle: (t: string) => `Your best window opens ${t}`,
    goodBody: (range: string) => `${range}. Put today's one important thing here.`,
    rahuTitle: (t: string) => `Rahu Kalam from ${t}`,
    rahuBody: (range: string) => `${range}. Skip new starts; routine stuff is fine.`,
    weeklyTitle: "Your week ahead",
    weeklyBody: (rahuLine: string) => `Good times and Rahu Kalam for every day are ready. Monday's Rahu Kalam: ${rahuLine}.`,
    openToday: "Open today",
    openTiming: "Check timing",
  },
  te: {
    testTitle: "టెస్ట్ నోటిఫికేషన్ ✅",
    testBody: "ఈ ఫోన్‌లో Muhūrta అలర్ట్స్ పని చేస్తున్నాయి. ఈరోజు సమ్మరీ ఉదయం 6:45కి వస్తుంది.",
    dailyTitle: (tone: Tone) =>
      tone === "supportive" ? "మంచి రోజు: ముందుకెళ్లండి" : tone === "rest" ? "ఈరోజు తేలిగ్గా ఉంచండి" : tone === "mixed" ? "మిక్స్‌డ్ డే: మొదలుపెట్టిన పని పూర్తి చేయండి" : "ఈరోజు మీ రోజు ఇలా ఉంది",
    dailyBody: (tone: Tone, best: string, rahu: string) =>
      tone === "rest" ? `ప్రశాంతమైన టైమ్ ${best}. పెద్ద కొత్త పనులు వద్దు. రాహుకాలం ${rahu}.`
      : tone === "mixed" ? `బెస్ట్ టైమ్ ${best}. కొత్త పెద్ద పనులు ఈరోజు వద్దు. రాహుకాలం ${rahu}.`
      : `బెస్ట్ టైమ్ ${best}. రాహుకాలం ${rahu}.`,
    goodTitle: (t: string) => `${t}కి మీ బెస్ట్ టైమ్ మొదలవుతుంది`,
    goodBody: (range: string) => `${range} — ఈరోజు ముఖ్యమైన పని ఈ టైమ్‌లో పెట్టుకోండి.`,
    rahuTitle: (t: string) => `${t} నుంచి రాహుకాలం`,
    rahuBody: (range: string) => `${range}. కొత్తవి స్టార్ట్ చేయకండి, రొటీన్ పనులు ఓకే.`,
    weeklyTitle: "వచ్చే వారం మీకు ఇలా ఉంది",
    weeklyBody: (rahuLine: string) => `ప్రతి రోజు మంచి టైమ్స్, రాహుకాలం రెడీ. సోమవారం రాహుకాలం: ${rahuLine}.`,
    openToday: "ఈరోజు చూడండి",
    openTiming: "టైమ్ చెక్ చేయండి",
  },
  hi: {
    testTitle: "आपकी माँगी हुई टेस्ट सूचना",
    testBody: "इस फ़ोन पर मुहूर्त अलर्ट काम कर रहे हैं। रोज़ का सार सुबह 6:45 बजे आएगा।",
    dailyTitle: (tone: Tone) =>
      tone === "supportive" ? "अच्छा दिन: आगे बढ़िए" : tone === "rest" ? "आज दिन हल्का रखें" : tone === "mixed" ? "मिला-जुला दिन: शुरू किया काम पूरा करें" : "मुहूर्त में आपका दिन",
    dailyBody: (tone: Tone, best: string, rahu: string) =>
      tone === "rest" ? `सबसे शांत समय ${best}। बड़ी शुरुआत आज नहीं। राहुकाल ${rahu}।`
      : tone === "mixed" ? `सबसे अच्छा समय ${best}। बड़ी शुरुआत आज नहीं। राहुकाल ${rahu}।`
      : `सबसे अच्छा समय ${best}। राहुकाल ${rahu}।`,
    goodTitle: (t: string) => `${t} से आपका सबसे अच्छा समय`,
    goodBody: (range: string) => `${range}। आज का एक ज़रूरी काम इसी समय रखें।`,
    rahuTitle: (t: string) => `${t} से राहुकाल`,
    rahuBody: (range: string) => `${range}। रोज़मर्रा के कामों के लिए हल्का समय।`,
    weeklyTitle: "आपका आने वाला हफ़्ता",
    weeklyBody: (rahuLine: string) => `हर दिन के शुभ समय और राहुकाल तैयार हैं। सोमवार का राहुकाल: ${rahuLine}।`,
    openToday: "आज देखें",
    openTiming: "समय देखें",
  },
} as const;

function basePayload(kind: PushKind, l: PushLocale, tag: string): Omit<NotificationPayload, "title" | "body" | "url" | "actions"> {
  return {
    kind,
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    tag,
    renotify: kind !== "daily_brief",
    lang: l,
    timestamp: Date.now(),
  };
}

export function testPayload(localeRaw: string | null | undefined): NotificationPayload {
  const l = loc(localeRaw);
  const c = COPY[l];
  return {
    ...basePayload("test", l, "muh-test"),
    renotify: true,
    title: c.testTitle,
    body: c.testBody,
    image: "/notifications/daily.png",
    url: "/today?src=push_test",
    actions: [
      { action: "today", title: c.openToday, url: "/today?src=push_test" },
      { action: "timing", title: c.openTiming, url: "/timing?src=push_test" },
    ],
  };
}

type DueEvent = { key: string; at: number; payload: NotificationPayload; urgency: "high" | "normal"; ttl: number };

function clock12(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  if (!m) return hhmm;
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h >= 12 ? "PM" : "AM"}`;
}

function fmtRange(a: string, b: string): string {
  return `${clock12(a)} – ${clock12(b)}`;
}

/** Today's alerts for one subscriber, from their saved city (same math as the Today screen). */
export function eventsForDay(
  dateStr: string,
  tz: string,
  lat: number,
  lng: number,
  localeRaw: string | null | undefined,
  prefs: PushPrefs,
  verdict: PushVerdict | null = null,
): DueEvent[] {
  const l = loc(localeRaw);
  const c = COPY[l];
  const noon = DateTime.fromISO(dateStr, { zone: tz }).set({ hour: 12 }).toJSDate();
  const sun = sunriseSunset(noon, lat, lng);
  if (!Number.isFinite(sun.sunrise.getTime()) || !Number.isFinite(sun.sunset.getTime())) return [];
  const weekday = DateTime.fromISO(dateStr, { zone: tz }).weekday % 7;
  const { good, caution } = goodAndCautionWindows(divideDaylight(sun, weekday), tz);
  const rahu = caution.find((w) => w.label === "Rahu Kalam");
  const at = (hhmm: string) => DateTime.fromISO(`${dateStr}T${hhmm}`, { zone: tz }).toMillis();
  const out: DueEvent[] = [];

  // The verdict decides the one window we call "best" (same as Today/Calendar). Without a chart
  // (no birth details yet) the first clean window stands in.
  const best = verdict ? verdict.best : good[0] ?? null;
  const tone = verdict?.tone ?? null;
  if (prefs.daily && (best || good[0])) {
    const bestTxt = best ? fmtRange(best.start, best.end) : "—";
    const rahuTxt = rahu ? fmtRange(rahu.start, rahu.end) : "—";
    out.push({
      key: `daily:${dateStr}`,
      at: at(DAILY_BRIEF_LOCAL),
      urgency: "normal",
      ttl: 3 * 60 * 60,
      payload: {
        ...basePayload("daily_brief", l, `muh-daily-${dateStr}`),
        title: c.dailyTitle(tone),
        body: c.dailyBody(tone, bestTxt, rahuTxt),
        image: "/notifications/daily.png",
        url: "/today?src=push_daily",
        actions: [
          { action: "today", title: c.openToday, url: "/today?src=push_daily" },
          { action: "timing", title: c.openTiming, url: "/timing?src=push_daily" },
        ],
      },
    });
  }
  // One good-time alert, for the best window only, and none on keep-light days.
  if (prefs.good && best && tone !== "rest" && verdict?.best_kind !== "calm") {
    out.push({
      key: `good:${dateStr}:${best.start}`,
      at: at(best.start) - LEAD_MINUTES * 60_000,
      urgency: "high",
      ttl: LEAD_MINUTES * 60 + 300,
      payload: {
        ...basePayload("good_window", l, `muh-good-${dateStr}`),
        title: c.goodTitle(clock12(best.start)),
        body: c.goodBody(fmtRange(best.start, best.end)),
        image: "/notifications/good.png",
        url: "/today?src=push_good",
        actions: [
          { action: "today", title: c.openToday, url: "/today?src=push_good" },
          { action: "timing", title: c.openTiming, url: "/timing?src=push_good" },
        ],
      },
    });
  }
  if (prefs.rahu && rahu) {
    out.push({
      key: `rahu:${dateStr}:${rahu.start}`,
      at: at(rahu.start) - LEAD_MINUTES * 60_000,
      urgency: "high",
      ttl: LEAD_MINUTES * 60 + 300,
      payload: {
        ...basePayload("rahu_heads_up", l, `muh-rahu-${dateStr}`),
        title: c.rahuTitle(clock12(rahu.start)),
        body: c.rahuBody(fmtRange(rahu.start, rahu.end)),
        image: "/notifications/rahu.png",
        url: "/today?src=push_rahu",
        actions: [{ action: "today", title: c.openToday, url: "/today?src=push_rahu" }],
      },
    });
  }
  return out;
}

export function normalizePrefs(raw: unknown): PushPrefs {
  const p = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const flag = (k: keyof PushPrefs) => (typeof p[k] === "boolean" ? (p[k] as boolean) : DEFAULT_PUSH_PREFS[k]);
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
  };
}

function firstGoodWindowText(dateStr: string, tz: string, lat: number, lng: number): string {
  const day = DateTime.fromISO(dateStr, { zone: tz });
  const sun = sunriseSunset(day.set({ hour: 12 }).toJSDate(), lat, lng);
  if (!Number.isFinite(sun.sunrise.getTime())) return "";
  const { good } = goodAndCautionWindows(divideDaylight(sun, day.weekday % 7), tz);
  return good[0] ? fmtRange(good[0].start, good[0].end) : "";
}

function inQuietHours(atMs: number, tz: string): boolean {
  const hm = DateTime.fromMillis(atMs, { zone: tz }).toFormat("HH:mm");
  return hm >= QUIET_START || hm < QUIET_END;
}

/** Sunday-evening outlook (+ Monday's Rahu Kalam so it carries something concrete). */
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
      ...basePayload("weekly_outlook", l, `muh-weekly-${dateStr}`),
      renotify: false,
      title: c.weeklyTitle,
      body: c.weeklyBody(rahu ? fmtRange(rahu.start, rahu.end) : "—"),
      image: "/notifications/daily.png",
      url: "/today?src=push_weekly",
      actions: [{ action: "today", title: c.openToday, url: "/today?src=push_weekly" }],
    },
  };
}

async function recordResult(
  admin: SupabaseClient,
  sub: SubscriptionRow,
  key: string,
  kind: PushKind,
  r: SendResult,
) {
  const now = new Date().toISOString();
  await admin.from("push_deliveries").upsert({
    subscription_id: sub.id,
    profile_id: sub.profile_id,
    notification_key: key,
    kind,
    status_code: r.status,
    ok: r.ok,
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
    // 404/410 = the browser dropped this subscription; stop sending to it.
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
    const payload = testPayload(localeRaw ?? sub.locale);
    const r = await sendToSubscription(sub, payload, { ttl: 600, urgency: "high", topic: "muhtest" });
    await recordResult(admin, sub, `test:${Date.now()}`, "test", r);
    results.push(r);
  }
  return results;
}

const READY_COPY: Record<PushLocale, { title: string; body: (who: string | null) => string; open: string }> = {
  en: {
    title: "Your reading is ready ✨",
    body: (who) => who ? `${who}'s reading is ready. Open it for the chapter and today's times.` : "Your chapter, today's card and good times are ready. Tap to open.",
    open: "Open reading",
  },
  te: {
    title: "మీ రీడింగ్ రెడీ ✨",
    body: (who) => who ? `${who} రీడింగ్ రెడీ. చాప్టర్, ఈరోజు టైమ్స్ చూడండి.` : "మీ లైఫ్ చాప్టర్, ఈరోజు కార్డ్, మంచి టైమ్స్ — అన్నీ రెడీ. ఓపెన్ చేయండి.",
    open: "ఓపెన్ చేయండి",
  },
  hi: {
    title: "आपकी रीडिंग तैयार है",
    body: (who) => who ? `${who} की रीडिंग तैयार है। अध्याय और आज का समय देखें।` : "आपका जीवन अध्याय, आज का कार्ड और शुभ समय तैयार है। खोलें।",
    open: "खोलें",
  },
};

/** One-off "your reading is ready" alert after a background generation finishes. */
export async function sendReadingReadyToProfile(
  admin: SupabaseClient,
  profileId: string,
  readingId: string,
  localeRaw: string | null | undefined,
  subjectLabel: string | null,
  url = "/today?src=push_ready",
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
      .eq("subscription_id", sub.id).eq("notification_key", key).maybeSingle();
    if (done) continue;
    const l = loc(localeRaw ?? sub.locale);
    const c = READY_COPY[l];
    const payload: NotificationPayload = {
      ...basePayload("reading_ready", l, `muh-ready-${readingId.slice(0, 8)}`),
      renotify: true,
      title: c.title,
      body: c.body(subjectLabel),
      image: "/notifications/daily.png",
      url,
      actions: [{ action: "open", title: c.open, url }],
    };
    const r = await sendToSubscription(sub, payload, { ttl: 6 * 60 * 60, urgency: "high", topic: "muhready" });
    await recordResult(admin, sub, key, "reading_ready", r);
    results.push(r);
  }
  return results;
}

/** One-off alert (e.g. "monthly couple guide ready"); once per subscription + key. */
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
    .select("id, profile_id, endpoint, p256dh, auth, locale, timezone, prefs, failure_count")
    .eq("profile_id", profileId)
    .is("disabled_at", null);
  if (error) throw error;
  const results: SendResult[] = [];
  for (const sub of (data ?? []) as SubscriptionRow[]) {
    if (opts.pref && !normalizePrefs(sub.prefs)[opts.pref]) continue;
    const tz = sub.timezone || "Asia/Kolkata";
    if (inQuietHours(Date.now(), tz)) continue;
    const { data: done } = await admin.from("push_deliveries").select("notification_key")
      .eq("subscription_id", sub.id).eq("notification_key", key).maybeSingle();
    if (done) continue;
    const l = loc(opts.localeRaw ?? sub.locale);
    const c = build(l);
    const payload: NotificationPayload = {
      ...basePayload(kind, l, `muh-${kind}-${key.slice(-10)}`),
      renotify: true,
      title: c.title,
      body: c.body,
      image: "/notifications/daily.png",
      url: c.url,
      actions: [{ action: "open", title: c.open, url: c.url }],
    };
    const r = await sendToSubscription(sub, payload, { ttl: 12 * 60 * 60, urgency: "normal", topic: kind.replace(/_/g, "") });
    await recordResult(admin, sub, key, kind, r);
    results.push(r);
  }
  return results;
}

/** Cron entry point: send every alert that became due since the last run, once. */
const EVENT_COPY: Record<PushLocale, { title: (t: string) => string; body: (when: string) => string }> = {
  en: {
    title: (t) => `Tomorrow: ${t}`.slice(0, 60),
    body: (w) => w ? `Your saved good time is ${w}. Get things ready tonight.` : "You saved this for tomorrow. Get things ready tonight.",
  },
  te: {
    title: (t) => `రేపు: ${t}`.slice(0, 60),
    body: (w) => w ? `మీరు సేవ్ చేసిన మంచి టైమ్ ${w}. ఈ రాత్రే రెడీ చేసుకోండి.` : "రేపటి కోసం మీరు దీన్ని సేవ్ చేశారు. ఈ రాత్రే రెడీ చేసుకోండి.",
  },
  hi: {
    title: (t) => `कल: ${t}`.slice(0, 60),
    body: (w) => w ? `आपका सेव किया अच्छा समय ${w} है। आज रात ही तैयारी कर लीजिए।` : "आपने इसे कल के लिए सेव किया है। आज रात ही तैयारी कर लीजिए।",
  },
};

const EVENT7_COPY: Record<PushLocale, { title: (t: string) => string; body: string }> = {
  en: { title: (t) => `In a week: ${t}`.slice(0, 60), body: "Your saved date is a week away. A good time to start getting ready." },
  te: { title: (t) => `వారంలో: ${t}`.slice(0, 60), body: "మీరు సేవ్ చేసిన తేదీకి ఇంకో వారం ఉంది. ఏర్పాట్లు మొదలుపెట్టడానికి మంచి సమయం." },
  hi: { title: (t) => `एक हफ़्ते में: ${t}`.slice(0, 60), body: "आपकी सेव की गई तारीख एक हफ़्ते दूर है। तैयारी शुरू करने का अच्छा समय।" },
};

/** SW reports a tap on a notification (or one of its actions). Best effort, first tap wins. */
export async function recordPushClick(admin: SupabaseClient, sid: string, nid: string, action: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(sid) || !nid || nid.length > 160) return false;
  const { data, error } = await admin.from("push_deliveries")
    .update({ clicked_at: new Date().toISOString(), click_action: (action || "open").slice(0, 40) })
    .eq("subscription_id", sid).eq("notification_key", nid).is("clicked_at", null).select("id");
  if (error) return false;
  return (data ?? []).length > 0;
}

export async function dispatchDuePush(
  admin: SupabaseClient,
  nowMs = Date.now(),
  chartMoments?: ChartMomentsFn,
  bondMoments?: BondMomentsFn,
  extras: { briefLine?: BriefLineFn; savedEvents?: SavedEventsFn; verdict?: VerdictFn; planMoments?: PlanMomentsFn } = {},
) {
  const { data, error } = await admin
    .from("push_subscriptions")
    .select(
      "id, profile_id, endpoint, p256dh, auth, locale, timezone, prefs, failure_count, created_at, profiles!inner(current_timezone, current_lat, current_lng)",
    )
    .is("disabled_at", null)
    .limit(2000);
  if (error) throw error;
  type Row = SubscriptionRow & {
    profiles: { current_timezone: string | null; current_lat: number | null; current_lng: number | null } | null;
  };
  const rows = (data ?? []) as unknown as Row[];
  let considered = 0;
  let sent = 0;
  let failed = 0;
  let suppressed = 0;
  const momentsCache = new Map<string, Awaited<ReturnType<ChartMomentsFn>>>();
  const verdictCache = new Map<string, PushVerdict | null>();
  const isDue = (at: number) => at <= nowMs && nowMs - at <= DUE_LOOKBACK_MS;

  for (const sub of rows) {
    const p = sub.profiles;
    const tz = p?.current_timezone || sub.timezone || "Asia/Kolkata";
    const lat = p?.current_lat != null ? Number(p.current_lat) : 17.385;
    const lng = p?.current_lng != null ? Number(p.current_lng) : 78.4867;
    const dateStr = DateTime.fromMillis(nowMs, { zone: tz }).toISODate();
    if (!dateStr) continue;
    const prefs = normalizePrefs(sub.prefs);
    const l = loc(sub.locale);
    const vKey = `${sub.profile_id}:${dateStr}`;
    if (extras.verdict && !verdictCache.has(vKey)) verdictCache.set(vKey, await extras.verdict(admin, sub.profile_id, dateStr).catch(() => null));
    const all = eventsForDay(dateStr, tz, lat, lng, sub.locale, prefs, verdictCache.get(vKey) ?? null);
    const brief = all.find((e) => e.payload.kind === "daily_brief");
    let due = all.filter((e) => isDue(e.at));
    // The brief already lists the first good window; don't repeat it within 45 min.
    if (brief) {
      due = due.filter((e) => !(e.payload.kind === "good_window" && e.at - brief.at < BRIEF_OVERLAP_MS));
    }

    // Morning brief: one short AI line from the daily context summary, generated on time
    // (not Batch); the engine's times stay in the body. Template copy if it is slow or down.
    const dueBrief = due.find((e) => e.payload.kind === "daily_brief");
    if (dueBrief && extras.briefLine) {
      const ai = await Promise.race([
        extras.briefLine(admin, sub.profile_id, l, dateStr).catch(() => null),
        new Promise<null>((r) => setTimeout(() => r(null), BRIEF_AI_TIMEOUT_MS)),
      ]);
      if (ai?.line) {
        dueBrief.payload = {
          ...dueBrief.payload,
          title: dueBrief.payload.title.slice(0, 60),
          body: `${ai.line.slice(0, 140)}\n${dueBrief.payload.body}`,
        };
      }
    }

    const eventAt = DateTime.fromISO(`${dateStr}T${EVENT_LOCAL}`, { zone: tz }).toMillis();
    if (extras.savedEvents && prefs.events && isDue(eventAt)) {
      const tomorrow = DateTime.fromISO(dateStr, { zone: tz }).plus({ days: 1 }).toISODate()!;
      const evs = await extras.savedEvents(admin, sub.profile_id, tomorrow).catch(() => []);
      for (const ev of evs.slice(0, 2)) {
        const c = COPY[l];
        const when = ev.window_start && ev.window_end ? fmtRange(ev.window_start, ev.window_end) : "";
        due.push({
          key: `event:${ev.id}:${ev.event_date}`,
          at: eventAt,
          urgency: "normal",
          ttl: 3 * 60 * 60,
          payload: {
            ...basePayload("saved_event", l, `muh-event-${ev.id}`),
            renotify: false,
            title: EVENT_COPY[l].title(ev.title),
            body: EVENT_COPY[l].body(when),
            image: "/notifications/good.png",
            url: `/calendar?date=${ev.event_date}&src=push_event`,
            actions: [{ action: "open", title: c.openTiming, url: `/calendar?date=${ev.event_date}&src=push_event` }],
          },
        });
      }
    }

    // Saved date, a week ahead (the day-before reminder is above).
    if (extras.savedEvents && prefs.events && isDue(eventAt)) {
      const inWeek = DateTime.fromISO(dateStr, { zone: tz }).plus({ days: 7 }).toISODate()!;
      const evs = await extras.savedEvents(admin, sub.profile_id, inWeek).catch(() => []);
      for (const ev of evs.slice(0, 1)) {
        const url = `/calendar?date=${ev.event_date}&src=push_event7`;
        due.push({
          key: `event7:${ev.id}:${ev.event_date}`,
          at: eventAt,
          urgency: "normal",
          ttl: 6 * 60 * 60,
          payload: {
            ...basePayload("saved_event", l, `muh-event7-${ev.id}`),
            renotify: false,
            title: EVENT7_COPY[l].title(ev.title),
            body: EVENT7_COPY[l].body,
            image: "/notifications/good.png",
            url,
            actions: [{ action: "open", title: COPY[l].openTiming, url }],
          },
        });
      }
    }

    if (extras.planMoments && (prefs.monthly || prefs.purpose || prefs.caution)) {
      const slot = PLAN_SLOTS.find((s) => isDue(DateTime.fromISO(`${dateStr}T${s}`, { zone: tz }).toMillis()));
      if (slot) {
        const ms = await extras.planMoments(admin, sub.profile_id, tz, dateStr, l, prefs).catch((e) => {
          console.warn("[push_dispatch] plan moments failed", e instanceof Error ? e.message : e);
          return [] as PlanMoment[];
        });
        for (const m of ms.filter((x) => x.at === slot)) {
          due.push({
            key: m.key,
            at: DateTime.fromISO(`${dateStr}T${slot}`, { zone: tz }).toMillis(),
            urgency: "normal",
            ttl: 6 * 60 * 60,
            payload: {
              ...basePayload(m.kind, l, `muh-${m.kind}-${dateStr}`),
              renotify: false,
              title: m.title,
              body: m.body,
              image: m.kind === "caution_period" ? "/notifications/daily.png" : "/notifications/good.png",
              url: m.url,
              actions: [{ action: "open", title: COPY[l].openTiming, url: m.url }],
            },
          });
        }
      }
    }

    if (prefs.weekly) {
      const wk = weeklyEvent(dateStr, tz, lat, lng, l);
      if (wk && isDue(wk.at)) due.push(wk);
    }

    const momentAt = DateTime.fromISO(`${dateStr}T${CHART_MOMENT_LOCAL}`, { zone: tz }).toMillis();
    if (chartMoments && isDue(momentAt) && (prefs.chapter || prefs.child || prefs.friends)) {
      const cacheKey = `${sub.profile_id}:${dateStr}:${l}`;
      let moments = momentsCache.get(cacheKey);
      if (!moments) {
        const goodTxt = firstGoodWindowText(dateStr, tz, lat, lng);
        moments = await chartMoments(admin, sub.profile_id, tz, dateStr, l, prefs, goodTxt).catch((e) => {
          console.warn("[push_dispatch] chart moments failed", e instanceof Error ? e.message : e);
          return [];
        });
        momentsCache.set(cacheKey, moments);
      }
      for (const m of moments) {
        due.push({
          key: m.key,
          at: momentAt,
          urgency: "normal",
          ttl: 8 * 60 * 60,
          payload: {
            ...basePayload(m.kind, l, `muh-${m.kind}-${m.key.split(":")[1] ?? dateStr}`),
            renotify: false,
            title: m.title,
            body: m.body,
            image: m.image,
            url: m.url,
            actions: [{ action: "open", title: COPY[l].openToday, url: m.url }],
          },
        });
      }
    }
    const bondAt = DateTime.fromISO(`${dateStr}T${BOND_LOCAL}`, { zone: tz }).toMillis();
    if (bondMoments && prefs.bond && isDue(bondAt)) {
      const ms = await bondMoments(admin, sub.profile_id, tz, dateStr, l).catch((e) => {
        console.warn("[push_dispatch] bond moments failed", e instanceof Error ? e.message : e);
        return [];
      });
      for (const m of ms) {
        due.push({
          key: m.key,
          at: bondAt,
          urgency: "normal",
          ttl: 3 * 60 * 60,
          payload: {
            ...basePayload("bond_heads_up", l, `muh-bond-${dateStr}`),
            renotify: false,
            title: m.title,
            body: m.body,
            image: "/notifications/daily.png",
            url: m.url,
            actions: [{ action: "open", title: COPY[l].openToday, url: m.url }],
          },
        });
      }
    }
    if (!due.length) continue;

    // New subscribers get a quiet first hour (only the test they asked for).
    const createdMs = sub.created_at ? Date.parse(sub.created_at) : 0;
    if (createdMs && nowMs - createdMs < NEW_SUBSCRIPTION_GRACE_MS) {
      suppressed += due.length;
      continue;
    }
    due = due.filter((e) => {
      if (inQuietHours(e.at, tz)) {
        suppressed++;
        return false;
      }
      return true;
    });
    if (!due.length) continue;

    const { data: done } = await admin
      .from("push_deliveries")
      .select("notification_key")
      .eq("subscription_id", sub.id)
      .in("notification_key", due.map((e) => e.key));
    const doneKeys = new Set(((done ?? []) as { notification_key: string }[]).map((d) => d.notification_key));
    due = due.filter((e) => !doneKeys.has(e.key));
    if (!due.length) continue;

    const dayStartIso = DateTime.fromMillis(nowMs, { zone: tz }).startOf("day").toUTC().toISO();
    const { count: sentToday } = await admin
      .from("push_deliveries")
      .select("id", { count: "exact", head: true })
      .eq("subscription_id", sub.id)
      .eq("ok", true)
      .neq("kind", "test")
      .gte("sent_at", dayStartIso ?? new Date(nowMs - 86400_000).toISOString());
    let budget = Math.max(0, DAILY_CAP - (sentToday ?? 0));
    due.sort((a, b) => KIND_PRIORITY[a.payload.kind] - KIND_PRIORITY[b.payload.kind]);

    for (const ev of due) {
      if (budget <= 0) {
        suppressed++;
        continue;
      }
      considered++;
      const r = await sendToSubscription(sub, { ...ev.payload, nid: ev.key, sid: sub.id }, {
        ttl: ev.ttl,
        urgency: ev.urgency,
        topic: ev.payload.kind,
      });
      await recordResult(admin, sub, ev.key, ev.payload.kind, r);
      if (r.ok) {
        sent++;
        budget--;
      } else failed++;
      if (r.gone) break;
    }
  }
  return { subscriptions: rows.length, considered, sent, failed, suppressed, at: new Date(nowMs).toISOString() };
}
