"use client";

import { useMemo } from "react";
import { useLocale } from "@/context/locale-context";
import { cn } from "@/components/ui/cn";
import { clock, type CalDay } from "@/lib/bond";

type Kind = "auspicious" | "mixed" | "quiet";

const COPY = {
  en: { auspicious: "Auspicious", mixed: "Mixed", quiet: "Quiet", aria: "Time of day" },
  te: { auspicious: "శుభం", mixed: "అటూ ఇటూ", quiet: "ప్రశాంతం", aria: "రోజులో సమయాలు" },
  hi: { auspicious: "शुभ", mixed: "मिला-जुला", quiet: "शांत", aria: "दिन के समय" },
} as const;

const FILL: Record<Kind, string> = {
  auspicious: "bg-cal-good-border",
  mixed: "bg-cal-gold-border",
  quiet: "bg-cal-sacred-border",
};
const DOT: Record<Kind, string> = { auspicious: "bg-cal-good-border", mixed: "bg-cal-gold-border", quiet: "bg-cal-sacred-border" };

const FROM = 6 * 60;
const TO = 22 * 60;
const toMin = (hhmm?: string | null) => {
  const m = /(\d{1,2}):(\d{2})/.exec(hhmm ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const clip = (n: number) => Math.max(FROM, Math.min(TO, n));

type Seg = { from: number; to: number; kind: Kind };

/** Day timeline (6 AM–10 PM): the best slot is auspicious, Rahu Kalam is quiet, the rest follows the day's tone. */
export function buildSegments(d: Pick<CalDay, "tone" | "best" | "best_kind" | "rahu">): Seg[] {
  const base: Kind = d.tone === "rest" ? "quiet" : "mixed";
  const marks: Seg[] = [];
  const rahuA = toMin(d.rahu?.start), rahuB = toMin(d.rahu?.end);
  if (rahuA != null && rahuB != null && rahuB > rahuA) marks.push({ from: clip(rahuA), to: clip(rahuB), kind: "quiet" });
  const bA = toMin(d.best?.start), bB = toMin(d.best?.end);
  if (bA != null && bB != null && bB > bA) marks.push({ from: clip(bA), to: clip(bB), kind: d.best_kind === "calm" ? "mixed" : "auspicious" });
  // Paint base, then Rahu, then the best slot on top (best wins where they overlap).
  const cuts = new Set<number>([FROM, TO]);
  marks.forEach((m) => { cuts.add(m.from); cuts.add(m.to); });
  const pts = [...cuts].sort((a, b) => a - b);
  const out: Seg[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (b <= a) continue;
    const mid = (a + b) / 2;
    const hit = [...marks].reverse().find((m) => mid >= m.from && mid < m.to);
    const kind = hit?.kind ?? base;
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.to = b;
    else out.push({ from: a, to: b, kind });
  }
  return out;
}

const TICKS = [6, 12, 18, 22];

export function SlotRibbon({ day, nowMin, compact, className }: { day: Pick<CalDay, "tone" | "best" | "best_kind" | "rahu">; nowMin?: number | null; compact?: boolean; className?: string }) {
  const { locale } = useLocale();
  const c = COPY[(locale === "te" || locale === "hi" ? locale : "en") as keyof typeof COPY];
  const segs = useMemo(() => buildSegments(day), [day]);
  const span = TO - FROM;
  const kinds = [...new Set(segs.map((s) => s.kind))];
  const nowPct = nowMin != null && nowMin >= FROM && nowMin <= TO ? ((nowMin - FROM) / span) * 100 : null;
  return (
    <div className={cn("space-y-1.5", className)} data-testid="slot-ribbon" role="img" aria-label={c.aria}>
      <div className="relative flex h-3 overflow-hidden rounded-full bg-sunken">
        {segs.map((s) => (
          <span
            key={s.from}
            className={cn("h-full", FILL[s.kind])}
            style={{ width: `${((s.to - s.from) / span) * 100}%` }}
            data-kind={s.kind}
            title={`${clock(`${Math.floor(s.from / 60)}:${String(s.from % 60).padStart(2, "0")}`)}–${clock(`${Math.floor(s.to / 60)}:${String(s.to % 60).padStart(2, "0")}`)}`}
          />
        ))}
        {nowPct != null ? <span className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: `${nowPct}%` }} data-testid="slot-now" /> : null}
      </div>
      {compact ? null : (
        <div className="relative h-3.5 text-meta leading-none text-ink-tertiary" aria-hidden>
          {TICKS.map((h, i) => (
            <span key={h} className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full tabular-nums" style={{ left: `${((h * 60 - FROM) / span) * 100}%` }} data-i={i}>
              {clock(`${h}:00`)}
            </span>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-secondary">
        {(["auspicious", "mixed", "quiet"] as Kind[]).filter((k) => kinds.includes(k)).map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5"><span className={cn("size-2.5 rounded-full", DOT[k])} />{c[k]}</span>
        ))}
      </div>
    </div>
  );
}
