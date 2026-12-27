"use client";

import { type ReactNode, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ExplainableKundli } from "@/components/reading/explainable-kundli";
import { cn } from "@/components/ui/cn";
import { Surface } from "@/components/ui/surface";
import { useLocale } from "@/context/locale-context";
import type { Consultation } from "@/lib/consultation";
import { DEEP_COPY, type DeepCard, deepOf, type DeepView } from "@/lib/deep";
import { buildChartModelFromBook } from "@/lib/kundli-engine";
import type { V7View } from "@/lib/v7";

const KEY = "muhurta.deep.version";

/** Owner trial: switch between the current reading and the new one on You, Past and Forecast. */
export function DeepSwitch({ v7, screen, children, isPro = false, onUnlock }: { v7?: V7View | null; screen: "you" | "past" | "future"; children: ReactNode; isPro?: boolean; onUnlock?: () => void }) {
  const { locale } = useLocale();
  const deep = deepOf(v7?.deep, locale);
  const [show, setShow] = useState<"new" | "current">("new");
  useEffect(() => {
    try { if (window.localStorage.getItem(KEY) === "current") setShow("current"); } catch { /* storage unavailable */ }
  }, []);
  if (!deep) return <>{children}</>;
  const copy = DEEP_COPY[deep.locale];
  const pick = (v: "new" | "current") => {
    setShow(v);
    try { window.localStorage.setItem(KEY, v); } catch { /* storage unavailable */ }
  };
  return (
    <div className="space-y-3">
      <div role="group" aria-label={copy.label} data-testid="deep-switch" className="inline-flex rounded-full border border-line bg-sunken p-0.5 text-xs font-medium">
        {(["new", "current"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={show === v} onClick={() => pick(v)}
            className={cn("min-h-9 rounded-full px-4 py-1 transition-colors", show === v ? "bg-paper text-ink shadow-xs" : "text-ink-secondary hover:text-ink")}>
            {v === "new" ? copy.next : copy.current}
          </button>
        ))}
      </div>
      {show === "current" ? children
        : screen === "you" ? <DeepYou deep={deep} v7={v7} />
        : screen === "past" ? <DeepPast deep={deep} />
        : <DeepFuture deep={deep} isPro={isPro} onUnlock={onUnlock} />}
    </div>
  );
}

function Card({ card, copy, hero = false, showWhen = true, showAdvice = true, label = true }: { card: DeepCard; copy: (typeof DEEP_COPY)["en"]; hero?: boolean; showWhen?: boolean; showAdvice?: boolean; label?: boolean }) {
  return (
    <Surface variant={hero ? "hero" : undefined} className="space-y-2" data-area={card.category}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {label ? <p className="t-eyebrow">{copy.cat[card.category]}</p> : <span />}
        {showWhen && card.when ? <span className="rounded-full bg-sunken px-2.5 py-0.5 text-xs font-medium text-ink-secondary">{card.when}</span> : null}
      </div>
      {hero ? <h1 className="t-hero">{card.title}</h1> : <h2 className="t-h2">{card.title}</h2>}
      {card.body.map((p, i) => <p key={i} className="t-body text-ink">{p}</p>)}
      {showAdvice && card.advice ? <p className="t-body text-ink-secondary"><span className="font-semibold text-gold-text">{copy.advice}: </span>{card.advice}</p> : null}
      {card.remedy ? <p className="t-body text-ink-secondary"><span className="font-semibold text-gold-text">{copy.remedy}: </span>{card.remedy}</p> : null}
    </Surface>
  );
}

function DeepYou({ deep, v7 }: { deep: DeepView; v7?: V7View | null }) {
  const { t, locale } = useLocale();
  const copy = DEEP_COPY[deep.locale];
  const [open, setOpen] = useState(false);
  const [house, setHouse] = useState<number | null>(1);
  const chart = deep.chart;
  const model = useMemo(() => {
    if (!chart || !Array.isArray(chart.planets) || chart.planets.length < 9) return null;
    const book: Consultation = { version: "consultation2", locale: deep.locale === "te" ? "te" : "en", lagna: chart.lagna ?? chart.moon, moon: chart.moon, star: chart.star, pada: chart.pada, planets: chart.planets, chapters: [] };
    return buildChartModelFromBook(book, v7, null);
  }, [chart, deep.locale, v7]);
  const [first, ...rest] = deep.you;
  return (
    <div className="space-y-4 pb-2" data-testid="you-loaded" lang={locale}>
      <Card card={first} copy={copy} hero label={false} />
      <section className="space-y-3" data-testid="you-traits">
        {rest.map((c) => <Card key={c.id} card={c} copy={copy} />)}
      </section>
      {model ? (
        <Surface className="space-y-3" data-testid="you-chart">
          <button type="button" className="flex min-h-11 w-full items-center justify-between text-left text-sm font-semibold text-gold-text" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            <span>{open ? t("fc.hideChart") : t("fc.seeChart")}</span>
          </button>
          {open ? <ExplainableKundli model={model} locale={locale} selectedHouse={house} onSelectHouse={setHouse} highlight={null} onClearHighlight={() => undefined} /> : null}
        </Surface>
      ) : null}
    </div>
  );
}

function DeepPast({ deep }: { deep: DeepView }) {
  const { t, locale } = useLocale();
  const copy = DEEP_COPY[deep.locale];
  return (
    <div className="space-y-4 pb-4" data-testid="past-loaded" lang={locale}>
      <Surface variant="hero" className="space-y-2">
        <p className="t-eyebrow">{t("nav.past")}</p>
        <h1 className="t-h1">{t("fc.pastTitle")}</h1>
        <p className="t-body text-ink-secondary">{copy.pastLead}</p>
        {deep.dates !== "month" ? <p className="t-meta">{copy.broad}</p> : null}
      </Surface>
      <section className="space-y-3" aria-label={t("fc.pastTimeline")}>
        {deep.past.map((c) => <Card key={c.id} card={c} copy={copy} />)}
      </section>
      <Link href="/forecast" className="inline-flex min-h-11 items-center justify-center rounded-full bg-gold-button px-5 text-sm font-semibold text-white">{t("fc.seeAhead")}</Link>
    </div>
  );
}

function DeepFuture({ deep, isPro, onUnlock }: { deep: DeepView; isPro: boolean; onUnlock?: () => void }) {
  const { t, locale } = useLocale();
  const copy = DEEP_COPY[deep.locale];
  const groups = [
    { key: "month", title: copy.month, cards: deep.future.filter((c) => c.horizon === "month") },
    { key: "year", title: copy.year, cards: deep.future.filter((c) => c.horizon === "year") },
    { key: "chapter", title: copy.chapter, cards: deep.future.filter((c) => c.horizon === "chapter") },
    { key: "calendar", title: copy.calendar, cards: deep.calendar ?? [] },
  ].filter((g) => g.cards.length);
  return (
    <div className="space-y-4 pb-4" data-testid="forecast-loaded" lang={locale}>
      {deep.dates !== "month" ? <p className="t-meta px-1">{copy.broad}</p> : null}
      {!isPro && onUnlock ? (
        <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-semibold text-paper" onClick={onUnlock}>{t("fc.unlock")}</button>
      ) : null}
      {groups.map((g) => (
        <section key={g.key} className="space-y-3" data-horizon={g.key}>
          <h2 className="t-h1 px-1">{g.title}</h2>
          {g.cards.map((c) => <Card key={c.id} card={c} copy={copy} showWhen={isPro} showAdvice={isPro} />)}
        </section>
      ))}
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <Link href="/calendar" className="flex min-h-12 items-center justify-center rounded-2xl bg-paper px-3 py-2.5 text-xs font-semibold text-ink shadow-card ring-1 ring-line">{t("fc.pickDates")}</Link>
        <Link href="/ask" className="flex min-h-12 items-center justify-center rounded-2xl bg-gold-button px-3 py-2.5 text-xs font-semibold text-white">{t("fc.askDecision")}</Link>
      </div>
    </div>
  );
}
