"use client";

import Link from "next/link";
import { CalendarBlank, ChatCircleText, LockSimple, SunHorizon } from "@phosphor-icons/react";
import { LoadingState } from "@/components/editorial/loading-state";
import { CELL, L, Statement, When } from "@/components/forecast/bits";
import { LifeAreas } from "@/components/forecast/life-areas";
import { RitualCard } from "@/components/forecast/ritual-card";
import { useForecast } from "@/components/forecast/use-forecast";
import { WhyChip } from "@/components/forecast/why-chip";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { usePaywall } from "@/context/paywall-context";
import { formatDisplayDate, formatMonthYear } from "@/lib/format-date";
import type { AppLocale } from "@/lib/locale";
import type { AreaId } from "@/lib/forecast-types";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/empty-state";
import { Surface } from "@/components/ui/surface";

const COLS: AreaId[] = ["money", "career", "relationship", "children", "health"];

export default function ForecastPage() {
  const { t, locale } = useLocale();
  const { isPro } = useAppData();
  const { openPaywall } = usePaywall();
  const { forecast, error, loading } = useForecast();
  if (loading && !forecast) return <LoadingState message={t("fc.loading")} />;
  if (error || !forecast) return <EmptyState title={t("nav.forecast")} body={t("fc.unavailable")} />;
  const months = isPro ? forecast.months : forecast.months.slice(0, 1);
  return (
    <div className="space-y-4 pb-2" data-testid="forecast-loaded">
      <Surface variant="hero" className="space-y-3">
        <p className="t-eyebrow">{t("fc.running")}</p>
        <h1 className="t-h1"><L tri={forecast.running.planet} /> · <L tri={forecast.running.sub} /></h1>
        <p className="t-body"><L tri={forecast.running.line} /></p>
        <WhyChip why={forecast.running.why} title={t("fc.running")} />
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

      {forecast.areas.map((area) => (
        <Surface key={area.id} className="space-y-3" data-area={area.id}>
          <div>
            <h2 className="t-h2"><L tri={area.title} /></h2>
            <p className="t-body mt-1"><L tri={area.headline} /></p>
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
                <div><dt className="t-meta font-medium">{t("fc.do")}</dt><dd className="mt-0.5 text-ink"><L tri={area.doNow} /></dd></div>
                <div><dt className="t-meta font-medium">{t("fc.avoid")}</dt><dd className="mt-0.5 text-ink"><L tri={area.avoid} /></dd></div>
                <div><dt className="t-meta font-medium">{t("fc.remedy")}</dt><dd className="mt-0.5 text-ink"><L tri={area.remedy} /></dd></div>
              </dl>
            </div>
          ) : null}
        </Surface>
      ))}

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
                  <th className="pr-1 text-left font-medium text-ink-secondary whitespace-nowrap">{formatMonthYear(row.from, locale as AppLocale)}</th>
                  {COLS.map((id) => (
                    <td key={id} className={cn("rounded-lg px-1 py-2 font-medium", CELL[row.cells[id]])}>{t("fc." + row.cells[id])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!isPro ? <p className="t-meta">{t("fc.datesPro")}</p> : null}
      </Surface>

      <RitualCard forecast={forecast} />

      <div className="grid grid-cols-3 gap-2">
        <Quick href="/today" icon={<SunHorizon size={22} weight="duotone" />} label={t("fc.openToday")} />
        <Quick href="/ask" icon={<ChatCircleText size={22} weight="duotone" />} label={t("fc.openAsk")} />
        <Quick href="/calendar" icon={<CalendarBlank size={22} weight="duotone" />} label={t("nav.calendar")} />
      </div>
    </div>
  );
}

function Quick({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <Link href={href} className="flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-[1.25rem] bg-paper px-2 text-center text-xs font-medium text-ink shadow-card ring-1 ring-line transition active:scale-[0.98]">
      <span className="text-gold-text" aria-hidden>{icon}</span>
      <span className="line-clamp-2">{label}</span>
    </Link>
  );
}
