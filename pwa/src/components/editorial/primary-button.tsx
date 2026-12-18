import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";

/** Primary CTA — delegates to the single central `Button` primitive. */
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
  return (
    <Button
      variant="primary"
      href={href}
      type={type}
      onClick={onClick}
      className={cn("min-h-12 px-6", className)}
      {...rest}
    >
      {children}
    </Button>
  );
}
