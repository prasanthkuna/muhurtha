"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "@/components/celestial/muh-icon";
import { useLocale } from "@/context/locale-context";
import { cn } from "@/components/ui/cn";
import type { V7View } from "@/lib/v7";
import { IconMedallion } from "./icons";
import { useV7Label, v7Tile } from "./why";
import { Dot } from "@/components/celestial/marks";
import { CalendarPro, DayFactors } from "./screens-pro";

const WEEK = { en: ["M", "T", "W", "T", "F", "S", "S"], te: ["సో", "మం", "బు", "గు", "శు", "శ", "ఆ"] };

export function CalendarV7({ v, today }: { v: V7View; today: string }) {
  const { locale } = useLocale();
  const label = useV7Label();
  // Earlier editions sampled the two calendars at different times.
  const cal = useMemo(() => {
    const stored = v.calendar!;
    if (v.calendar_pro?.locale !== locale) return stored;
    const factors = new Map(v.calendar_pro.days.map(d => [d.date, d]));
    return { ...stored, days: stored.days.map(day => {
      const same = factors.get(day.date);
      return same ? { ...day, house: same.h, from_moon: same.from_moon } : day;
    }) };
  }, [v.calendar, v.calendar_pro, locale]);
  const months = useMemo(() => [...new Set(cal.days.map((d) => d.date.slice(0, 7)))], [cal]);
  const [mi, setMi] = useState(() => Math.max(0, months.indexOf(today.slice(0, 7))));
  const [picked, setPicked] = useState<string>(today);
  const ym = months[mi] ?? months[0];
  const days = cal.days.filter((d) => d.date.startsWith(ym));
  const lead = (new Date(`${ym}-01T12:00:00Z`).getUTCDay() + 6) % 7;
  const pd = days.find(d => d.date === picked) ?? days.find(d => d.date === today) ?? days[0];
  const pp = pd && cal.purposes[String(pd.house)];
  const pickMonth = (index: number) => {
    setMi(index);
    setPicked(months[index] === today.slice(0,7) ? today : months[index] + "-01");
  };
  const dayLabel = (date: string) => new Date(date + "T12:00:00Z").toLocaleDateString(locale === "te" ? "te-IN" : locale === "hi" ? "hi-IN" : "en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const monthName = new Date(`${ym}-01T12:00:00Z`).toLocaleDateString(locale === "te" ? "te-IN" : "en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const proDay = (date: string) => v.calendar_pro?.days.find((x) => x.date === date);
  return (
    <>
      <div className="space-y-3" data-testid="v7-calendar">
        <div className="flex items-center justify-between">
          <button type="button" aria-label={locale === "te" ? "గత నెల" : "Previous month"} disabled={mi === 0} onClick={() => pickMonth(mi - 1)} className="rounded-full p-2 text-ink-secondary disabled:opacity-30"><ChevronLeft className="h-5 w-5" /></button>
          <p className="font-serif text-lg text-ink">{monthName}</p>
          <button type="button" aria-label={locale === "te" ? "వచ్చే నెల" : "Next month"} disabled={mi >= months.length - 1} onClick={() => pickMonth(mi + 1)} className="rounded-full p-2 text-ink-secondary disabled:opacity-30"><ChevronRight className="h-5 w-5" /></button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEK[locale === "te" ? "te" : "en"].map((w, i) => <span key={i} className="text-[11px] font-semibold text-ink-tertiary">{w}</span>)}
          {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
          {days.map((d) => (
            <button
              key={d.date}
              type="button"
              onClick={() => setPicked(d.date)}
              aria-label={dayLabel(d.date)} aria-pressed={pd?.date === d.date} aria-current={d.date === today ? "date" : undefined}
              data-testid={`v7-cal-${d.date}`}
              className={cn(
                "flex aspect-square flex-col items-center justify-center rounded-xl border text-[13px]",
                d.date === pd?.date ? "border-ink bg-ink text-paper" : d.date === today ? "border-gold-accent bg-gold-wash/40 text-ink" : "border-line bg-paper text-ink",
                d.date < today && d.date !== pd?.date ? "opacity-50" : "",
              )}
            >
              <span className="leading-none">{Number(d.date.slice(8))}</span>
              <span className="mt-1 flex h-1.5 items-center gap-1" data-testid="v7-cal-mark">{(() => { const m = proDay(d.date); return <>{m?.best ? <Dot tone="gold" className={d.date === pd?.date ? "bg-paper" : ""} /> : null}{m?.on ? <Dot tone="hollow" className={d.date === pd?.date ? "border-paper" : ""} /> : null}</>; })()}</span>
            </button>
          ))}
        </div>
        {pd && pp ? (
          <section className={v7Tile} data-testid="v7-cal-detail" aria-live="polite">
            <p className={label}>{dayLabel(pd.date)}</p>
            <h2 className="mt-2 flex items-center gap-2 font-serif text-xl">
              <IconMedallion kind="purpose" id={pd.house} size="xs" />{pp.label}
            </h2>
            <DayFactors key={pd.date} v={v} date={pd.date} />
            <Link className="reading-link" href={"/timing?date=" + pd.date}>
              {locale === "te" ? "ఈ తేదీకి ముహూర్తం చూడండి" : locale === "hi" ? "इस दिन का मुहूर्त देखें" : "Check a muhurtha for this date"} →
            </Link>
          </section>
        ) : null}
        {v.calendar_pro?.days.some(day => day.date.startsWith(ym)) ? (
          <div className="flex flex-wrap gap-3 text-[13px] text-ink-secondary" data-testid="v7-cal-legend">
            <span className="inline-flex items-center gap-1"><Dot tone="gold" />
              {locale === "te" ? "తారాబలం, చంద్రబలం రెండూ ఉన్నాయి" : locale === "hi" ? "तारा और चंद्र बल" : "Both star and Moon favour the day"}
            </span>
            <span className="inline-flex items-center gap-1"><Dot tone="hollow" />
              {locale === "te" ? "ప్రస్తుత అంతర్దశకు సంబంధించిన అంశం" : locale === "hi" ? "वर्तमान अंतर्दशा से संबंध" : "Linked to your current subperiod"}
            </span>
          </div>
        ) : null}
        <CalendarPro v={v} month={ym} />
      </div>
    </>
  );
}
