"use client";

import type { KeyboardEvent, ReactNode } from "react";
import { cn } from "./cn";

/** One body in the chart. `sign` is 0 = Aries … 11 = Pisces. Labels arrive already localised. */
export type KundliPlanet = {
  key: string;
  abbr: string;
  name: string;
  sign: number;
  retro?: boolean;
  exalted?: boolean;
  debilitated?: boolean;
};

export type KundliLayout = "south" | "north";

export type KundliProps = {
  layout?: KundliLayout;
  /** Rising sign. null when the birth time cannot fix it: the chart is then counted from the Moon. */
  lagna: number | null;
  moon: number;
  planets: KundliPlanet[];
  /** 12 localised sign names, Aries first. */
  signNames: string[];
  /** 12 sign glyphs, Aries first (used by the South layout). */
  signGlyphs?: string[];
  centreTitle?: ReactNode;
  centreSubtitle?: ReactNode;
  /** Selected house (1–12) counted from the anchor sign. */
  selectedHouse?: number | null;
  onSelectHouse?: (house: number | null) => void;
  highlightHouses?: number[];
  highlightPlanets?: string[];
  ariaLabel: string;
  /** Builds the accessible label of a house cell. */
  cellLabel?: (house: number, sign: number, occupants: KundliPlanet[]) => string;
  testId?: string;
  className?: string;
};

const SYMBOL_FONT = "var(--font-symbols), 'Segoe UI Symbol', 'Apple Symbols', 'Noto Sans Symbols 2', sans-serif";

/** South Indian layout: signs fixed in place (Pisces top-left, clockwise). */
const SOUTH_GRID = [
  [11, 0, 1, 2],
  [10, -1, -1, 3],
  [9, -1, -1, 4],
  [8, 7, 6, 5],
];

/** North Indian layout: houses fixed in place, house 1 at the top diamond, counter-clockwise. */
const NP = { TL: [0, 0], TR: [400, 0], BR: [400, 400], BL: [0, 400], T: [200, 0], R: [400, 200], B: [200, 400], L: [0, 200], C: [200, 200], P1: [100, 100], P2: [300, 100], P3: [300, 300], P4: [100, 300] } as const;
type NK = keyof typeof NP;
const NORTH: NK[][] = [
  ["T", "P2", "C", "P1"], ["TL", "T", "P1"], ["TL", "P1", "L"], ["L", "P1", "C", "P4"],
  ["L", "P4", "BL"], ["BL", "P4", "B"], ["B", "P4", "C", "P3"], ["B", "P3", "BR"],
  ["BR", "P3", "R"], ["R", "P3", "C", "P2"], ["R", "P2", "TR"], ["TR", "P2", "T"],
];

function slots(n: number, cx: number, cy: number, compact: boolean) {
  const s = compact ? 0.78 : 1;
  if (n <= 1) return [{ x: cx, y: cy, size: 20 * s }].slice(0, n);
  if (n === 2) return [{ x: cx, y: cy - 12 * s, size: 18 * s }, { x: cx, y: cy + 14 * s, size: 18 * s }];
  if (n <= 4) {
    const d = 19 * s;
    return [{ x: cx - d, y: cy - 10 * s }, { x: cx + d, y: cy - 10 * s }, { x: cx - d, y: cy + 15 * s }, { x: cx + d, y: cy + 15 * s }]
      .slice(0, n).map((p) => ({ ...p, size: 17 * s }));
  }
  const out: { x: number; y: number; size: number }[] = [];
  for (let i = 0; i < n; i++) out.push({ x: cx - 26 * s + (i % 3) * 26 * s, y: cy - 12 * s + Math.floor(i / 3) * 20 * s, size: 14 * s });
  return out;
}

/**
 * Crisp, bespoke birth chart. South Indian square by default, North Indian diamond on request.
 * Pure SVG, themed from CSS tokens, readable at 320px, optionally interactive (tap / Enter on a house).
 */
export function KundliSvg({
  layout = "south", lagna, moon, planets, signNames, signGlyphs, centreTitle, centreSubtitle,
  selectedHouse = null, onSelectHouse, highlightHouses, highlightPlanets, ariaLabel, cellLabel, testId, className,
}: KundliProps) {
  const anchor = lagna ?? moon;
  const houseOf = (sign: number) => ((sign - anchor + 12) % 12) + 1;
  const signOfHouse = (house: number) => (anchor + house - 1) % 12;
  const interactive = !!onSelectHouse;
  const hot = (h: number) => !!highlightHouses?.includes(h);

  const cell = (house: number, sign: number, shape: ReactNode, label: { x: number; y: number }, centre: { x: number; y: number }, compact: boolean, cornerMark: ReactNode) => {
    const occupants = planets.filter((p) => p.sign === sign);
    const isSel = selectedHouse === house;
    const isAnchor = house === 1;
    const isMoon = sign === moon;
    const spots = slots(occupants.length, centre.x, centre.y, compact);
    const aria = cellLabel ? cellLabel(house, sign, occupants) : signNames[sign] + ", " + house;
    const onKey = (e: KeyboardEvent) => {
      if (!interactive) return;
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelectHouse?.(isSel ? null : house); }
    };
    return (
      <g
        key={house}
        className={cn("rashi-cell", interactive && "cursor-pointer")}
        data-house={house}
        data-sign={sign}
        {...(interactive
          ? { role: "button", tabIndex: 0, "aria-pressed": isSel, "aria-label": aria, onClick: () => onSelectHouse?.(isSel ? null : house), onKeyDown: onKey }
          : { role: "img", "aria-label": aria })}
      >
        <g className={cn("rashi-cell-bg transition-[fill] duration-200", isSel ? "fill-gold-wash" : hot(house) ? "fill-gold-wash/70" : "fill-transparent")}>{shape}</g>
        {cornerMark}
        <text x={label.x} y={label.y} textAnchor="middle" className={cn("tabular-nums", isAnchor ? "fill-gold-text font-semibold" : "fill-ink-tertiary")} style={{ fontSize: compact ? 12 : 13 }}>
          {layout === "north" ? sign + 1 : house}
        </text>
        {isMoon && layout === "south" ? <circle cx={label.x + 62} cy={label.y - 5} r={13} className="fill-gold-wash stroke-gold-accent" strokeWidth={1.25} /> : null}
        {layout === "south" && signGlyphs ? (
          <text x={label.x + 62} y={label.y + 1} textAnchor="middle" className={isMoon ? "fill-gold-text" : "fill-ink-tertiary/60"} style={{ fontSize: 16, fontFamily: SYMBOL_FONT }}>
            {signGlyphs[sign]}&#xFE0E;
          </text>
        ) : null}
        {layout === "north" && isMoon ? <circle cx={label.x} cy={label.y - 4} r={10} fill="none" className="stroke-gold-accent" strokeWidth={1.25} /> : null}
        {occupants.map((p, i) => {
          const at = spots[i];
          const lit = !!highlightPlanets?.includes(p.key);
          const half = Math.max(p.abbr.length * at.size * 0.34, at.size * 0.6);
          return (
            <g key={p.key}>
              {lit ? <rect x={at.x - half - 5} y={at.y - at.size} width={half * 2 + 10} height={at.size + 8} rx={7} className="fill-gold-accent/20 stroke-gold-accent" strokeWidth={1.25} /> : null}
              <text x={at.x} y={at.y} textAnchor="middle" className={cn("font-semibold", lit ? "fill-gold-text" : p.debilitated ? "fill-danger-ink" : "fill-ink")} style={{ fontSize: at.size }}>
                {p.abbr}
                {p.exalted ? <tspan dy={-at.size * 0.3} style={{ fontSize: at.size * 0.75 }}>↑</tspan> : null}
              </text>
              {p.retro ? <line x1={at.x - half} x2={at.x + half} y1={at.y + 4} y2={at.y + 4} className="stroke-gold-text" strokeWidth={1.75} strokeDasharray="4 3" /> : null}
            </g>
          );
        })}
      </g>
    );
  };

  return (
    <svg
      viewBox="-3 -3 406 406"
      role="group"
      aria-label={ariaLabel}
      className={cn("block h-auto w-full select-none", className)}
      data-testid={testId}
      data-layout={layout}
      data-anchor={lagna == null ? "moon" : "lagna"}
    >
      <rect x={0} y={0} width={400} height={400} rx={18} className="fill-paper stroke-gold-accent/70" strokeWidth={1.75} />
      {layout === "south" ? (
        <>
          <rect x={100} y={100} width={200} height={200} className="fill-gold-wash/35 stroke-gold-accent/35" strokeWidth={1} />
          <circle cx={200} cy={200} r={78} fill="none" className="stroke-gold-accent/20" strokeWidth={1} />
          <circle cx={200} cy={200} r={56} fill="none" className="stroke-gold-accent/15" strokeWidth={1} />
          {centreTitle ? <text x={200} y={196} textAnchor="middle" className="fill-gold-text font-serif" style={{ fontSize: 22 }}>{centreTitle}</text> : null}
          {centreSubtitle ? <text x={200} y={222} textAnchor="middle" className="fill-ink-tertiary" style={{ fontSize: 13 }}>{centreSubtitle}</text> : null}
          {SOUTH_GRID.flatMap((row, r) => row.map((sign, c) => {
            if (sign < 0) return null;
            const x = c * 100, y = r * 100;
            const house = houseOf(sign);
            const shape = <rect x={x} y={y} width={100} height={100} className="stroke-gold-accent/45" strokeWidth={selectedHouse === house || hot(house) ? 2.5 : 1} />;
            const mark = house === 1 ? (
              <g>
                <path d={"M" + x + " " + (y + 30) + " L" + (x + 30) + " " + y} className="stroke-gold-text" strokeWidth={1.75} fill="none" />
                <path d={"M" + x + " " + y + " L" + (x + 30) + " " + y + " L" + x + " " + (y + 30) + " Z"} className="fill-gold-accent/20" />
              </g>
            ) : null;
            return cell(house, sign, shape, { x: x + (house === 1 ? 14 : 12), y: y + 19 }, { x: x + 50, y: y + 62 }, false, mark);
          }))}
        </>
      ) : (
        <>
          {NORTH.map((pts, i) => {
            const house = i + 1;
            const sign = signOfHouse(house);
            const coords = pts.map((k) => NP[k]);
            const cx = coords.reduce((a, p) => a + p[0], 0) / coords.length;
            const cy = coords.reduce((a, p) => a + p[1], 0) / coords.length;
            const big = pts.length === 4;
            const shape = <polygon points={coords.map((p) => p[0] + "," + p[1]).join(" ")} className="stroke-gold-accent/45" strokeWidth={selectedHouse === house || hot(house) ? 2.5 : 1} />;
            const labelY = big ? cy - 34 : cy - (cy < 200 ? 4 : -6) - 14;
            return cell(house, sign, shape, { x: cx, y: labelY }, { x: cx, y: big ? cy + 4 : cy + 10 }, !big, null);
          })}
        </>
      )}
    </svg>
  );
}

/** South / North switch. Labels are passed in (localised by the caller). */
export function KundliLayoutToggle({
  value, onChange, southLabel, northLabel, className,
}: { value: KundliLayout; onChange: (v: KundliLayout) => void; southLabel: string; northLabel: string; className?: string }) {
  return (
    <div role="radiogroup" className={cn("inline-flex rounded-full bg-sunken p-0.5 text-xs font-medium", className)}>
      {(["south", "north"] as const).map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={cn("min-h-8 rounded-full px-3 transition", value === v ? "bg-paper text-ink shadow-card" : "text-ink-secondary")}
        >
          {v === "south" ? southLabel : northLabel}
        </button>
      ))}
    </div>
  );
}
