"use client";

import { useEffect } from "react";
import type { ExplainerEntry } from "@/lib/jyotish-explainers";
import { useLocale } from "@/context/locale-context";
import { Sheet } from "@/components/ui/sheet";

type Props = {
  open: boolean;
  onClose: () => void;
  entry: ExplainerEntry | null;
};

export function WhySheet({ open, onClose, entry }: Props) {
  const { t } = useLocale();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !entry) return null;

  return (
    <Sheet open={open} onClose={onClose} labelledBy="why-sheet-title" layer={100}>
        <h2 id="why-sheet-title" className="font-serif text-xl font-semibold text-gold-text">
          {entry.title}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-ink">{entry.level0}</p>
        <p className="mt-4 text-sm leading-relaxed text-ink-secondary">{entry.level1}</p>
        {entry.notAssessed ? (
          <p className="mt-3 text-xs text-ink-tertiary">{entry.notAssessed}</p>
        ) : null}
        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-xl bg-gold-accent py-3 text-sm font-semibold text-paper"
        >
          {t("explainer.gotIt")}
        </button>
      </Sheet>
  );
}
