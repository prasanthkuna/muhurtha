"use client";

import { createContext, useContext, useState } from "react";
import { useLocale } from "@/context/locale-context";

/** MUH-16 v7 copy (owner-only screens). Telugu has no English words; Hindi falls back to plain Hindi. */
const COPY = {
  en: {
    why: "Why?", whyTitle: "Why this is you", close: "Close", sides: "Three sides of you", outer: "Outside", inner: "Inside", core: "At your core",
    misread: "People get you wrong", forces: "What drives you", gift: "Your gift", trap: "Your trap", fix: "Try",
    topics: "Your life, area by area", more: "More areas", lucky: "Your lucky things", days: "Days", colours: "Colours", numbers: "Numbers",
    chapter: "Your chapter right now", openLife: "Open the life map", eyebrow: "Your decode",
    moves: "What this chapter moves", today: "Today", todayDo: "Do", todayAvoid: "Skip", period: "For this stretch of life", tomorrow: "Tomorrow",
    bondTitle: "How you love", needs: "What you need", click: "What clicks", rub: "Where it rubs", elders: "For the elders", eldersNote: "Add a partner to see how you two match, in plain words.",
    month: "This month", legend: "What each day is good for", addPartner: "Add a partner",
    seeAll: "See all", showLess: "Show less", bestTime: "Best time", slowTime: "Go slow", thisWeek: "This week", luckyDay: "Your lucky day",
    age: "Age", monthsLeft: "{n} months left", helps: "What helps", helped: "What helped", pinches: "What pinches", pinched: "What pinched",
    tryThis: "Try this", taught: "What it taught you", touches: "What this stretch touches", nextCh: "Next chapter", now: "Now", openCh: "Open this chapter",
    lifeTitle: "Your life map", lifeEyebrow: "Chapter by chapter", early: "Early years", later: "Later years", lifeBack: "Life map", chaptersN: "{n} chapters",
    past: "Before", future: "Coming up", story: "The story", moonSign: "Your sign",
  },
  te: {
    why: "ఎందుకు?", whyTitle: "ఇది మీరే ఎందుకంటే", close: "మూసేయండి", sides: "మీలో మూడు వైపులు", outer: "బయటికి", inner: "లోపల", core: "అసలు మీరు",
    misread: "జనం మిమ్మల్ని తప్పుగా అర్థం చేసుకునేది", forces: "మిమ్మల్ని నడిపించేవి", gift: "మీ బలం", trap: "మీ బలహీనత", fix: "ఇలా చేయండి",
    topics: "మీ జీవితం, ఒక్కో భాగం", more: "ఇంకొన్ని భాగాలు", lucky: "మీకు కలిసొచ్చేవి", days: "రోజులు", colours: "రంగులు", numbers: "అంకెలు",
    chapter: "ఇప్పుడు మీ జీవితంలో ఈ దశ", openLife: "జీవిత పటం చూడండి", eyebrow: "మీరు ఇలా",
    moves: "ఈ దశలో కదిలేవి", today: "ఈరోజు", todayDo: "చేయండి", todayAvoid: "వద్దు", period: "ఈ సమయానికి ఒక పని", tomorrow: "రేపు",
    bondTitle: "మీరు ప్రేమించే తీరు", needs: "మీకు కావాల్సింది", click: "కలిసొచ్చేవి", rub: "గొడవ ఎక్కడ", elders: "పెద్దల కోసం", eldersNote: "మీ జోడీని కలిపితే, మీ ఇద్దరూ ఎలా కలుస్తారో తేలిక మాటల్లో చూపిస్తాం.",
    month: "ఈ నెల", legend: "ఏ రోజు దేనికి మంచిది", addPartner: "జోడీని కలపండి",
    seeAll: "అన్నీ చూడండి", showLess: "తక్కువ చూపించండి", bestTime: "మంచి టైమ్", slowTime: "నెమ్మదిగా ఉండండి", thisWeek: "ఈ వారం", luckyDay: "మీకు కలిసొచ్చే రోజు",
    age: "వయసు", monthsLeft: "ఇంకా {n} నెలలు", helps: "ఏం కలిసొస్తుంది", helped: "ఏం కలిసొచ్చింది", pinches: "ఏం ఇబ్బంది పెడుతుంది", pinched: "ఏం ఇబ్బంది పెట్టింది",
    tryThis: "ఇది చేసి చూడండి", taught: "ఈ దశ నేర్పింది", touches: "ఈ దశ తాకే విషయాలు", nextCh: "తర్వాతి దశ", now: "ఇప్పుడు", openCh: "ఈ దశ చూడండి",
    lifeTitle: "మీ జీవిత పటం", lifeEyebrow: "దశల వారీగా", early: "చిన్నప్పటి రోజులు", later: "తర్వాతి రోజులు", lifeBack: "జీవిత పటం", chaptersN: "{n} దశలు",
    past: "ఇంతకుముందు", future: "రాబోయేవి", story: "ఈ దశ కథ", moonSign: "మీ రాశి",
  },
} as const;
export type V7Key = keyof typeof COPY.en;
export function useV7Copy() {
  const { locale } = useLocale();
  const d = (locale === "te" ? COPY.te : COPY.en) as Record<V7Key, string>;
  const hiDoSkip: Partial<Record<V7Key, string>> = locale === "hi" ? { todayDo: "करें", todayAvoid: "न करें" } : {};
  return (k: V7Key) => hiDoSkip[k] ?? d[k];
}

const Ctx = createContext<(lines: string[] | undefined) => void>(() => {});
export const useWhy = () => useContext(Ctx);

/** Provides the "why" bottom sheet: plain chart reasons behind any line, on tap. */
export function WhyProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<string[] | null>(null);
  const c = useV7Copy();
  return (
    <Ctx.Provider value={(l) => setLines(l && l.length ? l : null)}>
      {children}
      {lines ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30" onClick={() => setLines(null)} data-testid="v7-why-sheet">
          <div className="w-full max-w-md rounded-t-3xl bg-paper px-5 pb-8 pt-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
            <p className="font-serif text-lg text-ink">{c("whyTitle")}</p>
            <ul className="mt-3 space-y-2">
              {lines.map((l, i) => (
                <li key={i} className="flex gap-2 text-[15px] leading-relaxed text-ink-secondary"><span className="text-gold-text">•</span><span>{l}</span></li>
              ))}
            </ul>
            <button type="button" onClick={() => setLines(null)} className="mt-5 min-h-11 w-full rounded-full border border-line text-sm font-semibold text-ink">{c("close")}</button>
          </div>
        </div>
      ) : null}
    </Ctx.Provider>
  );
}

/** Small "Why?" chip; renders nothing when there is no reason to show. */
export function WhyChip({ why }: { why?: string[] }) {
  const open = useWhy();
  const c = useV7Copy();
  if (!why?.length) return null;
  return (
    <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); open(why); }} className="ml-1 inline-flex min-h-7 items-center rounded-full border border-gold-accent/40 px-2 text-[12px] font-semibold text-gold-text" data-testid="v7-why">
      {c("why")}
    </button>
  );
}

/** Distinct why lines from several items, for one Why per card. */
export const whyOf = (...xs: ({ why?: string[] } | undefined)[]) => [...new Set(xs.flatMap((x) => x?.why ?? []))].slice(0, 4);
export const v7Tile = "rounded-2xl border border-line bg-paper px-4 py-4";
export function useV7Label() {
  const { locale } = useLocale();
  return locale === "en" ? "text-xs font-semibold uppercase tracking-[0.12em] text-gold-text" : "text-[13px] font-semibold text-gold-text";
}
