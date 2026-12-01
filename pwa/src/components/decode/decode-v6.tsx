"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight } from "@/components/celestial/muh-icon";
import { OrbitBackdrop } from "@/components/celestial/orbit-backdrop";
import { LuckyStrip } from "@/components/editorial/lucky-strip";
import { ShareCardButton } from "@/components/share/share-button";
import { useLocale } from "@/context/locale-context";
import { clip } from "@/lib/share/builders";
import { DECODE6_JUMPS, orderedTopics, weekLine, type Decode6Side, type Decode6View } from "@/lib/decode6";
import type { NatalLuckInfo } from "@/lib/types";

/** Plain labels for the Lucky tile on Decode v6 (no sign tables, no borrowed English in Telugu). */
const LUCK_LABELS = {
  "luck.title": "d6.luckTitle",
  "luck.associationNote": "d6.luckNote",
  "luck.numbers": "d6.luckNumbers",
  "luck.days": "d6.luckDays",
  "luck.colours": "d6.luckColours",
} as const;

const tile = "rounded-2xl border border-line bg-paper px-4 py-4";
const labelEn = "text-xs font-semibold uppercase tracking-[0.12em] text-gold-text";
// Letter-spacing breaks Telugu/Hindi conjuncts: plain weight only for those scripts.
const labelIndic = "text-[13px] font-semibold text-gold-text";
const useLabel = () => (useLocale().locale === "en" ? labelEn : labelIndic);
/** The row already says "This week": drop a repeated lead-in from the action text. */
export function stripWeekLead(s: string): string {
  const t = (s ?? "").replace(/^\s*(this week[,:]?|ఈ వారం[,:]?|इस हफ़्ते[,:]?)\s+/i, "");
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : s;
}

/**
 * Decode v6 (MUH-12): who you are → lucky → this week → three sides → misread →
 * superpower/hidden/trap → where you shine (12 life topics) → chapter → share.
 * No ratings, numbers or chart terms; renders only when the reading has decode6.
 */
export function DecodeV6({ d6, luck, footer }: { d6: Decode6View; luck: NatalLuckInfo | null; footer?: React.ReactNode }) {
  const { t } = useLocale();
  const label = useLabel();
  const p = d6.profile;
  const names = d6.topic_names ?? {};
  const week = weekLine(p.week_lines);

  return (
    <div className="space-y-6" data-testid="decode-loaded" data-decode-version="v6">
      {/* 1. Who you are */}
      <section
        data-testid="decode6-hero"
        className="relative overflow-hidden rounded-2xl border border-gold-accent/35 bg-gradient-to-br from-paper via-paper to-gold-wash/30 px-5 py-5 shadow-[0_10px_32px_rgba(119,84,31,0.08)]"
      >
        <OrbitBackdrop />
        <div className="relative space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-tertiary">{t("d6.eyebrow")}</p>
          <h1 className="font-serif text-[26px] leading-tight text-ink">{p.title}</h1>
          <p className="text-[15px] leading-relaxed text-ink-secondary">{p.one_liner}</p>
          {p.why ? (
            <p className="border-l-2 border-gold-accent/60 pl-3 text-sm leading-relaxed text-ink-secondary" data-testid="decode6-why">
              <span className="font-semibold text-gold-text">{t("why.fits")}: </span>
              {p.why}
            </p>
          ) : null}
        </div>
      </section>

      {/* 2. Lucky */}
      {luck ? <LuckyStrip luck={luck} compact showMedallion={false} labels={LUCK_LABELS} /> : null}

      {/* 3. This week */}
      {week ? (
        <section className={tile} data-testid="decode6-week">
          <div className="flex items-baseline justify-between gap-2">
            <p className={label}>{t("d6.week")}</p>
            <p className="text-[11px] text-ink-tertiary">{t("d6.weekNote")}</p>
          </div>
          <p className="mt-2 text-[16px] font-medium leading-relaxed text-ink">{week}</p>
        </section>
      ) : null}

      {/* 4. Your three sides */}
      <section className="space-y-3" data-testid="decode6-sides">
        <h2 className="font-serif text-xl text-ink">{t("d6.sides")}</h2>
        <SideCard k="outer" side={p.sides.outer} names={names} />
        <SideCard k="inner" side={p.sides.inner} names={names} />
        <SideCard k="core" side={p.sides.core} names={names} />
      </section>

      {/* 5. People often misread you */}
      <section className={tile} data-testid="decode6-misread">
        <h2 className="font-serif text-lg text-ink">{t("d6.misread")}</h2>
        <p className="mt-3 text-sm text-ink-tertiary">
          <span className="font-semibold">{t("d6.theyThink")}: </span>
          {p.misread.seen_as}
        </p>
        <p className="mt-2 text-[15px] leading-relaxed text-ink">
          <span className="font-semibold text-gold-text">{t("d6.actually")}: </span>
          {p.misread.really}
        </p>
      </section>

      {/* 6. Superpower / hidden strength / trap */}
      <section className="grid gap-3" data-testid="decode6-trio">
        <Mini title={t("d6.superpower")} body={p.superpower} accent />
        <Mini title={t("d6.hidden")} body={p.hidden_strength} accent />
        <div className={`${tile} border-l-4 border-l-line`}>
          <p className={label}>{t("d6.trap")}</p>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">{p.trap}</p>
          {p.trap_fix ? (
            <p className="mt-2 text-sm leading-relaxed text-ink">
              <span className="font-semibold text-gold-text">{t("d6.try")}: </span>
              {p.trap_fix}
            </p>
          ) : null}
        </div>
      </section>

      {/* 7. Where you shine */}
      <Topics d6={d6} />

      {/* 8. Your chapter now */}
      {p.chapter_line ? (
        <Link href="/life" data-testid="decode6-chapter" className={`${tile} flex items-center justify-between gap-3 transition-colors hover:border-gold-accent/40`}>
          <div className="min-w-0">
            <p className={label}>{t("d6.chapter")}</p>
            <p className="mt-1 text-[15px] leading-relaxed text-ink">{p.chapter_line}</p>
            <p className="mt-2 text-sm font-medium text-gold-text">{t("d6.openLife")}</p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-gold-text" aria-hidden />
        </Link>
      ) : null}

      {/* 9. Share */}
      <div className="flex justify-end border-t border-line pt-4" data-testid="decode-share-row">
        <ShareCardButton
          type="decode"
          build={() => ({
            title: clip(p.title, 88) ?? t("nav.decode"),
            subtitle: clip(p.share_line || p.one_liner, 68),
            body: clip(
              [
                `${t("d6.shareOuter")}: ${p.sides.outer.headline}`,
                `${t("d6.shareInner")}: ${p.sides.inner.headline}`,
                `${t("d6.shareCore")}: ${p.sides.core.headline}`,
              ].join("\n"),
              290,
            ),
            glyph: "decode",
          })}
        />
      </div>
      {footer}
    </div>
  );
}

function SideCard({ k, side, names }: { k: "outer" | "inner" | "core"; side: Decode6Side; names: Record<string, string> }) {
  const { t } = useLocale();
  const label = useLabel();
  if (!side) return null;
  // shows_in is a topic id when the model echoes one, otherwise a short plain phrase.
  const named = names[side.shows_in];
  const phrase = (side.shows_in ?? "").trim();
  const where = named ? `${t("d6.showsIn")}: ${named}` : phrase ? phrase.charAt(0).toUpperCase() + phrase.slice(1) : "";
  return (
    <div className={tile} data-testid={`decode6-side-${k}`}>
      <p className={label}>{t(`d6.${k}`)}</p>
      <p className="mt-1 font-serif text-lg leading-snug text-ink">{side.headline}</p>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">{side.text}</p>
      {where ? (
        <p className="mt-3 inline-flex rounded-full border border-gold-accent/40 bg-gold-wash/40 px-3 py-1 text-xs font-semibold text-gold-text">
          {where}
        </p>
      ) : null}
    </div>
  );
}

function Mini({ title, body, accent }: { title: string; body: string; accent?: boolean }) {
  const label = useLabel();
  if (!body) return null;
  return (
    <div className={`${tile} ${accent ? "border-l-4 border-l-gold-accent/60" : ""}`}>
      <p className={label}>{title}</p>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">{body}</p>
    </div>
  );
}

function Topics({ d6 }: { d6: Decode6View }) {
  const { t } = useLocale();
  const label = useLabel();
  const items = orderedTopics(d6);
  const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(items.map((x) => [x.topic.topic_id, x.open])));
  const names = d6.topic_names ?? {};
  const jump = (id: string) => {
    setOpen((o) => ({ ...o, [id]: true }));
    requestAnimationFrame(() => document.getElementById(`d6-topic-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  return (
    <section className="space-y-3" data-testid="decode6-topics">
      <div>
        <h2 className="font-serif text-xl text-ink">{t("d6.shine")}</h2>
        <p className="mt-1 text-sm text-ink-tertiary">{t("d6.shineSub")}</p>
      </div>
      <div className="flex flex-wrap gap-2" data-testid="decode6-jumps">
        {DECODE6_JUMPS.filter((j) => items.some((x) => x.topic.topic_id === j.topic)).map((j) => (
          <button
            key={j.topic}
            type="button"
            onClick={() => jump(j.topic)}
            className="min-h-9 rounded-full border border-gold-accent/40 bg-gold-wash/40 px-4 py-1 text-sm font-semibold text-gold-text"
          >
            {t(j.key)}
          </button>
        ))}
      </div>
      <ul className="space-y-2">
        {items.map(({ topic }) => {
          const isOpen = !!open[topic.topic_id];
          return (
            <li key={topic.topic_id} id={`d6-topic-${topic.topic_id}`} className="scroll-mt-20 rounded-2xl border border-line bg-paper" data-testid={`decode6-topic-${topic.topic_id}`} data-open={isOpen ? "1" : "0"}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen((o) => ({ ...o, [topic.topic_id]: !isOpen }))}
                className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left"
              >
                <span className="min-w-0">
                  <span className={`block ${label}`}>{names[topic.topic_id] ?? topic.topic_id}</span>
                  <span className="mt-1 block text-[15px] font-medium leading-snug text-ink">{topic.headline}</span>
                </span>
                <ChevronRight className={`mt-1 h-4 w-4 shrink-0 text-gold-text transition-transform ${isOpen ? "rotate-90" : ""}`} aria-hidden />
              </button>
              {isOpen ? (
                <div className="space-y-2 px-4 pb-4">
                  <p className="text-[15px] leading-relaxed text-ink-secondary">{topic.body}</p>
                  {topic.action ? (
                    <p className="rounded-xl bg-gold-wash/30 px-3 py-2 text-sm leading-relaxed text-ink">
                      <span className="font-semibold text-gold-text">{t("d6.thisWeek")}: </span>
                      {stripWeekLead(topic.action)}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
