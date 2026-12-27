"use client";

import Link from "next/link";
import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarBlank, CaretDown, ChatCircleText, CheckCircle, LockSimple, Sparkle, WarningCircle } from "@phosphor-icons/react";
import { GrahaIcon } from "@/components/celestial/graha-icon";
import { LoadingState } from "@/components/editorial/loading-state";
import { CELL, L, When } from "@/components/forecast/bits";
import { useForecast } from "@/components/forecast/use-forecast";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { usePaywall } from "@/context/paywall-context";
import { edition, type Chapter } from "@/lib/consultation";
import { formatDisplayDate, formatMonthYear } from "@/lib/format-date";
import type { AppLocale } from "@/lib/locale";
import { pick, type AreaId, type Cell } from "@/lib/forecast-types";
import { currentPeriod, v7MonthYear } from "@/lib/v7";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/empty-state";
import { Surface } from "@/components/ui/surface";
import { DeepSwitch } from "@/components/story/deep-screens";
import { storyOf } from "@/lib/story";
import { StoryForecast } from "@/components/story/story-screens";
import { ShareCardButton } from "@/components/share/share-button";
import { clip } from "@/lib/share/builders";
import { shareActionLabel } from "@/lib/share/card-types";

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

function cellLabelKey(cell: Cell): string {
  if (cell === "strong") return "fc.cellPeak";
  if (cell === "good") return "fc.cellSteady";
  if (cell === "mixed") return "fc.cellWatch";
  return "fc.cellCaution";
}

function formatSpan(from: string, to: string, locale: AppLocale): string {
  const a = formatMonthYear(from, locale);
  const b = formatMonthYear(to, locale);
  return a === b ? a : `${a} – ${b}`;
}

function ForecastInner() {
  const { t, locale } = useLocale();
  const { isPro, views } = useAppData();
  const { openPaywall } = usePaywall();
  const { forecast, error, loading } = useForecast();
  const q=useSearchParams();
  const focusPeriod=q.get("src")?.startsWith("push_")?q.get("period"):null;

  const story = storyOf(views?.v7?.story, locale);
  const actualFocus=focusPeriod==="current"||focusPeriod===forecast?.running.from?"current":
    focusPeriod==="next"||focusPeriod===forecast?.next?.from?"next":null;
  useEffect(()=>{
    if(!story&&forecast&&actualFocus){
      const frame=requestAnimationFrame(()=>document.getElementById("forecast-"+actualFocus)?.scrollIntoView({block:"start"}));
      return()=>cancelAnimationFrame(frame);
    }
  },[story,forecast,actualFocus]);
  if (story) return <DeepSwitch v7={views?.v7} screen="future" isPro={isPro} onUnlock={() => openPaywall("calendar")} focusPeriod={focusPeriod}><StoryForecast story={story} isPro={isPro} onUnlock={() => openPaywall("calendar")} focusPeriod={focusPeriod} /></DeepSwitch>;
  if (loading && !forecast) return <LoadingState message={t("fc.loading")} />;
  if (error || !forecast) return <EmptyState title={t("nav.forecast")} body={t("fc.unavailable")} testId="forecast-loaded" />;

  const months = isPro ? forecast.months : forecast.months.slice(0, 3);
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
    <div className="space-y-4 pb-4" data-testid="forecast-loaded">
      {/* 1. Where You Are Now (Hero) */}
      {focusPeriod&&!actualFocus&&<p className="rounded-2xl bg-sunken p-3 text-sm text-ink-secondary">{locale==="te"?"ఆ దశ ఇప్పుడు అందుబాటులో లేదు.":locale==="hi"?"वह अवधि अब उपलब्ध नहीं है।":"That exact period is no longer available."}</p>}
      <Surface id="forecast-current" variant="hero" className="space-y-3 scroll-mt-20">
        <p className="t-eyebrow">{t("fc.whereNow")}</p>
        <div className="flex items-center gap-3">
          <div className="flex shrink-0 items-center -space-x-1.5">
            <GrahaIcon graha={period?.md.planet ?? forecast.running.planet.en} size={30} decorative />
            <GrahaIcon graha={period?.ad.planet ?? forecast.running.sub.en} size={22} decorative className="rounded-full ring-2 ring-paper" />
          </div>
          <div className="min-w-0">
            <h1 className="t-h1">
              {period?.ad.title ? period.ad.title : <><L tri={forecast.running.planet} /> · <L tri={forecast.running.sub} /></>}
            </h1>
            <p className="t-meta">
              <When from={forecast.running.from} to={forecast.running.to} />
            </p>
          </div>
        </div>
        <p className="t-body text-ink">{period?.ad.story ? period.ad.story : <L tri={forecast.running.line} />}</p>
        {period?.ad.suggestion ? (
          <p className="rounded-2xl bg-paper/80 px-3.5 py-2.5 text-sm text-ink ring-1 ring-line/60">{period.ad.suggestion}</p>
        ) : null}
        {nextAd || forecast.next ? (
          <div id="forecast-next" className="rounded-2xl bg-sunken/70 p-3.5 space-y-1 scroll-mt-20">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="t-meta flex items-center gap-1.5 font-semibold text-gold-text">
                <GrahaIcon graha={nextAd?.planet ?? forecast.next?.planet.en ?? "Jupiter"} size={16} decorative />
                <span>{t("ui.nextChapter")}{nextAd?.title ? ` · ${nextAd.title}` : ""}</span>
              </p>
              <span className="t-meta">
                {nextAd
                  ? `${v7MonthYear(nextAd.start_iso, locale)} – ${v7MonthYear(nextAd.end_iso, locale)}`
                  : forecast.next
                  ? <When from={forecast.next.from} to={forecast.next.to} />
                  : null}
              </span>
            </div>
            <p className="t-body text-ink-secondary">
              {nextAd?.story ? nextAd.story : forecast.next ? <L tri={forecast.next.line} /> : null}
            </p>
          </div>
        ) : null}
        <div className="flex justify-end">
          <ShareCardButton type="chapter" source="forecast" label={shareActionLabel("forecast",locale)} build={() => ({
            title: period?.ad.title || [pick(forecast.running.planet,locale),pick(forecast.running.sub,locale)].join(" · "),
            body: clip(period?.ad.story || pick(forecast.running.line,locale), 220),
            approximate: !forecast.identity.lagna,
            transition: nextAd || forecast.next ? {
              title: nextAd?.title || (forecast.next ? pick(forecast.next.planet,locale) : t("ui.nextChapter")),
              body:clip(nextAd?.story || (forecast.next ? pick(forecast.next.line,locale) : undefined),220),
              period: isPro && forecast.identity.lagna ? nextAd ? v7MonthYear(nextAd.start_iso,locale) : forecast.next ? formatMonthYear(forecast.next.from,locale as AppLocale) : undefined : undefined,
            } : undefined,
            glyph:"chapter",
          })} />
        </div>
      </Surface>

      {/* 2. Your Best Stretch Ahead */}
      {forecast.bestWindow ? (
        <Surface variant="outline" className="space-y-2 border-gold-accent/30 bg-gold-wash/25">
          <p className="t-eyebrow flex items-center gap-1.5 text-gold-text">
            <Sparkle size={14} weight="fill" aria-hidden />
            <span>{t("fc.bestStretch")}</span>
          </p>
          <p className="font-serif text-lg leading-snug text-ink">
            <L tri={forecast.bestWindow.line} />
          </p>
          {isPro ? (
            <p className="text-sm font-medium text-gold-text">
              <When from={forecast.bestWindow.from} to={forecast.bestWindow.to} />
            </p>
          ) : (
            <button
              type="button"
              className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-semibold text-paper transition hover:opacity-90"
              onClick={() => openPaywall("calendar")}
            >
              <LockSimple size={16} weight="bold" aria-hidden />
              {t("fc.unlock")}
            </button>
          )}
        </Surface>
      ) : null}

      {/* 3. 5 Category Playbook Cards */}
      {forecast.areas.map((area) => {
        const ch = chapterFor(area.id);
        const ga = guideAreaFor(area.id);
        const playSteps: string[] = area.mitigate?.length
          ? area.mitigate.map((m) => pick(m, locale))
          : [ch?.action || pick(area.doNow, locale), ch?.watch || pick(area.avoid, locale)].filter(Boolean);
        const practiceText = pick(area.practice ?? area.remedy, locale);

        return (
          <Surface key={area.id} className="space-y-3" data-area={area.id}>
            {/* Category Header + Peak/Watch timing pills */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="t-h2"><L tri={area.title} /></h2>
              {isPro ? (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {area.peakWindow ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gold-wash/80 px-2.5 py-0.5 font-semibold text-gold-text">
                      {t("fc.peakLabel")}: {formatSpan(area.peakWindow.from, area.peakWindow.to, locale as AppLocale)}
                    </span>
                  ) : null}
                  {area.watchWindow ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sunken px-2.5 py-0.5 font-medium text-ink-secondary">
                      <WarningCircle size={12} weight="bold" aria-hidden />
                      {t("fc.watchLabel")}: {formatSpan(area.watchWindow.from, area.watchWindow.to, locale as AppLocale)}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* What's Ahead */}
            <div className="space-y-1.5">
              <p className="t-body font-medium text-ink">
                <L tri={area.headline} />
              </p>
              {ch?.paragraphs[0] ? (
                <p className="t-body text-ink-secondary">{ch.paragraphs[0]}</p>
              ) : ga?.promise ? (
                <p className="t-body text-ink-secondary">{ga.promise}</p>
              ) : null}
            </div>

            {/* Money-specific personal dates inside Money card */}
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
                  <button
                    type="button"
                    className="mt-2 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-gold-text"
                    onClick={() => openPaywall("calendar")}
                  >
                    <LockSimple size={15} weight="bold" aria-hidden />
                    {t("fc.unlock")}
                  </button>
                )}
              </div>
            ) : null}

            {/* How to Navigate / Set It Right (Pro Playbook) */}
            {isPro && playSteps.length > 0 ? (
              <div className="rounded-2xl bg-sunken/60 p-3.5 space-y-2">
                <p className="t-eyebrow text-gold-text">{t("fc.setRight")}</p>
                <ul className="space-y-2">
                  {playSteps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-sm text-ink">
                      <CheckCircle size={16} weight="duotone" className="mt-0.5 shrink-0 text-gold-text" aria-hidden />
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Grounded Practice Strip */}
            {practiceText ? (
              <div className="rounded-2xl border border-gold-accent/20 bg-gold-wash/20 px-3.5 py-2.5 text-sm">
                <span className="font-semibold text-gold-text">{t("fc.practiceLabel")}: </span>
                <span className="text-ink">{practiceText}</span>
              </div>
            ) : null}

            {area.id === "health" ? <p className="t-meta">{t("fc.healthNote")}</p> : null}
          </Surface>
        );
      })}

      {/* 4. 12-Month Overview (Collapsed by default) */}
      <details className="group rounded-2xl border border-line bg-paper p-4 shadow-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
          <span className="t-h2 text-base">{t("fc.overview12")}</span>
          <CaretDown size={18} className="text-ink-secondary transition group-open:rotate-180" aria-hidden />
        </summary>
        <div className="mt-3 space-y-3 border-t border-line/60 pt-3">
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
                        {t(cellLabelKey(row.cells[id]))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!isPro ? (
            <button
              type="button"
              className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-gold-text"
              onClick={() => openPaywall("calendar")}
            >
              <LockSimple size={15} weight="bold" aria-hidden />
              {t("fc.unlock")}
            </button>
          ) : null}
        </div>
      </details>

      {/* 5. Collapsed "How this was calculated" Drawer */}
      <details className="group rounded-2xl border border-line bg-paper p-4 shadow-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-ink-secondary">
          <span>{t("fc.howCalc")}</span>
          <CaretDown size={16} className="transition group-open:rotate-180" aria-hidden />
        </summary>
        <div className="mt-3 space-y-2 border-t border-line/60 pt-3 text-xs text-ink-secondary">
          <p>
            <span className="font-medium text-ink">{t("fc.running")}: </span>
            <L tri={forecast.running.planet} /> · <L tri={forecast.running.sub} /> (<When from={forecast.running.from} to={forecast.running.to} />)
          </p>
          <p>
            <span className="font-medium text-ink">{t("fc.sade")}: </span>
            <L tri={forecast.sadeSati.line} />
          </p>
          {forecast.areas[0]?.proof ? (
            <p>{pick(forecast.areas[0].proof, locale)}</p>
          ) : null}
        </div>
      </details>

      {/* Clean Bottom CTAs (Calendar + Ask — dead /today link removed) */}
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <Link
          href="/calendar"
          className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-paper px-3 py-2.5 text-xs font-semibold text-ink shadow-card ring-1 ring-line transition hover:bg-sunken"
        >
          <CalendarBlank size={18} weight="duotone" className="shrink-0 text-gold-text" aria-hidden />
          <span className="truncate">{t("fc.pickDates")}</span>
        </Link>
        <Link
          href="/ask"
          className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-gold-button px-3 py-2.5 text-xs font-semibold text-white shadow-card transition hover:brightness-105"
        >
          <ChatCircleText size={18} weight="duotone" className="shrink-0" aria-hidden />
          <span className="truncate">{t("fc.askDecision")}</span>
        </Link>
      </div>
    </div>
  );
}

export default function ForecastPage(){return <Suspense fallback={<LoadingState/>}><ForecastInner/></Suspense>;}
