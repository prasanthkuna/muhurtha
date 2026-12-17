"use client";

import { PageHeader } from "@/components/editorial/page-header";
import { PrimaryButton } from "@/components/editorial/primary-button";
import { ProseBlock } from "@/components/editorial/prose-block";
import { useLocale } from "@/context/locale-context";
import { deleteSavedPlan, listSavedPlans, syncSavedPlans } from "@/lib/saved-plans";
import { formatWindowRange } from "@/lib/format-time";
import { PURPOSE_IDS, type PurposeId } from "@/lib/cal-cache";
import Link from "next/link";
import { formatDisplayDate } from "@/lib/format-date";
import { useEffect, useState } from "react";

export default function PlansPage() {
  const { t, locale } = useLocale();
  const [plans, setPlans] = useState<ReturnType<typeof listSavedPlans>>([]);
  useEffect(() => {
    let active = true;
    setPlans(listSavedPlans());
    void syncSavedPlans().then(() => { if (active) setPlans(listSavedPlans()); });
    return () => { active = false; };
  }, []);

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={t("plans.eyebrow")}
        title={t("plans.title")}
        subtitle={t("plans.subtitle")}
      />

      {plans.length === 0 ? (
        <ProseBlock>
          <p className="text-sm text-ink-secondary">{t("plans.empty")}</p>
          <PrimaryButton href="/timing" className="mt-4">
            {t("plans.goTiming")}
          </PrimaryButton>
        </ProseBlock>
      ) : (
        <ul className="space-y-3">
          {plans.map((p) => (
            <li
              key={p.id}
              className="rounded-[1.25rem] border border-line bg-paper shadow-card p-4 shadow-[0_8px_24px_rgba(36,32,25,0.04)]"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-gold-text">
                {PURPOSE_IDS.includes(p.purposeType as PurposeId) ? t(`calp.p.${p.purposeType}`) : p.purposeLabel}
              </p>
              <Link
                href={"/timing?" + new URLSearchParams({ date: p.eventDate, purpose: p.purposeType ?? "" }).toString()}
                className="mt-1 block font-serif text-xl leading-relaxed text-ink"
              >
                <time dateTime={p.eventDate}>{formatDisplayDate(p.eventDate, locale)}</time> →
              </Link>
              {p.cityLabel ? <p className="mt-1 text-sm text-ink-secondary">{p.cityLabel}</p> : null}
              {p.windowStart && p.windowEnd ? (
                <p className="mt-2 text-sm text-success-ink">
                  {formatWindowRange(p.windowStart, p.windowEnd)}
                </p>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  deleteSavedPlan(p.id);
                  setPlans(listSavedPlans());
                }}
                className="mt-2 min-h-11 text-sm font-semibold text-warning-ink"
              >
                {t("plans.delete")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
