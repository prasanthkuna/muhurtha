import type { ReactNode } from "react";
import { cn } from "./cn";

/** Calm, centred empty / unavailable state. All copy is passed in (localised by the caller). */
export function EmptyState({
  title, body, action, icon, className, testId,
}: { title: ReactNode; body?: ReactNode; action?: ReactNode; icon?: ReactNode; className?: string; testId?: string }) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-10 text-center", className)} data-testid={testId}>
      {icon ? <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-gold-wash text-gold-text">{icon}</div> : null}
      <h2 className="t-h2">{title}</h2>
      {body ? <p className="t-muted mt-2 max-w-xs">{body}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
