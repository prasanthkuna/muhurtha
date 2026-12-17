"use client";

import { MotionConfig } from "motion/react";
import { Toaster } from "sonner";

/** App-wide UI providers: one motion policy (honours the OS reduced-motion setting) and one toast host. */
export function UiProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ type: "spring", stiffness: 420, damping: 38, mass: 0.9 }}>
      {children}
      <Toaster
        position="top-center"
        offset="max(0.75rem, env(safe-area-inset-top))"
        gap={8}
        toastOptions={{
          classNames: {
            toast: "!rounded-2xl !border !border-line !bg-paper !text-ink !shadow-float !font-sans",
            title: "!text-sm !font-medium",
            description: "!text-xs !text-ink-secondary",
          },
        }}
      />
    </MotionConfig>
  );
}

export { toast } from "sonner";
