"use client";

import { useState } from "react";
import { EvidenceChip } from "@/components/ui/pill";
import { Sheet, SheetHeader } from "@/components/ui/sheet";
import { useLocale } from "@/context/locale-context";

/**
 * "Because…" chip that opens the reason behind a line in the shared sheet.
 * The engine writes these reasons in English only, so the chip is shown only to English readers.
 */
export function WhyChip({ why, title }: { why?: string | null; title?: string }) {
  const { t, locale } = useLocale();
  const [open, setOpen] = useState(false);
  if (!why || locale !== "en") return null;
  return (
    <>
      <EvidenceChip onClick={() => setOpen(true)} testId="why-chip">{t("ui.because")}</EvidenceChip>
      <Sheet open={open} onClose={() => setOpen(false)} labelledBy="why-chip-title" testId="why-chip-sheet">
        <SheetHeader id="why-chip-title" eyebrow={t("ui.because")} title={title ?? t("fc.why")} />
        <p className="t-body">{why}</p>
        <button type="button" onClick={() => setOpen(false)} className="mt-6 min-h-11 w-full rounded-full bg-gold-button text-sm font-semibold text-white">
          {t("explainer.gotIt")}
        </button>
      </Sheet>
    </>
  );
}
