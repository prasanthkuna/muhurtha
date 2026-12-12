"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { WhatsAppMark } from "@/components/celestial/marks";
import { Glyph } from "@/components/ui/glyph";
import { cn } from "@/components/ui/cn";
import { ShareSheet } from "@/components/share/share-sheet";
import { useLocale } from "@/context/locale-context";
import { GRAHA_GLYPHS } from "@/lib/glyphs";
import type { CardData, CardType } from "@/lib/share/card-types";
import { clip } from "@/lib/share/builders";
import { createShareCard, whatsappHref } from "@/lib/share/share-client";

export type ShareSource = "decode" | "life" | "bond" | "today" | "calendar" | "ask";
const LONG_PRESS_MS = 450;

/** The WhatsApp message: the card title on its own line, then the content, then the card link. Pure so it can be tested. */
export function waMessage(title: string, line: string, url: string): string {
  return [title.trim(), `“${line}”`, "", url].filter((x, i) => x || i === 2).join("\n");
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
 * One share mark for every content card. Wrap a card (it must be positioned or this adds `relative`) and the mark sits
 * in its top-right corner. Tap = WhatsApp with the quote card link; long press or right-click = the full share sheet.
 * Never pass birth details or partner names in `line` or `source`.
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
  /** The statement on the card (a function is read at tap time). */
  line: string | (() => string);
  source: ShareSource;
  /** The card's visible title (localized); shared as the heading above the line. */
  title?: string;
  /** Names that must never be shared (partner names): a title or line naming them is dropped. */
  names?: Array<string | null | undefined>;
  /** Heading to use when the title is empty or names someone (Bond: the band label). */
  fallbackTitle?: string;
  /** English planet name (Saturn, Jupiter...) for the gold glyph on the quote card. */
  planet?: string;
  /** The full sheet for this card (type + data). Defaults to the quote card. */
  sheet?: { type: CardType; build: () => CardData | null };
  className?: string;
  markClassName?: string;
  children: ReactNode;
}) {
  const { t, locale } = useLocale();
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<{ type: CardType; data: CardData } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const long = useRef(false);

  const cardLocale = locale === "te" || locale === "hi" ? locale : "en";
  const quoteData = useCallback((): CardData | null => {
    const ns = names ?? [];
    const text = clip(withoutNames(typeof line === "function" ? line() : line, ns), 230);
    if (!text) return null;
    const head = (withoutNames(title, ns) || withoutNames(fallbackTitle, ns)).replace(/\s+/g, " ").trim().slice(0, 90);
    return {
      title: text,
      value: head && head !== text ? head : undefined,
      subtitle: t(`shareWa.from.${source}`),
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

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => clear, []);

  const fallback = async (text: string, url?: string) => {
    try {
      if (navigator.share) await navigator.share({ title: "Muhūrta", text, ...(url ? { url } : {}) });
      else openSheet();
    } catch {
      /* dismissed */
    }
  };

  // Audit D3: a tap opens the visible "Preview & share" sheet. No public card is created until the user shares from it.
  const tap = async () => {
    openSheet();
  };
  // Kept for reference by tests of the old one-tap flow; never called from the UI now.
  const _directShare = async () => {
    if (busy) return;
    const q = quoteData();
    if (!q) return;
    setBusy(true);
    // Open the tab inside the tap (Android and iOS block popups opened after an await), point it at wa.me once the link exists.
    let win: Window | null = null;
    try {
      win = window.open("about:blank", "_blank");
    } catch {
      win = null;
    }
    try {
      const created = await createShareCard({ type: "quote", locale: cardLocale, data: q });
      const text = waMessage(q.value ?? "", q.title, `${created.url}?src=wa_quote`);
      if (win) {
        win.location.href = whatsappHref(text);
      } else {
        // Popup blocked: this still runs in the tap's activation window on most browsers; else the system share sheet.
        const w2 = window.open(whatsappHref(text), "_blank");
        if (!w2) await fallback(text, created.url);
      }
    } catch {
      win?.close();
      await fallback(waMessage(q.value ?? "", q.title, "https://muhurtha-app.vercel.app"));
    } finally {
      setBusy(false);
    }
  };

  const label = t("shareWa.label");
  // Nothing to share (an empty line): the card stays as it is, no mark.
  if (typeof line === "string" && !line.trim()) return <>{children}</>;
  return (
    <div className={cn("relative", className)}>
      {children}
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-busy={busy}
        data-testid="share-wa"
        onClick={() => {
          if (long.current) {
            long.current = false;
            return;
          }
          void tap();
          void _directShare;
        }}
        onPointerDown={() => {
          long.current = false;
          clear();
          timer.current = setTimeout(() => {
            long.current = true;
            if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(8);
            openSheet();
          }, LONG_PRESS_MS);
        }}
        onPointerUp={clear}
        onPointerLeave={clear}
        onPointerCancel={clear}
        onContextMenu={(e) => {
          e.preventDefault();
          long.current = false;
          clear();
          openSheet();
        }}
        style={{ WebkitTouchCallout: "none", touchAction: "manipulation" }}
        className={cn(
          "absolute right-1 top-1 z-10 inline-flex h-10 w-10 select-none items-center justify-center rounded-full text-gold-accent opacity-60 transition-opacity active:opacity-100 focus-visible:opacity-100",
          markClassName,
        )}
      >
        {busy ? <Glyph name="chandra" size={18} className="animate-pulse" /> : <WhatsAppMark size={18} />}
      </button>
      {data ? <ShareSheet open onClose={() => setData(null)} type={data.type} data={data.data} /> : null}
    </div>
  );
}
