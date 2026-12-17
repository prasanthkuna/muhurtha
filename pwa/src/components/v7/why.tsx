"use client";

import { useLocale } from "@/context/locale-context";

/** MUH-16 v7 copy (owner-only screens). Telugu has no English words; Hindi falls back to plain Hindi. */
const COPY = {
  en: {
    whyTitle: "Why this is you", sides: "Three sides of you", outer: "Outside", inner: "Inside", core: "At your core",
    misread: "What people may miss", forces: "What drives you", gift: "Your gift", trap: "When it gets in your way", fix: "Try",
    topics: "Your life, area by area", more: "More areas", lucky: "Your lucky things", days: "Days", colours: "Colours", numbers: "Numbers",
    chapter: "Your chapter right now", openLife: "Open the life map", eyebrow: "Your birth chart",
    moves: "What this chapter moves", today: "Today", todayDo: "Do", todayAvoid: "Skip", period: "For this stretch of life", tomorrow: "Tomorrow",
    bondTitle: "How you love", needs: "What you need", click: "What clicks", rub: "Where tension can arise", elders: "For the elders", eldersNote: "Add a partner to see how you two match, in plain words.",
    month: "This month", legend: "What each day is good for", addPartner: "Add a partner",
    seeAll: "See all", showLess: "Show less", bestTime: "Best time", slowTime: "Go slow", thisWeek: "This week", luckyDay: "Your lucky day",
    age: "Age", monthsLeft: "{n} months left", helps: "What helps", helped: "What helped", pinches: "What pinches", pinched: "What pinched",
    tryThis: "Try this", taught: "What it taught you", touches: "What this stretch touches", nextCh: "Next chapter", now: "Now", openCh: "Open this chapter",
    lifeTitle: "Your life map", lifeEyebrow: "Chapter by chapter", early: "Early years", later: "Later years", lifeBack: "Life map", chaptersN: "{n} chapters",
    past: "Before", future: "Coming up", story: "The story", moonSign: "Your sign",
  },
  te: {
    whyTitle: "ఇది మీరే ఎందుకంటే", sides: "మీలో మూడు వైపులు", outer: "బయటికి", inner: "లోపల", core: "అసలు మీరు",
    misread: "జనం మిమ్మల్ని తప్పుగా అర్థం చేసుకునేది", forces: "మిమ్మల్ని నడిపించేవి", gift: "మీ బలం", trap: "మీ బలహీనత", fix: "ఇలా చేయండి",
    topics: "మీ జీవితం, ఒక్కో భాగం", more: "ఇంకొన్ని భాగాలు", lucky: "మీకు కలిసొచ్చేవి", days: "రోజులు", colours: "రంగులు", numbers: "అంకెలు",
    chapter: "ఇప్పుడు మీ జీవితంలో ఈ దశ", openLife: "జీవిత పటం చూడండి", eyebrow: "మీ జన్మ జాతకం",
    moves: "ఈ దశలో కదిలేవి", today: "ఈరోజు", todayDo: "చేయండి", todayAvoid: "వద్దు", period: "ఈ సమయానికి ఒక పని", tomorrow: "రేపు",
    bondTitle: "మీరు ప్రేమించే తీరు", needs: "మీకు కావాల్సింది", click: "కలిసొచ్చేవి", rub: "అపార్థం ఎక్కడ రావచ్చు", elders: "పెద్దల కోసం", eldersNote: "మీ జోడీని కలిపితే, మీ ఇద్దరూ ఎలా కలుస్తారో తేలిక మాటల్లో చూపిస్తాం.",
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

export const v7Tile = "rounded-[1.25rem] border border-line bg-paper shadow-card px-4 py-4";
export function useV7Label() {
  const { locale } = useLocale();
  return locale === "en" ? "text-xs font-semibold uppercase tracking-[0.12em] text-gold-text" : "text-small font-semibold text-gold-text";
}
