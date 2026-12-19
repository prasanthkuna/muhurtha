"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Calendar, Plus, Square, User, X } from "lucide-react";
import { Sheet, SheetHeader } from "@/components/ui/sheet";

const COMPOSER_COPY = {
  en: {
    placeholder: "Ask about your chart, Dasha, or best timing…",
    contextTitle: "Attach context",
    contextEyebrow: "Ask Context",
    chartHeading: "Reading chart",
    selfLabel: "You (your chart)",
    dateHeading: "Target date",
    today: "Today",
    tomorrow: "Tomorrow",
    customDate: "Pick date",
    done: "Done",
    sendLabel: "Send question",
    stopLabel: "Stop generating",
    attachLabel: "Attach chart or target date",
  },
  te: {
    placeholder: "మీ జాతకం, దశలు లేదా శుభ ముహూర్తం గురించి అడగండి…",
    contextTitle: "సందర్భం జోడించండి",
    contextEyebrow: "అడగండి సందర్భం",
    chartHeading: "జాతకం ఎంపిక",
    selfLabel: "మీరు (మీ జాతకం)",
    dateHeading: "తేదీ ఎంపిక",
    today: "ఈరోజు",
    tomorrow: "రేపు",
    customDate: "తేదీ ఎంచుకోండి",
    done: "పూర్తయింది",
    sendLabel: "ప్రశ్న పంపండి",
    stopLabel: "ఆపండి",
    attachLabel: "జాతకం లేదా తేదీ జోడించండి",
  },
  hi: {
    placeholder: "अपनी कुंडली, दशा या शुभ मुहूर्त के बारे में पूछें…",
    contextTitle: "संदर्भ जोड़ें",
    contextEyebrow: "सवाल संदर्भ",
    chartHeading: "कुंडली चुनें",
    selfLabel: "आप (आपकी कुंडली)",
    dateHeading: "तारीख चुनें",
    today: "आज",
    tomorrow: "कल",
    customDate: "तारीख चुनें",
    done: "ठीक है",
    sendLabel: "सवाल भेजें",
    stopLabel: "रोकें",
    attachLabel: "कुंडली या तारीख जोड़ें",
  },
} as const;

function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function AskComposer({
  value,
  onChange,
  onSubmit,
  onStop,
  streaming,
  locale,
  todayIso,
  targetDate,
  onTargetDateChange,
  chartProfiles,
  activeChartProfileId,
  onChartProfileChange,
  activeChartLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  streaming: boolean;
  locale: "en" | "te" | "hi";
  todayIso: string;
  targetDate: string;
  onTargetDateChange: (d: string) => void;
  chartProfiles: { id: string; label: string }[];
  activeChartProfileId: string | null;
  onChartProfileChange: (id: string | null) => void;
  activeChartLabel: string;
}) {
  const c = COMPOSER_COPY[locale] ?? COMPOSER_COPY.en;
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [contextOpen, setContextOpen] = useState(false);

  // Auto-grow textarea cleanly up to 144px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [value]);

  const tomorrowIso = addDaysIso(todayIso, 1);
  const hasCustomDate = targetDate !== todayIso;
  const canSend = value.trim().length >= 3 && !streaming;

  return (
    <div className="ask-composer-dock">
      {/* Attached context chips (when non-default date or chart is set) */}
      {hasCustomDate || activeChartProfileId ? (
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5 px-1">
          {activeChartProfileId ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-gold bg-gold-wash px-2.5 py-0.5 text-xs font-medium text-gold-text">
              <User className="h-3 w-3" aria-hidden="true" />
              {activeChartLabel}
              <button
                type="button"
                onClick={() => onChartProfileChange(null)}
                aria-label="Reset chart"
                className="ml-0.5 rounded-full p-0.5 hover:bg-canvas/50"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ) : null}
          {hasCustomDate ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-paper px-2.5 py-0.5 text-xs font-medium text-ink">
              <Calendar className="h-3 w-3 text-gold-text" aria-hidden="true" />
              {targetDate === tomorrowIso ? c.tomorrow : targetDate}
              <button
                type="button"
                onClick={() => onTargetDateChange(todayIso)}
                aria-label="Reset date"
                className="ml-0.5 rounded-full p-0.5 hover:bg-sunken"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ) : null}
        </div>
      ) : null}

      {/* Floating rounded ChatGPT-style text composer pill (NO voice buttons) */}
      <div className="flex items-end gap-2 rounded-3xl border border-line-strong bg-paper px-2.5 py-2 shadow-float transition focus-within:border-gold">
        <button
          type="button"
          onClick={() => setContextOpen(true)}
          aria-label={c.attachLabel}
          className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-canvas text-muted transition hover:border-line-strong hover:text-ink"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>

        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          maxLength={1500}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (canSend) onSubmit();
            }
          }}
          placeholder={c.placeholder}
          className="max-h-36 min-h-9 flex-1 resize-none bg-transparent py-1.5 text-base leading-snug text-ink placeholder:text-muted focus:outline-none"
        />

        {streaming ? (
          <button
            type="button"
            onClick={onStop}
            aria-label={c.stopLabel}
            className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-canvas transition hover:opacity-90"
          >
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onSubmit}
            disabled={!canSend}
            aria-label={c.sendLabel}
            className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-canvas transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Context Attachment Sheet */}
      <Sheet open={contextOpen} onClose={() => setContextOpen(false)} label={c.contextTitle} tone="canvas">
        <SheetHeader eyebrow={c.contextEyebrow} title={c.contextTitle} />
        <div className="space-y-5">
          {/* Chart Scope */}
          <div>
            <p className="t-eyebrow mb-2 text-muted">{c.chartHeading}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onChartProfileChange(null)}
                className={
                  !activeChartProfileId
                    ? "rounded-full border border-gold bg-gold-wash px-3.5 py-1.5 text-xs font-semibold text-gold-text"
                    : "rounded-full border border-line bg-paper px-3.5 py-1.5 text-xs font-medium text-ink"
                }
              >
                {c.selfLabel}
              </button>
              {chartProfiles.map((p) => {
                const selected = p.id === activeChartProfileId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChartProfileChange(p.id)}
                    className={
                      selected
                        ? "rounded-full border border-gold bg-gold-wash px-3.5 py-1.5 text-xs font-semibold text-gold-text"
                        : "rounded-full border border-line bg-paper px-3.5 py-1.5 text-xs font-medium text-ink"
                    }
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Target Date */}
          <div>
            <p className="t-eyebrow mb-2 text-muted">{c.dateHeading}</p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onTargetDateChange(todayIso)}
                className={
                  targetDate === todayIso
                    ? "rounded-full border border-gold bg-gold-wash px-3.5 py-1.5 text-xs font-semibold text-gold-text"
                    : "rounded-full border border-line bg-paper px-3.5 py-1.5 text-xs font-medium text-ink"
                }
              >
                {c.today}
              </button>
              <button
                type="button"
                onClick={() => onTargetDateChange(tomorrowIso)}
                className={
                  targetDate === tomorrowIso
                    ? "rounded-full border border-gold bg-gold-wash px-3.5 py-1.5 text-xs font-semibold text-gold-text"
                    : "rounded-full border border-line bg-paper px-3.5 py-1.5 text-xs font-medium text-ink"
                }
              >
                {c.tomorrow}
              </button>
              <label className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5 text-xs font-medium text-ink">
                <Calendar className="h-3.5 w-3.5 text-gold-text" aria-hidden="true" />
                <input
                  type="date"
                  value={targetDate}
                  onChange={(e) => {
                    if (e.target.value) onTargetDateChange(e.target.value);
                  }}
                  aria-label={c.customDate}
                  className="bg-transparent text-xs text-ink focus:outline-none"
                />
              </label>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setContextOpen(false)}
            className="w-full rounded-2xl bg-ink py-2.5 text-sm font-semibold text-canvas transition hover:opacity-90"
          >
            {c.done}
          </button>
        </div>
      </Sheet>
    </div>
  );
}
