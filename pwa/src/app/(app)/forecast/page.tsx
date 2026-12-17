"use client";

import Link from "next/link";
import { LoadingState } from "@/components/editorial/loading-state";
import { CELL, L, Statement, When } from "@/components/forecast/bits";
import { useForecast } from "@/components/forecast/use-forecast";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { usePaywall } from "@/context/paywall-context";
import { formatDisplayDate, formatMonthYear } from "@/lib/format-date";
import type { AppLocale } from "@/lib/locale";
import type { AreaId } from "@/lib/forecast-types";

const COLS: AreaId[] = ["money", "career", "relationship", "children", "health"];

export default function ForecastPage() {
  const { t, locale } = useLocale();
  const { isPro } = useAppData();
  const { openPaywall } = usePaywall();
  const { forecast, error, loading } = useForecast();
  if (loading && !forecast) return <LoadingState message={t("fc.loading")} />;
  if (error || !forecast) return <p className="text-sm text-ink-secondary">{t("fc.unavailable")}</p>;
  const months = isPro ? forecast.months : forecast.months.slice(0, 1);
  return (
    <div className="space-y-4" data-testid="forecast-loaded">
      <h1 className="font-serif text-2xl text-ink">{t("nav.forecast")}</h1>
      <p className="text-[15px] leading-snug text-ink"><L tri={forecast.running.line} /></p>
      {forecast.bestWindow ? (
        <section className="rounded-2xl border border-gold-accent/40 bg-gold-wash/40 p-4">
          <p className="text-xs uppercase tracking-wide text-gold-text">{t("fc.best")}</p>
          <p className="mt-2 font-serif text-lg leading-snug text-ink"><L tri={forecast.bestWindow.line} /></p>
          {isPro ? (
            <p className="mt-1 text-sm text-ink-secondary"><When from={forecast.bestWindow.from} to={forecast.bestWindow.to} /></p>
          ) : (
            <button type="button" className="mt-3 min-h-11 rounded-full bg-ink px-4 text-sm font-semibold text-paper" onClick={() => openPaywall("calendar")}>
              {t("fc.unlock")}
            </button>
          )}
        </section>
      ) : null}
      {forecast.areas.map((area) => (
        <section key={area.id} className="rounded-2xl border border-line bg-paper p-4">
          <h2 className="font-serif text-lg text-ink"><L tri={area.title} /></h2>
          <p className="mt-1 text-[15px] leading-snug text-ink"><L tri={area.headline} /></p>
          {area.id === "money" ? (
            <div className="mt-3">
              <p className="text-xs uppercase tracking-wide text-gold-text">{t("fc.moneyDays")}</p>
              {isPro ? (
                <ul className="mt-2 space-y-1 text-sm">
                  {(forecast.moneyDays ?? []).map((d) => (
                    <li key={`${d.kind}-${d.date}`}>
                      {formatDisplayDate(d.date, locale as AppLocale, { weekday: false })} · {t(`fc.${d.kind}`)}
                      {d.start && d.end ? ` ${d.start}–${d.end}` : ""}
                    </li>
                  ))}
                </ul>
              ) : (
                <button type="button" className="mt-2 min-h-11 text-sm font-semibold text-gold-text" onClick={() => openPaywall("calendar")}>{t("fc.unlock")}</button>
              )}
            </div>
          ) : null}
          {area.id === "health" ? <p className="mt-2 text-xs text-ink-tertiary">{t("fc.healthNote")}</p> : null}
          {!isPro && area.id === "money" ? <p className="mt-3 text-sm"><span className="text-ink-tertiary">{t("fc.remedy")}. </span><L tri={area.remedy} /></p> : null}
          {isPro ? (
            <div className="mt-3 space-y-2 text-sm">
              {area.lines.slice(1).map((line) => <Statement key={line.why} line={line} />)}
              <p><span className="text-ink-tertiary">{t("fc.do")}. </span><L tri={area.doNow} /></p>
              <p><span className="text-ink-tertiary">{t("fc.avoid")}. </span><L tri={area.avoid} /></p>
              <p><span className="text-ink-tertiary">{t("fc.remedy")}. </span><L tri={area.remedy} /></p>
            </div>
          ) : null}
        </section>
      ))}
      <section>
        <h2 className="font-serif text-lg text-ink">{t("fc.months")}</h2>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[28rem] border-separate border-spacing-1 text-center text-[11px]">
            <thead>
              <tr>
                <th />
                {COLS.map((id) => {
                  const area = forecast.areas.find((a) => a.id === id);
                  return <th key={id} className="font-medium text-ink-tertiary">{area ? <L tri={area.title} /> : id}</th>;
                })}
              </tr>
            </thead>
            <tbody>
              {months.map((row) => (
                <tr key={row.from}>
                  <th className="pr-1 text-left font-medium text-ink-secondary">{formatMonthYear(row.from, locale as AppLocale)}</th>
                  {COLS.map((id) => (
                    <td key={id} className={`rounded-md px-1 py-2 ${CELL[row.cells[id]]}`}>{t(`fc.${row.cells[id]}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!isPro ? <p className="mt-2 text-xs text-ink-tertiary">{t("fc.datesPro")}</p> : null}
      </section>
      <div className="flex flex-wrap gap-3 text-sm">
        <Link href="/today" className="font-medium text-gold-text">{t("fc.openToday")}</Link>
        <Link href="/ask" className="font-medium text-gold-text">{t("fc.openAsk")}</Link>
        <Link href="/calendar" className="font-medium text-gold-text">{t("nav.calendar")}</Link>
      </div>
    </div>
  );
}
