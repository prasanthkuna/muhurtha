/** Notification data is read only from the authenticated inbox/resolver. Never route
 * arbitrary action URLs, external hosts, raw profile names or unrecognized query fields. */
export const NOTIFICATION_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validAlertDate(raw: string | null | undefined): raw is string {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const t = Date.parse(raw);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === raw;
}
export function validAlertMonth(raw: string | null | undefined): raw is string {
  return !!raw && /^\d{4}-(?:0[1-9]|1[0-2])$/.test(raw);
}
const FOCUS = new Set(["windows", "chandra", "rahu", "golden", "event", "ritual", "brief", "today", "month", "week"]);
const INTENT = /^[a-z][a-z0-9_]{0,39}$/;
const LENS = new Set(["career", "money", "relationship", "children", "health", "work", "home", "learning", "self", "family", "wealth", "business"]);
const PERIOD = /^[a-zA-Z0-9_-]{1,90}$/;
export function notificationOpenPath(id: string): string | null {
  return NOTIFICATION_UUID.test(id) ? "/notifications/open?id=" + encodeURIComponent(id) : null;
}

export function safeNotificationTarget(raw: unknown): { path: string; chart: string | null } | null {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//") ||
      raw.length > 1200 || /[\\\u0000-\u0020\u007f]/.test(raw) || /%(?:00|0[ad]|5c)/i.test(raw)) return null;
  try {
    const input = new URL(raw, "https://local.invalid");
    if (input.origin !== "https://local.invalid") return null;
    const p = input.pathname;
    const q = input.searchParams;
    const out = new URLSearchParams();
    let target = p === "/today" || p === "/timing" ? "/calendar" : p === "/decode" || p === "/me" ? "/you" : p;
    const chart = q.get("chart");
    if (chart && chart !== "self" && !NOTIFICATION_UUID.test(chart)) return null;
    const chartId = chart && chart !== "self" ? chart : null;
    const date = q.get("date");
    if (date && !validAlertDate(date)) return null;
    const focus = q.get("focus");
    if (target === "/traditions" && validAlertDate(date)) {
      // Dated rituals live on the calendar, not in undated natal remedies.
      target = "/calendar";
      out.set("focus", "ritual");
    }
    if (target === "/calendar") {
      if (date) out.set("date", date);
      const month = q.get("month");
      if (month && (!validAlertMonth(month) || (date && date.slice(0,7) !== month))) return null;
      if (month) out.set("month",month);
      if (focus && !FOCUS.has(focus)) return null;
      if (focus) out.set("focus", focus);
      const intent = q.get("intent") || q.get("purpose");
      if (intent && INTENT.test(intent)) out.set("intent", intent);
      const event = q.get("event");
      if (event) {
        if (!NOTIFICATION_UUID.test(event)) return null;
        out.set("event", event);
        out.set("focus", "event");
      }
      const ritual = q.get("ritual");
      if (ritual && /^[a-zA-Z0-9_-]{1,80}$/.test(ritual)) out.set("ritual", ritual);
      const start=q.get("windowStart"),end=q.get("windowEnd");
      if (start || end) {
        const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
        if (!start || !end || !time.test(start) || !time.test(end) || start>=end) return null;
        out.set("windowStart",start);out.set("windowEnd",end);
      }
    } else if (target === "/you") {
      const house = q.get("house");
      if (house && !/^(?:[1-9]|1[0-2])$/.test(house)) return null;
      if (house) out.set("house", house);
      const lens = q.get("lens");
      if (lens && !LENS.has(lens)) return null;
      if (lens) out.set("lens", lens);
      for (const key of ["reading","job"] as const) {
        const value=q.get(key);
        if (value && !NOTIFICATION_UUID.test(value)) return null;
        if (value) out.set(key,value);
      }
    } else if (target === "/forecast") {
      const period = q.get("period");
      if (period && PERIOD.test(period)) out.set("period", period);
    } else if (target === "/bond") {
      const tab = q.get("tab");
      if (tab && ["match", "love", "month"].includes(tab)) out.set("tab", tab);
      const month = q.get("month");
      if (month && (!validAlertMonth(month) || (date && date.slice(0,7) !== month))) return null;
      if (month) { out.set("month", month); out.set("tab", "month"); }
      if (date) { out.set("date", date); out.set("tab", "month"); }
    } else if (!["/past", "/traditions", "/settings", "/life"].includes(target) &&
               !/^\/life\/[a-zA-Z0-9_-]{1,90}$/.test(target)) return null;
    const src = q.get("src");
    out.set("src", src && /^push_[a-z0-9_]{1,35}$/.test(src) ? src : "push_inbox");
    // The destination carries only a verified chart id (if any), never a birth profile id.
    out.set("chart", chartId ?? "self");
    return { path: target + "?" + out.toString(), chart: chartId };
  } catch { return null; }
}

export type AlertInboxItem = {
  id: string; notification_key: string; kind: string; category: string | null;
  title: string | null; body: string | null; url: string | null;
  sent_at: string; read_at: string | null; clicked_at: string | null;
  expires_at?: string | null;
};

/** Defense in depth for legacy multi-device rows. Never treat clicked_at alone
 * as unread when the server explicitly confirms it was read. */
export function dedupeInbox(items: AlertInboxItem[]): AlertInboxItem[] {
  const byKey = new Map<string, AlertInboxItem>();
  for (const item of items) {
    if (!item || !NOTIFICATION_UUID.test(item.id) || !Number.isFinite(Date.parse(item.sent_at))) continue;
    const key = item.notification_key || item.id;
    const old = byKey.get(key);
    if (!old) { byKey.set(key, item); continue; }
    const newest = Date.parse(item.sent_at) > Date.parse(old.sent_at) ? item : old;
    byKey.set(key, { ...newest, read_at: item.read_at || old.read_at || null, clicked_at: item.clicked_at || old.clicked_at || null });
  }
  return [...byKey.values()].sort((a,b) => Date.parse(b.sent_at) - Date.parse(a.sent_at));
}

export class AlertRequestError extends Error {
  constructor(readonly status: number, readonly code: string) { super(code); }
}
export async function alertRequest(body: Record<string,unknown>) {
  const res = await fetch("/api/engine", {
    method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => null) as Record<string,unknown> | null;
  if (!res.ok || !json) throw new AlertRequestError(res.status, typeof json?.error_code === "string" ? json.error_code : "alerts_unavailable");
  return json;
}
export async function readAlertInbox(limit=30): Promise<{items:AlertInboxItem[]; unreadCount:number}> {
  const json = await alertRequest({action:"notifications_inbox",limit});
  if (!Array.isArray(json.items) || typeof json.unreadCount !== "number" ||
      !Number.isInteger(json.unreadCount) || json.unreadCount < 0) throw new AlertRequestError(503,"alerts_unavailable");
  return {items:dedupeInbox(json.items as AlertInboxItem[]),unreadCount:json.unreadCount};
}
export async function markAlertRead(ids?: string[]): Promise<void> {
  const json = await alertRequest({action:"notifications_read",...(ids ? {ids} : {})});
  if (json.ok !== true) throw new AlertRequestError(503,"alerts_unavailable");
}
export function synchronizeUnreadBadge(count:number) {
  if (typeof navigator === "undefined" || !Number.isInteger(count) || count < 0) return;
  const n = navigator as Navigator & { setAppBadge?: (n?:number)=>Promise<void>; clearAppBadge?:()=>Promise<void> };
  // Only authoritative unread count is allowed to clear the badge.
  if (count === 0) void n.clearAppBadge?.().catch(()=>undefined);
  else void n.setAppBadge?.(count).catch(()=>undefined);
}
