"use client";

import { CertaintyLine } from "@/components/birth/certainty-line";
import { ReadingUnavailable } from "@/components/shell/reading-unavailable";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChapterHeroCard } from "@/components/celestial/chapter-hero-card";
import { GrahaMedallion } from "@/components/celestial/lord-medallion";
import { ChevronRight, Lock } from "@/components/celestial/muh-icon";
import { PageHeader } from "@/components/editorial/page-header";
import { LoadingState } from "@/components/editorial/loading-state";
import { UpgradeSheet } from "@/components/life/upgrade-sheet";
import { DisclosureButton } from "@/components/ui/disclosure-button";
import { useAppData } from "@/context/app-data-context";
import { forceName, v7User } from "@/lib/v7";
import { LifeMovesV7, LifeV7 } from "@/components/v7/life-v7";
import { LifePro } from "@/components/v7/life-pro";
import { LifeGuide } from "@/components/v7/life-guide";
import { useLocale } from "@/context/locale-context";
import { grahaSymbol, normalizeGraha } from "@/design-system/graha";
import type { BirthPackViews } from "@/lib/birth-pack-views";
import { chapterMonth, chapterPeriod } from "@/lib/format-date";
import type { AppLocale } from "@/lib/locale";
import type { ChapterView } from "@/lib/types";
import { cn } from "@/components/ui/cn";
import { fill } from "@/lib/messages-bond";
import { grahaName } from "@/design-system/graha";

/** An early-years row ending after this age covers adult years too ("Earlier years"). */
const EARLY_MAX_AGE = 18;

/** How many past chapters stay visible before "Show earlier chapters". */
const RECENT_PAST = 2;

function agesLabel(c: ChapterView, t: (key: string) => string): string {
  if (c.ageFrom == null || c.ageTo == null) return "";
  if (c.ageFrom === c.ageTo) return fill(t("life.age"), { n: c.ageFrom });
  return fill(t("life.ages"), { from: c.ageFrom, to: c.ageTo });
}

/** Compact row for a whole mahadasha (or the early years): one line, no detail page. */
function SummaryRow({
  c,
  isPro,
  locale,
  t,
  onLocked,
  inArc = false,
}: {
  c: ChapterView;
  isPro: boolean;
  locale: AppLocale;
  t: (key: string) => string;
  onLocked: (c: ChapterView) => void;
  /** Inside an arc whose header already says "Early years · Ages 0–12": don't repeat it. */
  inArc?: boolean;
}) {
  const locked = c.proLocked && !isPro;
  // A row cut at age 80 keeps going: never show the cut as the period's end.
  const period = c.openEnded && c.periodStart
    ? fill(t("life.fromDate"), { date: chapterMonth(c.periodStart, locale, c.approxDates) })
    : chapterPeriod(c, locale);
  const lords = (c.mdLords.length ? c.mdLords : [c.mahadashaLord]).filter(Boolean);
  // "Early years" is childhood; an early row that runs into adulthood (older charts) is "Earlier years".
  const earlyLabel = (c.ageTo ?? 0) > EARLY_MAX_AGE ? t("life.earlierYears") : t("life.earlyYears");
  const eyebrow = [c.early ? earlyLabel : t("life.bigChapter"), agesLabel(c, t)]
    .filter(Boolean)
    .join(" · ");
  const label = c.early ? earlyLabel : t("life.bigChapter");
  // Older readings may title the row with the same generic label the eyebrow already shows.
  const showTitle = Boolean(c.title) && c.title.trim().toLowerCase() !== label.toLowerCase();
  const glyphs = (
    <span className="flex shrink-0 items-center gap-0.5 text-base leading-none text-gold-text/80" aria-hidden>
      {lords.slice(0, 4).map((l, i) => (
        <span key={`${l}-${i}`} className="sign-medallion-glyph">{grahaSymbol(l)}</span>
      ))}
    </span>
  );
  return (
    <li className="relative pb-3 last:pb-0" data-kind="summary" data-testid="life-summary-row">
      <span className="absolute -left-[20px] top-4 h-2 w-2 rounded-full border border-gold-accent/60 bg-canvas ring-2 ring-canvas" />
      {locked ? (
        <button
          type="button"
          onClick={() => onLocked(c)}
          className="flex w-full items-center gap-3 rounded-lg border border-dashed border-line bg-canvas px-3 py-2 text-left active:scale-[0.99]"
        >
          {glyphs}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">{eyebrow}</p>
            <p className="truncate text-xs text-ink-tertiary">{period}</p>
          </div>
          <Lock className="h-3.5 w-3.5 shrink-0 text-gold-text" aria-hidden />
        </button>
      ) : (
        <div className="flex items-start gap-3 rounded-lg border border-dashed border-line bg-canvas px-3 py-2">
          <span className="pt-0.5">{glyphs}</span>
          <div className="min-w-0 flex-1">
            {inArc ? null : <p className="truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">{eyebrow}</p>}
            {showTitle ? <p className="text-sm font-medium text-ink">{c.title}</p> : null}
            <p className="text-xs text-ink-tertiary">{period}</p>
            {c.highlight ? <p className="mt-1 line-clamp-2 text-xs text-ink-secondary">{c.highlight}</p> : null}
          </div>
        </div>
      )}
    </li>
  );
}

function ChapterRow({
  c,
  isPro,
  locale,
  t,
  onLocked,
  hideAnchor = false,
}: {
  c: ChapterView;
  isPro: boolean;
  locale: AppLocale;
  t: (key: string) => string;
  onLocked: (c: ChapterView) => void;
  /** The Now card above carries the #current-chapter anchor (v5 layout). */
  hideAnchor?: boolean;
}) {
  const locked = c.proLocked && !isPro;
  const period = chapterPeriod(c, locale);
  const isNow = c.tense === "current";
  const ages = agesLabel(c, t);
  return (
    <li className="relative pb-4 last:pb-0" id={isNow && !hideAnchor ? "current-chapter" : undefined} data-kind="detail">
      <span
        className={cn(
          "absolute -left-[21px] top-5 h-2.5 w-2.5 rounded-full ring-2 ring-canvas",
          isNow ? "bg-gold-accent" : "bg-line",
        )}
      />
      {locked ? (
        <button
          type="button"
          onClick={() => onLocked(c)}
          className="flex w-full items-center gap-3 rounded-xl border border-dashed border-gold-accent/40 bg-paper/70 px-4 py-3 text-left transition-transform active:scale-[0.99]"
        >
          <GrahaMedallion lord={c.mahadashaLord} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-ink-tertiary">{period}</p>
            <p className="text-sm font-medium text-ink">{t("ui.lockedTap")}</p>
          </div>
          <Lock className="h-4 w-4 shrink-0 text-gold-text" aria-hidden />
        </button>
      ) : (
        <Link
          href={`/life/${c.id}`}
          prefetch
          className={cn(
            "flex items-center gap-3 rounded-xl border bg-paper px-4 py-3 transition-[transform,border-color] hover:border-gold-accent/40 active:scale-[0.99] active:border-gold-accent/60",
            isNow ? "border-gold-accent/50 ring-1 ring-gold-accent/25" : "border-line",
          )}
        >
          <GrahaMedallion lord={c.mahadashaLord} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-ink-tertiary">
              {ages || period}
              {c.lifeStage ? <span className="whitespace-nowrap"> · {t(`stage.${c.lifeStage}`)}</span> : null}
              {isNow ? <span className="ml-1.5 rounded-full bg-gold-wash px-2 py-0.5 font-semibold text-gold-text">{t("life.now")}</span> : null}
            </p>
            <p className="font-serif text-lg leading-snug text-ink">{c.title}</p>
            {c.highlight ? <p className="mt-0.5 line-clamp-2 text-sm text-ink-secondary" data-testid="life-row-beat">{c.highlight}</p> : null}
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-gold-text/80" aria-hidden />
        </Link>
      )}
    </li>
  );
}

function SpineSection({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h2 className="sticky top-0 z-20 -mx-5 border-b border-line bg-canvas px-5 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-gold-text">
        {label}
      </h2>
      <ol className="relative ml-1 border-l border-line pl-4">{children}</ol>
    </section>
  );
}

function GlyphLegend({ chapters, t }: { chapters: ChapterView[]; t: (key: string) => string }) {
  const [open, setOpen] = usePersistedOpen("legend");
  const lords = Array.from(
    new Set(chapters.map((c) => normalizeGraha(c.mahadashaLord)).filter((g) => g !== "unknown")),
  );
  if (lords.length === 0) return null;
  return (
    <div className="rounded-xl border border-line bg-paper px-4 py-2">
      <DisclosureButton open={open} onToggle={() => setOpen(!open)}>
        {t("ui.legendTitle")}
      </DisclosureButton>
      {open ? (
        <div className="pb-2">
          <p className="text-sm text-ink-secondary">{t("ui.legendHint")}</p>
          <ul className="mt-3 grid grid-cols-3 gap-2">
            {lords.map((g) => (
              <li key={g} className="flex items-center gap-2 text-sm text-ink">
                <span className="sign-medallion-glyph text-lg text-gold-text" aria-hidden>
                  {grahaSymbol(g)}
                </span>
                {t(`ui.g_${g}`)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** Floating "Now" pill: shows when the current chapter row is scrolled off screen; tap brings it back. */
function JumpToNow({ label }: { label: string }) {
  const [show, setShow] = useState(false);
  const [dir, setDir] = useState<"up" | "down">("down");
  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      const el = document.getElementById("current-chapter");
      if (!el) return setShow(false);
      const r = el.getBoundingClientRect();
      const off = r.bottom < 0 || r.top > window.innerHeight;
      setShow(off && window.scrollY > 240);
      setDir(r.bottom < 0 ? "up" : "down");
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    check();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  if (!show) return null;
  return (
    <button
      type="button"
      data-testid="life-jump-now"
      onClick={() => document.getElementById("current-chapter")?.scrollIntoView({ behavior: "smooth", block: "center" })}
      className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] right-4 z-40 rounded-full border border-gold-accent/50 bg-paper px-4 py-2 text-sm font-semibold text-gold-text shadow-lg active:scale-95"
    >
      {dir === "up" ? "↑" : "↓"} {label}
    </button>
  );
}

/** "Your story so far": two sentences on where the story has been and where it is going. */
function StoryCard({ text, t }: { text: string; t: (key: string) => string }) {
  if (!text) return null;
  return (
    <section className="rounded-2xl border border-line bg-paper px-5 py-4" data-testid="life-story">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-gold-text">{t("life5.storyTitle")}</p>
      <p className="mt-2 font-serif text-[17px] leading-relaxed text-ink">{text}</p>
    </section>
  );
}

/** Estimated timeline (birth-time range, no star): a short plain note, no drop-down. */
function ApproxNote({
  est,
  t,
}: {
  est: { uncertaintyMonths: number; split: boolean; star: string; secondStar: string | null } | null;
  t: (key: string) => string;
}) {
  if (!est) return null;
  return (
    <div className="rounded-2xl border border-line bg-paper px-4 py-3 text-sm leading-relaxed text-ink-secondary" data-testid="life-approx-note">
      <p>{fill(t("life.approxNote"), { months: Math.max(1, est.uncertaintyMonths) })}</p>
      {est.secondStar ? <p className="mt-1">{fill(t("life.approxSplit"), { star: est.star, second: est.secondStar })}</p> : null}
      {est.split ? <p className="mt-1">{t("life.approxThemes")}</p> : null}
      <p className="mt-1 text-xs text-ink-tertiary">{t("life.approxTip")}</p>
    </div>
  );
}

/** The current chapter: stage, title, the one-line beat, what it asks of you and the next turn. */
function NowCard({ c, locale, t, plain }: { c: ChapterView; locale: AppLocale; t: (key: string) => string; plain?: boolean }) {
  const ages = agesLabel(c, t);
  const lords = [c.mahadashaLord, c.antardashaLord && c.antardashaLord !== c.mahadashaLord ? c.antardashaLord : ""]
    .filter(Boolean).map((l) => (plain ? forceName(l, locale) : grahaName(l, locale))).join(" · ");
  const next = c.themeOnly ? "" : c.periodEnd ? chapterMonth(c.periodEnd, locale, c.approxDates) : "";
  return (
    <Link
      href={`/life/${c.id}`}
      prefetch
      id="current-chapter"
      data-testid="life-now"
      className="block rounded-2xl border border-gold-accent/45 bg-gradient-to-br from-paper via-paper to-gold-wash/30 px-5 py-5 shadow-[0_10px_32px_rgba(119,84,31,0.08)] transition-transform active:scale-[0.99]"
    >
      <div className="flex items-start gap-4">
        <GrahaMedallion lord={c.mahadashaLord} size="lg" shimmer />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-tertiary">
            {t("life5.nowTitle")}
            {c.lifeStage ? ` · ${t(`stage.${c.lifeStage}`)}` : ages ? ` · ${ages}` : ""}
          </p>
          <h2 className="mt-1 font-serif text-2xl font-bold leading-tight text-gold-text">{c.title}</h2>
          {c.highlight ? <p className="mt-2 text-[15px] font-medium leading-relaxed text-ink">{c.highlight}</p> : null}
        </div>
      </div>
      {c.action ? (
        <p className="mt-4 rounded-xl bg-paper/80 px-3 py-2.5 text-sm leading-relaxed text-ink-secondary" data-testid="life-now-action">
          <span className="font-semibold text-gold-text">{t("life5.nowAction")}: </span>
          {c.action}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-tertiary">
        <span>{[lords, next ? fill(t("life5.nextTurn"), { date: next }) : ""].filter(Boolean).join(" · ")}</span>
        <span className="inline-flex items-center gap-1 font-semibold text-gold-text">
          {t("life5.open")} <ChevronRight className="h-4 w-4" aria-hidden />
        </span>
      </div>
    </Link>
  );
}

/**
 * An expand/collapse choice on the Life map that survives opening a chapter and coming back
 * (sessionStorage, per account, chart in view and language; cleared when the tab session ends).
 */
function usePersistedOpen(name: string): [boolean, (v: boolean) => void] {
  const { userId, activeChartProfileId } = useAppData();
  const { locale } = useLocale();
  const key = `muh_life_open_v1:${userId ?? "anon"}:${activeChartProfileId ?? "self"}:${locale}:${name}`;
  const [open, setOpenState] = useState(false);
  useEffect(() => {
    try {
      setOpenState(sessionStorage.getItem(key) === "1");
    } catch {
      setOpenState(false);
    }
  }, [key]);
  const setOpen = (v: boolean) => {
    setOpenState(v);
    try {
      if (v) sessionStorage.setItem(key, "1");
      else sessionStorage.removeItem(key);
    } catch {}
  };
  return [open, setOpen];
}

type Arc = ReturnType<BirthPackViews["lifeArcs"]>[number];

/** v5 timeline: chapters grouped by mahadasha, each group with its one-line arc. */
function ArcTimeline({
  arcs,
  chapters,
  isPro,
  locale,
  t,
  onLocked,
  plain,
}: {
  plain?: boolean;
  arcs: Arc[];
  chapters: ChapterView[];
  isPro: boolean;
  locale: AppLocale;
  t: (key: string) => string;
  onLocked: (c: ChapterView) => void;
}) {
  const [showEarlier, setShowEarlier] = usePersistedOpen("arc-earlier");
  const bySort = new Map(chapters.map((c) => [c.sortOrder, c]));
  const groups = arcs
    .map((a) => ({ arc: a, items: a.chapterIds.map((id) => bySort.get(id)).filter((c): c is ChapterView => Boolean(c)) }))
    .filter((g) => g.items.length > 0);
  const nowIdx = groups.findIndex((g) => g.items.some((c) => c.tense === "current"));
  const firstShown = showEarlier || nowIdx <= 0 ? 0 : nowIdx;
  const hiddenCount = groups.slice(0, firstShown).reduce((n, g) => n + g.items.length, 0);
  const row = (c: ChapterView) =>
    c.kind === "summary" ? (
      <SummaryRow key={c.id} c={c} isPro={isPro} locale={locale} t={t} onLocked={onLocked} inArc />
    ) : (
      <ChapterRow key={c.id} c={c} isPro={isPro} locale={locale} t={t} onLocked={onLocked} hideAnchor />
    );
  return (
    <div className="space-y-6" data-testid="life-arcs">
      {hiddenCount > 0 ? (
        <DisclosureButton open={false} onToggle={() => setShowEarlier(true)}>
          {fill(t("life5.earlier"), { n: hiddenCount })}
        </DisclosureButton>
      ) : null}
      {groups.slice(firstShown).map(({ arc, items }) => {
        const early = arc.md === "early";
        const label = early
          ? t((arc.ageTo ?? 0) > EARLY_MAX_AGE ? "life5.arcEarlier" : "life5.arcEarly")
          : plain
            ? locale === "te" ? `“${forceName(arc.md, locale)}” కాలం` : `${forceName(arc.md, locale)} years`
            : fill(t("life5.arcMd"), { lord: grahaName(arc.md, locale) });
        const ages = arc.ageFrom != null && arc.ageTo != null ? fill(t("life5.ages"), { from: arc.ageFrom, to: arc.ageTo }) : "";
        return (
          <section key={`${arc.md}-${arc.chapterIds[0]}`} className="space-y-2" data-testid="life-arc">
            <header className="sticky top-0 z-20 -mx-5 flex items-center gap-2 border-b border-line bg-canvas px-5 py-2">
              {!early ? <span className="sign-medallion-glyph text-base text-gold-text" aria-hidden>{grahaSymbol(arc.md)}</span> : null}
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-gold-text">{label}</h2>
              {ages ? <span className="text-xs text-ink-tertiary">· {ages}</span> : null}
            </header>
            {arc.line ? <p className="px-1 text-sm italic leading-relaxed text-ink-secondary" data-testid="life-arc-line">{arc.line}</p> : null}
            <ol className="relative ml-1 border-l border-line pl-4">{items.map(row)}</ol>
          </section>
        );
      })}
    </div>
  );
}

export default function LifeIndexPage() {
  const { t, locale } = useLocale();
  const { views, loading, error, isPro, userId } = useAppData();
  const [lockedChapter, setLockedChapter] = useState<ChapterView | null>(null);
  const [showAllPast, setShowAllPast] = usePersistedOpen("past-all");
  const scrolled = useRef(false);

  // Deep links (?src=push_chapter, #now) land on the current chapter row.
  useEffect(() => {
    if (scrolled.current || !views) return;
    const wants = window.location.hash === "#now" || /src=push_chapter/.test(window.location.search);
    if (!wants) return;
    scrolled.current = true;
    requestAnimationFrame(() =>
      document.getElementById("current-chapter")?.scrollIntoView({ block: "center" }),
    );
  }, [views]);

  if (loading && !views) return <LoadingState message={t("life.loading")} />;
  if (error || !views) {
    return <ReadingUnavailable title={t("life.title")} />;
  }
  const arcs = views.lifeArcs();
  const v7 = v7User(userId) ? views.v7 : null;
  // MUH-16 Life map Vedic Guide (t169u): Mahadasha flow with planet glyphs; supersedes life.pro when present.
  if (v7?.life?.guide?.mds?.length) return <LifeGuide g={v7.life.guide} />;
  // MUH-16 Life map Pro (t163u): rule-driven timeline when content.v7.life.pro exists; else the v7.2 map.
  if (v7?.life?.pro?.phases?.length) return <LifePro p={v7.life.pro} />;
  // MUH-16 v7.1: the whole map (every chapter, both languages) comes from the saved v7 life.
  if (v7?.life?.chapters?.[0]?.title) {
    return <LifeV7 v={v7} header={<PageHeader eyebrow={t("life.atlasEyebrow")} title={t("life.atlasTitle")} className="mb-0" />} />;
  }

  const chapters = views.chapters();
  const past = chapters.filter((c) => c.tense === "past");
  const current = chapters.filter((c) => c.tense === "current");
  const future = chapters.filter((c) => c.tense === "future");
  const currentChapter = current.find((c) => c.kind === "detail") ?? current[0];
  // The early-years summary always anchors the top of the past; detailed past rows fold.
  const pastSummary = past.filter((c) => c.kind === "summary");
  const pastDetail = past.filter((c) => c.kind !== "summary");
  const hiddenPast = showAllPast ? 0 : Math.max(0, pastDetail.length - RECENT_PAST);
  const visiblePast = pastDetail.slice(hiddenPast);
  const row = (c: ChapterView) =>
    c.kind === "summary" ? (
      <SummaryRow key={c.id} c={c} isPro={isPro} locale={locale} t={t} onLocked={setLockedChapter} />
    ) : (
      <ChapterRow key={c.id} c={c} isPro={isPro} locale={locale} t={t} onLocked={setLockedChapter} />
    );

  return (
    <div className="space-y-6" data-testid="life-loaded">
      <PageHeader eyebrow={t("life.atlasEyebrow")} title={t("life.atlasTitle")} className="mb-2" />
      <Link href="/decode" className="-mt-2 inline-flex text-sm font-semibold text-gold-text underline-offset-4 hover:underline" data-testid="life-open-decode">
        {t("life.openDecode")} →
      </Link>
      <ApproxNote est={views.timelineEstimate()} t={t} />
      {arcs.length > 0 ? (
        <>
          <StoryCard text={views.lifeStory} t={t} />
          {currentChapter ? <NowCard c={currentChapter} locale={locale} t={t} plain={!!v7?.life} /> : null}
          {v7?.life ? <LifeMovesV7 v={v7} why={currentChapter?.v7Why} /> : null}
          <ArcTimeline arcs={arcs} chapters={chapters} isPro={isPro} locale={locale} t={t} onLocked={setLockedChapter} plain={!!v7?.life} />
          <GlyphLegend chapters={chapters} t={t} />
        </>
      ) : (
        <>
      {currentChapter ? (
        <Link
          href={`/life/${currentChapter.id}`}
          prefetch
          className="block rounded-2xl transition-transform active:scale-[0.99]"
        >
          <ChapterHeroCard
            chapter={{
              ...currentChapter,
              periodLabel: chapterPeriod(currentChapter, locale),
            }}
            currentLabel={t("life.currentBadge")}
          />
        </Link>
      ) : null}
      {v7?.life ? <LifeMovesV7 v={v7} why={currentChapter?.v7Why} /> : null}

      <GlyphLegend chapters={chapters} t={t} />

      {past.length > 0 || current.length > 0 ? (
        <SpineSection label={`${t("life.spinePast")} · ${t("life.spineCurrent")}`}>
          {pastSummary.map(row)}
          {hiddenPast > 0 ? (
            <li className="pb-3">
              <DisclosureButton open={false} onToggle={() => setShowAllPast(true)}>
                {fill(t("life.earlierCount"), { n: hiddenPast })}
              </DisclosureButton>
            </li>
          ) : null}
          {visiblePast.map(row)}
          {current.map(row)}
        </SpineSection>
      ) : null}

      {future.length > 0 ? (
        <SpineSection label={t("life.spineAhead")}>{future.map(row)}</SpineSection>
      ) : null}

        </>
      )}

      <CertaintyLine />

      <JumpToNow label={t("life.jumpNow")} />

      <UpgradeSheet
        open={lockedChapter !== null}
        onClose={() => setLockedChapter(null)}
        chapterLabel={
          lockedChapter
            ? chapterPeriod(lockedChapter, locale)
            : undefined
        }
      />
    </div>
  );
}
