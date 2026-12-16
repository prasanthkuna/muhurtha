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

/** Everything under the title: the verdict rows, evidence chips and the reasoning behind a disclosure. */
function CardBody({ card, loc, onChip, activeChip }: Props) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  return (
    <>
      <dl className="mt-5 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-canvas/60">
        {ROW.map(r => (
          <div key={r.key} className="px-4 py-3.5">
            <dt className="flex items-center gap-2 text-[13px] font-semibold text-gold-text">
              <Dot tone={r.tone} />
              <span className={loc === "en" ? "uppercase tracking-[0.1em]" : ""}>{tr(loc, r.label)}</span>
            </dt>
            <dd className="mt-1 text-[17px] leading-[1.65] text-ink">{card[r.key]}</dd>
          </div>
        ))}
      </dl>
      {card.chips?.length ? (
        <ul className="mt-4 flex flex-wrap gap-2" aria-label={loc === "te" ? "ఆధారాలు" : "Evidence"}>
          {card.chips.map(chip => (
            <li key={chip.id}>
              <button
                type="button"
                onClick={() => onChip(chip)}
                aria-pressed={activeChip === chip.id}
                className={cn(
                  "min-h-11 rounded-full border px-3.5 text-[14px] font-medium transition-colors",
                  activeChip === chip.id ? "border-gold-accent bg-gold-wash text-gold-text" : "border-line bg-paper text-ink-secondary hover:border-gold-accent/50",
                )}
              >{chip.label}</button>
            </li>
          ))}
        </ul>
      ) : null}
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-controls={panel}
        className="mt-3 flex min-h-11 w-full items-center justify-between gap-3 text-left text-[15px] font-semibold text-gold-text"
      >
        <span>{tr(loc, open ? "hide" : "reasoning")}</span>
        <ChevronDown aria-hidden className={cn("h-5 w-5 transition-transform duration-300", open && "rotate-180")} />
      </button>
      <div id={panel} className={cn("grid transition-[grid-template-rows] duration-300 ease-out", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
        <div className="overflow-hidden" inert={!open}>
          <div className="space-y-4 border-t border-line pb-1 pt-4">
            {card.paragraphs.map((p, i) => <p key={i} className="text-[17px] leading-[1.7] text-ink-secondary">{p}</p>)}
            <Link className="inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold text-gold-text" href={"/ask?screen=decode&chapter=" + encodeURIComponent(card.id)}>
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
      className="reading-card scroll-mt-20 rounded-[1.35rem] border border-line bg-paper p-5"
      aria-labelledby={"title-" + card.id}
      data-card={card.id}
    >
      {label ? (
        <p className="flex items-center gap-2 text-[13px] font-semibold text-gold-text">
          <AreaMark house={TOPIC_HOUSE_NO[card.id] ?? 1} className="text-base" />
          <span className={loc === "en" ? "uppercase tracking-[0.1em]" : ""}>{label}</span>
        </p>
      ) : null}
      <h2 id={"title-" + card.id} className="mt-2 font-serif text-[1.55rem] font-medium leading-[1.22] text-ink [text-wrap:balance]">{card.title}</h2>
      <p className="mt-2 text-[17px] leading-[1.65] text-ink-secondary">{card.gist}</p>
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
      className="reading-hero relative overflow-hidden rounded-[1.6rem] border border-line bg-paper p-5 pb-4 sm:p-6"
      style={{ backgroundImage: "radial-gradient(ellipse at top right, var(--gold-wash), transparent 75%)" }}
      data-card="portrait"
    >
      <OrbitBackdrop />
      <div className="relative">
        <div className="flex items-center gap-4">
          <SignMedallion signKey={RASHI_KEYS[book.moon]} size="lg" label={undefined} />
          <p className={cn("text-[13px] font-semibold text-gold-text", loc === "en" && "uppercase tracking-[0.1em]")}>{tr(loc, "kicker")}</p>
        </div>
        <ul className="mt-4 flex flex-wrap gap-2" aria-label={tr(loc, "kicker")}>
          {facts.map(f => <li key={f} className="rounded-full border border-gold-accent/40 bg-gold-wash/50 px-3 py-1 text-[14px] font-semibold text-gold-text">{f}</li>)}
        </ul>
        <h1 id="title-portrait" className="mt-4 font-serif text-[clamp(1.9rem,7.4vw,2.5rem)] font-medium leading-[1.15] text-ink [text-wrap:balance]">{card.title}</h1>
        <p className="mt-3 text-[18px] leading-[1.6] text-ink-secondary">{card.gist}</p>
        <CardBody card={card} loc={loc} onChip={onChip} activeChip={activeChip} />
      </div>
    </section>
  );
}
