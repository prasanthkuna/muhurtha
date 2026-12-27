"use client";

import { useCallback, useState, type ReactNode } from "react";
import { Glyph } from "@/components/ui/glyph";
import { cn } from "@/components/ui/cn";
import { ShareSheet } from "@/components/share/share-sheet";
import { useOptionalAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { GRAHA_GLYPHS } from "@/lib/glyphs";
import type { CardData, CardType, CardSource } from "@/lib/share/card-types";
import { clip } from "@/lib/share/builders";

export type ShareSource = "decode" | "life" | "bond" | "today" | "calendar" | "ask" | "past";

/** Natural friend-to-friend WhatsApp message (pure so it can be tested). */
export function waMessage(title: string, line: string, url: string, locale: string = "en"): string {
  const intro = locale === "te" ? "ముహూర్తలో ఇది చదివాను. మీది కూడా చూసుకోండి:" : locale === "hi" ? "मुहूर्त में यह पढ़ा। अपना भी देखें:" : "I read this in Muhūrta. Discover yours:";
  const head = title.trim();
  const quote = line.trim();
  return [intro, head ? `${head}: “${quote}”` : `“${quote}”`, "", url].filter((x, i) => x || i === 2).join("\n");
}

/** The line, or "" when it names anyone (a partner's name must never reach a shared card). */
export function withoutNames(text: string | null | undefined, names: Array<string | null | undefined>): string {
  const line = (text ?? "").trim();
  const lower = line.toLowerCase();
  for (const n of names) {
    const name = (n ?? "").trim().toLowerCase();
    if (name.length >= 2 && lower.includes(name)) return "";
  }
  return line;
}

/**
 * Central labelled Share pill placed cleanly in the card footer (no overlapping corner icon).
 * Tap opens the visible "Preview & share" sheet. Never passes birth details or partner names.
 */
export function ShareUnit({
  line,
  source,
  title,
  names,
  fallbackTitle,
  planet,
  sheet,
  className,
  markClassName,
  children,
}: {
  line: string | (() => string);
  source: ShareSource;
  title?: string;
  names?: Array<string | null | undefined>;
  fallbackTitle?: string;
  planet?: string;
  sheet?: { type: CardType; build: () => CardData | null };
  className?: string;
  markClassName?: string;
  children: ReactNode;
}) {
  const { t } = useLocale();
  const app = useOptionalAppData();
  const [data, setData] = useState<{ type: CardType; data: CardData } | null>(null);

  const quoteData = useCallback((): CardData | null => {
    const ns = names ?? [];
    const text = clip(withoutNames(typeof line === "function" ? line() : line, ns), 230);
    if (!text) return null;
    const head = (withoutNames(title, ns) || withoutNames(fallbackTitle, ns)).replace(/\s+/g, " ").trim().slice(0, 90);
    return {
      title: head || text,
      body: head && head !== text ? text : undefined,
      subtitle: t(`shareWa.from.${source === "past" ? "life" : source}`),
      glyph: GRAHA_GLYPHS[(planet ?? "").toLowerCase()] ?? "decode",
    };
  }, [line, title, names, fallbackTitle, planet, source, t]);

  const openSheet = useCallback(() => {
    if (sheet) {
      const d = sheet.build();
      if (d) setData({ type: sheet.type, data: d });
      return;
    }
    const q = quoteData();
    if (q) setData({ type: "quote", data: q });
  }, [sheet, quoteData]);

  if (app?.activeChartProfileId && source !== "calendar") return <>{children}</>;
  if (typeof line === "string" && !line.trim()) return <>{children}</>;
  const cardSource: CardSource = source === "decode" ? "you" : source === "life" ? "forecast" : source === "past" ? "past" : source;
  const label = t("shareCard.share");

  return (
    <div className={cn("relative", className)}>
      {children}
      <div className={cn("mt-2.5 flex justify-end", markClassName)}>
        <button
          type="button"
          onClick={openSheet}
          aria-label={label}
          data-testid="share-wa"
          className="btn-share hover:border-gold-accent/50 hover:bg-gold-wash/40 hover:text-gold-text active:scale-[0.98]"
        >
          <Glyph name="share" size={16} />
          <span>{label}</span>
        </button>
      </div>
      {data ? <ShareSheet open onClose={() => setData(null)} type={data.type} source={cardSource} data={data.data} /> : null}
    </div>
  );
}
