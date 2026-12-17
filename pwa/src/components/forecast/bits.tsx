"use client";

import { useState } from "react";
import { useLocale } from "@/context/locale-context";
import { formatDisplayDate } from "@/lib/format-date";
import { pick, type Cell, type FcLine, type Tri } from "@/lib/forecast-types";
import type { AppLocale } from "@/lib/locale";

export function L({ tri }: { tri: Tri }) {
  const { locale } = useLocale();
  return <>{pick(tri, locale)}</>;
}

export function When({ from, to }: { from?: string; to?: string }) {
  const { locale } = useLocale();
  if (!from) return null;
  const a = formatDisplayDate(from, locale as AppLocale, { weekday: false });
  const b = to && to !== from ? formatDisplayDate(to, locale as AppLocale, { weekday: false }) : "";
  return <span className="text-ink-tertiary">{b ? `${a} – ${b}` : a}</span>;
}

const TONE: Record<FcLine["strength"], string> = {
  strong: "text-gold-text",
  likely: "text-ink-secondary",
  watch: "text-ink-tertiary",
  avoid: "text-ink-tertiary",
};

export function Statement({ line, locked }: { line: FcLine; locked?: boolean }) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  return (
    <div className="border-t border-line py-3 first:border-t-0 first:pt-0">
      <p className={`text-[11px] font-semibold uppercase tracking-wide ${TONE[line.strength]}`}>
        {t(`fc.${line.strength === "strong" ? "strong" : line.strength === "likely" ? "good" : line.strength === "avoid" ? "careful" : "mixed"}`)}
      </p>
      <p className="mt-1 text-[15px] leading-snug text-ink"><L tri={line.text} /></p>
      {locked ? null : <p className="mt-1 text-xs"><When from={line.from} to={line.to} /></p>}
      {line.why ? (
        <button type="button" className="mt-1 text-xs text-gold-text" onClick={() => setOpen((v) => !v)}>
          {t("fc.why")}
        </button>
      ) : null}
      {open ? <p className="mt-1 text-xs leading-relaxed text-ink-tertiary">{line.why}</p> : null}
    </div>
  );
}

export const CELL: Record<Cell, string> = {
  strong: "bg-gold-wash text-gold-text",
  good: "bg-gold-wash/50 text-ink",
  mixed: "bg-paper text-ink-secondary",
  careful: "bg-line/50 text-ink-tertiary",
};
