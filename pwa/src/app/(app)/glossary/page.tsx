"use client";

import { useMemo, useState } from "react";
import { useLocale } from "@/context/locale-context";

const TERMS: { en: string; te: string; hi: string; say: { en: string; te: string; hi: string } }[] = [
  { en: "Mahadasha", te: "మహాదశ", hi: "महादशा", say: { en: "The planet whose years are running your life.", te: "ఏ గ్రహం ఏళ్లు మీ జీవితాన్ని నడుపుతున్నాయో అది.", hi: "जिस ग्रह के साल आपकी ज़िंदगी चला रहे हैं।" } },
  { en: "Antardasha", te: "అంతర్దశ", hi: "अंतर्दशा", say: { en: "The planet handling the day to day inside those years.", te: "ఆ ఏళ్లలో రోజువారీ పని చూసే గ్రహం.", hi: "उन सालों के अंदर रोज़ का काम संभालने वाला ग्रह।" } },
  { en: "Sade Sati", te: "ఏలినాటి శని", hi: "साढ़ेसाती", say: { en: "Shani's seven-and-a-half-year test over your Moon sign.", te: "మీ రాశి మీద శని యొక్క ఏడున్నర ఏళ్ల పరీక్ష.", hi: "आपकी राशि पर शनि की साढ़े सात साल की परीक्षा।" } },
  { en: "Lagna", te: "లగ్నం", hi: "लग्न", say: { en: "The rising sign: how the world first sees you.", te: "ఉదయ రాశి: లోకం మిమ్మల్ని మొదట ఎలా చూస్తుందో.", hi: "उदय राशि: दुनिया आपको पहले कैसे देखती है।" } },
  { en: "Chandrashtama", te: "చంద్రాష్టమ", hi: "चंद्राष्टम", say: { en: "Your low days each month. Rest, don't start.", te: "నెలకు మీ తక్కువ రోజులు. విశ్రాంతి, కొత్తది వద్దు.", hi: "हर महीने के आपके कमज़ोर दिन। आराम, नया नहीं।" } },
  { en: "Rahu Kalam", te: "రాహు కాలం", hi: "राहु काल", say: { en: "The part of the day to avoid for a new start.", te: "కొత్త పని మొదలుపెట్టకూడని రోజులోని భాగం.", hi: "दिन का वह हिस्सा जिसमें नया काम न शुरू करें।" } },
  { en: "Kuja dosha", te: "కుజ దోషం", hi: "मंगल दोष", say: { en: "A marriage check. It counts only when the partner's chart doesn't balance it.", te: "పెళ్లి పరిశీలన. అవతలి జాతకం సరిచేస్తే ఇది లెక్క కాదు.", hi: "विवाह की जाँच। दूसरे की कुंडली संतुलित करे तो यह नहीं गिना जाता।" } },
];

export default function GlossaryPage() {
  const { locale, t } = useLocale();
  const [q, setQ] = useState("");
  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    return TERMS.filter((term) => !n || `${term.en} ${term.te} ${term.hi}`.toLowerCase().includes(n));
  }, [q]);
  const title = (term: (typeof TERMS)[number]) => (locale === "te" ? term.te : locale === "hi" ? term.hi : term.en);
  const say = (term: (typeof TERMS)[number]) => (locale === "te" ? term.say.te : locale === "hi" ? term.say.hi : term.say.en);
  return (
    <div className="space-y-4" data-testid="glossary-loaded">
      <h1 className="font-serif text-2xl text-ink">{t("fc.glossary")}</h1>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="min-h-11 w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
        placeholder={t("fc.glossary")}
        aria-label={t("fc.glossary")}
      />
      <ul className="space-y-2">
        {rows.map((term) => (
          <li key={term.en} className="rounded-[1.25rem] border border-line bg-paper shadow-card p-4">
            <p className="font-medium text-ink">{title(term)}</p>
            <p className="mt-1 text-sm leading-relaxed text-ink-secondary">{say(term)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
