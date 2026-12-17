"use client";

import { ReadingUnavailable } from "@/components/shell/reading-unavailable";
import { LuckyStrip } from "@/components/editorial/lucky-strip";
import { PageHeader } from "@/components/editorial/page-header";
import { ProseBlock } from "@/components/editorial/prose-block";
import { Surface, SectionHeader } from "@/components/ui/surface";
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
    <div className="space-y-4">
      <PageHeader
        eyebrow={t("traditions.eyebrow")}
        title={t("traditions.title")}
        subtitle={t("traditions.subtitle")}
      />
      {luck ? (
        <Surface variant="hero">
          <p className="t-eyebrow">{t("traditions.luckyTitle")}</p>
          <div className="mt-3">
            <LuckyStrip luck={luck} showMedallion />
          </div>
        </Surface>
      ) : null}

      {remedyList.length > 0 ? (
        <section className="space-y-3">
          <SectionHeader title={t("traditions.remediesTitle")} />
          <Surface className="divide-y divide-line/80 p-0">
            {remedyList.map((raw, i) => {
              const r = raw as Record<string, unknown>;
              return (
                <div key={i} className="px-4 py-3.5">
                  <p className="font-medium text-ink">{r.title?.toString() ?? t("traditions.remedy")}</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">{r.body?.toString() ?? ""}</p>
                </div>
              );
            })}
          </Surface>
          <p className="text-xs text-ink-tertiary">{t("traditions.remedyHint")}</p>
        </section>
      ) : (
        <ProseBlock>
          <p className="text-sm text-ink-secondary">{t("traditions.noRemedies")}</p>
        </ProseBlock>
      )}

    </div>
  );
}