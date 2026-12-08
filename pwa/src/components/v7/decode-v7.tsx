"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight } from "@/components/celestial/muh-icon";
import { OrbitBackdrop } from "@/components/celestial/orbit-backdrop";
import { ShareUnit } from "@/components/share/share-unit";
import type { CardData } from "@/lib/share/card-types";
import { clip } from "@/lib/share/builders";
import { SignMedallion } from "@/components/celestial/sign-medallion";
import { type V7View } from "@/lib/v7";
import { IconMedallion } from "./icons";
import { useV7Copy, useV7Label, v7Tile as tile, WhyChip, whyOf, WhyProvider } from "./why";

export type V7Sign = { moonSignKey?: string | null; moonSymbol?: string; moonSignLabel?: string } | null | undefined;

/**
 * Decode v7 (MUH-16, owner only): one story, nothing said twice.
 * hero → three sides → the misread → what drives you → gift & trap → life areas → lucky → chapter link → share.
 * The chapter lives on the Life map and actions live on Today, so neither repeats here.
 */
export function DecodeV7({ v, chapterTitle, footer, sign }: { v: V7View; chapterTitle?: string; footer?: React.ReactNode; sign?: V7Sign }) {
  const c = useV7Copy();
  const label = useV7Label();
  const d = v.decode!;
  const buildFull = (): CardData | null => ({
              title: clip(d.title.text, 88) ?? "",
              subtitle: clip(d.share.text, 68),
              body: clip([d.sides.outer.headline, d.sides.inner.headline, d.sides.core.headline].join("\n"), 290),
              glyph: "decode",
            });
  return (
    <WhyProvider>
      <div className="space-y-5" data-testid="decode-loaded" data-decode-version="v7">
        <ShareUnit source="decode" line={d.hook.text || d.title.text} planet="Moon" sheet={{ type: "decode", build: buildFull }}>
        <section data-testid="v7-hero" className="relative overflow-hidden rounded-2xl border border-gold-accent/35 bg-gradient-to-br from-paper via-paper to-gold-wash/30 px-5 py-6 shadow-[0_10px_32px_rgba(119,84,31,0.08)]">
          <OrbitBackdrop />
          <div className="relative flex items-start gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              <p className="pr-8 text-xs font-semibold text-ink-tertiary">{c("eyebrow")}</p>
              <h1 className="font-serif text-[28px] leading-tight text-ink">{d.title.text}</h1>
            </div>
            {sign?.moonSignKey || sign?.moonSymbol ? (
              <div className="flex shrink-0 flex-col items-center gap-1" data-testid="v7-sign">
                <SignMedallion signKey={sign.moonSignKey} symbol={sign.moonSymbol} size="md" />
                {sign.moonSignLabel ? <span className="text-[12px] font-semibold text-gold-text">{sign.moonSignLabel}</span> : null}
              </div>
            ) : null}
          </div>
          <p className="relative mt-2 text-[16px] leading-relaxed text-ink-secondary">{d.hook.text} <WhyChip why={d.hook.why} /></p>
        </section>
        </ShareUnit>

        <section className={`${tile} space-y-4`} data-testid="v7-sides">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-xl text-ink">{c("sides")}</h2>
            <WhyChip why={whyOf(d.sides.outer, d.sides.inner, d.sides.core)} />
          </div>
          {(["outer", "inner", "core"] as const).map((k) => {
            const s = d.sides[k];
            return (
              <div key={k} className="border-l-2 border-gold-accent/50 pl-3" data-testid={`v7-side-${k}`}>
                <p className={label}>{c(k)}</p>
                <p className="mt-0.5 text-[16px] font-semibold leading-snug text-ink">{s.headline}</p>
                <p className="mt-1 text-[15px] leading-relaxed text-ink-secondary">{s.text}</p>
              </div>
            );
          })}
        </section>

        <section className={tile} data-testid="v7-misread">
          <p className={label}>{c("misread")}</p>
          <p className="mt-2 text-[15px] text-ink-tertiary line-through decoration-ink-tertiary/40">{d.misread.seen_as}</p>
          <p className="mt-1 text-[16px] font-medium leading-relaxed text-ink">{d.misread.really} <WhyChip why={d.misread.why} /></p>
        </section>

        <Forces v={v} />

        <ShareUnit source="decode" line={d.gift.text} planet="Sun" sheet={{ type: "decode", build: buildFull }}>
        <section className={`${tile} space-y-3`} data-testid="v7-gift-trap">
          <div>
            <div className="flex items-center justify-between gap-2 pr-9">
              <p className={label}>{c("gift")}</p>
              <WhyChip why={whyOf(d.gift, d.trap)} />
            </div>
            <p className="mt-1 text-[15px] leading-relaxed text-ink-secondary">{d.gift.text}</p>
          </div>
          <div>
            <p className={label}>{c("trap")}</p>
            <p className="mt-1 text-[15px] leading-relaxed text-ink-secondary">{d.trap.text}</p>
            <p className="mt-1 text-sm leading-relaxed text-ink"><span className="font-semibold text-gold-text">{c("fix")}: </span>{d.trap.fix}</p>
          </div>
        </section>
        </ShareUnit>

        <Topics v={v} />

        <Lucky v={v} />

        <Link href="/life#now" data-testid="v7-chapter" className={`${tile} flex items-center justify-between gap-3 transition-colors hover:border-gold-accent/40`}>
          <div className="min-w-0">
            <p className={label}>{c("chapter")}</p>
            {chapterTitle ? <p className="mt-1 text-[15px] font-medium text-ink">{chapterTitle}</p> : null}
            <p className="mt-1 text-sm font-medium text-gold-text">{c("openLife")}</p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-gold-text" aria-hidden />
        </Link>

        {footer}
      </div>
    </WhyProvider>
  );
}

function Topics({ v }: { v: V7View }) {
  const c = useV7Copy();
  const label = useV7Label();
  const d = v.decode!;
  const [open, setOpen] = useState(false);
  const top = new Set(d.top.slice(0, 4));
  const first = d.top.slice(0, 4).map((id) => d.topics.find((x) => x.topic_id === id)).filter(Boolean) as typeof d.topics;
  const rest = d.topics.filter((x) => !top.has(x.topic_id));
  return (
    <section className="space-y-2" data-testid="v7-topics">
      <h2 className="font-serif text-xl text-ink">{c("topics")}</h2>
      {first.map((t) => (
        <div key={t.topic_id} className="rounded-2xl border border-gold-accent/30 bg-paper px-4 py-3" data-testid={`v7-topic-${t.topic_id}`}>
          <p className={`${label} flex items-center gap-2`}><IconMedallion kind="topic" id={t.topic_id} size="xs" />{t.name}</p>
          <p className="mt-1 text-[15px] leading-relaxed text-ink-secondary">{t.text} <WhyChip why={t.why} /></p>
        </div>
      ))}
      {rest.length ? (
        <div className="rounded-2xl border border-line bg-paper" data-testid="v7-topics-rest">
          <button type="button" onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-between px-4 text-sm font-semibold text-ink">
            <span>{open ? c("showLess") : `${c("seeAll")} (${rest.length})`}</span>
            <ChevronRight className={`h-4 w-4 text-gold-text transition-transform ${open ? "rotate-90" : ""}`} aria-hidden />
          </button>
          {open ? (
            <ul className="divide-y divide-line border-t border-line">
              {rest.map((t) => (
                <li key={t.topic_id} className="px-4 py-3" data-testid={`v7-topic-${t.topic_id}`}>
                  <p className="flex items-center gap-2 text-[13px] font-semibold text-ink"><IconMedallion kind="topic" id={t.topic_id} size="xs" />{t.name}</p>
                  <p className="mt-0.5 text-[15px] leading-relaxed text-ink-secondary">{t.text} <WhyChip why={t.why} /></p>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function Lucky({ v }: { v: V7View }) {
  const c = useV7Copy();
  const label = useV7Label();
  const l = v.decode!.lucky;
  return (
    <section className={tile} data-testid="v7-lucky">
      <p className={label}>{c("lucky")}</p>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div><p className="text-[12px] text-ink-tertiary">{c("days")}</p><p className="mt-1 text-[15px] font-semibold text-ink">{l.days.join(", ")}</p></div>
        <div>
          <p className="text-[12px] text-ink-tertiary">{c("colours")}</p>
          <div className="mt-1 flex flex-wrap justify-center gap-1">
            {l.colours.map((x) => (
              <span key={x.name} className="inline-flex items-center gap-1 text-[14px] font-semibold text-ink"><span className="h-3 w-3 rounded-full border border-line" style={{ background: x.hex }} />{x.name}</span>
            ))}
          </div>
        </div>
        <div><p className="text-[12px] text-ink-tertiary">{c("numbers")}</p><p className="mt-1 text-[15px] font-semibold text-ink">{l.numbers.join(", ")}</p></div>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-ink-tertiary">{l.why}</p>
    </section>
  );
}

function Forces({ v }: { v: V7View }) {
  const c = useV7Copy();
  const d = v.decode!;
  const [open, setOpen] = useState(false);
  const shown = open ? d.forces : d.forces.slice(0, 3);
  return (
    <section className={tile} data-testid="v7-forces">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-serif text-xl text-ink">{c("forces")}</h2>
        <WhyChip why={whyOf(...shown)} />
      </div>
      <ul className="mt-3 space-y-3">
        {shown.map((f) => (
          <li key={f.planet} className="flex gap-3" data-testid={`v7-force-${f.planet}`}>
            <IconMedallion kind="force" id={f.planet} size="md" className="mt-0.5" />
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-ink">{f.name}</p>
              <p className="text-[15px] leading-relaxed text-ink-secondary">{f.text}</p>
            </div>
          </li>
        ))}
      </ul>
      {d.forces.length > 3 ? (
        <button type="button" onClick={() => setOpen(!open)} className="mt-3 min-h-10 text-sm font-semibold text-gold-text" data-testid="v7-forces-more">
          {open ? c("showLess") : `${c("seeAll")} (${d.forces.length})`}
        </button>
      ) : null}
    </section>
  );
}
