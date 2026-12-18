"use client";

import { HOUSE_PLANET, PlanetMark, TOPIC_HOUSE } from "@/components/celestial/marks";
import { cn } from "@/components/ui/cn";

const SIZE = { xs: "h-6 w-6", sm: "h-8 w-8", md: "h-10 w-10", lg: "h-12 w-12" };
const ORB_PX = { xs: 16, sm: 22, md: 28, lg: 34 } as const;

/** House number (1-12) for a v7 topic id or a calendar purpose id. */
export const houseOf = (kind: "topic" | "purpose", id: string | number) => (kind === "topic" ? TOPIC_HOUSE[String(id)] ?? 1 : Number(id) || 1);
export const areaPlanet = (house: number) => HOUSE_PLANET[(house - 1 + 12) % 12];

export function IconMedallion({
  kind,
  id,
  size = "sm",
  className,
  active = false,
}: {
  kind: "topic" | "force" | "purpose";
  id: string | number;
  size?: keyof typeof SIZE;
  className?: string;
  active?: boolean;
}) {
  if (kind !== "force") return null;
  return (
    <span
      aria-hidden
      data-testid="v7-icon"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full border",
        active ? "border-gold-accent bg-gold-wash text-paper" : "border-gold-accent/45 bg-gold-wash/50 text-gold-text",
        SIZE[size],
        className,
      )}
    >
      <PlanetMark planet={String(id)} size={ORB_PX[size]} />
    </span>
  );
}
