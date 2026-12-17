import type { ReactNode } from "react";
import { cn } from "./cn";

/**
 * Semantic type roles. Sizes come from the single scale in globals.css and grow slightly for
 * Telugu and Hindi (via :lang). Prefer these (or the t-* classes) over pixel literals.
 */
type P = { children?: ReactNode; className?: string; id?: string };

export const Hero = ({ children, className, id }: P) => <h1 id={id} className={cn("t-hero", className)}>{children}</h1>;
export const H1 = ({ children, className, id }: P) => <h1 id={id} className={cn("t-h1", className)}>{children}</h1>;
export const H2 = ({ children, className, id }: P) => <h2 id={id} className={cn("t-h2", className)}>{children}</h2>;
export const H3 = ({ children, className, id }: P) => <h3 id={id} className={cn("t-h3", className)}>{children}</h3>;
export const Body = ({ children, className, id }: P) => <p id={id} className={cn("t-body", className)}>{children}</p>;
export const Muted = ({ children, className, id }: P) => <p id={id} className={cn("t-muted", className)}>{children}</p>;
export const Meta = ({ children, className, id }: P) => <p id={id} className={cn("t-meta", className)}>{children}</p>;
export const Eyebrow = ({ children, className, id }: P) => <p id={id} className={cn("t-eyebrow", className)}>{children}</p>;
