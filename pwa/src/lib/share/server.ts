import { createClient as createAnonClient } from "@supabase/supabase-js";
import { createClient as createSessionClient } from "@/lib/supabase/server";
import { cardSource, isCardSource, isCardType, sanitizeCardPayload, type CardPayload } from "@/lib/share/card-types";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://muhurtha-app.vercel.app").replace(/\/$/, "");
export const SHARE_LIFETIME_DAYS = 365;
export const SHARE_NO_STORE = { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff" };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(v: string): boolean {
  return UUID_RE.test(v);
}

const DAY_MS = 86_400_000;
export function shareExpiresAt(createdAt: string): string {
  return new Date(Date.parse(createdAt) + SHARE_LIFETIME_DAYS * DAY_MS).toISOString();
}

export class ShareRequestError extends Error {
  constructor(public readonly code: string, public readonly status = 400) {
    super(code);
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export async function readShareRequest(req: Request): Promise<Record<string, unknown>> {
  if (Number(req.headers.get("content-length")) > 16_384) throw new ShareRequestError("invalid_card", 413);
  const raw = await req.text();
  if (raw.length > 16_384) throw new ShareRequestError("invalid_card", 413);
  let input: unknown;
  try { input = JSON.parse(raw); } catch { throw new ShareRequestError("invalid_card"); }
  if (!record(input)) throw new ShareRequestError("invalid_card");
  return input;
}

/** Conservative guard against obvious identifiers; not a guarantee that free text is anonymous. */
export function hasPrivateShareText(text: string): boolean {
  const normalized = text.normalize("NFKC")
    .replace(/[०-९]/g, c => String(c.charCodeAt(0) - 0x0966))
    .replace(/[౦-౯]/g, c => String(c.charCodeAt(0) - 0x0c66))
    .replace(/[\u200b-\u200f\u2060\ufeff]/g, "");
  return [
    /[\w.!#$%&'*+\/=?^_`{|}~-]+@[\w.-]+\.[a-z]{2,}/i,
    /\b(?:https?:\/\/|www\.)\S+/i,
    /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i,
    /(?:^|[^\d])(?:\d[ .()+-]?){9,}\d(?:$|[^\d])/,
    /\b(?:date of birth|birth date|birth time|birthplace|birth place|exact birth|dob|born on|born at|aadhaar|aadhar|pan number|bank account|card number|passport number|home address|street address|phone number|email address)\b/i,
    /పుట్టిన\s*(తేదీ|తేది|సమయం|ఊరు|స్థలం)|జన్మ\s*(తేదీ|సమయం|స్థలం)|ఆధార్|ఫోన్\s*నంబర్|ఇంటి\s*చిరునామా/,
    /जन्म\s*(तिथि|तारीख|समय|स्थान)|आधार\s*(नंबर|संख्या)|फ़ोन\s*नंबर|घर\s*का\s*पता/,
    /\b(?:latitude|longitude)\b\s*[:=]?\s*-?\d/i,
  ].some(re => re.test(normalized));
}

const genericLabels = new Set(["self", "me", "you", "mom", "dad", "mother", "father", "partner", "wife", "husband", "child", "baby", "friend", "family", "brother", "sister", "guest", "myself"]);
function knownNameIn(text: string, names: string[]): boolean {
  const haystack = text.normalize("NFKC").toLocaleLowerCase();
  for (const raw of names) {
    const whole = raw.normalize("NFKC").trim().toLocaleLowerCase();
    for (const name of new Set([whole, whole.split(/\s+/)[0]])) {
      if (!name || name.length < 3 || genericLabels.has(name)) continue;
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      // Unicode boundaries so a name does not match inside an unrelated Telugu or Hindi word.
      if (new RegExp(`(?:^|[^\\p{L}\\p{M}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{M}\\p{N}])`, "u").test(haystack)) return true;
    }
  }
  return false;
}

function shareTextFields(data: Record<string, unknown>): string {
  const values = [data.title, data.value, data.subtitle, data.body];
  if (Array.isArray(data.chips)) values.push(...data.chips);
  if (record(data.transition)) values.push(data.transition.title, data.transition.body, data.transition.period);
  if (record(data.event)) values.push(data.event.city, data.event.intent);
  return values.filter((v): v is string => typeof v === "string").join("\n");
}

type OwnProfile = { id: string; display_name: string | null };
type SessionClient = NonNullable<Awaited<ReturnType<typeof createSessionClient>>>;

/** Never use caller-supplied profile identifiers; getUser verifies the session. */
export async function shareOwner(req: Request): Promise<{ supabase: SessionClient; profile: OwnProfile }> {
  const authorization = req.headers.get("authorization");
  const token = authorization?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (authorization && !token) throw new ShareRequestError("sign_in_required", 401);
  const origin = req.headers.get("origin");
  if (!token && origin && origin !== new URL(req.url).origin) throw new ShareRequestError("invalid_origin", 403);
  // Android uses its Supabase JWT; browsers can continue using the signed-in SSR
  // cookie. Both are verified with getUser and use the authenticated user's RLS.
  const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!sbUrl || !anon) throw new ShareRequestError("service_unavailable", 503);
  const supabase = token
    ? createAnonClient(sbUrl, anon, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      })
    : await createSessionClient();
  if (!supabase) throw new ShareRequestError("service_unavailable", 503);
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user || user.is_anonymous) throw new ShareRequestError("sign_in_required", 401);
  const { data: profile, error } = await supabase.from("profiles").select("id,display_name").eq("user_id", user.id).maybeSingle();
  if (error) throw new ShareRequestError("service_unavailable", 503);
  if (!profile?.id) throw new ShareRequestError("profile_required", 409);
  return { supabase, profile };
}

/** Fetch only names the owner can already see. Never copy these into the public record. */
export async function shareKnownNames(supabase: SessionClient, profile: OwnProfile): Promise<string[]> {
  const [charts, partners, saved] = await Promise.all([
    supabase.from("chart_profiles").select("label").eq("owner_profile_id", profile.id),
    supabase.from("partner_links").select("partner_name").eq("owner_profile_id", profile.id),
    supabase.from("bond_saved_partners").select("name").eq("profile_id", profile.id),
  ]);
  // Do not silently skip name checks when the database lookup failed.
  if (charts.error || partners.error || saved.error) throw new ShareRequestError("service_unavailable", 503);
  return [
    profile.display_name,
    ...(charts.data ?? []).map(x => x.label),
    ...(partners.data ?? []).map(x => x.partner_name),
    ...(saved.data ?? []).map(x => x.name),
  ].filter((v): v is string => typeof v === "string" && !!v.trim());
}

const DATA_KEYS = new Set(["title", "value", "subtitle", "body", "chips", "glyph", "verdict", "name", "approximate", "transition", "event", "chart"]);

/** Same policy for a private preview and an eventual public snapshot. The public API receives
 * only display fields; unknown/hidden properties are rejected, not stored. */
export function prepareSharePayload(input: Record<string, unknown>, ownName: string | null, names: string[]): CardPayload {
  if (!isCardType(input.type) || !["en", "te", "hi"].includes(String(input.locale)) || (input.source !== undefined && !isCardSource(input.source)) || !record(input.data)) throw new ShareRequestError("invalid_card");
  const data = input.data;
  if (Object.keys(data).some(k => !DATA_KEYS.has(k))) throw new ShareRequestError("invalid_card");
  for (const key of ["title", "value", "subtitle", "body", "name"]) {
    if (data[key] !== undefined && typeof data[key] !== "string") throw new ShareRequestError("invalid_card");
  }
  if (data.chips !== undefined && (!Array.isArray(data.chips) || data.chips.some(v => typeof v !== "string"))) throw new ShareRequestError("invalid_card");
  if (data.transition !== undefined && (!record(data.transition) || Object.keys(data.transition).some(k => !["title", "body", "period"].includes(k)))) throw new ShareRequestError("invalid_card");
  if (data.event !== undefined && (!record(data.event) || Object.keys(data.event).some(k => !["date", "start", "end", "timezone", "city", "intent"].includes(k)))) throw new ShareRequestError("invalid_card");
  if (data.chart !== undefined && (!record(data.chart) || Object.keys(data.chart).some(k => !["lagna", "planets"].includes(k)) || !Array.isArray(data.chart.planets) || data.chart.planets.some(p => !record(p) || Object.keys(p).some(k => !["name", "sign"].includes(k))))) throw new ShareRequestError("invalid_card");
  const text = shareTextFields(data);
  if (hasPrivateShareText(text) || knownNameIn(text, names)) throw new ShareRequestError("private_content");
  const first = ownName?.trim().split(/\s+/)[0];
  const suppliedName = typeof data.name === "string" ? data.name.trim() : undefined;
  const allowedName = input.includeName === true && first && suppliedName === first && suppliedName.length <= 24 && !hasPrivateShareText(suppliedName) && new RegExp("^[\\p{L}\\p{M}’'\\-]+$", "u").test(suppliedName);
  const payload = sanitizeCardPayload({ ...input, data: { ...data, name: allowedName ? suppliedName : undefined } });
  if (!payload) throw new ShareRequestError("invalid_card");
  if (["bond", "chart", "ask", "calendar"].includes(cardSource(payload))) delete payload.data.name;
  // Only the sanitized display snapshot is persisted; no user ID, profile ID, source ID, or consent metadata in raw_payload.
  return payload;
}

/** Public card lookup (anon key → narrow SECURITY DEFINER RPC; revoked/expired → null).
 * Explicit no-store prevents Next's server fetch cache from outliving link revocation. */
export async function loadSharedCard(id: string): Promise<CardPayload | null> {
  if (!isUuid(id)) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const sb = createAnonClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
  const { data, error } = await sb.rpc("get_share_card", { p_id: id });
  if (error || !record(data)) return null;
  const payload = sanitizeCardPayload(data.payload);
  if (!payload || hasPrivateShareText(shareTextFields(payload.data)) || (payload.data.name && hasPrivateShareText(payload.data.name))) return null;
  return payload;
}
