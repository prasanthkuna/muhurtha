"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LoadingState } from "@/components/editorial/loading-state";
import { Statement } from "@/components/forecast/bits";
import { useForecast } from "@/components/forecast/use-forecast";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { usePaywall } from "@/context/paywall-context";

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
  const { t } = useLocale();
  const { isPro } = useAppData();
  const { openPaywall } = usePaywall();
  const { forecast, error, loading } = useForecast();
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  useEffect(() => setMarks(readMarks()), []);
  if (loading && !forecast) return <LoadingState message={t("fc.loading")} />;
  if (error || !forecast) {
    return <p className="text-sm text-ink-secondary">{t("fc.unavailable")}</p>;
  }
  const lines = forecast.past;
  const answered = lines.filter((l) => marks[l.why]);
  const matched = answered.filter((l) => marks[l.why] !== "no").length;
  const set = (why: string, mark: Mark) => {
    const next = { ...marks, [why]: mark };
    setMarks(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };
  return (
    <div className="space-y-4" data-testid="past-loaded">
      <h1 className="font-serif text-2xl text-ink">{t("fc.pastTitle")}</h1>
      <p className="text-sm leading-relaxed text-ink-secondary">{t("fc.pastLead")}</p>
      {answered.length > 0 ? (
        <div className="rounded-2xl border border-gold-accent/40 bg-gold-wash/40 p-4" data-testid="past-score">
          <p className="text-sm font-medium text-gold-text">{matched} / {lines.length} {t("fc.score")}</p>
          {answered.length === lines.length ? (
            <>
              <p className="mt-1 text-sm text-ink">{matched * 2 >= lines.length ? t("fc.birthOk") : t("fc.birthCheck")}</p>
              {isPro ? (
                <Link href="/forecast" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-gold-text">{t("fc.proofSee")}</Link>
              ) : (
                <button type="button" className="mt-3 min-h-11 rounded-full bg-ink px-4 text-sm font-semibold text-paper" onClick={() => openPaywall("general")}>
                  {t("fc.proofSee")}
                </button>
              )}
            </>
          ) : null}
        </div>
      ) : null}
      {lines.map((line) => (
        <section key={line.why + (line.from ?? "")} className="rounded-2xl border border-line bg-paper px-4 py-3">
          <Statement line={line} />
          <div className="mt-2 flex gap-2">
            {(["yes", "partly", "no"] as Mark[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => set(line.why, m)}
                className={`min-h-11 flex-1 rounded-full border text-sm font-medium ${marks[line.why] === m ? "border-gold-accent bg-gold-wash text-gold-text" : "border-line text-ink-secondary"}`}
              >
                {t(`fc.${m}`)}
              </button>
            ))}
          </div>
        </section>
      ))}
      <Link href="/forecast" className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-text">
        {t("nav.forecast")}
      </Link>
    </div>
  );
}
