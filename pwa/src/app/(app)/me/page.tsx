"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, BookOpenText, ClockCounterClockwise, TrendUp, Translate } from "@phosphor-icons/react";
import { LoadingState } from "@/components/editorial/loading-state";
import { L, When } from "@/components/forecast/bits";
import { LifeAreas } from "@/components/forecast/life-areas";
import { RitualCard } from "@/components/forecast/ritual-card";
import { useForecast } from "@/components/forecast/use-forecast";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { CertaintyPill } from "@/components/ui/pill";
import { EmptyState } from "@/components/ui/empty-state";
import { Surface } from "@/components/ui/surface";

export default function MePage() {
  const { t } = useLocale();
  const { isPro } = useAppData();
  const { forecast, error, loading } = useForecast();
  if (loading && !forecast) return <LoadingState message={t("fc.loading")} />;
  if (error || !forecast) {
    return (
      <div data-testid="me-loaded">
        <EmptyState
          title={t("nav.me")}
          body={error === "birth_missing" ? t("fc.needBirth") : t("fc.unavailable")}
          action={<Link href="/settings" className="inline-flex min-h-11 items-center rounded-full bg-gold-button px-5 text-sm font-semibold text-white">{t("common.settings")}</Link>}
        />
      </div>
    );
  }
  const id = forecast.identity;
  const months = isPro ? forecast.months : forecast.months.slice(0, 1);
  return (
    <div className="space-y-4 pb-2" data-testid="me-loaded">
      <Surface variant="hero" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="t-eyebrow">{t("fc.you")}</p>
          <CertaintyPill level={id.lagna ? "exact" : "approx"}>{id.lagna ? t("ui.certExact") : t("ui.certMoon")}</CertaintyPill>
        </div>
        <h1 className="t-hero"><L tri={id.line} /></h1>
        <p className="t-body text-ink-secondary"><L tri={id.essence} /></p>
        <div className="flex items-baseline gap-2 border-t border-line pt-3">
          <span className="font-serif text-2xl text-gold-text"><L tri={id.star} /></span>
          <span className="t-meta">{t("fc.pada")} {id.pada} · {id.syllable}</span>
        </div>
      </Surface>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-[1.25rem] bg-sunken/70 p-4">
        <Fact k={t("fc.rasi")} v={<L tri={id.rasi} />} />
        {id.lagna ? <Fact k={t("fc.lagna")} v={<L tri={id.lagna} />} /> : null}
        <Fact k={t("fc.yoni")} v={<L tri={id.yoni} />} />
        <Fact k={t("fc.gana")} v={<L tri={id.gana} />} />
      </dl>

      <Surface className="space-y-2">
        <p className="t-eyebrow">{t("fc.running")}</p>
        <p className="t-h2"><L tri={forecast.running.planet} /> · <L tri={forecast.running.sub} /></p>
        <p className="t-body"><L tri={forecast.running.line} /></p>
        {isPro ? <p className="text-xs"><When from={forecast.running.from} to={forecast.running.to} /></p> : null}
        {forecast.next ? (
          <div className="mt-2 rounded-2xl bg-sunken/70 p-3">
            <p className="t-meta font-medium">{t("ui.nextChapter")} · <L tri={forecast.next.planet} /></p>
            <p className="t-muted mt-1"><L tri={forecast.next.line} /></p>
          </div>
        ) : null}
      </Surface>

      <LifeAreas forecast={forecast} months={months} />

      <Surface variant={forecast.sadeSati.on ? "card" : "outline"} className="space-y-1.5">
        <p className="t-eyebrow">{t("fc.sade")}</p>
        <p className="t-body"><L tri={forecast.sadeSati.line} /></p>
        {forecast.sadeSati.nextFrom ? <p className="text-xs"><When from={forecast.sadeSati.nextFrom} to={forecast.sadeSati.nextTo ?? undefined} /></p> : null}
      </Surface>

      <RitualCard forecast={forecast} />

      <nav aria-label={t("ui.explore")} className="overflow-hidden rounded-[1.25rem] bg-paper shadow-card ring-1 ring-line">
        <Row href="/past" icon={<ClockCounterClockwise size={20} weight="duotone" />} label={t("nav.past")} />
        <Row href="/forecast" icon={<TrendUp size={20} weight="duotone" />} label={t("nav.forecast")} />
        <Row href="/you" icon={<BookOpenText size={20} weight="duotone" />} label={t("fc.openDecode")} />
        <Row href="/glossary" icon={<Translate size={20} weight="duotone" />} label={t("fc.glossary")} />
      </nav>
    </div>
  );
}

function Fact({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div>
      <dt className="t-meta">{k}</dt>
      <dd className="mt-0.5 text-sm font-medium text-ink">{v}</dd>
    </div>
  );
}

function Row({ href, icon, label }: { href: string; icon: ReactNode; label: string }) {
  return (
    <Link href={href} className="flex min-h-14 items-center gap-3 border-t border-line px-4 first:border-t-0 transition-colors hover:bg-gold-wash/30">
      <span className="text-gold-text" aria-hidden>{icon}</span>
      <span className="flex-1 text-sm font-medium text-ink">{label}</span>
      <ArrowRight size={16} className="text-ink-tertiary" aria-hidden />
    </Link>
  );
}
