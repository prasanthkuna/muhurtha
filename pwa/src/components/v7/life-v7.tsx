"use client";

import { TOPIC_ICON, type V7View } from "@/lib/v7";
import { useV7Copy, useV7Label, v7Tile, WhyChip, WhyProvider } from "./why";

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
          <WhyChip why={why} />
        </div>
        <ul className="mt-3 space-y-3">
          {moves.map((m) => (
            <li key={m.topic_id} className="flex gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold-wash/50" aria-hidden>{TOPIC_ICON[m.topic_id] ?? "•"}</span>
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-ink">{m.name}</p>
                <p className="text-[15px] leading-relaxed text-ink-secondary">{m.text} <WhyChip why={m.why} /></p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </WhyProvider>
  );
}

/** Plain "why" lines under a chapter on its detail page. */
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
