"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Bell, Check, GearSix, Sparkle, X } from "@phosphor-icons/react";
import { useLocale } from "@/context/locale-context";
import { useAppData } from "@/context/app-data-context";
import {
  clearAppBadgeSafe,
  fetchNotificationInbox,
  markNotificationsRead,
  type InboxItem,
} from "@/lib/web-push";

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
  const [items, setItems] = useState<InboxItem[]>([]);
  const [unread, setUnread] = useState(0);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const res = await fetchNotificationInbox(30);
      setItems(res.items);
      setUnread(res.unreadCount);
      if (res.unreadCount === 0) clearAppBadgeSafe();
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    const t = window.setTimeout(() => void load(), 1200);
    return () => window.clearTimeout(t);
  }, [userId, load]);

  const handleOpen = () => {
    setOpen(true);
    void load();
  };

  const handleMarkAllRead = async () => {
    await markNotificationsRead();
    const now = new Date().toISOString();
    setItems((prev) => prev.map((it) => ({ ...it, read_at: it.read_at ?? now })));
    setUnread(0);
  };

  const handleTapItem = async (item: InboxItem) => {
    if (!item.read_at) {
      void markNotificationsRead([item.id]);
      setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, read_at: new Date().toISOString() } : it)));
      setUnread((n) => Math.max(0, n - 1));
    }
    setOpen(false);
    const target = item.url && item.url.startsWith("/") ? item.url : "/today";
    router.push(target);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        aria-label={copy.aria}
        data-testid="inbox-bell"
        className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-secondary ring-1 ring-line transition-colors hover:bg-paper hover:text-gold-text"
      >
        <Bell size={20} weight={unread > 0 ? "duotone" : "light"} aria-hidden />
        {unread > 0 ? (
          <span
            className="absolute right-2 top-2 h-2 w-2 rounded-full bg-gold-accent ring-2 ring-canvas"
            aria-label={`${unread} unread`}
          />
        ) : null}
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/35 backdrop-blur-[2px] sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={copy.heading}
          onClick={() => setOpen(false)}
        >
          <div
            className="flex max-h-[82dvh] w-full max-w-lg flex-col rounded-t-[1.75rem] bg-canvas shadow-2xl ring-1 ring-line sm:rounded-[1.75rem]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h2 className="font-serif text-lg font-medium text-ink">{copy.heading}</h2>
                <p className="text-xs text-ink-tertiary">{copy.sub}</p>
              </div>
              <div className="flex items-center gap-2">
                {unread > 0 ? (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="inline-flex items-center gap-1 rounded-full bg-gold-wash px-3 py-1.5 text-xs font-medium text-gold-text"
                  >
                    <Check size={14} weight="bold" aria-hidden />
                    {copy.markAll}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-ink-secondary hover:bg-paper"
                >
                  <X size={18} aria-hidden />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3">
              {loading && items.length === 0 ? (
                <div className="space-y-2.5 py-4">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="h-16 animate-pulse rounded-2xl bg-paper" />
                  ))}
                </div>
              ) : items.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gold-wash text-gold-text">
                    <Sparkle size={22} weight="duotone" aria-hidden />
                  </div>
                  <p className="mt-3 font-serif text-base font-medium text-ink">{copy.emptyTitle}</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">{copy.emptyBody}</p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {items.map((item) => {
                    const isUnread = !item.read_at;
                    const catLabel = copy.cats[item.category || "system"] || copy.cats.system;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => void handleTapItem(item)}
                          className={`w-full rounded-2xl border p-3.5 text-left transition-colors ${
                            isUnread
                              ? "border-gold-accent/40 bg-paper shadow-sm"
                              : "border-line bg-paper/60 hover:bg-paper"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[0.7rem]">
                            <span className="inline-flex items-center gap-1.5 font-medium text-gold-text">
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
            </div>

            <div className="border-t border-line px-5 py-3">
              <Link
                href="/settings"
                onClick={() => setOpen(false)}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-paper py-2.5 text-xs font-medium text-ink-secondary ring-1 ring-line transition-colors hover:text-gold-text"
              >
                <GearSix size={15} weight="light" aria-hidden />
                {copy.manage}
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
