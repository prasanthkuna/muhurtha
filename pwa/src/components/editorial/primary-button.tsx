import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/components/ui/cn";

export function PrimaryButton({
  href,
  onClick,
  children,
  className,
  type = "button",
  ...rest
}: {
  href?: string;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
  type?: "button" | "submit";
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const classes = cn(
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-gold-button px-6 text-sm font-semibold text-white shadow-card transition active:scale-[0.98] hover:brightness-105 disabled:opacity-50",
    className,
  );
  if (href) {
    return (
      <Link href={href} className={classes}>
        {children}
      </Link>
    );
  }
  return (
    <button type={type} onClick={onClick} className={classes} {...rest}>
      {children}
    </button>
  );
}
