"use client";

import { RitualCard } from "@/components/forecast/ritual-card";
import { useForecast } from "@/components/forecast/use-forecast";

/** Today's weekday practice strip (shares the cached forecast with Me / Forecast). Renders nothing until ready. */
export function TodayRitual() {
  const { forecast } = useForecast();
  if (!forecast) return null;
  return <RitualCard forecast={forecast} compact testId="today-ritual" />;
}
