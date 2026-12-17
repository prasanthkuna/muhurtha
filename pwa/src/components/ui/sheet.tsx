"use client";

import { Drawer } from "@base-ui/react/drawer";
import type { ReactNode } from "react";
import { cn } from "./cn";

export type SheetProps = {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Kept on the popup so existing e2e hooks (explain-sheet, share-sheet, paywall…) still resolve. */
  testId?: string;
  /** id of the heading inside the sheet that names it. */
  labelledBy?: string;
  /** Accessible name when there is no visible heading. */
  label?: string;
  tone?: "paper" | "canvas";
  /** auto: content height (capped); tall: near full height; full: edge to edge (no handle, no rounding). */
  size?: "auto" | "tall" | "full";
  /** Stacking layer, for the rare sheet that opens above another one. */
  layer?: number;
  className?: string;
  contentClassName?: string;
  lang?: string;
};

/**
 * The one bottom sheet for the whole app (Base UI Drawer): swipe down or tap outside to close,
 * Escape closes, focus is trapped and returned, the page behind does not scroll,
 * and the bottom safe area is respected. Visuals live in globals.css (.sheet-*).
 */
export function Sheet({
  open, onClose, children, testId, labelledBy, label, tone = "paper", size = "auto", layer = 120,
  className, contentClassName, lang,
}: SheetProps) {
  return (
    <Drawer.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      swipeDirection="down"
    >
      <Drawer.Portal>
        <Drawer.Backdrop className="sheet-backdrop" style={{ zIndex: layer }} />
        <Drawer.Viewport className="sheet-viewport" style={{ zIndex: layer }}>
          <Drawer.Popup
            className={cn("sheet-popup", className)}
            data-tone={tone}
            data-size={size}
            data-testid={testId}
            aria-labelledby={labelledBy}
            aria-label={labelledBy ? undefined : label}
            lang={lang}
          >
            <div className="sheet-handle" aria-hidden />
            <Drawer.Content className={cn("sheet-content", contentClassName)}>{children}</Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

/** Standard sheet header: small eyebrow, serif title, optional trailing action. */
export function SheetHeader({
  eyebrow, title, id, action, className,
}: { eyebrow?: ReactNode; title: ReactNode; id?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-4 flex items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        {eyebrow ? <p className="t-eyebrow">{eyebrow}</p> : null}
        <h2 id={id} className="t-h2 mt-1">{title}</h2>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
