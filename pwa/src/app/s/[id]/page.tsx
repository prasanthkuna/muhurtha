import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Glyph } from "@/components/ui/glyph";
import { AttributionCapture } from "@/components/share/attribution-capture";
import { cardCTA, cardEyebrow, cardSource, DEFAULT_GLYPH } from "@/lib/share/card-types";
import { SITE_URL, loadSharedCard } from "@/lib/share/server";
import { LocaleProvider } from "@/context/locale-context";
import { ShareLanding, SharedImage } from "./share-landing";

// Shared links are revocable. Never statically cache their page or metadata.
export const dynamic = "force-dynamic";
export const revalidate = 0;
type Props = { params: Promise<{ id: string }> };
const COPY = {
  en: { lead: "Shared from Muhūrta", alt: "Shared Muhūrta card" },
  te: { lead: "ముహూర్త నుండి షేర్ చేశారు", alt: "ముహూర్త కార్డ్" },
  hi: { lead: "मुहूर्त से साझा किया गया", alt: "मुहूर्त कार्ड" },
} as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const card = await loadSharedCard(id);
  if (!card) return { title: "Muhūrta", robots: { index: false, follow: false }, referrer: "no-referrer" };
  const title = `${card.data.title} · Muhūrta`;
  const description = [card.data.value, card.data.body].filter(Boolean).join(" — ").slice(0, 200) || cardCTA(card);
  const image = `${SITE_URL}/api/card/${id}?size=og`;
  return {
    title, description, referrer: "no-referrer", robots: { index: false, follow: false },
    alternates: { canonical: `${SITE_URL}/s/${id}` },
    openGraph: {
      type: "article", siteName: "Muhūrta", title, description, url: `${SITE_URL}/s/${id}`,
      locale: card.locale === "te" ? "te_IN" : card.locale === "hi" ? "hi_IN" : "en_IN",
      images: [{ url: image, width: 1200, height: 630, type: "image/png", alt: card.data.title }],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function SharedCardPage({ params }: Props) {
  const { id } = await params;
  const card = await loadSharedCard(id);
  if (!card) notFound();
  const c = COPY[card.locale];
  return (
    <main lang={card.locale} className="mx-auto flex min-h-dvh w-full max-w-lg flex-col bg-canvas px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
      <AttributionCapture src={`share_${cardSource(card)}`} refId={id} />
      <p className="flex items-center gap-2 text-xs font-semibold text-gold-text">
        <Glyph name={card.data.glyph ?? DEFAULT_GLYPH[card.type]} size={16} />
        {c.lead} · {cardEyebrow(card)}
      </p>
      <h1 className="sr-only">{card.data.title}</h1>
      <SharedImage card={card} id={id} alt={c.alt} />
      <LocaleProvider>
        <ShareLanding id={id} card={card} shareUrl={`${SITE_URL}/s/${id}`} />
      </LocaleProvider>
    </main>
  );
}
