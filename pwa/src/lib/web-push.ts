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

const ALL_OFF: PushPrefs = {
  daily: false, good: false, rahu: false, chapter: false, child: false, friends: false,
  weekly: false, bond: false, events: false, monthly: false, purpose: false,
  caution: false, transit: false, ritual: false,
};
/** Granting browser permission does not turn on any categories. Events require an explicit saved reminder. */
export const PRESET_PREFS: Record<PushPreset, PushPrefs> = {
  essential: { ...ALL_OFF, events: true },
  balanced: { ...ALL_OFF, daily: true, events: true },
  full: { ...ALL_OFF, daily:true, good:true, rahu:true, chapter:true, child:true, friends:true,
    weekly:true, bond:true, events:true, monthly:true, purpose:true, caution:true, transit:false, ritual:true },
};
export const DEFAULT_PREFS: PushPrefs = { ...ALL_OFF };
export type PushActivation = { purpose: "daily" | "events" | "ready"; userId: string; chartProfileId?: string | null; prefs?: PushPrefs };
export type PushActivationResult = { readyRequested?: boolean; readyAlreadyComplete?: boolean };

export type PushDeviceStatus = {
  supported: boolean;
  /** The server state is authoritative; network errors are not reported as "off". */
  statusKnown: boolean;
  devices: number;
  readyRequested?: boolean;
  readyOnly?: boolean;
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
  userId: string,
  activation?: PushActivation,
): Promise<PushActivationResult> {
  const json = "toJSON" in sub ? sub.toJSON() : sub;
  const { res, json: out } = await post({
    action: "push_subscribe",
    locale, timezone,
    user_agent: navigator.userAgent,
    installed: isStandalone(),
    subscription: json,
    ...(activation ? { consented:true, purpose:activation.purpose, chart_profile_id:activation.chartProfileId ?? "self",
      ...(activation.prefs ? {prefs:activation.prefs} : {}) } : { consented:false }),
  });
  if (!res.ok || out.ok === false) throw new Error(out.error?.toString() ?? "save_failed");
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify({ userId, endpoint:json.endpoint, locale, timezone, installed:isStandalone(), at:Date.now() }));
  } catch { /* private mode */ }
  return { readyRequested:out.readyRequested===true, readyAlreadyComplete:out.readyAlreadyComplete===true };
}

/** Only call this on a deliberate user action. OS permission is not account consent. */
export async function enablePush(locale: string, timezone: string, activation: PushActivation): Promise<PushActivationResult> {
  if (!activation.userId) throw new Error("sign_in_required");
  if (!pushSupported()) throw new Error("unsupported");
  const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") throw new Error(permission === "denied" ? "denied" : "dismissed");
  const { res, json } = await post({ action:"push_config" });
  const publicKey = json.publicKey?.toString() ?? "";
  if (!res.ok || !publicKey) throw new Error("server_not_configured");
  const key = keyBytes(publicKey), reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub,key)) {
    // A deliberate activation may repair an outdated local key, but not silently.
    if (!await sub.unsubscribe()) throw new Error("subscription_repair_failed");
    sub=null;
  }
  let created=false;
  if (!sub) { sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});created=true; }
  try {
    return await saveSubscription(sub,locale,timezone,activation.userId,activation);
  } catch(e) {
    if(created) await sub.unsubscribe().catch(()=>false);
    throw e;
  }
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) throw new Error("device_unavailable");
  // Revoke server delivery first. A failed request must not make Settings claim alerts stopped.
  const {res,json}=await post({action:"push_unsubscribe",endpoint:sub.endpoint});
  if(!res.ok || json.ok===false) throw new Error(json.error?.toString() ?? "save_failed");
  await sub.unsubscribe().catch(()=>false);
  try { localStorage.removeItem(SYNC_KEY); } catch { /* ignore */ }
}

/** Sign-out is always available. Revoke the authenticated device before losing
 * the session and unsubscribe locally even if the network is unavailable. */
export async function releasePushOnSignOut(userId?: string): Promise<boolean> {
  const limited = async <T,>(operation: Promise<T>, fallback: T): Promise<T> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try { return await Promise.race([operation, new Promise<T>(resolve => { timer=setTimeout(()=>resolve(fallback),2500); })]); }
    finally { if (timer) clearTimeout(timer); }
  };
  let local: PushSubscription | null = null;
  let localKnown = false;
  let cachedEndpoint: string | null = null;
  try {
    const saved = JSON.parse(localStorage.getItem(SYNC_KEY) ?? "{}") as { userId?: string; endpoint?: string };
    if (userId && saved.userId === userId && typeof saved.endpoint === "string") cachedEndpoint = saved.endpoint;
  } catch { /* optional cache */ }
  try {
    const found = await limited<PushSubscription | null | undefined>(currentSubscription(), undefined);
    if (found !== undefined) { local=found;localKnown=true; }
  } catch { /* report uncertain when the device is unavailable */ }
  let serverOff = false;
  const endpoint = local?.endpoint ?? cachedEndpoint;
  if (endpoint) {
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(),3000);
    try {
      const res = await fetch("/api/engine", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"push_device_logout",endpoint}),signal:controller.signal,cache:"no-store",
      });
      const json=await res.json().catch(()=>({}));
      serverOff=res.ok&&json.ok===true;
    } catch { /* local unsubscribe is still attempted */ }
    finally { clearTimeout(timeout); }
  }
  let localOff = localKnown && !local;
  if(local) {
    try { localOff = await limited(local.unsubscribe(),false); }
    catch { localOff=false; }
  }
  try { localStorage.removeItem(SYNC_KEY);localStorage.removeItem(PING_TODAY_KEY); } catch { /* optional cache */ }
  clearAppBadgeSafe();
  return serverOff || localOff;
}

export async function updatePushPrefs(prefs: PushPrefs) {
  return updatePushSettings({prefs});
}

export async function updatePushSettings(patch: {
  preset?: PushPreset; prefs?: Partial<PushPrefs>;
  briefLocalTime?: string; quietStart?: string; quietEnd?: string; pausedUntil?: string | null;
}) {
  const sub=await currentSubscription().catch(()=>null);
  const {res,json}=await post({action:"push_settings",endpoint:sub?.endpoint ?? null,...patch});
  if(!res.ok || json.ok===false) throw new Error(json.error?.toString() ?? "save_failed");
  return json;
}

/** Refresh only an already-active account/device. Never request permission, create a new
 * endpoint or use another account's cached subscription on navigation. */
export async function syncPushSubscription(locale:string,timezone:string,userId:string):Promise<void> {
  if(!userId || !pushSupported() || Notification.permission!=="granted") return;
  try {
    const sub=await currentSubscription(); if(!sub) return;
    let last:{userId?:string;endpoint?:string;locale?:string;timezone?:string;installed?:boolean;at?:number}|null=null;
    try { last=JSON.parse(localStorage.getItem(SYNC_KEY) ?? "null"); } catch { /* check server */ }
    if(last?.userId===userId && last.endpoint===sub.endpoint && last.locale===locale && last.timezone===timezone &&
      last.installed===isStandalone() && Date.now()-(last.at ?? 0)<24*60*60*1000) return;
    const status=await pushDeviceStatus();
    if(!status.statusKnown || !status.serverKnowsDevice) return;
    await saveSubscription(sub,locale,timezone,userId);
  } catch { /* best effort metadata refresh, no consent mutation */ }
}

export async function resubscribed(json:PushSubscriptionJSON,locale:string,timezone:string,userId:string) {
  // The worker may report an existing endpoint refresh. A genuinely new endpoint
  // needs a deliberate user action; the server will reject any unrecognized endpoint.
  if(!userId || !json.endpoint) return;
  await syncPushSubscription(locale,timezone,userId);
}

export async function pushDeviceStatus(context?:{chartProfileId?:string|null;locale?:string}):Promise<PushDeviceStatus> {
  const supported=pushSupported();
  let sub:PushSubscription|null=null;
  let localKnown=true;
  try { if(supported) sub=await currentSubscription(); } catch { localKnown=false; }
  const base:PushDeviceStatus={
    supported, statusKnown:false, devices:0, standalone:isStandalone(), permission:permissionState(),
    subscribed:Boolean(sub),serverConfigured:false,serverKnowsDevice:false,lastSuccessAt:null,
    lastError:null,lastDeliveredAt:null,prefs:{...DEFAULT_PREFS},preset:"essential",
    briefLocalTime:"07:00",quietStart:"21:30",quietEnd:"06:30",pausedUntil:null,unreadCount:0,
  };
  try {
    const {res,json}=await post({action:"push_status",endpoint:sub?.endpoint ?? "",
      ...(context ? {chart_profile_id:context.chartProfileId ?? "self",locale:context.locale} : {})});
    if(!res.ok||json.ok===false) return base;
    const device=json.thisDevice as Record<string,unknown>|null|undefined;
    const account=(json.accountSettings ?? device) as Record<string,unknown>|null|undefined;
    const prefs=(account?.prefs ?? null) as Partial<PushPrefs>|null;
    const presetRaw=account?.preset?.toString();
    const preset:PushPreset=presetRaw==="full"||presetRaw==="balanced"?presetRaw:"essential";
    return {
      ...base,statusKnown:localKnown,serverConfigured:json.configured===true,
      serverKnowsDevice:Boolean(sub&&device?.active), devices:Number(json.devices??0)||0,
      readyOnly:device?.readyOnly===true,
      readyRequested:json.readyRequested===true || device?.readyRequested===true,
      lastSuccessAt:device?.lastSuccessAt?.toString()??null,lastError:device?.lastError?.toString()??null,
      lastDeliveredAt:json.lastDeliveredAt?.toString()??null,prefs:{...DEFAULT_PREFS,...(prefs??{})},preset,
      briefLocalTime:account?.briefLocalTime?.toString()||"07:00",quietStart:account?.quietStart?.toString()||"21:30",
      quietEnd:account?.quietEnd?.toString()||"06:30",pausedUntil:account?.pausedUntil?String(account.pausedUntil):null,
      unreadCount:typeof json.unreadCount==="number"?json.unreadCount:0,
    };
  } catch { return base; }
}

export function deviceActive(s:PushDeviceStatus|null|undefined,includeReadyOnly=false):boolean {
  return !!(s?.statusKnown && s.supported && s.permission==="granted" && s.subscribed && s.serverKnowsDevice && (includeReadyOnly||!s.readyOnly));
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
  const sub=await currentSubscription();
  if(!sub) throw new Error("device_unavailable");
  const { res, json } = await post({ action: "push_test", locale, endpoint:sub.endpoint });
  if (!res.ok || !(Number(json.sent)>0)) throw new Error(json.error?.toString() ?? "test_failed");
  return json as never;
}
