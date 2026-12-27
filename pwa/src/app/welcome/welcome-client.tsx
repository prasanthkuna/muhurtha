"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { StarTeaser } from "@/components/welcome/star-teaser";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { cn } from "@/components/ui/cn";
import { ShieldCheck } from "@phosphor-icons/react";
import { useLocale } from "@/context/locale-context";
import { signInWithGoogle } from "@/lib/auth/google";
import { resolveInitialAppPath } from "@/lib/auth/routing";
import { safeAppNext } from "@/lib/auth/next-path";
import { clock } from "@/lib/bond";
import { tithiLabel } from "@/lib/cal-text";
import { APP_LOCALES, LOCALE_STORAGE_KEY, localeLabel, type AppLocale } from "@/lib/locale";
import { fill, nakLabel } from "@/lib/messages-bond";
import type { PublicPanchang } from "@/lib/panchang-public";
import { logProduct } from "@/lib/product-events";
import { createClient } from "@/lib/supabase/client";

type Lang = "en" | "te" | "hi";

const HERO_COPY: Record<
  Lang,
  {
    eyebrow: string;
    headline: string;
    sub: string;
    privacy: string;
    pillars: { num: string; title: string; body: string }[];
    emailLink: string;
  }
> = {
  en: {
    eyebrow: "Personal Vedic timing, zero jargon",
    headline: "Know your story. Time your next move.",
    sub: "See the real chapters behind your life so far, exact upcoming windows with pro ways to set things right, and daily timing built strictly for your birth chart.",
    privacy: "Private to you · your birth details are never shared on any card.",
    pillars: [
      {
        num: "01",
        title: "Understand your life chapters",
        body: "See the major turning points of your past and the exact stretch ahead — with practical ways to overcome friction in every area.",
      },
      {
        num: "02",
        title: "Get to know your chart in plain language",
        body: "Tap any house or planet to see what it rules, why it acts the way it does, and the practical lever for you.",
      },
      {
        num: "03",
        title: "Move with your best daily windows",
        body: "Your personal timing calendar highlights golden hours, Rahu Kalam, and the top 3 days each month for signing, money, travel, or talks.",
      },
    ],
    emailLink: "Sign in with email instead",
  },
  te: {
    eyebrow: "మీ జాతకానికి తగిన స్పష్టమైన సమయం",
    headline: "మీ కథను తెలుసుకోండి. తర్వాతి అడుగును సరిగా వేయండి.",
    sub: "ఇప్పటివరకు జరిగిన ముఖ్య జీవిత మలుపులు, రాబోయే బలమైన నెలలు, ఇబ్బందులను సరిదిద్దుకునే ఆచరణాత్మక మార్గాలు — అన్నీ మీ జాతకం ప్రకారం సరళంగా.",
    privacy: "పూర్తిగా మీ వ్యక్తిగతం · మీ పుట్టిన వివరాలు ఏ కార్డుపైనా కనిపించవు.",
    pillars: [
      {
        num: "01",
        title: "మీ జీవిత దశలను స్పష్టంగా చూడండి",
        body: "మీ గతంలోని కీలక మలుపులు ఇంకా రాబోయే నెలల్లో ప్రతి విభాగంలో ముందుకు వెళ్లే స్పష్టమైన మార్గాలను తెలుసుకోండి.",
      },
      {
        num: "02",
        title: "మీ జాతకాన్ని సరళమైన మాటల్లో తెలుసుకోండి",
        body: "ఏ భావాన్నైనా లేదా గ్రహాన్నైనా తాకి అది మీ జీవితంలో ఎలా పనిచేస్తుందో స్పష్టంగా అర్థం చేసుకోండి.",
      },
      {
        num: "03",
        title: "మీ వ్యక్తిగత శుభ సమయాలతో ముందుకు సాగండి",
        body: "మీ వ్యక్తిగత క్యాలెండర్‌లో ప్రతి రోజు శుభ సమయాలు, రాహు కాలం, అలాగే సంతకాలు, డబ్బు, ప్రయాణాలకు టాప్ 3 రోజులు కనిపిస్తాయి.",
      },
    ],
    emailLink: "ఇమెయిల్‌తో సైన్ ఇన్ చేయండి",
  },
  hi: {
    eyebrow: "आपकी कुंडली के अनुसार सटीक समय",
    headline: "अपनी कहानी समझिए। अगला कदम सही समय पर उठाइए।",
    sub: "अब तक के जीवन मोड़ों को साफ़ देखिए, आगे के मज़बूत महीनों के साथ हर क्षेत्र को संभालने के व्यावहारिक तरीके और अपने व्यक्तिगत दैनिक समय पाइए।",
    privacy: "पूरी तरह निजी · आपका जन्म विवरण कभी किसी कार्ड पर नहीं दिखता।",
    pillars: [
      {
        num: "01",
        title: "अपने जीवन के दौर साफ़ समझिए",
        body: "अतीत के निर्णायक मोड़ और आगे के हर क्षेत्र के लिए सटीक समय व मुश्किलें दूर करने के व्यावहारिक तरीके देखिए।",
      },
      {
        num: "02",
        title: "अपनी कुंडली को सरल भाषा में जानिए",
        body: "किसी भी भाव या ग्रह पर टैप कीजिए और जानिए वह आपके जीवन में क्या असर डालता है और क्या करना बेहतर है।",
      },
      {
        num: "03",
        title: "अपने सर्वश्रेष्ठ समय के साथ आगे बढ़िए",
        body: "आपका व्यक्तिगत कैलेंडर रोज़ के शुभ समय, राहु काल और हर महीने के शीर्ष 3 शुभ दिन साफ दिखाता है।",
      },
    ],
    emailLink: "ईमेल से साइन इन करें",
  },
};

function localeTag(l: AppLocale) {
  return l === "te" ? "te-IN" : l === "hi" ? "hi-IN" : "en-IN";
}

function guessLocale(): AppLocale {
  const langs = typeof navigator !== "undefined" ? navigator.languages ?? [navigator.language] : [];
  for (const l of langs) {
    const c = (l ?? "").toLowerCase().slice(0, 2);
    if (c === "te" || c === "hi") return c;
    if (c === "en") return "en";
  }
  return "en";
}

function LocaleToggle() {
  const { locale, previewLocale } = useLocale();
  return (
    <div
      className="inline-flex rounded-full border border-line bg-paper p-0.5 text-xs shadow-card"
      role="radiogroup"
      aria-label="Language"
      data-testid="welcome-locale"
    >
      {APP_LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={locale === l}
          onClick={() => {
            if (l === locale) return;
            localStorage.setItem(LOCALE_STORAGE_KEY, l);
            previewLocale(l);
            logProduct("welcome_locale", { locale: l, how: "toggle" });
          }}
          className={cn(
            "min-h-11 rounded-full px-3.5 text-xs font-semibold transition-colors",
            locale === l ? "bg-gold-button text-white" : "text-ink-secondary hover:text-ink",
          )}
        >
          {l === "en" ? "EN" : localeLabel(l)}
        </button>
      ))}
    </div>
  );
}

function SampleCard({ p }: { p: PublicPanchang | null }) {
  const { t, locale } = useLocale();
  const [data, setData] = useState<PublicPanchang | null>(p);
  useEffect(() => {
    if (p) return;
    void fetch("/api/public/panchang")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (j && typeof j.date === "string" ? setData(j as PublicPanchang) : null))
      .catch(() => {});
  }, [p]);
  if (!data) return <div className="skeleton h-36 rounded-hero" aria-hidden />;
  const d = new Date(`${data.date}T12:00:00+05:30`);
  const dateLabel = d.toLocaleDateString(localeTag(locale), { weekday: "short", day: "numeric", month: "short" });
  return (
    <section
      aria-label={fill(t("welcome.sampleEyebrow"), { date: dateLabel })}
      className="rounded-hero border border-line bg-paper p-4 shadow-card"
      data-testid="welcome-sample"
    >
      <p className="t-eyebrow">{fill(t("welcome.sampleEyebrow"), { date: dateLabel })}</p>
      <div className="mt-2.5 grid grid-cols-2 gap-2.5 text-sm">
        <div className="rounded-xl bg-sunken/70 px-3 py-2">
          <p className="text-meta text-ink-tertiary">{t("cal.tithi")}</p>
          <p className="mt-0.5 font-medium text-ink">{tithiLabel(data.tithi, locale)}</p>
        </div>
        <div className="rounded-xl bg-sunken/70 px-3 py-2">
          <p className="text-meta text-ink-tertiary">{t("cal.nakshatra")}</p>
          <p className="mt-0.5 font-medium text-ink">{nakLabel(data.nakshatra, locale)}</p>
        </div>
        {data.good ? (
          <div className="rounded-xl bg-cal-good-bg/70 px-3 py-2">
            <p className="text-meta font-semibold text-cal-good-ink">{t("cal.bestWindow")}</p>
            <p className="mt-0.5 font-semibold tabular-nums text-ink">
              {clock(data.good.start)}–{clock(data.good.end)}
            </p>
          </div>
        ) : null}
        {data.rahu ? (
          <div className="rounded-xl bg-cal-caution-bg/70 px-3 py-2">
            <p className="text-meta font-semibold text-cal-caution-ink">{t("cal.rahu")}</p>
            <p className="mt-0.5 font-semibold tabular-nums text-ink">
              {clock(data.rahu.start)}–{clock(data.rahu.end)}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function WelcomeScreen({ panchang }: { panchang: PublicPanchang | null }) {
  const { t, locale, previewLocale } = useLocale();
  const lang: Lang = locale === "te" || locale === "hi" ? locale : "en";
  const copy = HERO_COPY[lang];
  const router = useRouter();
  const [next, setNext] = useState("/calendar");
  const [cleanupWarning,setCleanupWarning]=useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const n = q.get("next");
    setCleanupWarning(q.get("notificationCleanup")==="unconfirmed");
    if (n) setNext(safeAppNext(n));
  }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const viewed = useRef(false);

  useEffect(() => {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    let how = "saved";
    const fromLink = new URLSearchParams(window.location.search).get("lang");
    if (!saved && (fromLink === "en" || fromLink === "te" || fromLink === "hi")) {
      localStorage.setItem(LOCALE_STORAGE_KEY, fromLink);
      previewLocale(fromLink);
      how = "link";
    } else if (!saved) {
      const g = guessLocale();
      localStorage.setItem(LOCALE_STORAGE_KEY, g);
      previewLocale(g);
      how = "device";
    }
    if (!viewed.current) {
      viewed.current = true;
      const q = new URLSearchParams(window.location.search);
      logProduct("welcome_view", { how, src: q.get("src") ?? "", next: safeAppNext(q.get("next")).split("?")[0] });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void (async () => {
      const supabase = createClient();
      if (!supabase) return;
      const { data } = await supabase.auth.getSession();
      if (!data.session) return;
      const n = new URLSearchParams(window.location.search).get("next");
      const dest = safeAppNext(n);
      router.replace(await resolveInitialAppPath(supabase, dest));
    })();
  }, [router]);

  async function google(from: string) {
    setBusy(true);
    setError(null);
    logProduct("signin_click", { surface: "welcome", from, locale });
    const err = await signInWithGoogle(next);
    if (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col bg-canvas px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] text-ink">
      <header className="flex items-center justify-between gap-2">
        <span className="font-serif text-xl font-medium tracking-tight text-ink">
          Muhūrta<span className="text-gold-accent">.</span>
        </span>
        <LocaleToggle />
      </header>

      <main className="mt-6 flex-1 space-y-6">
        {cleanupWarning ? <p role="alert" className="rounded-xl border border-warning-ink/30 bg-paper p-3 text-sm text-warning-ink">{lang==="te"?"సైన్ అవుట్ చేసిన తర్వాత ఈ పరికరంలో అలర్ట్లు ఆగాయని నిర్ధారించలేకపోయాం. బ్రౌజర్ సెట్టింగ్స్‌లో ముహూర్త నోటిఫికేషన్లను ఆఫ్ చేయండి.":lang==="hi"?"साइन आउट होने के बाद इस डिवाइस के अलर्ट बंद होने की पुष्टि नहीं हुई। ब्राउज़र सेटिंग्स में मुहूर्त की सूचनाएँ बंद करें।":"Signed out, but this device's alerts could not be confirmed off. Turn off Muhūrta notifications in browser settings."}</p>:null}
        {/* Hero Card: Cross-check your past. Know your pattern. */}
        <section className="surface-hero rounded-hero border border-gold-accent/20 p-5 shadow-hero" data-testid="welcome-hero">
          <p className="t-eyebrow">{copy.eyebrow}</p>
          <h1 className="t-hero mt-2">{copy.headline}</h1>
          <p className="t-body mt-3 text-ink-secondary">{copy.sub}</p>

          <div className="mt-5 space-y-2.5">
            <OAuthButtons busy={busy} onGoogle={() => void google("hero")} />
            {error ? (
              <p className="rounded-xl bg-danger-wash px-3 py-2 text-xs font-medium text-danger-ink" role="alert">
                {error}
              </p>
            ) : null}
            <p className="flex items-center justify-center gap-1.5 text-center text-meta text-ink-tertiary">
              <ShieldCheck size={15} weight="duotone" className="text-gold-text" aria-hidden />
              <span>{copy.privacy}</span>
            </p>
          </div>
        </section>

        <StarTeaser surface="welcome" onSave={() => void google("teaser")} />

        {/* 3 Crisp Proof Pillars */}
        <section className="space-y-2.5" aria-label={copy.eyebrow} data-testid="welcome-pillars">
          {copy.pillars.map((p) => (
            <article key={p.num} className="flex gap-3.5 rounded-card border border-line bg-paper p-4 shadow-card">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold-wash font-serif text-sm font-semibold text-gold-text">
                {p.num}
              </span>
              <div className="min-w-0">
                <h2 className="t-h3">{p.title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-secondary">{p.body}</p>
              </div>
            </article>
          ))}
        </section>

        {/* Live Today's Panchang Preview */}
        <SampleCard p={panchang} />

        {/* Secondary links */}
        <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 pt-2 text-meta text-ink-tertiary">
          <Link href={`/auth?method=email&next=${encodeURIComponent(next)}`} className="inline-flex min-h-11 items-center font-medium text-gold-text underline-offset-4 hover:underline">
            {copy.emailLink}
          </Link>
          <span>·</span>
          <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-ink">
            {t("common.privacy")}
          </Link>
          <span>·</span>
          <Link href="/terms" className="inline-flex min-h-11 items-center hover:text-ink">
            {t("common.terms")}
          </Link>
        </footer>
      </main>
    </div>
  );
}
