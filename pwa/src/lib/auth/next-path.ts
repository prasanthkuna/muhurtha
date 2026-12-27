/** Allow only destinations that actually belong to this app. Never follow an external or
 * protocol-relative next URL (including backslashes and encoded control characters). */
export const APP_PATHS = [
  "/you", "/decode", "/me", "/past", "/forecast", "/glossary", "/today",
  "/life", "/timing", "/ask", "/settings", "/traditions", "/plans", "/share",
  "/bond", "/calendar", "/family", "/notifications",
] as const;

export function isAppDestination(pathname: string): boolean {
  return APP_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

export function safeAppNext(value: string | null | undefined, fallback = "/calendar"): string {
  if (!value || value.length > 1600 || !value.startsWith("/") || value.startsWith("//") ||
      /[\\\u0000-\u0020\u007f]/.test(value) || /%(?:00|0[ad]|5c)/i.test(value)) return fallback;
  try {
    const url = new URL(value, "https://local.invalid");
    if (url.origin !== "https://local.invalid" || !isAppDestination(url.pathname)) return fallback;
    return url.pathname + url.search + url.hash;
  } catch { return fallback; }
}

export function onboardingPath(next: string): string {
  const destination = safeAppNext(next);
  // A normal first-time launch keeps the existing Past-first onboarding, but a
  // shared destination (including an explicitly selected calendar moment) survives.
  const target = destination === "/calendar" ? "/past?welcome=1" : destination;
  return "/onboarding?next=" + encodeURIComponent(target);
}
