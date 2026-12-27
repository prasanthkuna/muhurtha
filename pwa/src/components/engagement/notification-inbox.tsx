"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Bell, Check, GearSix, X } from "@phosphor-icons/react";
import { Sheet, SheetHeader } from "@/components/ui/sheet";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/components/ui/cn";
import { useLocale } from "@/context/locale-context";
import { useAppData } from "@/context/app-data-context";
import { markAlertRead, notificationOpenPath, readAlertInbox, synchronizeUnreadBadge, type AlertInboxItem } from "@/lib/notification-routing";

type L = "en" | "te" | "hi";

const INBOX_COPY: Record<
  L,
  {
    aria: string;
    heading: string;
    sub: string;
    markAll: string;
    emptyTitle: string;
    emptyBody: string;
    manage: string;
    fallbackTitle: string;
    cats: Record<string, string>;
  }
> = {
  en: {
    aria: "Notifications",
    heading: "Alerts & Timing",
    sub: "Your last 14 days of delivered alerts",
    markAll: "Mark all read",
    emptyTitle: "All quiet so far",
    emptyBody: "When your morning brief, Chandrashtama heads-up, or exact transit alerts arrive, they stay here for 14 days.",
    manage: "Alert settings",
    fallbackTitle: "Muhūrta timing alert",
    cats: {
      brief: "Daily Brief",
      transit: "Transit",
      caution: "Caution",
      window: "Golden Window",
      ritual: "Sacred Day",
      bond: "Bond",
      milestone: "Milestone",
      system: "Muhūrta",
    },
  },
  te: {
    aria: "నోటిఫికేషన్లు",
    heading: "అలర్ట్స్ & సమయాలు",
    sub: "గత 14 రోజుల్లో వచ్చిన అలర్ట్స్",
    markAll: "అన్నీ చదివాను",
    emptyTitle: "ఇంకా అలర్ట్స్ ఏవీ లేవు",
    emptyBody: "మీ ఉదయపు ముహూర్త బ్రీఫ్, చంద్రాష్టమ సూచన, లేదా గ్రహ సంచార అలర్ట్స్ ఇక్కడ 14 రోజుల పాటు ఉంటాయి.",
    manage: "అలర్ట్ సెట్టింగ్స్",
    fallbackTitle: "ముహూర్త అలర్ట్",
    cats: {
      brief: "రోజువారీ బ్రీఫ్",
      transit: "గ్రహ సంచారం",
      caution: "జాగ్రత్త",
      window: "శుభ సమయం",
      ritual: "పవిత్ర రోజు",
      bond: "బాండ్",
      milestone: "మైలురాయి",
      system: "ముహూర్త",
    },
  },
  hi: {
    aria: "सूचनाएँ",
    heading: "अलर्ट और समय",
    sub: "पिछले 14 दिनों के अलर्ट",
    markAll: "सभी पढ़ा चिह्नित करें",
    emptyTitle: "अभी कोई अलर्ट नहीं",
    emptyBody: "आपका सुबह का मुहूर्त ब्रीफ़, चंद्राष्टम सूचना और विशेष गोचर अलर्ट यहाँ 14 दिनों तक सुरक्षित रहते हैं।",
    manage: "अलर्ट सेटिंग्स",
    fallbackTitle: "मुहूर्त अलर्ट",
    cats: {
      brief: "दैनिक ब्रीफ़",
      transit: "गोचर",
      caution: "सावधानी",
      window: "शुभ मुहूर्त",
      ritual: "व्रत / पर्व",
      bond: "बॉन्ड",
      milestone: "अवसर",
      system: "मुहूर्त",
    },
  },
};

function relativeTime(iso: string, l: L): string {
  const diffMin = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (diffMin < 60) return l === "te" ? `${diffMin} ని. క్రితం` : l === "hi" ? `${diffMin} मि. पहले` : `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return l === "te" ? `${diffHr} గం. క్రితం` : l === "hi" ? `${diffHr} घं. पहले` : `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  return l === "te" ? `${diffDay} రో. క్రితం` : l === "hi" ? `${diffDay} दि. पहले` : `${diffDay}d ago`;
}

export function NotificationInbox() {
  const { locale } = useLocale();
  const { userId } = useAppData();
  const router = useRouter();
  const l: L = locale === "en" || locale === "hi" ? locale : "te";
  const copy = INBOX_COPY[l];

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [snapshot, setSnapshot] = useState<{ owner: string; items: AlertInboxItem[]; unread: number } | null>(null);
  const [error, setError] = useState(false);
  const [marking, setMarking] = useState(false);
  const requestId = useRef(0);
  const ownerRef = useRef(userId);
  ownerRef.current = userId;
  const items = snapshot?.owner === userId ? snapshot.items : [];
  const unread = snapshot?.owner === userId ? snapshot.unread : 0;
  const errorCopy = {
    en: { load: "Couldn't refresh alerts. Try again.", retry: "Retry" },
    te: { load: "అలర్ట్స్ చూడలేకపోయాం. మళ్లీ ప్రయత్నించండి.", retry: "మళ్లీ ప్రయత్నించండి" },
    hi: { load: "अलर्ट रीफ़्रेश नहीं हुए। फिर कोशिश करें।", retry: "फिर कोशिश करें" },
  }[l];

  const load = useCallback(async () => {
    if (!userId) return;
    const seq = ++requestId.current;
    const current = () => seq === requestId.current && ownerRef.current === userId;
    setLoading(true);
    try {
      const res = await readAlertInbox(40);
      if (!current()) return;
      setSnapshot({ owner: userId, items: res.items, unread: res.unreadCount });
      setError(false);
      synchronizeUnreadBadge(res.unreadCount);
    } catch {
      if (current()) setError(true);
    } finally {
      if (current()) setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    requestId.current++;
    setSnapshot(null);
    setError(false);
    setLoading(false);
    setMarking(false);
    setOpen(false);
    if (!userId) return;
    const t = window.setTimeout(() => void load(), 500);
    const onVisible = () => { if (document.visibilityState === "visible") void load(); };
    const onWorker = (e:MessageEvent) => { if (e.data?.type === "muh-notification-updated") onVisible(); };
    const poll = window.setInterval(onVisible,60_000);
    window.addEventListener("focus",onVisible);
    window.addEventListener("muh-notification-updated",onVisible);
    document.addEventListener("visibilitychange",onVisible);
    navigator.serviceWorker?.addEventListener("message",onWorker);
    return () => {
      requestId.current++;
      window.clearTimeout(t); window.clearInterval(poll);
      window.removeEventListener("focus",onVisible);
      window.removeEventListener("muh-notification-updated",onVisible);
      document.removeEventListener("visibilitychange",onVisible);
      navigator.serviceWorker?.removeEventListener("message",onWorker);
    };
  }, [userId, load]);

  const handleOpen = () => {
    setOpen(true);
    void load();
  };

  const handleMarkAllRead = async () => {
    if (!userId || marking) return;
    setMarking(true);
    try {
      await markAlertRead();
      if (ownerRef.current === userId) await load();
    } catch {
      if (ownerRef.current === userId) setError(true);
    } finally {
      if (ownerRef.current === userId) setMarking(false);
    }
  };

  const handleTapItem = (item: AlertInboxItem) => {
    if (!userId) return;
    const target = notificationOpenPath(item.id);
    if (!target) return;
    setOpen(false);
    router.push(target);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        disabled={!userId}
        aria-label={unread > 0 ? `${copy.aria} (${unread})` : copy.aria}
        className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-secondary ring-1 ring-line transition-colors hover:bg-paper hover:text-gold-text"
      >
        <Bell size={20} weight={unread > 0 ? "fill" : "light"} className={unread > 0 ? "text-gold-text" : ""} aria-hidden />
        {unread > 0 ? (
          <span
            aria-label={`${unread}`}
            className="absolute right-2 top-2 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-gold-accent ring-2 ring-canvas"
          />
        ) : null}
      </button>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        tone="canvas"
        size="tall"
        labelledBy="notif-inbox-title"
        testId="notification-inbox-sheet"
      >
        <SheetHeader
          id="notif-inbox-title"
          eyebrow={copy.heading}
          title={copy.sub}
          action={
            <div className="flex items-center gap-1.5">
              {unread > 0 ? (
                <button
                  type="button"
                  disabled={marking}
                  onClick={handleMarkAllRead}
                  className="inline-flex min-h-11 items-center gap-1 rounded-full border border-line bg-paper px-3 text-xs font-medium text-ink-secondary transition hover:text-gold-text"
                >
                  <Check size={14} weight="bold" aria-hidden />
                  {copy.markAll}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={l === "te" ? "మూసివేయండి" : l === "hi" ? "बंद करें" : "Close"}
                className="flex h-11 w-11 items-center justify-center rounded-full text-ink-secondary ring-1 ring-line transition-colors hover:bg-paper hover:text-ink"
              >
                <X size={18} weight="bold" aria-hidden />
              </button>
            </div>
          }
        />

        {error && <div role="alert" className="my-3 rounded-2xl border border-line p-3 text-sm">
          <p className="text-ink-secondary">{errorCopy.load}</p>
          <button type="button" disabled={loading} onClick={() => void load()} className="min-h-11 text-sm font-semibold text-gold-text">{errorCopy.retry}</button>
        </div>}
        {loading && items.length === 0 ? (
          <div className="space-y-2.5 py-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-16 w-full rounded-2xl" />
            ))}
          </div>
        ) : items.length === 0 && !error ? (
          <EmptyState
            icon={<Bell size={22} weight="light" aria-hidden />}
            title={copy.emptyTitle}
            body={copy.emptyBody}
          />
        ) : (
          <ul className="space-y-2.5 pb-4">
            {items.map((item) => {
              const isUnread = !item.read_at;
              const catLabel =
                copy.cats[item.category ?? "general"] ?? copy.cats.general ?? item.category ?? "";
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleTapItem(item)}
                    aria-label={`${item.title || copy.fallbackTitle}${isUnread ? ` (${copy.aria})` : ""}`}
                    className={cn(
                      "w-full rounded-2xl border p-3.5 text-left transition-colors",
                      isUnread
                        ? "border-gold-accent/40 bg-paper shadow-card"
                        : "border-line bg-paper/70 hover:bg-paper",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 text-meta">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-gold-text">
                        {isUnread ? <span className="h-1.5 w-1.5 rounded-full bg-gold-accent" /> : null}
                        {catLabel}
                      </span>
                      <span className="text-ink-tertiary">{relativeTime(item.sent_at, l)}</span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-ink">
                      {item.title || copy.fallbackTitle}
                    </p>
                    {item.body ? (
                      <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">{item.body}</p>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="sticky bottom-0 border-t border-line bg-canvas/95 pt-3 backdrop-blur-sm">
          <Link
            href="/settings#notifications"
            onClick={() => setOpen(false)}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-paper px-4 text-sm font-medium text-ink-secondary ring-1 ring-line transition-colors hover:text-gold-text"
          >
            <GearSix size={16} weight="light" aria-hidden />
            {copy.manage}
          </Link>
        </div>
      </Sheet>
    </>
  );
}
