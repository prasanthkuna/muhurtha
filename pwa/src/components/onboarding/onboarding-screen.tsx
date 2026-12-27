"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { GrahaMedallion } from "@/components/celestial/lord-medallion";
import { OrbitBackdrop } from "@/components/celestial/orbit-backdrop";
import {
  BirthDetailsFields,
  birthTimeBucket,
  birthTimeError,
  type BirthDetailsValues,
} from "@/components/birth/birth-details-fields";
import { PrimaryButton } from "@/components/editorial/primary-button";
import { LoadingState } from "@/components/editorial/loading-state";
import { NavagrahaWheel } from "@/components/shell/navagraha-loader";
import { useLocale } from "@/context/locale-context";
import { APP_LOCALES, localeLabel, type AppLocale } from "@/lib/locale";
import { fill } from "@/lib/messages-bond";
import { logProduct } from "@/lib/product-events";
import { clearTeaser, readTeaser } from "@/lib/teaser";
import { clearEngineCache } from "@/lib/engine-cache";
import { releasePushOnSignOut } from "@/lib/web-push";
import { startChartGeneration } from "@/lib/onboarding/pack-generation";
import {
  initializeChartAfterOnboarding,
  saveOnboardingDraft,
} from "@/lib/onboarding/save-onboarding";
import { createClient } from "@/lib/supabase/client";
import { safeAppNext } from "@/lib/auth/next-path";

const emptyValues: BirthDetailsValues = {
  displayName: "",
  dateOfBirth: "",
  birthPlace: null,
  currentPlace: null,
  timeMode: "",
  timeBucket: "",
  exactTime: "",
  janmaNakshatra: "",
};

export function OnboardingScreen() {
  const router = useRouter();
  const { t, locale, setLocale, localeReady } = useLocale();
  const [values, setValues] = useState<BirthDetailsValues>(emptyValues);
  const [busy, setBusy] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prefilled, setPrefilled] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const viewed = useRef(false);

  useEffect(() => {
    if (!viewed.current) {
      viewed.current = true;
      logProduct("onboarding_view", { teaser: Boolean(readTeaser()) });
    }
    // Prefill from the Welcome star teaser (same device, last 30 days).
    const teaser = readTeaser();
    if (teaser) {
      setValues((v) => ({
        ...v,
        dateOfBirth: v.dateOfBirth || teaser.dob,
        ...(teaser.nakshatra ? { janmaNakshatra: teaser.nakshatra } : {}),
        ...(teaser.exactTime
          ? { timeMode: "exact" as const, exactTime: teaser.exactTime }
          : teaser.timeBucket === "unknown"
          ? { timeMode: "unknown" as const }
          : teaser.timeBucket
            ? { timeMode: "bucket" as const, timeBucket: teaser.timeBucket }
            : {}),
      }));
      setPrefilled(true);
    }
    void (async () => {
      const supabase = createClient();
      if (!supabase) return;
      const { data } = await supabase.auth.getUser();
      const meta = data.user?.user_metadata as Record<string, unknown> | undefined;
      const name =
        meta?.full_name?.toString() ||
        meta?.name?.toString() ||
        data.user?.email?.split("@")[0] ||
        "";
      if (name) setValues((v) => ({ ...v, displayName: name }));
    })();
  }, []);

  function patch(p: Partial<BirthDetailsValues>) {
    setValues((v) => ({ ...v, ...p }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (
      !values.displayName.trim() ||
      !values.dateOfBirth ||
      !values.birthPlace ||
      !values.currentPlace
    ) {
      setError(t("onboarding.incomplete"));
      return;
    }
    const timeErr = birthTimeError(values);
    if (timeErr) {
      setError(t(timeErr));
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setError(t("onboarding.configMissing"));
      return;
    }

    setBusy(true);
    try {
      const { birthInputId } = await saveOnboardingDraft(supabase, {
        displayName: values.displayName.trim(),
        dateOfBirth: values.dateOfBirth,
        birthPlace: values.birthPlace,
        currentPlace: values.currentPlace,
        languageCode: locale,
        timeBucket: birthTimeBucket(values),
        exactBirthTime: values.timeMode === "exact" ? values.exactTime : null,
        janmaNakshatra: values.janmaNakshatra.trim() || null,
      });

      setBusy(false);
      setGenerating(true);
      logProduct("onboarding_submit", { time: values.timeMode, prefilled, locale });
      await initializeChartAfterOnboarding(birthInputId, locale);
      clearEngineCache();
      // Start the reading, then hand off to Decode right away: its Navagraha loader shows the
      // real job progress. Never hold the user here for more than a few seconds.
      await Promise.race([startChartGeneration(locale), new Promise((r) => setTimeout(r, 12_000))]);
      clearTeaser();
      router.replace(safeAppNext(new URLSearchParams(window.location.search).get("next"), "/past?welcome=1"));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("onboarding.saveFailed"));
      setBusy(false);
      setGenerating(false);
    }
  }

  async function signOut() {
    const supabase = createClient();
    const { data } = await supabase?.auth.getSession() ?? {data:{session:null}};
    const retired = await releasePushOnSignOut(data.session?.user.id);
    clearEngineCache({forgetUser:true});
    if (supabase) await supabase.auth.signOut();
    const next = safeAppNext(new URLSearchParams(window.location.search).get("next"), "/past?welcome=1");
    window.location.assign("/welcome?next=" + encodeURIComponent(next)+(retired?"":"&notificationCleanup=unconfirmed"));
  }

  if (!localeReady) return <LoadingState message={t("common.loading")} />;
  const form = (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col overflow-x-clip bg-canvas px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2.5rem,env(safe-area-inset-top))]">
      <section className="surface-hero relative overflow-hidden rounded-[1.5rem] px-4 py-4 shadow-hero ring-1 ring-gold-accent/20">
        <OrbitBackdrop />
        <div className="relative flex gap-3">
          <GrahaMedallion lord="Moon" size="md" shimmer />
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="t-eyebrow">
              {t("onboarding.eyebrow")}
            </p>
            <h1 className="t-h1 mt-1 text-gold-text">
              {t("onboarding.title")}
            </h1>
          </div>
        </div>
      </section>

      <div className="mt-3 flex flex-wrap items-center gap-2 px-1 text-xs text-ink-secondary" data-testid="onboarding-language">
        <span>{fill(t("onboarding.languageNote"), { lang: localeLabel(locale) })}</span>
        {langOpen ? (
          APP_LOCALES.filter((c) => c !== locale).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => {
                setLangOpen(false);
                void setLocale(code as AppLocale);
              }}
              className="rounded-full border border-line bg-paper px-2.5 py-1 font-medium text-ink-secondary"
            >
              {localeLabel(code)}
            </button>
          ))
        ) : (
          <button type="button" onClick={() => setLangOpen(true)} className="font-semibold text-gold-text underline underline-offset-2">
            {t("onboarding.changeLang")}
          </button>
        )}
      </div>
      {prefilled ? <p className="mt-1 px-1 text-xs text-success-ink">{t("onboarding.prefilled")}</p> : null}

      <form onSubmit={(e) => void onSubmit(e)} className="mt-5 space-y-4" data-testid="onboarding-form">
        <BirthDetailsFields values={values} onChange={patch} />
            {values.timeMode === "unknown" ? (
              <div className="rounded-xl border border-gold-accent/25 bg-gold-wash/60 px-3.5 py-2.5 text-xs leading-relaxed text-ink-secondary">
                {locale === "te"
                  ? "పుట్టిన సమయం తెలియకపోయినా పర్వాలేదు — మీ చంద్ర రాశి, నక్షత్రం మరియు దశల ఆధారంగా కచ్చితమైన ఫలితాలను చూపిస్తాము. సమయం తెలిసినప్పుడు ఎప్పుడైనా సెట్టింగ్స్‌లో అప్‌డేట్ చేసుకోవచ్చు."
                  : locale === "hi"
                    ? "जन्म का समय न पता हो तो भी चिंता न करें — हम आपकी चंद्र राशि, नक्षत्र और दशा के आधार पर सटीक पठन तैयार करेंगे। बाद में समय पता चलने पर आप सेटिंग्स में अपडेट कर सकते हैं।"
                    : "No exact birth time? We’ll build an honest Chandra (Moon) chart and Dasha timeline — and clearly flag anything that needs exact time. You can add it anytime in Settings."}
              </div>
            ) : null}

        {error ? (
          <p className="text-sm text-warning-ink" role="alert">
            {error}
          </p>
        ) : null}

        <PrimaryButton type="submit" className="w-full" disabled={busy}>
          {busy ? t("onboarding.saving") : t("onboarding.submit")}
        </PrimaryButton>

        <button
          type="button"
          onClick={() => void signOut()}
          className="w-full py-2 text-center text-sm text-ink-tertiary"
          data-testid="onboarding-not-you"
        >
          {t("onboarding.notYou")}
        </button>
      </form>
    </div>
  );

  const step = generating ? "generating" : "form";
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={step}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      >
        {generating ? <OnboardingGenerating /> : form}
      </motion.div>
    </AnimatePresence>
  );
}

/** Shown for the few seconds between saving birth details and handing off to Decode's loader. */
export function OnboardingGenerating() {
  const { t } = useLocale();
  const [active, setActive] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setActive((n) => n + 1), 2400);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col items-center justify-center bg-canvas px-6 text-center" data-testid="onboarding-generating">
      <div className="h-64 w-64">
        <NavagrahaWheel active={active} />
      </div>
      <p className="mt-4 font-serif text-2xl text-ink">{t("onboarding.generating")}</p>
      <p className="mt-2 text-sm text-ink-secondary">{t("onboarding.generatingSub")}</p>
    </div>
  );
}
