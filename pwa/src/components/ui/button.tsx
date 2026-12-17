import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "ink";

const V: Record<ButtonVariant, string> = {
  primary: "bg-gold-button text-white shadow-card hover:brightness-105",
  secondary: "bg-paper text-gold-text ring-1 ring-gold-accent/30 hover:bg-gold-wash/50",
  ghost: "text-gold-text hover:bg-gold-wash/50",
  ink: "bg-ink text-paper hover:bg-ink/90",
};

/** One button look for the whole app. */
export function Button({ variant = "primary", className, type = "button", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50",
        V[variant],
        className,
      )}
      {...rest}
    />
  );
}
