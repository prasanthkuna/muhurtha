"use client";

import { useEffect, useState } from "react";
import { Bell, BellRinging, CalendarPlus, CheckCircle, ShareNetwork } from "@phosphor-icons/react";
import { Sheet, SheetHeader } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import type { CalEventType, CalSlot } from "@/lib/bond";
import { CAL_UI, EVENT_TYPES, slotCopyFor, type CalLang } from "@/lib/calendar-copy";
import { buildMuhurtaIcs, downloadIcsFile, fmtRange, type ClockFmt } from "@/lib/calendar-ics";
import { currentSubscription, enablePush, permissionState, pushSupported } from "@/lib/web-push";

export type LockConfirmPayload = {
  slot: CalSlot;
  note: string;
  remind20m: boolean;
};

export function LockMomentSheet({
  open,
  onClose,
  slot,
  dateIso,
  dateLabel,
  timezone,
  eventType,
  clockFmt,
  lang,
  saving,
  onConfirm,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  slot: CalSlot | null;
  dateIso: string;
  dateLabel: string;
  timezone: string;
  eventType: CalEventType;
  clockFmt: ClockFmt;
  lang: CalLang;
  saving: boolean;
  onConfirm: (payload: LockConfirmPayload) => Promise<void> | void;
  onToast: (msg: string) => void;
}) {
  const [note, setNote] = useState("");
  const [remind20m, setRemind20m] = useState(true);
  const [pushReady, setPushReady] = useState<boolean | null>(null);
  const [enablingPush, setEnablingPush] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNote("");
    setRemind20m(true);
    let cancelled = false;
    (async () => {
      if (!pushSupported()) {
        if (!cancelled) setPushReady(false);
        return;
      }
      const perm = permissionState();
      const sub = perm === "granted" ? await currentSubscription().catch(() => null) : null;
      if (!cancelled) setPushReady(perm === "granted" && Boolean(sub));
    })();
    return () => {
      cancelled = true;
    };
  }, [open, slot?.id]);

  if (!slot) return null;

  const slotCopy = slotCopyFor(slot.code);
  const eventDef = EVENT_TYPES.find((e) => e.id === eventType) ?? EVENT_TYPES[0]!;
  const rangeStr = fmtRange(slot.start, slot.end, clockFmt);
  const resolvedTitle = note.trim() || `${eventDef.label[lang]} · ${slotCopy.name[lang]}`;

  const handleEnablePush = async () => {
    setEnablingPush(true);
    try {
      await enablePush(lang, timezone);
      setPushReady(true);
    } catch {
      setPushReady(false);
    } finally {
      setEnablingPush(false);
    }
  };

  const handleIcs = () => {
    const ics = buildMuhurtaIcs({
      uid: `muhurtha-${dateIso}-${slot.id}`,
      title: resolvedTitle,
      description: `${slotCopy.name[lang]} (${rangeStr}) — ${slotCopy.reason[lang]}\nScheduled with Muhūrta`,
      date: dateIso,
      start: slot.start,
      end: slot.end,
      timezone,
      alarmMinutes: remind20m ? 20 : 0,
    });
    downloadIcsFile(`muhurtha-${dateIso}-${slot.code}.ics`, ics);
    onToast(CAL_UI.icsReady[lang]);
  };

  const handleShare = async () => {
    const text = `${resolvedTitle}\n${dateLabel} · ${rangeStr}\n${slotCopy.name[lang]} — ${slotCopy.reason[lang]}\nhttps://muhurtha-app.vercel.app/calendar?date=${dateIso}&intent=${eventType}`;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: resolvedTitle, text });
        return;
      } catch {
        /* fallback to clipboard */
      }
    }
    try {
      await navigator.clipboard?.writeText(text);
      onToast(CAL_UI.shareCopied[lang]);
    } catch {
      onToast(CAL_UI.shareCopied[lang]);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} testId="lock-moment-sheet" label={CAL_UI.lockTitle[lang]}>
      <SheetHeader
        eyebrow={`${dateLabel} · ${rangeStr}`}
        title={CAL_UI.lockTitle[lang]}
      />

      <div className="space-y-4 pb-2">
        {/* Selected slot summary pill */}
        <div className="rounded-2xl bg-sunken px-3.5 py-3 ring-1 ring-line">
          <div className="flex items-center justify-between gap-2">
            <span className="t-h3 text-ink">{slotCopy.name[lang]}</span>
            <span className="rounded-full bg-gold-wash px-2.5 py-0.5 text-meta font-semibold text-gold-text tabular-nums">
              {slot.score}/100
            </span>
          </div>
          <p className="t-muted mt-1">{slotCopy.reason[lang]}</p>
        </div>

        {/* Optional short label (16px+ text-base to prevent iOS zoom) */}
        <div>
          <label htmlFor="muhurta-lock-note" className="t-meta block font-medium text-ink-secondary">
            {CAL_UI.noteLabel[lang]}
          </label>
          <input
            id="muhurta-lock-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={100}
            placeholder={CAL_UI.notePlaceholder[lang]}
            className="mt-1.5 w-full min-h-11 rounded-2xl bg-canvas px-3.5 py-2.5 text-base text-ink ring-1 ring-line-strong placeholder:text-ink-tertiary focus:outline-none focus:ring-2 focus:ring-gold-accent"
          />
        </div>

        {/* 20-min reminder toggle */}
        <div className="rounded-2xl bg-canvas px-3.5 py-3 ring-1 ring-line">
          <button
            type="button"
            role="switch"
            aria-checked={remind20m}
            onClick={() => setRemind20m((v) => !v)}
            className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
          >
            <span className="flex items-start gap-2.5">
              {remind20m ? (
                <BellRinging size={20} weight="duotone" className="mt-0.5 shrink-0 text-gold-text" aria-hidden />
              ) : (
                <Bell size={20} weight="light" className="mt-0.5 shrink-0 text-ink-tertiary" aria-hidden />
              )}
              <span>
                <span className="block text-sm font-semibold text-ink">{CAL_UI.notify20m[lang]}</span>
                <span className="t-meta block mt-0.5">{CAL_UI.notifySub[lang]}</span>
              </span>
            </span>
            <span
              className={
                remind20m
                  ? "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full bg-gold-button transition-colors"
                  : "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full bg-line-strong transition-colors"
              }
            >
              <span
                className={
                  remind20m
                    ? "inline-block h-5 w-5 translate-x-5 rounded-full bg-paper shadow-card transition-transform"
                    : "inline-block h-5 w-5 translate-x-0.5 rounded-full bg-paper shadow-card transition-transform"
                }
              />
            </span>
          </button>

          {remind20m && pushReady === false && pushSupported() ? (
            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line pt-2.5">
              <p className="t-meta text-ink-secondary">{CAL_UI.enablePushPrompt[lang]}</p>
              <button
                type="button"
                disabled={enablingPush}
                onClick={handleEnablePush}
                className="shrink-0 rounded-full bg-gold-wash px-3 py-1.5 text-meta font-semibold text-gold-text transition hover:brightness-95"
              >
                {CAL_UI.enablePushCta[lang]}
              </button>
            </div>
          ) : null}

          {remind20m && pushReady === true ? (
            <p className="mt-2 flex items-center gap-1.5 border-t border-line pt-2 text-meta font-medium text-cal-good-ink">
              <CheckCircle size={15} weight="fill" aria-hidden />
              {CAL_UI.pushEnabled[lang]}
            </p>
          ) : null}
        </div>

        {/* Primary Lock CTA */}
        <Button
          variant="primary"
          className="w-full"
          disabled={saving}
          onClick={() => onConfirm({ slot, note: resolvedTitle, remind20m })}
          data-testid="confirm-lock-moment"
        >
          {saving ? CAL_UI.saving[lang] : CAL_UI.lockCta[lang]}
        </Button>

        {/* Secondary actions: .ics & Share */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleIcs}
            data-testid="download-ics-btn"
            className="btn-share w-full hover:border-gold-accent/50 hover:bg-gold-wash/40 hover:text-gold-text"
          >
            <CalendarPlus size={18} weight="regular" aria-hidden />
            <span>{CAL_UI.addIcs[lang]}</span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            data-testid="share-slot-btn"
            className="btn-share w-full hover:border-gold-accent/50 hover:bg-gold-wash/40 hover:text-gold-text"
          >
            <ShareNetwork size={18} weight="regular" aria-hidden />
            <span>{CAL_UI.shareSlot[lang]}</span>
          </button>
        </div>
      </div>
    </Sheet>
  );
}
