"use client";

import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { GrahaIcon } from "@/components/celestial/graha-icon";
import { L } from "@/components/forecast/bits";
import { Surface } from "@/components/ui/surface";
import { cn } from "@/components/ui/cn";
import type { Forecast } from "@/lib/forecast-types";

type Lang = "en" | "te" | "hi";

const UI: Record<
  Lang,
  {
    eyebrow: string;
    title: string;
    activeBadge: string;
    clearBadge: string;
    clearRunway: (years: number, fromLabel: string) => string;
    clearAdvice: string;
    activeAdvice: string;
    pastLabel: string;
    pastHint: string;
    phasesToggle: (open: boolean) => string;
    phasesTitle: string;
    phases: {
      name: string;
      house: string;
      focus: string;
    }[];
  }
> = {
  en: {
    eyebrow: "Sade Sati · 7.5-year cycle",
    title: "Shani's long test",
    activeBadge: "Active now",
    clearBadge: "Clear runway",
    clearRunway: (y, from) =>
      y > 0
        ? `About ${y} ${y === 1 ? "year" : "years"} of clear runway until ${from}.`
        : `Next cycle starts around ${from}.`,
    clearAdvice:
      "You are outside Sade Sati right now—an ideal stretch to build savings, skills, and steady foundations before Saturn returns to your Moon.",
    activeAdvice:
      "Focus on steady execution, clean finances, and health routines. Saturn rewards patient, visible work and strips away shortcuts.",
    pastLabel: "Last completed cycle (cross-check)",
    pastHint: "Look back at those years—what felt slow then built your current resilience.",
    phasesToggle: (open) => (open ? "Hide 3-phase breakdown" : "See next cycle's 3 phases"),
    phasesTitle: "Upcoming 3 phases (~2.5 yrs each)",
    phases: [
      {
        name: "Rising (Udaya)",
        house: "12th from Moon",
        focus: "Pruning clutter, rising expenses or relocation, setting new discipline.",
      },
      {
        name: "Peak (Shikhar)",
        house: "Over Moon",
        focus: "Deep personal reset—responsibility jumps, illusions drop, clarity sharpens.",
      },
      {
        name: "Setting (Asta)",
        house: "2nd from Moon",
        focus: "Stabilizing money, family structure, and locking in the gains you earned.",
      },
    ],
  },
  te: {
    eyebrow: "ఏలినాటి శని · 7.5 ఏళ్ల చక్రం",
    title: "శని యొక్క దీర్ఘ పరీక్ష",
    activeBadge: "ఇప్పుడు నడుస్తోంది",
    clearBadge: "ప్రశాంత కాలం",
    clearRunway: (y, from) =>
      y > 0
        ? `${from} వరకు సుమారు ${y} ఏళ్ల పాటు ఏలినాటి శని లేదు.`
        : `తర్వాతి చక్రం ${from} సమయంలో మొదలవుతుంది.`,
    clearAdvice:
      "ఇప్పుడు మీరు ఏలినాటి శని బయట ఉన్నారు—పొదుపు, నైపుణ్యాలు, స్థిరమైన పునాదులు నిర్మించుకోవడానికి ఇది చాలా అనుకూల సమయం.",
    activeAdvice:
      "నిలకడైన కృషి, స్పష్టమైన ఆర్థిక ప్రణాళిక, ఆరోగ్య క్రమశిక్షణపై దృష్టి పెట్టండి. అడ్డదారులు కాకుండా ఓపికైన పనికే శని గొప్ప ఫలితం ఇస్తారు.",
    pastLabel: "గతంలో పూర్తయిన చక్రం (సరిచూసుకోండి)",
    pastHint: "ఆ ఏళ్లను ఒకసారి గుర్తుచేసుకోండి—అప్పుడు కష్టంగా అనిపించినవే మీకు ఈరోజు బలాన్ని ఇచ్చాయి.",
    phasesToggle: (open) => (open ? "3 దశల వివరాలు మూసివేయండి" : "తర్వాతి చక్రంలోని 3 దశలు చూడండి"),
    phasesTitle: "రాబోయే 3 దశలు (ఒక్కొక్కటి ~2.5 ఏళ్లు)",
    phases: [
      {
        name: "ఉదయ దశ (ప్రారంభం)",
        house: "చంద్రుని నుంచి 12వది",
        focus: "అనవసర ఖర్చులు తగ్గించడం, మార్పులు, కొత్త క్రమశిక్షణ మొదలుపెట్టడం.",
      },
      {
        name: "శిఖర దశ (ప్రధానం)",
        house: "జన్మ రాశిపై",
        focus: "బాధ్యతలు పెరుగుతాయి; వ్యక్తిగత స్పష్టత, నిజమైన బలం బయటపడతాయి.",
      },
      {
        name: "అస్తమయ దశ (ముగింపు)",
        house: "చంద్రుని నుంచి 2వది",
        focus: "ఆర్థిక స్థిరత్వం, కుటుంబ బలం, మీరు సంపాదించిన ఫలితాలను నిలబెట్టుకోవడం.",
      },
    ],
  },
  hi: {
    eyebrow: "साढ़ेसाती · 7.5 वर्ष का चक्र",
    title: "शनि की लंबी परीक्षा",
    activeBadge: "अभी सक्रिय",
    clearBadge: "साफ़ रास्ता",
    clearRunway: (y, from) =>
      y > 0
        ? `${from} तक लगभग ${y} साल साढ़ेसाती से मुक्त समय है।`
        : `अगला चक्र ${from} के आसपास शुरू होगा।`,
    clearAdvice:
      "अभी आप साढ़ेसाती से बाहर हैं—बचत, कौशल और मज़बूत नींव बनाने के लिए यह बहुत अच्छा समय है।",
    activeAdvice:
      "स्थिर मेहनत, साफ़ वित्तीय अनुशासन और सेहत की दिनचर्या पर ध्यान दें। शनि धैर्य के काम का टिकाऊ फल देते हैं।",
    pastLabel: "पिछला पूरा चक्र (जाँचें)",
    pastHint: "उन सालों को याद करें—तब जो धीमा लगा, उसी ने आपकी आज की मज़बूती बनाई।",
    phasesToggle: (open) => (open ? "3 चरण छिपाएँ" : "अगले चक्र के 3 चरण देखें"),
    phasesTitle: "आने वाले 3 चरण (हर चरण ~2.5 साल)",
    phases: [
      {
        name: "उदय चरण (शुरुआत)",
        house: "चंद्र से 12वाँ भाव",
        focus: "ग़ैर-ज़रूरी चीज़ों की छँटाई, स्थान या ख़र्च में बदलाव और नया अनुशासन।",
      },
      {
        name: "शिखर चरण (मुख्य)",
        house: "चंद्र राशि पर",
        focus: "ज़िम्मेदारी बढ़ती है; भीतर से स्पष्टता और असल ताक़त निखरती है।",
      },
      {
        name: "अस्त चरण (समापन)",
        house: "चंद्र से 2रा भाव",
        focus: "पैसों और परिवार में स्थिरता, और की गई मेहनत का पक्का परिणाम।",
      },
    ],
  },
};

function fmtMonthYear(ms: number, lang: Lang): string {
  const loc = lang === "te" ? "te-IN" : lang === "hi" ? "hi-IN" : "en-US";
  try {
    return new Intl.DateTimeFormat(loc, { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 7);
  }
}

function parseIso(s?: string | null): number | null {
  if (!s) return null;
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? ms : null;
}

export function SadeSatiCard({ forecast, locale }: { forecast: Forecast; locale: string }) {
  const lang: Lang = locale === "te" || locale === "hi" ? locale : "en";
  const ui = UI[lang];
  const [openPhases, setOpenPhases] = useState(false);

  const ss = forecast.sadeSati;
  const nextFromMs = parseIso(ss.nextFrom);
  const nextToMs = parseIso(ss.nextTo);

  // Real past Sade Sati cycle from backend forecast.past (if any occurred in last 25 yrs)
  const pastCycle = useMemo(() => {
    const hit = forecast.past.find(
      (p) =>
        p.from &&
        p.to &&
        /shani crossed|around your moon|sade/i.test(p.why),
    );
    if (!hit?.from || !hit?.to) return null;
    const s = parseIso(hit.from);
    const e = parseIso(hit.to);
    if (s == null || e == null) return null;
    return {
      range: `${fmtMonthYear(s, lang)} – ${fmtMonthYear(e, lang)}`,
      text: hit.text,
    };
  }, [forecast.past, lang]);

  // Split real [nextFrom, nextTo] span into the 3 equal ~2.5-year Sade Sati transits
  const phaseRanges = useMemo(() => {
    if (nextFromMs == null || nextToMs == null || nextToMs <= nextFromMs) return null;
    const span = nextToMs - nextFromMs;
    const p1End = nextFromMs + span / 3;
    const p2End = nextFromMs + (span * 2) / 3;
    return [
      `${fmtMonthYear(nextFromMs, lang)} – ${fmtMonthYear(p1End, lang)}`,
      `${fmtMonthYear(p1End, lang)} – ${fmtMonthYear(p2End, lang)}`,
      `${fmtMonthYear(p2End, lang)} – ${fmtMonthYear(nextToMs, lang)}`,
    ];
  }, [nextFromMs, nextToMs, lang]);

  const runwayYears = useMemo(() => {
    if (ss.on || nextFromMs == null) return null;
    const diffYears = (nextFromMs - Date.now()) / (365.25 * 86400000);
    return Math.max(0, Math.round(diffYears));
  }, [ss.on, nextFromMs]);

  return (
    <Surface
      variant={ss.on ? "card" : "outline"}
      className="space-y-3"
      data-testid="you-sade-sati"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <GrahaIcon graha="Saturn" size={26} decorative />
          <div>
            <p className="t-eyebrow">{ui.eyebrow}</p>
            <h2 className="t-h2">{ui.title}</h2>
          </div>
        </div>
        <span
          className={cn(
            "rounded-full px-2.5 py-1 text-meta font-semibold",
            ss.on ? "bg-gold-wash text-gold-text" : "bg-success-wash text-success-ink",
          )}
        >
          {ss.on ? ui.activeBadge : ui.clearBadge}
        </span>
      </div>

      {/* Main status + practical guidance */}
      {ss.on ? (
        <div className="space-y-1.5">
          <p className="t-body font-medium text-ink">
            <L tri={ss.line} />
          </p>
          <p className="t-muted">{ui.activeAdvice}</p>
        </div>
      ) : (
        <div className="space-y-1.5">
          <p className="t-body font-medium text-ink">
            {nextFromMs != null && runwayYears != null ? (
              ui.clearRunway(runwayYears, fmtMonthYear(nextFromMs, lang))
            ) : (
              <L tri={ss.line} />
            )}
          </p>
          <p className="t-muted">{ui.clearAdvice}</p>
        </div>
      )}

      {/* Past completed cycle for cross-check (only when real backend data has it) */}
      {pastCycle ? (
        <div className="rounded-2xl bg-sunken/70 p-3 space-y-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="t-meta font-semibold text-gold-text">{ui.pastLabel}</p>
            <span className="t-meta font-medium text-ink">{pastCycle.range}</span>
          </div>
          <p className="text-xs leading-relaxed text-ink">
            <L tri={pastCycle.text} />
          </p>
          <p className="text-xs text-ink-tertiary">{ui.pastHint}</p>
        </div>
      ) : null}

      {/* Collapsible 3-phase breakdown for upcoming cycle (when real nextFrom & nextTo exist) */}
      {phaseRanges ? (
        <div className="border-t border-line pt-2">
          <button
            type="button"
            onClick={() => setOpenPhases((o) => !o)}
            aria-expanded={openPhases}
            className="flex min-h-10 w-full items-center justify-between gap-2 text-left text-xs font-semibold text-gold-text"
          >
            <span>{ui.phasesToggle(openPhases)}</span>
            <ChevronDown
              className={cn("h-4 w-4 transition-transform duration-200", openPhases && "rotate-180")}
              aria-hidden
            />
          </button>

          {openPhases ? (
            <div className="mt-2 space-y-2">
              <p className="t-meta font-medium">{ui.phasesTitle}</p>
              <ol className="space-y-2">
                {ui.phases.map((phase, idx) => (
                  <li
                    key={phase.name}
                    className="rounded-2xl border border-line bg-paper p-3"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-xs font-semibold text-ink">
                        {idx + 1}. {phase.name}
                      </p>
                      <span className="t-meta font-medium text-gold-text">
                        {phaseRanges[idx]}
                      </span>
                    </div>
                    <p className="t-meta mt-0.5">{phase.house}</p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                      {phase.focus}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </div>
      ) : null}
    </Surface>
  );
}
