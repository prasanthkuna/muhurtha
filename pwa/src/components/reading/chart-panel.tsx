"use client";

import { useMemo } from "react";
import { ExplainableKundli } from "@/components/reading/explainable-kundli";
import { Surface } from "@/components/ui/surface";
import { useOptionalAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import type { Consultation } from "@/lib/consultation";
import { buildChartModelFromBook } from "@/lib/kundli-engine";
import { planetName, signNames, tr, type Loc } from "./labels";
import type { Highlight } from "./rashi-chart";

function HouseTable({ book, loc }: { book: Consultation; loc: Loc }) {
  const names = signNames(loc);
  const occupants = (h: number, field: "house" | "aspects") =>
    book.planets
      .filter((p) => (field === "house" ? p.house === h : p.aspects.includes(h)))
      .map((p) => (field === "house" && p.degree != null ? `${planetName(loc, p.name)} ${p.degree.toFixed(2)}°` : planetName(loc, p.name)))
      .join(", ") || "—";
  return (
    <details className="reading-facts">
      <summary>{tr(loc, "table")}</summary>
      <p>{tr(loc, "tableNote")}</p>
      <ol>
        {Array.from({ length: 12 }, (_, i) => {
          const h = i + 1;
          const lord = book.planets.find((p) => p.rules.includes(h));
          return (
            <li key={h}>
              <h3>
                {h} · {names[(book.lagna + i) % 12]}
              </h3>
              <dl>
                <dt>{tr(loc, "occupants")}</dt>
                <dd>{occupants(h, "house")}</dd>
                <dt>{tr(loc, "rulerLbl")}</dt>
                <dd>{lord ? `${planetName(loc, lord.name)} · ${tr(loc, "houseIn", { h: lord.house })}` : "—"}</dd>
                <dt>{tr(loc, "aspectedBy")}</dt>
                <dd>{occupants(h, "aspects")}</dd>
              </dl>
            </li>
          );
        })}
      </ol>
    </details>
  );
}

export function ChartPanel({
  book,
  loc,
  selected,
  onSelect,
  highlight,
  onClear,
  onBack,
}: {
  book: Consultation;
  loc: Loc;
  selected: number | null;
  onSelect: (h: number | null) => void;
  highlight: Highlight;
  onClear: () => void;
  onBack?: () => void;
}) {
  const views = useOptionalAppData()?.views;
  const { locale } = useLocale();
  const model = useMemo(() => buildChartModelFromBook(book, views?.v7, null), [book, views?.v7]);

  return (
    <Surface id="chart" tabIndex={-1} className="reading-chart scroll-mt-20 space-y-3" aria-labelledby="chart-title">
      <div className="min-w-0">
        <h2 id="chart-title" className="t-h2">
          {tr(loc, "chartTitle")}
        </h2>
        <p className="t-muted mt-1">{tr(loc, "chartHint")}</p>
      </div>
      <ExplainableKundli
        model={model}
        locale={locale || loc}
        selectedHouse={selected}
        onSelectHouse={onSelect}
        highlight={highlight}
        onClearHighlight={onClear}
        onBackHighlight={onBack}
      />
      <HouseTable book={book} loc={loc} />
    </Surface>
  );
}
