"use client";

import { ReadingUnavailable } from "@/components/shell/reading-unavailable";
import { LuckyStrip } from "@/components/editorial/lucky-strip";
import { PageHeader } from "@/components/editorial/page-header";
import { ProseBlock } from "@/components/editorial/prose-block";
import { LoadingState } from "@/components/editorial/loading-state";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";

export default function TraditionsPage() {
  const { t } = useLocale();
  const { views, loading, error } = useAppData();

  if (loading && !views) return <LoadingState message={t("traditions.loading")} />;
  if (error || !views) {
    return <ReadingUnavailable title={t("traditions.title")} />;
  }

  const luck = views.natalLuck;
  const remedies = views.content.remedy_cards;
  const remedyList = Array.isArray(remedies) ? remedies.slice(0, 4) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("traditions.eyebrow")}
        title={t("traditions.title")}
        subtitle={t("traditions.subtitle")}
      />
      {luck ? (
        <section className="rounded-2xl border border-gold-accent/25 bg-gradient-to-br from-paper to-gold-wash/20 p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-gold-text">
            {t("traditions.luckyTitle")}
          </p>
          <div className="mt-3">
            <LuckyStrip luck={luck} showMedallion />
          </div>
        </section>
      ) : null}

      {remedyList.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-serif text-lg text-ink">{t("traditions.remediesTitle")}</h2>
          {remedyList.map((raw, i) => {
            const r = raw as Record<string, unknown>;
            return (
              <ProseBlock key={i}>
                <p className="font-medium text-ink">{r.title?.toString() ?? t("traditions.remedy")}</p>
                <p className="mt-2 text-sm text-ink-secondary">{r.body?.toString() ?? ""}</p>
                <p className="mt-2 text-xs text-ink-tertiary">{t("traditions.remedyHint")}</p>
              </ProseBlock>
            );
          })}
        </section>
      ) : (
        <ProseBlock>
          <p className="text-sm text-ink-secondary">{t("traditions.noRemedies")}</p>
        </ProseBlock>
      )}

    </div>
  );
}
