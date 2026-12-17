"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { AreaMark, Dot } from "@/components/celestial/marks";
import { ChevronDown } from "@/components/celestial/muh-icon";
import { OrbitBackdrop } from "@/components/celestial/orbit-backdrop";
import { SignMedallion } from "@/components/celestial/sign-medallion";
import { cn } from "@/components/ui/cn";
import { RASHI_KEYS } from "@/design-system/rashi";
import type { Chapter, Chip, Consultation } from "@/lib/consultation";
import { signNames, starName, TOPIC_HOUSE_NO, TOPIC_LABEL, tr, type Loc } from "./labels";

type Props = { card: Chapter; loc: Loc; onChip: (chip: Chip) => void; activeChip?: string | null };

const ROW = [
  { key: "strong", tone: "good", label: "strong" },
  { key: "watch", tone: "warn", label: "watch" },
  { key: "action", tone: "gold", label: "action" },
] as const;

/**
 * Verdict rows stay visible (they are the point of the card). Evidence chips and the long reasoning
 * sit behind one disclosure, so a card is a glance, not a page.
 */
function CardBody({ card, loc, onChip, activeChip }: Props) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  return (
    <>
      <dl className="mt-3 divide-y divide-line border-y border-line">
        {ROW.map(r => (
          <div key={r.key} className="py-2 text-body leading-relaxed">
            <dt className="mr-1.5 inline-flex items-baseline gap-1.5 align-baseline text-small font-semibold text-gold-text">
              <Dot tone={r.tone} className="translate-y-[-2px]" />
              <span className={loc === "en" ? "text-xs uppercase tracking-[0.08em]" : ""}>{tr(loc, r.label)}</span>
            </dt>
            <dd className="inline text-ink">{card[r.key]}</dd>
          </div>
        ))}
      </dl>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-controls={panel}
        className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-sm font-semibold text-gold-text"
      >
        <span>{tr(loc, open ? "hide" : "reasoning")}</span>
        <ChevronDown aria-hidden className={cn("h-5 w-5 transition-transform duration-300", open && "rotate-180")} />
      </button>
      <div id={panel} className={cn("grid transition-[grid-template-rows] duration-300 ease-out", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
        <div className="overflow-hidden" inert={!open}>
          <div className="space-y-3 pb-1 pt-1">
            {card.chips?.length ? (
              <ul className="flex flex-wrap gap-1.5" aria-label={loc === "te" ? "ఆధారాలు" : "Evidence"}>
                {card.chips.map(chip => (
                  <li key={chip.id}>
                    <button
                      type="button"
                      onClick={() => onChip(chip)}
                      aria-pressed={activeChip === chip.id}
                      className={cn(
                        "min-h-10 rounded-full border px-3 text-small font-medium leading-tight transition-colors",
                        activeChip === chip.id ? "border-gold-accent bg-gold-wash text-gold-text" : "border-line bg-canvas text-ink-secondary hover:border-gold-accent/50",
                      )}
                    >{chip.label}</button>
                  </li>
                ))}
              </ul>
            ) : null}
            {card.paragraphs.map((p, i) => <p key={i} className="text-body leading-relaxed text-ink-secondary">{p}</p>)}
            <Link className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-gold-text" href={"/ask?screen=decode&chapter=" + encodeURIComponent(card.id)}>
              {tr(loc, "ask")} <span aria-hidden>↗</span>
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}

export function ReadingCard(props: Props) {
  const { card, loc } = props;
  const label = TOPIC_LABEL[loc][card.id];
  return (
    <section
      id={"part-" + card.id}
      tabIndex={-1}
      className="reading-card scroll-mt-20 rounded-[1.25rem] border border-line bg-paper shadow-card px-4 pb-1 pt-4"
      aria-labelledby={"title-" + card.id}
      data-card={card.id}
    >
      {label ? (
        <p className="flex items-center gap-1.5 text-small font-semibold text-gold-text">
          <AreaMark house={TOPIC_HOUSE_NO[card.id] ?? 1} className="text-sm" />
          <span className={loc === "en" ? "text-xs uppercase tracking-[0.08em]" : ""}>{label}</span>
        </p>
      ) : null}
      <h2 id={"title-" + card.id} className="mt-1 font-serif text-xl font-medium leading-snug text-ink [text-wrap:balance]">{card.title}</h2>
      <p className="mt-1 text-sm leading-relaxed text-ink-secondary">{card.gist}</p>
      <CardBody {...props} />
    </section>
  );
}

export function ReadingHero({ book, card, onChip, activeChip }: { book: Consultation; card: Chapter; onChip: (c: Chip) => void; activeChip?: string | null }) {
  const loc = book.locale;
  const names = signNames(loc);
  const facts = [
    tr(loc, "rising", { s: names[book.lagna] }),
    tr(loc, "moonSign", { s: names[book.moon] }),
    `${starName(loc, book.star)} · ${tr(loc, "pada", { n: book.pada })}`,
  ];
  return (
    <section
      id="part-portrait"
      tabIndex={-1}
      aria-labelledby="title-portrait"
      className="reading-hero relative overflow-hidden rounded-2xl border border-gold-accent/35 bg-paper px-4 pb-1 pt-4"
      style={{ backgroundImage: "radial-gradient(ellipse at top right, var(--gold-wash), transparent 75%)" }}
      data-card="portrait"
    >
      <OrbitBackdrop />
      <div className="relative">
        <div className="flex items-center gap-3">
          <SignMedallion signKey={RASHI_KEYS[book.moon]} size="md" />
          <div className="min-w-0">
            <p className={cn("text-small font-semibold text-gold-text", loc === "en" && "text-xs uppercase tracking-[0.08em]")}>{tr(loc, "kicker")}</p>
            <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label={tr(loc, "kicker")}>
              {facts.map(f => <li key={f} className="rounded-full border border-gold-accent/40 bg-gold-wash/50 px-2.5 py-0.5 text-small font-semibold leading-snug text-gold-text">{f}</li>)}
            </ul>
          </div>
        </div>
        <h1 id="title-portrait" className="mt-3 font-serif text-display font-medium leading-snug text-ink [text-wrap:balance]">{card.title}</h1>
        <p className="mt-1.5 text-base leading-relaxed text-ink-secondary">{card.gist}</p>
        <CardBody card={card} loc={loc} onChip={onChip} activeChip={activeChip} />
      </div>
    </section>
  );
}
