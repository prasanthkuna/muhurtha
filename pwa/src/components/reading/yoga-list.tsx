"use client";

import Link from "next/link";
import { GrahaChip } from "@/components/celestial/graha-icon";
import { YogaMark } from "@/components/celestial/marks";
import type { BookYoga, Consultation } from "@/lib/consultation";
import type { Highlight } from "./rashi-chart";
import { tr, type Loc } from "./labels";
import { ShareCardButton } from "@/components/share/share-button";
import { clip } from "@/lib/share/builders";
import { shareActionLabel } from "@/lib/share/card-types";

export type ReadingPeriod = { md?: string; ad?: string };

export function YogaList({
  book,
  loc,
  period,
  onShow,
  activeKey,
  allowShare = false,
}: {
  book: Consultation;
  loc: Loc;
  period?: ReadingPeriod;
  onShow: (h: NonNullable<Highlight>, key: string) => void;
  activeKey: string | null;
  allowShare?: boolean;
}) {
  const yogas = book.yogas ?? [];
  if (!yogas.length) return null;
  const live = (y: BookYoga) => !!period && y.planets.some((p) => p === period.ad || p === period.md);
  return (
    <section id="patterns" tabIndex={-1} aria-labelledby="yogas-title" className="scroll-mt-20 space-y-3" data-testid="reading-yogas">
      <div className="px-1">
        <h2 id="yogas-title" className="font-serif text-xl text-ink">
          {tr(loc, "yogasTitle")}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-secondary">{tr(loc, "yogasLead")}</p>
      </div>
      <ul className="space-y-3">
        {yogas.map((y) => (
          <li key={y.key + y.planets.join()} className="rounded-[1.25rem] border border-line bg-paper shadow-card p-4">
            <div className="flex items-start justify-between gap-3">
              <h3 className="flex items-start gap-2.5 font-serif text-lg font-medium leading-snug text-ink">
                <YogaMark className="mt-1.5 text-gold-accent" size={18} />
                <span>{y.name}</span>
              </h3>
              {allowShare ? <ShareCardButton type="decode" source="yoga" variant="icon" label={shareActionLabel("yoga",loc)} build={() => ({
                title:y.name, body:clip(y.meaning,220), subtitle:clip(y.limit,90), glyph:"lotus",
              })} /> : null}
            </div>
            <p className="mt-1.5 text-body leading-relaxed text-ink">{y.meaning}</p>
            <div className="mt-2 space-y-2 border-t border-line pt-2 text-sm leading-relaxed text-ink-secondary">
              <p>
                <span className="font-semibold text-gold-text">{tr(loc, "yogaWhy")}: </span>
                {y.rule}
              </p>
              {y.limit ? (
                <p>
                  <span className="font-semibold text-gold-text">{tr(loc, "yogaLimit")}: </span>
                  {y.limit}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {y.planets.map((p) => (
                  <GrahaChip key={p} graha={p} locale={loc} size={16} />
                ))}
              </div>
            </div>
            {live(y) ? (
              <p className="mt-2 rounded-xl bg-gold-wash px-3 py-1.5 text-sm text-ink">
                <span className="font-semibold text-gold-text">{tr(loc, "yogaNow")}. </span>
                <Link href="/life" className="inline-flex min-h-11 items-center font-semibold text-gold-text underline-offset-2 hover:underline">
                  {tr(loc, "yogaNowTail")} →
                </Link>
              </p>
            ) : null}
            <button
              type="button"
              aria-pressed={activeKey === y.key}
              onClick={() => onShow({ label: y.name, houses: y.houses, planets: y.planets }, y.key)}
              className="mt-2 min-h-11 rounded-full border border-line px-4 text-small font-medium text-gold-text hover:border-gold-accent/60 aria-pressed:border-gold-accent aria-pressed:bg-gold-wash"
            >
              {tr(loc, "yogaHighlight")}
            </button>
          </li>
        ))}
      </ul>
      <p className="px-1 text-small leading-relaxed text-ink-tertiary">{tr(loc, "yogaStanding")}</p>
    </section>
  );
}
