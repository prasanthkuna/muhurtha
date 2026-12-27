"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ExplainableKundli } from "@/components/reading/explainable-kundli";
import { ShareCardButton } from "@/components/share/share-button";
import { clip, exactCardChart } from "@/lib/share/builders";
import { shareActionLabel } from "@/lib/share/card-types";
import { EmptyState } from "@/components/ui/empty-state";
import { Surface } from "@/components/ui/surface";
import { useLocale } from "@/context/locale-context";
import { buildChartModelFromBook } from "@/lib/kundli-engine";
import type { Consultation } from "@/lib/consultation";
import type { StoryView } from "@/lib/story";
import type { V7View } from "@/lib/v7";

function chartBook(story: StoryView): Consultation | null {
  const chart = story.chart;
  if (!chart || !Array.isArray(chart.planets) || chart.planets.length < 9) return null;
  return {
    version: "consultation2",
    locale: story.locale === "te" ? "te" : "en",
    lagna: chart.lagna ?? chart.moon,
    moon: chart.moon,
    star: chart.star,
    pada: chart.pada,
    planets: chart.planets,
    chapters: [],
  };
}

function focusReadingPart(id:string) {
  const el=document.getElementById(id);
  if(el){el.scrollIntoView({block:"center",behavior:"auto"});el.setAttribute("tabindex","-1");el.focus({preventScroll:true});}
}
function alertUnavailable(locale:string) {
  return locale==="te"?"ఆ అలర్ట్‌కు సంబంధించిన ఖచ్చితమైన భాగం ఇప్పుడు అందుబాటులో లేదు.":locale==="hi"?"उस अलर्ट का सटीक हिस्सा अभी उपलब्ध नहीं है।":"The exact part referenced by this alert is not available in this reading.";
}
export function StoryYou({ story, v7,focusHouse,focusLens }: { story: StoryView; v7?: V7View | null;focusHouse?:number|null;focusLens?:string|null }) {
  const { t, locale } = useLocale();
  const [chartOpen, setChartOpen] = useState(false);
  const [selectedHouse, setSelectedHouse] = useState<number | null>(1);
  const book = chartBook(story);
  const chartModel = useMemo(() => (book ? buildChartModelFromBook(book, v7, null) : null), [book, v7]);
  const exportChart = story.chart ? exactCardChart(story.chart.lagna, story.chart.planets, story.exact) : undefined;
  const exactHouse=Boolean(focusHouse && story.exact && story.chart?.lagna && chartModel);
  const lensHouse:Record<string,number>={career:10,work:10,money:2,wealth:2,relationship:7,children:5,health:6,family:2,home:4,self:1};
  const lensArea=focusLens?story.you.areas.find(a=>a.id==="y"+lensHouse[focusLens]):undefined;
  const opened=useRef("");
  useEffect(()=>{
    const key=focusHouse?"h"+focusHouse:focusLens||"";
    if(!key||opened.current===key)return;
    if(exactHouse && focusHouse){opened.current=key;setSelectedHouse(focusHouse);setChartOpen(true);}
    else if(!focusHouse && lensArea){opened.current=key;requestAnimationFrame(()=>focusReadingPart("story-area-"+lensArea.id));}
  },[focusHouse,focusLens,exactHouse,lensArea]);
  useEffect(()=>{
    if(chartOpen&&exactHouse){const f=requestAnimationFrame(()=>focusReadingPart("story-chart"));return()=>cancelAnimationFrame(f);}
  },[chartOpen,exactHouse]);

  return (
    <div className="space-y-4 pb-2" data-testid="you-loaded" lang={locale}>
      {((focusHouse&&!exactHouse)||(!focusHouse&&focusLens&&!lensArea))&&<p className="rounded-2xl bg-paper p-3 text-sm text-ink-secondary" data-testid="alert-house-unavailable">{alertUnavailable(locale)}</p>}
      <Surface variant="hero" className="space-y-3" data-testid="you-identity">
        <p className="t-eyebrow">{t("fc.you")}</p>
        <h1 className="t-hero">{story.you.portrait.title}</h1>
        {story.you.portrait.paragraphs.map((p) => (
          <p key={p} className="t-body text-ink-secondary">{p}</p>
        ))}
        <div className="flex justify-end">
          <ShareCardButton
            type="decode"
            source="you"
            label={shareActionLabel("you", locale)}
            build={() => ({
              title: story.you.portrait.title,
              body: clip(story.you.portrait.paragraphs[0], 340),
              approximate: !story.exact,
              glyph: "decode",
            })}
          />
        </div>
      </Surface>

      <section className="space-y-3" data-testid="you-traits">
        {story.you.areas.map((area) => (
          <Surface key={area.id} id={"story-area-"+area.id} className="space-y-2">
            <h2 className="t-h2">{area.title}</h2>
            <p className="t-body text-ink-secondary">{area.text}</p>

          </Surface>
        ))}
      </section>

      {chartModel ? (
        <Surface id="story-chart" className="space-y-3" data-testid="you-chart">
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-between text-left text-sm font-semibold text-gold-text"
            onClick={() => setChartOpen((o) => !o)}
            aria-expanded={chartOpen}
          >
            <span>{chartOpen ? t("fc.hideChart") : t("fc.seeChart")}</span>
          </button>
          {chartOpen ? (
            <ExplainableKundli
              model={chartModel}
              locale={locale}
              selectedHouse={selectedHouse}
              onSelectHouse={setSelectedHouse}
              highlight={null}
              onClearHighlight={() => undefined}
            />
          ) : null}
          {chartOpen && exportChart ? <div className="flex justify-end">
            <ShareCardButton type="decode" source="chart" label={shareActionLabel("chart", locale)} build={() => ({ title: t("fc.seeChart"), chart: exportChart, glyph: "decode" })} />
          </div> : null}
        </Surface>
      ) : null}
    </div>
  );
}

export function StoryPast({ story }: { story: StoryView }) {
  const { t, locale } = useLocale();
  const [selectedPhase, setSelectedPhase] = useState(story.past.phases[0]?.id ?? "");
  const phaseToShare = story.past.phases.find(p => p.id === selectedPhase) ?? story.past.phases[0];
  const selectLabel = locale === "te" ? "పంచుకోవాలనుకున్న దశ" : locale === "hi" ? "शेयर करने का दौर" : "Chapter to share";
  return (
    <div className="space-y-4 pb-4" data-testid="past-loaded" lang={locale}>
      <Surface variant="hero" className="space-y-2">
        <p className="t-eyebrow">{t("nav.past")}</p>
        <h1 className="t-h1">{t("fc.pastTitle")}</h1>
        <p className="t-body text-ink-secondary">{t("fc.storyPastLead")}</p>
        {phaseToShare ? <div className="flex flex-wrap items-end justify-between gap-2 pt-2">
          <label className="min-w-0 flex-1 text-xs text-ink-secondary">{selectLabel}
            <select className="mt-1 block min-h-11 w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink" value={phaseToShare.id} onChange={e=>setSelectedPhase(e.currentTarget.value)}>
              {story.past.phases.map(phase => <option key={phase.id} value={phase.id}>{phase.title}</option>)}
            </select>
          </label>
          <ShareCardButton type="chapter" source="past" label={shareActionLabel("past", locale)}
            build={() => ({
              title: phaseToShare.title, body: clip(phaseToShare.felt, 300),
              subtitle: story.dates_exact ? phaseToShare.years : undefined, approximate: !story.dates_exact, glyph: "chapter",
            })} />
        </div> : null}
      </Surface>
      <section className="space-y-3" aria-label={t("fc.pastTimeline")}>
        {story.past.phases.map((phase) => (
          <Surface key={phase.id} className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="t-h2">{phase.title}</h2>
              <span className="rounded-full bg-sunken px-2.5 py-0.5 text-xs font-medium text-ink-secondary">{phase.years}</span>
            </div>
            <p className="t-meta font-semibold text-gold-text">{t("fc.feltLike")}</p>
            <p className="t-body text-ink">{phase.felt}</p>
            <p className="t-meta font-semibold text-gold-text">{t("fc.leftYou")}</p>
            <p className="t-body text-ink-secondary">{phase.left}</p>

          </Surface>
        ))}
      </section>
      <Link href="/forecast" className="inline-flex min-h-11 items-center justify-center rounded-full bg-gold-button px-5 text-sm font-semibold text-white">
        {t("fc.seeAhead")}
      </Link>
    </div>
  );
}

export function StoryForecast({ story, isPro = false, onUnlock, focusPeriod }: { story: StoryView; isPro?: boolean; onUnlock?: () => void;focusPeriod?:string|null }) {
  const { t, locale } = useLocale();
  useEffect(()=>{
    if(focusPeriod==="next"||focusPeriod==="current"){
      const frame=requestAnimationFrame(()=>focusReadingPart(focusPeriod==="next"?"forecast-next":"forecast-current"));
      return()=>cancelAnimationFrame(frame);
    }
  },[focusPeriod]);
  const unlock = onUnlock ? (
    <button type="button" className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-semibold text-paper" onClick={onUnlock}>
      {t("fc.unlock")}
    </button>
  ) : null;
  return (
    <div className="space-y-4 pb-4" data-testid="forecast-loaded" lang={locale}>
      {focusPeriod&&focusPeriod!=="next"&&focusPeriod!=="current"&&<p className="rounded-2xl bg-paper p-3 text-sm text-ink-secondary" data-testid="alert-period-unavailable">{alertUnavailable(locale)}</p>}
      <Surface id="forecast-current" variant="hero" className="space-y-3">
        <p className="t-eyebrow">{t("fc.whereNow")}</p>
        <h1 className="t-h1">{story.forecast.now.title}</h1>
        {isPro ? <p className="t-meta">{story.forecast.now.months}</p> : unlock}
        <p className="t-body text-ink">{story.forecast.now.text}</p>
        <div id="forecast-next" className="rounded-2xl bg-sunken/70 p-3.5 space-y-1">
          <p className="t-meta font-semibold text-gold-text">{t("ui.nextChapter")}</p>
          <h2 className="t-h2">{story.forecast.next.title}</h2>
          {isPro ? <p className="t-meta">{story.forecast.next.months}</p> : null}
          <p className="t-body text-ink-secondary">{story.forecast.next.text}</p>
        </div>
        <div className="flex justify-end">
          <ShareCardButton type="chapter" source="forecast" label={shareActionLabel("forecast", locale)} build={() => ({
            title: story.forecast.now.title, body: clip(story.forecast.now.text, 200),
            subtitle: isPro && story.dates_exact ? story.forecast.now.months : undefined,
            transition: { title: story.forecast.next.title, body: clip(story.forecast.next.text, 200), period: isPro && story.dates_exact ? story.forecast.next.months : undefined },
            approximate: !story.dates_exact, glyph: "chapter",
          })} />
        </div>
      </Surface>
      <section className="space-y-3">
        <p className="t-eyebrow px-1">{t("fc.thisYear")}</p>
        {story.forecast.areas.map((area) => (
          <Surface key={area.id} className="space-y-2" data-area={area.id}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="t-h2">{area.title}</h2>
              {isPro ? <span className="t-meta">{area.months}</span> : null}
            </div>
            <p className="t-body text-ink">{area.text}</p>
            {isPro ? <p className="t-body text-ink-secondary"><span className="font-semibold text-gold-text">{t("fc.oneAction")}: </span>{area.action}</p> : unlock}
            <p className="t-body text-ink-secondary"><span className="font-semibold text-gold-text">{t("fc.practiceLabel")}: </span>{area.practice}</p>

          </Surface>
        ))}
      </section>
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <Link href="/calendar" className="flex min-h-12 items-center justify-center rounded-2xl bg-paper px-3 py-2.5 text-xs font-semibold text-ink shadow-card ring-1 ring-line">
          {t("fc.pickDates")}
        </Link>
        <Link href="/ask" className="flex min-h-12 items-center justify-center rounded-2xl bg-gold-button px-3 py-2.5 text-xs font-semibold text-white">
          {t("fc.askDecision")}
        </Link>
      </div>
    </div>
  );
}

export function StoryMissing({ title }: { title: string }) {
  const { t } = useLocale();
  return <EmptyState title={title} body={t("fc.unavailable")} />;
}
