"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff, Check, Loader2 } from "@/components/celestial/muh-icon";
import { SettingsRow } from "@/components/editorial/settings-row";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import {
  DEFAULT_PREFS,
  PRESET_PREFS,
  disablePush,
  enablePush,
  isIosSafariNotStandalone,
  pushDeviceStatus,
  sendTestPush,
  updatePushSettings,
  type PushDeviceStatus,
  type PushPrefs,
  type PushPreset,
} from "@/lib/web-push";
import { InstallChip } from "@/components/pwa/install-chip";
import { setPushChoice } from "@/lib/push-default";

type L = "en" | "te" | "hi";

const COPY: Record<
  L,
  {
    sectionTitle: string;
    sectionSub: string;
    statusOn: string;
    statusOff: string;
    statusPaused: string;
    turnOn: string;
    turnOff: string;
    presetLabel: string;
    presets: { id: PushPreset; name: string; desc: string; cap: string }[];
    briefTime: string;
    quietHours: string;
    pause3d: string;
    pause3dDesc: string;
    pausedUntilLabel: (dt: string) => string;
    resumeNow: string;
    smartSilenceNote: string;
    fineTune: string;
    sendTest: string;
    testSent: string;
    saved: string;
    iosNote: string;
    toggles: { key: keyof PushPrefs; label: string }[];
  }
> = {
  en: {
    sectionTitle: "Smart Notifications",
    sectionSub: "Personal chart timing with Quiet Hours & Smart Silence",
    statusOn: "Active on this device",
    statusOff: "Off on this device",
    statusPaused: "Paused",
    turnOn: "Turn on alerts",
    turnOff: "Turn off",
    presetLabel: "Alert Intensity",
    presets: [
      { id: "essential", name: "Essential", desc: "Chandrashtama, Dasha shifts & exact transits only", cap: "Max 1/day" },
      { id: "balanced", name: "Balanced", desc: "Morning brief + key transits, Chandrashtama & Vratas", cap: "Recommended · Max 2/day" },
      { id: "full", name: "Full Guide", desc: "Includes Golden Window (20m lead) & Rahu Kalam alerts", cap: "Max 3/day" },
    ],
    briefTime: "Morning brief time",
    quietHours: "Quiet hours",
    pause3d: "Pause for 3 days",
    pause3dDesc: "Take a quiet break without losing your settings",
    pausedUntilLabel: (dt) => `Paused until ${dt}`,
    resumeNow: "Resume now",
    smartSilenceNote: "Smart Silence: if you already opened Today, we skip nagging routine briefs.",
    fineTune: "Fine-tune individual alerts",
    sendTest: "Send test alert",
    testSent: "Test alert sent — check your notification shade.",
    saved: "Saved",
    iosNote: "On iPhone, add Muhūrta to your Home Screen from Safari Share to receive push alerts.",
    toggles: [
      { key: "daily", label: "Morning Muhūrta brief" },
      { key: "caution", label: "Chandrashtama night-before heads-up" },
      { key: "transit", label: "Exact natal transit hits (1st / 7th / 10th)" },
      { key: "ritual", label: "Ekadashi, Purnima & sacred day prep" },
      { key: "chapter", label: "Dasha & life chapter shifts" },
      { key: "good", label: "Golden Window (20 min before)" },
      { key: "rahu", label: "Rahu Kalam heads-up" },
      { key: "bond", label: "Bond synergy & couple days" },
      { key: "events", label: "Saved event reminders" },
    ],
  },
  te: {
    sectionTitle: "స్మార్ట్ నోటిఫికేషన్లు",
    sectionSub: "నిశ్శబ్ద సమయం & స్మార్ట్ సైలెన్స్‌తో మీ జాతక అలర్ట్స్",
    statusOn: "ఈ ఫోన్‌లో ఆన్‌లో ఉన్నాయి",
    statusOff: "ఈ ఫోన్‌లో ఆఫ్‌లో ఉన్నాయి",
    statusPaused: "తాత్కాలికంగా ఆపబడింది",
    turnOn: "అలర్ట్స్ ఆన్ చేయండి",
    turnOff: "ఆఫ్ చేయండి",
    presetLabel: "అలర్ట్ స్థాయి",
    presets: [
      { id: "essential", name: "Essential", desc: "చంద్రాష్టమం, దశ మార్పులు & ప్రత్యేక సంచారాలు మాత్రమే", cap: "రోజుకు గరిష్టం 1" },
      { id: "balanced", name: "Balanced", desc: "ఉదయపు బ్రీఫ్ + ముఖ్య సంచారాలు, చంద్రాష్టమం & వ్రతాలు", cap: "సిఫార్సు · రోజుకు గరిష్టం 2" },
      { id: "full", name: "Full Guide", desc: "శుభ ముహూర్తం (20 ని. ముందు) & రాహుకాలం అలర్ట్స్ కూడా", cap: "రోజుకు గరిష్టం 3" },
    ],
    briefTime: "ఉదయపు బ్రీఫ్ సమయం",
    quietHours: "నిశ్శబ్ద సమయం (Quiet Hours)",
    pause3d: "3 రోజులు పాజ్ చేయండి",
    pause3dDesc: "మీ సెట్టింగ్స్ పోకుండా 3 రోజులు ప్రశాంతంగా విరామం తీసుకోండి",
    pausedUntilLabel: (dt) => `${dt} వరకు పాజ్‌లో ఉంది`,
    resumeNow: "ఇప్పుడే మళ్ళీ ప్రారంభించండి",
    smartSilenceNote: "స్మార్ట్ సైలెన్స్: మీరు ఇప్పటికే Today చూసి ఉంటే, అదనపు రిమైండర్లు రావు.",
    fineTune: "ప్రతి అలర్ట్‌ను విడిగా మార్చండి",
    sendTest: "టెస్ట్ అలర్ట్ పంపండి",
    testSent: "టెస్ట్ అలర్ట్ పంపబడింది — మీ ఫోన్ నోటిఫికేషన్లు చూడండి.",
    saved: "సేవ్ అయ్యింది",
    iosNote: "iPhone లో అలర్ట్స్ కోసం Safari Share నుండి Muhūrta ను Home Screen కు యాడ్ చేయండి.",
    toggles: [
      { key: "daily", label: "ఉదయపు ముహూర్త బ్రీఫ్" },
      { key: "caution", label: "చంద్రాష్టమం ముందు రాత్రి సూచన" },
      { key: "transit", label: "ప్రత్యేక గ్రహ సంచారాలు (1 / 7 / 10 ఇళ్ళు)" },
      { key: "ritual", label: "ఏకాదశి, పౌర్ణమి & పవిత్ర రోజుల సూచన" },
      { key: "chapter", label: "దశ & జీవన అధ్యాయ మార్పులు" },
      { key: "good", label: "శుభ ముహూర్తం (20 ని. ముందు)" },
      { key: "rahu", label: "రాహుకాలం సూచన" },
      { key: "bond", label: "బాండ్ & జంట శుభ రోజులు" },
      { key: "events", label: "సేవ్ చేసిన ఈవెంట్ రిమైండర్లు" },
    ],
  },
  hi: {
    sectionTitle: "स्मार्ट नोटिफ़िकेशन",
    sectionSub: "शांत घंटे व स्मार्ट साइलेंस के साथ कुंडली आधारित अलर्ट",
    statusOn: "इस डिवाइस पर चालू",
    statusOff: "इस डिवाइस पर बंद",
    statusPaused: "रोका गया",
    turnOn: "अलर्ट चालू करें",
    turnOff: "बंद करें",
    presetLabel: "अलर्ट स्तर",
    presets: [
      { id: "essential", name: "Essential", desc: "केवल चंद्राष्टम, दशा परिवर्तन व विशेष गोचर", cap: "अधिकतम 1/दिन" },
      { id: "balanced", name: "Balanced", desc: "सुबह का ब्रीफ़ + मुख्य गोचर, चंद्राष्टम व व्रत", cap: "सुझावित · अधिकतम 2/दिन" },
      { id: "full", name: "Full Guide", desc: "शुभ मुहूर्त (20 मि. पहले) और राहुकाल अलर्ट सहित", cap: "अधिकतम 3/दिन" },
    ],
    briefTime: "सुबह के ब्रीफ़ का समय",
    quietHours: "शांत घंटे (Quiet Hours)",
    pause3d: "3 दिन के लिए रोकें",
    pause3dDesc: "अपनी सेटिंग्स खोए बिना 3 दिन का शांत विराम लें",
    pausedUntilLabel: (dt) => `${dt} तक रोका गया`,
    resumeNow: "अभी फिर शुरू करें",
    smartSilenceNote: "स्मार्ट साइलेंस: यदि आप आज पहले ही Today देख चुके हैं, तो अतिरिक्त ब्रीफ़ नहीं भेजा जाएगा।",
    fineTune: "अलग-अलग अलर्ट चुनें",
    sendTest: "टेस्ट अलर्ट भेजें",
    testSent: "टेस्ट अलर्ट भेज दिया गया — अपने नोटिफ़िकेशन देखें।",
    saved: "सहेजा गया",
    iosNote: "iPhone पर अलर्ट पाने के लिए Safari Share से मुहूर्त को Home Screen पर जोड़ें।",
    toggles: [
      { key: "daily", label: "सुबह का मुहूर्त ब्रीफ़" },
      { key: "caution", label: "चंद्राष्टम की रात-पहले सूचना" },
      { key: "transit", label: "विशेष गोचर योग (प्रथम / सप्तम / दशम)" },
      { key: "ritual", label: "एकादशी, पूर्णिमा व पर्व की तैयारी" },
      { key: "chapter", label: "दशा व जीवन अध्याय परिवर्तन" },
      { key: "good", label: "शुभ मुहूर्त (20 मि. पहले)" },
      { key: "rahu", label: "राहुकाल सूचना" },
      { key: "bond", label: "बॉन्ड और युगल शुभ दिन" },
      { key: "events", label: "सहेजे गए कार्यक्रम रिमाइंडर" },
    ],
  },
};

export function PushSection() {
  const { locale } = useLocale();
  const { profileTimezone } = useAppData();
  const l: L = locale === "en" || locale === "hi" ? locale : "te";
  const copy = COPY[l];

  const [status, setStatus] = useState<PushDeviceStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const s = await pushDeviceStatus();
    setStatus(s);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const active = Boolean(status?.subscribed && status?.serverKnowsDevice);
  const pausedUntilDate = status?.pausedUntil && Date.parse(status.pausedUntil) > Date.now()
    ? new Date(status.pausedUntil)
    : null;

  const flash = (msg: string) => {
    setNote(msg);
    window.setTimeout(() => setNote((prev) => (prev === msg ? null : prev)), 3200);
  };

  async function toggleMaster() {
    setBusy(true);
    try {
      if (active) {
        await disablePush();
        setPushChoice("off");
      } else {
        await enablePush(locale, profileTimezone || "Asia/Kolkata", status?.prefs ?? DEFAULT_PREFS);
        setPushChoice("on");
      }
      await refresh();
    } catch (e) {
      flash(e instanceof Error ? e.message : "Could not update alerts");
    } finally {
      setBusy(false);
    }
  }

  async function selectPreset(preset: PushPreset) {
    if (!status) return;
    const nextPrefs = { ...PRESET_PREFS[preset] };
    setStatus({ ...status, preset, prefs: nextPrefs });
    await updatePushSettings({ preset, prefs: nextPrefs }).catch(() => undefined);
    flash(copy.saved);
  }

  async function togglePref(key: keyof PushPrefs) {
    if (!status) return;
    const nextPrefs: PushPrefs = { ...status.prefs, [key]: !status.prefs[key] };
    setStatus({ ...status, prefs: nextPrefs });
    await updatePushSettings({ prefs: nextPrefs }).catch(() => undefined);
    flash(copy.saved);
  }

  async function updateTime(field: "briefLocalTime" | "quietStart" | "quietEnd", val: string) {
    if (!status || !val) return;
    setStatus({ ...status, [field]: val });
    await updatePushSettings({ [field]: val }).catch(() => undefined);
    flash(copy.saved);
  }

  async function togglePause3Days() {
    if (!status) return;
    const next = pausedUntilDate ? null : new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    setStatus({ ...status, pausedUntil: next });
    await updatePushSettings({ pausedUntil: next }).catch(() => undefined);
    flash(copy.saved);
  }

  async function handleTest() {
    setBusy(true);
    try {
      await sendTestPush(locale);
      flash(copy.testSent);
    } catch (e) {
      flash(e instanceof Error ? e.message : "Test failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-line bg-paper p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold-wash text-gold-text">
              {active ? <Bell className="h-4 w-4" aria-hidden /> : <BellOff className="h-4 w-4" aria-hidden />}
            </span>
            <div>
              <h2 className="font-serif text-base font-medium text-ink">{copy.sectionTitle}</h2>
              <p className="mt-0.5 text-xs text-ink-secondary">{copy.sectionSub}</p>
              <p className="mt-1 text-xs font-medium text-gold-text">
                {pausedUntilDate ? copy.statusPaused : active ? copy.statusOn : copy.statusOff}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy || !status?.supported}
            onClick={() => void toggleMaster()}
            className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
              active
                ? "bg-canvas text-ink-secondary ring-1 ring-line hover:text-ink"
                : "bg-gold-button text-white"
            }`}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : active ? copy.turnOff : copy.turnOn}
          </button>
        </div>

        {isIosSafariNotStandalone() ? (
          <p className="mt-3 rounded-xl bg-gold-wash/60 px-3 py-2 text-xs text-ink-secondary">{copy.iosNote}</p>
        ) : null}

        {!status?.standalone ? (
          <div className="mt-3">
            <InstallChip />
          </div>
        ) : null}

        {note ? (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-gold-wash px-3 py-1 text-xs font-medium text-gold-text">
            <Check className="h-3.5 w-3.5" aria-hidden />
            {note}
          </p>
        ) : null}
      </div>

      {active && status ? (
        <div className="space-y-3">
          {/* 3 Intensity Presets */}
          <div className="rounded-2xl border border-line bg-paper p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-tertiary">{copy.presetLabel}</p>
            <div className="mt-2.5 grid grid-cols-1 gap-2">
              {copy.presets.map((p) => {
                const selected = status.preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => void selectPreset(p.id)}
                    className={`flex flex-col rounded-xl border p-3 text-left transition-colors ${
                      selected
                        ? "border-gold-accent bg-gold-wash/50"
                        : "border-line bg-canvas/50 hover:bg-canvas"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-ink">{p.name}</span>
                      <span className="rounded-full bg-paper px-2 py-0.5 text-[0.68rem] font-medium text-gold-text ring-1 ring-line">
                        {p.cap}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-secondary">{p.desc}</p>
                  </button>
                );
              })}
            </div>
            <p className="mt-2.5 text-[0.72rem] leading-relaxed text-ink-tertiary">{copy.smartSilenceNote}</p>
          </div>

          {/* Timing & Quiet Hours */}
          <div className="rounded-2xl border border-line bg-paper p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="muh-brief-time" className="text-sm font-medium text-ink">
                {copy.briefTime}
              </label>
              <input
                id="muh-brief-time"
                type="time"
                value={status.briefLocalTime}
                onChange={(e) => void updateTime("briefLocalTime", e.target.value)}
                className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-sm text-ink"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              <span className="text-sm font-medium text-ink">{copy.quietHours}</span>
              <div className="flex items-center gap-2">
                <input
                  aria-label="Quiet hours start"
                  type="time"
                  value={status.quietStart}
                  onChange={(e) => void updateTime("quietStart", e.target.value)}
                  className="rounded-lg border border-line bg-canvas px-2 py-1 text-xs text-ink"
                />
                <span className="text-xs text-ink-tertiary">–</span>
                <input
                  aria-label="Quiet hours end"
                  type="time"
                  value={status.quietEnd}
                  onChange={(e) => void updateTime("quietEnd", e.target.value)}
                  className="rounded-lg border border-line bg-canvas px-2 py-1 text-xs text-ink"
                />
              </div>
            </div>

            {/* One-tap Pause for 3 days */}
            <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
              <div>
                <p className="text-sm font-medium text-ink">
                  {pausedUntilDate
                    ? copy.pausedUntilLabel(pausedUntilDate.toLocaleDateString(l === "en" ? "en-IN" : l === "hi" ? "hi-IN" : "te-IN", { month: "short", day: "numeric" }))
                    : copy.pause3d}
                </p>
                <p className="text-xs text-ink-tertiary">{copy.pause3dDesc}</p>
              </div>
              <button
                type="button"
                onClick={() => void togglePause3Days()}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  pausedUntilDate
                    ? "bg-gold-button text-white"
                    : "bg-canvas text-ink-secondary ring-1 ring-line hover:text-ink"
                }`}
              >
                {pausedUntilDate ? copy.resumeNow : copy.pause3d}
              </button>
            </div>
          </div>

          {/* Collapsible Fine-Tune & Test */}
          <div className="rounded-2xl border border-line bg-paper p-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="text-xs font-semibold text-gold-text underline-offset-2 hover:underline"
              >
                {copy.fineTune} {showAdvanced ? "▲" : "▼"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleTest()}
                className="rounded-full bg-canvas px-3 py-1.5 text-xs font-medium text-ink-secondary ring-1 ring-line transition-colors hover:text-gold-text disabled:opacity-50"
              >
                {copy.sendTest}
              </button>
            </div>

            {showAdvanced ? (
              <div className="mt-3 divide-y divide-line border-t border-line pt-2">
                {copy.toggles.map((item) => {
                  const on = Boolean(status.prefs[item.key]);
                  return (
                    <SettingsRow
                      key={item.key}
                      title={item.label}
                      trailing={
                        <button
                          type="button"
                          role="switch"
                          aria-checked={on}
                          onClick={() => void togglePref(item.key)}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                            on ? "bg-gold-button" : "bg-line"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              on ? "translate-x-6" : "translate-x-1"
                            }`}
                          />
                        </button>
                      }
                    />
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
