"use client";

import { ProseBlock } from "@/components/editorial/prose-block";
import { WindowPillRow } from "@/components/editorial/window-time-pill";
import { useLocale } from "@/context/locale-context";
import type { PurposeCheckResult } from "@/lib/engine-parsers";
import { localizedPurposeLabel } from "@/lib/purpose-labels";
import { formatDisplayDate } from "@/lib/format-date";
import { statusLabel } from "@/lib/timing-labels";
import { shareActionLabel } from "@/lib/share/card-types";
import { ShareCardButton } from "@/components/share/share-button";
import { clip, purposeGlyph, verdictFromStatus } from "@/lib/share/builders";
import type { CardData } from "@/lib/share/card-types";

function FactorList({ title, items, tone }: { title: string; items: string[]; tone: "good" | "caution" }) {
  if (items.length === 0) return null;
  const ink = tone === "good" ? "text-success-ink" : "text-warning-ink";
  return (
    <div className="mt-4">
      <p className={`text-xs font-semibold uppercase ${ink}`}>{title}</p>
      <ul className="mt-2 space-y-1 text-sm text-ink-secondary">
        {items.slice(0, 5).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

export function PurposeResultCard({
  result,
  purposeId,
  mode = "check",
}: {
  result: PurposeCheckResult;
  purposeId: string;
  mode?: "check" | "find";
}) {
  const { t, locale } = useLocale();
  const label = localizedPurposeLabel(locale, purposeId);
  const status = statusLabel(t, result.status);
  const dateLine = result.targetDate ? formatDisplayDate(result.targetDate, locale) : "";
  const isChildPurpose = purposeId.startsWith("child_");
  const shareType = isChildPurpose ? "milestone" : mode === "find" ? "finddate" : "timing";

  function buildShare(): CardData {
    const best = result.bestWindows[0];
    const body = clip(result.headline, 180);
    const date = result.targetDate;
    if (shareType === "finddate") {
      const tops = result.candidateDates.slice(0, 3).map(c => formatDisplayDate(c.date,locale));
      return { title:label, value:tops.join(" · ") || dateLine, subtitle:result.locationLabel, body, approximate:true, glyph:purposeGlyph(purposeId), verdict:"mixed" };
    }
    return {
      title:label, value:status, subtitle:result.locationLabel, body,
      event:date ? { date, start:best?.start, end:best?.end, timezone:result.timezone, city:result.locationLabel, intent:purposeId } : undefined,
      approximate:true, glyph:purposeGlyph(purposeId), verdict:verdictFromStatus(result.status),
    };
  }

  return (
    <div data-testid="purpose-result" className="space-y-4">
      <ProseBlock>
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs uppercase tracking-wide text-gold-text">
            {label} · {status}
            <span
              data-testid="timing-preliminary"
              className="ml-2 inline-block rounded-full border border-line px-2 py-0.5 align-middle text-xs font-medium normal-case tracking-normal text-ink-tertiary"
            >
              {t("timing.preliminary")}
            </span>
          </p>
          {!isChildPurpose ? <ShareCardButton type={shareType} source="calendar" variant="icon" label={shareActionLabel("calendar",locale)} build={buildShare} className="-mt-1 shrink-0" /> : null}
        </div>
        {dateLine ? (
          <p className="mt-1 text-sm font-medium text-ink">
            {mode === "find" ? t("ui.bestDay") : t("ui.checkedFor")}: {dateLine}
          </p>
        ) : null}
        <p className="mt-2 font-serif text-xl text-ink">{result.headline}</p>
        <p className="mt-2 text-sm leading-relaxed text-ink-secondary">{result.summary}</p>
        <p className="mt-2 text-xs leading-relaxed text-ink-tertiary" data-testid="timing-preliminary-note">
          <span className="font-semibold text-ink-secondary">{t("timing.preliminary")}: </span>
          {t("timing.preliminaryNote")}
        </p>

        {result.personalSignals.length > 0 ? (
          <ul className="mt-3 space-y-1 border-l-2 border-gold-accent/40 pl-3 text-sm text-ink">
            {result.personalSignals.slice(0, 3).map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        ) : null}

        {result.domainLenses.length > 0 ? (
          <p className="mt-3 text-sm text-ink-secondary">
            <span className="font-medium text-ink">{t("timing.forThisPurpose")}: </span>
            {result.domainLenses.slice(0, 3).join(" · ")}
          </p>
        ) : null}

        <FactorList title={t("timing.supporting")} items={result.supportingFactors} tone="good" />
        <FactorList title={t("timing.watchOut")} items={result.cautionFactors} tone="caution" />

        {result.bestWindows.length > 0 ? (
          <div className="mt-4">
            <p className="mb-2 text-xs font-semibold uppercase text-success-ink">
              {t("timing.purposeWindows")}
            </p>
            <WindowPillRow windows={result.bestWindows} tone="good" />
          </div>
        ) : null}

        {result.cautionWindows.length > 0 ? (
          <div className="mt-4">
            <p className="mb-2 text-xs font-semibold uppercase text-warning-ink">
              {t("timing.cautionWindows")}
            </p>
            <WindowPillRow windows={result.cautionWindows} tone="caution" />
          </div>
        ) : null}

        {result.actionLine ? (
          <p className="mt-4 rounded-xl bg-gold-wash/50 px-3 py-2 text-sm text-ink-secondary">
            {result.actionLine}
          </p>
        ) : null}

        {result.locationLabel ? (
          <p className="mt-3 text-xs text-ink-tertiary">
            {result.locationLabel}
            {result.timezone ? ` · ${result.timezone}` : ""}
            {dateLine ? ` · ${dateLine}` : ""}
          </p>
        ) : null}

      </ProseBlock>

      {/* Panchanga factor drop-down removed (t97u): the result above already says it in plain words. */}
      {result.limitations.length > 0 ? (
        <p className="px-1 text-xs text-ink-tertiary">{result.limitations.join(" ")}</p>
      ) : null}
    </div>
  );
}
