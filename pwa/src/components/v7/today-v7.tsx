"use client";

import { v7DayFor, type V7View } from "@/lib/v7";
import { useV7Copy, useV7Label, v7Tile, WhyChip, WhyProvider } from "./why";

const addDays = (d: string, n: number) => {
  const t = new Date(`${d}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};

/**
 * MUH-16 v7 Today (owner only): the day's purpose from where the Moon sits for this chart,
 * the chart-grounded line for that purpose, two do's, one skip, the life-stretch action and tomorrow's teaser.
 * No model call per day: everything comes from the saved v7 library + calendar.
 */
export function TodayV7({ v, date, isToday }: { v: V7View; date: string; isToday: boolean }) {
  const c = useV7Copy();
  const label = useV7Label();
  const day = v7DayFor(v, date);
  if (!day || !v.today) return null;
  const entry = v.today.days.find((x) => x.house === day.house);
  const p = v.calendar?.purposes[String(day.house)];
  const nx = v7DayFor(v, addDays(date, 1));
  const nEntry = nx ? v.today.days.find((x) => x.house === nx.house) : null;
  const np = nx ? v.calendar?.purposes[String(nx.house)] : null;
  if (!entry) return null;
  return (
    <WhyProvider>
      <section className="relative overflow-hidden rounded-2xl border border-gold-accent/35 bg-gradient-to-br from-paper via-paper to-gold-wash/30 px-5 py-5" data-testid="v7-today">
        <p className={label}>{p ? `${p.icon} ${p.label}` : c("today")}</p>
        <h1 className="mt-1 font-serif text-[24px] leading-tight text-ink">{entry.title}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">{entry.text} <WhyChip why={entry.why} /></p>
        <div className="mt-4 space-y-1.5">
          {entry.do.map((d, i) => (
            <p key={i} className="flex gap-2 text-[15px] text-ink"><span className="font-semibold text-gold-text">✓</span>{d}</p>
          ))}
          <p className="flex gap-2 text-[15px] text-ink-secondary"><span className="font-semibold text-warning-ink">✕</span>{entry.avoid}</p>
        </div>
      </section>
      {isToday ? (
        <section className={v7Tile} data-testid="v7-today-period">
          <p className={label}>{c("period")}</p>
          <p className="mt-1 text-[15px] leading-relaxed text-ink">{v.today.period.text} <WhyChip why={v.today.period.why} /></p>
        </section>
      ) : null}
      {nEntry && np ? (
        <section className="rounded-2xl border border-dashed border-line bg-paper px-4 py-3" data-testid="v7-today-next">
          <p className="text-[12px] font-semibold text-ink-tertiary">{c("tomorrow")} · {np.icon} {np.label}</p>
          <p className="mt-0.5 text-[15px] font-medium text-ink">{nEntry.title}</p>
        </section>
      ) : null}
    </WhyProvider>
  );
}
