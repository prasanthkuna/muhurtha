"use client";

import { useState } from "react";
import { MessageSquare, Plus, Trash2 } from "lucide-react";
import { Sheet, SheetHeader } from "@/components/ui/sheet";

export type AskSessionItem = {
  id: string;
  title: string;
  updatedAt: string;
  chartScope?: string;
  chartLabel?: string | null;
};

const DRAWER_COPY = {
  en: {
    eyebrow: "Chat History",
    title: "Your Conversations",
    newChat: "New chat",
    empty: "No conversations yet. Start a fresh question about your chart, Dasha, or Muhurta timing.",
    today: "Today",
    yesterday: "Yesterday",
    earlier: "Earlier",
    clearAll: "Clear all chats",
    confirmClear: "Tap again to clear all",
    cancel: "Cancel",
    deleteLabel: "Delete chat",
  },
  te: {
    eyebrow: "చాట్ చరిత్ర",
    title: "మీ సంభాషణలు",
    newChat: "కొత్త చాట్",
    empty: "ఇంకా చాట్‌లు లేవు. మీ జాతకం, దశలు లేదా ముహూర్తం గురించి కొత్త ప్రశ్న అడగండి.",
    today: "ఈరోజు",
    yesterday: "నిన్న",
    earlier: "మునుపటివి",
    clearAll: "అన్నీ తొలగించు",
    confirmClear: "నిర్ధారించడానికి మళ్ళీ నొక్కండి",
    cancel: "రద్దు",
    deleteLabel: "చాట్ తొలగించు",
  },
  hi: {
    eyebrow: "चैट इतिहास",
    title: "आपकी बातचीत",
    newChat: "नई चैट",
    empty: "अभी कोई चैट नहीं है। अपनी कुंडली, दशा या मुहूर्त के बारे में नया सवाल पूछें।",
    today: "आज",
    yesterday: "कल",
    earlier: "पहले की",
    clearAll: "सभी चैट हटाएँ",
    confirmClear: "पुष्टि के लिए फिर दबाएँ",
    cancel: "रद्द करें",
    deleteLabel: "चैट हटाएँ",
  },
} as const;

function bucketOf(iso: string): "today" | "yesterday" | "earlier" {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "earlier";
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYest = startToday - 86400000;
  const ts = d.getTime();
  if (ts >= startToday) return "today";
  if (ts >= startYest) return "yesterday";
  return "earlier";
}

export function AskThreadDrawer({
  open,
  onClose,
  sessions,
  activeSessionId,
  locale,
  onSelect,
  onNewChat,
  onDelete,
  onClearAll,
}: {
  open: boolean;
  onClose: () => void;
  sessions: AskSessionItem[];
  activeSessionId?: string;
  locale: "en" | "te" | "hi";
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}) {
  const c = DRAWER_COPY[locale] ?? DRAWER_COPY.en;
  const [confirmClear, setConfirmClear] = useState(false);

  const grouped: Record<"today" | "yesterday" | "earlier", AskSessionItem[]> = {
    today: [],
    yesterday: [],
    earlier: [],
  };
  for (const s of sessions) {
    grouped[bucketOf(s.updatedAt)].push(s);
  }

  const sections: { key: "today" | "yesterday" | "earlier"; label: string }[] = [
    { key: "today", label: c.today },
    { key: "yesterday", label: c.yesterday },
    { key: "earlier", label: c.earlier },
  ];

  return (
    <Sheet open={open} onClose={() => { setConfirmClear(false); onClose(); }} label={c.title} size="tall" tone="canvas">
      <SheetHeader
        eyebrow={c.eyebrow}
        title={c.title}
        action={
          <button
            type="button"
            onClick={() => {
              setConfirmClear(false);
              onNewChat();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-canvas transition hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {c.newChat}
          </button>
        }
      />

      {sessions.length === 0 ? (
        <div className="rounded-2xl border border-line bg-paper p-5 text-center text-sm text-muted">
          {c.empty}
        </div>
      ) : (
        <div className="space-y-4">
          {sections.map((sec) => {
            const list = grouped[sec.key];
            if (!list.length) return null;
            return (
              <div key={sec.key}>
                <p className="t-eyebrow mb-2 px-1 text-muted">{sec.label}</p>
                <div className="space-y-1.5">
                  {list.map((s) => {
                    const active = s.id === activeSessionId;
                    return (
                      <div
                        key={s.id}
                        className={
                          active
                            ? "flex items-center justify-between gap-2 rounded-xl border border-gold bg-gold-wash/40 px-3 py-2.5"
                            : "flex items-center justify-between gap-2 rounded-xl border border-line bg-paper px-3 py-2.5 transition hover:border-line-strong"
                        }
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmClear(false);
                            onSelect(s.id);
                            onClose();
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        >
                          <MessageSquare className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-ink">{s.title}</p>
                            {s.chartLabel ? (
                              <span className="mt-0.5 inline-block rounded-full bg-sunken px-2 py-0.5 text-xs text-muted">
                                {s.chartLabel}
                              </span>
                            ) : null}
                          </div>
                        </button>
                        <button
                          type="button"
                          aria-label={c.deleteLabel}
                          onClick={() => onDelete(s.id)}
                          className="rounded-lg p-1.5 text-muted transition hover:bg-sunken hover:text-ink"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="border-t border-line pt-3">
            {confirmClear ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClear(false);
                    onClearAll();
                    onClose();
                  }}
                  className="flex-1 rounded-xl border border-cal-caution-border bg-cal-caution-bg px-3 py-2 text-xs font-semibold text-cal-caution-ink"
                >
                  {c.confirmClear}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-xl border border-line bg-paper px-3 py-2 text-xs font-medium text-muted"
                >
                  {c.cancel}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-medium text-muted transition hover:text-ink"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                {c.clearAll}
              </button>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}
