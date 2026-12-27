"use client";

import { Fragment, useState } from "react";
import { ShareCardButton } from "@/components/share/share-button";
import { shareActionLabel } from "@/lib/share/card-types";
import { clip } from "@/lib/share/builders";
import Link from "next/link";
import { OrbitBackdrop } from "@/components/celestial/orbit-backdrop";
import { SignMedallion } from "@/components/celestial/sign-medallion";
import { ChartPanel } from "@/components/reading/chart-panel";
import { signNames, starName, tr } from "@/components/reading/labels";
import type { Highlight } from "@/components/reading/rashi-chart";
import { ReadingCard, ReadingHero } from "@/components/reading/reading-card";
import { YogaList, type ReadingPeriod } from "@/components/reading/yoga-list";
import { RASHI_KEYS } from "@/design-system/rashi";
import { isCardBook, type Chip, type Consultation } from "@/lib/consultation";

const smooth = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

function go(id: string) {
  const el = document.getElementById(id);
  el?.scrollIntoView({ behavior: smooth(), block: "start" });
  el?.focus({ preventScroll: true });
}

/** Verdict-first reading (consultation2) and, for older readings, the essay edition (consultation1), under one hero and one interactive chart. */
export function ReadingBook({ book, period }: { book: Consultation; readerKey?: string; period?: ReadingPeriod }) {
  const loc = book.locale;
  const cards = isCardBook(book);
  const [selected, setSelected] = useState<number | null>(1);
  const [highlight, setHighlight] = useState<Highlight>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [origin, setOrigin] = useState<string | null>(null);

  function show(h: NonNullable<Highlight>, key: string, from: string) {
    setHighlight(h);
    setActiveKey(key);
    setOrigin(from);
    const house = h.houses[0] ?? book.planets.find(p => p.name === h.planets[0])?.house;
    if (house) setSelected(house);
    go("chart");
  }
  const showChip = (chip: Chip, cardId: string) => show({ label: chip.label, houses: chip.houses, planets: chip.planets }, cardId + ":" + chip.id, "part-" + cardId);
  const clear = () => { setHighlight(null); setActiveKey(null); };
  const back = origin ? () => { go(origin); } : undefined;

  const personalityShare = book.chapters[0] ? <div className="flex justify-end"><ShareCardButton type="decode" source="you" label={shareActionLabel("you",loc)} build={() => ({
    title: book.chapters[0].title, body:clip(book.chapters[0].paragraphs[0],340), glyph:"decode",
  })}/></div> : null;
  const chart = <ChartPanel book={book} loc={loc} selected={selected} onSelect={setSelected} highlight={highlight} onClear={clear} onBack={back} />;
  const footer = (
    <footer>
      <Link href="/life">{tr(loc, "cont")} →</Link>
      <Link href="/bond">{tr(loc, "bond")} →</Link>
    </footer>
  );

  if (cards) {
    const [portrait, ...rest] = book.chapters;
    const yogas = <YogaList book={book} loc={loc} period={period} onShow={(h, key) => show(h, "yoga:" + key, "patterns")} activeKey={activeKey?.startsWith("yoga:") ? activeKey.slice(5) : null} />;
    const hasPatterns = rest.some(c => c.id === "patterns");
    return (
      <article className="reading-book space-y-4" data-testid="decode-loaded" data-decode-version={book.version} lang={loc} id="reading">
        <ReadingHero book={book} card={portrait} onChip={c => showChip(c, "portrait")} activeChip={activeKey?.startsWith("portrait:") ? activeKey.slice(9) : null} />
        {personalityShare}
        {chart}
        {rest.map(ch => (
          <Fragment key={ch.id}>
            {ch.id === "closing" && !hasPatterns ? yogas : null}
            <ReadingCard card={ch} loc={loc} onChip={c => showChip(c, ch.id)} activeChip={activeKey?.startsWith(ch.id + ":") ? activeKey.slice(ch.id.length + 1) : null} />
            {ch.id === "patterns" ? yogas : null}
          </Fragment>
        ))}
        {footer}
      </article>
    );
  }

  const names = signNames(loc);
  const facts = [
    tr(loc, "rising", { s: names[book.lagna] }),
    tr(loc, "moonSign", { s: names[book.moon] }),
    `${starName(loc, book.star)} · ${tr(loc, "pada", { n: book.pada })}`,
  ];
  return (
    <article className="reading-book space-y-4" data-testid="decode-loaded" data-decode-version={book.version} lang={loc} id="reading">
      <div className="reading-hero relative overflow-hidden rounded-[1.25rem] border border-line bg-paper shadow-card p-4" style={{ backgroundImage: "radial-gradient(ellipse at top right, var(--gold-wash), transparent 75%)" }}>
        <OrbitBackdrop />
        <div className="relative flex items-center gap-4">
          <SignMedallion signKey={RASHI_KEYS[book.moon]} size="lg" />
          <div>
            <p className="reading-kicker">{tr(loc, "kicker")}</p>
            <p className="reading-signature">{facts.join(" · ")}</p>
          </div>
        </div>
      </div>
      {personalityShare}
      {chart}
      <nav aria-label={tr(loc, "chapters")}>
        <label className="sr-only" htmlFor="jump">{tr(loc, "chapters")}</label>
        <select id="jump" defaultValue="" onChange={event => { go("part-" + event.currentTarget.value); event.currentTarget.value = ""; }}>
          <option value="" disabled>{loc === "te" ? "అధ్యాయం ఎంచుకోండి" : "Jump to a chapter"}</option>
          {book.chapters.map((ch, i) => <option key={ch.id} value={ch.id}>{i + 1}. {ch.title}</option>)}
        </select>
      </nav>
      {book.chapters.map((ch, i) => (
        <section className="reading-chapter" key={ch.id} tabIndex={-1} id={"part-" + ch.id}>
          {i === 0 ? <h1>{ch.title}</h1> : <>
            <span className="reading-index" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
            <h2>{ch.title}</h2>
          </>}
          {ch.paragraphs.map((para, j) => <p key={j}>{para}</p>)}
          <Link className="reading-link" href={"/ask?screen=decode&chapter=" + encodeURIComponent(ch.id)}>
            {tr(loc, "ask")} <span aria-hidden>↗</span>
          </Link>
        </section>
      ))}
      {footer}
    </article>
  );
}
