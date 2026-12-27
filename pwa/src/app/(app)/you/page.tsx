"use client";

import { Fragment, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LoadingState } from "@/components/editorial/loading-state";
import { L } from "@/components/forecast/bits";
import { useForecast } from "@/components/forecast/use-forecast";
import { ExplainableKundli } from "@/components/reading/explainable-kundli";
import { ReadingCard } from "@/components/reading/reading-card";
import type { Highlight } from "@/components/reading/rashi-chart";
import { YogaList } from "@/components/reading/yoga-list";
import { ShareCardButton } from "@/components/share/share-button";
import { clip, exactCardChart } from "@/lib/share/builders";
import { shareActionLabel } from "@/lib/share/card-types";
import { pick } from "@/lib/forecast-types";
import { fetchBirthContext } from "@/lib/cal-cache";
import { CertaintyPill } from "@/components/ui/pill";
import { EmptyState } from "@/components/ui/empty-state";
import { Surface } from "@/components/ui/surface";
import { IconMedallion } from "@/components/v7/icons";
import { GrahasSection } from "@/components/you/grahas-section";
import { SadeSatiCard } from "@/components/you/sade-sati-card";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { edition, isCardBook, type Chip } from "@/lib/consultation";
import { buildChartModelFromBook, extractChartModel, type ChartPlanet } from "@/lib/kundli-engine";
import { isChildStage } from "@/lib/life-stage";
import { currentPeriod, v7User } from "@/lib/v7";
import { DeepSwitch } from "@/components/story/deep-screens";
import { storyOf } from "@/lib/story";
import { StoryYou } from "@/components/story/story-screens";
import { NOTIFICATION_UUID } from "@/lib/notification-routing";

type Lang = "en" | "te" | "hi";

const ADULT_ONLY_DOMAINS = new Set(["career", "money", "business", "relationship"]);

const COPY: Record<
  Lang,
  {
    chartEyebrow: string;
    chartTitle: string;
    chartHint: string;
    traitsEyebrow: string;
    traitsTitle: string;
    traitsSubtitle: string;
    whyFits: string;
    sidesTitle: string;
    outer: string;
    inner: string;
    core: string;
    gift: string;
    trap: string;
    fix: string;
    shareChartQuote: string;
    shareTraitsQuote: string;
  }
> = {
  en: {
    chartEyebrow: "Birth chart",
    chartTitle: "Your Kundli",
    chartHint: "Tap any house or planet to see how it works in your chart.",
    traitsEyebrow: "Full chart reading",
    traitsTitle: "Your traits across life",
    traitsSubtitle: "Category-wise patterns read straight from your birth chart.",
    whyFits: "Why this fits",
    sidesTitle: "Three layers of you",
    outer: "How people see you",
    inner: "How you feel inside",
    core: "What actually drives you",
    gift: "Your natural gift",
    trap: "Watch-out pattern",
    fix: "What balances it",
    shareChartQuote: "Explored how every house and planet actually works in my birth chart.",
    shareTraitsQuote: "Read my category-wise Vedic chart traits on Muhūrta.",
  },
  te: {
    chartEyebrow: "జన్మ చక్రం",
    chartTitle: "మీ జాతక చక్రం",
    chartHint: "ఏ భావం లేదా గ్రహాన్నైనా తాకి, అది మీ జాతకంలో ఎలా పనిచేస్తుందో చూడండి.",
    traitsEyebrow: "పూర్తి జాతక విశ్లేషణ",
    traitsTitle: "జీవిత విభాగాల వారీగా మీ లక్షణాలు",
    traitsSubtitle: "మీ జన్మ జాతకం ఆధారంగా ప్రతి రంగంలో మీ సహజ బలాలు, జాగ్రత్తలు.",
    whyFits: "ఇలా ఎందుకు?",
    sidesTitle: "మీలోని మూడు కోణాలు",
    outer: "బయటికి కనిపించే మీరు",
    inner: "లోపల మీ ఆలోచన",
    core: "మిమ్మల్ని నడిపించే శక్తి",
    gift: "మీ సహజ బలం",
    trap: "జాగ్రత్త పడాల్సిన అంశం",
    fix: "సమతుల్యతకు మార్గం",
    shareChartQuote: "నా జన్మ జాతకంలో ప్రతి భావం, గ్రహం ఎలా పనిచేస్తుందో చూశాను.",
    shareTraitsQuote: "ముహూర్తలో నా పూర్తి జాతక లక్షణాలను విభాగాల వారీగా చదివాను.",
  },
  hi: {
    chartEyebrow: "जन्म कुंडली",
    chartTitle: "आपकी जन्म कुंडली",
    chartHint: "किसी भी भाव या ग्रह पर टैप करके देखें कि वह आपकी कुंडली में कैसे काम करता है।",
    traitsEyebrow: "पूर्ण कुंडली विश्लेषण",
    traitsTitle: "जीवन के क्षेत्रों में आपके गुण",
    traitsSubtitle: "आपकी जन्म कुंडली से हर क्षेत्र के पैटर्न, ताकत और ध्यान रखने योग्य बातें।",
    whyFits: "ऐसा क्यों?",
    sidesTitle: "आपके तीन पहलू",
    outer: "दुनिया आपको कैसे देखती है",
    inner: "भीतर से आप कैसे हैं",
    core: "आपको क्या आगे बढ़ाता है",
    gift: "आपकी स्वाभाविक ताकत",
    trap: "ध्यान रखने का पैटर्न",
    fix: "संतुलन का उपाय",
    shareChartQuote: "अपनी जन्म कुंडली में हर भाव और ग्रह का पैटर्न समझा।",
    shareTraitsQuote: "मुहूर्त पर अपनी कुंडली के हर क्षेत्र के गुण पढ़े।",
  },
};

function scrollToId(id: string) {
  if (typeof window === "undefined") return;
  const el = document.getElementById(id);
  if (!el) return;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  el.focus({ preventScroll: true });
}

function YouInner() {
  const { t, locale } = useLocale();
  const lang: Lang = locale === "te" || locale === "hi" ? locale : "en";
  const copy = COPY[lang];

  const { views, pack, refresh, userId, activeLifeStage, activeChartProfileId } = useAppData();
  const { forecast, error, loading } = useForecast();
  const q=useSearchParams();
  const isAlert=q.get("src")?.startsWith("push_");
  const rawHouse=q.get("house");
  const focusHouse=isAlert && rawHouse && /^(?:[1-9]|1[0-2])$/.test(rawHouse)?Number(rawHouse):null;
  const focusLens=isAlert?q.get("lens"):null;
  const readyReading=isAlert && NOTIFICATION_UUID.test(q.get("reading")??"")?q.get("reading"):null;
  const readingAttempt=useRef("");
  const [refreshedReading,setRefreshedReading]=useState("");
  const unavailable={en:"The exact reading or house is not available in this chart.",te:"ఈ జాతకంలో ఆ రీడింగ్ లేదా భావం ఖచ్చితంగా అందుబాటులో లేదు.",hi:"इस कुंडली में वह रीडिंग या भाव निश्चित रूप से उपलब्ध नहीं है।"}[lang];
  useEffect(()=>{
    if(!readyReading || !userId || pack?.readingId===readyReading)return;
    const key=userId+":"+readyReading;
    if(readingAttempt.current===key)return;
    readingAttempt.current=key;
    void refresh().finally(()=>setRefreshedReading(key));
  },[readyReading,userId,pack?.readingId,refresh]);

  const [chartConfirmed, setChartConfirmed] = useState(false);
  useEffect(() => {
    let alive = true;
    setChartConfirmed(false);
    if (userId && !activeChartProfileId) fetchBirthContext(userId).then(({certainty}) => {
      if (alive) setChartConfirmed(certainty?.time === "exact" && certainty.star_status === "confirmed" && certainty.time_dependent_ok);
    }).catch(() => undefined);
    return () => { alive=false; };
  }, [userId, activeChartProfileId]);
  const [selectedHouse, setSelectedHouse] = useState<number | null>(1);
  const [highlight, setHighlight] = useState<Highlight>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [originId, setOriginId] = useState<string | null>(null);

  const isChild = isChildStage(activeLifeStage);
  const v7 = !isChild && v7User(userId) ? views?.v7 : views?.v7 ?? null;
  const book = !isChild ? edition(v7?.book, locale) : undefined;
  const story = !isChild ? storyOf(v7?.story, locale) : undefined;
  const v7Decode = !isChild && v7?.decode && v7.locale === locale ? v7.decode : null;

  const chartModel = useMemo(() => {
    if (book) return buildChartModelFromBook(book, v7, forecast);
    return extractChartModel(v7, forecast);
  }, [book, v7, forecast]);

  useEffect(()=>{
    if(story||!isAlert)return;
    if(focusHouse && chartConfirmed && chartModel && forecast?.identity.lagna){
      setSelectedHouse(focusHouse);
      const frame=requestAnimationFrame(()=>scrollToId("chart"));
      return()=>cancelAnimationFrame(frame);
    }
    if(focusLens && !focusHouse && book){
      const category:{[k:string]:string}={career:"work",money:"wealth",relationship:"relationship",children:"home",health:"mind",family:"home",wealth:"wealth",work:"work",home:"home",self:"portrait"};
      const id=category[focusLens];
      if(id && book.chapters.some(c=>c.id===id)){
        const frame=requestAnimationFrame(()=>scrollToId("part-"+id));
        return()=>cancelAnimationFrame(frame);
      }
    }
  },[story,isAlert,focusHouse,focusLens,chartConfirmed,chartModel,forecast?.identity.lagna,book]);

  if(readyReading && pack?.readingId!==readyReading){
    if(refreshedReading!==userId+":"+readyReading)return <LoadingState message={t("fc.loading")}/>;
    return <EmptyState title={t("nav.me")} body={unavailable}/>;
  }

  if (story) return <DeepSwitch v7={v7} screen="you" focusHouse={focusHouse} focusLens={focusLens}><StoryYou story={story} v7={v7} focusHouse={focusHouse} focusLens={focusLens} /></DeepSwitch>;
  if (loading && !forecast) return <LoadingState message={t("fc.loading")} />;
  if (error || !forecast) {
    return (
      <div data-testid="you-loaded">
        <EmptyState
          title={t("nav.me")}
          body={error === "birth_missing" ? t("fc.needBirth") : t("fc.unavailable")}
          action={
            <Link
              href="/settings"
              className="inline-flex min-h-11 items-center rounded-full bg-gold-button px-5 text-sm font-semibold text-white"
            >
              {t("common.settings")}
            </Link>
          }
        />
      </div>
    );
  }

  const id = forecast.identity;
  const portrait = book?.chapters.find((c) => c.id === "portrait");
  const period = currentPeriod(v7);
  const exportChart = !isChild && chartModel ? exactCardChart(chartModel.lagna, chartModel.planets.map(p => ({ name:p.graha, sign:p.sign })), chartConfirmed && !!id.lagna) : undefined;
  const domainReports = views
    ? (isChild
        ? views.domainReports().filter((d) => !ADULT_ONLY_DOMAINS.has(d.key))
        : views.domainReports())
    : [];

  function showHighlight(h: NonNullable<Highlight>, key: string, fromId: string) {
    setHighlight(h);
    setActiveKey(key);
    setOriginId(fromId);
    const house = h.houses[0] ?? chartModel?.planets.find((p) => p.graha === h.planets[0])?.house;
    if (house) setSelectedHouse(house);
    scrollToId("chart");
  }

  function showChip(chip: Chip, cardId: string) {
    showHighlight(
      { label: chip.label, houses: chip.houses, planets: chip.planets },
      cardId + ":" + chip.id,
      "part-" + cardId,
    );
  }

  function focusPlanet(p: ChartPlanet) {
    showHighlight(
      { label: p.graha, houses: [p.house, ...p.rules], planets: [p.graha] },
      "graha:" + p.graha,
      "grahas",
    );
  }

  const clearHighlight = () => {
    setHighlight(null);
    setActiveKey(null);
  };
  const backToOrigin = originId ? () => scrollToId(originId) : undefined;

  const bookCategoryChapters = book
    ? book.chapters.filter((ch) => ch.id !== "portrait")
    : [];

  return (
    <div className="space-y-4 pb-2" data-testid="you-loaded" lang={lang}>
      {focusHouse && (!chartConfirmed||!chartModel||!id.lagna) && <p className="rounded-2xl bg-paper p-3 text-sm text-ink-secondary" data-testid="alert-house-unavailable">{unavailable}</p>}
      {/* 1. THIS IS YOU */}
      <Surface variant="hero" className="space-y-3" data-testid="you-identity">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="t-eyebrow">{t("fc.you")}</p>
          <CertaintyPill level={id.lagna ? "exact" : "approx"}>
            {id.lagna ? t("ui.certExact") : t("ui.certMoon")}
          </CertaintyPill>
        </div>

        {portrait ? (
          <>
            <h1 className="t-hero">{portrait.title}</h1>
            {portrait.gist ? <p className="t-body font-medium text-ink">{portrait.gist}</p> : null}
            {portrait.paragraphs[0] ? (
              <p className="t-body text-ink-secondary">{portrait.paragraphs[0]}</p>
            ) : null}
            {portrait.strong || portrait.watch || portrait.action ? (
              <dl className="grid gap-2 rounded-2xl bg-paper/75 p-3.5 text-sm ring-1 ring-line/60">
                {portrait.strong ? (
                  <div>
                    <dt className="t-meta font-medium text-gold-text">{t("fc.strong")}</dt>
                    <dd className="mt-0.5 text-ink">{portrait.strong}</dd>
                  </div>
                ) : null}
                {portrait.watch ? (
                  <div>
                    <dt className="t-meta font-medium text-ink-secondary">{t("fc.watch")}</dt>
                    <dd className="mt-0.5 text-ink">{portrait.watch}</dd>
                  </div>
                ) : null}
                {portrait.action ? (
                  <div>
                    <dt className="t-meta font-medium text-gold-text">{t("fc.do")}</dt>
                    <dd className="mt-0.5 text-ink">{portrait.action}</dd>
                  </div>
                ) : null}
              </dl>
            ) : null}
          </>
        ) : v7Decode ? (
          <>
            <h1 className="t-hero">{v7Decode.title.text}</h1>
            {v7Decode.hook.text ? (
              <p className="t-body text-ink-secondary">{v7Decode.hook.text}</p>
            ) : null}
          </>
        ) : (
          <>
            <h1 className="t-hero">
              <L tri={id.line} />
            </h1>
            <p className="t-body text-ink-secondary">
              <L tri={id.essence} />
            </p>
          </>
        )}

        <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-3">
          <div className="flex items-baseline gap-2">
            <span className="font-serif text-2xl text-gold-text">
              <L tri={id.star} />
            </span>
            <span className="t-meta">
              {t("fc.pada")} {id.pada} · {id.syllable}
            </span>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-2xl bg-sunken/70 p-3.5">
          <Fact k={t("fc.rasi")} v={<L tri={id.rasi} />} />
          {id.lagna ? <Fact k={t("fc.lagna")} v={<L tri={id.lagna} />} /> : null}
          <Fact k={t("fc.yoni")} v={<L tri={id.yoni} />} />
          <Fact k={t("fc.gana")} v={<L tri={id.gana} />} />
        </dl>
        {!isChild && !activeChartProfileId ? <div className="flex justify-end">
          <ShareCardButton type="decode" source="you" label={shareActionLabel("you", locale)} build={() => ({
            title: portrait?.title || v7Decode?.title.text || pick(id.line,locale),
            body: clip(portrait?.paragraphs[0] || portrait?.gist || v7Decode?.hook.text || pick(id.essence,locale), 340),
            approximate: !id.lagna, glyph: "decode",
          })} />
        </div> : null}
      </Surface>

      {/* 2. CHART */}
      {chartModel ? (
        <Surface id="chart" tabIndex={-1} className="scroll-mt-20 space-y-3" data-testid="you-chart">
          <div>
            <p className="t-eyebrow">{copy.chartEyebrow}</p>
            <h2 className="t-h2 mt-0.5">{copy.chartTitle}</h2>
            <p className="t-muted mt-1">{copy.chartHint}</p>
          </div>
          <ExplainableKundli
            model={chartModel}
            locale={locale}
            selectedHouse={selectedHouse}
            onSelectHouse={setSelectedHouse}
            highlight={highlight}
            onClearHighlight={clearHighlight}
            onBackHighlight={backToOrigin}
          />
          {exportChart ? <div className="flex justify-end pt-1">
            <ShareCardButton type="decode" source="chart" label={shareActionLabel("chart",locale)} build={() => ({ title:copy.chartTitle, chart:exportChart, glyph:"decode" })} />
          </div> : null}
        </Surface>
      ) : null}

      {/* 3. GRAHAS */}
      {chartModel ? (
        <GrahasSection model={chartModel} locale={locale} onFocusPlanet={focusPlanet} />
      ) : null}

      {/* 4. CATEGORY-WISE TRAITS OF ME (Restored full chart reading) */}
      {book && bookCategoryChapters.length > 0 ? (
        <section className="space-y-3" data-testid="you-traits">
          <div className="px-1">
            <p className="t-eyebrow">{copy.traitsEyebrow}</p>
            <h2 className="t-h2 mt-0.5">{copy.traitsTitle}</h2>
            <p className="t-muted mt-1">{copy.traitsSubtitle}</p>
          </div>

          {isCardBook(book) ? (
            <>
              {bookCategoryChapters.map((ch) => {
                const hasPatterns = bookCategoryChapters.some((c) => c.id === "patterns");
                const yogas = (
                  <YogaList
                    book={book}
                    loc={book.locale}
                    period={{ md: period?.md.planet, ad: period?.ad.planet }}
                    onShow={(h, key) => showHighlight(h, "yoga:" + key, "patterns")}
                    activeKey={activeKey?.startsWith("yoga:") ? activeKey.slice(5) : null}
                    allowShare={!isChild && !activeChartProfileId && chartConfirmed && !!id.lagna}
                  />
                );
                return (
                  <Fragment key={ch.id}>
                    {ch.id === "closing" && !hasPatterns ? yogas : null}
                    <ReadingCard
                      card={ch}
                      loc={book.locale}
                      onChip={(c) => showChip(c, ch.id)}
                      activeChip={
                        activeKey?.startsWith(ch.id + ":")
                          ? activeKey.slice(ch.id.length + 1)
                          : null
                      }
                    />
                    {ch.id === "patterns" ? yogas : null}
                  </Fragment>
                );
              })}
            </>
          ) : (
            <div className="space-y-3">
              {bookCategoryChapters.map((ch) => (
                <Surface key={ch.id} id={"part-" + ch.id} className="space-y-2">
                  <h3 className="t-h2">{ch.title}</h3>
                  {ch.paragraphs.map((para, j) => (
                    <p key={j} className="t-body text-ink-secondary">
                      {para}
                    </p>
                  ))}
                </Surface>
              ))}
            </div>
          )}


        </section>
      ) : v7Decode ? (
        <section className="space-y-3" data-testid="you-traits">
          <div className="px-1">
            <p className="t-eyebrow">{copy.traitsEyebrow}</p>
            <h2 className="t-h2 mt-0.5">{copy.traitsTitle}</h2>
            <p className="t-muted mt-1">{copy.traitsSubtitle}</p>
          </div>

          <Surface className="space-y-3">
            <h3 className="t-h2">{copy.sidesTitle}</h3>
            {(["outer", "inner", "core"] as const).map((k) => {
              const s = v7Decode.sides[k];
              return (
                <div key={k} className="border-l-2 border-gold-accent/50 pl-3">
                  <p className="t-meta font-semibold text-gold-text">{copy[k]}</p>
                  <p className="mt-0.5 text-sm font-semibold text-ink">{s.headline}</p>
                  <p className="mt-1 text-sm leading-relaxed text-ink-secondary">{s.text}</p>
                </div>
              );
            })}
          </Surface>

          <Surface className="space-y-3">
            <div>
              <p className="t-meta font-semibold text-gold-text">{copy.gift}</p>
              <p className="mt-1 t-body text-ink-secondary">{v7Decode.gift.text}</p>
            </div>
            <div className="border-t border-line pt-3">
              <p className="t-meta font-semibold text-ink-secondary">{copy.trap}</p>
              <p className="mt-1 t-body text-ink-secondary">{v7Decode.trap.text}</p>
              <p className="mt-1.5 text-sm text-ink">
                <span className="font-semibold text-gold-text">{copy.fix}: </span>
                {v7Decode.trap.fix}
              </p>
            </div>
          </Surface>

          <div className="space-y-2">
            {[...v7Decode.topics]
              .sort((a, b) => v7Decode.top.indexOf(a.topic_id) - v7Decode.top.indexOf(b.topic_id))
              .map((topic) => (
                <details
                  key={topic.topic_id}
                  className="rounded-[1.25rem] border border-line bg-paper px-4 py-3 shadow-card"
                >
                  <summary className="cursor-pointer font-serif text-base font-medium text-ink">
                    <span className="inline-flex items-center gap-2 align-middle">
                      <IconMedallion kind="topic" id={topic.topic_id} size="xs" />
                      {topic.name}
                    </span>
                  </summary>
                  <p className="mt-2 t-body text-ink-secondary">{topic.text}</p>
                  {topic.why?.length ? (
                    <details className="mt-2 text-xs text-ink-secondary">
                      <summary className="cursor-pointer font-semibold text-gold-text">
                        {copy.whyFits}
                      </summary>
                      <ul className="mt-1 list-disc space-y-1 pl-4">
                        {topic.why.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                </details>
              ))}
          </div>
        </section>
      ) : domainReports.length > 0 ? (
        <section className="space-y-3" data-testid="you-traits">
          <div className="px-1">
            <p className="t-eyebrow">{copy.traitsEyebrow}</p>
            <h2 className="t-h2 mt-0.5">{copy.traitsTitle}</h2>
            <p className="t-muted mt-1">{copy.traitsSubtitle}</p>
          </div>
          <div className="space-y-2.5">
            {domainReports.map((d) => (
              <Surface key={d.key} className="space-y-1.5">
                <h3 className="font-serif text-lg font-medium text-ink">{d.title}</h3>
                {d.body ? <p className="t-body text-ink-secondary">{d.body}</p> : null}
                {d.why ? (
                  <p className="text-xs leading-relaxed text-ink-tertiary">
                    <span className="font-semibold text-gold-text">{copy.whyFits}: </span>
                    {d.why}
                  </p>
                ) : null}
              </Surface>
            ))}
          </div>
        </section>
      ) : null}

      {/* 5. SHANI'S LONG TEST (Useful Sade Sati Timeline Card) */}
      <SadeSatiCard forecast={forecast} locale={locale} />
    </div>
  );
}

export default function YouPage() {
  return <Suspense fallback={<LoadingState/>}><YouInner/></Suspense>;
}

function Fact({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div>
      <dt className="t-meta">{k}</dt>
      <dd className="mt-0.5 text-sm font-medium text-ink">{v}</dd>
    </div>
  );
}
