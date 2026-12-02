"use client";

import {
  BookOpen, Briefcase, Compass, Flame, Handshake, Heart, House, Landmark, Leaf, type LucideIcon, Megaphone, MessageCircle, Moon,
  MoonStar, Mountain, Orbit, Search, Shuffle, Sparkles, Sprout, Sun, Sunrise, Users, Wallet, Wrench,
} from "lucide-react";
import { cn } from "@/components/ui/cn";

/** Line icons for v7 screens (one family, like the planet glyphs), always inside a gold circle. */
const TOPIC: Record<string, LucideIcon> = {
  self: Sprout, money_family: Wallet, courage_siblings: Megaphone, home_mother: House, romance_children: Heart, daily_work: Wrench,
  marriage_partners: Handshake, sudden_shared: Shuffle, luck_mentors: Compass, career: Landmark, gains_friends: Users, spending_letting_go: MoonStar,
};
const FORCE: Record<string, LucideIcon> = {
  sun: Sun, moon: Moon, mars: Flame, mercury: MessageCircle, jupiter: BookOpen, venus: Sparkles, saturn: Mountain, rahu: Orbit, ketu: Leaf,
};
const PURPOSE: Record<number, LucideIcon> = {
  1: Sunrise, 2: Wallet, 3: Megaphone, 4: House, 5: Heart, 6: Wrench, 7: Handshake, 8: Search, 9: Compass, 10: Briefcase, 11: Users, 12: MoonStar,
};
const SIZE = { xs: "h-6 w-6 [&>svg]:h-3.5 [&>svg]:w-3.5", sm: "h-8 w-8 [&>svg]:h-4 [&>svg]:w-4", md: "h-10 w-10 [&>svg]:h-5 [&>svg]:w-5", lg: "h-12 w-12 [&>svg]:h-6 [&>svg]:w-6" };

export function iconFor(kind: "topic" | "force" | "purpose", id: string | number): LucideIcon {
  if (kind === "topic") return TOPIC[String(id)] ?? Sparkles;
  if (kind === "force") return FORCE[String(id).toLowerCase()] ?? Sparkles;
  return PURPOSE[Number(id)] ?? Sparkles;
}

export function IconMedallion({ kind, id, size = "sm", className, active = false }: { kind: "topic" | "force" | "purpose"; id: string | number; size?: keyof typeof SIZE; className?: string; active?: boolean }) {
  const I = iconFor(kind, id);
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
      <I strokeWidth={1.8} />
    </span>
  );
}
