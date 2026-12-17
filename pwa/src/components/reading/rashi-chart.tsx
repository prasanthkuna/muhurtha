"use client";

import { KundliSvg, type KundliLayout, type KundliPlanet } from "@/components/ui/kundli-svg";
import { RASHI_KEYS, RASHI_SYMBOL } from "@/design-system/rashi";
import type { Consultation, Planet } from "@/lib/consultation";
import { dignityOf, planetAbbr, planetName, signNames, tr, type Loc } from "./labels";

export type Highlight = { label: string; houses: number[]; planets: string[] } | null;

/**
 * The interactive birth chart in the reading. Drawing lives in the shared KundliSvg
 * (South Indian by default, North Indian on request); this adapter maps the consultation onto it.
 */
export function RashiChart({
  book, loc, selected, onSelect, highlight, layout = "south",
}: {
  book: Consultation; loc: Loc; selected: number | null; onSelect: (house: number | null) => void; highlight: Highlight; layout?: KundliLayout;
}) {
  const names = signNames(loc);
  const planets: KundliPlanet[] = book.planets.map((p: Planet) => {
    const d = dignityOf(p);
    return { key: p.name, abbr: planetAbbr(loc, p.name), name: planetName(loc, p.name), sign: p.sign, retro: !!p.retro, exalted: d === "exalted", debilitated: d === "debilitated" };
  });
  return (
    <KundliSvg
      layout={layout}
      lagna={book.lagna}
      moon={book.moon}
      planets={planets}
      signNames={names}
      signGlyphs={RASHI_KEYS.map((k) => RASHI_SYMBOL[k])}
      centreTitle={tr(loc, "centre")}
      centreSubtitle={names[book.lagna] + " · " + names[book.moon]}
      selectedHouse={selected}
      onSelectHouse={onSelect}
      highlightHouses={highlight?.houses}
      highlightPlanets={highlight?.planets}
      ariaLabel={tr(loc, "chartAria")}
      testId="rashi-chart"
      cellLabel={(house, sign, occupants) => [
        tr(loc, "house", { n: house }), names[sign],
        house === 1 ? tr(loc, "asc") : "", sign === book.moon ? tr(loc, "moon") : "",
        occupants.length ? occupants.map((o) => o.name).join(", ") : tr(loc, "empty"),
      ].filter(Boolean).join(", ")}
    />
  );
}

export function ChartDetail({ book, loc, house }: { book: Consultation; loc: Loc; house: number }) {
  const names = signNames(loc);
  const sign = (book.lagna + house - 1) % 12;
  const occupants = book.planets.filter(p => p.house === house);
  const ruler = book.planets.find(p => p.rules.includes(house));
  const seen = book.planets.filter(p => p.aspects.includes(house) && p.house !== house);
  const notes = (p: Planet) => {
    const d = dignityOf(p);
    return [
      p.degree != null ? `${p.degree.toFixed(1)}°` : "",
      d ? tr(loc, d) : "",
      p.retro ? tr(loc, "retro") : "",
    ].filter(Boolean).join(" · ");
  };
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-ink-secondary" aria-live="polite" data-testid="chart-detail">
      <h3 className="font-serif text-lg text-ink">{tr(loc, "house", { n: house })} · {names[sign]}</h3>
      {occupants.length ? (
        <ul className="space-y-1">
          {occupants.map(p => (
            <li key={p.name}><span className="font-semibold text-ink">{planetName(loc, p.name)}</span>{notes(p) ? <span> · {notes(p)}</span> : null}</li>
          ))}
        </ul>
      ) : <p>{tr(loc, "empty")} {tr(loc, "emptyRead")}</p>}
      {ruler ? <p>{tr(loc, "ruler", { p: planetName(loc, ruler.name), h: ruler.house })}</p> : null}
      {seen.length ? <p>{tr(loc, "seenBy", { p: seen.map(p => planetName(loc, p.name)).join(", ") })}</p> : null}
    </div>
  );
}
