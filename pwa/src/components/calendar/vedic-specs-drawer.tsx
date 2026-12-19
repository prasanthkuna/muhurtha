"use client";

import { useState } from "react";
import { CaretDown, Sparkle } from "@phosphor-icons/react";
import { cn } from "@/components/ui/cn";
import type { CalDay } from "@/lib/bond";
import {
  CAL_UI,
  SPEC_LABELS,
  VARA_LORDS,
  chandraMeaning,
  taraMeaning,
  type CalLang,
} from "@/lib/calendar-copy";
import { fmtTime, type ClockFmt } from "@/lib/calendar-ics";

export function VedicSpecsDrawer({
  day,
  clockFmt,
  lang,
}: {
  day: CalDay;
  clockFmt: ClockFmt;
  lang: CalLang;
}) {
  const [open, setOpen] = useState(false);
  const vara = VARA_LORDS[day.weekday] ?? VARA_LORDS[0]!;
  const sunriseStr = day.sunrise ? fmtTime(day.sunrise, clockFmt) : "—";
  const sunsetStr = day.sunset ? fmtTime(day.sunset, clockFmt) : "—";

  const rows: Array<{ label: string; value: string; meaning: string; highlight?: boolean }> = [
    {
      label: SPEC_LABELS.tithi[lang],
      value: day.tithi || "—",
      meaning:
        day.paksha === "shukla"
          ? lang === "te" ? "శుక్ల పక్షం (వెన్నెల — పెరుగుదల వేళ)" : lang === "hi" ? "शुक्ल पक्ष (बढ़ता चंद्रमा — वृद्धि का समय)" : "Waxing lunar fortnight — building & growth"
          : lang === "te" ? "కృష్ణ పక్షం — పూర్తి చేయడానికి, విశ్లేషణకు అనుకూలం" : lang === "hi" ? "कृष्ण पक्ष — समापन व समीक्षा के लिए अनुकूल" : "Waning lunar fortnight — finishing & clearing",
    },
    {
      label: SPEC_LABELS.nakshatra[lang],
      value: day.nakshatra || "—",
      meaning: day.birth_star
        ? lang === "te" ? "మీ జన్మ నక్షత్రం — ప్రశాంతంగా, ఆత్మపరిశీలనతో గడపండి" : lang === "hi" ? "आपका जन्म नक्षत्र — शांत व संतुलित गति रखें" : "Your natal Moon star — steady personal rhythm"
        : lang === "te" ? "ఈరోజు చంద్రుడు సంచరించే నక్షత్రం" : lang === "hi" ? "आज चंद्रमा का गोचर नक्षत्र" : "Today's lunar mansion governing the day's tone",
    },
    {
      label: SPEC_LABELS.tarabala[lang],
      value: day.tara ?? "—",
      meaning: taraMeaning(day.tara, day.tara_support, lang),
    },
    {
      label: SPEC_LABELS.chandrabala[lang],
      value: day.chandra_house ? `House ${day.chandra_house}` : "—",
      meaning: chandraMeaning(day.chandra_house, day.chandra_support, lang),
    },
    {
      label: SPEC_LABELS.varaLord[lang],
      value: vara.name[lang],
      meaning: vara.meaning[lang],
    },
    ...(day.yoga || day.karana
      ? [
          {
            label: SPEC_LABELS.yogaKarana[lang],
            value: [day.yoga, day.karana].filter(Boolean).join(" · "),
            meaning:
              lang === "te"
                ? "సూర్య-చంద్రుల కలయిక (యోగం) మరియు అర్ధ తిథి (కరణం)"
                : lang === "hi"
                  ? "सूर्य-चंद्र योग और अर्ध-तिथि (करण)"
                  : "Sun-Moon angular yoga and half-tithi karana",
          },
        ]
      : []),
    {
      label: SPEC_LABELS.sunWindow[lang],
      value: `${sunriseStr} / ${sunsetStr}`,
      meaning:
        lang === "te"
          ? "మీ ప్రదేశం ప్రకారం అసలైన సూర్యోదయ-అస్తమయ సమయాలు"
          : lang === "hi"
            ? "आपके स्थान के अनुसार वास्तविक सूर्योदय व सूर्यास्त"
            : "Local solar anchor used to compute every slot above",
    },
    ...(day.festival_info
      ? [
          {
            label: SPEC_LABELS.festival[lang],
            value: day.festival_info.name[lang],
            meaning:
              day.festival_info.kind === "vrat"
                ? lang === "te" ? "వ్రతం / ఉపవాస పవిత్ర దినం" : lang === "hi" ? "व्रत व साधना का पवित्र दिन" : "Sacred observance / vrata day"
                : lang === "te" ? "పండుగ / విశేష దినం" : lang === "hi" ? "पर्व व उत्सव का दिन" : "Auspicious festival observance",
            highlight: true,
          },
        ]
      : []),
  ];

  const compactSummary = [day.tithi, day.nakshatra, day.tara ? `${day.tara} Tara` : null].filter(Boolean).join(" · ");

  return (
    <section className="rounded-[var(--radius-card)] bg-paper ring-1 ring-line shadow-card overflow-hidden" data-testid="vedic-specs-drawer">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        data-testid="vedic-specs-toggle"
        className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-sunken/60"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Sparkle size={15} weight="duotone" className="shrink-0 text-gold-text" aria-hidden />
            <span className="text-sm font-semibold text-ink">{CAL_UI.vedicSpecs[lang]}</span>
            <span className="t-meta hidden sm:inline">· {CAL_UI.vedicSpecsHint[lang]}</span>
          </div>
          <p className="t-meta mt-0.5 truncate">{compactSummary}</p>
        </div>
        <CaretDown
          size={18}
          weight="bold"
          className={cn("shrink-0 text-ink-tertiary transition-transform duration-200", open && "rotate-180 text-gold-text")}
          aria-hidden
        />
      </button>

      {open ? (
        <div className="divide-y divide-line border-t border-line px-4 py-1" data-testid="vedic-specs-body">
          {rows.map((r) => (
            <div key={r.label} className="py-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="t-meta font-medium text-ink-secondary">{r.label}</span>
                <span
                  className={cn(
                    "text-sm font-semibold text-right tabular-nums",
                    r.highlight ? "text-cal-sacred-ink" : "text-ink",
                  )}
                >
                  {r.value}
                </span>
              </div>
              <p className="t-meta mt-0.5">{r.meaning}</p>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
