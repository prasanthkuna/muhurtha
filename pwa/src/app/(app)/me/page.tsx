"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { LoadingState } from "@/components/editorial/loading-state";
import { L } from "@/components/forecast/bits";
import { useForecast } from "@/components/forecast/use-forecast";
import { useLocale } from "@/context/locale-context";

export default function MePage() {
  const { t } = useLocale();
  const { forecast, error, loading } = useForecast();
  if (loading && !forecast) return <LoadingState message={t("fc.loading")} />;
  if (error || !forecast) {
    return (
      <div className="space-y-3" data-testid="me-loaded">
        <h1 className="font-serif text-2xl text-ink">{t("nav.me")}</h1>
        <p className="text-sm text-ink-secondary">{error === "birth_missing" ? t("fc.needBirth") : t("fc.unavailable")}</p>
        <Link href="/settings" className="text-sm font-medium text-gold-text">{t("common.settings")}</Link>
      </div>
    );
  }
  const id = forecast.identity;
  return (
    <div className="space-y-4" data-testid="me-loaded">
      <p className="text-xs uppercase tracking-wide text-gold-text">{t("fc.you")}</p>
      <h1 className="font-serif text-[1.65rem] leading-tight text-ink"><L tri={id.line} /></h1>
      <p className="text-sm leading-relaxed text-ink-secondary"><L tri={id.essence} /></p>
      <dl className="grid grid-cols-2 gap-3 rounded-2xl border border-line bg-paper p-4 text-sm">
        <Fact k={t("fc.star")} v={<><L tri={id.star} /> · {t("fc.pada")} {id.pada}</>} />
        <Fact k={t("fc.rasi")} v={<L tri={id.rasi} />} />
        {id.lagna ? <Fact k={t("fc.lagna")} v={<L tri={id.lagna} />} /> : null}
        <Fact k={t("fc.syllable")} v={id.syllable} />
        <Fact k={t("fc.yoni")} v={<L tri={id.yoni} />} />
        <Fact k={t("fc.gana")} v={<L tri={id.gana} />} />
      </dl>
      <section className="rounded-2xl border border-line bg-paper p-4">
        <p className="text-xs uppercase tracking-wide text-gold-text">{t("fc.running")}</p>
        <p className="mt-2 text-[15px] leading-snug text-ink"><L tri={forecast.running.line} /></p>
      </section>
      <section className="rounded-2xl border border-line bg-paper p-4">
        <p className="text-xs uppercase tracking-wide text-gold-text">{t("fc.sade")}</p>
        <p className="mt-2 text-[15px] leading-snug text-ink"><L tri={forecast.sadeSati.line} /></p>
        {forecast.sadeSati.nextFrom ? (
          <p className="mt-1 text-xs text-ink-tertiary">{forecast.sadeSati.nextFrom} – {forecast.sadeSati.nextTo}</p>
        ) : null}
      </section>
      <div className="flex flex-wrap gap-3 text-sm">
        <Link href="/past" className="font-medium text-gold-text">{t("nav.past")}</Link>
        <Link href="/forecast" className="font-medium text-gold-text">{t("nav.forecast")}</Link>
        <Link href="/you" className="font-medium text-gold-text">{t("fc.openDecode")}</Link>
        <Link href="/glossary" className="font-medium text-gold-text">{t("fc.glossary")}</Link>
      </div>
    </div>
  );
}

function Fact({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wide text-ink-tertiary">{k}</dt>
      <dd className="mt-0.5 font-medium text-ink">{v}</dd>
    </div>
  );
}
