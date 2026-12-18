"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import NumberFlow from "@number-flow/react";
import { LoadingState } from "@/components/editorial/loading-state";
import { Statement } from "@/components/forecast/bits";
import { useForecast } from "@/components/forecast/use-forecast";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { usePaywall } from "@/context/paywall-context";
import { v7MonthYear } from "@/lib/v7";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/empty-state";
import { toast } from "@/components/ui/providers";
import { Surface } from "@/components/ui/surface";
import { ShareCardButton } from "@/components/share/share-button";

const KEY = "muh_past_marks_v1";
type Mark = "yes" | "partly" | "no";

function readMarks(): Record<string, Mark> {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Record<string, Mark>) : {};
  } catch {
    return {};
  }
}

export default function PastPage() {
  const { t, locale } = useLocale();
  const { isPro, views } = useAppData();
  const { openPaywall } = usePaywall();
  const { forecast, error, loading } = useForecast();
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  useEffect(() => setMarks(readMarks()), []);
  if (loading && !forecast) return <LoadingState message={t("fc.loading")} />;
  if (error || !forecast) {
    return <EmptyState title={t("fc.pastTitle")} body={t("fc.unavailable")} testId="past-loaded" />;
  }
  const lines = forecast.past;
  const answered = lines.filter((l) => marks[l.why]);
  const matched = answered.filter((l) => marks[l.why] !== "no").length;
  const set = (why: string, mark: Mark) => {
    const next = { ...marks, [why]: mark };
    setMarks(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
    toast.success(t("ui.noted"), { duration: 1400 });
  };

  const rawGuide = views?.v7?.life?.guide;
  const guide = rawGuide && "mds" in rawGuide ? rawGuide : null;
  const pastChapters = (guide?.mds ?? [])
    .filter((m) => (m.section === "recent" || m.section === "early" || m.tense === "past") && (m.gist || m.ads.some((a) => a.story)))
    .slice(-3)
    .reverse();
  const recentPastStories = (guide?.mds ?? [])
    .flatMap((m) => m.ads.filter((a) => a.tense === "past" && a.story).map((a) => ({ md: m.planet, ...a })))
    .slice(-4)
    .reverse();

  return (
    <div className="space-y-4 pb-2" data-testid="past-loaded">
      <header className="space-y-1.5 pt-1">
        <h1 className="t-h1">{t("fc.pastTitle")}</h1>
        <p className="t-body text-ink-secondary">{t("fc.pastLead")}</p>
      </header>
      {answered.length > 0 ? (
        <Surface variant="hero" data-testid="past-score">
          <p className="flex items-baseline gap-2">
            <span className="font-serif text-4xl text-gold-text tabular-nums"><NumberFlow value={matched} /></span>
            <span className="t-muted">/ {lines.length} {t("fc.score")}</span>
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-sunken" aria-hidden>
            <div className="h-full rounded-full bg-gold-accent transition-[width] duration-500" style={{ width: (lines.length ? (answered.length / lines.length) * 100 : 0) + "%" }} />
          </div>
          {answered.length === lines.length ? (
            <>
              <p className="t-body mt-3">{matched * 2 >= lines.length ? t("fc.birthOk") : t("fc.birthCheck")}</p>
              {isPro ? (
                <Link href="/forecast" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-gold-text">{t("fc.proofSee")}</Link>
              ) : (
                <button type="button" className="mt-3 min-h-11 rounded-full bg-ink px-5 text-sm font-semibold text-paper" onClick={() => openPaywall("general")}>
                  {t("fc.proofSee")}
                </button>
              )}
            </>
          ) : null}
        </Surface>
      ) : null}
      <ol className="relative space-y-3 before:absolute before:bottom-4 before:left-[0.95rem] before:top-4 before:w-px before:bg-line">
        {lines.map((line, i) => {
          const mark = marks[line.why];
          return (
            <li key={line.why + (line.from ?? "")} className="relative pl-9">
              <span
                className={cn(
                  "absolute left-0 top-4 flex h-[1.9rem] w-[1.9rem] items-center justify-center rounded-full text-xs font-semibold ring-4 ring-canvas",
                  mark === "no" ? "bg-sunken text-ink-tertiary" : mark ? "bg-gold-button text-white" : "bg-paper text-gold-text ring-1",
                )}
                aria-hidden
              >
                {i + 1}
              </span>
              <Surface className="px-4 py-3.5">
                <Statement line={line} />
                <div className="mt-3 grid grid-cols-3 gap-1 rounded-full bg-sunken p-1" role="radiogroup">
                  {(["yes", "partly", "no"] as Mark[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={mark === m}
                      onClick={() => set(line.why, m)}
                      className={cn(
                        "min-h-11 rounded-full text-sm font-medium transition",
                        mark === m ? "bg-paper text-gold-text shadow-card" : "text-ink-secondary",
                      )}
                    >
                      {t("fc." + m)}
                    </button>
                  ))}
                </div>
                {mark && mark !== "no" ? (
                  <div className="mt-3 flex justify-end border-t border-line pt-2.5">
                    <ShareCardButton
                      type="quote"
                      build={() => ({
                        title: line.why,
                        value: (line as { when?: string }).when || t("fc.pastTitle"),
                        subtitle:
                          locale === "te"
                            ? "నా గతంతో సరిచూసుకున్నాను · కచ్చితంగా సరిపోయింది"
                            : locale === "hi"
                              ? "अपने अतीत से क्रॉस-चेक किया · बिल्कुल सटीक"
                              : "Cross-checked against my past · Spot on",
                        glyph: "decode",
                      })}
                    />
                  </div>
                ) : null}
              </Surface>
            </li>
          );
        })}
      </ol>

      {pastChapters.length > 0 || recentPastStories.length > 0 ? (
        <section className="space-y-3 pt-2" aria-label={t("nav.past")}>
          {pastChapters.map((md) => (
            <Surface key={md.id} className="space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="t-h2">{md.title}</h2>
                <span className="t-meta">{md.ages}</span>
              </div>
              {md.gist ? <p className="t-body text-ink-secondary">{md.gist}</p> : null}
              {md.beats.filter((b) => b.text).slice(0, 2).map((b) => (
                <p key={b.k} className="t-body text-ink">{b.text}</p>
              ))}
            </Surface>
          ))}
          {recentPastStories.map((ad) => (
            <Surface key={ad.id} variant="outline" className="space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-serif text-base font-medium text-ink">{ad.title}</h3>
                <span className="t-meta">
                  {v7MonthYear(ad.start_iso, locale)} – {v7MonthYear(ad.end_iso, locale)}
                </span>
              </div>
              <p className="t-body text-ink-secondary">{ad.story}</p>
            </Surface>
          ))}
        </section>
      ) : null}

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <Link href="/you" className="inline-flex min-h-11 items-center rounded-full border border-gold-accent/40 bg-paper px-4 text-sm font-semibold text-gold-text transition hover:bg-gold-wash/50">
          {locale === "te" ? "మీ జాతకం చూడండి →" : locale === "hi" ? "अपनी कुंडली जानिए →" : "Explore your chart →"}
        </Link>
        <Link href="/calendar" className="inline-flex min-h-11 items-center rounded-full bg-gold-button px-4 text-sm font-semibold text-white shadow-card transition hover:brightness-105">
          {locale === "te" ? "మీ క్యాలెండర్ →" : locale === "hi" ? "आपका कैलेंडर →" : "Open your calendar →"}
        </Link>
      </div>
    </div>
  );
}
