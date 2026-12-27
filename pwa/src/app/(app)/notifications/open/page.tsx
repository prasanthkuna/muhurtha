"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { LoadingState } from "@/components/editorial/loading-state";
import { Surface } from "@/components/ui/surface";
import { parseChartProfileList } from "@/lib/chart-profiles";
import { alertRequest, AlertRequestError, markAlertRead, notificationOpenPath, safeNotificationTarget } from "@/lib/notification-routing";

const COPY = {
  en: { unavailable: "This alert is no longer available", explanation: "It may have expired, the related date or chart changed, or this is not the account that received it.", retry: "Try again", calendar: "Open my calendar", signIn: "Sign in to the account that received this alert", loading: "Opening your alert…" },
  te: { unavailable: "ఈ అలర్ట్ ఇప్పుడు అందుబాటులో లేదు", explanation: "అలర్ట్ గడువు ముగిసి ఉండవచ్చు, తేదీ లేదా జాతకం మారి ఉండవచ్చు లేదా ఇది మరో అకౌంట్‌కు వచ్చిన అలర్ట్ కావచ్చు.", retry: "మళ్లీ ప్రయత్నించండి", calendar: "నా క్యాలెండర్", signIn: "అలర్ట్ వచ్చిన అకౌంట్‌తో సైన్ ఇన్ చేయండి", loading: "మీ అలర్ట్ తెరుస్తున్నాం…" },
  hi: { unavailable: "यह अलर्ट अब उपलब्ध नहीं है", explanation: "अलर्ट की अवधि खत्म हुई हो सकती है, तारीख या कुंडली बदल गई हो, या यह किसी दूसरे खाते का अलर्ट हो।", retry: "फिर कोशिश करें", calendar: "मेरा कैलेंडर खोलें", signIn: "अलर्ट वाले खाते से साइन इन करें", loading: "अलर्ट खोल रहे हैं…" },
} as const;

function OpenAlert() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const { locale } = useLocale();
  const copy = COPY[locale];
  const { userId, loading, activeChartProfileId, setActiveChartProfile } = useAppData();
  const chartRef = useRef({ id: activeChartProfileId, set: setActiveChartProfile });
  chartRef.current = { id: activeChartProfileId, set: setActiveChartProfile };
  const [failed,setFailed] = useState(false);
  const [wrongLocale,setWrongLocale] = useState<string|null>(null);
  const [retry,setRetry] = useState(0);
  const openPath = notificationOpenPath(id);
  useEffect(() => {
    if (loading) return;
    if (!openPath || !userId) { setFailed(true); return; }
    let alive = true;
    setFailed(false);
    setWrongLocale(null);
    void (async () => {
      try {
        const json = await alertRequest({ action: "notification_resolve", id });
        const item = json.item as { url?:unknown; expires_at?:string|null; reading_locale?:string } | undefined;
        const target = safeNotificationTarget(item?.url);
        if (!target || !item || (item.expires_at && Date.parse(item.expires_at) <= Date.now())) throw new Error("alert_unavailable");
        if (!alive) return;
        const reading = new URL(target.path,"https://local.invalid").searchParams.get("reading");
        if (reading && item.reading_locale !== locale) {
          if (!["en","te","hi"].includes(item.reading_locale ?? "")) throw new Error("alert_unavailable");
          setWrongLocale(item.reading_locale!);setFailed(true);return;
        }
        // Never switch to an ID from an untrusted query string. Resolver is
        // owner-scoped, and chart list is also freshly fetched when needed.
        if (target.chart) {
          const list = parseChartProfileList(await alertRequest({ action:"chart_profile_list", locale }));
          const chart = list.find(r => r.id === target.chart);
          if (!chart) throw new Error("chart_unavailable");
          if (alive && chartRef.current.id !== target.chart) await chartRef.current.set(chart.id, chart.label);
        } else if (chartRef.current.id) await chartRef.current.set(null);
        if (!alive) return;
        // Only the validated owner item, never every alert in this account.
        await markAlertRead([id]).then(()=> { window.dispatchEvent(new Event("muh-notification-updated")); }).catch(()=>undefined);
        if (alive) router.replace(target.path);
      } catch (e) {
        if (!alive) return;
        if (e instanceof AlertRequestError && e.status === 401) {
          router.replace("/welcome?next=" + encodeURIComponent(openPath));
          return;
        }
        setFailed(true);
      }
    })();
    return () => { alive = false; };
  }, [id, loading, userId, retry, router, locale, openPath]);
  if (!failed) return <LoadingState message={copy.loading} />;
  return <Surface className="space-y-3" data-testid="alert-unavailable">
    <h1 className="t-h1">{copy.unavailable}</h1>
    <p className="t-body text-ink-secondary">{wrongLocale ? ({
      en:"This reading was prepared in another language. Switch to that language in Settings and reopen the alert.",
      te:"ఈ రీడింగ్ మరో భాషలో తయారైంది. సెట్టింగ్స్‌లో ఆ భాషకు మార్చి అలర్ట్ మళ్లీ తెరవండి.",
      hi:"यह रीडिंग दूसरी भाषा में तैयार हुई थी। सेटिंग्स में वह भाषा चुनकर अलर्ट फिर खोलें।",
    }[locale]) : copy.explanation}</p>
    {wrongLocale && <Link href="/settings" className="inline-flex min-h-11 items-center font-semibold text-gold-text">{wrongLocale==="te"?"తెలుగు":wrongLocale==="hi"?"हिन्दी":"English"}</Link>}
    {!userId && openPath ? <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-text" href={"/welcome?next="+encodeURIComponent(openPath)}>{copy.signIn}</Link>
      : <button type="button" className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-text" onClick={()=>setRetry(v=>v+1)}>{copy.retry}</button>}
    <Link className="block min-h-11 py-3 text-sm font-semibold text-gold-text" href="/calendar">{copy.calendar}</Link>
  </Surface>;
}
export default function NotificationOpenPage() {
  return <Suspense fallback={<LoadingState />}><OpenAlert /></Suspense>;
}
