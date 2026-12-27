"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { StarTeaser } from "@/components/welcome/star-teaser";
import { useLocale } from "@/context/locale-context";
import { signInWithGoogle } from "@/lib/auth/google";
import { resolveInitialAppPath } from "@/lib/auth/routing";
import { LOCALE_STORAGE_KEY } from "@/lib/locale";
import { logProduct } from "@/lib/product-events";
import { createClient } from "@/lib/supabase/client";
import { cardCTA, CARD_NOTES, type CardPayload } from "@/lib/share/card-types";
import { recipientDestination, sharedEventIcs } from "@/lib/share/recipient";
import { formatDisplayDate } from "@/lib/format-date";
import { downloadIcsFile, fmtRange } from "@/lib/calendar-ics";
import { whatsappHref } from "@/lib/share/share-client";

const LABELS = {
  en: { preview: "See your own first result before signing in.", own: "Your reading is based on your details, never the sender's.", add: "Add to my calendar", ownCalendar: "Check with my own chart and city", event: "Shared event", dateOnly: "No confirmed time was shared.", eventNote: "This is the shared date and time, not a new recommendation for you.", signIn: "Sign in to save your reading", forward: "Forward this card", forwarded: "A reading from Muhūrta", error: "Couldn't continue. Please try again.", email: "Use email instead", approx: "This reading is approximate.", text: "Read the card text", matchNote: "A traditional compatibility check, not a marriage decision." },
  te: { preview: "సైన్ ఇన్ చేయకుండానే మీ తొలి ఫలితం చూడండి.", own: "మీ వివరాలతో మీ రీడింగ్ వస్తుంది. షేర్ చేసిన వారి వివరాలతో కాదు.", add: "నా క్యాలెండర్‌లో జోడించు", ownCalendar: "నా జాతకం, నా ఊరితో చెక్ చేయండి", event: "షేర్ చేసిన కార్యక్రమం", dateOnly: "ఖచ్చితమైన సమయం షేర్ చేయలేదు.", eventNote: "ఇది షేర్ చేసిన తేదీ, సమయం మాత్రమే. మీకు కొత్తగా నిర్ణయించిన ముహూర్తం కాదు.", signIn: "మీ రీడింగ్ సేవ్ చేసుకోవడానికి సైన్ ఇన్ చేయండి", forward: "ఈ కార్డ్ పంపండి", forwarded: "ముహూర్త నుండి ఒక రీడింగ్", error: "ఇప్పుడవ్వలేదు. మళ్లీ ప్రయత్నించండి.", email: "ఇమెయిల్‌తో సైన్ ఇన్", approx: "ఇది అంచనా మాత్రమే.", text: "కార్డ్‌లోని విషయాన్ని చదవండి", matchNote: "ఇది సంప్రదాయ జ్యోతిష్య పరిశీలన మాత్రమే. వివాహానికి నిర్ణయం కాదు." },
  hi: { preview: "साइन इन से पहले अपना पहला परिणाम देखें।", own: "आपकी रीडिंग आपके विवरण से बनेगी, भेजने वाले के विवरण से नहीं।", add: "मेरे कैलेंडर में जोड़ें", ownCalendar: "मेरी कुंडली और शहर से जाँचें", event: "साझा कार्यक्रम", dateOnly: "पक्का समय साझा नहीं किया गया।", eventNote: "यह साझा तारीख और समय है, आपके लिए नया मुहूर्त नहीं।", signIn: "अपनी रीडिंग सेव करने के लिए साइन इन करें", forward: "यह कार्ड आगे भेजें", forwarded: "मुहूर्त से एक रीडिंग", error: "आगे नहीं बढ़ सके। फिर कोशिश करें।", email: "ईमेल से साइन इन", approx: "यह रीडिंग अनुमानित है।", text: "कार्ड का पाठ पढ़ें", matchNote: "पारंपरिक मिलान है, विवाह का फैसला नहीं।" },
} as const;

export function SharedImage({ card, id, alt }: { card: CardPayload; id: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  const content = (
    <div className="space-y-2 break-words text-sm text-ink-secondary">
      <h2 className="t-h2 text-ink">{card.data.title}</h2>
      {card.data.value && <p className="font-semibold">{card.data.value}</p>}
      {card.data.subtitle && <p>{card.data.subtitle}</p>}
      {card.data.body && <p>{card.data.body}</p>}
      {card.data.transition && <><h3 className="t-h3">{card.data.transition.title}</h3>{card.data.transition.period && <p>{card.data.transition.period}</p>}{card.data.transition.body && <p>{card.data.transition.body}</p>}</>}
      {card.data.approximate && <p>{LABELS[card.locale].approx}</p>}
      <p>{CARD_NOTES[card.locale].interpretation}</p>
    </div>
  );
  if (failed) return <article className="mt-4 rounded-2xl border border-line bg-paper p-5">{content}</article>;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/card/${id}?size=feed`} width={1080} height={1350} alt={`${alt}: ${card.data.title}`} onError={() => setFailed(true)} className="mt-4 h-auto w-full rounded-2xl border border-gold-accent/30 shadow-card" />
      <details className="mt-2 rounded-xl border border-line bg-paper px-3 py-2">
        <summary className="cursor-pointer text-xs font-medium text-ink-secondary">{LABELS[card.locale].text}</summary>
        <div className="pt-2">{content}</div>
      </details>
    </>
  );
}

export function ShareLanding({ id, card, shareUrl }: { id: string; card: CardPayload; shareUrl: string }) {
  const router = useRouter();
  const { t, locale, previewLocale } = useLocale();
  const [session, setSession] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const logged = useRef(false);
  const destination = recipientDestination(card, id);
  const { source, src, ownUrl, matchUrl } = destination;
  const c = LABELS[locale];
  const label = cardCTA({ ...card, locale });
  const isBond = source === "bond";
  const isCalendar = source === "calendar";
  const event = isCalendar ? card.data.event : undefined;
  const ics = event ? sharedEventIcs(card, id, shareUrl) : null;

  useEffect(() => {
    // Never overwrite an existing recipient language preference.
    try {
      if (!localStorage.getItem(LOCALE_STORAGE_KEY)) {
        localStorage.setItem(LOCALE_STORAGE_KEY, card.locale);
        previewLocale(card.locale);
      }
    } catch { previewLocale(card.locale); }
    if (!logged.current) {
      logged.current = true;
      logProduct("share_landing_view", { type: card.type, source, card_id: id, locale: card.locale });
    }
    let live = true;
    const sb = createClient();
    void (async () => {
      try {
        const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } };
        if (live) setSession(Boolean(data.session));
      } catch { if (live) setSession(false); }
    })();
    return () => { live = false; };
  }, [card.locale, card.type, source, id, previewLocale]);

  async function own(from: string) {
    setBusy(true);
    setError(false);
    logProduct("share_cta", { type: card.type, source, card_id: id, to: source });
    try {
      const sb = createClient();
      const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } };
      if (data.session && sb) {
        router.push(await resolveInitialAppPath(sb, ownUrl));
        return;
      }
      logProduct("signin_click", { surface: "share", from, source });
      const err = await signInWithGoogle(ownUrl);
      if (err) { setError(true); setBusy(false); }
    } catch { setError(true); setBusy(false); }
  }

  return (
    <section className="mt-5 space-y-4" data-testid="share-landing" data-source={source} lang={locale}>
      <div className="space-y-2">
        {event && (
          <section className="rounded-2xl border border-line bg-paper p-4 space-y-1" data-testid="shared-event-details">
            <p className="t-eyebrow">{c.event}</p>
            <p className="t-h2">{formatDisplayDate(event.date, locale)}</p>
            {event.city && <p className="t-body text-ink">{event.city}</p>}
            {event.start && event.end && event.timezone
              ? <p className="t-body font-semibold text-ink">{fmtRange(event.start, event.end, "12h")} · {event.timezone}</p>
              : <p className="t-muted">{c.dateOnly}</p>}
            <p className="t-muted">{c.eventNote}</p>
            {ics && <button type="button" className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-gold-button px-4 text-sm font-semibold text-white" onClick={() => { logProduct("share_cta", { type: card.type, source, card_id: id, to: "calendar_file" }); downloadIcsFile("muhurta-shared-event.ics", ics); }} data-testid="share-event-ics">{c.add}</button>}
          </section>
        )}
        {isBond ? (
          <>
            <Link href={matchUrl} onClick={() => logProduct("share_cta", { type: card.type, source, card_id: id, to: "match" })} className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-gold-button px-5 text-center text-base font-semibold text-white" data-testid="share-match-cta">{label}</Link>
            <p className="t-muted text-center">{c.matchNote}</p>
            {session && <Link href={ownUrl} className="inline-flex min-h-11 w-full items-center justify-center text-sm font-semibold text-gold-text">{t("nav.bond")}</Link>}
          </>
        ) : (
          <>
            <h2 className="text-center t-h2">{isCalendar ? c.ownCalendar : label}</h2>
            <p className="text-center t-muted">{c.own}</p>
            {session === false && !isCalendar && source !== "today" && source !== "ask" &&
             <StarTeaser surface="share" onSave={() => void own("teaser")} shareUrl={shareUrl} destination={ownUrl} />}
            {session === null ? <p className="text-center t-muted" role="status">{t("common.loading")}</p> : session ? (
              <button type="button" data-testid="share-own-cta" disabled={busy} onClick={() => void own("existing")} className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-gold-button px-5 text-center text-base font-semibold text-white disabled:opacity-60">{isCalendar ? c.ownCalendar : label}</button>
            ) : (
              <div className="space-y-2">
                <OAuthButtons onGoogle={() => void own("hero")} busy={busy} label={t("welcome.google")} />
                <Link href={`/auth?method=email&next=${encodeURIComponent(ownUrl)}&src=${encodeURIComponent(src)}`} className="inline-flex min-h-11 w-full items-center justify-center text-sm font-semibold text-gold-text" data-testid="share-email-cta">{c.email}</Link>
              </div>
            )}
            {error && <p role="alert" className="t-muted text-danger-ink">{c.error}</p>}
          </>
        )}
      </div>
      <a href={whatsappHref(`${c.forwarded}\n${shareUrl}`)} target="_blank" rel="noopener noreferrer" onClick={() => logProduct("share_whatsapp", { surface: "share", type: card.type, source })} className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-line bg-paper px-3 text-sm font-semibold text-success-ink" data-testid="share-wa">{c.forward}</a>
      <p className="text-center text-xs text-ink-tertiary">{CARD_NOTES[locale].interpretation}</p>
    </section>
  );
}
