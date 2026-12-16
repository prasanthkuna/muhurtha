"use client";

import type { Consultation } from "@/lib/consultation";
import { planetName, signNames, tr, type Loc } from "./labels";
import { ChartDetail, RashiChart, type Highlight } from "./rashi-chart";

function HouseTable({ book, loc }: { book: Consultation; loc: Loc }) {
  const names = signNames(loc);
  const occupants = (h: number, field: "house" | "aspects") =>
    book.planets.filter(p => field === "house" ? p.house === h : p.aspects.includes(h))
      .map(p => field === "house" && p.degree != null ? `${planetName(loc, p.name)} ${p.degree.toFixed(2)}°` : planetName(loc, p.name)).join(", ") || "—";
  return (
    <details className="reading-facts">
      <summary>{tr(loc, "table")}</summary>
      <p>{tr(loc, "tableNote")}</p>
      <ol>
        {Array.from({ length: 12 }, (_, i) => {
          const h = i + 1;
          const lord = book.planets.find(p => p.rules.includes(h));
          return (
            <li key={h}>
              <h3>{h} · {names[(book.lagna + i) % 12]}</h3>
              <dl>
                <dt>{tr(loc, "occupants")}</dt><dd>{occupants(h, "house")}</dd>
                <dt>{tr(loc, "rulerLbl")}</dt>
                <dd>{lord ? `${planetName(loc, lord.name)} · ${tr(loc, "houseIn", { h: lord.house })}` : "—"}</dd>
                <dt>{tr(loc, "aspectedBy")}</dt><dd>{occupants(h, "aspects")}</dd>
              </dl>
            </li>
          );
        })}
      </ol>
    </details>
  );
}

export function ChartPanel({
  book, loc, selected, onSelect, highlight, onClear, onBack,
}: {
  book: Consultation; loc: Loc; selected: number | null; onSelect: (h: number | null) => void; highlight: Highlight; onClear: () => void; onBack?: () => void;
}) {
  return (
    <section id="chart" tabIndex={-1} className="reading-chart scroll-mt-20 space-y-3 rounded-[1.35rem] border border-line bg-paper p-4 sm:p-5" aria-labelledby="chart-title">
      <div>
        <h2 id="chart-title" className="font-serif text-2xl text-ink">{tr(loc, "chartTitle")}</h2>
        <p className="mt-1 text-[15px] leading-relaxed text-ink-secondary">{tr(loc, "chartHint")}</p>
      </div>
      {highlight ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-xl bg-gold-wash px-3 py-1.5 text-[15px]" role="status">
          <span className="min-w-0 py-2 text-ink"><span className="text-gold-text">{tr(loc, "showing")}:</span> <span className="font-semibold">{highlight.label}</span></span>
          <span className="flex shrink-0 items-center">
            {onBack ? <button type="button" onClick={onBack} className="min-h-11 px-2 font-semibold text-gold-text">{tr(loc, "back")}</button> : null}
            <button type="button" onClick={onClear} className="min-h-11 px-2 font-semibold text-gold-text">{tr(loc, "clear")}</button>
          </span>
        </div>
      ) : null}
      <RashiChart book={book} loc={loc} selected={selected} onSelect={onSelect} highlight={highlight} />
      <p className="text-[13px] leading-relaxed text-ink-tertiary">
        {loc === "te"
          ? "మూల కోతతో ఉన్న ఇల్లు లగ్నం · వలయం ఉన్న రాశి జన్మరాశి · ↺ అంటే వక్రగతి · ↑ అంటే ఉచ్చ స్థితి"
          : "Slashed corner: rising sign · Ringed sign: Moon sign · ↺: moving backward · ↑: at its best"} · {tr(loc, "chartNote")}
      </p>
      {selected ? <div className="rounded-2xl border border-line bg-canvas/60 p-4"><ChartDetail book={book} loc={loc} house={selected} /></div> : null}
      <HouseTable book={book} loc={loc} />
    </section>
  );
}
