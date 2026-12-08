"use client";

import { ShareUnit } from "@/components/share/share-unit";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "@/components/celestial/muh-icon";
import { useLocale } from "@/context/locale-context";
import { cn } from "@/components/ui/cn";
import { v7CardFor, type V7View } from "@/lib/v7";
import { IconMedallion } from "./icons";
import { useV7Copy, useV7Label, v7Tile, WhyChip, WhyProvider } from "./why";
import { Dot } from "@/components/celestial/marks";
import { CalendarPro } from "./screens-pro";

const WEEK = { en: ["M", "T", "W", "T", "F", "S", "S"], te: ["సో", "మం", "బు", "గు", "శు", "శ", "ఆ"] };

/**
 * MUH-16 v7 Calendar (owner only): each day shows what it is good for (an icon from where the Moon sits
 * for this chart) instead of a colour verdict; a line per month; tapping a day shows its purpose and line.
 */
export function CalendarV7({ v, today }: { v: V7View; today: string }) {
  const { locale } = useLocale();
  const c = useV7Copy();
  const label = useV7Label();
  const cal = v.calendar!;
  const months = useMemo(() => [...new Set(cal.days.map((d) => d.date.slice(0, 7)))], [cal]);
  const [mi, setMi] = useState(() => Math.max(0, months.indexOf(today.slice(0, 7))));
  const [picked, setPicked] = useState<string>(today);
  const ym = months[mi] ?? months[0];
  const days = cal.days.filter((d) => d.date.startsWith(ym));
  const lead = (new Date(`${ym}-01T12:00:00Z`).getUTCDay() + 6) % 7;
  const pd = cal.days.find((d) => d.date === picked) ?? days[0];
  const entry = pd ? v7CardFor(v, pd.date) : null;
  const pp = pd ? cal.purposes[String(pd.house)] : null;
  const mo = cal.months.find((m) => m.key === ym);
  const line = mo?.runs ? "" : mo?.text;
  const runs = mo?.runs ?? [];
  const monthName = new Date(`${ym}-01T12:00:00Z`).toLocaleDateString(locale === "te" ? "te-IN" : "en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const proDay = (date: string) => v.calendar_pro?.days.find((x) => x.date === date);
  const used = [...new Set(days.map((d) => d.house))].sort((a, b) => a - b);
  return (
    <WhyProvider>
      <div className="space-y-3" data-testid="v7-calendar">
        <div className="flex items-center justify-between">
          <button type="button" aria-label="previous month" disabled={mi === 0} onClick={() => setMi(mi - 1)} className="rounded-full p-2 text-ink-secondary disabled:opacity-30"><ChevronLeft className="h-5 w-5" /></button>
          <p className="font-serif text-lg text-ink">{monthName}</p>
          <button type="button" aria-label="next month" disabled={mi >= months.length - 1} onClick={() => setMi(mi + 1)} className="rounded-full p-2 text-ink-secondary disabled:opacity-30"><ChevronRight className="h-5 w-5" /></button>
        </div>
        {runs.length ? (
          <section className={v7Tile} data-testid="v7-month-line">
            <p className={label}>{c("month")}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {runs.map((r, i) => (
                <span key={i} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1 text-[13px] text-ink" data-testid="v7-month-chip">
                  <span className="font-semibold">{cal.purposes[String(r.house)]?.label}</span>
                  <span className="text-ink-tertiary">{r.to > r.from ? `${r.from}–${r.to}` : r.from}</span>
                </span>
              ))}
            </div>
          </section>
        ) : null}
        {line ? (
          <ShareUnit source="calendar" line={line}>
          <section className={v7Tile} data-testid="v7-month-line">
            <p className={`${label} pr-9`}>{c("month")}</p>
            <p className="mt-1 text-[15px] leading-relaxed text-ink">{line}</p>
          </section>
          </ShareUnit>
        ) : null}
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEK[locale === "te" ? "te" : "en"].map((w, i) => <span key={i} className="text-[11px] font-semibold text-ink-tertiary">{w}</span>)}
          {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
          {days.map((d) => (
            <button
              key={d.date}
              type="button"
              onClick={() => setPicked(d.date)}
              data-testid={`v7-cal-${d.date}`}
              className={cn(
                "flex aspect-square flex-col items-center justify-center rounded-xl border text-[13px]",
                d.date === picked ? "border-ink bg-ink text-paper" : d.date === today ? "border-gold-accent bg-gold-wash/40 text-ink" : "border-line bg-paper text-ink",
                d.date < today && d.date !== picked ? "opacity-50" : "",
              )}
            >
              <span className="leading-none">{Number(d.date.slice(8))}</span>
              <span className="mt-1 flex h-1.5 items-center gap-1" data-testid="v7-cal-mark">{(() => { const m = proDay(d.date); return <>{m?.best ? <Dot tone="gold" className={d.date === picked ? "bg-paper" : ""} /> : null}{m?.on ? <Dot tone="hollow" className={d.date === picked ? "border-paper" : ""} /> : null}</>; })()}</span>
            </button>
          ))}
        </div>
        {pd && pp ? (
          <ShareUnit source="calendar" line={entry?.text || entry?.title || ""}>
          <section className={v7Tile} data-testid="v7-cal-detail">
            <p className={`${label} flex items-center gap-2 pr-9`}><IconMedallion kind="purpose" id={pd.house} size="xs" />{pp.label}</p>
            {entry ? (
              <>
                <p className="mt-1 text-[16px] font-semibold text-ink">{entry.title}</p>
                <p className="mt-1 text-[15px] leading-relaxed text-ink-secondary">{entry.text} <WhyChip why={entry.why} /></p>
              </>
            ) : null}
          </section>
          </ShareUnit>
        ) : null}
        <details className="rounded-2xl border border-line bg-paper px-4 py-2 text-xs text-ink-secondary" data-testid="v7-cal-legend">
          <summary className="cursor-pointer py-1 font-semibold text-ink-tertiary">{c("legend")}</summary>
          <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1">
            {used.map((h) => <span key={h}>{cal.purposes[String(h)]?.label}</span>)}
          </div>
        </details>
        <CalendarPro v={v} month={ym} />
      </div>
    </WhyProvider>
  );
}
