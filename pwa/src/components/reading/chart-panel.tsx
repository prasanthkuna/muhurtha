"use client";

import { useState } from "react";
import { KundliLayoutToggle, type KundliLayout } from "@/components/ui/kundli-svg";
import { Surface } from "@/components/ui/surface";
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
  const [layout, setLayout] = useState<KundliLayout>("south");
  return (
    <Surface id="chart" tabIndex={-1} className="reading-chart scroll-mt-20 space-y-3" aria-labelledby="chart-title">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="chart-title" className="t-h2">{tr(loc, "chartTitle")}</h2>
          <p className="t-muted mt-1">{tr(loc, "chartHint")}</p>
        </div>
        <KundliLayoutToggle value={layout} onChange={setLayout} southLabel={tr(loc, "south")} northLabel={tr(loc, "north")} className="mt-1 shrink-0" />
      </div>
      {highlight ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-xl bg-gold-wash px-3 py-0.5 text-sm" role="status">
          <span className="min-w-0 py-1.5 text-ink"><span className="text-gold-text">{tr(loc, "showing")}:</span> <span className="font-semibold">{highlight.label}</span></span>
          <span className="flex shrink-0 items-center">
            {onBack ? <button type="button" onClick={onBack} className="min-h-11 px-2 font-semibold text-gold-text">{tr(loc, "back")}</button> : null}
            <button type="button" onClick={onClear} className="min-h-11 px-2 font-semibold text-gold-text">{tr(loc, "clear")}</button>
          </span>
        </div>
      ) : null}
      <RashiChart book={book} loc={loc} selected={selected} onSelect={onSelect} highlight={highlight} layout={layout} />
      <p className="text-xs leading-relaxed text-ink-tertiary">
        {loc === "te"
          ? layout === "north" ? "పై వజ్రం మొదటి భావం · సంఖ్యలు రాశులు · వలయం జన్మరాశి · గీత కింద ఉంటే వక్రగతి · ↑ అంటే ఉచ్చ స్థితి" : "మూల కోతతో ఉన్న ఇల్లు లగ్నం · వలయం ఉన్న రాశి జన్మరాశి · గీత కింద ఉంటే వక్రగతి · ↑ అంటే ఉచ్చ స్థితి"
          : layout === "north" ? "Top diamond: house 1 · numbers are signs · ringed: Moon sign · dashed underline: moving backward · ↑: at its best" : "Slashed corner: rising sign · Ringed sign: Moon sign · dashed underline: moving backward · ↑: at its best"} · {tr(loc, "chartNote")}
      </p>
      {selected ? <div className="rounded-2xl bg-sunken/70 p-3"><ChartDetail book={book} loc={loc} house={selected} /></div> : null}
      <HouseTable book={book} loc={loc} />
    </Surface>
  );
}
