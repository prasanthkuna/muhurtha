"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { PageTransition } from "@/components/motion/page-transition";
import { ChartProfileBanner } from "@/components/shell/chart-profile-banner";
import { ProfileSwitcher } from "@/components/shell/profile-switcher";
import { cn } from "@/components/ui/cn";
import { useLocale } from "@/context/locale-context";
import { v7NavLabel } from "@/lib/v7";
import { useAppData } from "@/context/app-data-context";
import { prefetchBondStatus } from "@/lib/bond";
import { prefetchCalendar } from "@/lib/cal-cache";
import { PendingInviteAccept } from "@/components/bond/pending-invite";
import { NotificationInbox } from "@/components/engagement/notification-inbox";
import { motion } from "motion/react";
import {
  ChatCircleText,
  ClockCounterClockwise,
  GearSix,
  HandHeart,
  Sparkle,
  SunHorizon,
  TrendUp,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";

/** Me, Past, Forecast, Ask, Bond, Today. Calendar, Life and the full reading stay one tap away. */
const tabKeys = [
  { href: "/me", key: "nav.me", primary: true, Icon: Sparkle as PhosphorIcon, also: ["/you", "/decode"] as string[] },
  { href: "/past", key: "nav.past", Icon: ClockCounterClockwise as PhosphorIcon, also: [] as string[] },
  { href: "/forecast", key: "nav.forecast", Icon: TrendUp as PhosphorIcon, also: ["/calendar", "/life"] as string[] },
  { href: "/ask", key: "nav.ask", Icon: ChatCircleText as PhosphorIcon, also: [] as string[] },
  { href: "/bond", key: "nav.bond", Icon: HandHeart as PhosphorIcon, also: [] as string[] },
  { href: "/today", key: "nav.today", Icon: SunHorizon as PhosphorIcon, also: [] as string[] },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t, locale } = useLocale();
  const { userId, isPro } = useAppData();

  // Warm Bond's status a few seconds after the app settles, so the tab opens without a spinner.
  useEffect(() => {
    if (!userId || pathname?.startsWith("/bond")) return;
    const id = window.setTimeout(() => prefetchBondStatus(userId), 2500);
    return () => window.clearTimeout(id);
  }, [userId, isPro, pathname]);

  // Warm the Calendar month while Decode / Today are on screen, so its first open is instant.
  useEffect(() => {
    if (!userId || pathname?.startsWith("/calendar")) return;
    const id = window.setTimeout(() => prefetchCalendar(userId, isPro), 1500);
    return () => window.clearTimeout(id);
  }, [userId, isPro, pathname]);

  // Flag the on-screen keyboard on <html data-kb="open"> so the tab bar can step aside and
  // composers can pin to the keyboard edge instead of hiding behind the nav.
  useEffect(() => {
    const root = document.documentElement;
    const vv = window.visualViewport;
    const isField = (el: Element | null) =>
      !!el && (el.tagName === "TEXTAREA" || (el.tagName === "INPUT" &&
        !["checkbox", "radio", "button", "submit", "date", "range"].includes(
          (el as HTMLInputElement).type,
        )));
    const update = () => {
      // Pinch-zoom also shrinks the visual viewport; only count it as a keyboard at scale 1.
      const zoomed = vv ? Math.abs((vv.scale ?? 1) - 1) > 0.05 : false;
      const shrunk = vv && !zoomed ? window.innerHeight - vv.height > 150 : false;
      const open = shrunk || (isField(document.activeElement) && window.innerWidth < 768);
      if (open) root.dataset.kb = "open";
      else delete root.dataset.kb;
    };
    vv?.addEventListener("resize", update);
    window.addEventListener("focusin", update);
    const onOut = () => window.setTimeout(update, 50);
    window.addEventListener("focusout", onOut);
    const onVis = () => document.visibilityState === "visible" && update();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      vv?.removeEventListener("resize", update);
      window.removeEventListener("focusin", update);
      window.removeEventListener("focusout", onOut);
      delete root.dataset.kb;
    };
  }, []);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col overflow-x-clip bg-canvas text-ink">
      <header className="sticky top-0 z-40 flex items-center justify-between gap-2 bg-canvas/85 px-4 pb-2 pt-[max(0.6rem,env(safe-area-inset-top))] backdrop-blur-md supports-[backdrop-filter]:bg-canvas/70">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <Link href="/me" className="shrink-0 font-serif text-lg font-medium tracking-tight text-ink" aria-label="Muhūrta">
            Muhūrta<span className="text-gold-accent">.</span>
          </Link>
          <ProfileSwitcher />
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <NotificationInbox />
          <Link
            href="/settings"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-secondary ring-1 ring-line transition-colors hover:bg-paper hover:text-gold-text"
            aria-label={t("common.settings")}
          >
            <GearSix size={20} weight="light" aria-hidden />
          </Link>
        </div>
      </header>
      <main className="flex-1 px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-1">
        <PendingInviteAccept />
        <ChartProfileBanner />
        <PageTransition>{children}</PageTransition>
      </main>
      <nav
        className="fixed inset-x-0 bottom-0 z-50 px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] [html[data-kb=open]_&]:hidden"
        aria-label="Primary"
        data-testid="primary-nav"
        data-build={process.env.NEXT_PUBLIC_BUILD_ID}
      >
        <div className="mx-auto grid max-w-lg grid-cols-6 gap-0.5 rounded-[1.6rem] bg-paper/85 p-1.5 shadow-float ring-1 ring-line backdrop-blur-xl supports-[backdrop-filter]:bg-paper/70">
          {tabKeys.map((tab) => {
            const active = [tab.href, ...tab.also].some((h) => pathname === h || pathname.startsWith(h + "/"));
            const Icon = tab.Icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                data-testid={"tab-" + tab.href.slice(1)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-1 rounded-[1.15rem] px-0.5 py-1.5 font-medium leading-none transition-colors",
                  active ? "text-gold-text" : "text-ink-tertiary hover:text-ink-secondary",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="nav-active-pill"
                    className="absolute inset-0 rounded-[1.15rem] bg-gold-wash"
                    transition={{ type: "spring", stiffness: 480, damping: 38 }}
                    aria-hidden
                  />
                ) : null}
                <Icon size={22} weight={active ? "duotone" : "light"} className="relative" aria-hidden />
                <span className="relative block max-w-full truncate whitespace-nowrap text-[0.6875rem]">{v7NavLabel(tab.key, locale, userId, t(tab.key))}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
