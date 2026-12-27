"use client";

import { useCallback, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { clearScheduledNotifications, setNotificationsEnabled } from "@/lib/timing-notifications";
import { pingTodayOpened, syncPushSubscription } from "@/lib/web-push";
import { notificationOpenPath } from "@/lib/notification-routing";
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
    if (userId && !activeChartProfileId && (pathname?.startsWith("/calendar") || pathname?.startsWith("/today"))) {
      void pingTodayOpened();
    }
  }, [pathname, userId, activeChartProfileId, applyChartParam]);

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
    if (userId) void syncPushSubscription(locale, profileTimezone || "Asia/Kolkata", userId);
  }, [locale, profileTimezone,userId]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: string };
      // Older workers may emit messages. Only an opaque authenticated alert
      // resolver path may navigate; never trust arbitrary action URLs.
      if (data?.type === "muh-navigate" && typeof data.url === "string" &&
          /^\/notifications\/open\?id=[0-9a-f-]+$/i.test(data.url)) {
        const id = new URLSearchParams(data.url.split("?")[1]).get("id") ?? "";
        const route = notificationOpenPath(id);
        if (route) router.push(route);
      } else if (data?.type === "muh-push-needs-repair") {
        window.dispatchEvent(new Event("muh-push-status-changed"));
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [router]);

  return null;
}
