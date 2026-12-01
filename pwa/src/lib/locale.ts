export const APP_LOCALES = ["en", "te", "hi"] as const;
export type AppLocale = (typeof APP_LOCALES)[number];

// v2 (Dec 2026): Telugu became the default; old device values are ignored once so the profile language wins.
export const LOCALE_STORAGE_KEY = "muh_locale_v2";
export const CHART_PROFILE_STORAGE_KEY = "muh_active_chart_profile_v1";

export function normalizeLocale(raw: string | null | undefined): AppLocale {
  // Telugu is the default language (Dec 2026); English and Hindi only when chosen.
  const code = (raw ?? "te").toLowerCase().slice(0, 2);
  if (code === "en" || code === "hi") return code;
  return "te";
}

export function localeLabel(locale: AppLocale): string {
  if (locale === "te") return "తెలుగు";
  if (locale === "hi") return "हिन्दी";
  return "English";
}
