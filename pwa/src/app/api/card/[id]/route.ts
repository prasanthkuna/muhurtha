import { renderCard } from "@/lib/share/render-card";
import { loadSharedCard, SHARE_NO_STORE } from "@/lib/share/server";
import type { CardSize } from "@/lib/share/card-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const preferredRegion = "bom1";

function sizeOf(v: string | null): CardSize {
  return v === "og" || v === "story" ? v : "feed";
}

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const size = sizeOf(new URL(req.url).searchParams.get("size"));
  const card = await loadSharedCard(id.replace(/\.png$/, ""));
  if (!card) return new Response("Card not found", { status: 404, headers: SHARE_NO_STORE });
  const png = await renderCard(card, size);
  return new Response(new Uint8Array(png), {
    headers: {
      ...SHARE_NO_STORE,
      "Content-Type": "image/png",
      "Content-Disposition": `inline; filename="muhurta-${card.type}-${size}.png"`,
    },
  });
}
