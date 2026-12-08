import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { grahaSymbol } from "@/design-system/graha";

/**
 * MUH-16 symbol family. One look, taken from the planet and Moon-sign glyphs:
 * thin strokes, circles and arcs, one line weight (1.5 on a 24 grid), gold ink (currentColor).
 * Lucide stays only for controls (back, close, menu, share, lock...). No emoji anywhere.
 */
export const MARK_STROKE = 1.5;

function Svg({ children, size = 24, className, fill = false }: { children: ReactNode; size?: number; className?: string; fill?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={MARK_STROKE} strokeLinecap="round" strokeLinejoin="round" className={cn("shrink-0", className)} aria-hidden data-fill={fill ? "1" : undefined}>
      {children}
    </svg>
  );
}

const star4 = (r: number, k: number) =>
  `M${Array.from({ length: 8 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 4, q = i % 2 === 0 ? r : r * k;
    return `${(12 + q * Math.cos(a)).toFixed(2)},${(12 + q * Math.sin(a)).toFixed(2)}`;
  }).join(" L")} Z`;

/** The significator (karaka) planet of each house; the only symbol an area ever gets. */
export const HOUSE_PLANET = ["Sun", "Jupiter", "Mars", "Moon", "Jupiter", "Saturn", "Venus", "Rahu", "Jupiter", "Sun", "Jupiter", "Ketu"] as const;
export const TOPIC_HOUSE: Record<string, number> = {
  self: 1, money_family: 2, courage_siblings: 3, home_mother: 4, romance_children: 5, daily_work: 6,
  marriage_partners: 7, sudden_shared: 8, luck_mentors: 9, career: 10, gains_friends: 11, spending_letting_go: 12,
};

/** A planet's real glyph (text presentation so Android never swaps in a color emoji). */
export function PlanetMark({ planet, className }: { planet: string; className?: string }) {
  return (
    <span aria-hidden className={cn("sign-medallion-glyph inline-block font-bold leading-none", className)} style={{ animation: "none" }}>
      {grahaSymbol(planet)}&#xFE0E;
    </span>
  );
}

/** Option A: a life area shows its significator planet glyph, small, in the label ink. */
export function AreaMark({ house, className }: { house: number; className?: string }) {
  const p = HOUSE_PLANET[(house - 1 + 12) % 12] ?? "Sun";
  return <PlanetMark planet={p} className={cn("w-[1.15em] text-center text-gold-text", className)} />;
}

/** Good / weak / neutral as a small dot beside a word. Colour is never the only signal: the word always follows. */
export function Dot({ tone, className }: { tone: "good" | "weak" | "gold" | "hollow" | "warn"; className?: string }) {
  const base = "inline-block h-1.5 w-1.5 shrink-0 rounded-full";
  const t = tone === "good" ? "bg-success-ink" : tone === "weak" ? "bg-rose-700" : tone === "warn" ? "bg-warning-ink" : tone === "gold" ? "bg-gold-accent" : "border border-gold-accent";
  return <span aria-hidden className={cn(base, t, className)} />;
}

/** Tithi 1-30: lit on the right while waxing (1-15), lit on the left while waning (16-30). Pournami full, Amavasya empty. */
export function MoonPhase({ tithi, size = 18, className }: { tithi: number; size?: number; className?: string }) {
  const t = Math.min(30, Math.max(1, Math.round(tithi)));
  const R = 8.5, waxing = t <= 15, k = waxing ? t : t - 15;
  const frac = waxing ? k / 15 : 1 - (k - 1) / 15;
  let lit: ReactNode = null;
  if (t === 15) lit = <circle cx={12} cy={12} r={R} fill="currentColor" stroke="none" />;
  else if (t !== 30) {
    const a = Math.cos(Math.PI * frac), rx = Math.abs(a) * R, outer = waxing ? 1 : 0, term = a > 0 ? 1 - outer : outer;
    lit = <path d={`M12 ${12 - R} A${R} ${R} 0 0 ${outer} 12 ${12 + R} A${rx.toFixed(2)} ${R} 0 0 ${term} 12 ${12 - R} Z`} fill="currentColor" stroke="none" />;
  }
  return <Svg size={size} className={className}><circle cx={12} cy={12} r={R} />{lit}</Svg>;
}
export const NakshatraMark = ({ size = 18, className }: { size?: number; className?: string }) => <Svg size={size} className={className}><path d={star4(8.5, 0.36)} /></Svg>;
export const YogaMark = ({ size = 18, className }: { size?: number; className?: string }) => <Svg size={size} className={className}><circle cx={12} cy={12} r={7.5} /><circle cx={12} cy={12} r={3.2} fill="currentColor" stroke="none" /></Svg>;
export const KaranaMark = ({ size = 18, className }: { size?: number; className?: string }) => <Svg size={size} className={className}><circle cx={12} cy={12} r={8.2} /><path d="M12 3.8 A8.2 8.2 0 0 1 12 20.2 Z" fill="currentColor" stroke="none" /></Svg>;

/** Tab bar. Same grid, same weight; active tab changes colour only. */
export const TabDecode = ({ className }: { className?: string }) => <Svg className={className}><path d={star4(8, 0.3)} /></Svg>;
export const TabLife = ({ className }: { className?: string }) => <Svg className={className}><path d="M12 4 A8 8 0 0 1 12 20" /><path d="M12 4 A8 8 0 0 0 12 20" strokeDasharray="1.6 2.4" /><circle cx={12} cy={12} r={1.8} fill="currentColor" stroke="none" /></Svg>;
export const TabCalendar = ({ className }: { className?: string }) => <Svg className={className}><circle cx={12} cy={12} r={8.2} /><path d="M12 12 A8.2 8.2 0 0 1 20.2 12 Z" fill="currentColor" stroke="none" /><path d="M3.8 12 H20.2 M12 3.8 V20.2" /></Svg>;
export const TabBond = ({ className }: { className?: string }) => <Svg className={className}><circle cx={9.2} cy={12} r={5} /><circle cx={14.8} cy={12} r={5} /></Svg>;
export const TabToday = ({ className }: { className?: string }) => <Svg className={className}><circle cx={12} cy={12} r={4.2} /><circle cx={12} cy={12} r={1.4} fill="currentColor" stroke="none" /><path d="M12 3 V5.5 M12 18.5 V21 M3 12 H5.5 M18.5 12 H21 M5.6 5.6 L7.3 7.3 M16.7 16.7 L18.4 18.4 M5.6 18.4 L7.3 16.7 M16.7 7.3 L18.4 5.6" /></Svg>;
export const TabAsk = ({ className }: { className?: string }) => <Svg className={className}><circle cx={12} cy={12} r={8.2} /><path d="M9.4 9.2 A2.7 2.7 0 1 1 12.6 11.9 C12.2 12.1 12 12.5 12 13 V14" /><circle cx={12} cy={17} r={0.9} fill="currentColor" stroke="none" /></Svg>;
/** Clock-face for timing (Rahu kaal etc.): a ring with a hand, same weight. */
export const TabTiming = ({ className }: { className?: string }) => <Svg className={className}><circle cx={12} cy={12} r={8.2} /><path d="M12 7.5 V12 L15 14" /></Svg>;

/**
 * WhatsApp's own shape (round speech bubble with the tail at bottom left and the handset inside), drawn as a thin outline
 * in the current ink. Not the green filled brand tile: the app's gold line family.
 */
export const WhatsAppMark = ({ size = 18, className }: { size?: number; className?: string }) => (
  <Svg size={size} className={className}>
    <path d="M12.04 3.2a8.8 8.8 0 0 0-7.5 13.38L3.2 20.8l4.3-1.13A8.8 8.8 0 1 0 12.04 3.2Z" />
    <path d="M9.3 8.1c-.3 0-.6.2-.8.5-.45.75-.45 1.75.25 2.95 1 1.8 2.65 3.3 4.55 3.95.9.25 1.6.05 2.05-.55.2-.3.2-.6.05-.7l-1.55-.85c-.2-.1-.5-.05-.6.15l-.4.5c-.95-.4-1.95-1.3-2.4-2.3l.4-.5c.15-.2.2-.4.1-.6L9.8 8.4c-.1-.2-.3-.3-.5-.3Z" />
  </Svg>
);
