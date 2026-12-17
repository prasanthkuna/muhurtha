"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { cachedBirthContext, fetchBirthContext, type Certainty } from "@/lib/cal-cache";
import { fill, nakLabel } from "@/lib/messages-bond";

const pct = (s: number | null | undefined) => Math.round((s ?? 0) * 100);

/** The one birth-details label every screen shows: confirmed, "likely X (57%)", both below 70%, or unknown. */
export function certaintyText(c: Certainty, t: (k: string) => string, locale: Parameters<typeof nakLabel>[1]): string {
  if (c.star_status === "unknown" || !c.star) return t("cert.unknown");
  const star = nakLabel(c.star.nakshatra, locale);
  if (c.star_status === "confirmed") return fill(t("cert.confirmed"), { star });
  if (c.show_both && c.alt) return fill(t("cert.both"), { star, pct: pct(c.star.share), alt: nakLabel(c.alt.nakshatra, locale), altPct: pct(c.alt.share) });
  return fill(t("cert.likely"), { star, pct: pct(c.star.share) });
}

/**
 * A quiet line under a screen header. Shows nothing for a fully confirmed chart with an exact
 * time (no noise for users whose details are complete) unless `always` is set.
 */
export function CertaintyLine({ certainty, always = false, className = "" }: { certainty?: Certainty | null; always?: boolean; className?: string }) {
  const { t, locale } = useLocale();
  const { userId, activeChartProfileId, chartProfiles } = useAppData();
  // A family chart in view: its own birth details, not the owner's.
  const chartBi = activeChartProfileId ? chartProfiles?.find((p) => p.id === activeChartProfileId)?.birthInputId : undefined;
  // A screen that passes its own certainty (Calendar: always the owner's month) wins.
  const useOwn = certainty !== undefined;
  const [c, setC] = useState<Certainty | null>(useOwn ? certainty ?? null : cachedBirthContext(userId, chartBi)?.certainty ?? null);
  useEffect(() => {
    if (useOwn) {
      setC(certainty ?? null);
      return;
    }
    if (!userId) return;
    let alive = true;
    setC(cachedBirthContext(userId, chartBi)?.certainty ?? null);
    fetchBirthContext(userId, chartBi).then((r) => alive && setC(r.certainty)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [certainty, userId, chartBi, useOwn]);
  if (!c) return null;
  if (!always && c.star_status === "confirmed" && c.time === "exact") return null;
  return (
    <div className={`rounded-[1.25rem] border border-line bg-paper shadow-card px-4 py-2.5 text-xs text-ink-secondary ${className}`} data-testid="certainty-line">
      <p className="font-semibold text-ink">{certaintyText(c, t, locale)}</p>
      {c.show_both ? <p className="mt-0.5">{t("cert.bothNote")}</p> : null}
      {c.time !== "exact" ? <p className="mt-0.5">{t(c.time === "range" ? "cert.rangeTime" : "cert.unknownTime")}</p> : null}
      {c.nudge ? (
        <Link href={chartBi && !useOwn ? "/settings#charts" : "/settings#birth"} className="mt-1 inline-block font-semibold text-gold-text underline-offset-4 hover:underline" data-testid="certainty-nudge">
          {t(c.star_status === "unknown" ? "cert.nudgeStar" : "cert.nudge")} →
        </Link>
      ) : null}
    </div>
  );
}
