"use client";

import { HOUSE_PLANET, PlanetMark, TOPIC_HOUSE } from "@/components/celestial/marks";
import { cn } from "@/components/ui/cn";

/**
 * MUH-16 symbols. Planets always show their real glyph (in the same gold medallion as before, no stand-in pictures).
 * Life areas default to words; where a mark helps, an area carries the glyph of its significator planet (no ring, no picture).
 */
const SIZE = { xs: "h-6 w-6 text-[13px]", sm: "h-8 w-8 text-[17px]", md: "h-10 w-10 text-[21px]", lg: "h-12 w-12 text-[26px]" };

/** House number (1-12) for a v7 topic id or a calendar purpose id. */
export const houseOf = (kind: "topic" | "purpose", id: string | number) => (kind === "topic" ? TOPIC_HOUSE[String(id)] ?? 1 : Number(id) || 1);
export const areaPlanet = (house: number) => HOUSE_PLANET[(house - 1 + 12) % 12];

export function IconMedallion({ kind, id, size = "sm", className, active = false }: { kind: "topic" | "force" | "purpose"; id: string | number; size?: keyof typeof SIZE; className?: string; active?: boolean }) {
  // Life areas are words only: a repeated significator glyph (Jupiter for four areas, Sun for two) read as noise on real data.
  if (kind !== "force") return null;
  return (
    <span
      aria-hidden
      data-testid="v7-icon"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full border",
        active ? "border-gold-accent bg-gold-accent text-paper" : "border-gold-accent/45 bg-gold-wash/50 text-gold-text",
        SIZE[size],
        className,
      )}
    >
      <PlanetMark planet={String(id)} />
    </span>
  );
}
