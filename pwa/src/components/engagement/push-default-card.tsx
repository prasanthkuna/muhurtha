"use client";

import { useEffect, useState } from "react";
import { Bell, Check, Loader2 } from "@/components/celestial/muh-icon";
import { useLocale } from "@/context/locale-context";
import { useAppData } from "@/context/app-data-context";
import { enablePush, isIosSafariNotStandalone } from "@/lib/web-push";
import { setPushChoice, shouldOfferPush, snoozePushPrompt } from "@/lib/push-default";
import { logProduct } from "@/lib/product-events";

type L = "en" | "te" | "hi";

const PRIMER: Record<
  L,
  {
    badge: string;
    title: string;
    body: string;
    bullets: string[];
    allow: string;
    later: string;
    onTitle: string;
    onBody: string;
    iosTitle: string;
    iosBody: string;
    iosSteps: string[];
    iosDismiss: string;
  }
> = {
  en: {
    badge: "Quiet by design",
    title: "Get your personal timing before the day starts",
    body: "No spam. Only high-signal alerts tailored to your chart — and Smart Silence skips them if you already checked Today.",
    bullets: [
      "1 calm morning brief with your peak window & Rahu Kalam",
      "Night-before Chandrashtama & Ekadashi / sacred day heads-up",
      "Rare exact transit hits on your Lagna, 7th & 10th house",
    ],
    allow: "Turn on smart alerts",
    later: "Not now",
    onTitle: "Smart alerts are active ✦",
    onBody: "You are on the Balanced preset (max 2/day) with Quiet Hours & Smart Silence on. Adjust anytime in Settings.",
    iosTitle: "Add Muhūrta to your iPhone Home Screen for alerts",
    iosBody: "iOS delivers Web Push notifications only for apps saved to the Home Screen.",
    iosSteps: [
      "Tap the Share icon at the bottom of Safari",
      "Tap “Add to Home Screen” and then “Add”",
      "Open Muhūrta from your Home Screen to enable alerts",
    ],
    iosDismiss: "Got it",
  },
  te: {
    badge: "నిశ్శబ్దంగా · కచ్చితంగా",
    title: "రోజు మొదలయ్యే ముందే మీ శుభ సమయం తెలుసుకోండి",
    body: "అనవసరపు మెసేజ్‌లు ఉండవు. మీ జాతకానికి తగిన ముఖ్య అలర్ట్స్ మాత్రమే — మీరు ఇప్పటికే Today చూసి ఉంటే స్మార్ట్ సైలెన్స్ ఆటోమేటిక్‌గా ఆపుతుంది.",
    bullets: [
      "ఉదయం 1 ప్రశాంత బ్రీఫ్ — మీ శుభ సమయం & రాహుకాలం",
      "ముందు రాత్రే చంద్రాష్టమం & ఏకాదశి / పవిత్ర రోజుల సూచన",
      "మీ లగ్నం, 7వ & 10వ ఇంటిపై అరుదైన గ్రహ సంచార అలర్ట్స్",
    ],
    allow: "స్మార్ట్ అలర్ట్స్ ఆన్ చేయండి",
    later: "ఇప్పుడు వద్దు",
    onTitle: "స్మార్ట్ అలర్ట్స్ ఆన్ అయ్యాయి ✦",
    onBody: "మీరు Balanced ప్రీసెట్ (రోజుకు గరిష్టంగా 2) లో ఉన్నారు. సెట్టింగ్స్‌లో ఎప్పుడైనా మార్చుకోవచ్చు.",
    iosTitle: "అలర్ట్స్ కోసం ముహూర్తను Home Screen కు యాడ్ చేయండి",
    iosBody: "iPhone లో హోమ్ స్క్రీన్‌కు యాడ్ చేసిన యాప్‌లకు మాత్రమే నోటిఫికేషన్లు వస్తాయి.",
    iosSteps: [
      "Safari అడుగున ఉన్న Share ఐకాన్ పై ట్యాప్ చేయండి",
      "“Add to Home Screen” ఎంచుకుని “Add” నొక్కండి",
      "Home Screen నుండి ముహూర్త ఓపెన్ చేసి అలర్ట్స్ ఆన్ చేయండి",
    ],
    iosDismiss: "అర్థమైంది",
  },
  hi: {
    badge: "शांत · सटीक",
    title: "दिन शुरू होने से पहले अपना शुभ समय जानें",
    body: "कोई फालतू संदेश नहीं। केवल आपकी कुंडली के महत्वपूर्ण अलर्ट — यदि आपने आज का समय पहले ही देख लिया है तो स्मार्ट साइलेंस उन्हें रोक देता है।",
    bullets: [
      "सुबह 1 शांत ब्रीफ़ — आपका उत्तम समय व राहुकाल",
      "एक रात पहले चंद्राष्टम व एकादशी / पर्व की सूचना",
      "आपके लग्न, सप्तम व दशम भाव पर विशेष गोचर अलर्ट",
    ],
    allow: "स्मार्ट अलर्ट चालू करें",
    later: "अभी नहीं",
    onTitle: "स्मार्ट अलर्ट सक्रिय हैं ✦",
    onBody: "आप Balanced प्रीसेट (अधिकतम 2/दिन) पर हैं। सेटिंग्स में कभी भी बदल सकते हैं।",
    iosTitle: "अलर्ट के लिए मुहूर्त को Home Screen पर जोड़ें",
    iosBody: "iPhone पर केवल Home Screen पर जोड़े गए ऐप को ही नोटिफ़िकेशन मिलते हैं।",
    iosSteps: [
      "Safari में नीचे दिए Share आइकन पर टैप करें",
      "“Add to Home Screen” चुनें और “Add” दबाएं",
      "Home Screen से मुहूर्त खोलकर अलर्ट चालू करें",
    ],
    iosDismiss: "समझ गया",
  },
};

export function PushDefaultCard() {
  const { t, locale } = useLocale();
  const { profileTimezone } = useAppData();
  const l: L = locale === "en" || locale === "hi" ? locale : "te";
  const copy = PRIMER[l];

  const [state, setState] = useState<"hidden" | "offer" | "ios_guide" | "busy" | "on" | "blocked">("hidden");

  useEffect(() => {
    let live = true;
    const id = window.setTimeout(() => {
      if (isIosSafariNotStandalone()) {
        try {
          if (localStorage.getItem("muh_ios_a2hs_dismissed") !== "1" && live) {
            setState("ios_guide");
          }
        } catch {
          if (live) setState("ios_guide");
        }
        return;
      }
      void shouldOfferPush().then((ok) => {
        if (live && ok) {
          setState("offer");
          logProduct("push_prompt_view", { surface: "decode" });
        }
      });
    }, 3500);
    return () => {
      live = false;
      window.clearTimeout(id);
    };
  }, []);

  if (state === "hidden") return null;

  async function allow() {
    setState("busy");
    try {
      await enablePush(locale, profileTimezone || "Asia/Kolkata");
      setPushChoice("on");
      logProduct("push_prompt_accept", { surface: "decode" });
      setState("on");
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      logProduct("push_prompt_fail", { surface: "decode", code });
      if (code === "denied") setState("blocked");
      else {
        snoozePushPrompt();
        setState("hidden");
      }
    }
  }

  function later() {
    snoozePushPrompt();
    logProduct("push_prompt_later", { surface: "decode" });
    setState("hidden");
  }

  function dismissIos() {
    try {
      localStorage.setItem("muh_ios_a2hs_dismissed", "1");
    } catch {
      /* ignore */
    }
    setState("hidden");
  }

  if (state === "ios_guide") {
    return (
      <section
        data-testid="push-ios-guide"
        className="rounded-2xl border border-gold-accent/30 bg-paper px-4 py-4 shadow-sm"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 rounded-full bg-gold-wash p-2 text-gold-text">
            <Bell className="h-4 w-4" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">{copy.iosTitle}</p>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{copy.iosBody}</p>
            <ol className="mt-2.5 space-y-1.5 text-xs text-ink">
              {copy.iosSteps.map((step, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-gold-wash text-[0.65rem] font-semibold text-gold-text">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            <button
              type="button"
              onClick={dismissIos}
              className="mt-3 text-xs font-medium text-gold-text underline-offset-2 hover:underline"
            >
              {copy.iosDismiss}
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      data-testid="push-default-card"
      className="rounded-2xl border border-gold-accent/30 bg-paper px-4 py-4 shadow-sm"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 rounded-full bg-gold-wash p-2 text-gold-text">
          {state === "on" ? <Check className="h-4 w-4" aria-hidden /> : <Bell className="h-4 w-4" aria-hidden />}
        </span>
        <div className="min-w-0 flex-1">
          <span className="inline-block rounded-full bg-gold-wash px-2 py-0.5 text-[0.68rem] font-medium text-gold-text">
            {copy.badge}
          </span>
          <p className="mt-1.5 text-sm font-semibold text-ink">
            {state === "on" ? copy.onTitle : copy.title}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
            {state === "on"
              ? copy.onBody
              : state === "blocked"
                ? t("settings.pushBlockedHelp")
                : copy.body}
          </p>
          {state === "offer" || state === "busy" ? (
            <>
              <ul className="mt-2.5 space-y-1 text-xs text-ink-secondary">
                {copy.bullets.map((b, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="text-gold-accent">✦</span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-3.5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={state === "busy"}
                  onClick={() => void allow()}
                  className="inline-flex min-h-10 items-center gap-2 rounded-full bg-gold-button px-4 text-sm font-semibold text-white disabled:opacity-60"
                  data-testid="push-default-allow"
                >
                  {state === "busy" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                  {copy.allow}
                </button>
                <button
                  type="button"
                  onClick={later}
                  className="min-h-10 px-1 text-sm font-medium text-ink-tertiary underline-offset-2 hover:underline"
                >
                  {copy.later}
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}
