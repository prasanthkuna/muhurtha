import type { ElementType, ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "./cn";

export type SurfaceVariant = "card" | "hero" | "muted" | "outline" | "plain";

const VARIANT: Record<SurfaceVariant, string> = {
  card: "rounded-[1.25rem] bg-paper p-4 shadow-card ring-1 ring-line",
  hero: "surface-hero relative overflow-hidden rounded-[1.5rem] p-5 shadow-hero ring-1 ring-gold-accent/15",
  muted: "rounded-[1.25rem] bg-sunken/70 p-4",
  outline: "rounded-[1.25rem] p-4 ring-1 ring-line",
  plain: "",
};

type SurfaceProps<T extends ElementType> = {
  as?: T;
  variant?: SurfaceVariant;
  className?: string;
  children?: ReactNode;
} & Omit<ComponentPropsWithoutRef<T>, "as" | "className" | "children">;

/** The one container for grouped content. Pick a variant; never hand-roll border + shadow + radius. */
export function Surface<T extends ElementType = "section">({ as, variant = "card", className, children, ...rest }: SurfaceProps<T>) {
  const Tag = (as ?? "section") as ElementType;
  return (
    <Tag className={cn(VARIANT[variant], className)} {...rest}>
      {children}
    </Tag>
  );
}

/** Eyebrow + title (+ optional action) at the top of a section. */
export function SectionHeader({
  eyebrow, title, action, className, as = "h2", id,
}: { eyebrow?: ReactNode; title?: ReactNode; action?: ReactNode; className?: string; as?: "h1" | "h2" | "h3"; id?: string }) {
  const H = as;
  return (
    <div className={cn("flex items-end justify-between gap-3", className)}>
      <div className="min-w-0">
        {eyebrow ? <p className="t-eyebrow">{eyebrow}</p> : null}
        {title ? <H id={id} className={cn(as === "h1" ? "t-h1" : "t-h2", eyebrow ? "mt-1" : "")}>{title}</H> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/** Hairline divider. */
export function Divider({ className }: { className?: string }) {
  return <hr className={cn("my-4 border-0 border-t border-line", className)} />;
}
