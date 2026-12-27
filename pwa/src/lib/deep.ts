import type { StoryChart, StoryLocale } from "./story";

export type DeepCategory = "self" | "work" | "money" | "relationships" | "family" | "children" | "learning" | "travel";
export type DeepCard = {
  id: string; category: DeepCategory; screen: "you" | "past" | "future" | "calendar"; depth: "lead" | "full" | "brief";
  horizon: "past" | "month" | "year" | "chapter" | "calendar" | "";
  title: string; body: string[]; advice: string; remedy: string; when: string; start: string; end: string;
};
export type DeepView = {
  version: "deep1"; locale: StoryLocale; now: string; exact: boolean; dates: "month" | "year" | "stage";
  you: DeepCard[]; past: DeepCard[]; future: DeepCard[]; calendar: DeepCard[]; chart?: StoryChart;
};

export function deepOf(deep: DeepView | undefined, locale: string): DeepView | undefined {
  if (!deep || deep.version !== "deep1" || deep.locale !== locale) return;
  if (!deep.you?.length || !deep.past?.length || !deep.future?.length) return;
  return deep;
}

const LENS: Record<string, DeepCategory> = {
  career: "work", work: "work", money: "money", wealth: "money", relationship: "relationships", relationships: "relationships",
  children: "children", family: "family", home: "family", self: "self", learning: "learning", travel: "travel",
};
/** The You card a notification lens points at. */
export function deepLensCard(deep: DeepView, lens: string | null | undefined): DeepCard | undefined {
  const cat = lens ? LENS[lens] : undefined;
  return cat ? deep.you.find((c) => c.category === cat) : undefined;
}
/** The Future section a notification period points at. */
export function deepPeriodHorizon(deep: DeepView, period: string | null | undefined): "month" | "year" | "chapter" | undefined {
  const has = (h: string) => deep.future.some((c) => c.horizon === h);
  if (period === "current") return has("month") ? "month" : has("year") ? "year" : undefined;
  if (period === "next") return has("year") ? "year" : has("chapter") ? "chapter" : undefined;
  if (period && /^\d{4}-\d{2}/.test(period)) {
    const hit = deep.future.find((c) => c.start && c.start <= period.slice(0, 10) && period.slice(0, 10) < c.end);
    if (hit && (hit.horizon === "month" || hit.horizon === "year" || hit.horizon === "chapter")) return hit.horizon;
  }
  return undefined;
}

type Copy = {
  label: string; current: string; next: string; pastLead: string; month: string; year: string; chapter: string; calendar: string;
  advice: string; remedy: string; broad: string; cat: Record<DeepCategory, string>;
};
export const DEEP_COPY: Record<StoryLocale, Copy> = {
  en: {
    label: "Reading version", current: "Current", next: "New",
    pastLead: "How each stretch of your life may have felt. These are traditional readings, not a record of events.",
    month: "The coming month", year: "The coming year", chapter: "The years ahead", calendar: "Good times to act",
    advice: "What you can do", remedy: "A simple practice", broad: "Without an exact birth time, these dates are approximate.",
    cat: { self: "You", work: "Work", money: "Money", relationships: "Relationships", family: "Family and home", children: "Children", learning: "Learning", travel: "Travel" },
  },
  te: {
    label: "ఏ వెర్షన్ చూడాలి", current: "ఇప్పటిది", next: "కొత్తది",
    pastLead: "మీ జీవితంలో ఒక్కో దశ ఎలా అనిపించి ఉండొచ్చో ఇక్కడ ఉంది. ఇవి సంప్రదాయం ప్రకారం చెప్పేవి, జరిగిన సంగతుల జాబితా కాదు.",
    month: "రాబోయే నెల", year: "రాబోయే ఏడాది", chapter: "ముందున్న ఏళ్లు", calendar: "పనులు మొదలుపెట్టడానికి మంచి టైమ్",
    advice: "మీరు చేయగలిగింది", remedy: "ఒక చిన్న ఆచారం", broad: "పుట్టిన టైమ్ సరిగ్గా తెలియదు కాబట్టి ఈ తేదీలు సుమారుగా ఉంటాయి.",
    cat: { self: "మీరు", work: "పని", money: "డబ్బు", relationships: "బంధాలు", family: "ఇల్లు, కుటుంబం", children: "పిల్లలు", learning: "చదువు", travel: "ప్రయాణాలు" },
  },
  hi: {
    label: "कौन सा संस्करण देखें", current: "मौजूदा", next: "नया",
    pastLead: "आपकी ज़िंदगी का हर दौर कैसा लगा होगा। ये पारंपरिक बातें हैं, घटनाओं का रिकॉर्ड नहीं।",
    month: "आने वाला महीना", year: "आने वाला साल", chapter: "आगे के साल", calendar: "काम शुरू करने का अच्छा समय",
    advice: "आप क्या कर सकते हैं", remedy: "एक छोटा सा उपाय", broad: "जन्म का सही समय न होने से ये तारीखें अंदाज़न हैं।",
    cat: { self: "आप", work: "काम", money: "पैसा", relationships: "रिश्ते", family: "घर और परिवार", children: "बच्चे", learning: "पढ़ाई", travel: "यात्रा" },
  },
};
