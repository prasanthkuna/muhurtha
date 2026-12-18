"use client";

import Link from "next/link";
import { CalendarBlank, ChatCircleText, LockSimple, SunHorizon } from "@phosphor-icons/react";
import { GrahaIcon } from "@/components/celestial/graha-icon";
import { LoadingState } from "@/components/editorial/loading-state";
import { CELL, L, Statement, When } from "@/components/forecast/bits";
import { LifeAreas } from "@/components/forecast/life-areas";
import { RitualCard } from "@/components/forecast/ritual-card";
import { useForecast } from "@/components/forecast/use-forecast";
import { WhyChip } from "@/components/forecast/why-chip";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { usePaywall } from "@/context/paywall-context";
import { edition, type Chapter } from "@/lib/consultation";
import { formatDisplayDate, formatMonthYear } from "@/lib/format-date";
import type { AppLocale } from "@/lib/locale";
import type { AreaId } from "@/lib/forecast-types";
import { currentPeriod, v7MonthYear } from "@/lib/v7";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/empty-state";
import { Surface } from "@/components/ui/surface";

const COLS: AreaId[] = ["money", "career", "relationship", "children", "health"];
const BOOK_CHAPTER_FOR_AREA: Record<AreaId, string> = {
  money: "wealth",
  career: "work",
  relationship: "relationship",
  children: "home",
  health: "mind",
};
const GUIDE_HOUSE_FOR_AREA: Record<AreaId, number> = {
  money: 2,
  career: 10,
  relationship: 7,
  children: 5,
  health: 6,
};

export default function ForecastPage() {
  const { t, locale } = useLocale();
  const { isPro, views } = useAppData();
  const { openPaywall } = usePaywall();
  const { forecast, error, loading } = useForecast();
  if (loading && !forecast) return <LoadingState message={t("fc.loading")} />;
  if (error || !forecast) return <EmptyState title={t("nav.forecast")} body={t("fc.unavailable")} />;
  const months = isPro ? forecast.months : forecast.months.slice(0, 1);

  const v7 = views?.v7;
  const book = edition(v7?.book, locale);
  const rawGuide = v7?.life?.guide;
  const guide = rawGuide && "mds" in rawGuide ? rawGuide : null;
  const period = currentPeriod(v7);
  const nextAd = period
    ? period.md.ads.find((a) => a.tense === "future" && a.story) ?? guide?.mds.find((m) => m.section === "next")?.ads.find((a) => a.story)
    : undefined;
  const chapterFor = (id: AreaId): Chapter | undefined => book?.chapters.find((c) => c.id === BOOK_CHAPTER_FOR_AREA[id]);
  const guideAreaFor = (id: AreaId) => guide?.life_areas?.find((a) => a.h === GUIDE_HOUSE_FOR_AREA[id]);

  return (
    <div className="space-y-4 pb-2" data-testid="forecast-loaded">
      <Surface variant="hero" className="space-y-3">
        <p className="t-eyebrow">{t("fc.running")}</p>
        <div className="flex items-center gap-3">
          <div className="flex items-center -space-x-1.5 shrink-0">
            <GrahaIcon graha={period?.md.planet ?? forecast.running.planet.en} size={30} decorative />
            <GrahaIcon graha={period?.ad.planet ?? forecast.running.sub.en} size={22} decorative className="ring-2 ring-paper rounded-full" />
          </div>
          <div className="min-w-0">
            <h1 className="t-h1">
              {period?.ad.title ? period.ad.title : <><L tri={forecast.running.planet} /> · <L tri={forecast.running.sub} /></>}
            </h1>
            {period?.ad.title ? (
              <p className="t-meta"><L tri={forecast.running.planet} /> · <L tri={forecast.running.sub} /></p>
            ) : null}
          </div>
        </div>
        <p className="t-body">{period?.ad.story ? period.ad.story : <L tri={forecast.running.line} />}</p>
        {period?.ad.suggestion ? (
          <p className="rounded-2xl bg-paper/75 px-3.5 py-2.5 text-sm text-ink ring-1 ring-line/60">{period.ad.suggestion}</p>
        ) : null}
        <WhyChip why={forecast.running.why} title={t("fc.running")} />
        {nextAd ? (
          <div className="rounded-2xl bg-sunken/70 p-3.5 space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="t-meta flex items-center gap-1.5 font-medium text-gold-text"><GrahaIcon graha={nextAd.planet} size={18} decorative /><span>{t("ui.nextChapter")} · {nextAd.title}</span></p>
              <span className="t-meta">{v7MonthYear(nextAd.start_iso, locale)} – {v7MonthYear(nextAd.end_iso, locale)}</span>
            </div>
            <p className="t-body text-ink-secondary">{nextAd.story}</p>
          </div>
        ) : null}
        {forecast.bestWindow ? (
          <div className="rounded-2xl bg-paper/80 p-4 ring-1 ring-gold-accent/20">
            <p className="t-eyebrow">{t("fc.best")}</p>
            <p className="mt-1.5 font-serif text-lg text-ink"><L tri={forecast.bestWindow.line} /></p>
            {isPro ? (
              <p className="mt-1 text-sm"><When from={forecast.bestWindow.from} to={forecast.bestWindow.to} /></p>
            ) : (
              <button type="button" className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-semibold text-paper" onClick={() => openPaywall("calendar")}>
                <LockSimple size={16} weight="bold" aria-hidden />
                {t("fc.unlock")}
              </button>
            )}
          </div>
        ) : null}
      </Surface>

      <LifeAreas forecast={forecast} months={months} />

      {forecast.areas.map((area) => {
        const ch = chapterFor(area.id);
        const ga = guideAreaFor(area.id);
        return (
          <Surface key={area.id} className="space-y-3" data-area={area.id}>
            <div>
              <h2 className="t-h2"><L tri={area.title} /></h2>
              <p className="t-body mt-1 font-medium text-ink">
                {ch?.gist ? ch.gist : <L tri={area.headline} />}
              </p>
              {ch?.paragraphs[0] ? (
                <p className="t-body mt-1.5 text-ink-secondary">{ch.paragraphs[0]}</p>
              ) : ga?.promise ? (
                <p className="t-body mt-1.5 text-ink-secondary">{ga.promise}</p>
              ) : null}
            </div>
            {area.id === "money" ? (
              <div className="rounded-2xl bg-sunken/70 p-3">
                <p className="t-eyebrow">{t("fc.moneyDays")}</p>
                {isPro ? (
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {(forecast.moneyDays ?? []).map((d) => (
                      <li key={d.kind + "-" + d.date} className="flex flex-wrap gap-x-2">
                        <span className="font-medium text-ink">{formatDisplayDate(d.date, locale as AppLocale, { weekday: false })}</span>
                        <span className="text-ink-secondary">{t("fc." + d.kind)}{d.start && d.end ? " " + d.start + "–" + d.end : ""}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <button type="button" className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-gold-text" onClick={() => openPaywall("calendar")}>
                    <LockSimple size={16} weight="bold" aria-hidden />
                    {t("fc.unlock")}
                  </button>
                )}
              </div>
            ) : null}
            {area.id === "health" ? <p className="t-meta">{t("fc.healthNote")}</p> : null}
            {!isPro && area.id === "money" ? <p className="t-body"><span className="font-medium text-gold-text">{t("fc.remedy")} · </span><L tri={area.remedy} /></p> : null}
            {isPro ? (
              <div className="space-y-0">
                {area.lines.slice(1).map((line) => <Statement key={line.why} line={line} />)}
                <dl className="mt-3 grid gap-2 rounded-2xl bg-sunken/70 p-3 text-sm">
                  <div><dt className="t-meta font-medium">{t("fc.do")}</dt><dd className="mt-0.5 text-ink">{ch?.action ? ch.action : <L tri={area.doNow} />}</dd></div>
                  <div><dt className="t-meta font-medium">{t("fc.avoid")}</dt><dd className="mt-0.5 text-ink">{ch?.watch ? ch.watch : <L tri={area.avoid} />}</dd></div>
                  <div><dt className="t-meta font-medium">{t("fc.remedy")}</dt><dd className="mt-0.5 text-ink"><L tri={area.remedy} /></dd></div>
                </dl>
              </div>
            ) : null}
          </Surface>
        );
      })}

      <Surface className="space-y-3">
        <h2 className="t-h2">{t("fc.months")}</h2>
        <div className="-mx-1 overflow-x-auto px-1 no-scrollbar">
          <table className="w-full min-w-[26rem] border-separate border-spacing-1 text-center text-xs">
            <thead>
              <tr>
                <th />
                {COLS.map((id) => {
                  const area = forecast.areas.find((a) => a.id === id);
                  return <th key={id} className="pb-1 font-medium text-ink-tertiary">{area ? <L tri={area.title} /> : id}</th>;
                })}
              </tr>
            </thead>
            <tbody>
              {months.map((row) => (
                <tr key={row.from}>
                  <th className="whitespace-nowrap pr-2 text-left font-medium text-ink-secondary">
                    {formatMonthYear(row.from, locale as AppLocale)}
                  </th>
                  {COLS.map((id) => (
                    <td key={id} className={cn("rounded-lg px-2 py-1.5 font-medium", CELL[row.cells[id]])}>
                      {t("fc." + row.cells[id])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!isPro ? (
          <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-gold-text" onClick={() => openPaywall("calendar")}>
            <LockSimple size={16} weight="bold" aria-hidden />
            {t("fc.unlock")}
          </button>
        ) : null}
      </Surface>

      <RitualCard forecast={forecast} />

      <div className="grid grid-cols-3 gap-2">
        <Link href="/today" className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-2xl bg-paper px-2 py-2.5 text-xs font-medium text-ink shadow-card ring-1 ring-line">
          <SunHorizon size={18} weight="duotone" className="text-gold-text" aria-hidden />
          {t("fc.openToday")}
        </Link>
        <Link href="/calendar" className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-2xl bg-paper px-2 py-2.5 text-xs font-medium text-ink shadow-card ring-1 ring-line">
          <CalendarBlank size={18} weight="duotone" className="text-gold-text" aria-hidden />
          {t("nav.calendar")}
        </Link>
        <Link href="/ask" className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-2xl bg-paper px-2 py-2.5 text-xs font-medium text-ink shadow-card ring-1 ring-line">
          <ChatCircleText size={18} weight="duotone" className="text-gold-text" aria-hidden />
          {t("fc.openAsk")}
        </Link>
      </div>
    </div>
  );
}
