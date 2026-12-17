"use client";

import { useEffect, useState } from "react";
import { useEngineBody } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { type Forecast, parseForecast } from "@/lib/forecast-types";

/** Me, Past, Forecast and Today share one forecast per profile + locale, so switching tabs is instant. */
const cache = new Map<string, { at: number; forecast: Forecast }>();
const TTL_MS = 10 * 60 * 1000;

export function useForecast() {
  const body = useEngineBody();
  const { locale } = useLocale();
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    const payload = JSON.stringify(body("forecast_get"));
    const hit = cache.get(payload);
    if (hit && Date.now() - hit.at < TTL_MS) {
      setForecast(hit.forecast);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    fetch("/api/engine", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
    })
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (cancel) return;
        const parsed = parseForecast(json);
        if (!res.ok || !parsed) setError(json.error?.toString() || "unavailable");
        else {
          cache.set(payload, { at: Date.now(), forecast: parsed });
          setForecast(parsed);
        }
      })
      .catch(() => {
        if (!cancel) setError("unavailable");
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, [body, locale]);

  return { forecast, error, loading };
}
