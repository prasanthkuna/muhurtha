"use client";

import { useState } from "react";
import { useLocale } from "@/context/locale-context";
import type { DayPanchang } from "@/lib/today-types";

/** One sentence and the day's named times. Planets, stars and the clock only. */
export function DaySheet({ panchang, best }: { panchang: DayPanchang | null | undefined; best?: { start: string; end: string } | null }) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  if (!panchang) return null;
  const line = panchang.chandraGrade === "hard" ? t("day.restDay") : panchang.chandraGrade === "good" ? t("day.goodDay") : t("day.finishDay");
  const skip = [panchang.rahu ? `${t("day.skip")} ${panchang.rahu.start}–${panchang.rahu.end}` : "", ...panchang.durmuhurta.map((d) => `${d.start}–${d.end}`)].filter(Boolean);
  return (
    <section className="rounded-[1.25rem] border border-line bg-paper shadow-card p-4" data-testid="day-sheet">
      <p className="font-serif text-lg leading-snug text-ink">{line}</p>
      {best ? <p className="mt-1 text-sm text-ink-secondary">{t("day.best")}: {best.start}–{best.end}</p> : null}
      <button type="button" className="mt-2 min-h-11 text-sm font-medium text-gold-text" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        {t("day.sheet")}
      </button>
      {open ? (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <Dt k={t("day.sunrise")} v={panchang.sunrise} />
          <Dt k={t("day.sunset")} v={panchang.sunset} />
          <Dt k={t("fc.star")} v={panchang.nakshatra} />
          <Dt k={t("day.tithi")} v={panchang.tithi} />
          <Dt k={t("day.best")} v={`${panchang.abhijit.start}–${panchang.abhijit.end}${panchang.abhijitWeak ? " ·" : ""}`} />
          {skip.length ? <Dt k={t("day.skip")} v={skip.join(" · ")} /> : null}
        </dl>
      ) : null}
    </section>
  );
}

function Dt({ k, v }: { k: string; v: string }) {
  return (
    <>
      <dt className="text-ink-tertiary">{k}</dt>
      <dd className="text-ink">{v}</dd>
    </>
  );
}
