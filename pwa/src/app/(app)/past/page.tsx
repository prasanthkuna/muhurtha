"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarBlank, CaretDown, Check, ShareNetwork, Sparkle } from "@phosphor-icons/react";
import { LoadingState } from "@/components/editorial/loading-state";
import { L, When } from "@/components/forecast/bits";
import { useForecast } from "@/components/forecast/use-forecast";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { pick } from "@/lib/forecast-types";
import { v7MonthYear } from "@/lib/v7";
import { EmptyState } from "@/components/ui/empty-state";
import { Surface } from "@/components/ui/surface";
import { DeepSwitch } from "@/components/story/deep-screens";
import { storyOf } from "@/lib/story";
import { StoryPast } from "@/components/story/story-screens";

type TimelineItem = {
  id: string;
  span: string;
  title: string;
  summary: string;
  beats: string[];
  sortKey: string;
};

export default function PastPage() {
  const { t, locale } = useLocale();
  const { views } = useAppData();
  const { forecast, error, loading } = useForecast();
  const [copied, setCopied] = useState(false);

  const story = storyOf(views?.v7?.story, locale);
  if (story) return <DeepSwitch v7={views?.v7} screen="past"><StoryPast story={story} /></DeepSwitch>;
  if (loading && !forecast) return <LoadingState message={t("fc.loading")} />;
  if (error || !forecast) return <EmptyState title={t("fc.pastTitle")} body={t("fc.unavailable")} testId="past-loaded" />;

  const rawGuide = views?.v7?.life?.guide;
  const guide = rawGuide && "mds" in rawGuide ? rawGuide : null;

  // Build one unified, deduplicated life timeline (newest first)
  const timeline: TimelineItem[] = [];
  if (guide) {
    const pastMds = guide.mds.filter((m) => m.section === "early" || m.section === "recent");
    for (const md of pastMds) {
      const firstIso = md.ads[0]?.start_iso ?? "0000-00-00";
      const lastIso = md.ads[md.ads.length - 1]?.end_iso ?? firstIso;
      timeline.push({
        id: `md-${md.planet}-${md.ages}`,
        span: md.ages,
        title: md.title,
        summary: md.gist || "",
        beats: md.beats.map((b) => b.text).filter(Boolean).slice(0, 2),
        sortKey: lastIso,
      });
    }
    const recentPastAds = guide.mds
      .flatMap((m) => m.ads)
      .filter((a) => a.tense === "past" && a.story)
      .slice(-3);
    for (const ad of recentPastAds) {
      const alreadyCovered = timeline.some((item) => item.title.toLowerCase() === ad.title.toLowerCase());
      if (alreadyCovered) continue;
      timeline.push({
        id: `ad-${ad.id}`,
        span: `${v7MonthYear(ad.start_iso, locale)} – ${v7MonthYear(ad.end_iso, locale)}`,
        title: ad.title,
        summary: ad.story,
        beats: [],
        sortKey: ad.end_iso || ad.start_iso || "0000-00-00",
      });
    }
  }
  timeline.sort((a, b) => b.sortKey.localeCompare(a.sortKey));

  // Newest-first key turning points from chart
  const turningPoints = [...forecast.past].reverse();

  async function handleShareStory() {
    const topLine = turningPoints[0] ? pick(turningPoints[0].text, locale) : "";
    const text = `${t("fc.pastTitle")}\n\n${topLine}\n\nMuhūrta`;
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: t("fc.pastTitle"), text });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // User cancelled share sheet
    }
  }

  return (
    <div className="space-y-4 pb-4" data-testid="past-loaded">
      {/* Hero Header */}
      <Surface variant="hero" className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="t-eyebrow">{t("nav.past")}</p>
            <h1 className="t-h1">{t("fc.pastTitle")}</h1>
          </div>
          <button
            type="button"
            onClick={handleShareStory}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-line bg-paper/90 px-3.5 text-xs font-semibold text-ink transition hover:bg-sunken"
          >
            {copied ? <Check size={15} weight="bold" className="text-gold-text" aria-hidden /> : <ShareNetwork size={15} weight="bold" className="text-gold-text" aria-hidden />}
            <span>{copied ? t("ui.noted") : t("fc.pastShare")}</span>
          </button>
        </div>
        <p className="t-body text-ink-secondary">{t("fc.pastLead")}</p>
      </Surface>

      {/* Unified Life Chapters Timeline (newest first) */}
      {timeline.length > 0 ? (
        <section className="space-y-3" aria-label={t("fc.pastTimeline")}>
          <p className="t-eyebrow px-1">{t("fc.pastTimeline")}</p>
          <div className="relative space-y-3 pl-5 before:absolute before:bottom-3 before:left-1.5 before:top-3 before:w-px before:bg-line">
            {timeline.map((item) => (
              <Surface key={item.id} className="relative space-y-2">
                <span
                  aria-hidden
                  className="absolute -left-[1.2rem] top-5 h-2.5 w-2.5 rounded-full bg-gold-accent ring-4 ring-canvas"
                />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="t-h2">{item.title}</h2>
                  {item.span ? (
                    <span className="rounded-full bg-sunken px-2.5 py-0.5 text-xs font-medium text-ink-secondary">
                      {item.span}
                    </span>
                  ) : null}
                </div>
                {item.summary ? <p className="t-body text-ink">{item.summary}</p> : null}
                {item.beats.length > 0 ? (
                  <ul className="space-y-1.5 border-t border-line/60 pt-2">
                    {item.beats.map((beat, idx) => (
                      <li key={idx} className="t-body text-ink-secondary">
                        {beat}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Surface>
            ))}
          </div>
        </section>
      ) : null}

      {/* Key Turning Points */}
      {turningPoints.length > 0 ? (
        <section className="space-y-3" aria-label={t("fc.pastTurns")}>
          <p className="t-eyebrow px-1">{t("fc.pastTurns")}</p>
          {turningPoints.map((line, i) => (
            <Surface key={`turn-${i}-${line.from ?? ""}`} variant="outline" className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gold-wash/70 px-2.5 py-0.5 text-xs font-semibold text-gold-text">
                  <Sparkle size={12} weight="fill" aria-hidden />
                  <When from={line.from} to={line.to} />
                </span>
                <span className="rounded-full bg-sunken px-2.5 py-0.5 text-xs font-medium text-ink-secondary">
                  {line.strength === "strong" ? t("fc.cellPeak") : t("fc.cellSteady")}
                </span>
              </div>
              <p className="t-body text-ink">
                <L tri={line.text} />
              </p>
            </Surface>
          ))}
        </section>
      ) : null}

      {/* Collapsed "How this was calculated" Drawer */}
      <details className="group rounded-2xl border border-line bg-paper p-4 shadow-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-ink-secondary">
          <span>{t("fc.howCalc")}</span>
          <CaretDown size={16} className="transition group-open:rotate-180" aria-hidden />
        </summary>
        <div className="mt-3 space-y-2 border-t border-line/60 pt-3 text-xs text-ink-secondary">
          {turningPoints.map((line, i) => (
            <div key={`proof-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <span className="font-medium text-ink">
                <When from={line.from} to={line.to} />
              </span>
              <span>{line.proof ? pick(line.proof, locale) : line.why}</span>
            </div>
          ))}
        </div>
      </details>

      {/* Primary CTA to Forecast */}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Link
          href="/forecast"
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-gold-button px-5 text-sm font-semibold text-white shadow-card transition hover:brightness-105"
        >
          <span>{t("fc.seeAhead")}</span>
          <ArrowRight size={16} weight="bold" aria-hidden />
        </Link>
        <Link
          href="/calendar"
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-line bg-paper px-4 text-sm font-medium text-ink transition hover:bg-sunken"
        >
          <CalendarBlank size={16} weight="duotone" className="text-gold-text" aria-hidden />
          <span>{t("nav.calendar")}</span>
        </Link>
      </div>
    </div>
  );
}
