"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LoadingState } from "@/components/editorial/loading-state";
import { Statement } from "@/components/forecast/bits";
import { useForecast } from "@/components/forecast/use-forecast";
import { useLocale } from "@/context/locale-context";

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
        <p className="text-sm font-medium text-gold-text" data-testid="past-score">
          {matched} / {lines.length} {t("fc.score")}
        </p>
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
