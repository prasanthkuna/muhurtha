import { cn } from "@/components/ui/cn";

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  className,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  className?: string;
}) {
  return (
    <header className={cn("mb-4 space-y-1.5 pt-1", className)}>
      {eyebrow ? <p className="t-eyebrow">{eyebrow}</p> : null}
      <h1 className="t-h1">{title}</h1>
      {subtitle ? <p className="t-body text-ink-secondary">{subtitle}</p> : null}
    </header>
  );
}
