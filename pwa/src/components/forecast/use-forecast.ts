"use client";

import { useEffect, useState } from "react";
import { useEngineBody } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { type Forecast, parseForecast } from "@/lib/forecast-types";

export function useForecast() {
  const body = useEngineBody();
  const { locale } = useLocale();
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    setError(null);
    fetch("/api/engine", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body("forecast_get")),
    })
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (cancel) return;
        const parsed = parseForecast(json);
        if (!res.ok || !parsed) setError(json.error?.toString() || "unavailable");
        else setForecast(parsed);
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
