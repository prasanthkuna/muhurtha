import { NextResponse } from "next/server";
import { renderCard } from "@/lib/share/render-card";
import { prepareSharePayload, readShareRequest, SHARE_NO_STORE, shareKnownNames, shareOwner, ShareRequestError } from "@/lib/share/server";
import { rateLimited } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const preferredRegion = "bom1";

/** Private, authenticated image rendering. No public ID, no write, no analytics payload.
 * It is also the image-save path: the user can export without leaving a public link behind. */
export async function POST(req: Request) {
  if (rateLimited(req, "share-preview", 45)) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: SHARE_NO_STORE });
  try {
    const { supabase, profile } = await shareOwner(req);
    const input = await readShareRequest(req);
    const names = await shareKnownNames(supabase, profile);
    const payload = prepareSharePayload(input, profile.display_name, names);
    const size = input.size === "og" || input.size === "story" ? input.size : "feed";
    const png = await renderCard(payload, size);
    return new Response(new Uint8Array(png), { headers: { ...SHARE_NO_STORE, "Content-Type": "image/png", "Content-Disposition": `inline; filename="muhurta-${payload.type}-${size}.png"` } });
  } catch (e) {
    const code = e instanceof ShareRequestError ? e.code : "share_unavailable";
    return NextResponse.json({ error: code, code }, { status: e instanceof ShareRequestError ? e.status : 503, headers: SHARE_NO_STORE });
  }
}
