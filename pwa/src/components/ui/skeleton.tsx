import { cn } from "./cn";

/** Shimmering placeholder block. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-4", className)} aria-hidden />;
}

/** Editorial page placeholder: hero + three rows, matching the real layout so nothing jumps. */
export function PageSkeleton({ label }: { label?: string }) {
  return (
    <div className="space-y-4 pt-2" role="status" aria-live="polite" aria-label={label}>
      <Skeleton className="h-3 w-24" />
      <Skeleton className="h-8 w-4/5" />
      <Skeleton className="h-40 w-full rounded-[1.5rem]" />
      <div className="space-y-3">
        <Skeleton className="h-16 w-full rounded-[1.25rem]" />
        <Skeleton className="h-16 w-full rounded-[1.25rem]" />
        <Skeleton className="h-16 w-full rounded-[1.25rem]" />
      </div>
      {label ? <span className="sr-only">{label}</span> : null}
    </div>
  );
}
