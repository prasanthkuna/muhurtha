"use client";

import { useState } from "react";
import { Glyph } from "@/components/ui/glyph";
import { ShareSheet } from "@/components/share/share-sheet";
import { useLocale } from "@/context/locale-context";
import type { CardData, CardType } from "@/lib/share/card-types";
import { cn } from "@/components/ui/cn";

/** Central labelled "Share" pill that opens the card share sheet. `build` runs at tap time. */
export function ShareCardButton({
  type,
  build,
  className,
  label,
  variant = "pill",
}: {
  type: CardType;
  build: () => CardData | null;
  className?: string;
  label?: string;
  variant?: "pill" | "icon";
}) {
  const { t } = useLocale();
  const [data, setData] = useState<CardData | null>(null);
  const open = () => {
    const d = build();
    if (d) setData(d);
  };
  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-label={label ?? t("shareCard.share")}
        data-testid={`share-${type}`}
        className={cn(
          variant === "icon"
            ? "inline-flex h-11 w-11 items-center justify-center rounded-full border border-line-strong bg-paper text-ink transition hover:border-gold-accent/50 hover:text-gold-text active:bg-gold-wash/50"
            : "btn-share hover:border-gold-accent/50 hover:bg-gold-wash/40 hover:text-gold-text active:scale-[0.98]",
          className,
        )}
      >
        <Glyph name="share" size={variant === "icon" ? 18 : 16} />
        {variant === "icon" ? null : <span>{label ?? t("shareCard.share")}</span>}
      </button>
      {data ? <ShareSheet open onClose={() => setData(null)} type={type} data={data} /> : null}
    </>
  );
}
