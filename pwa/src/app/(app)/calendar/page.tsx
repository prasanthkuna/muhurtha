"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { BellSimple, Check, CaretLeft, CaretRight, Lock, Sparkle, SunHorizon } from "@phosphor-icons/react";
import { cn } from "@/components/ui/cn";
import { Button } from "@/components/ui/button";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { ShareCardButton } from "@/components/share/share-button";
import type { CardData } from "@/lib/share/card-types";
import { usePaywall } from "@/context/paywall-context";
import { clock, monthLabel, shortDate, type AreaId, type CalDay } from "@/lib/bond";
import { fill, nakLabel } from "@/lib/messages-bond";
import { Dot, MoonPhase, NakshatraMark } from "@/components/celestial/marks";
import { calWhyLine, tithiIndex, tithiLabel } from "@/lib/cal-text";
import { SlotRibbon } from "@/components/calendar/slot-ribbon";
import { TodayBondLine } from "@/components/bond/today-bond-line";
import { toast } from "@/components/ui/providers";
import {
  cachedMonth,
  cachedPurpose,
  cachedYear,
  fetchMonth,
  fetchPurpose,
  fetchYear,
  PURPOSE_IDS,
  type MonthResp,
  type PurposeDay,
  type PurposeId,
  type PurposeResp,
  type YearResp,
} from "@/lib/cal-cache";
import { CertaintyLine } from "@/components/birth/certainty-line";
import { listSavedPlans, savePlan, syncSavedPlans } from "@/lib/saved-plans";

type Lang = "en" | "te" | "hi";
type IntentId = "all" | "new_starts" | "money" | "travel" | "love" | "sacred";

const INTENTS: { id: IntentId; label: Record<Lang, string> }[] = [
  { id: "all", label: { en: "All", te: "అన్నీ", hi: "सभी" } },
  { id: "new_starts", label: { en: "Sign / Launch", te: "సంతకం / ఆరంభం", hi: "साइन / शुरुआत" } },
  { id: "money", label: { en: "Money", te: "డబ్బు", hi: "धन" } },
  { id: "travel", label: { en: "Travel", te: "ప్రయాణం", hi: "यात्रा" } },
  { id: "love", label: { en: "Love / Talk", te: "ప్రేమ / మాట", hi: "प्रेम / बातचीत" } },
  { id: "sacred", label: { en: "Sacred Days", te: "పవిత్ర రోజులు", hi: "पावन दिन" } },
];

const UI: Record<
  Lang,
  {
    eyebrow: string;
    rightNow: string;
    goldenOpen: (mins: number) => string;
    rahuActive: (end: string) => string;
    nextGolden: (start: string) => string;
    calmEvening: string;
    backToToday: string;
    intentHeading: string;
    top3Title: string;
    top3Sub: string;
    remindBtn: string;
    reminded: string;
    remindToast: string;
    shareBtn: string;
    doLabel: string;
    avoidLabel: string;
    tarabala: string;
    chandrashtama: string;
    sacredBadge: string;
    birthStarBadge: string;
    scoreLabel: string;
    monthTab: string;
    yearTab: string;
    tapBlockHint: string;
    blocks: {
      brahma: { label: string; doTxt: string; avoidTxt: string };
      rahu: { label: string; doTxt: string; avoidTxt: string };
      golden: { label: string; doTxt: string; avoidTxt: string };
      evening: { label: string; doTxt: string; avoidTxt: string };
    };
  }
> = {
  en: {
    eyebrow: "Your timing calendar",
    rightNow: "Right now",
    goldenOpen: (m) => `Golden window open · ${m}m left`,
    rahuActive: (e) => `Rahu Kalam · ends ${e}`,
    nextGolden: (s) => `Best window at ${s}`,
    calmEvening: "Calm evening · reflect & reset",
    backToToday: "Today",
    intentHeading: "Best day for…",
    top3Title: "Top 3 golden windows this month",
    top3Sub: "Tap any date to inspect its exact window",
    remindBtn: "Remind me before best window",
    reminded: "Reminder saved",
    remindToast: "Saved — we’ll remind you before the window opens.",
    shareBtn: "Share day",
    doLabel: "Best for",
    avoidLabel: "Skip",
    tarabala: "Tarabala",
    chandrashtama: "Chandrashtama · take it slow",
    sacredBadge: "Sacred day",
    birthStarBadge: "Janma Nakshatra",
    scoreLabel: "Day score",
    monthTab: "Month",
    yearTab: "Year",
    tapBlockHint: "Tap any block to see what to do vs. skip",
    blocks: {
      brahma: {
        label: "Morning",
        doTxt: "Quiet planning, prayer, clarity before messages arrive",
        avoidTxt: "Rushing into reactive phone calls",
      },
      rahu: {
        label: "Rahu Kalam",
        doTxt: "Routine cleanup, reviewing drafts, finishing pending chores",
        avoidTxt: "Signing offers, big payments, or tense negotiations",
      },
      golden: {
        label: "Best Window",
        doTxt: "High-stakes sends, signing, pitching, starting key work",
        avoidTxt: "Postponing the one call that moves your week forward",
      },
      evening: {
        label: "Evening",
        doTxt: "Family time, honest partner talks, unwinding gently",
        avoidTxt: "Late-night financial or heated decisions",
      },
    },
  },
  te: {
    eyebrow: "మీ సమయ క్యాలెండర్",
    rightNow: "ఇప్పుడు",
    goldenOpen: (m) => `శుభ సమయం నడుస్తోంది · ఇంకా ${m} ని.`,
    rahuActive: (e) => `రాహు కాలం · ${e} వరకు`,
    nextGolden: (s) => `మంచి సమయం ${s}కి`,
    calmEvening: "ప్రశాంత సాయంత్రం · విశ్రాంతి తీసుకోండి",
    backToToday: "ఈరోజు",
    intentHeading: "మంచి రోజు చూడండి…",
    top3Title: "ఈ నెల టాప్ 3 శుభ సమయాలు",
    top3Sub: "ఏ తేదీనైనా తాకి పూర్తి వివరాలు చూడండి",
    remindBtn: "మంచి సమయానికి ముందు గుర్తు చేయండి",
    reminded: "రిమైండర్ సేవ్ అయింది",
    remindToast: "సేవ్ అయింది — శుభ సమయం మొదలయ్యే ముందు గుర్తు చేస్తాము.",
    shareBtn: "పంచుకోండి",
    doLabel: "ఇప్పుడు చేయండి",
    avoidLabel: "వాయిదా వేయండి",
    tarabala: "తారాబలం",
    chandrashtama: "చంద్రాష్టమం · నిదానంగా సాగండి",
    sacredBadge: "పవిత్ర రోజు",
    birthStarBadge: "జన్మ నక్షత్రం",
    scoreLabel: "రోజు బలం",
    monthTab: "నెల",
    yearTab: "సంవత్సరం",
    tapBlockHint: "ఏ సమయాన్నైనా తాకి ఏం చేయాలో చూడండి",
    blocks: {
      brahma: {
        label: "ఉదయం",
        doTxt: "ప్రశాంతంగా ఆలోచించడం, ప్రార్థన, రోజు ప్రణాళిక",
        avoidTxt: "హడావుడిగా నిర్ణయాలు తీసుకోవడం",
      },
      rahu: {
        label: "రాహు కాలం",
        doTxt: "పాత పనులు పూర్తి చేయడం, డ్రాఫ్ట్స్ సరిచూడటం",
        avoidTxt: "కొత్త ఒప్పందాలు, పెద్ద చెల్లింపులు, ముఖ్య చర్చలు",
      },
      golden: {
        label: "శుభ సమయం",
        doTxt: "ముఖ్యమైన సంతకాలు, కొత్త పని ప్రారంభం, ముఖ్య కాల్స్",
        avoidTxt: "ముఖ్యమైన పనిని వాయిదా వేయడం",
      },
      evening: {
        label: "సాయంత్రం",
        doTxt: "కుటుంబంతో సమయం, ప్రశాంత సంభాషణ",
        avoidTxt: "రాత్రిపూట ఆర్థిక నిర్ణయాలు తీసుకోవడం",
      },
    },
  },
  hi: {
    eyebrow: "आपका समय कैलेंडर",
    rightNow: "अभी",
    goldenOpen: (m) => `शुभ समय चालू है · ${m} मि. बाकी`,
    rahuActive: (e) => `राहु काल · ${e} तक`,
    nextGolden: (s) => `सर्वश्रेष्ठ समय ${s} बजे`,
    calmEvening: "शांत शाम · विश्राम और चिंतन",
    backToToday: "आज",
    intentHeading: "सबसे अच्छा दिन…",
    top3Title: "इस महीने के शीर्ष 3 शुभ समय",
    top3Sub: "सटीक समय देखने के लिए किसी भी तारीख पर टैप करें",
    remindBtn: "शुभ समय से पहले याद दिलाएं",
    reminded: "रिमाइंडर सहेजा गया",
    remindToast: "सहेजा गया — शुभ समय से पहले आपको याद दिलाया जाएगा।",
    shareBtn: "साझा करें",
    doLabel: "क्या करें",
    avoidLabel: "क्या टालें",
    tarabala: "ताराबल",
    chandrashtama: "चंद्राष्टम · धीरे चलें",
    sacredBadge: "पावन दिन",
    birthStarBadge: "जन्म नक्षत्र",
    scoreLabel: "दिन का स्कोर",
    monthTab: "महीना",
    yearTab: "वर्ष",
    tapBlockHint: "क्या करें और क्या टालें देखने के लिए किसी ब्लॉक पर टैप करें",
    blocks: {
      brahma: {
        label: "सुबह",
        doTxt: "शांत योजना, ध्यान और दिन की स्पष्ट शुरुआत",
        avoidTxt: "जल्दबाजी में प्रतिक्रियात्मक कॉल करना",
      },
      rahu: {
        label: "राहु काल",
        doTxt: "पेंडिंग काम निपटाना और ड्राफ्ट रिव्यू करना",
        avoidTxt: "नए समझौते, बड़े भुगतान या संवेदनशील बातचीत",
      },
      golden: {
        label: "शुभ समय",
        doTxt: "अहम फैसले, साइन करना, पिच और नई शुरुआत",
        avoidTxt: "सबसे ज़रूरी काम को टालना",
      },
      evening: {
        label: "शाम",
        doTxt: "परिवार के साथ समय और शांत बातचीत",
        avoidTxt: "देर रात आर्थिक या जल्दबाजी के फैसले",
      },
    },
  },
};

const TONE_STYLE = {
  supportive: {
    cell: "bg-cal-good-bg text-cal-good-ink font-semibold",
    dot: "bg-cal-good-dot",
    chip: "bg-cal-good-bg text-cal-good-ink",
  },
  mixed: {
    cell: "bg-cal-gold-bg text-cal-gold-ink",
    dot: "bg-cal-gold-dot",
    chip: "bg-cal-gold-bg text-cal-gold-ink",
  },
  rest: {
    cell: "bg-cal-sacred-bg text-cal-sacred-ink",
    dot: "bg-cal-sacred-dot",
    chip: "bg-cal-sacred-bg text-cal-sacred-ink",
  },
  caution: {
    cell: "bg-cal-caution-bg text-cal-caution-ink font-semibold",
    dot: "bg-cal-caution-dot",
    chip: "bg-cal-caution-bg text-cal-caution-ink",
  },
} as const;

const PTONE: Record<PurposeDay["tone"], { cell: string; chip: string }> = {
  favourable: { cell: TONE_STYLE.supportive.cell, chip: TONE_STYLE.supportive.chip },
  mixed: { cell: TONE_STYLE.mixed.cell, chip: TONE_STYLE.mixed.chip },
  caution: { cell: TONE_STYLE.caution.cell, chip: TONE_STYLE.caution.chip },
};

function toMin(hhmm?: string | null): number | null {
  const m = /(\d{1,2}):(\d{2})/.exec(hhmm ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function nowMinInZone(zone: string | undefined, nowMs: number): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone || "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date(nowMs));
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? 12);
    const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return h * 60 + m;
  } catch {
    const d = new Date(nowMs);
    return d.getHours() * 60 + d.getMinutes();
  }
}

/** Sacred Vedic day detection from Tithi + Janma Nakshatra (Ekadashi, Purnima, Amavasya, Pradosham, Sankashti). */
function isSacredDay(d: CalDay): boolean {
  if (d.birth_star) return true;
  const ti = tithiIndex(d.tithi) ?? 0;
  // Tithi 1..15 Shukla, 16..30 Krishna
  const inPaksha = ti > 15 ? ti - 15 : ti;
  return inPaksha === 11 || inPaksha === 13 || inPaksha === 15 || (ti === 19);
}

function intentScore(d: CalDay, intent: IntentId): number {
  if (intent === "all") return d.peak;
  if (intent === "sacred") {
    if (d.birth_star) return 96;
    const ti = tithiIndex(d.tithi) ?? 0;
    const inPaksha = ti > 15 ? ti - 15 : ti;
    if (inPaksha === 15 || inPaksha === 11) return 92;
    if (inPaksha === 13 || ti === 19) return 86;
    return d.tone === "supportive" ? 64 : 40;
  }
  if (intent === "love") {
    return Math.max(d.scores.love ?? 0, d.scores.talks ?? 0);
  }
  return d.scores[intent as AreaId] ?? d.peak;
}

function cellToneForIntent(d: CalDay, intent: IntentId): keyof typeof TONE_STYLE {
  if (intent === "all") {
    if (d.chandrashtama) return "caution";
    return d.tone;
  }
  if (intent === "sacred") {
    return isSacredDay(d) ? "rest" : d.tone === "supportive" ? "supportive" : "mixed";
  }
  if (d.chandrashtama) return "caution";
  const sc = intentScore(d, intent);
  if (sc >= 72 || d.favours.includes(intent as AreaId)) return "supportive";
  if (sc <= 44 || d.avoid === intent) return "caution";
  return "mixed";
}

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function RightNowStrip({
  todayDay,
  zone,
  nowMs,
  lang,
  isViewingToday,
  onJumpToday,
}: {
  todayDay: CalDay;
  zone?: string;
  nowMs: number;
  lang: Lang;
  isViewingToday: boolean;
  onJumpToday: () => void;
}) {
  const { t, locale } = useLocale();
  const ui = UI[lang];
  const nowMin = nowMinInZone(zone, nowMs);
  const bA = toMin(todayDay.best?.start);
  const bB = toMin(todayDay.best?.end);
  const rA = toMin(todayDay.rahu?.start);
  const rB = toMin(todayDay.rahu?.end);

  const inGolden = bA != null && bB != null && nowMin >= bA && nowMin < bB;
  const inRahu = rA != null && rB != null && nowMin >= rA && nowMin < rB;

  const statusPill = inGolden
    ? { cls: "bg-cal-good-bg text-cal-good-ink", label: ui.goldenOpen(Math.max(1, bB! - nowMin)), dot: "bg-cal-good-dot" }
    : inRahu
      ? { cls: "bg-cal-caution-bg text-cal-caution-ink", label: ui.rahuActive(clock(todayDay.rahu!.end)), dot: "bg-cal-caution-dot" }
      : bA != null && nowMin < bA
        ? { cls: "bg-cal-gold-bg text-cal-gold-ink", label: ui.nextGolden(clock(todayDay.best!.start)), dot: "bg-cal-gold-dot" }
        : { cls: "bg-cal-sacred-bg text-cal-sacred-ink", label: ui.calmEvening, dot: "bg-cal-sacred-dot" };

  type BlockId = "brahma" | "rahu" | "golden" | "evening";
  const defaultBlock: BlockId = inGolden ? "golden" : inRahu ? "rahu" : nowMin < 9 * 60 ? "brahma" : nowMin >= 18 * 60 ? "evening" : "golden";
  const [activeBlock, setActiveBlock] = useState<BlockId>(defaultBlock);

  const blocks: { id: BlockId; time: string; toneCls: string; activeCls: string }[] = [
    {
      id: "brahma",
      time: "05:30–08:30",
      toneCls: "bg-cal-sacred-bg/60 text-cal-sacred-ink border-cal-sacred-border/50",
      activeCls: "bg-cal-sacred-bg text-cal-sacred-ink border-cal-sacred-ink/50 ring-1 ring-cal-sacred-ink/30",
    },
    ...(todayDay.rahu
      ? [
          {
            id: "rahu" as BlockId,
            time: `${clock(todayDay.rahu.start)}–${clock(todayDay.rahu.end)}`,
            toneCls: "bg-cal-caution-bg/60 text-cal-caution-ink border-cal-caution-border/50",
            activeCls: "bg-cal-caution-bg text-cal-caution-ink border-cal-caution-ink/50 ring-1 ring-cal-caution-ink/30",
          },
        ]
      : []),
    ...(todayDay.best
      ? [
          {
            id: "golden" as BlockId,
            time: `${clock(todayDay.best.start)}–${clock(todayDay.best.end)}`,
            toneCls: "bg-cal-good-bg/60 text-cal-good-ink border-cal-good-border/50",
            activeCls: "bg-cal-good-bg text-cal-good-ink border-cal-good-ink/50 ring-1 ring-cal-good-ink/30",
          },
        ]
      : []),
    {
      id: "evening",
      time: "18:00–21:30",
      toneCls: "bg-cal-gold-bg/60 text-cal-gold-ink border-cal-gold-border/50",
      activeCls: "bg-cal-gold-bg text-cal-gold-ink border-cal-gold-ink/50 ring-1 ring-cal-gold-ink/30",
    },
  ];

  const chosen = ui.blocks[activeBlock] ?? ui.blocks.golden;
  const verdict = calWhyLine(todayDay, t, locale);

  return (
    <section className="surface-hero rounded-hero border border-line p-4 shadow-hero" data-testid="right-now-strip">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={cn("inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold", statusPill.cls)}>
          <span className={cn("h-2 w-2 rounded-full", statusPill.dot)} aria-hidden />
          {statusPill.label}
        </span>
        {!isViewingToday ? (
          <button
            type="button"
            onClick={onJumpToday}
            className="inline-flex min-h-9 items-center gap-1 rounded-full border border-gold-accent/40 bg-paper px-3 text-xs font-semibold text-gold-text transition hover:bg-gold-wash"
          >
            <SunHorizon size={14} weight="duotone" aria-hidden />
            {ui.backToToday}
          </button>
        ) : (
          <span className="t-meta">{shortDate(todayDay.date, locale)}</span>
        )}
      </div>

      <p className="mt-2.5 font-serif text-lg font-medium leading-snug text-ink">{verdict}</p>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-ink-secondary">
        <span className="inline-flex items-center gap-1">
          <MoonPhase tithi={tithiIndex(todayDay.tithi) ?? 1} size={13} />
          {tithiLabel(todayDay.tithi, locale)}
        </span>
        <span className="inline-flex items-center gap-1">
          <NakshatraMark size={12} />
          {nakLabel(todayDay.nakshatra, locale)}
        </span>
        {todayDay.chandrashtama ? (
          <span className="rounded-full bg-cal-caution-bg px-2 py-0.5 font-semibold text-cal-caution-ink">
            {ui.chandrashtama}
          </span>
        ) : null}
      </div>

      {/* Interactive Day Timeline Ribbon */}
      <div className="mt-3.5">
        <SlotRibbon day={todayDay} nowMin={nowMin} compact />
        <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="tablist" aria-label={ui.tapBlockHint}>
          {blocks.map((b) => {
            const on = activeBlock === b.id;
            return (
              <button
                key={b.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setActiveBlock(b.id)}
                className={cn(
                  "flex min-h-11 flex-col items-start justify-center rounded-xl border px-2.5 py-1.5 text-left transition",
                  on ? b.activeCls : b.toneCls,
                )}
              >
                <span className="text-xs font-semibold leading-tight">{ui.blocks[b.id].label}</span>
                <span className="text-meta tabular-nums opacity-90">{b.time}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-2.5 rounded-xl border border-line bg-paper/90 px-3 py-2.5 text-xs">
          <p className="text-ink">
            <span className="font-semibold text-cal-good-ink">{ui.doLabel}: </span>
            {chosen.doTxt}
          </p>
          <p className="mt-1 text-ink-secondary">
            <span className="font-semibold text-cal-caution-ink">{ui.avoidLabel}: </span>
            {chosen.avoidTxt}
          </p>
        </div>
      </div>

      <div className="mt-3">
        <TodayBondLine />
      </div>
    </section>
  );
}

function DayBriefCard({
  d,
  intent,
  today,
  zone,
  nowMs,
  lang,
}: {
  d: CalDay;
  intent: IntentId;
  today: string;
  zone?: string;
  nowMs: number;
  lang: Lang;
}) {
  const { t, locale } = useLocale();
  const ui = UI[lang];
  const [reminded, setReminded] = useState(false);

  useEffect(() => {
    const has = (list: { eventDate: string }[]) => list.some((p) => p.eventDate === d.date);
    setReminded(has(listSavedPlans()));
    let live = true;
    void syncSavedPlans().then((list) => {
      if (live && has(list)) setReminded(true);
    });
    return () => {
      live = false;
    };
  }, [d.date]);

  const toneKey = cellToneForIntent(d, intent);
  const score = Math.round(intentScore(d, intent));
  const sacred = isSacredDay(d);
  const isToday = d.date === today;
  const whyLine = calWhyLine(d, t, locale);

  const buildShareCard = (): CardData => ({
    title: whyLine,
    value: `${shortDate(d.date, locale)}${d.best ? ` · ${clock(d.best.start)}–${clock(d.best.end)}` : ""}`,
    subtitle: `${tithiLabel(d.tithi, locale)} · ${nakLabel(d.nakshatra, locale)}`,
    glyph: "decode",
  });

  const handleRemind = () => {
    savePlan({
      purposeType: intent === "all" ? "golden_window" : intent,
      purposeLabel: INTENTS.find((x) => x.id === intent)?.label[lang] ?? ui.blocks.golden.label,
      eventDate: d.date,
      cityLabel: "",
      windowStart: d.best?.start,
      windowEnd: d.best?.end,
      method: "calendar_usp",
    });
    setReminded(true);
    toast.success(ui.remindToast);
  };

  return (
    <section
      className="rounded-card border border-line bg-paper p-4 shadow-card"
      data-testid={`cal-detail-${d.date}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="font-serif text-lg font-medium text-ink">
            {shortDate(d.date, locale)}
          </h2>
          {isToday ? (
            <span className="rounded-full bg-gold-wash px-2.5 py-0.5 text-meta font-semibold text-gold-text">
              {ui.backToToday}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5">
          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", TONE_STYLE[toneKey].chip)}>
            {t(`cal.tone.${d.tone}`)} · {score}
          </span>
        </div>
      </div>

      <p className="mt-2 text-sm leading-relaxed text-ink">{whyLine}</p>

      {/* Badges: Tarabala, Chandrashtama, Sacred Day, Birth Star */}
      <div className="mt-2.5 flex flex-wrap gap-1.5 text-meta">
        <span className="inline-flex items-center gap-1 rounded-full bg-sunken px-2.5 py-1 text-ink-secondary">
          <MoonPhase tithi={tithiIndex(d.tithi) ?? 1} size={12} />
          {tithiLabel(d.tithi, locale)}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-sunken px-2.5 py-1 text-ink-secondary">
          <NakshatraMark size={11} />
          {nakLabel(d.nakshatra, locale)}
        </span>
        {d.tara ? (
          <span className="rounded-full bg-gold-wash px-2.5 py-1 font-medium text-gold-text">
            {ui.tarabala}: {d.tara}
          </span>
        ) : null}
        {d.chandrashtama ? (
          <span className="rounded-full bg-cal-caution-bg px-2.5 py-1 font-semibold text-cal-caution-ink">
            {ui.chandrashtama}
          </span>
        ) : null}
        {sacred ? (
          <span className="rounded-full bg-cal-sacred-bg px-2.5 py-1 font-semibold text-cal-sacred-ink">
            {d.birth_star ? ui.birthStarBadge : ui.sacredBadge}
          </span>
        ) : null}
      </div>

      {/* Best & Rahu windows */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {d.best ? (
          <div className="rounded-xl border border-cal-good-border/60 bg-cal-good-bg/60 px-3 py-2">
            <p className="text-meta font-semibold text-cal-good-ink">{t("cal.bestWindow")}</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums text-ink">
              {clock(d.best.start)} – {clock(d.best.end)}
            </p>
          </div>
        ) : null}
        {d.rahu ? (
          <div className="rounded-xl border border-cal-caution-border/60 bg-cal-caution-bg/60 px-3 py-2">
            <p className="text-meta font-semibold text-cal-caution-ink">{t("cal.rahu")}</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums text-ink">
              {clock(d.rahu.start)} – {clock(d.rahu.end)}
            </p>
          </div>
        ) : null}
      </div>

      <div className="mt-3">
        <SlotRibbon day={d} nowMin={isToday ? nowMinInZone(zone, nowMs) : null} />
      </div>

      {d.favours.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {d.favours.slice(0, 4).map((a) => (
            <span key={a} className="rounded-full bg-cal-good-bg/70 px-2.5 py-0.5 text-meta font-medium text-cal-good-ink">
              {t(`cal.area.${a}`)}
            </span>
          ))}
        </div>
      ) : null}

      {/* Card footer: 1-tap Remind Me + central labelled Share pill */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        {d.date >= today ? (
          reminded ? (
            <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-cal-good-bg px-3.5 text-xs font-semibold text-cal-good-ink">
              <Check size={15} weight="bold" aria-hidden />
              {ui.reminded}
            </span>
          ) : (
            <button
              type="button"
              onClick={handleRemind}
              data-testid="cal-remind-btn"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-gold-accent/40 bg-gold-wash/60 px-3.5 text-xs font-semibold text-gold-text transition hover:bg-gold-wash"
            >
              <BellSimple size={15} weight="duotone" aria-hidden />
              {ui.remindBtn}
            </button>
          )
        ) : <span />}

        <ShareCardButton type="today" build={buildShareCard} label={ui.shareBtn} />
      </div>
    </section>
  );
}

function PurposeGrid({ data, picked, onPick }: { data: PurposeResp; picked: string | null; onPick: (d: string) => void }) {
  const { locale } = useLocale();
  const first = data.days[0];
  const lead = first ? (new Date(`${first.date}T12:00:00Z`).getUTCDay() + 6) % 7 : 0;
  const wd = Array.from({ length: 7 }, (_, i) =>
    new Date(2024, 0, 1 + i).toLocaleDateString(locale === "te" ? "te-IN" : locale === "hi" ? "hi-IN" : "en-IN", {
      weekday: "narrow",
    }),
  );
  return (
    <section className="rounded-hero border border-line bg-paper px-3 py-4 shadow-card" data-testid="calp-month">
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-ink-tertiary">
        {wd.map((w, i) => (
          <span key={i}>{w}</span>
        ))}
      </div>
      <div className="mt-1.5 grid grid-cols-7 gap-1">
        {Array.from({ length: lead }, (_, i) => (
          <span key={`x${i}`} />
        ))}
        {data.days.map((d) => (
          <button
            key={d.date}
            type="button"
            onClick={() => onPick(d.date)}
            className={cn(
              "relative flex aspect-square items-center justify-center rounded-xl text-sm tabular-nums transition",
              d.date === picked ? "bg-ink font-semibold text-paper" : PTONE[d.tone].cell,
              d.date === data.today && d.date !== picked ? "ring-2 ring-gold-accent" : "",
            )}
            data-testid={`calp-day-${d.date}`}
            data-tone={d.tone}
          >
            {Number(d.date.slice(8))}
            {d.stars_disagree ? <span className="absolute right-1 top-0.5 text-meta leading-none">½</span> : null}
          </button>
        ))}
      </div>
    </section>
  );
}

function PurposeDetail({ d, purpose, today }: { d: PurposeDay; purpose: PurposeId; today: string }) {
  const { t, locale } = useLocale();
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const has = (list: { eventDate: string; purposeType: string }[]) =>
      list.some((p) => p.eventDate === d.date && p.purposeType === purpose);
    setSaved(has(listSavedPlans()));
    let live = true;
    void syncSavedPlans().then((list) => {
      if (live && has(list)) setSaved(true);
    });
    return () => {
      live = false;
    };
  }, [d.date, purpose]);
  const checks = (["tithi", "vara", "nakshatra", "yoga", "karana", "tara", "chandra"] as const).filter(
    (k) => d.checks[k] !== null,
  );
  return (
    <div className="rounded-card border border-line bg-paper px-4 py-4 shadow-card" data-testid={`calp-detail-${d.date}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">
          {t(`calp.p.${purpose}`)} · {shortDate(d.date, locale)}
        </p>
        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", PTONE[d.tone].chip)}>
          {t(`calp.tone.${d.tone}`)}
        </span>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-ink-secondary" data-testid="calp-why">
        {t(`calp.why.${d.why}`)}
      </p>
      <p className="mt-2 text-meta font-semibold uppercase tracking-wide text-ink-tertiary">{t("calp.checks")}</p>
      <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
        {checks.map((k) => (
          <span
            key={k}
            className={cn(
              "rounded-full px-2 py-0.5",
              d.checks[k] ? "bg-cal-good-bg text-cal-good-ink" : "bg-canvas text-ink-tertiary line-through",
            )}
          >
            <span className="inline-flex items-center gap-1.5">
              <Dot tone={d.checks[k] ? "good" : "weak"} />
              {t(`calp.c.${k}`)}
            </span>
          </span>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-secondary">
        {d.window ? (
          <span>
            {t("calp.window")}: <b className="text-ink">{clock(d.window.start)}–{clock(d.window.end)}</b>
          </span>
        ) : null}
        {d.sunrise ? <span>{t("calp.sunrise")}: {clock(d.sunrise)}</span> : null}
      </div>
      {d.tone !== "caution" && d.date >= today ? (
        saved ? (
          <p className="mt-3 text-xs font-semibold text-cal-good-ink" data-testid="calp-saved">
            {t("calp.saved")}
          </p>
        ) : (
          <button
            type="button"
            onClick={() => {
              savePlan({
                purposeType: purpose,
                purposeLabel: t(`calp.p.${purpose}`),
                eventDate: d.date,
                cityLabel: "",
                windowStart: d.window?.start,
                windowEnd: d.window?.end,
                method: "purpose_calendar",
              });
              setSaved(true);
              toast.success(t("calp.saved"));
            }}
            className="mt-3 inline-flex min-h-11 items-center rounded-full border border-gold-accent/40 px-4 text-xs font-semibold text-gold-text"
            data-testid="calp-save"
          >
            {t("calp.save")}
          </button>
        )
      ) : null}
    </div>
  );
}

function YearList({ data }: { data: YearResp | null }) {
  const { t, locale } = useLocale();
  if (!data) {
    return (
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton h-24 w-full rounded-card" />
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-3" data-testid="cal-year">
      {data.months.map((m) => (
        <article key={m.month} className="rounded-card border border-line bg-paper p-4 shadow-card">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-serif text-base font-medium text-ink">{monthLabel(m.month, locale)}</h3>
            <span className="text-meta text-cal-good-ink font-semibold">
              {fill(t("cal.year.counts"), { good: m.supportive_days, rest: m.rest_days })}
            </span>
          </div>
          {m.sun_theme ? <p className="mt-1 text-sm text-ink-secondary">{t(`cal.theme.${m.sun_theme}`)}</p> : null}
          {m.best_dates.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {m.best_dates.slice(0, 4).map((b) => (
                <span key={`${b.date}-${b.area}`} className="rounded-full bg-gold-wash px-2.5 py-0.5 text-meta font-medium text-gold-text">
                  {shortDate(b.date, locale)} · {t(`cal.area.${b.area}`)}
                </span>
              ))}
            </div>
          ) : null}
        </article>
      ))}
    </div>
  );
}

export default function CalendarPage() {
  const { t, locale } = useLocale();
  const lang: Lang = locale === "te" || locale === "hi" ? locale : "en";
  const ui = UI[lang];
  const { userId, isPro } = useAppData();
  const { openPaywall } = usePaywall();

  const [view, setView] = useState<"month" | "year">("month");
  const [month, setMonth] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [data, setData] = useState<MonthResp | null>(null);
  const [todayMonthData, setTodayMonthData] = useState<MonthResp | null>(null);
  const [year, setYear] = useState<YearResp | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [intent, setIntent] = useState<IntentId>("all");
  const [purpose, setPurpose] = useState<PurposeId | null>(null);
  const [pdata, setPdata] = useState<PurposeResp | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const detailRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Deep links: /calendar?purpose=travel&date=2026-12-12&intent=money
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const p = q.get("purpose");
    const d = q.get("date");
    const it = q.get("intent");
    if (p && (PURPOSE_IDS as string[]).includes(p)) setPurpose(p as PurposeId);
    if (it && INTENTS.some((x) => x.id === it)) setIntent(it as IntentId);
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
      setMonth(d.slice(0, 7));
      setPicked(d);
    }
  }, []);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    setErr(null);
    const applyMonth = (r: MonthResp) => {
      if (!alive) return;
      setData(r);
      if (r.days.some((x) => x.date === r.today)) {
        setTodayMonthData(r);
      }
      setPicked((prev) => {
        if (prev && r.days.some((x) => x.date === prev)) return prev;
        return r.days.some((x) => x.date === r.today) ? r.today : r.days[0]?.date ?? null;
      });
    };
    const hit = cachedMonth(userId, isPro, month);
    if (hit) applyMonth(hit);
    else setData(null);
    fetchMonth(userId, isPro, month)
      .then((r) => {
        applyMonth(r);
        if (isPro && !cachedYear(userId, isPro)) void fetchYear(userId, isPro).catch(() => {});
      })
      .catch((e) => {
        if (alive && !hit) setErr((e as { code?: string }).code ?? "failed");
      });
    return () => {
      alive = false;
    };
  }, [month, isPro, locale, userId, attempt]);

  useEffect(() => {
    if (view !== "year") return;
    const hit = cachedYear(userId, isPro);
    if (hit) setYear(hit);
    else if (year) return;
    fetchYear(userId, isPro)
      .then(setYear)
      .catch(() => !hit && setErr("failed"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, isPro, userId, attempt]);

  useEffect(() => setYear(null), [isPro]);

  useEffect(() => {
    if (!purpose || !data || data.locked) {
      setPdata(null);
      return;
    }
    let alive = true;
    const m = data.month;
    const hit = cachedPurpose(userId, isPro, m, purpose);
    setPdata(hit);
    fetchPurpose(userId, isPro, m, purpose)
      .then((r) => alive && setPdata(r))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [purpose, data, isPro, userId]);

  const todayDay = useMemo(() => {
    const src = todayMonthData ?? data;
    if (!src) return null;
    return src.days.find((d) => d.date === src.today) ?? src.days[0] ?? null;
  }, [todayMonthData, data]);

  const pickedDay = useMemo(() => {
    if (!data || !picked) return null;
    return data.days.find((d) => d.date === picked) ?? null;
  }, [data, picked]);

  const pickedPurposeDay = useMemo(() => {
    if (!pdata || !picked) return null;
    return pdata.days.find((d) => d.date === picked) ?? null;
  }, [pdata, picked]);

  // Top 3 Golden Windows this month for the active intent (upcoming or whole month)
  const top3 = useMemo(() => {
    if (!data || data.locked || purpose) return [];
    const pool = data.days.filter((d) => d.date >= data.today && !d.chandrashtama);
    const list = (pool.length >= 3 ? pool : data.days.filter((d) => !d.chandrashtama))
      .map((d) => ({ day: d, score: intentScore(d, intent) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
    return list;
  }, [data, intent, purpose]);

  const weekdays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) =>
        new Date(2024, 0, 1 + i).toLocaleDateString(
          locale === "te" ? "te-IN" : locale === "hi" ? "hi-IN" : "en-IN",
          { weekday: "narrow" },
        ),
      ),
    [locale],
  );

  const jumpToToday = () => {
    const tDate = todayMonthData?.today ?? data?.today;
    if (!tDate) return;
    setMonth(tDate.slice(0, 7));
    setPicked(tDate);
    setPurpose(null);
  };

  const selectDate = (dateStr: string, scroll = false) => {
    setPicked(dateStr);
    if (scroll) {
      window.setTimeout(() => {
        detailRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 60);
    }
  };

  const firstDay = data?.days[0];
  const leadCols = firstDay ? (new Date(`${firstDay.date}T12:00:00Z`).getUTCDay() + 6) % 7 : 0;

  return (
    <div className="space-y-4 pb-6" data-testid="calendar-page">
      {/* Compact Header + Month/Year switch */}
      <div className="flex items-end justify-between gap-3 pt-1">
        <div>
          <p className="t-eyebrow">{ui.eyebrow}</p>
          <h1 className="t-h1 mt-0.5">{t("nav.calendar")}</h1>
        </div>
        <div className="inline-flex rounded-full border border-line bg-sunken p-0.5">
          {(["month", "year"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={cn(
                "min-h-9 rounded-full px-3.5 text-xs font-semibold transition",
                view === v ? "bg-paper text-ink shadow-card" : "text-ink-secondary hover:text-ink",
              )}
            >
              {v === "month" ? ui.monthTab : ui.yearTab}
            </button>
          ))}
        </div>
      </div>

      {data?.certainty ? <CertaintyLine certainty={data.certainty} /> : null}

      {/* Live "Right Now" Strip (Today merged directly into Calendar!) */}
      {view === "month" && todayDay ? (
        <RightNowStrip
          todayDay={todayDay}
          zone={data?.zone}
          nowMs={nowMs}
          lang={lang}
          isViewingToday={picked === todayDay.date && month === todayDay.date.slice(0, 7)}
          onJumpToday={jumpToToday}
        />
      ) : null}

      {err ? (
        <section className="rounded-card border border-line bg-paper p-5 text-center shadow-card">
          <p className="text-sm text-ink-secondary">{t("cal.error")}</p>
          <Button variant="secondary" className="mt-3" onClick={() => setAttempt((n) => n + 1)}>
            {t("common.retry")}
          </Button>
        </section>
      ) : view === "month" ? (
        !data ? (
          <MonthSkeleton />
        ) : (
          <>
            {/* "Best Day For..." Intent Finder */}
            <section className="space-y-2" aria-label={ui.intentHeading}>
              <div className="flex items-center justify-between">
                <p className="t-eyebrow">{ui.intentHeading}</p>
                {purpose ? (
                  <button
                    type="button"
                    onClick={() => setPurpose(null)}
                    className="text-xs font-semibold text-gold-text underline underline-offset-4"
                  >
                    {t("common.clear")}
                  </button>
                ) : null}
              </div>
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
                {INTENTS.map((item) => {
                  const active = !purpose && intent === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setPurpose(null);
                        setIntent(item.id);
                      }}
                      data-testid={`intent-${item.id}`}
                      className={cn(
                        "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition",
                        active
                          ? "border-gold-accent bg-gold-button text-white shadow-card"
                          : "border-line bg-paper text-ink-secondary hover:border-gold-accent/40 hover:text-ink",
                      )}
                    >
                      {item.label[lang]}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Top 3 Golden Windows This Month */}
            {top3.length > 0 ? (
              <section className="rounded-card border border-gold-accent/25 bg-paper p-3.5 shadow-card" data-testid="top3-windows">
                <div className="flex items-center gap-1.5">
                  <Sparkle size={15} weight="duotone" className="text-gold-text" aria-hidden />
                  <h2 className="text-xs font-semibold text-gold-text">{ui.top3Title}</h2>
                </div>
                <p className="mt-0.5 text-meta text-ink-tertiary">{ui.top3Sub}</p>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {top3.map(({ day, score }) => {
                    const selected = picked === day.date;
                    return (
                      <button
                        key={day.date}
                        type="button"
                        onClick={() => selectDate(day.date, true)}
                        className={cn(
                          "flex flex-col items-start rounded-xl border p-2.5 text-left transition",
                          selected
                            ? "border-gold-accent bg-gold-wash/70 shadow-card"
                            : "border-line bg-canvas/60 hover:border-gold-accent/40 hover:bg-paper",
                        )}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-ink">{shortDate(day.date, locale)}</span>
                          <span className="rounded-full bg-cal-good-bg px-2 py-0.5 text-meta font-semibold text-cal-good-ink tabular-nums">
                            {Math.round(score)}
                          </span>
                        </div>
                        {day.best ? (
                          <span className="mt-1 text-meta font-semibold tabular-nums text-gold-text">
                            {clock(day.best.start)}–{clock(day.best.end)}
                          </span>
                        ) : null}
                        <span className="mt-0.5 line-clamp-1 text-meta text-ink-secondary">
                          {calWhyLine(day, t, locale)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {/* Month Navigator + Grid */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setMonth((m) => shiftMonth(m, -1))}
                  aria-label={t("common.previous")}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-paper text-ink-secondary transition hover:border-gold-accent/40 hover:text-gold-text"
                >
                  <CaretLeft size={18} aria-hidden />
                </button>
                <h2 className="font-serif text-lg font-medium text-ink">{monthLabel(data.month, locale)}</h2>
                <button
                  type="button"
                  onClick={() => setMonth((m) => shiftMonth(m, 1))}
                  aria-label={t("common.next")}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-paper text-ink-secondary transition hover:border-gold-accent/40 hover:text-gold-text"
                >
                  <CaretRight size={18} aria-hidden />
                </button>
              </div>

              {data.locked ? (
                <section className="rounded-hero border border-line bg-paper p-5 text-center shadow-card">
                  <Lock size={22} className="mx-auto text-gold-text" aria-hidden />
                  <p className="mt-2 font-serif text-base text-ink">{t("cal.locked.title")}</p>
                  <p className="mt-1 text-sm text-ink-secondary">{t("cal.locked.body")}</p>
                  <Button variant="primary" className="mt-4 w-full" onClick={() => openPaywall("calendar")}>
                    {t("cal.locked.cta")}
                  </Button>
                </section>
              ) : purpose && pdata ? (
                <PurposeGrid data={pdata} picked={picked} onPick={(d) => selectDate(d, true)} />
              ) : (
                <section className="rounded-hero border border-line bg-paper px-3 py-4 shadow-card" data-testid="cal-month">
                  <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-ink-tertiary">
                    {weekdays.map((w, i) => (
                      <span key={i}>{w}</span>
                    ))}
                  </div>
                  <div className="mt-1.5 grid grid-cols-7 gap-1">
                    {Array.from({ length: leadCols }, (_, i) => (
                      <span key={`lead-${i}`} />
                    ))}
                    {data.days.map((d) => {
                      const toneKey = cellToneForIntent(d, intent);
                      const isPicked = d.date === picked;
                      const isToday = d.date === data.today;
                      const sacred = isSacredDay(d);
                      return (
                        <button
                          key={d.date}
                          type="button"
                          onClick={() => selectDate(d.date)}
                          data-testid={`cal-day-${d.date}`}
                          data-tone={toneKey}
                          className={cn(
                            "relative flex aspect-square flex-col items-center justify-center rounded-xl text-sm tabular-nums transition",
                            isPicked ? "bg-ink font-semibold text-paper shadow-card" : TONE_STYLE[toneKey].cell,
                            isToday && !isPicked ? "ring-2 ring-gold-accent" : "",
                          )}
                        >
                          <span>{Number(d.date.slice(8))}</span>
                          {sacred || d.chandrashtama ? (
                            <span
                              aria-hidden
                              className={cn(
                                "mt-0.5 h-1 w-1 rounded-full",
                                isPicked
                                  ? "bg-paper"
                                  : d.chandrashtama
                                    ? "bg-cal-caution-dot"
                                    : "bg-cal-sacred-dot",
                              )}
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                  {/* Compact legend */}
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-line pt-2.5 text-meta text-ink-tertiary">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-cal-good-dot" />
                      {t("cal.tone.supportive")}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-cal-gold-dot" />
                      {t("cal.tone.mixed")}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-cal-sacred-dot" />
                      {t("cal.tone.rest")}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-cal-caution-dot" />
                      {ui.chandrashtama.split("·")[0].trim()}
                    </span>
                  </div>
                </section>
              )}
            </section>

            {/* Inline Personal Day Brief (updates smoothly on any date tap!) */}
            <div ref={detailRef}>
              {purpose && pdata && pickedPurposeDay ? (
                <PurposeDetail d={pickedPurposeDay} purpose={purpose} today={pdata.today} />
              ) : pickedDay && !data.locked ? (
                <DayBriefCard
                  d={pickedDay}
                  intent={intent}
                  today={data.today}
                  zone={data.zone}
                  nowMs={nowMs}
                  lang={lang}
                />
              ) : null}
            </div>
          </>
        )
      ) : !isPro ? (
        <section className="rounded-hero border border-line bg-paper p-5 text-center shadow-card">
          <Lock size={22} className="mx-auto text-gold-text" aria-hidden />
          <p className="mt-2 text-sm text-ink-secondary">{t("cal.yearLocked")}</p>
          <Button variant="primary" className="mt-4 w-full" onClick={() => openPaywall("calendar")}>
            {t("cal.locked.cta")}
          </Button>
        </section>
      ) : (
        <YearList data={year} />
      )}

      {data?.approximate ? <p className="mt-2 text-center text-meta text-ink-tertiary">{t("cal.approx")}</p> : null}
      <Link
        href="/timing"
        className="mt-2 block text-center text-sm font-semibold text-gold-text underline-offset-4 hover:underline"
      >
        {t("cal.findDate")} →
      </Link>
    </div>
  );
}

function MonthSkeleton() {
  return (
    <div className="space-y-3" data-testid="cal-skeleton" aria-busy="true">
      <div className="skeleton h-40 w-full rounded-hero" />
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: 35 }, (_, i) => (
          <span key={i} className="skeleton aspect-square rounded-xl" />
        ))}
      </div>
      <div className="skeleton h-36 w-full rounded-card" />
    </div>
  );
}
