import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "ink" | "whatsapp" | "share";

const V: Record<ButtonVariant, string> = {
  primary: "bg-gold-button text-white shadow-card hover:brightness-105",
  secondary: "bg-paper text-gold-text ring-1 ring-gold-accent/30 hover:bg-gold-wash/50",
  ghost: "text-gold-text hover:bg-gold-wash/50",
  ink: "bg-ink text-paper hover:bg-ink/90",
  whatsapp: "bg-wa-green text-white shadow-card hover:bg-wa-green-hover",
  share: "border border-line-strong bg-paper text-ink hover:border-gold-accent/50 hover:bg-gold-wash/40 hover:text-gold-text",
};

export function buttonClasses(variant: ButtonVariant = "primary", className?: string) {
  return cn(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50",
    V[variant],
    className,
  );
}

/** One button look for the whole app. Supports `href` for link-styled CTAs. */
export function Button({
  variant = "primary",
  className,
  type = "button",
  href,
  children,
  ...rest
}: {
  variant?: ButtonVariant;
  href?: string;
  children?: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const classes = buttonClasses(variant, className);
  if (href) {
    return (
      <Link href={href} className={classes} {...(rest as unknown as AnchorHTMLAttributes<HTMLAnchorElement>)}>
        {children}
      </Link>
    );
  }
  return (
    <button type={type} className={classes} {...rest}>
      {children}
    </button>
  );
}
