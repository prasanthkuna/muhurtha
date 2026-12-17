"use client";

import type { ReactNode } from "react";
import { SealCheck, Target, Question, CaretRight } from "@phosphor-icons/react";
import { cn } from "./cn";

export type Certainty = "exact" | "approx" | "unknown";

const CERT: Record<Certainty, { cls: string; Icon: typeof SealCheck }> = {
  exact: { cls: "bg-success-wash text-success-ink", Icon: SealCheck },
  approx: { cls: "bg-warning-wash text-warning-ink", Icon: Target },
  unknown: { cls: "bg-sunken text-ink-secondary", Icon: Question },
};

/** How sure the reading is about the birth details. The label is always passed in, already localised. */
export function CertaintyPill({ level, children, className }: { level: Certainty; children: ReactNode; className?: string }) {
  const { cls, Icon } = CERT[level];
  return (
    <span className={cn("inline-flex min-h-7 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", cls, className)} data-certainty={level}>
      <Icon size={14} weight="duotone" aria-hidden />
      {children}
    </span>
  );
}

/** A tappable "because…" chip that opens the evidence behind a line. */
export function EvidenceChip({
  children, onClick, className, testId,
}: { children: ReactNode; onClick?: () => void; className?: string; testId?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className={cn(
        "inline-flex min-h-8 items-center gap-1 rounded-full bg-gold-wash/70 px-3 py-1 text-xs font-medium text-gold-text ring-1 ring-gold-accent/15 transition active:scale-[0.97]",
        className,
      )}
    >
      <span className="min-w-0 truncate">{children}</span>
      <CaretRight size={12} weight="bold" aria-hidden />
    </button>
  );
}

export type StatusTone = "good" | "mixed" | "care" | "neutral" | "accent";

const TONE: Record<StatusTone, string> = {
  good: "bg-success-wash text-success-ink",
  mixed: "bg-warning-wash text-warning-ink",
  care: "bg-danger-wash text-danger-ink",
  neutral: "bg-sunken text-ink-secondary",
  accent: "bg-gold-wash text-gold-text",
};

export function StatusBadge({ tone = "neutral", children, className }: { tone?: StatusTone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium", TONE[tone], className)}>
      {children}
    </span>
  );
}
