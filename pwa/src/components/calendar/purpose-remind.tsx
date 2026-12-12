"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/context/locale-context";
import { setPurposeRemind, type PurposeId } from "@/lib/cal-cache";

const T = {
  en: { on: "Remind me of good days", off: "Stop reminders", note: "A shortlist from the almanac and your star, not a full ceremony muhurta. For a wedding or griha pravesh, confirm with a priest." },
  te: { on: "మంచి రోజులు గుర్తు చేయండి", off: "గుర్తు చేయడం ఆపండి", note: "ఇది పంచాంగం, మీ నక్షత్రం ఆధారంగా చేసిన చిన్న జాబితా మాత్రమే, పూర్తి ముహూర్తం కాదు. పెళ్లి, గృహప్రవేశం లాంటి వాటికి పురోహితులతో ఒకసారి చూపించుకోండి." },
  hi: { on: "अच्छे दिनों की याद दिलाएं", off: "याद दिलाना बंद करें", note: "यह पंचांग और आपके नक्षत्र से बनी छोटी सूची है, पूरा मुहूर्त नहीं। विवाह या गृह प्रवेश के लिए पुरोहित से पुष्टि करें।" },
} as const;

/** Audit B5: explicit, removable reminder for one purpose. Browsing the calendar never sets one. */
export function PurposeRemind({ month, purpose }: { month: string; purpose: PurposeId }) {
  const { locale } = useLocale();
  const c = T[(locale === "te" || locale === "hi" ? locale : "en") as keyof typeof T];
  const k = "muh.remind." + purpose;
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { try { setOn(localStorage.getItem(k) === "1"); } catch { /* private mode */ } }, [k]);
  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await setPurposeRemind(month, purpose, !on);
      try { localStorage.setItem(k, on ? "0" : "1"); } catch { /* ignore */ }
      setOn(!on);
    } catch { /* keep state */ } finally { setBusy(false); }
  };
  return (
    <div className="space-y-2" data-testid="calp-remind">
      <p className="text-center text-[11px] leading-relaxed text-ink-tertiary" data-testid="calp-shortlist-note">{c.note}</p>
      <button type="button" onClick={() => void toggle()} aria-pressed={on} aria-busy={busy}
        className="mx-auto block min-h-10 rounded-full border border-line px-4 text-[13px] font-semibold text-ink-secondary">
        {on ? c.off : c.on}
      </button>
    </div>
  );
}
