"use client";

import type { KeyboardEvent } from "react";
import { cn } from "@/components/ui/cn";
import { RASHI_KEYS, RASHI_SYMBOL } from "@/design-system/rashi";
import type { Consultation, Planet } from "@/lib/consultation";
import { dignityOf, houseOfSign, planetAbbr, planetName, signNames, tr, type Loc } from "./labels";

export type Highlight = { label: string; houses: number[]; planets: string[] } | null;

/** South Indian layout: signs are fixed in place (Pisces top-left, then clockwise); the middle 2x2 stays open. */
const GRID = [
  [11, 0, 1, 2],
  [10, -1, -1, 3],
  [9, -1, -1, 4],
  [8, 7, 6, 5],
];
const CELL = 100;

/** Local positions (inside a 100x100 cell) for n planet tokens. */
function slots(n: number): { x: number; y: number; size: number }[] {
  if (n <= 1) return [{ x: 50, y: 66, size: 21 }].slice(0, n);
  if (n === 2) return [{ x: 50, y: 56, size: 19 }, { x: 50, y: 82, size: 19 }];
  if (n <= 4) return [{ x: 31, y: 58, size: 18 }, { x: 69, y: 58, size: 18 }, { x: 31, y: 84, size: 18 }, { x: 69, y: 84, size: 18 }].slice(0, n);
  const out: { x: number; y: number; size: number }[] = [];
  for (let i = 0; i < n; i++) out.push({ x: 22 + (i % 3) * 28, y: 52 + Math.floor(i / 3) * 21, size: 15 });
  return out;
}

export function RashiChart({
  book, loc, selected, onSelect, highlight,
}: {
  book: Consultation; loc: Loc; selected: number | null; onSelect: (house: number | null) => void; highlight: Highlight;
}) {
  const names = signNames(loc);
  const hot = (house: number) => !!highlight?.houses.includes(house);
  const symbolFont = "var(--font-symbols), 'Segoe UI Symbol', 'Apple Symbols', 'Noto Sans Symbols 2', sans-serif";

  return (
    <svg viewBox="-3 -3 406 406" role="group" aria-label={tr(loc, "chartAria")} className="block h-auto w-full select-none" data-testid="rashi-chart">
      <rect x={0} y={0} width={400} height={400} rx={14} className="fill-paper stroke-gold-accent" strokeWidth={2.5} />
      {/* centre: open square with quiet orbit rings, as in the printed charts */}
      <rect x={100} y={100} width={200} height={200} className="fill-gold-wash/40 stroke-gold-accent/60" strokeWidth={1.5} />
      <circle cx={200} cy={200} r={78} fill="none" className="stroke-gold-accent/25" strokeWidth={1} />
      <circle cx={200} cy={200} r={54} fill="none" className="stroke-gold-accent/20" strokeWidth={1} />
      <text x={200} y={196} textAnchor="middle" className="fill-gold-text font-serif" style={{ fontSize: 24 }}>{tr(loc, "centre")}</text>
      <text x={200} y={224} textAnchor="middle" className="fill-ink-tertiary" style={{ fontSize: 14 }}>
        {names[book.lagna]} · {names[book.moon]}
      </text>

      {GRID.flatMap((row, r) => row.map((sign, c) => {
        if (sign < 0) return null;
        const house = houseOfSign(book, sign);
        const occupants = book.planets.filter(p => p.sign === sign);
        const isAsc = house === 1;
        const isMoon = sign === book.moon;
        const isSel = selected === house;
        const x = c * CELL, y = r * CELL;
        const label = [
          tr(loc, "house", { n: house }), names[sign],
          isAsc ? tr(loc, "asc") : "", isMoon ? tr(loc, "moon") : "",
          occupants.length ? occupants.map(p => planetName(loc, p.name)).join(", ") : tr(loc, "empty"),
        ].filter(Boolean).join(", ");
        const spots = slots(occupants.length);
        const key = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(isSel ? null : house); } };
        return (
          <g
            key={sign}
            className="rashi-cell cursor-pointer"
            transform={`translate(${x} ${y})`}
            role="button" tabIndex={0} aria-label={label} aria-pressed={isSel}
            onClick={() => onSelect(isSel ? null : house)} onKeyDown={key}
            data-house={house}
          >
            <rect
              width={CELL} height={CELL}
              className={cn("rashi-cell-bg stroke-gold-accent/70 transition-colors duration-200", isSel ? "fill-gold-wash" : hot(house) ? "fill-gold-wash/70" : "fill-transparent")}
              strokeWidth={isSel ? 3 : hot(house) ? 2.5 : 1.25}
              style={isSel || hot(house) ? { stroke: "var(--gold-accent)" } : undefined}
            />
            {isAsc ? <path d="M0 34 L34 0" className="stroke-gold-text" strokeWidth={2} fill="none" /> : null}
            {isAsc ? <path d="M0 0 L34 0 L0 34 Z" className="fill-gold-accent/25" /> : null}
            <text x={isAsc ? 9 : 8} y={isAsc ? 17 : 19} className={cn(isAsc ? "fill-gold-text font-semibold" : "fill-ink-tertiary")} style={{ fontSize: 14 }}>{house}</text>
            {isMoon ? <circle cx={80} cy={22} r={14} className="fill-gold-wash stroke-gold-accent" strokeWidth={1.5} /> : null}
            <text x={80} y={29} textAnchor="middle" className={isMoon ? "fill-gold-text" : "fill-ink-tertiary/70"} style={{ fontSize: 19, fontFamily: symbolFont }}>
              {RASHI_SYMBOL[RASHI_KEYS[sign]]}&#xFE0E;
            </text>
            {occupants.map((p, i) => <PlanetToken key={p.name} p={p} loc={loc} at={spots[i]} lit={!!highlight?.planets.includes(p.name)} />)}
          </g>
        );
      }))}
    </svg>
  );
}

function PlanetToken({ p, loc, at, lit }: { p: Planet; loc: Loc; at: { x: number; y: number; size: number }; lit: boolean }) {
  const d = dignityOf(p);
  const w = at.size * 1.45;
  const abbr = planetAbbr(loc, p.name);
  const half = Math.max(abbr.length * at.size * 0.36, at.size * 0.6);
  return (
    <g>
      {lit ? <rect x={at.x - w / 2 - 3} y={at.y - at.size} width={w + 6} height={at.size + 8} rx={7} className="fill-gold-accent/30 stroke-gold-accent" strokeWidth={1.5} /> : null}
      <text x={at.x} y={at.y} textAnchor="middle" className={cn("font-semibold", lit ? "fill-gold-text" : d === "debilitated" ? "fill-danger-ink" : "fill-ink")} style={{ fontSize: at.size }}>
        {abbr}
        {d === "exalted" ? <tspan dy={-at.size * 0.3} style={{ fontSize: at.size * 0.8 }}>↑</tspan> : null}
      </text>
      {/* Moving backward: a dashed line under the name. Readable at any size, in any language. */}
      {p.retro ? <line x1={at.x - half} x2={at.x + half} y1={at.y + 4} y2={at.y + 4} className="stroke-gold-text" strokeWidth={2} strokeDasharray="4 3" /> : null}
    </g>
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
