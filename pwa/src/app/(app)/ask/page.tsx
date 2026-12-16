"use client";

import { ReadingUnavailable } from "@/components/shell/reading-unavailable";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { AskAnswerCard } from "@/components/ask/ask-answer-card";
import { PageHeader } from "@/components/editorial/page-header";
import { LoadingState } from "@/components/editorial/loading-state";
import { useAppData, useEngineBody } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { usePaywall } from "@/context/paywall-context";
import { parseAskAnswer } from "@/lib/engine-parsers";
import type { AskMessage } from "@/lib/types";
import { clipWords, dedupeSessions, mergeStarters, pickKeyDay, plainStarter } from "@/lib/ask-starters";
import { bondPost, shortDate, type CalDay } from "@/lib/bond";
import { fill } from "@/lib/messages-bond";
import { askStream } from "@/lib/ask-stream";
import { TypingDots } from "@/components/ask/typing-dots";
import { currentPeriod, readingForDate, v7User } from "@/lib/v7";
import { edition } from "@/lib/consultation";
import { ExplainButton } from "@/components/explainer/explain-sheet";

type SessionRow = { id: string; title: string; updatedAt: string };
type Thread = { messages: AskMessage[]; sessionId?: string; sessions: SessionRow[] };
const EMPTY_THREAD: Thread = { messages: [], sessions: [] };
/**
 * Ask history per user + chart. Questions asked on a friend's chart live with that chart
 * (engine stores them against its birth_input_id) and never show on yours, and vice versa.
 * Module-level so switching charts or tabs keeps each chart's open thread.
 */
const askThreads = new Map<string, Thread>();

function AskInner() {
  const params = useSearchParams();
  const seed = params.get("q") ?? "";
  const chapterId = params.get("chapter");
  const screen = params.get("screen") ?? "ask";
  const { t, locale } = useLocale();
  const { openPaywall } = usePaywall();
  const engineBody = useEngineBody();
  const { views, loading, error, userId, activeChartProfileId, today } = useAppData();
  const chartKey = `${userId ?? "anon"}:${activeChartProfileId ?? "self"}`;
  const [threads, setThreads] = useState<Record<string, Thread>>(() =>
    Object.fromEntries(askThreads),
  );
  const thread = threads[chartKey] ?? askThreads.get(chartKey) ?? EMPTY_THREAD;
  const { messages, sessionId, sessions } = thread;
  const [input, setInput] = useState(seed);
  const [paragraph, setParagraph] = useState(0);
  // A quoted passage is private to the active chart and language.
  useEffect(() => {
    setParagraph(0);
    setInput(seed);
  }, [chartKey, locale, seed, chapterId]);
  const [busy, setBusy] = useState(false);
  /** Last question that hit a busy model, offered as a one-tap retry. */
  const [retryQ, setRetryQ] = useState<{ q: string; s: number } | null>(null);
  const [keyDay, setKeyDay] = useState<CalDay | null>(null);

  // The next strong day in the coming ten days (deterministic Calendar scoring, no LLM), picked
  // fresh on every visit; near month-end the next month is read too.
  useEffect(() => {
    if (activeChartProfileId) return;
    let alive = true;
    type M = { locked: boolean; month: string; today: string; days: CalDay[] };
    void (async () => {
      try {
        const r = await bondPost<M>("calendar_month_get");
        if (!alive || !Array.isArray(r.days)) return;
        let days = r.days;
        const left = days.filter((d) => d.date > r.today).length;
        if (!r.locked && left < 10) {
          const [y, m] = r.month.split("-").map(Number);
          const next = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}`;
          const n = await bondPost<M>("calendar_month_get", { month: next }).catch(() => null);
          if (n && Array.isArray(n.days)) days = [...days, ...n.days];
        }
        if (alive) setKeyDay(pickKeyDay(days, r.today));
      } catch {
        /* starter is optional */
      }
    })();
    return () => {
      alive = false;
    };
  }, [activeChartProfileId]);
  const bottomRef = useRef<HTMLDivElement>(null);

  /** Updates one chart's thread; async results always land on the chart they were asked on. */
  const updateThread = useCallback((key: string, fn: (t: Thread) => Thread) => {
    setThreads((prev) => {
      const next = fn(prev[key] ?? askThreads.get(key) ?? EMPTY_THREAD);
      askThreads.set(key, next);
      return { ...prev, [key]: next };
    });
  }, []);

  useEffect(() => {
    if (loading || !views) return;
    const key = chartKey;
    void (async () => {
      try {
        const res = await fetch("/api/engine", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(engineBody("chat_session_list")),
        });
        const json = (await res.json()) as Record<string, unknown>;
        if (!res.ok) return;
        const rows = json.sessions;
        if (!Array.isArray(rows)) return;
        const parsed = rows
          .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null)
          .map((r) => ({
            id: r.id?.toString() ?? "",
            title: r.title?.toString() ?? "Chat",
            updatedAt: r.updatedAt?.toString() ?? "",
          }))
          .filter((r) => r.id);
        updateThread(key, (t) => ({ ...t, sessions: parsed }));
      } catch {
        /* ignore */
      }
    })();
  }, [engineBody, loading, views, messages.length, chartKey, updateThread]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  if (loading && !views) return <LoadingState message={t("ask.loading")} />;
  if (error || !views) {
    return <ReadingUnavailable title={t("nav.ask")} />;
  }

  const v = v7User(userId) && views.v7?.locale === locale ? views.v7 : null;
  const selected = edition(v?.book, locale)?.chapters.find(ch => ch.id === chapterId);
  const currentChapter = selected ?? currentPeriod(v)?.ad ?? views.currentChapter();
  const todayTitle = today?.date ? (v && readingForDate(v, today.date)?.title) || views.todayCard(today.date)?.title?.toString() : "";
  const areaLabel = (a: string | undefined) => (a ? t(`cal.area.${a}`).toLowerCase() : "");
  const keyArea = keyDay?.favours.find((a) => a !== "rest");
  const todayArea = today?.calendar?.favours.find((a) => a !== "rest");
  const personal = [
    todayTitle ? fill(t("ask.starter.today"), { title: todayTitle }) : "",
    keyDay
      ? keyArea
        ? fill(t("ask.starter.keyDay"), { date: shortDate(keyDay.date, locale), area: areaLabel(keyArea) })
        : fill(t("ask.starter.keyDayPlain"), { date: shortDate(keyDay.date, locale) })
      : "",
    todayArea && todayArea !== keyArea ? fill(t("ask.starter.weekArea"), { area: areaLabel(todayArea) }) : t("ask.starter.week"),
  ].filter(Boolean);
  // Reading starters with astro jargon ("Jupiter–Saturn") are skipped; the personal ones lead.
  const suggestions = mergeStarters(personal, views.askSuggestions().filter(plainStarter));
  const chips = dedupeSessions(sessions).slice(0, 8);

  async function send(text: string) {
    const q = text.trim();
    if (!q) return;
    setInput("");
    const key = chartKey;
    const userMsg: AskMessage = { id: crypto.randomUUID(), role: "user", text: q };
    updateThread(key, (t) => ({ ...t, messages: [...t.messages, userMsg] }));
    setBusy(true);
    setRetryQ(null);

    // Streamed answer first (typing dots, then words as they arrive); classic Ask if unavailable.
    const streamMsgId = crypto.randomUUID();
    const patchStream = (fn: (m: AskMessage) => AskMessage | null) =>
      updateThread(key, (t) => ({
        ...t,
        messages: t.messages.flatMap((m) => {
          if (m.id !== streamMsgId) return [m];
          const next = fn(m);
          return next ? [next] : [];
        }),
      }));
    updateThread(key, (t) => ({
      ...t,
      messages: [...t.messages, { id: streamMsgId, role: "assistant", text: "", streaming: true }],
    }));
    try {
      const mode = await askStream(
        engineBody("ask_stream", { question: q, screen, ...(sessionId ? { session_id: sessionId } : {}) }),
        {
          onMeta: (m) => {
            const sid = m.sessionId?.toString();
            if (sid) updateThread(key, (t) => ({ ...t, sessionId: sid }));
          },
          onDelta: (txt) => patchStream((m) => ({ ...m, text: m.text + txt })),
          onReset: () => patchStream((m) => ({ ...m, text: "" })),
          onDone: (json) => {
            if (json.llmBusy === true) setRetryQ({ q, s: Number(json.retryAfterS ?? 30) || 30 });
            const parsed = parseAskAnswer(json);
            updateThread(key, (t) => ({ ...t, sessionId: parsed.sessionId || t.sessionId }));
            patchStream((m) => ({ ...m, streaming: false, text: parsed.directAnswer || m.text, meta: parsed }));
          },
          onError: (e) => {
            const errText =
              e.error_code === "free_ask_limit_reached"
                ? t("ask.limit")
                : e.error_code === "ask_fair_use_reached"
                  ? t("billing.askFair")
                  : e.error || "Ask failed. Try again.";
            if (e.error_code === "free_ask_limit_reached") openPaywall("ask");
            patchStream((m) => (m.text ? { ...m, streaming: false, text: `${m.text}\n\n${t("live.partial")}` } : { ...m, streaming: false, text: errText }));
          },
        },
      );
      if (mode === "ok") {
        setBusy(false);
        return;
      }
      patchStream(() => null);
    } catch {
      patchStream(() => null);
    }

    try {
      const res = await fetch("/api/engine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          engineBody("ask", {
            question: q,
            ...(sessionId ? { session_id: sessionId } : {}),
          }),
        ),
      });
      const json = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        const code = json.error_code?.toString() ?? "";
        const errText =
          code === "free_ask_limit_reached"
            ? t("ask.limit")
            : code === "ask_fair_use_reached"
              ? t("billing.askFair")
              : json.error?.toString() ?? "Ask failed. Try again.";
        if (code === "free_ask_limit_reached") openPaywall("ask");
        updateThread(key, (t) => ({
          ...t,
          messages: [...t.messages, { id: crypto.randomUUID(), role: "assistant", text: errText }],
        }));
        return;
      }
      // Model busy or capped: the answer is the reading's fallback; offer a retry like readings do.
      if (json.llmBusy === true) setRetryQ({ q, s: Number(json.retryAfterS ?? 30) || 30 });
      const parsed = parseAskAnswer(json);
      updateThread(key, (t) => ({
        ...t,
        sessionId: parsed.sessionId || t.sessionId,
        messages: [
          ...t.messages,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            text: parsed.directAnswer,
            meta: parsed,
          },
        ],
      }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-[70dvh] flex-col">
      <PageHeader
        eyebrow={t("ask.eyebrow")}
        title={t("ask.title")}
        subtitle={t("ask.subtitle")}
      />
      <div className="-mt-2 mb-3 flex justify-end">
        <ExplainButton term="day_card" screen="ask" />
      </div>

      {sessions.length > 0 ? (
        <div className="mb-4 space-y-2">
          <p className="text-xs font-semibold uppercase text-ink-tertiary">{t("ask.priorChats")}</p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {chips.map((s) => (
              <button
                key={s.id}
                title={s.count > 1 ? `${s.title} · ${fill(t("ask.askedTimes"), { n: s.count })}` : s.title}
                type="button"
                onClick={() => {
                  const key = chartKey;
                  void (async () => {
                    const res = await fetch("/api/engine", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(engineBody("chat_session_load", { session_id: s.id })),
                    });
                    const json = (await res.json()) as Record<string, unknown>;
                    if (!res.ok) return;
                    const rows = json.messages;
                    if (!Array.isArray(rows)) return;
                    const loaded: AskMessage[] = rows
                      .filter((m): m is Record<string, unknown> => typeof m === "object" && m !== null)
                      .map((m) => ({
                        id: m.id?.toString() ?? crypto.randomUUID(),
                        role: (m.role?.toString() === "user" ? "user" : "assistant") as
                          | "user"
                          | "assistant",
                        text: m.text?.toString() ?? "",
                      }));
                    updateThread(key, (t) => ({ ...t, sessionId: s.id, messages: loaded }));
                  })();
                }}
                className="min-h-10 shrink-0 rounded-full border border-line bg-paper px-3 py-1.5 text-sm text-ink-secondary hover:border-gold-accent/50"
              >
                {clipWords(s.title, 42)}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {currentChapter?.title ? (
        <div className="mb-4 rounded-2xl border border-line bg-gold-wash/40 px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-gold-text">
            {selected ? (locale === "te" ? "మీ జాతకం నుంచి" : "From your reading") : t("ask.fromLife")}
          </p>
          <p className="mt-1 text-sm font-medium text-ink">{currentChapter.title}</p>
          {selected ? (
            <label className="mt-2 block text-sm text-ink-secondary">
              {locale === "te" ? "ఏ భాగం గురించి అడగాలనుకుంటున్నారు?" : "Which passage would you like to explore?"}
              <select className="mt-1 block w-full min-w-0 rounded-xl border border-line bg-paper px-2 py-3 text-base"
                value={selected.paragraphs[paragraph] ? paragraph : 0} onChange={e => setParagraph(Number(e.target.value))}>
                {selected.paragraphs.map((p,i) => <option key={i} value={i}>{i+1}. {clipWords(p,64)}</option>)}
              </select>
            </label>
          ) : null}
          <button
            type="button"
            className="mt-2 min-h-10 text-sm font-medium text-gold-text"
            disabled={busy}
            onClick={() => {
              if (!selected) return void send(fill(t("ask.chapterQ"), { title: currentChapter.title }));
              const quote = clipWords(selected.paragraphs[paragraph] ?? selected.paragraphs[0], 180);
              setInput(locale === "te"
                ? `“${selected.title}” అధ్యాయంలో “${quote}” అని ఉంది. నా జాతకంలో ఏ అంశాల వల్ల ఇలా చెప్పారో ఒక ఉదాహరణతో వివరించగలరా?`
                : `In “${selected.title}” I read “${quote}”. Which chart factors explain this, and how might it show up in daily life?`);
              document.getElementById("ask-input")?.focus();
            }}
          >
            {t("ask.askChapter")}
          </button>
        </div>
      ) : null}

      {messages.length === 0 && suggestions.length > 0 ? (
        <div className="mb-4">
          <p className="mb-2 text-xs font-semibold uppercase text-ink-tertiary">
            {t("ask.suggested")}
          </p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void send(s)}
                className="min-h-10 rounded-full border border-line bg-paper px-3 py-2 text-left text-sm text-ink-secondary hover:border-gold-accent/50"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="flex-1 space-y-4 overflow-y-auto pb-4">
        {messages.map((m, i) =>
          m.role === "user" ? (
            <div
              key={m.id}
              className="ml-8 rounded-2xl bg-gold-wash px-4 py-3 text-sm text-ink"
            >
              {m.text}
            </div>
          ) : m.streaming ? (
            <div
              key={m.id}
              data-testid="ask-streaming"
              aria-live="polite"
              className="mr-4 rounded-2xl border border-line bg-paper px-4 py-3 text-[17px] font-semibold leading-snug text-ink"
            >
              {m.text ? <span className="whitespace-pre-wrap">{m.text}</span> : <TypingDots label={t("live.typing")} />}
            </div>
          ) : m.meta ? (
            <AskAnswerCard
              key={m.id}
              result={m.meta}
              question={messages.slice(0, i).reverse().find((x) => x.role === "user")?.text}
              onAsk={(q) => void send(q)}
            />
          ) : (
            <div
              key={m.id}
              className="mr-4 rounded-2xl border border-line bg-paper px-4 py-3 text-[15px] leading-relaxed text-ink-secondary"
            >
              {m.text}
            </div>
          ),
        )}
        {retryQ && !busy ? (
          <div className="rounded-2xl border border-gold-accent/40 bg-gold-wash/40 px-4 py-3 text-sm text-ink-secondary" data-testid="ask-busy">
            <p>{fill(t("ask.busy"), { s: retryQ.s })}</p>
            <button type="button" className="mt-2 min-h-10 font-medium text-gold-text" onClick={() => void send(retryQ.q)}>
              {t("ask.retry")}
            </button>
          </div>
        ) : null}
        <div ref={bottomRef} />
      </div>

      <p className="px-1 pb-2 text-xs leading-relaxed text-ink-tertiary">{t("ask.disclaimer")}</p>
      <form
        className="sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 flex gap-2 border-t border-line bg-canvas pb-2 pt-3 [html[data-kb=open]_&]:bottom-0"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <textarea
          rows={input.length > 90 ? 4 : 1}
          id="ask-input"
          aria-label={t("ask.placeholder")}
          onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (!busy) event.currentTarget.form?.requestSubmit();
            }
          }}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t("ask.placeholder")}
          enterKeyHint="send"
          onFocus={(e) => {
            const el = e.currentTarget;
            // Keep the composer visible above the on-screen keyboard.
            window.setTimeout(() => el.scrollIntoView({ block: "nearest", behavior: "smooth" }), 250);
          }}
          className="min-h-11 min-w-0 flex-1 resize-none rounded-2xl border border-line bg-paper px-4 py-2 text-base outline-none focus:ring-2 focus:ring-gold-text/25"
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded-full bg-gold-button px-5 text-sm font-semibold text-ink disabled:opacity-50"
        >
          {t("ask.send")}
        </button>
      </form>
    </div>
  );
}

export default function AskPage() {
  return (
    <Suspense fallback={<LoadingState message="Loading…" />}>
      <AskInner />
    </Suspense>
  );
}
