"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight } from "@/components/celestial/muh-icon";
import { OrbitBackdrop } from "@/components/celestial/orbit-backdrop";
import { LuckyStrip } from "@/components/editorial/lucky-strip";
import { ShareUnit } from "@/components/share/share-unit";
import type { CardData } from "@/lib/share/card-types";
import { useLocale } from "@/context/locale-context";
import { clip } from "@/lib/share/builders";
import { DECODE6_JUMPS, orderedTopics, topicLine, weekLine, type Decode6Topic, type Decode6View } from "@/lib/decode6";
import type { NatalLuckInfo } from "@/lib/types";

/** Plain labels for the Lucky tile on Decode v6 (no sign tables, no borrowed English in Telugu). */
const LUCK_LABELS = {
  "luck.title": "d6.luckTitle",
  "luck.associationNote": "d6.luckNote",
  "luck.numbers": "d6.luckNumbers",
  "luck.days": "d6.luckDays",
  "luck.colours": "d6.luckColours",
} as const;

const tile = "rounded-[1.25rem] border border-line bg-paper shadow-card px-4 py-4";
const labelEn = "text-xs font-semibold uppercase tracking-[0.12em] text-gold-text";
// Letter-spacing breaks Telugu/Hindi conjuncts: plain weight only for those scripts.
const labelIndic = "text-small font-semibold text-gold-text";
const useLabel = () => (useLocale().locale === "en" ? labelEn : labelIndic);
/** The row already says "This week": drop a repeated lead-in from the action text. */
export function stripWeekLead(s: string): string {
  const t = (s ?? "").replace(/^\s*(this week[,:]?|ఈ వారం[,:]?|इस हफ़्ते[,:]?)\s+/i, "");
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : s;
}

/**
 * Decode v6 (MUH-12) as one story: hook → lucky → this week → outside / inside / core →
 * the misread twist → superpower & trap → life topics → chapter → share.
 * No ratings, numbers or chart terms; renders only when the reading has decode6.
 */
export function DecodeV6({ d6, luck, footer }: { d6: Decode6View; luck: NatalLuckInfo | null; footer?: React.ReactNode }) {
  const { t } = useLocale();
  const label = useLabel();
  const p = d6.profile;
  const week = weekLine(p.week_lines);
  const buildFull = (): CardData | null => ({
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
          });

  return (
    <div className="space-y-5" data-testid="decode-loaded" data-decode-version="v6">
      {/* Hook: who you are */}
      <ShareUnit source="decode" title={p.title} line={p.one_liner || p.title} planet="Moon" sheet={{ type: "decode", build: buildFull }}>
      <section
        data-testid="decode6-hero"
        className="relative overflow-hidden rounded-2xl border border-gold-accent/35 bg-gradient-to-br from-paper via-paper to-gold-wash/30 px-5 py-6 shadow-[0_10px_32px_rgba(119,84,31,0.08)]"
      >
        <OrbitBackdrop />
        <div className="relative space-y-2">
          <p className="pr-10 text-xs font-semibold uppercase tracking-[0.14em] text-ink-tertiary">{t("d6.eyebrow")}</p>
          <h1 className="font-serif text-display leading-tight text-ink">{p.title}</h1>
          <p className="text-lead leading-relaxed text-ink-secondary">{p.one_liner}</p>
          {p.why ? <p className="pt-1 text-sm leading-relaxed text-ink-tertiary" data-testid="decode6-why">{p.why}</p> : null}
        </div>
      </section>
      </ShareUnit>

      {luck ? <LuckyStrip luck={luck} compact showMedallion={false} labels={LUCK_LABELS} /> : null}

      {week ? (
        <section className={tile} data-testid="decode6-week">
          <div className="flex items-baseline justify-between gap-2">
            <p className={label}>{t("d6.week")}</p>
            <p className="text-xs text-ink-tertiary">{t("d6.weekNote")}</p>
          </div>
          <p className="mt-2 text-lead font-medium leading-relaxed text-ink">{week}</p>
        </section>
      ) : null}

      {/* The story: outside → inside → core, one card read top to bottom */}
      <section className={`${tile} space-y-4`} data-testid="decode6-sides">
        <h2 className="font-serif text-xl text-ink">{t("d6.sides")}</h2>
        {(["outer", "inner", "core"] as const).map((k) => {
          const s = p.sides[k];
          if (!s) return null;
          return (
            <div key={k} className="border-l-2 border-gold-accent/50 pl-3" data-testid={`decode6-side-${k}`}>
              <p className={label}>{t(`d6.${k}`)}</p>
              <p className="mt-0.5 text-lead font-semibold leading-snug text-ink">{s.headline}</p>
              <p className="mt-1 text-body leading-relaxed text-ink-secondary">{s.text}</p>
            </div>
          );
        })}
      </section>

      {/* The twist */}
      <section className={tile} data-testid="decode6-misread">
        <p className={label}>{t("d6.misread")}</p>
        <p className="mt-2 text-body text-ink-tertiary line-through decoration-ink-tertiary/40">{p.misread.seen_as}</p>
        <p className="mt-1 text-lead font-medium leading-relaxed text-ink">{p.misread.really}</p>
      </section>

      {/* Gift and shadow */}
      <ShareUnit source="decode" title={t("d6.superpower")} line={p.superpower} planet="Sun" sheet={{ type: "decode", build: buildFull }}>
      <section className={`${tile} space-y-3`} data-testid="decode6-trio">
        <div className="pr-8"><Row title={t("d6.superpower")} body={p.superpower} /></div>
        {p.hidden_strength ? <Row title={t("d6.hidden")} body={p.hidden_strength} /> : null}
        <div>
          <p className={label}>{t("d6.trap")}</p>
          <p className="mt-1 text-body leading-relaxed text-ink-secondary">{p.trap}</p>
          {p.trap_fix ? (
            <p className="mt-1 text-sm leading-relaxed text-ink">
              <span className="font-semibold text-gold-text">{t("d6.try")}: </span>
              {p.trap_fix}
            </p>
          ) : null}
        </div>
      </section>
      </ShareUnit>

      <Topics d6={d6} />

      {p.chapter_line ? (
        <Link href="/life" data-testid="decode6-chapter" className={`${tile} flex items-center justify-between gap-3 transition-colors hover:border-gold-accent/40`}>
          <div className="min-w-0">
            <p className={label}>{t("d6.chapter")}</p>
            <p className="mt-1 text-body leading-relaxed text-ink">{p.chapter_line}</p>
            <p className="mt-2 text-sm font-medium text-gold-text">{t("d6.openLife")}</p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-gold-text" aria-hidden />
        </Link>
      ) : null}

      {footer}
    </div>
  );
}

function Row({ title, body }: { title: string; body: string }) {
  const label = useLabel();
  if (!body) return null;
  return (
    <div>
      <p className={label}>{title}</p>
      <p className="mt-1 text-body leading-relaxed text-ink-secondary">{body}</p>
    </div>
  );
}

function TopicText({ topic }: { topic: Decode6Topic }) {
  const { t } = useLocale();
  return (
    <>
      {!topic.line && topic.headline ? <span className="block text-body font-medium leading-snug text-ink">{topic.headline}</span> : null}
      <span className="block text-body leading-relaxed text-ink-secondary">{topicLine(topic)}</span>
      {!topic.line && topic.action ? (
        <span className="mt-1 block text-sm text-ink">
          <span className="font-semibold text-gold-text">{t("d6.thisWeek")}: </span>
          {stripWeekLead(topic.action)}
        </span>
      ) : null}
    </>
  );
}

/** Life topics: the four busiest as cards, the rest as a compact list; Work/Money/Love jump links. */
function Topics({ d6 }: { d6: Decode6View }) {
  const { t } = useLocale();
  const label = useLabel();
  const items = orderedTopics(d6);
  const names = d6.topic_names ?? {};
  const [flash, setFlash] = useState<string | null>(null);
  const jump = (id: string) => {
    setFlash(id);
    requestAnimationFrame(() => document.getElementById(`d6-topic-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
    window.setTimeout(() => setFlash(null), 1600);
  };
  const busy = items.filter((x) => x.open);
  const rest = items.filter((x) => !x.open);
  const ring = (id: string) => (flash === id ? "ring-2 ring-gold-accent/60" : "");
  return (
    <section className="space-y-3" data-testid="decode6-topics">
      <div>
        <h2 className="font-serif text-xl text-ink">{t("d6.shine")}</h2>
        <p className="mt-1 text-sm text-ink-tertiary">{t("d6.shineSub")}</p>
      </div>
      <div className="flex flex-wrap gap-2" data-testid="decode6-jumps">
        {DECODE6_JUMPS.filter((j) => items.some((x) => x.topic.topic_id === j.topic)).map((j) => (
          <button key={j.topic} type="button" onClick={() => jump(j.topic)} className="min-h-9 rounded-full border border-gold-accent/40 bg-gold-wash/40 px-4 py-1 text-sm font-semibold text-gold-text">
            {t(j.key)}
          </button>
        ))}
      </div>
      {busy.length ? <p className="pt-1 text-xs font-semibold text-ink-tertiary">{t("d6.nowBusy")}</p> : null}
      <div className="grid gap-2">
        {busy.map(({ topic }) => (
          <div key={topic.topic_id} id={`d6-topic-${topic.topic_id}`} data-testid={`decode6-topic-${topic.topic_id}`} data-open="1" className={`scroll-mt-20 rounded-2xl border border-gold-accent/30 bg-paper px-4 py-3 transition-shadow ${ring(topic.topic_id)}`}>
            <p className={label}>{names[topic.topic_id] ?? topic.topic_id}</p>
            <div className="mt-1"><TopicText topic={topic} /></div>
          </div>
        ))}
      </div>
      {rest.length ? (
        <div className="rounded-[1.25rem] border border-line bg-paper shadow-card" data-testid="decode6-rest">
          <p className="px-4 pt-3 text-xs font-semibold text-ink-tertiary">{t("d6.restTopics")}</p>
          <ul className="divide-y divide-line">
            {rest.map(({ topic }) => (
              <li key={topic.topic_id} id={`d6-topic-${topic.topic_id}`} data-testid={`decode6-topic-${topic.topic_id}`} data-open="0" className={`scroll-mt-20 px-4 py-3 transition-shadow ${ring(topic.topic_id)}`}>
                <p className="text-small font-semibold text-ink">{names[topic.topic_id] ?? topic.topic_id}</p>
                <div className="mt-0.5"><TopicText topic={topic} /></div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
