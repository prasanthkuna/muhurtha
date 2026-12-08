"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "@/components/celestial/muh-icon";
import { useLocale } from "@/context/locale-context";
import { cn } from "@/components/ui/cn";
import { v7MonthYear, type V7Chapter, type V7View } from "@/lib/v7";
import { ShareUnit } from "@/components/share/share-unit";
import { IconMedallion } from "./icons";
import { useV7Copy, useV7Label, v7Tile, WhyChip, WhyProvider } from "./why";

const fillN = (s: string, n: number | string) => s.replace("{n}", String(n));
const ages = (ch: V7Chapter) => (ch.age_from == null ? "" : ch.age_to != null && ch.age_to !== ch.age_from ? `${ch.age_from}–${ch.age_to}` : `${ch.age_from}`);
const span = (ch: V7Chapter, locale: string) => [v7MonthYear(ch.start_iso, locale), v7MonthYear(ch.end_iso, locale)].filter(Boolean).join(" – ");
const monthsLeft = (ch: V7Chapter) => (ch.end_iso ? Math.max(0, Math.round((new Date(ch.end_iso).getTime() - Date.now()) / (30.44 * 86400000))) : 0);
const progress = (ch: V7Chapter) => {
  if (!ch.start_iso || !ch.end_iso) return 0;
  const a = new Date(ch.start_iso).getTime(), b = new Date(ch.end_iso).getTime();
  return Math.min(100, Math.max(0, Math.round(((Date.now() - a) / Math.max(1, b - a)) * 100)));
};
export const v7ChapterHref = (id: number) => `/life/v7-${id}`;

/** MUH-16 v7 Life map: the three life areas the current chapter moves, each grounded, with its why. */
export function LifeMovesV7({ v, why }: { v: V7View; why?: string[] }) {
  const c = useV7Copy();
  const label = useV7Label();
  const moves = v.life?.moves ?? [];
  if (!moves.length) return null;
  return (
    <WhyProvider>
      <section className={v7Tile} data-testid="v7-life-moves">
        <div className="flex items-center justify-between gap-2">
          <p className={label}>{c("moves")}</p>
          <WhyChip why={why ?? [...new Set(moves.flatMap((m) => m.why ?? []))].slice(0, 4)} />
        </div>
        <ul className="mt-3 space-y-3">
          {moves.map((m) => (
            <li key={m.topic_id} className="flex gap-3">
              <IconMedallion kind="topic" id={m.topic_id} size="sm" className="mt-0.5" />
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-ink">{m.name}</p>
                <p className="text-[15px] leading-relaxed text-ink-secondary">{m.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </WhyProvider>
  );
}

function Row({ ch, locale, dim = false }: { ch: V7Chapter; locale: string; dim?: boolean }) {
  const c = useV7Copy();
  const cur = ch.tense === "current";
  return (
    <Link
      href={v7ChapterHref(ch.chapter_id)}
      id={cur ? "current-chapter" : undefined}
      data-testid={`v7-chapter-row-${ch.chapter_id}`}
      className={cn("flex gap-3 rounded-2xl border px-4 py-3 transition-colors", cur ? "border-gold-accent bg-gold-wash/30" : "border-line bg-paper", dim ? "opacity-80" : "")}
    >
      <IconMedallion kind="force" id={ch.ad || ch.md || ""} size="md" active={cur} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-semibold text-ink-tertiary">
          {cur ? <span className="mr-1.5 rounded-full bg-gold-accent px-1.5 py-0.5 text-[11px] text-paper">{c("now")}</span> : null}
          {ages(ch) ? `${c("age")} ${ages(ch)} · ` : ""}{span(ch, locale)}
        </p>
        <p className="mt-0.5 font-serif text-[17px] leading-snug text-ink">{ch.title}</p>
        <p className="mt-0.5 text-[14px] leading-relaxed text-ink-secondary">{ch.text}</p>
      </div>
      <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-gold-text" aria-hidden />
    </Link>
  );
}

function StageRow({ label, chs, locale }: { label: string; chs: V7Chapter[]; locale: string }) {
  const c = useV7Copy();
  const [open, setOpen] = useState(false);
  const a = chs[0], b = chs[chs.length - 1];
  return (
    <div className="rounded-2xl border border-line bg-paper" data-testid="v7-stage-row">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <span className="flex -space-x-1">
          {chs.slice(0, 3).map((x) => <IconMedallion key={x.chapter_id} kind="force" id={x.ad || x.md || ""} size="xs" className="bg-paper" />)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-semibold text-ink-tertiary">{c("age")} {a.age_from}–{b.age_to} · {fillN(c("chaptersN"), chs.length)}</span>
          <span className="block font-serif text-[17px] text-ink">{label}</span>
          <span className="block text-[13px] leading-snug text-ink-secondary">{chs.map((x) => x.title).join(" · ")}</span>
        </span>
        <ChevronRight className={cn("h-4 w-4 shrink-0 text-gold-text transition-transform", open ? "rotate-90" : "")} aria-hidden />
      </button>
      {open ? <div className="space-y-2 border-t border-line p-2">{chs.map((x) => <Row key={x.chapter_id} ch={x} locale={locale} dim />)}</div> : null}
    </div>
  );
}

/** MUH-16 v7.1 Life map: now card → what it moves → every chapter (ages 12–30 grouped in three life stages; tap for the sheet). */
export function LifeV7({ v, header }: { v: V7View; header?: React.ReactNode }) {
  const { locale } = useLocale();
  const c = useV7Copy();
  const label = useV7Label();
  const L = v.life!;
  const chs = [...L.chapters].sort((a, b) => a.chapter_id - b.chapter_id);
  const cur = chs.find((x) => x.chapter_id === L.current_chapter_id) ?? chs.find((x) => x.tense === "current");
  const grouped = new Set((L.stages ?? []).flatMap((s) => s.chapter_ids));
  const pastRest = chs.filter((x) => x.tense === "past" && !grouped.has(x.chapter_id));
  const earlySummary = pastRest.filter((x) => x.kind === "summary");
  const pastDetail = pastRest.filter((x) => x.kind !== "summary");
  const future = chs.filter((x) => x.tense === "future");
  return (
    <div className="space-y-5" data-testid="life-loaded" data-life-version="v7">
      {header}
      {cur ? (
        <ShareUnit source="life" line={cur.text || cur.title || ""} planet={cur.ad || cur.md}>
        <Link href={v7ChapterHref(cur.chapter_id)} className="relative block overflow-hidden rounded-2xl border border-gold-accent/40 bg-gradient-to-br from-paper via-paper to-gold-wash/40 px-5 py-5" data-testid="v7-now">
          <div className="flex items-center gap-3">
            <IconMedallion kind="force" id={cur.ad || cur.md || ""} size="lg" active />
            <div className="min-w-0 pr-8">
              <p className={label}>{c("chapter")}</p>
              <p className="text-[12px] font-semibold text-ink-tertiary">{ages(cur) ? `${c("age")} ${ages(cur)} · ` : ""}{span(cur, locale)}</p>
            </div>
          </div>
          <h2 className="mt-3 font-serif text-[26px] leading-tight text-ink">{cur.title}</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">{cur.text}</p>
          <div className="mt-4">
            <div className="h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-gold-accent" style={{ width: `${progress(cur)}%` }} /></div>
            <div className="mt-1.5 flex items-center justify-between text-[12px] font-semibold">
              <span className="text-ink-tertiary">{fillN(c("monthsLeft"), monthsLeft(cur))}</span>
              <span className="text-gold-text">{c("openCh")} →</span>
            </div>
          </div>
        </Link>
        </ShareUnit>
      ) : null}
      <LifeMovesV7 v={v} />
      <section className="space-y-2" data-testid="v7-life-list">
        <p className={label}>{c("past")}</p>
        {earlySummary.map((x) => <Row key={x.chapter_id} ch={x} locale={locale} dim />)}
        {(L.stages ?? []).map((s) => {
          const xs = chs.filter((x) => s.chapter_ids.includes(x.chapter_id));
          return xs.length ? <StageRow key={s.key} label={s.label} chs={xs} locale={locale} /> : null;
        })}
        {pastDetail.map((x) => <Row key={x.chapter_id} ch={x} locale={locale} dim />)}
        {future.length ? <p className={`${label} pt-3`}>{c("future")}</p> : null}
        {future.map((x) => <Row key={x.chapter_id} ch={x} locale={locale} />)}
      </section>
    </div>
  );
}

/** MUH-16 v7.1 chapter sheet: header → the story → what it touches → helps / pinches → try (or what it taught) → next. */
export function ChapterSheetV7({ v, id, backHref = "/life" }: { v: V7View; id: number; backHref?: string }) {
  const { locale } = useLocale();
  const c = useV7Copy();
  const label = useV7Label();
  const chs = [...(v.life?.chapters ?? [])].sort((a, b) => a.chapter_id - b.chapter_id);
  const i = chs.findIndex((x) => x.chapter_id === id);
  const ch = chs[i];
  if (!ch) return null;
  const next = chs[i + 1];
  const past = ch.tense === "past";
  const cur = ch.tense === "current";
  const sh = ch.sheet;
  const topicName = (t: string) => v.decode?.topics.find((x) => x.topic_id === t)?.name ?? "";
  const paras = (sh?.story ?? "").split(/(?<=[.!?।])\s+/).filter(Boolean);
  const half = Math.ceil(paras.length / 2);
  return (
    <WhyProvider>
      <div className="space-y-4" data-testid="v7-chapter-sheet">
        <Link href={backHref} className="inline-flex items-center gap-1 text-sm font-semibold text-gold-text"><ChevronLeft className="h-4 w-4" aria-hidden />{c("lifeBack")}</Link>
        <ShareUnit source="life" line={ch.text || ch.title || ""} planet={ch.ad || ch.md}>
        <section className={cn("rounded-2xl border px-5 py-5", cur ? "border-gold-accent/50 bg-gradient-to-br from-paper via-paper to-gold-wash/40" : "border-line bg-paper")}>
          <div className="flex items-center gap-3">
            <IconMedallion kind="force" id={ch.ad || ch.md || ""} size="lg" active={cur} />
            <div className="min-w-0 pr-8">
              <p className={label}>{cur ? c("chapter") : past ? c("past") : c("future")}</p>
              <p className="text-[12px] font-semibold text-ink-tertiary">{ages(ch) ? `${c("age")} ${ages(ch)} · ` : ""}{span(ch, locale)}</p>
            </div>
          </div>
          <h1 className="mt-3 font-serif text-[26px] leading-tight text-ink">{ch.title}</h1>
          <p className="mt-2 text-[16px] leading-relaxed text-ink">{ch.text}</p>
          {cur ? (
            <div className="mt-4">
              <div className="h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-gold-accent" style={{ width: `${progress(ch)}%` }} /></div>
              <p className="mt-1.5 text-[12px] font-semibold text-ink-tertiary">{fillN(c("monthsLeft"), monthsLeft(ch))}</p>
            </div>
          ) : null}
        </section>
        </ShareUnit>
        {sh ? (
          <ShareUnit source="life" line={paras[0] ?? ""} planet={ch.ad || ch.md}>
          <section className={v7Tile} data-testid="v7-sheet-story">
            <div className="flex items-center justify-between gap-2 pr-9">
              <p className={label}>{c("story")}</p>
              <WhyChip why={[...new Set([...(sh.why ?? []), ...(ch.why ?? [])])].slice(0, 4)} />
            </div>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">{paras.slice(0, half).join(" ")}</p>
            {paras.length > 2 ? <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">{paras.slice(half).join(" ")}</p> : null}
          </section>
          </ShareUnit>
        ) : null}
        {ch.topics?.length ? (
          <section className={v7Tile} data-testid="v7-sheet-topics">
            <p className={label}>{c("touches")}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {ch.topics.map((t) => topicName(t) ? (
                <span key={t} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-[13px] font-semibold text-ink">{topicName(t)}</span>
              ) : null)}
            </div>
          </section>
        ) : null}
        {sh ? (
          <div className="grid grid-cols-2 gap-2" data-testid="v7-sheet-helps">
            <section className="rounded-2xl border border-line bg-paper px-3 py-3">
              <p className="text-[13px] font-semibold text-gold-text">{past ? c("helped") : c("helps")}</p>
              <ul className="mt-1.5 space-y-1">{sh.helps.map((x, k) => <li key={k} className="text-[14px] leading-snug text-ink">{x}</li>)}</ul>
            </section>
            <section className="rounded-2xl border border-line bg-paper px-3 py-3">
              <p className="text-[13px] font-semibold text-warning-ink">{past ? c("pinched") : c("pinches")}</p>
              <ul className="mt-1.5 space-y-1">{sh.pinches.map((x, k) => <li key={k} className="text-[14px] leading-snug text-ink">{x}</li>)}</ul>
            </section>
          </div>
        ) : null}
        {sh?.try ? (
          <section className="rounded-2xl border border-gold-accent/40 bg-gold-wash/30 px-4 py-3" data-testid="v7-sheet-try">
            <p className={label}>{past ? c("taught") : c("tryThis")}</p>
            <p className="mt-1 text-[15px] font-medium leading-relaxed text-ink">{sh.try}</p>
          </section>
        ) : null}
        {cur ? <LifeMovesV7 v={v} /> : null}
        {next ? (
          <Link href={v7ChapterHref(next.chapter_id)} className="flex items-center gap-3 rounded-2xl border border-dashed border-line bg-paper px-4 py-3" data-testid="v7-sheet-next">
            <IconMedallion kind="force" id={next.ad || next.md || ""} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] font-semibold text-ink-tertiary">{c("nextCh")}{ages(next) ? ` · ${c("age")} ${ages(next)}` : ""}</span>
              <span className="block text-[15px] font-medium text-ink">{next.title}</span>
            </span>
            <ChevronRight className="h-4 w-4 text-gold-text" aria-hidden />
          </Link>
        ) : null}
      </div>
    </WhyProvider>
  );
}

/** Plain "why" lines under a chapter on its detail page (old v7 data). */
export function ChapterWhyV7({ why }: { why?: string[] }) {
  const c = useV7Copy();
  const label = useV7Label();
  if (!why?.length) return null;
  return (
    <section className={v7Tile} data-testid="v7-chapter-why">
      <p className={label}>{c("whyTitle")}</p>
      <ul className="mt-2 space-y-1.5">
        {why.map((w, i) => <li key={i} className="flex gap-2 text-[15px] leading-relaxed text-ink-secondary"><span className="text-gold-text">•</span>{w}</li>)}
      </ul>
    </section>
  );
}
