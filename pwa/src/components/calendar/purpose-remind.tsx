"use client";

import { useEffect, useState } from "react";
import { useAppData } from "@/context/app-data-context";
import { deviceActive,enablePush,pushDeviceStatus,updatePushSettings } from "@/lib/web-push";
import { useLocale } from "@/context/locale-context";
import { toast } from "@/components/ui/providers";
import { setPurposeRemind, type PurposeId } from "@/lib/cal-cache";

const T = {
  en: { err: "Could not save. Please try again.", savedOn: "Watch saved. Quiet hours apply.", savedOff: "Reminders stopped.", on: "Remind me of good days", off: "Stop reminders", note: "A shortlist from the almanac and your star, not a full ceremony muhurta. For a wedding or griha pravesh, confirm with a priest." },
  te: { err: "సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి.", savedOn: "గుర్తు ఎంపిక సేవ్ అయింది. నిశ్శబ్ద సమయం వర్తిస్తుంది.", savedOff: "రిమైండర్లు ఆపివేయబడ్డాయి.", on: "మంచి రోజులు గుర్తు చేయండి", off: "గుర్తు చేయడం ఆపండి", note: "ఇది పంచాంగం, మీ నక్షత్రం ఆధారంగా చేసిన చిన్న జాబితా మాత్రమే, పూర్తి ముహూర్తం కాదు. పెళ్లి, గృహప్రవేశం లాంటి వాటికి పురోహితులతో ఒకసారి చూపించుకోండి." },
  hi: { err: "सेव नहीं हुआ। फिर से कोशिश करें।", savedOn: "रिमाइंडर चुना गया। शांत घंटे लागू हैं।", savedOff: "याद दिलाना बंद हो गया।", on: "अच्छे दिनों की याद दिलाएं", off: "याद दिलाना बंद करें", note: "यह पंचांग और आपके नक्षत्र से बनी छोटी सूची है, पूरा मुहूर्त नहीं। विवाह या गृह प्रवेश के लिए पुरोहित से पुष्टि करें।" },
} as const;

/** Audit B5: explicit, removable reminder for one purpose. Browsing the calendar never sets one. */
export function PurposeRemind({ month, purpose, watched }: { month: string; purpose: PurposeId; watched?: boolean }) {
  const { locale } = useLocale();
  const c = T[(locale === "te" || locale === "hi" ? locale : "en") as keyof typeof T];
  const {userId,profileTimezone}=useAppData();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  // Audit P1 #140: the saved state comes from the server; localStorage is only a fallback when the server did not say.
  useEffect(() => { setOn(watched===true); }, [purpose,watched,userId]);
  const toggle = async () => {
    if (busy||!userId) return;
    setBusy(true);
    try {
      if(!on){
        await enablePush(locale,profileTimezone,{purpose:"events",userId});
        await updatePushSettings({prefs:{purpose:true}});
        const verified=await pushDeviceStatus();
        if(!deviceActive(verified)||!verified.prefs.purpose)throw new Error("unverified");
      }
      await setPurposeRemind(month, purpose, !on);
      setOn(!on);
      setErr(false);
      toast.success(on ? c.savedOff : c.savedOn);
    } catch { setErr(true); toast.error(c.err); /* Audit P1 #141: a failed save is shown, never silent */ } finally { setBusy(false); }
  };
  return (
    <div className="space-y-2" data-testid="calp-remind">
      <p className="text-center text-xs leading-relaxed text-ink-tertiary" data-testid="calp-shortlist-note">{c.note}</p>
      <button type="button" onClick={() => void toggle()} aria-pressed={on} aria-busy={busy} disabled={busy||!userId}
        className="mx-auto block min-h-10 rounded-full border border-line px-4 text-small font-semibold text-ink-secondary">
        {on ? c.off : c.on}
      </button>
      {err ? <p role="alert" className="text-center text-xs font-semibold text-rose-700" data-testid="calp-remind-error">{c.err}</p> : null}
    </div>
  );
}
