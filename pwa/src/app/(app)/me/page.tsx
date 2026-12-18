"use client";

import { useMemo, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, BookOpenText, ClockCounterClockwise, TrendUp, Translate } from "@phosphor-icons/react";
import { GrahaIcon } from "@/components/celestial/graha-icon";
import { LoadingState } from "@/components/editorial/loading-state";
import { L, When } from "@/components/forecast/bits";
import { LifeAreas } from "@/components/forecast/life-areas";
import { RitualCard } from "@/components/forecast/ritual-card";
import { useForecast } from "@/components/forecast/use-forecast";
import { ExplainableKundli } from "@/components/reading/explainable-kundli";
import { ShareCardButton } from "@/components/share/share-button";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { edition } from "@/lib/consultation";
import { extractChartModel } from "@/lib/kundli-engine";
import { currentPeriod } from "@/lib/v7";
import { CertaintyPill } from "@/components/ui/pill";
import { EmptyState } from "@/components/ui/empty-state";
import { Surface } from "@/components/ui/surface";

export default function MePage() {
  const { t, locale } = useLocale();
  const { isPro, views } = useAppData();
  const { forecast, error, loading } = useForecast();
  const v7 = views?.v7;
  const chartModel = useMemo(() => extractChartModel(v7, forecast), [v7, forecast]);

  if (loading && !forecast) return <LoadingState message={t("fc.loading")} />;
  if (error || !forecast) {
    return (
      <div data-testid="me-loaded">
        <EmptyState
          title={t("nav.me")}
          body={error === "birth_missing" ? t("fc.needBirth") : t("fc.unavailable")}
          action={
            <Link href="/settings" className="inline-flex min-h-11 items-center rounded-full bg-gold-button px-5 text-sm font-semibold text-white">
              {t("common.settings")}
            </Link>
          }
        />
      </div>
    );
  }

  const id = forecast.identity;
  const months = isPro ? forecast.months : forecast.months.slice(0, 1);
  const book = edition(v7?.book, locale);
  const portrait = book?.chapters.find((c) => c.id === "portrait");
  const period = currentPeriod(v7);
  const rawGuide = v7?.life?.guide;
  const guide = rawGuide && "mds" in rawGuide ? rawGuide : null;
  const nextMd = guide?.mds.find((m) => m.section === "next");
  const runningMd = period?.md.planet ?? forecast.running.planet.en;
  const runningAd = period?.ad.planet ?? forecast.running.sub.en;
  const nextPlanet = forecast.next?.planet.en ?? nextMd?.planet;

  const chartHeading =
    locale === "te" ? "మీ జాతక చక్రం" : locale === "hi" ? "आपकी जन्म कुंडली" : "Your birth chart";

  return (
    <div className="space-y-4 pb-2" data-testid="me-loaded">
      <Surface variant="hero" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="t-eyebrow">{t("fc.you")}</p>
          <CertaintyPill level={id.lagna ? "exact" : "approx"}>{id.lagna ? t("ui.certExact") : t("ui.certMoon")}</CertaintyPill>
        </div>
        {portrait ? (
          <>
            <h1 className="t-hero">{portrait.title}</h1>
            {portrait.gist ? <p className="t-body font-medium text-ink">{portrait.gist}</p> : null}
            {portrait.paragraphs[0] ? <p className="t-body text-ink-secondary">{portrait.paragraphs[0]}</p> : null}
            {portrait.strong || portrait.watch || portrait.action ? (
              <dl className="grid gap-2 rounded-2xl bg-paper/75 p-3.5 text-sm ring-1 ring-line/60">
                {portrait.strong ? (
                  <div>
                    <dt className="t-meta font-medium text-gold-text">{t("fc.strong")}</dt>
                    <dd className="mt-0.5 text-ink">{portrait.strong}</dd>
                  </div>
                ) : null}
                {portrait.watch ? (
                  <div>
                    <dt className="t-meta font-medium text-ink-secondary">{t("fc.watch")}</dt>
                    <dd className="mt-0.5 text-ink">{portrait.watch}</dd>
                  </div>
                ) : null}
                {portrait.action ? (
                  <div>
                    <dt className="t-meta font-medium text-gold-text">{t("fc.do")}</dt>
                    <dd className="mt-0.5 text-ink">{portrait.action}</dd>
                  </div>
                ) : null}
              </dl>
            ) : null}
          </>
        ) : (
          <>
            <h1 className="t-hero">
              <L tri={id.line} />
            </h1>
            <p className="t-body text-ink-secondary">
              <L tri={id.essence} />
            </p>
          </>
        )}
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-3">
          <div className="flex items-baseline gap-2">
            <span className="font-serif text-2xl text-gold-text">
              <L tri={id.star} />
            </span>
            <span className="t-meta">
              {t("fc.pada")} {id.pada} · {id.syllable}
            </span>
          </div>
          {book ? (
            <Link href="/you" className="text-xs font-semibold text-gold-text hover:underline">
              {t("fc.openDecode")} →
            </Link>
          ) : null}
        </div>
      </Surface>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-[1.25rem] bg-sunken/70 p-4">
        <Fact k={t("fc.rasi")} v={<L tri={id.rasi} />} />
        {id.lagna ? <Fact k={t("fc.lagna")} v={<L tri={id.lagna} />} /> : null}
        <Fact k={t("fc.yoni")} v={<L tri={id.yoni} />} />
        <Fact k={t("fc.gana")} v={<L tri={id.gana} />} />
      </dl>

      {chartModel ? (
        <Surface className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="t-h2">{chartHeading}</h2>
            {book ? (
              <Link href="/you#chart" className="text-xs font-semibold text-gold-text hover:underline">
                {t("fc.openDecode")} →
              </Link>
            ) : null}
          </div>
          <ExplainableKundli model={chartModel} locale={locale} />
          <div className="mt-3 flex justify-end">
            <ShareCardButton
              type="quote"
              build={() => ({
                title:
                  locale === "te"
                    ? "నా జన్మ జాతకంలో ప్రతి భావం, గ్రహం ఎలా పనిచేస్తుందో చూశాను."
                    : locale === "hi"
                      ? "अपनी जन्म कुंडली में हर भाव और ग्रह का पैटर्न समझा।"
                      : "Explored how every house and planet actually works in my chart.",
                value: "Muhūrta · Kundli",
                subtitle: t("shareCard.privacyNote"),
                glyph: "decode",
              })}
            />
          </div>
        </Surface>
      ) : null}

      <Surface className="space-y-2.5">
        <p className="t-eyebrow">{t("fc.running")}</p>
        <div className="flex items-center gap-2.5">
          <div className="flex items-center -space-x-1.5 shrink-0">
            <GrahaIcon graha={runningMd} size={28} decorative />
            <GrahaIcon graha={runningAd} size={20} decorative className="ring-2 ring-paper rounded-full" />
          </div>
          <div className="min-w-0">
            <p className="t-h2">
              {period?.ad.title ? (
                period.ad.title
              ) : (
                <>
                  <L tri={forecast.running.planet} /> · <L tri={forecast.running.sub} />
                </>
              )}
            </p>
            {period?.ad.title ? (
              <p className="t-meta">
                <L tri={forecast.running.planet} /> · <L tri={forecast.running.sub} />
              </p>
            ) : null}
          </div>
        </div>
        <p className="t-body">{period?.ad.story ? period.ad.story : <L tri={forecast.running.line} />}</p>
        {period?.ad.suggestion ? (
          <p className="rounded-2xl bg-sunken/70 px-3.5 py-2.5 text-sm text-ink">{period.ad.suggestion}</p>
        ) : null}
        {isPro ? (
          <p className="text-xs">
            <When from={forecast.running.from} to={forecast.running.to} />
          </p>
        ) : null}
        {forecast.next || nextMd ? (
          <div className="mt-2 rounded-2xl bg-sunken/70 p-3">
            <p className="t-meta flex items-center gap-1.5 font-medium">
              {nextPlanet ? <GrahaIcon graha={nextPlanet} size={18} decorative /> : null}
              <span>
                {t("ui.nextChapter")} · {forecast.next ? <L tri={forecast.next.planet} /> : nextMd?.planet}
              </span>
            </p>
            <p className="t-muted mt-1">{nextMd?.gist ? nextMd.gist : forecast.next ? <L tri={forecast.next.line} /> : null}</p>
          </div>
        ) : null}
      </Surface>

      <LifeAreas forecast={forecast} months={months} />

      <Surface variant={forecast.sadeSati.on ? "card" : "outline"} className="space-y-1.5">
        <div className="flex items-center gap-2">
          <GrahaIcon graha="Saturn" size={22} decorative />
          <p className="t-eyebrow">{t("fc.sade")}</p>
        </div>
        <p className="t-body">
          <L tri={forecast.sadeSati.line} />
        </p>
        {forecast.sadeSati.nextFrom ? (
          <p className="text-xs">
            <When from={forecast.sadeSati.nextFrom} to={forecast.sadeSati.nextTo ?? undefined} />
          </p>
        ) : null}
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
      <span className="text-gold-text" aria-hidden>
        {icon}
      </span>
      <span className="flex-1 text-sm font-medium text-ink">{label}</span>
      <ArrowRight size={16} className="text-ink-tertiary" aria-hidden />
    </Link>
  );
}
