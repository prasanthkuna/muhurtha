"use client";

import { ReadingUnavailable } from "@/components/shell/reading-unavailable";
import Link from "next/link";
import { ChevronRight } from "@/components/celestial/muh-icon";
import { CelestialHeaderCard } from "@/components/celestial/celestial-header-card";
import { PageHeader } from "@/components/editorial/page-header";
import { ProseBlock } from "@/components/editorial/prose-block";
import { LoadingState } from "@/components/editorial/loading-state";
import { LuckyStrip } from "@/components/editorial/lucky-strip";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { isChildStage } from "@/lib/life-stage";
import { ShareUnit } from "@/components/share/share-unit";
import type { CardData } from "@/lib/share/card-types";
import { AfterReadingInstall } from "@/components/pwa/after-reading-install";
import { PushDefaultCard } from "@/components/engagement/push-default-card";
import { clip, rashiGlyph } from "@/lib/share/builders";
import { fill, nakLabel } from "@/lib/messages-bond";
import { formatWindowRange } from "@/lib/format-time";
import { ExplainTerm } from "@/components/explainer/explain-term";
import { DecodeV6 } from "@/components/decode/decode-v6";
import { ReadingBook } from "@/components/v7/reading-book";
import { edition } from "@/lib/consultation";
import { DecodeV7 } from "@/components/v7/decode-v7";
import { currentPeriod, v7User } from "@/lib/v7";
import { isGuide4 } from "@/components/v7/life-guide";

/** MUH-25: Decode's chapter title is the Life map's current stretch (falls back to the older chapter list). */
const guideNowTitle = (g: unknown): string | undefined => {
  if (!isGuide4(g)) return undefined;
  const now = Date.now();
  const live = (x: { start_iso: string; end_iso: string }) => Date.parse(x.start_iso) <= now && now < Date.parse(x.end_iso);
  const md = g.mds.find(live);
  return md?.ads.find(live)?.title || md?.title || undefined;
};

const ADULT_ONLY_DOMAINS = new Set(["career", "money", "business", "relationship"]);

export default function DecodePage() {
  const { t, locale } = useLocale();
  const { views, loading, error, pack, preparing, activeLifeStage, today, userId } = useAppData();

  if (loading && !pack) return <LoadingState message={t("decode.opening")} />;
  if (preparing && (!views || !pack)) return <ReadingUnavailable title={t("nav.decode")} />;
  if (error || !views || !pack) return <ReadingUnavailable title={t("nav.decode")} />;

  // A child's chart has no career/money/business/romance reading: hide those sections.
  const domains = isChildStage(activeLifeStage)
    ? views.domainReports().filter((d) => !ADULT_ONLY_DOMAINS.has(d.key))
    : views.domainReports();
  const luck = views.natalLuck;
  // Decode v6 (MUH-12): only when the reading carries the new content; older readings keep the tiles below.
  // MUH-16 v7 (owner allowlist only) takes precedence over v6 when the reading carries it.
  const v7 = !isChildStage(activeLifeStage) && v7User(userId) ? views.v7 : null;
  const book = edition(v7?.book, locale);
  if (book) {
    const now = currentPeriod(v7);
    return <><ReadingBook book={book} period={{ md: now?.md.planet, ad: now?.ad.planet }} /><AfterReadingInstall userId={userId} /></>;
  }
  if (v7?.decode && v7.locale === locale) return <DecodeV7 v={v7} sign={views.natalLuck} chapterTitle={guideNowTitle(v7.life?.guide) ?? v7.life?.chapters?.find((x) => x.chapter_id === v7.life?.current_chapter_id)?.title ?? views.currentChapter()?.title} footer={<AfterReadingInstall userId={userId} />} />;
  const d6 = isChildStage(activeLifeStage) ? null : views.decode6;
  if (d6) return <DecodeV6 d6={d6} luck={luck} footer={<AfterReadingInstall userId={userId} />} />;
  const birthStar = today?.birthStar ? nakLabel(today.birthStar, locale) : null;
  // The day's verdict (same as Today/Calendar/alerts): tone + the one best time, not a stock star line.
  const vcal = today?.calendar ?? null;
  const todayWhy = vcal
    ? [t(`verdict.${vcal.tone}`), vcal.best ? `${t(vcal.bestKind === "calm" ? "verdict.calm" : "verdict.best")} ${formatWindowRange(vcal.best.start, vcal.best.end)}` : ""].filter(Boolean).join(" · ")
    : "";

  const buildFull = (): CardData | null => ({
            title: clip(views.displayHook, 88) ?? t("nav.decode"),
            value: luck?.moonSignLabel || undefined,
            subtitle: t("decode.janmaLabel"),
            body: clip(views.identitySummary, 230),
            chips: views.strengths.filter((x) => x.length <= 28).slice(0, 2),
            glyph: rashiGlyph(luck?.moonSignKey || luck?.moonSymbol) ?? "decode",
          });

  return (
    <div className="space-y-4" data-testid="decode-loaded">
      <ShareUnit source="decode" title={views.displayHook} line={views.identitySummary || views.displayHook} planet="Moon" sheet={{ type: "decode", build: buildFull }}>
      <div data-testid="decode-hero" className="space-y-3">
        {luck?.moonSignLabel || luck?.moonSymbol ? (
          <CelestialHeaderCard
            heroLabel={t("decode.hero.eyebrow")}
            heroTitle={views.displayHook}
            moonSignKey={luck.moonSignKey}
            moonSymbol={luck.moonSymbol}
            moonSignLabel={luck.moonSignLabel}
            heroSubline={views.identitySummary}
          >
            {/* The medallion already names the Moon sign: the chip shows the birth star only. */}
            <HeroChips birthStar={birthStar} birthStarValue={today?.birthStar ?? undefined} moonSign={null} t={t} />
          </CelestialHeaderCard>
        ) : (
          <>
            <PageHeader
              eyebrow={t("decode.hero.eyebrow")}
              title={views.displayHook}
              subtitle={views.identitySummary}
            />
            <HeroChips birthStar={birthStar} birthStarValue={today?.birthStar ?? undefined} moonSign={null} t={t} />
          </>
        )}

        {views.profileWhy ? (
          <p className="rounded-xl border-l-2 border-gold-accent/60 bg-paper px-4 py-3 text-sm leading-relaxed text-ink-secondary" data-testid="decode-why">
            <span className="font-semibold text-gold-text">{t("why.fits")}: </span>
            {views.profileWhy}
          </p>
        ) : null}

      </div>
      </ShareUnit>
      <div className="space-y-3">
        {/* Lucky tile second, right after the hero card. */}
        {luck ? <LuckyStrip luck={luck} compact showMedallion={false} /> : null}

        {today && !isChildStage(activeLifeStage) ? (
          <Link
            href="/today"
            data-testid="decode-today"
            className="flex items-center justify-between gap-3 rounded-[1.25rem] border border-line bg-paper shadow-card px-4 py-3 transition-colors hover:border-gold-accent/40"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-gold-text">{t("decode.hero.todayTitle")}</p>
              {/* The day's reason (Calendar phrase bank) and one action, never Today's own subtitle. */}
              <p className="mt-1 line-clamp-2 text-body font-medium text-ink" data-testid="decode-today-why">
                {today.birthStarToday ? t("decode.hero.birthStarDay") : todayWhy || (today.dayStar ? fill(t("decode.hero.todayStar"), { star: nakLabel(today.dayStar, locale) }) : t("decode.hero.openToday"))}
              </p>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-gold-text" aria-hidden />
          </Link>
        ) : null}
      </div>

      {!isChildStage(activeLifeStage) ? <PushDefaultCard /> : null}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-gold-text">{t("decode.strengths")}</h2>
        <ul className="space-y-2 text-body text-ink-secondary">
          {views.strengths.map((s) => (
            <li key={s} className="border-l-2 border-gold-wash pl-3">
              {s}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-gold-text">{t("decode.watchouts")}</h2>
        <ul className="space-y-2 text-body text-ink-secondary">
          {views.watchouts.map((s) => (
            <li key={s} className="border-l-2 border-line pl-3">
              {s}
            </li>
          ))}
        </ul>
      </section>

      {domains.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-serif text-xl text-ink">{t("decode.domains")}</h2>
          {domains.map((d) => (
            <ProseBlock key={d.key}>
              <p className="text-xs uppercase tracking-wide text-gold-text">{d.title}</p>
              <p className="mt-2 text-ink-secondary">{d.body}</p>
              {d.why ? (
                <p className="mt-2 text-xs leading-relaxed text-ink-tertiary" data-testid="decode-area-why">
                  <span className="font-semibold text-gold-text">{t("why.label")}: </span>
                  {d.why}
                </p>
              ) : null}
            </ProseBlock>
          ))}
        </section>
      ) : null}

      <div className="flex flex-col gap-2 border-t border-line pt-4">
        <Link
          href="/life"
          className="flex min-h-11 items-center justify-between rounded-xl border border-line bg-paper px-4 py-3 text-sm font-medium text-ink hover:border-gold-accent/40"
        >
          {t("decode.openLife")}
          <ChevronRight className="h-4 w-4 text-gold-text" aria-hidden />
        </Link>
        <Link
          href="/today"
          className="flex min-h-11 items-center justify-between rounded-xl px-1 py-2 text-sm font-medium text-gold-text underline-offset-2 hover:underline"
        >
          {t("decode.openToday")}
          <ChevronRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>

      <AfterReadingInstall userId={userId} />
    </div>
  );
}

function HeroChips({ birthStar, birthStarValue, moonSign, t }: { birthStar: string | null; birthStarValue?: string; moonSign: string | null; t: (k: string) => string }) {
  if (!birthStar && !moonSign) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-2" data-testid="decode-hero-chips">
      {birthStar ? (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-gold-accent/40 bg-gold-wash/40 px-3 py-1 text-xs font-semibold text-gold-text">
          <span className="text-ink-tertiary">
            <ExplainTerm term="nakshatra" screen="decode" value={birthStarValue}>{t("decode.hero.birthStar")}</ExplainTerm>
          </span>
          {birthStar}
        </span>
      ) : null}
      {moonSign ? (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1 text-xs font-semibold text-ink">
          <span className="text-ink-tertiary">
            <ExplainTerm term="moon_sign" screen="decode">{t("decode.hero.moonSign")}</ExplainTerm>
          </span>
          {moonSign}
        </span>
      ) : null}
    </div>
  );
}
