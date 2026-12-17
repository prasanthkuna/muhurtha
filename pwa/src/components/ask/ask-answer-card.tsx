"use client";

import { ProseBlock } from "@/components/editorial/prose-block";
import { WindowPillRow } from "@/components/editorial/window-time-pill";
import { useLocale } from "@/context/locale-context";
import type { AskAi, AskAnswerResult } from "@/lib/engine-parsers";
import { Glyph } from "@/components/ui/glyph";
import { GRAHA_GLYPHS } from "@/lib/glyphs";
import { formatTimesInString, formatWindowRange } from "@/lib/format-time";
import { ShareUnit } from "@/components/share/share-unit";
import type { CardData } from "@/lib/share/card-types";
import { clip } from "@/lib/share/builders";
import { useState } from "react";
import Link from "next/link";
import { savePlan } from "@/lib/saved-plans";

async function enginePost(action: string, body: Record<string, unknown>): Promise<boolean> {
  try {
    const r = await fetch("/api/engine", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...body }) });
    return r.ok;
  } catch {
    return false;
  }
}

const AI_LABELS = {
  en: { why: "Why", when: "When", tip: "One thing to do", good: "Good", caution: "Careful" },
  te: { why: "ఎందుకంటే", when: "ఎప్పుడు", tip: "ఒక్క పని చేయండి", good: "మంచి టైమ్", caution: "జాగ్రత్త" },
  hi: { why: "क्यों", when: "कब", tip: "एक काम कीजिए", good: "अच्छा समय", caution: "सावधानी" },
} as const;

/** Engine dates ("2027-03" or "2027-03-15") as a short month-year range in the user's language. */
function rangeLabel(from: string, to: string, locale: string): string {
  const tag = locale === "te" ? "te-IN" : locale === "hi" ? "hi-IN" : "en-IN";
  const parse = (v: string) => {
    const m = /^(\d{4})-(\d{2})/.exec(v);
    return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 15)) : null;
  };
  const a = parse(from);
  const b = to ? parse(to) : null;
  if (!a) return from;
  const my = new Intl.DateTimeFormat(tag, { month: "short", year: "numeric", timeZone: "UTC" });
  const mo = new Intl.DateTimeFormat(tag, { month: "short", timeZone: "UTC" });
  if (!b || (a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth())) return my.format(a);
  if (a.getUTCFullYear() === b.getUTCFullYear()) return `${mo.format(a)} – ${my.format(b)}`;
  return `${my.format(a)} – ${my.format(b)}`;
}

/** MUH-18 answer card: one-line headline, why (planet glyph + reason), when (engine dates), one tip. */
function AiAnswer({ ai, locale }: { ai: AskAi; locale: string }) {
  const L = AI_LABELS[(locale === "te" || locale === "hi" ? locale : "en") as keyof typeof AI_LABELS];
  return (
    <div data-testid="ask-ai">
      <p className="mt-2 font-serif text-lead font-semibold leading-snug text-ink">{ai.headline}</p>
      {ai.why.length ? (
        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary">{L.why}</p>
          <ul className="mt-2 space-y-2.5">
            {ai.why.map((w) => (
              <li key={w.text} className="flex gap-2.5 text-body leading-relaxed text-ink-secondary">
                {w.planet !== "none" ? (
                  <Glyph name={GRAHA_GLYPHS[w.planet.toLowerCase()] ?? "ask"} size={18} className="mt-1 shrink-0 text-gold-text" aria-label={w.planet} />
                ) : (
                  <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-accent" />
                )}
                <span>{w.text}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {ai.when.length ? (
        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary">{L.when}</p>
          <ul className="mt-2 divide-y divide-line/70 rounded-xl border border-line/80">
            {ai.when.map((w) => (
              <li key={`${w.from}-${w.to}`} className="flex gap-2.5 px-3 py-2.5">
                <span className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${w.good ? "bg-success-ink" : "bg-warning-ink"}`} aria-label={w.good ? L.good : L.caution} />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold tabular-nums text-gold-text">{rangeLabel(w.from, w.to, locale)}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-ink">{w.label}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {ai.tip ? (
        <div className="mt-4 border-l-2 border-gold-accent/70 pl-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-gold-text">{L.tip}</p>
          <p className="mt-1 text-body leading-relaxed text-ink">{ai.tip}</p>
        </div>
      ) : null}
    </div>
  );
}

export function AskAnswerCard({
  result,
  question,
  onAsk,
}: {
  result: AskAnswerResult;
  question?: string;
  onAsk?: (q: string) => void;
}) {
  const { t, locale } = useLocale();
  const ai = result.ai ?? null;
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [reminded, setReminded] = useState(false);

  const buildFull = (): CardData | null => {
              if (ai) {
                const w = ai.when.find((x) => x.good) ?? ai.when[0];
                const lead = ai.why.find((x) => x.planet !== "none")?.planet.toLowerCase();
                return {
                  title: clip(ai.headline, 88) ?? t("ask.answerLabel"),
                  value: w ? rangeLabel(w.from, w.to, locale) : undefined,
                  body: clip(ai.why.map((x) => x.text).join(" "), 280),
                  glyph: GRAHA_GLYPHS[lead ?? ""] ?? "ask",
                };
              }
              const w = result.goodWindows[0];
              return {
                title: clip(question || result.directAnswer, 88) ?? t("ask.answerLabel"),
                value: w ? formatWindowRange(w.start, w.end) : undefined,
                body: clip(
                  question
                    ? [result.directAnswer, result.simpleWhy ? formatTimesInString(result.simpleWhy) : ""].filter(Boolean).join(" ")
                    : formatTimesInString(result.simpleWhy ?? result.actionLine),
                  280,
                ),
                glyph: "ask",
              };
  };

  const best = formatTimesInString(result.bestTime);
  const caution = formatTimesInString(result.cautionTime);

  return (
    <div data-testid="ask-answer" className="mr-1 space-y-3">
      <ShareUnit
        source="ask"
        title={t("ask.answerLabel")}
        line={ai?.headline || result.directAnswer}
        planet={ai?.why.find((x) => x.planet !== "none")?.planet}
        sheet={{ type: "ask", build: buildFull }}
      >
      <ProseBlock>
        <p className="pr-10 text-xs font-semibold uppercase tracking-wide text-gold-text">
          {t("ask.answerLabel")}
        </p>
        {ai ? <AiAnswer ai={ai} locale={locale} /> : (
        <p className="mt-2 text-lead font-semibold leading-snug text-ink">
          {result.directAnswer}
        </p>
        )}
        {!ai && result.simpleWhy ? (
          <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
            {formatTimesInString(result.simpleWhy)}
          </p>
        ) : null}
        {result.sources?.length ? (
          <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-ink-tertiary" data-testid="ask-sources">
            <span>{t("ask5.from")}:</span>
            {result.sources.map((s) => (
              <Link
                key={s}
                href={`/${s}`}
                className="rounded-full border border-line bg-paper px-2.5 py-0.5 font-semibold text-gold-text hover:border-gold-accent/50"
              >
                {t(`ask5.src.${s}`)}
              </Link>
            ))}
          </p>
        ) : null}
      </ProseBlock>
      </ShareUnit>

      {!ai && (result.goodWindows.length > 0 || best) && (
        <div className="rounded-2xl border border-success-ink/15 bg-success-wash/40 px-4 py-3">
          <p className="text-xs font-semibold uppercase text-success-ink">{t("ask.bestTime")}</p>
          {result.goodWindows.length > 0 ? (
            <div className="mt-2">
              <WindowPillRow windows={result.goodWindows} tone="good" limit={2} />
            </div>
          ) : best ? (
            <p className="mt-2 text-sm font-medium text-ink">{best}</p>
          ) : null}
        </div>
      )}

      {!ai && (result.cautionWindows.length > 0 || caution) && (
        <div className="rounded-2xl border border-warning-ink/20 bg-warning-wash/50 px-4 py-3">
          <p className="text-xs font-semibold uppercase text-warning-ink">{t("ask.cautionTime")}</p>
          {result.cautionWindows.length > 0 ? (
            <div className="mt-2">
              <WindowPillRow windows={result.cautionWindows} tone="caution" limit={2} />
            </div>
          ) : caution ? (
            <p className="mt-2 text-sm font-medium text-ink">{caution}</p>
          ) : null}
        </div>
      )}

      {!ai && result.betterOption ? (
        <p className="px-1 text-sm text-ink-secondary">
          <span className="font-medium text-gold-text">{t("ask.betterOption")}: </span>
          {formatTimesInString(result.betterOption)}
        </p>
      ) : null}

      {!ai && result.actionLine ? (
        <div className="rounded-[1.25rem] border border-line bg-paper shadow-card px-4 py-3">
          <p className="text-xs font-semibold uppercase text-gold-text">{t("ask.actionNow")}</p>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">{result.actionLine}</p>
        </div>
      ) : null}

      {result.remember && result.remember.length > 0 ? (
        <div className="rounded-[1.25rem] border border-line bg-paper shadow-card px-4 py-3" data-testid="ask-remember">
          <p className="text-xs font-semibold uppercase text-ink-tertiary">{t("live.rememberTitle")}</p>
          <ul className="mt-2 space-y-2">
            {result.remember.map((f) => (
              <li key={f} className="flex items-center justify-between gap-3 text-sm text-ink-secondary">
                <span>{f}</span>
                {saved[f] ? (
                  <span className="shrink-0 text-xs text-success-ink">{t("live.remembered")}</span>
                ) : (
                  <button
                    type="button"
                    className="min-h-10 shrink-0 rounded-full border border-gold-accent/50 px-3 text-xs font-semibold text-gold-text"
                    onClick={() => {
                      void enginePost("memory_save", { fact: f, source: "ask" }).then((ok) => ok && setSaved((s) => ({ ...s, [f]: true })));
                    }}
                  >
                    {t("live.rememberYes")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {result.chips && result.chips.length > 0 ? (
        <div className="space-y-2 px-1" data-testid="ask-followups">
          <p className="text-xs font-semibold uppercase text-ink-tertiary">{t("live.followUps")}</p>
          <div className="flex flex-wrap gap-2">
            {result.chips.map((c) =>
              c.kind === "save_event" ? (
                <button
                  key={c.label}
                  type="button"
                  disabled={reminded}
                  className="min-h-10 rounded-full border border-success-ink/30 bg-success-wash/40 px-3 py-1.5 text-sm text-success-ink disabled:opacity-70"
                  onClick={() => {
                    savePlan({
                      purposeType: "ask",
                      purposeLabel: clip(question || result.directAnswer, 80) ?? t("ask.answerLabel"),
                      eventDate: c.value,
                      cityLabel: "",
                    });
                    setReminded(true);
                  }}
                >
                  {reminded ? t("live.reminderSaved") : c.label}
                </button>
              ) : (
                <button
                  key={c.label}
                  type="button"
                  className="min-h-10 rounded-full border border-line bg-paper px-3 py-1.5 text-left text-sm text-ink-secondary hover:border-gold-accent/50"
                  onClick={() => onAsk?.(c.value)}
                >
                  {c.label}
                </button>
              ),
            )}
          </div>
        </div>
      ) : null}

    </div>
  );
}
