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

type SpecRow = { label: string; value: string; meaning: string };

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

  const bestSlot =
    day.slots?.find((s) => s.kind !== "blocked" && s.is_best) ??
    day.slots?.find((s) => s.kind !== "blocked");

  const chartRows: SpecRow[] = [
    ...(bestSlot?.vedic?.lagna_sign
      ? [
          {
            label: SPEC_LABELS.risingWindow[lang],
            value: bestSlot.vedic.lagna_house
              ? `${bestSlot.vedic.lagna_sign} (House ${bestSlot.vedic.lagna_house})`
              : bestSlot.vedic.lagna_sign,
            meaning:
              lang === "te"
                ? "మీ ఉత్తమ వేళలో మీ జాతకానికి అనుకూలంగా ఉదయించే రాశి"
                : lang === "hi"
                  ? "आपके श्रेष्ठ समय के दौरान आपके चार्ट के अनुकूल उदित राशि"
                  : "Favorable rising sign aligned with your chart during your top window",
          },
        ]
      : []),
    ...(bestSlot?.vedic?.hora_lord
      ? [
          {
            label: SPEC_LABELS.planetaryHour[lang],
            value: bestSlot.vedic.hora_lord,
            meaning:
              lang === "te"
                ? "మీ జాతకంలో శుభ ఫలితాలు ఇచ్చే గ్రహ హోరా"
                : lang === "hi"
                  ? "आपके चार्ट में सहयोगी भूमिका निभाने वाले ग्रह की होरा"
                  : "Planetary hour ruled by a supportive planet for your chart",
          },
        ]
      : []),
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
  ];

  const skyRows: SpecRow[] = [
    {
      label: SPEC_LABELS.tithi[lang],
      value: day.tithi || "—",
      meaning:
        day.paksha === "shukla"
          ? lang === "te" ? "శుక్ల పక్షం (వెన్నెల — పెరుగుదల వేళ)" : lang === "hi" ? "शुक्ल पक्ष (बढ़ता चंद्रमा — वृद्धि का समय)" : "Waxing lunar fortnight — building & growth"
          : lang === "te" ? "కృష్ణ పక్షం — పూర్తి చేయడానికి, సమీక్షకు అనుకూలం" : lang === "hi" ? "कृष्ण पक्ष — समापन व समीक्षा के लिए अनुकूल" : "Waning lunar fortnight — finishing & clearing",
    },
    {
      label: SPEC_LABELS.nakshatra[lang],
      value: day.nakshatra || "—",
      meaning: day.birth_star
        ? lang === "te" ? "మీ జన్మ నక్షత్రం — ప్రశాంతంగా, ఆత్మపరిశీలనతో గడపండి" : lang === "hi" ? "आपका जन्म नक्षत्र — शांत व संतुलित गति रखें" : "Your natal Moon star — steady personal rhythm"
        : lang === "te" ? "ఈరోజు చంద్రుడు సంచరించే నక్షత్రం" : lang === "hi" ? "आज चंद्रमा का गोचर नक्षत्र" : "Today's lunar mansion governing the day's tone",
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
          ? "మీ నగరం ప్రకారం అసలైన సూర్యోదయ-అస్తమయ సమయాలు"
          : lang === "hi"
            ? "आपके शहर के अनुसार वास्तविक सूर्योदय व सूर्यास्त"
            : "True local sunrise & sunset anchoring every window",
    },
  ];

  const renderSection = (title: string, rows: SpecRow[]) => (
    <div className="space-y-2">
      <p className="t-eyebrow">{title}</p>
      <dl className="grid gap-2 sm:grid-cols-2">
        {rows.map((r) => (
          <div key={r.label} className="rounded-xl bg-canvas px-3 py-2.5 ring-1 ring-line">
            <dt className="t-meta">{r.label}</dt>
            <dd className="mt-0.5 text-sm font-semibold text-ink">{r.value}</dd>
            <p className="t-meta mt-0.5 leading-snug">{r.meaning}</p>
          </div>
        ))}
      </dl>
    </div>
  );

  return (
    <section className="rounded-[var(--radius-card)] bg-paper shadow-card ring-1 ring-line">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        data-testid="vedic-specs-toggle"
        className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-sunken/60"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <Sparkle size={16} weight="duotone" className="shrink-0 text-gold-text" aria-hidden />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">{CAL_UI.vedicSpecs[lang]}</p>
            <p className="t-meta truncate">{CAL_UI.vedicSpecsHint[lang]}</p>
          </div>
        </div>
        <CaretDown
          size={16}
          weight="bold"
          className={cn("shrink-0 text-ink-tertiary transition-transform duration-200", open && "rotate-180")}
          aria-hidden
        />
      </button>

      {open ? (
        <div className="space-y-4 border-t border-line px-4 py-3.5" data-testid="vedic-specs-body">
          {renderSection(CAL_UI.specsChartSection[lang], chartRows)}
          {renderSection(CAL_UI.specsSkySection[lang], skyRows)}
        </div>
      ) : null}
    </section>
  );
}
