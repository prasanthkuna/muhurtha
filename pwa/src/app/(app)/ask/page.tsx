"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { History, Plus, RefreshCw, Sparkles, User } from "lucide-react";
import { ReadingUnavailable } from "@/components/shell/reading-unavailable";
import { LoadingState } from "@/components/editorial/loading-state";
import { useAppData, useEngineBody } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { usePaywall } from "@/context/paywall-context";
import { askStream, type AskBlocks } from "@/lib/ask-stream";
import { AskMarkdown } from "@/components/ask/ask-markdown";
import { AskBlocksView } from "@/components/ask/ask-blocks";
import { AskComposer } from "@/components/ask/ask-composer";
import { AskThreadDrawer, type AskSessionItem } from "@/components/ask/ask-thread-drawer";

type ChatMsg = {
  id: string;
  role: "user" | "assistant";
  text: string;
  blocks?: AskBlocks | null;
  streaming?: boolean;
};

const STARTERS: Record<"en" | "te" | "hi", { title: string; subtitle: string; prompts: string[] }> = {
  en: {
    title: "Ask Muhūrta Pro",
    subtitle: "Direct, specific Vedic chart readings, Dasha timelines, and real sunrise Muhurta slots.",
    prompts: [
      "What are my best bookable Muhurta slots today and what should I avoid?",
      "How do the next 12 months look for my career and money growth?",
      "Which date this week is strongest for signing, buying, or an important call?",
      "Break down my current Mahadasha and Antardasha—what is switched on right now?",
    ],
  },
  te: {
    title: "ముహూర్త ప్రో అడగండి",
    subtitle: "మీ జాతకం, దశలు మరియు నిజమైన సూర్యోదయ ముహూర్త సమయాలపై స్పష్టమైన సమాధానాలు.",
    prompts: [
      "ఈరోజు నాకు అత్యుత్తమ శుభ ముహూర్త సమయాలు ఏవి, ఏ సమయాల్లో జాగ్రత్తగా ఉండాలి?",
      "వచ్చే 12 నెలల్లో నా కెరీర్ మరియు ఆర్థిక ఎదుగుదల ఎలా ఉంటుంది?",
      "ఈ వారంలో ముఖ్యమైన సంతకం, కొనుగోలు లేదా మాట మాట్లాడటానికి బెస్ట్ రోజు ఏది?",
      "నా ప్రస్తుత మహాదశ, అంతర్దశ ప్రభావం ఏమిటి—ఇప్పుడు ఏ విషయాలు బలంగా ఉన్నాయి?",
    ],
  },
  hi: {
    title: "मुहूर्त प्रो से पूछें",
    subtitle: "आपकी कुंडली, दशा और वास्तविक सूर्योदय मुहूर्त समय पर सटीक और सीधे जवाब।",
    prompts: [
      "आज मेरे लिए सबसे शुभ मुहूर्त समय कौन-से हैं और किस समय से बचना चाहिए?",
      "अगले 12 महीनों में मेरा करियर और धन योग कैसा दिख रहा है?",
      "इस हफ्ते किसी ज़रूरी फैसले, खरीदारी या बातचीत के लिए सबसे अच्छा दिन कौन-सा है?",
      "मेरी वर्तमान महादशा और अंतरदशा का पूरा असर बताइए—अभी क्या सबसे मजबूत है?",
    ],
  },
};

function statusLabel(locale: "en" | "te" | "hi", phase: string, tools: string[]): string {
  const hasCal = tools.includes("calendar_slots") || tools.includes("panchang");
  const hasDasha = tools.includes("dasha") || tools.includes("transits");
  const hasBond = tools.includes("bond_synastry");
  if (locale === "te") {
    if (hasCal && hasDasha) return "మీ దశ మరియు సూర్యోదయ ముహూర్తాలు చూస్తున్నాను…";
    if (hasCal) return "సూర్యోదయ ముహూర్త సమయాలు లెక్కిస్తున్నాను…";
    if (hasBond) return "మీ ఇద్దరి జాతక పొంతన చూస్తున్నాను…";
    if (hasDasha) return "మీ దశలు మరియు గోచారం పరిశీలిస్తున్నాను…";
    return phase === "tools" ? "మీ జాతక గణనలు తనిఖీ చేస్తున్నాను…" : "మీ జాతకాన్ని పరిశీలిస్తున్నాను…";
  }
  if (locale === "hi") {
    if (hasCal && hasDasha) return "आपकी दशा और सूर्योदय मुहूर्त देख रहा हूँ…";
    if (hasCal) return "सूर्योदय आधारित शुभ मुहूर्त निकाल रहा हूँ…";
    if (hasBond) return "दोनों की कुंडली मिलान देख रहा हूँ…";
    if (hasDasha) return "आपकी दशा और गोचर जांच रहा हूँ…";
    return phase === "tools" ? "आपकी कुंडली की गणना जांच रहा हूँ…" : "आपकी कुंडली पढ़ रहा हूँ…";
  }
  if (hasCal && hasDasha) return "Checking your Dasha & sunrise slots…";
  if (hasCal) return "Computing sunrise Muhurta slots…";
  if (hasBond) return "Checking Bond synastry & Ashtakoota…";
  if (hasDasha) return "Checking your Dasha & planetary transits…";
  return phase === "tools" ? "Running Vedic chart calculations…" : "Reading your chart…";
}

function AskInner() {
  const params = useSearchParams();
  const seed = params.get("q") ?? "";
  const { t, locale } = useLocale();
  const loc: "en" | "te" | "hi" = locale === "te" || locale === "hi" ? locale : "en";
  const { openPaywall } = usePaywall();
  const engineBody = useEngineBody();
  const {
    views,
    loading,
    error,
    today,
    chartProfiles,
    activeChartProfileId,
    setActiveChartProfile,
  } = useAppData();

  const todayIso = (typeof today === "string" ? today : today?.date) || new Date().toISOString().slice(0, 10);
  const [targetDate, setTargetDate] = useState<string>(todayIso);
  const [input, setInput] = useState<string>(seed);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [sessions, setSessions] = useState<AskSessionItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [liveStatus, setLiveStatus] = useState<string | null>(null);
  const [errState, setErrState] = useState<{ text: string; retryQ?: string } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTargetDate(todayIso);
  }, [todayIso]);

  useEffect(() => {
    if (seed) setInput(seed);
  }, [seed]);

  const activeChartLabel = activeChartProfileId
    ? chartProfiles.find((p) => p.id === activeChartProfileId)?.label ?? "Chart"
    : loc === "te"
      ? "మీరు"
      : loc === "hi"
        ? "आप"
        : "You";

  const cityLabel = "Local";

  const loadSessions = useCallback(async () => {
    try {
      const res = await fetch("/api/engine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(engineBody("chat_session_list")),
      });
      if (!res.ok) return;
      const json = (await res.json()) as { sessions?: Record<string, unknown>[] };
      if (!Array.isArray(json.sessions)) return;
      setSessions(
        json.sessions
          .map((r) => ({
            id: String(r.id ?? ""),
            title: String(r.title ?? "Chat"),
            updatedAt: String(r.updatedAt ?? ""),
            chartScope: r.chartScope ? String(r.chartScope) : undefined,
            chartLabel: r.chartLabel ? String(r.chartLabel) : null,
          }))
          .filter((s) => s.id),
      );
    } catch { /* ignore */ }
  }, [engineBody]);

  useEffect(() => {
    if (!loading && views) void loadSessions();
  }, [loading, views, loadSessions]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, liveStatus]);

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    setLiveStatus(null);
    setMessages((prev) =>
      prev.map((m) => (m.streaming ? { ...m, streaming: false } : m)),
    );
  }, []);

  const handleNewChat = useCallback(() => {
    handleStop();
    setSessionId(undefined);
    setMessages([]);
    setErrState(null);
  }, [handleStop]);

  const handleSelectSession = useCallback(
    async (id: string) => {
      handleStop();
      setErrState(null);
      try {
        const res = await fetch("/api/engine", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(engineBody("chat_session_load", { session_id: id })),
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          sessionId?: string;
          messages?: { id: string; role: string; text: string; blocks?: AskBlocks | null }[];
        };
        setSessionId(json.sessionId ?? id);
        setMessages(
          (json.messages ?? []).map((m) => ({
            id: m.id,
            role: m.role === "user" ? "user" : "assistant",
            text: m.text,
            blocks: m.blocks ?? null,
          })),
        );
      } catch { /* ignore */ }
    },
    [engineBody, handleStop],
  );

  const handleDeleteSession = useCallback(
    async (id: string) => {
      setSessions((prev) => prev.filter((s) => s.id !== id));
      if (sessionId === id) {
        setSessionId(undefined);
        setMessages([]);
      }
      try {
        await fetch("/api/engine", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(engineBody("chat_session_delete", { session_id: id })),
        });
      } catch { /* ignore */ }
    },
    [engineBody, sessionId],
  );

  const handleClearAll = useCallback(async () => {
    handleStop();
    setSessions([]);
    setSessionId(undefined);
    setMessages([]);
    setErrState(null);
    try {
      await fetch("/api/engine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(engineBody("chat_session_clear")),
      });
    } catch { /* ignore */ }
  }, [engineBody, handleStop]);

  const sendQuestion = useCallback(
    async (rawQ: string) => {
      const q = rawQ.trim();
      if (q.length < 3 || streaming) return;
      setErrState(null);
      setInput("");
      setStreaming(true);
      setLiveStatus(statusLabel(loc, "analyzing", []));

      const userMsgId = `u-${Date.now()}`;
      const asstMsgId = `a-${Date.now() + 1}`;
      setMessages((prev) => [
        ...prev,
        { id: userMsgId, role: "user", text: q },
        { id: asstMsgId, role: "assistant", text: "", streaming: true },
      ]);

      const ctl = new AbortController();
      abortRef.current = ctl;

      const body = engineBody("ask_stream", {
        question: q,
        session_id: sessionId,
        target_date: targetDate,
      });

      await askStream(
        body,
        {
          onMeta: (m) => {
            if (typeof m.sessionId === "string" && m.sessionId) {
              setSessionId(m.sessionId);
            }
          },
          onStatus: (s) => {
            setLiveStatus(statusLabel(loc, s.phase, s.tools));
          },
          onDelta: (delta) => {
            setLiveStatus(null);
            setMessages((prev) =>
              prev.map((m) => (m.id === asstMsgId ? { ...m, text: m.text + delta } : m)),
            );
          },
          onBlocks: (blocks) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === asstMsgId ? { ...m, blocks } : m)),
            );
          },
          onDone: (d) => {
            setStreaming(false);
            setLiveStatus(null);
            abortRef.current = null;
            if (typeof d.sessionId === "string" && d.sessionId) {
              setSessionId(d.sessionId);
            }
            setMessages((prev) =>
              prev.map((m) =>
                m.id === asstMsgId
                  ? {
                      ...m,
                      id: typeof d.answerId === "string" ? d.answerId : m.id,
                      text: typeof d.text === "string" && d.text ? d.text : m.text,
                      blocks: (d.blocks as AskBlocks | null | undefined) ?? m.blocks ?? null,
                      streaming: false,
                    }
                  : m,
              ),
            );
            void loadSessions();
          },
          onError: (e) => {
            setStreaming(false);
            setLiveStatus(null);
            abortRef.current = null;
            if (e.error_code === "free_ask_limit_reached") {
              openPaywall("ask");
            }
            setMessages((prev) =>
              prev.filter((m) => !(m.id === asstMsgId && !m.text.trim())).map((m) =>
                m.id === asstMsgId ? { ...m, streaming: false } : m,
              ),
            );
            setErrState({ text: e.error, retryQ: e.retryable !== false ? q : undefined });
          },
        },
        ctl.signal,
      );
    },
    [engineBody, loadSessions, loc, openPaywall, sessionId, streaming, targetDate],
  );

  if (loading && !views) return <LoadingState message={t("ask.loading")} />;
  if (error || !views) return <ReadingUnavailable title={t("nav.ask")} />;

  const starterPack = STARTERS[loc] ?? STARTERS.en;

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-7.5rem)] w-full max-w-3xl flex-col px-3 sm:px-5">
      {/* Compact Pro Top Bar */}
      <header className="sticky top-0 z-10 -mx-3 flex items-center justify-between gap-2 border-b border-line bg-canvas/95 px-3 py-2.5 backdrop-blur sm:-mx-5 sm:px-5">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label={loc === "te" ? "చాట్ చరిత్ర" : loc === "hi" ? "चैट इतिहास" : "Chat history"}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-paper text-ink transition hover:border-line-strong"
        >
          <History className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1 text-xs font-medium text-ink">
          <User className="h-3.5 w-3.5 shrink-0 text-gold-text" aria-hidden="true" />
          <span className="truncate">{activeChartLabel}</span>
        </div>

        <button
          type="button"
          onClick={handleNewChat}
          aria-label={loc === "te" ? "కొత్త చాట్" : loc === "hi" ? "नई चैट" : "New chat"}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-paper text-ink transition hover:border-line-strong"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </header>

      {/* Conversation Body */}
      <div className="flex-1 py-4">
        {messages.length === 0 ? (
          <div className="mx-auto flex max-w-xl flex-col items-center justify-center py-8 text-center sm:py-14">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-gold bg-gold-wash text-gold-text">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="t-h1 text-ink">{starterPack.title}</h1>
            <p className="mt-1.5 max-w-md text-sm text-muted">{starterPack.subtitle}</p>

            <div className="mt-6 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
              {starterPack.prompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendQuestion(prompt)}
                  className="rounded-2xl border border-line bg-paper p-3.5 text-left text-sm leading-snug text-ink transition hover:border-gold hover:bg-gold-wash/35"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-5 pb-4">
            {messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-sm leading-relaxed text-canvas sm:max-w-[75%]">
                    {m.text}
                  </div>
                </div>
              ) : (
                <div key={m.id} className="flex flex-col items-start">
                  {m.streaming && !m.text && liveStatus ? (
                    <div className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3.5 py-1.5 text-xs font-medium text-muted">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-gold" aria-hidden="true" />
                      {liveStatus}
                    </div>
                  ) : (
                    <div className="w-full">
                      <AskMarkdown text={m.text} streaming={m.streaming} />
                      {!m.streaming && m.blocks ? (
                        <AskBlocksView
                          blocks={m.blocks}
                          answerText={m.text}
                          locale={loc}
                          cityLabel={cityLabel}
                          onFollowup={(q) => void sendQuestion(q)}
                        />
                      ) : null}
                    </div>
                  )}
                </div>
              ),
            )}

            {errState ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-cal-caution-border bg-cal-caution-bg px-4 py-3 text-xs text-cal-caution-ink">
                <span>{errState.text}</span>
                {errState.retryQ ? (
                  <button
                    type="button"
                    onClick={() => void sendQuestion(errState.retryQ!)}
                    className="inline-flex items-center gap-1 rounded-full border border-cal-caution-border bg-paper px-3 py-1 text-xs font-semibold text-ink"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    {loc === "te" ? "మళ్ళీ ప్రయత్నించండి" : loc === "hi" ? "फिर कोशिश करें" : "Retry"}
                  </button>
                ) : null}
              </div>
            ) : null}

            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Text-Only ChatGPT-Style Floating Composer */}
      <AskComposer
        value={input}
        onChange={setInput}
        onSubmit={() => void sendQuestion(input)}
        onStop={handleStop}
        streaming={streaming}
        locale={loc}
        todayIso={todayIso}
        targetDate={targetDate}
        onTargetDateChange={setTargetDate}
        chartProfiles={chartProfiles}
        activeChartProfileId={activeChartProfileId}
        onChartProfileChange={(id) => {
          void setActiveChartProfile(id);
        }}
        activeChartLabel={activeChartLabel}
      />

      {/* Fresh-Slate Thread Drawer */}
      <AskThreadDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        sessions={sessions}
        activeSessionId={sessionId}
        locale={loc}
        onSelect={(id) => void handleSelectSession(id)}
        onNewChat={handleNewChat}
        onDelete={(id) => void handleDeleteSession(id)}
        onClearAll={() => void handleClearAll()}
      />
    </div>
  );
}

export default function AskPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <AskInner />
    </Suspense>
  );
}
