import { PageSkeleton } from "@/components/ui/skeleton";

/** Calm editorial placeholder shaped like the screen that is loading. */
export function LoadingState({ message = "Loading…" }: { message?: string }) {
  return (
    <div>
      <PageSkeleton label={message} />
      <p className="t-meta mt-4 text-center" aria-hidden>{message}</p>
    </div>
  );
}
