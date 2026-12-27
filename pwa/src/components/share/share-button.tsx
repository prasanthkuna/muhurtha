"use client";

import { useState } from "react";
import { Glyph } from "@/components/ui/glyph";
import { ShareSheet } from "@/components/share/share-sheet";
import { useOptionalAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import type { CardData, CardType, CardSource } from "@/lib/share/card-types";
import { cn } from "@/components/ui/cn";

/** Central labelled "Share" pill that opens the card share sheet. `build` runs at tap time. */
export function ShareCardButton({
  type,
  build,
  className,
  source,
  label,
  variant = "pill",
}: {
  type: CardType;
  source?: CardSource;
  build: () => CardData | null;
  className?: string;
  label?: string;
  variant?: "pill" | "icon";
}) {
  const { t } = useLocale();
  const app = useOptionalAppData();
  const [data, setData] = useState<CardData | null>(null);
  const open = () => {
    const d = build();
    if (d) setData(d);
  };
  // Do not publish another saved person’s reading or a child chart. Generic event shares remain possible.
  if (app?.activeChartProfileId && source !== "calendar" && type !== "calendar" && type !== "timing" && type !== "finddate" && type !== "milestone") return null;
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
      {data ? <ShareSheet open onClose={() => setData(null)} type={type} source={source} data={data} /> : null}
    </>
  );
}
