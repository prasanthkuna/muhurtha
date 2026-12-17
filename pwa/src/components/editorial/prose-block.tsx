import { cn } from "@/components/ui/cn";

/** Legacy name kept for existing screens; renders the shared card surface. */
export function ProseBlock({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-[1.25rem] bg-paper p-4 text-body text-ink-secondary shadow-card ring-1 ring-line", className)}>
      {children}
    </div>
  );
}
