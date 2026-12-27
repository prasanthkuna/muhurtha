// Pure validation and account preference defaults for notification controls.
export const PUSH_PREF_KEYS = ["daily","good","rahu","chapter","child","friends","weekly","bond","events","monthly","purpose","caution","transit","ritual"] as const;
export type PrefKey = typeof PUSH_PREF_KEYS[number];
export const OFF_PUSH_PREFS: Record<PrefKey, boolean> = Object.fromEntries(PUSH_PREF_KEYS.map(k => [k, false])) as Record<PrefKey, boolean>;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const CLOCK_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

export function explicitPrefs(value: unknown): Partial<Record<PrefKey,boolean>> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const raw = value as Record<string,unknown>;
  return Object.fromEntries(PUSH_PREF_KEYS.filter(k => typeof raw[k] === "boolean").map(k => [k, raw[k]]));
}
export function accountPrefs(value: unknown): Record<PrefKey,boolean> { return { ...OFF_PUSH_PREFS, ...explicitPrefs(value) }; }
export function validTimezone(value: unknown): string | null {
  const zone = typeof value === "string" ? value.trim() : "";
  if (!zone || zone.length > 64 || !/^(?:UTC|GMT|[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)+)$/.test(zone)) return null;
  try { new Intl.DateTimeFormat("en", { timeZone: zone }).format(); return zone; } catch { return null; }
}
export function validPushEndpoint(value: unknown): string | null {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw || raw.length > 1000) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password || u.port || u.hash) return null;
    const h = u.hostname.toLowerCase();
    if (["fcm.googleapis.com","android.googleapis.com","updates.push.services.mozilla.com","push.services.mozilla.com","web.push.apple.com"].includes(h) || h.endsWith(".notify.windows.com") || h.endsWith(".push.apple.com")) return raw;
    return null;
  } catch { return null; }
}
function keyBytes(v: unknown): Uint8Array | null {
  if (typeof v !== "string" || v.length > 130 || !/^[A-Za-z0-9_-]+={0,2}$/.test(v)) return null;
  try {
    const s = v.replace(/-/g,"+").replace(/_/g,"/").replace(/=+$/,"");
    return Uint8Array.from(atob(s.padEnd(Math.ceil(s.length/4)*4,"=")), c => c.charCodeAt(0));
  } catch { return null; }
}
export function validSubscriptionKeys(p256dh: unknown, auth: unknown): boolean {
  const p = keyBytes(p256dh), a = keyBytes(auth);
  return p?.length === 65 && p[0] === 4 && a?.length === 16;
}
