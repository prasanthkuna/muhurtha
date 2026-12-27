"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BookOpen } from "lucide-react";
import { CentralGlossarySheet } from "@/components/glossary/central-glossary-sheet";
import { PageTransition } from "@/components/motion/page-transition";
import { ChartProfileBanner } from "@/components/shell/chart-profile-banner";
import { ProfileSwitcher } from "@/components/shell/profile-switcher";
import { cn } from "@/components/ui/cn";
import { useLocale } from "@/context/locale-context";
import { useAppData } from "@/context/app-data-context";
import { prefetchBondStatus } from "@/lib/bond";
import { prefetchCalendar } from "@/lib/cal-cache";
import { PendingInviteAccept } from "@/components/bond/pending-invite";
import { PushDefaultCard } from "@/components/engagement/push-default-card";
import { NotificationInbox } from "@/components/engagement/notification-inbox";
import { motion } from "motion/react";
import {
  CalendarBlank,
  ChatCircleText,
  ClockCounterClockwise,
  GearSix,
  HandHeart,
  Sparkle,
  TrendUp,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";

type Lang = "en" | "te" | "hi";

const GLOSSARY_LABEL: Record<Lang, string> = {
  en: "Glossary",
  te: "పదాల అర్థాలు",
  hi: "शब्दकोश",
};

const TAB_LABELS: Record<string, Record<Lang, string>> = {
  calendar: { en: "Calendar", te: "క్యాలెండర్", hi: "कैलेंडर" },
  you: { en: "You", te: "మీరు", hi: "आप" },
  past: { en: "Past", te: "గతం", hi: "अतीत" },
  forecast: { en: "Forecast", te: "రాబోయేది", hi: "आगे" },
  bond: { en: "Bond", te: "బంధం", hi: "बंधन" },
  ask: { en: "Ask", te: "అడగండి", hi: "पूछें" },
};

/** 5-tab IA: Calendar (Today merged as 10x USP), You, Past, Forecast, Bond + elevated Ask pill. */
const tabKeys = [
  { href: "/calendar", id: "calendar", Icon: CalendarBlank as PhosphorIcon, also: ["/today"] as string[] },
  { href: "/you", id: "you", Icon: Sparkle as PhosphorIcon, also: ["/me", "/decode"] as string[] },
  { href: "/past", id: "past", Icon: ClockCounterClockwise as PhosphorIcon, also: [] as string[] },
  { href: "/forecast", id: "forecast", Icon: TrendUp as PhosphorIcon, also: ["/life"] as string[] },
  { href: "/bond", id: "bond", Icon: HandHeart as PhosphorIcon, also: [] as string[] },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t, locale } = useLocale();
  const { userId, isPro } = useAppData();
  const lang: Lang = locale === "te" || locale === "hi" ? locale : "en";
  const onAsk = pathname === "/ask" || pathname?.startsWith("/ask/");
  const onCalendar = pathname === "/calendar" || pathname?.startsWith("/calendar/");
  const [glossaryOpen, setGlossaryOpen] = useState(false);

  // Support legacy /glossary redirect (?glossary=1) by opening the central Glossary sheet cleanly.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("glossary") === "1") {
      setGlossaryOpen(true);
      params.delete("glossary");
      const qs = params.toString();
      const cleanUrl = window.location.pathname + (qs ? "?" + qs : "") + window.location.hash;
      window.history.replaceState(null, "", cleanUrl);
    }
  }, [pathname]);

  // Warm Bond's status a few seconds after the app settles, so the tab opens without a spinner.
  useEffect(() => {
    if (!userId || pathname?.startsWith("/bond")) return;
    const id = window.setTimeout(() => prefetchBondStatus(userId), 2500);
    return () => window.clearTimeout(id);
  }, [userId, isPro, pathname]);

  // Warm the Calendar month immediately so switching back is instant.
  useEffect(() => {
    if (!userId || pathname?.startsWith("/calendar")) return;
    const id = window.setTimeout(() => prefetchCalendar(userId, isPro), 1200);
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
    <div className={cn("mx-auto flex min-h-dvh w-full flex-col overflow-x-clip bg-canvas text-ink", onCalendar ? "max-w-lg lg:max-w-6xl" : "max-w-lg")}>
      <header className="sticky top-0 z-40 flex items-center justify-between gap-2 bg-canvas/85 px-4 pb-2 pt-[max(0.6rem,env(safe-area-inset-top))] backdrop-blur-md supports-[backdrop-filter]:bg-canvas/70">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <Link href="/calendar" className="shrink-0 font-serif text-lg font-medium tracking-tight text-ink" aria-label="Muhūrta">
            Muhūrta<span className="text-gold-accent">.</span>
          </Link>
          <ProfileSwitcher />
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <NotificationInbox />
          <button
            type="button"
            onClick={() => setGlossaryOpen(true)}
            data-testid="header-glossary-btn"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-secondary ring-1 ring-line transition-colors hover:bg-paper hover:text-gold-text"
            aria-label={GLOSSARY_LABEL[lang]}
            title={GLOSSARY_LABEL[lang]}
          >
            <BookOpen className="h-5 w-5" strokeWidth={1.75} aria-hidden />
          </button>
          <Link
            href="/settings"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-secondary ring-1 ring-line transition-colors hover:bg-paper hover:text-gold-text"
            aria-label={t("common.settings")}
          >
            <GearSix size={20} weight="light" aria-hidden />
          </Link>
        </div>
      </header>
      <main className="flex-1 px-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))] pt-1">
        <PendingInviteAccept />
        <ChartProfileBanner />
        <PageTransition>{children}</PageTransition>
      </main>

      {/* Elevated Temple-Gold Ask floating pill — accessible from any screen, ready for 10x Ask */}
      {!onAsk ? (
        <div className={cn("pointer-events-none fixed inset-x-0 bottom-[calc(5.15rem+env(safe-area-inset-bottom))] z-50 mx-auto flex justify-end px-4 [html[data-kb=open]_&]:hidden", onCalendar ? "max-w-lg lg:max-w-6xl" : "max-w-lg")}>
          <Link
            href="/ask"
            data-testid="floating-ask-pill"
            aria-label={TAB_LABELS.ask[lang]}
            className="pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full bg-gold-button px-4 py-2 text-sm font-semibold text-white shadow-hero ring-2 ring-paper/90 transition hover:brightness-105 active:scale-[0.97]"
          >
            <ChatCircleText size={18} weight="fill" aria-hidden />
            <span>{TAB_LABELS.ask[lang]}</span>
          </Link>
        </div>
      ) : null}

      <nav
        className="fixed inset-x-0 bottom-0 z-50 px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] [html[data-kb=open]_&]:hidden"
        aria-label="Primary"
        data-testid="primary-nav"
        data-build={process.env.NEXT_PUBLIC_BUILD_ID}
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 gap-0.5 rounded-[1.6rem] bg-paper/90 p-1.5 shadow-float ring-1 ring-line backdrop-blur-xl supports-[backdrop-filter]:bg-paper/75">
          {tabKeys.map((tab) => {
            const active = [tab.href, ...tab.also].some((h) => pathname === h || pathname.startsWith(h + "/"));
            const Icon = tab.Icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                data-testid={"tab-" + tab.id}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-1 rounded-[1.15rem] px-1 py-1.5 font-medium leading-none transition-colors",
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
                <span className="relative block max-w-full truncate whitespace-nowrap text-meta">{TAB_LABELS[tab.id][lang]}</span>
              </Link>
            );
          })}
        </div>
      </nav>
      <PushDefaultCard />
      <CentralGlossarySheet open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
    </div>
  );
}
