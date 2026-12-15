"use client";

import { ShareUnit } from "@/components/share/share-unit";
import { readingForDate, v7AddDays, type V7View } from "@/lib/v7";
import { DayFactors } from "./screens-pro";

export function TodayV7({ v, date, isToday, onTomorrow }: {
  v: V7View; date: string; isToday: boolean; onTomorrow: () => void;
}) {
  const entry = readingForDate(v, date);
  if (!entry) return null;
  const te = v.locale === "te", hi = v.locale === "hi";
  return (
    <ShareUnit source="today" title={entry.title} line={entry.text}>
      <article className="reading-day" lang={v.locale} data-testid="v7-today">
        <h1 className="pr-9">{entry.title}</h1>
        <p>{entry.text}</p>
        {entry.tip && entry.tip !== entry.text ? (
          <p className="border-l-2 border-gold-accent pl-3 text-ink-secondary">{entry.tip}</p>
        ) : null}
        <DayFactors v={v} date={date} />
        {isToday && readingForDate(v, v7AddDays(date,1)) ? (
          <button type="button" className="reading-link" onClick={onTomorrow}>
            {te ? "రేపటి ఫలితం" : hi ? "कल का दिन" : "Tomorrow"} →
          </button>
        ) : null}
      </article>
    </ShareUnit>
  );
}
