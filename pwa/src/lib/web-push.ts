/**
 * Web Push client (10x Notification Engine): permission, PushManager subscription,
 * Smart Silence ping, 14-day Notification Inbox, Presets/Quiet Hours/Pause, and App Badge API.
 */

export type PushPermission = NotificationPermission | "unsupported";
export type PushPreset = "essential" | "balanced" | "full";

export type PushPrefs = {
  daily: boolean;
  good: boolean;
  rahu: boolean;
  chapter: boolean;
  child: boolean;
  friends: boolean;
  weekly: boolean;
  bond: boolean;
  events: boolean;
  monthly: boolean;
  purpose: boolean;
  caution: boolean;
  transit?: boolean;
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

export const DEFAULT_PREFS: PushPrefs = { ...PRESET_PREFS.balanced };

export type PushDeviceStatus = {
  supported: boolean;
  standalone: boolean;
  permission: PushPermission;
  subscribed: boolean;
  serverConfigured: boolean;
  serverKnowsDevice: boolean;
  lastSuccessAt: string | null;
  lastError: string | null;
  lastDeliveredAt: string | null;
  prefs: PushPrefs;
  preset: PushPreset;
  briefLocalTime: string;
  quietStart: string;
  quietEnd: string;
  pausedUntil: string | null;
  unreadCount: number;
};

export type InboxItem = {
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
};

const SYNC_KEY = "muh_push_sync_v1";
const PING_TODAY_KEY = "muh_push_ping_today_v1";

async function post(body: Record<string, unknown>) {
  const res = await fetch("/api/engine", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { res, json };
}

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    typeof Notification !== "undefined"
  );
}

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function isIosSafariNotStandalone(): boolean {
  return isIosDevice() && !isStandalone();
}

export function permissionState(): PushPermission {
  if (!pushSupported()) return "unsupported";
  return Notification.permission;
}

export function clearAppBadgeSafe(): void {
  if (typeof navigator === "undefined") return;
  const nav = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
  if (typeof nav.clearAppBadge === "function") {
    void nav.clearAppBadge().catch(() => undefined);
  }
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (!existing) await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  return await navigator.serviceWorker.ready;
}

function keyBytes(b64url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (b64url.length % 4)) % 4);
  const raw = atob(b64url.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function sameKey(sub: PushSubscription, key: Uint8Array): boolean {
  const current = sub.options?.applicationServerKey;
  if (!current) return true;
  const a = new Uint8Array(current);
  return a.length === key.length && a.every((v, i) => v === key[i]);
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

async function saveSubscription(
  sub: PushSubscription | PushSubscriptionJSON,
  locale: string,
  timezone: string,
  prefs?: PushPrefs,
) {
  const json = "toJSON" in sub ? sub.toJSON() : sub;
  const { res, json: out } = await post({
    action: "push_subscribe",
    locale,
    timezone,
    user_agent: navigator.userAgent,
    installed: isStandalone(),
    subscription: json,
    ...(prefs ? { prefs } : {}),
  });
  if (!res.ok) throw new Error(out.error?.toString() ?? "Could not save this device");
  try {
    localStorage.setItem(
      SYNC_KEY,
      JSON.stringify({ endpoint: json.endpoint, locale, installed: isStandalone(), at: Date.now() }),
    );
  } catch {
    /* ignore */
  }
}

export async function enablePush(locale: string, timezone: string, prefs?: PushPrefs): Promise<void> {
  if (!pushSupported()) throw new Error("unsupported");
  const permission =
    Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") throw new Error(permission === "denied" ? "denied" : "dismissed");
  const { res, json } = await post({ action: "push_config" });
  const publicKey = json.publicKey?.toString() ?? "";
  if (!res.ok || !publicKey) throw new Error("server_not_configured");
  const key = keyBytes(publicKey);
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub, key)) {
    await sub.unsubscribe();
    sub = null;
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await saveSubscription(sub, locale, timezone, prefs);
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe().catch(() => false);
  await post({ action: "push_unsubscribe", endpoint });
  try {
    localStorage.removeItem(SYNC_KEY);
  } catch {
    /* ignore */
  }
}

export async function updatePushPrefs(prefs: PushPrefs, locale: string, timezone: string) {
  const sub = await currentSubscription();
  if (!sub) return;
  await saveSubscription(sub, locale, timezone, prefs);
}

export async function updatePushSettings(patch: {
  preset?: PushPreset;
  prefs?: Partial<PushPrefs>;
  briefLocalTime?: string;
  quietStart?: string;
  quietEnd?: string;
  pausedUntil?: string | null;
}) {
  const sub = await currentSubscription().catch(() => null);
  const { res, json } = await post({
    action: "push_settings",
    endpoint: sub?.endpoint ?? null,
    ...patch,
  });
  if (!res.ok) throw new Error(json.error?.toString() ?? "Could not save settings");
  return json;
}

export async function syncPushSubscription(locale: string, timezone: string): Promise<void> {
  if (!pushSupported() || Notification.permission !== "granted") return;
  const sub = await currentSubscription();
  if (!sub) return;
  try {
    const raw = localStorage.getItem(SYNC_KEY);
    const last = raw
      ? (JSON.parse(raw) as { endpoint?: string; locale?: string; installed?: boolean; at?: number })
      : null;
    if (
      last?.endpoint === sub.endpoint &&
      last.locale === locale &&
      last.installed === isStandalone() &&
      Date.now() - (last.at ?? 0) < 24 * 60 * 60 * 1000
    ) {
      return;
    }
  } catch {
    /* re-sync */
  }
  await saveSubscription(sub, locale, timezone).catch(() => undefined);
}

export async function resubscribed(json: PushSubscriptionJSON, locale: string, timezone: string) {
  await saveSubscription(json, locale, timezone).catch(() => undefined);
}

export async function pushDeviceStatus(): Promise<PushDeviceStatus> {
  const supported = pushSupported();
  const sub = supported ? await currentSubscription().catch(() => null) : null;
  const base: PushDeviceStatus = {
    supported,
    standalone: isStandalone(),
    permission: permissionState(),
    subscribed: Boolean(sub),
    serverConfigured: false,
    serverKnowsDevice: false,
    lastSuccessAt: null,
    lastError: null,
    lastDeliveredAt: null,
    prefs: DEFAULT_PREFS,
    preset: "balanced",
    briefLocalTime: "06:45",
    quietStart: "21:30",
    quietEnd: "06:30",
    pausedUntil: null,
    unreadCount: 0,
  };
  try {
    const { res, json } = await post({ action: "push_status", endpoint: sub?.endpoint ?? "" });
    if (!res.ok) return base;
    const device = json.thisDevice as Record<string, unknown> | null | undefined;
    const prefs = (device?.prefs ?? null) as Partial<PushPrefs> | null;
    const presetRaw = device?.preset?.toString();
    const preset: PushPreset = presetRaw === "essential" || presetRaw === "full" ? presetRaw : "balanced";
    return {
      ...base,
      serverConfigured: json.configured === true,
      serverKnowsDevice: Boolean(device?.active),
      lastSuccessAt: device?.lastSuccessAt?.toString() ?? null,
      lastError: device?.lastError?.toString() ?? null,
      lastDeliveredAt: json.lastDeliveredAt?.toString() ?? null,
      prefs: { ...DEFAULT_PREFS, ...(prefs ?? {}) },
      preset,
      briefLocalTime: device?.briefLocalTime?.toString() || "06:45",
      quietStart: device?.quietStart?.toString() || "21:30",
      quietEnd: device?.quietEnd?.toString() || "06:30",
      pausedUntil: device?.pausedUntil ? device.pausedUntil.toString() : null,
      unreadCount: typeof json.unreadCount === "number" ? json.unreadCount : 0,
    };
  } catch {
    return base;
  }
}

export async function fetchNotificationInbox(limit = 30): Promise<{ items: InboxItem[]; unreadCount: number }> {
  try {
    const { res, json } = await post({ action: "notifications_inbox", limit });
    if (!res.ok) return { items: [], unreadCount: 0 };
    return {
      items: Array.isArray(json.items) ? (json.items as InboxItem[]) : [],
      unreadCount: typeof json.unreadCount === "number" ? json.unreadCount : 0,
    };
  } catch {
    return { items: [], unreadCount: 0 };
  }
}

export async function markNotificationsRead(ids?: string[]): Promise<void> {
  clearAppBadgeSafe();
  await post({ action: "notifications_read", ...(ids ? { ids } : {}) }).catch(() => undefined);
}

/** Silently record /today open (throttled to once every 30 min) so Smart Silence skips nagging briefs. */
export async function pingTodayOpened(): Promise<void> {
  clearAppBadgeSafe();
  try {
    const last = Number(sessionStorage.getItem(PING_TODAY_KEY) || "0");
    if (Date.now() - last < 30 * 60 * 1000) return;
    sessionStorage.setItem(PING_TODAY_KEY, String(Date.now()));
  } catch {
    /* ignore */
  }
  await post({ action: "notifications_ping_opened" }).catch(() => undefined);
}

export async function sendTestPush(locale: string): Promise<{
  sent: number;
  total: number;
  results: { ok: boolean; status: number | null; host: string; error: string | null }[];
}> {
  const { res, json } = await post({ action: "push_test", locale });
  if (!res.ok) throw new Error(json.error?.toString() ?? "Test failed");
  return json as never;
}
