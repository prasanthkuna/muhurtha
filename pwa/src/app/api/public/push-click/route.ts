import { NextResponse } from "next/server";
import { invokeEngine } from "@/lib/muhurtha-engine";
import { rateLimited } from "@/lib/server/rate-limit";

export const preferredRegion = "bom1";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const response = (ok: boolean, status = 200) => NextResponse.json({ ok }, { status, headers: { "Cache-Control": "no-store" } });

/** Signed delivery capability; neither an arbitrary subscriber ID nor a notification key authorizes mutation. */
export async function POST(req: Request) {
  if (rateLimited(req, "push-click", 60)) return response(false, 429);
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return response(false, 403);
  const b = (await req.json().catch(() => null)) as { delivery_id?: unknown; click_token?: unknown; click_action?: unknown } | null;
  if (!b || typeof b.delivery_id !== "string" || !UUID.test(b.delivery_id) ||
      typeof b.click_token !== "string" || !UUID.test(b.click_token) ||
      (b.click_action !== "open" && b.click_action !== "quiet_today")) return response(false, 400);
  try {
    const out = await invokeEngine(undefined, {
      action: "notification_click", delivery_id: b.delivery_id, click_token: b.click_token, click_action: b.click_action,
    });
    return out?.ok === true ? response(true) : response(false, 409);
  } catch { return response(false, 403); }
}
