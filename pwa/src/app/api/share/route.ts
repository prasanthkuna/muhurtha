import { NextResponse } from "next/server";
import { cardCaption, cardEyebrow, cardSource, type CardPayload } from "@/lib/share/card-types";
import { isUuid, prepareSharePayload, readShareRequest, SHARE_LIFETIME_DAYS, SHARE_NO_STORE, shareExpiresAt, shareKnownNames, shareOwner, ShareRequestError, SITE_URL } from "@/lib/share/server";
import { rateLimited } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";
export const preferredRegion = "bom1";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: SHARE_NO_STORE });
}
function failure(error: unknown) {
  if (error instanceof ShareRequestError) return json({ error: error.code, code: error.code }, error.status);
  // Never echo SQL errors or raw user content.
  return json({ error: "share_unavailable", code: "share_unavailable" }, 503);
}

function createdCard(id: string, payload: CardPayload) {
  const url = `${SITE_URL}/s/${id}`;
  return {
    id, url,
    imageUrl: `/api/card/${id}?size=feed`,
    ogImageUrl: `/api/card/${id}?size=og`,
    caption: cardCaption(payload, `${url}?src=share_${cardSource(payload)}`),
  };
}

/** Publish only a share the signed-in owner explicitly confirmed. Preview has a separate endpoint. */
export async function POST(req: Request) {
  if (rateLimited(req, "share-publish", 30)) return json({ error: "rate_limited" }, 429);
  try {
    const { supabase, profile } = await shareOwner(req);
    const input = await readShareRequest(req);
    if (input.publicConsent !== true) throw new ShareRequestError("confirmation_required");
    const names = await shareKnownNames(supabase, profile);
    const payload = prepareSharePayload(input, profile.display_name, names);

    // A unique index on (owner, hash) for active cards is the concurrency guard. Even if two
    // devices publish at the same time, only one snapshot becomes public.
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(payload)));
    const hash = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
    const now = new Date();
    const cutoff = new Date(now.getTime() - SHARE_LIFETIME_DAYS * 86_400_000).toISOString();
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: existing, error: readError } = await supabase
        .from("share_cards").select("id,created_at").eq("profile_id", profile.id)
        .eq("snapshot_hash", hash).is("revoked_at", null).maybeSingle();
      if (readError) throw new ShareRequestError("share_unavailable", 503);
      if (existing?.id) {
        if (existing.created_at > cutoff) return json(createdCard(existing.id, payload));
        // Expired links are never revived. Release their unique slot and create a fresh ID.
        const { error } = await supabase.from("share_cards").update({ revoked_at: now.toISOString() })
          .eq("profile_id", profile.id).eq("id", existing.id).is("revoked_at", null).lte("created_at", cutoff);
        if (error) throw new ShareRequestError("share_unavailable", 503);
      }

      const id = crypto.randomUUID();
      const result = createdCard(id, payload);
      const { error } = await supabase.from("share_cards").insert({
        id,
        profile_id: profile.id,
        source_type: `card_${cardSource(payload)}`,
        card_type: payload.type,
        share_title: payload.data.title,
        share_body: payload.data.body ?? payload.data.value ?? payload.data.title,
        share_context: cardEyebrow(payload),
        share_text: result.caption,
        image_url: `${SITE_URL}/api/card/${id}`,
        deep_link: result.url,
        brand_variant: "cream_gold_v3",
        language_code: payload.locale,
        raw_payload: payload,
        snapshot_hash: hash,
      });
      if (!error) return json(result);
      if (error.code !== "23505") throw new ShareRequestError(error.code === "23514" ? "private_content" : "share_unavailable", error.code === "23514" ? 400 : 503);
      // Another publish won. Read and reuse its link rather than creating a duplicate.
    }
    throw new ShareRequestError("share_unavailable", 503);
  } catch (e) {
    return failure(e);
  }
}

/** Owner's link history, including old native cards. GET /api/share?offset=0 returns at most 100. */
export async function GET(req: Request) {
  try {
    const { supabase, profile } = await shareOwner(req);
    const rawOffset = new URL(req.url).searchParams.get("offset") ?? "0";
    if (!/^\d{1,6}$/.test(rawOffset)) throw new ShareRequestError("invalid_offset");
    const offset = Number(rawOffset);
    const { data, error } = await supabase.from("share_cards")
      .select("id,card_type,source_type,language_code,share_title,created_at,revoked_at")
      .eq("profile_id", profile.id).order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + 100);
    if (error) throw new ShareRequestError("share_unavailable", 503);
    const rows = data ?? [];
    return json({
      cards: rows.slice(0, 100).map(row => ({
        id: row.id,
        url: `${SITE_URL}/s/${row.id}`,
        type: row.card_type ?? "quote",
        locale: row.language_code,
        title: row.share_title,
        createdAt: row.created_at,
        revokedAt: row.revoked_at,
        expiresAt: shareExpiresAt(row.created_at),
      })),
      nextOffset: rows.length > 100 ? offset + 100 : null,
    });
  } catch (e) { return failure(e); }
}

/** Revoke one of your cards: { id }. Missing/unowned is deliberately indistinguishable.
 * A repeated revoke by the owner is successful; a zero-row update never reports success. */
export async function DELETE(req: Request) {
  try {
    const { supabase, profile } = await shareOwner(req);
    const body = await readShareRequest(req);
    if (typeof body.id !== "string" || !isUuid(body.id)) throw new ShareRequestError("invalid_id");
    const { data: row, error: readError } = await supabase.from("share_cards").select("id,revoked_at")
      .eq("profile_id", profile.id).eq("id", body.id).maybeSingle();
    if (readError) throw new ShareRequestError("share_unavailable", 503);
    if (!row) throw new ShareRequestError("card_not_found", 404);
    if (row.revoked_at) return json({ ok: true });

    const { data: revoked, error } = await supabase.from("share_cards")
      .update({ revoked_at: new Date().toISOString() })
      .eq("profile_id", profile.id).eq("id", body.id).select("id").maybeSingle();
    if (error) throw new ShareRequestError("share_unavailable", 503);
    if (!revoked?.id) throw new ShareRequestError("card_not_found", 404);
    return json({ ok: true });
  } catch (e) { return failure(e); }
}
