"use client";

import { ShareUnit } from "@/components/share/share-unit";
import { Dot } from "@/components/celestial/marks";
import { SignMedallion } from "@/components/celestial/sign-medallion";
import { formatWindowRange } from "@/lib/format-time";
import { v7AddDays, v7CardFor, v7DayFor, v7LuckyDay, v7WeekLine, type V7View } from "@/lib/v7";
import type { V7Sign } from "./decode-v7";
import { IconMedallion } from "./icons";
import { TodayPro } from "./screens-pro";
import { useV7Copy, useV7Label, v7Tile, WhyChip, WhyProvider } from "./why";

type Win = { start: string; end: string } | null | undefined;

/**
 * MUH-16 v7.1 Today (owner allowlist): one useful card.
 * sign + date + tone → the day's area, line, two do's, one skip → best and slow times → this week → lucky-day badge → tomorrow.
 * Everything comes from the saved v7 library + calendar (no model call per day); the A/B card keeps two days on the same area different.
 */
export function TodayV7({ v, date, isToday, dateLabel, sign, tone, best, slow, onTomorrow }: {
  v: V7View; date: string; isToday: boolean; dateLabel?: string; sign?: V7Sign; tone?: string; best?: Win; slow?: Win; onTomorrow?: () => void;
}) {
  const c = useV7Copy();
  const label = useV7Label();
  const day = v7DayFor(v, date);
  const entry = v7CardFor(v, date);
  if (!day || !entry) return null;
  const p = v.calendar?.purposes[String(day.house)];
  const nDate = v7AddDays(date, 1);
  const nx = v7DayFor(v, nDate);
  const nEntry = v7CardFor(v, nDate);
  const np = nx ? v.calendar?.purposes[String(nx.house)] : null;
  const week = v7WeekLine(v, date);
  const lucky = v7LuckyDay(v, date);
  return (
    <WhyProvider>
      <TodayPro v={v} date={date} />
      <ShareUnit source="today" line={entry.text || entry.title}>
      <section className="relative overflow-hidden rounded-2xl border border-gold-accent/35 bg-gradient-to-br from-paper via-paper to-gold-wash/30 px-5 py-5" data-testid="v7-today">
        <div className="flex items-center gap-3 pr-9">
          {sign?.moonSignKey || sign?.moonSymbol ? <SignMedallion signKey={sign.moonSignKey} symbol={sign.moonSymbol} size="sm" scintillate={false} /> : null}
          <div className="min-w-0 flex-1">
            {dateLabel ? <p className="text-[13px] font-semibold text-ink">{dateLabel}</p> : null}
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
              {tone ? <span className="rounded-full border border-line bg-paper px-2 py-0.5 text-[12px] font-semibold text-ink-secondary" data-testid="v7-today-tone">{tone}</span> : null}
              {lucky ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-gold-accent/15 px-2 py-0.5 text-[12px] font-semibold text-gold-text" data-testid="v7-today-lucky">
                  <Dot tone="gold" />{c("luckyDay")}
                </span>
              ) : null}
            </div>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-2">
          <IconMedallion kind="purpose" id={day.house} size="sm" active />
          <p className={label}>{p?.label ?? c("today")}</p>
        </div>
        <h1 className="mt-2 font-serif text-[24px] leading-tight text-ink">{entry.title}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">{entry.text} <WhyChip why={entry.why} /></p>
        <div className="mt-4 space-y-1.5">
          {entry.do.map((d, i) => (
            <p key={i} className="flex gap-2 text-[15px] text-ink"><span className="mt-[3px] w-10 shrink-0 text-[12px] font-semibold uppercase tracking-wide text-gold-text">{c("todayDo")}</span>{d}</p>
          ))}
          <p className="flex gap-2 text-[15px] text-ink-secondary"><span className="mt-[3px] w-10 shrink-0 text-[12px] font-semibold uppercase tracking-wide text-warning-ink">{c("todayAvoid")}</span>{entry.avoid}</p>
        </div>
        {best || slow ? (
          <div className="mt-4 grid grid-cols-2 gap-2" data-testid="v7-today-when">
            {best ? (
              <div className="rounded-xl border border-gold-accent/40 bg-paper px-3 py-2">
                <p className="text-[12px] font-semibold text-gold-text">{c("bestTime")}</p>
                <p className="mt-0.5 text-[14px] font-semibold text-ink">{formatWindowRange(best.start, best.end)}</p>
              </div>
            ) : <div />}
            {slow ? (
              <div className="rounded-xl border border-line bg-paper px-3 py-2">
                <p className="text-[12px] font-semibold text-ink-tertiary">{c("slowTime")}</p>
                <p className="mt-0.5 text-[14px] font-semibold text-ink">{formatWindowRange(slow.start, slow.end)}</p>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>
      </ShareUnit>
      {isToday && week ? (
        <section className={v7Tile} data-testid="v7-today-week">
          <div className="flex items-center justify-between gap-2">
            <p className={label}>{c("thisWeek")}</p>
            <WhyChip why={week.why} />
          </div>
          <p className="mt-1 text-[15px] leading-relaxed text-ink">{week.text}</p>
        </section>
      ) : null}
      {nEntry && nx && np ? (
        <button type="button" onClick={onTomorrow} className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-line bg-paper px-4 py-3 text-left" data-testid="v7-today-next">
          <IconMedallion kind="purpose" id={nx.house} size="sm" />
          <span className="min-w-0">
            <span className="block text-[12px] font-semibold text-ink-tertiary">{c("tomorrow")} · {np.label}</span>
            <span className="block text-[15px] font-medium text-ink">{nEntry.title}</span>
          </span>
        </button>
      ) : null}
    </WhyProvider>
  );
}
