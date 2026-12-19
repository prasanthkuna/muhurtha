"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { GrahaIcon, grahaLang, type GrahaId, type GrahaLang } from "@/components/celestial/graha-icon";
import { Surface } from "@/components/ui/surface";
import { cn } from "@/components/ui/cn";
import {
  PNAME_L,
  SHORT_ROOMS_L,
  SIGNS_L,
  synthesizePlanetStory,
  type ChartModel,
  type ChartPlanet,
  type Dignity,
} from "@/lib/kundli-engine";

const UI: Record<
  GrahaLang,
  {
    eyebrow: string;
    title: string;
    hint: string;
    house: (n: number) => string;
    rules: string;
    aspects: string;
    best: string;
    watch: string;
    showOnChart: string;
    retro: string;
    combust: string;
    dignity: Record<Dignity, string | null>;
  }
> = {
  en: {
    eyebrow: "Navagraha",
    title: "Your 9 Grahas",
    hint: "Where each planet sits in your chart, its strength, and what it does for you.",
    house: (n) => `House ${n}`,
    rules: "Rules",
    aspects: "Looks at",
    best: "Strength",
    watch: "Watch for",
    showOnChart: "Highlight on chart",
    retro: "Retro",
    combust: "Combust",
    dignity: {
      exalted: "Exalted",
      own: "Own sign",
      friendly: "Friendly",
      neutral: null,
      enemy: "Challenged",
      debilitated: "Debilitated",
    },
  },
  te: {
    eyebrow: "నవగ్రహాలు",
    title: "మీ 9 గ్రహాలు",
    hint: "మీ జాతకంలో ప్రతి గ్రహం ఉన్న స్థానం, బలం మరియు అది మీకు ఇచ్చే ఫలితం.",
    house: (n) => `${n}వ భావం`,
    rules: "అధిపత్యం",
    aspects: "దృష్టి",
    best: "బలం",
    watch: "జాగ్రత్త",
    showOnChart: "చక్రంలో చూడండి",
    retro: "వక్రం",
    combust: "అస్తంగతం",
    dignity: {
      exalted: "ఉచ్చ",
      own: "స్వక్షేత్రం",
      friendly: "మిత్రక్షేత్రం",
      neutral: null,
      enemy: "శత్రుక్షేత్రం",
      debilitated: "నీచ",
    },
  },
  hi: {
    eyebrow: "नवग्रह",
    title: "आपके 9 ग्रह",
    hint: "कुंडली में हर ग्रह की स्थिति, बल और आपके जीवन में उसकी भूमिका।",
    house: (n) => `भाव ${n}`,
    rules: "स्वामी",
    aspects: "दृष्टि",
    best: "ताकत",
    watch: "ध्यान रखें",
    showOnChart: "कुंडली में देखें",
    retro: "वक्री",
    combust: "अस्त",
    dignity: {
      exalted: "उच्च",
      own: "स्वराशि",
      friendly: "मित्र राशि",
      neutral: null,
      enemy: "शत्रु राशि",
      debilitated: "नीच",
    },
  },
};

function dignityClass(d: Dignity): string {
  if (d === "exalted" || d === "own") return "bg-success-wash text-success-ink";
  if (d === "debilitated" || d === "enemy") return "bg-warning-wash text-warning-ink";
  return "bg-sunken text-ink-secondary";
}

export function GrahasSection({
  model,
  locale,
  onFocusPlanet,
}: {
  model: ChartModel;
  locale: string;
  onFocusPlanet?: (planet: ChartPlanet) => void;
}) {
  const lang = grahaLang(locale);
  const ui = UI[lang];
  const [expanded, setExpanded] = useState<GrahaId | null>(null);

  if (!model.planets.length) return null;

  return (
    <Surface id="grahas" className="space-y-3" data-testid="you-grahas">
      <div>
        <p className="t-eyebrow">{ui.eyebrow}</p>
        <h2 className="t-h2 mt-0.5">{ui.title}</h2>
        <p className="t-muted mt-1">{ui.hint}</p>
      </div>

      <ul className="divide-y divide-line border-t border-line">
        {model.planets.map((p) => {
          const isOpen = expanded === p.graha;
          const story = synthesizePlanetStory(model, p.graha, lang);
          const digLabel = ui.dignity[p.dignity];
          const room = SHORT_ROOMS_L[lang][p.house - 1] ?? "";
          const sign = SIGNS_L[lang][p.sign] ?? "";

          return (
            <li key={p.graha} className="py-2.5">
              <button
                type="button"
                onClick={() => setExpanded(isOpen ? null : p.graha)}
                aria-expanded={isOpen}
                className="flex w-full items-start gap-3 text-left"
              >
                <div className="mt-0.5 shrink-0">
                  <GrahaIcon graha={p.graha} size={28} decorative />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold text-ink">
                      {PNAME_L[lang][p.graha]}
                    </span>
                    <span className="text-xs text-ink-secondary">
                      {sign} · {ui.house(p.house)}
                      {room ? ` (${room})` : ""}
                      {p.degree != null ? ` · ${p.degree.toFixed(1)}°` : ""}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {digLabel ? (
                      <span className={cn("rounded-full px-2 py-0.5 text-meta font-semibold", dignityClass(p.dignity))}>
                        {digLabel}
                      </span>
                    ) : null}
                    {p.retro ? (
                      <span className="rounded-full bg-gold-wash px-2 py-0.5 text-meta font-semibold text-gold-text">
                        {ui.retro}
                      </span>
                    ) : null}
                    {p.combust ? (
                      <span className="rounded-full bg-warn-soft px-2 py-0.5 text-meta font-semibold text-warn-text">
                        {ui.combust}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                    {story.job}
                  </p>
                </div>
                <ChevronDown
                  className={cn(
                    "mt-1 h-4 w-4 shrink-0 text-ink-tertiary transition-transform duration-200",
                    isOpen && "rotate-180",
                  )}
                  aria-hidden
                />
              </button>

              {isOpen ? (
                <div className="mt-2.5 ml-10 space-y-2 rounded-2xl bg-sunken/60 p-3 text-xs leading-relaxed">
                  <p className="text-ink">{story.doing}</p>
                  <p className="text-ink-secondary">
                    <span className="font-semibold text-gold-text">{ui.best}: </span>
                    {story.best}
                  </p>
                  <p className="text-ink-secondary">
                    <span className="font-semibold text-ink">{ui.watch}: </span>
                    {story.watch}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-line/70">
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-ink-tertiary">
                      {p.rules.length > 0 ? (
                        <span>
                          {ui.rules}: {p.rules.map((h) => `H${h}`).join(", ")}
                        </span>
                      ) : null}
                      {p.aspects.length > 0 ? (
                        <span>
                          {ui.aspects}: {p.aspects.map((h) => `H${h}`).join(", ")}
                        </span>
                      ) : null}
                    </div>
                    {onFocusPlanet ? (
                      <button
                        type="button"
                        onClick={() => onFocusPlanet(p)}
                        className="font-semibold text-gold-text hover:underline"
                      >
                        {ui.showOnChart} ↑
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </Surface>
  );
}
