"use client";

import { useCallback, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { clearScheduledNotifications, setNotificationsEnabled } from "@/lib/timing-notifications";
import { clearAppBadgeSafe, pingTodayOpened, resubscribed, syncPushSubscription } from "@/lib/web-push";
import { autoEnablePush } from "@/lib/push-default";
import { logProduct } from "@/lib/product-events";
import { claimAttribution } from "@/lib/share/attribution";

const LEGACY_KEY = "muh_timing_notifications_v1";

/**
 * Notifications are server-sent Web Push now (they arrive with the app closed). This keeps
 * the device's subscription in sync (language/timezone/rotated endpoint), retires the old
 * in-tab timers (which never fired on Android: `new Notification()` is not allowed there),
 * and follows deep links the service worker posts when a notification is tapped.
 */
export function TimingNotificationsSync() {
  const { profileTimezone, chartProfiles, activeChartProfileId, setActiveChartProfile, userId } = useAppData();
  const { locale } = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  // Deep links from notifications / shares: ?chart=<chart_profile_id> (or "self") switches
  // the chart on screen before the page reads it.
  const applyChartParam = useCallback(
    (search: string) => {
      const chart = new URLSearchParams(search).get("chart");
      if (!chart) return;
      if (chart === "self") {
        if (activeChartProfileId) void setActiveChartProfile(null);
        return;
      }
      if (chart === activeChartProfileId) return;
      const found = chartProfiles.find((p) => p.id === chart);
      if (found) void setActiveChartProfile(found.id, found.label);
    },
    [chartProfiles, activeChartProfileId, setActiveChartProfile],
  );

  useEffect(() => {
    applyChartParam(window.location.search);
    clearAppBadgeSafe();
    if (userId && (pathname?.startsWith("/calendar") || pathname?.startsWith("/today"))) {
      void pingTodayOpened();
    }
  }, [pathname, userId, applyChartParam]);

  useEffect(() => {
    if (userId) void claimAttribution();
  }, [userId]);

  useEffect(() => {
    try {
      if (localStorage.getItem(LEGACY_KEY) !== null) {
        clearScheduledNotifications();
        setNotificationsEnabled(false);
        localStorage.removeItem(LEGACY_KEY);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    void syncPushSubscription(locale, profileTimezone || "Asia/Kolkata");
  }, [locale, profileTimezone]);

  // Notifications are on by default: a phone that already allowed them gets subscribed
  // (once per app load) unless the user turned them off in Settings.
  useEffect(() => {
    if (!userId) return;
    void autoEnablePush(locale, profileTimezone || "Asia/Kolkata").then((ok) => {
      if (ok) logProduct("push_auto_enabled", {});
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: string; subscription?: PushSubscriptionJSON };
      if (data?.type === "muh-navigate" && typeof data.url === "string" && data.url.startsWith("/")) {
        applyChartParam(data.url.includes("?") ? data.url.slice(data.url.indexOf("?")) : "");
        router.push(data.url);
      } else if (data?.type === "muh-push-resubscribed" && data.subscription) {
        void resubscribed(data.subscription, locale, profileTimezone || "Asia/Kolkata");
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [router, locale, profileTimezone, applyChartParam]);

  return null;
}
