"use client";

import { useId, useMemo, useState, type KeyboardEvent, type MouseEvent } from "react";
import {
  ALL_GRAHAS,
  GRAHA_ABBR,
  GrahaIcon,
  GrahaOrbShape,
  grahaLang,
  type GrahaId,
  type GrahaLang,
} from "@/components/celestial/graha-icon";
import { cn } from "@/components/ui/cn";
import {
  LENS_LABEL_L,
  PNAME_L,
  ROOMS_L,
  SHORT_ROOMS_L,
  SIGNS_L,
  lensHouses,
  signOfHouse,
  synthesizeLensVerdict,
  synthesizePlanetStory,
  synthesizeRoomStory,
  synthesizeTourSteps,
  type ChartModel,
  type ChartPlanet,
  type LensId,
} from "@/lib/kundli-engine";
import type { Highlight } from "./rashi-chart";

type Mode = "plain" | "classic";
type Layout = "south" | "north";

const UI: Record<
  GrahaLang,
  {
    plain: string;
    classic: string;
    south: string;
    north: string;
    startHere: string;
    lagna: string;
    moonAnchor: string;
    strength: string;
    tour: string;
    tourNext: string;
    tourClose: string;
    step: string;
    allGrahas: string;
    tapHint: string;
    owns: string;
    looksAt: string;
    sitsIn: string;
    influence: string;
    close: string;
    house: string;
    exalted: string;
    own: string;
    debilitated: string;
    retro: string;
    combust: string;
    empty: string;
    legendOwns: string;
    legendAspect: string;
    legendTint: string;
    legendTransit: string;
    why: string;
    shadow: string;
    lever: string;
    ruledBy: string;
    bestLbl: string;
    watchLbl: string;
    doingLbl: string;
    chartAria: string;
  }
> = {
  en: {
    plain: "Plain Rooms",
    classic: "Classic",
    south: "South",
    north: "North",
    startHere: "You start here · Lagna",
    lagna: "Lagna",
    moonAnchor: "Moon chart",
    strength: "Show strength & transit tint",
    tour: "Read my chart · 20 sec",
    tourNext: "Next",
    tourClose: "Done",
    step: "Step",
    allGrahas: "Nine grahas · tap one",
    tapHint: "Tap any room or planet",
    owns: "Owns",
    looksAt: "Looks at",
    sitsIn: "Sits in",
    influence: "Influence view",
    close: "Show full chart",
    house: "House",
    exalted: "Exalted",
    own: "Own sign",
    debilitated: "Debilitated",
    retro: "Retrograde",
    combust: "Combust",
    empty: "Empty room",
    legendOwns: "Dashed gold = rooms it owns",
    legendAspect: "Dot = rooms it looks at",
    legendTint: "Gold glow = strong / yoga room",
    legendTransit: "Amber outline = active period / transit",
    why: "Why: the chart chain",
    shadow: "Watch-out",
    lever: "Work with it",
    ruledBy: "Ruled by",
    bestLbl: "At its best",
    watchLbl: "Watch for",
    doingLbl: "What it's doing in this chart",
    chartAria: "Interactive birth chart",
  },
  te: {
    plain: "సులభ గదులు",
    classic: "సంప్రదాయం",
    south: "దక్షిణం",
    north: "ఉత్తరం",
    startHere: "మీరు ఇక్కడ మొదలవుతారు · లగ్నం",
    lagna: "లగ్నం",
    moonAnchor: "చంద్ర జాతకం",
    strength: "బలం & గోచార రంగు చూపించండి",
    tour: "నా జాతకం చదవండి · 20 సెకన్లు",
    tourNext: "తర్వాత",
    tourClose: "పూర్తి",
    step: "దశ",
    allGrahas: "తొమ్మిది గ్రహాలు · ఒకదాన్ని తాకండి",
    tapHint: "ఏ గదినైనా, ఏ గ్రహాన్నైనా తాకండి",
    owns: "అధిపతి",
    looksAt: "చూస్తుంది",
    sitsIn: "ఉన్నది",
    influence: "ప్రభావ దృశ్యం",
    close: "పూర్తి జాతకం చూపించండి",
    house: "భావం",
    exalted: "ఉచ్చం",
    own: "స్వక్షేత్రం",
    debilitated: "నీచం",
    retro: "వక్రం",
    combust: "అస్తంగతం",
    empty: "ఖాళీ గది",
    legendOwns: "గీతల బంగారం = తన గదులు",
    legendAspect: "చుక్క = చూసే గదులు",
    legendTint: "బంగారు వెలుగు = బలమైన / యోగ గది",
    legendTransit: "నారింజ అంచు = ప్రస్తుత దశ / గోచారం",
    why: "ఎందుకు: జాతకంలోని కారణాల గొలుసు",
    shadow: "గమనించాల్సింది",
    lever: "దీన్ని ఇలా వాడుకోండి",
    ruledBy: "అధిపతి",
    bestLbl: "బలంగా ఉన్నప్పుడు",
    watchLbl: "గమనించాల్సింది",
    doingLbl: "ఈ జాతకంలో ఇది చేస్తున్నది",
    chartAria: "ఇంటరాక్టివ్ జాతక చక్రం",
  },
  hi: {
    plain: "सरल कमरे",
    classic: "पारंपरिक",
    south: "दक्षिण",
    north: "उत्तर",
    startHere: "आप यहाँ से शुरू होते हैं · लग्न",
    lagna: "लग्न",
    moonAnchor: "चंद्र कुंडली",
    strength: "बल और गोचर रंग दिखाएँ",
    tour: "मेरी कुंडली पढ़ें · 20 सेकंड",
    tourNext: "आगे",
    tourClose: "पूरा",
    step: "चरण",
    allGrahas: "नौ ग्रह · किसी एक को छुएँ",
    tapHint: "किसी भी कमरे या ग्रह को छुएँ",
    owns: "स्वामी",
    looksAt: "देखता है",
    sitsIn: "स्थित",
    influence: "प्रभाव दृश्य",
    close: "पूरी कुंडली दिखाएँ",
    house: "भाव",
    exalted: "उच्च",
    own: "स्वराशि",
    debilitated: "नीच",
    retro: "वक्री",
    combust: "अस्त",
    empty: "खाली कमरा",
    legendOwns: "बिंदुदार सोना = अपने कमरे",
    legendAspect: "बिंदु = दृष्टि वाले कमरे",
    legendTint: "सुनहरी चमक = प्रबल / योग कमरा",
    legendTransit: "नारंगी किनारा = सक्रिय दशा / गोचर",
    why: "क्यों: कुंडली की कारण-कड़ी",
    shadow: "ध्यान रखें",
    lever: "इसका लाभ लें",
    ruledBy: "स्वामी",
    bestLbl: "सर्वोत्तम रूप में",
    watchLbl: "ध्यान रखें",
    doingLbl: "इस कुंडली में इसकी भूमिका",
    chartAria: "इंटरैक्टिव जन्म कुंडली",
  },
};

/* ---------- South & North Indian Geometry ---------- */

const SOUTH_GRID: readonly (readonly number[])[] = [
  [11, 0, 1, 2],
  [10, -1, -1, 3],
  [9, -1, -1, 4],
  [8, 7, 6, 5],
];

const NP = {
  TL: [0, 0], TR: [400, 0], BR: [400, 400], BL: [0, 400],
  T: [200, 0], R: [400, 200], B: [200, 400], L: [0, 200],
  C: [200, 200], P1: [100, 100], P2: [300, 100], P3: [300, 300], P4: [100, 300],
} as const;
type NK = keyof typeof NP;
const NORTH_POLYS: readonly (readonly NK[])[] = [
  ["T", "P2", "C", "P1"], ["TL", "T", "P1"], ["TL", "P1", "L"], ["L", "P1", "C", "P4"],
  ["L", "P4", "BL"], ["BL", "P4", "B"], ["B", "P4", "C", "P3"], ["B", "P3", "BR"],
  ["BR", "P3", "R"], ["R", "P3", "C", "P2"], ["R", "P2", "TR"], ["TR", "P2", "T"],
];

function southCellOf(sign: number): { x: number; y: number } {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (SOUTH_GRID[r][c] === sign) return { x: c * 100, y: r * 100 };
    }
  }
  return { x: 0, y: 0 };
}

function spots(n: number, cx: number, cy: number, scale = 1): { x: number; y: number; s: number }[] {
  if (n <= 1) return [{ x: cx, y: cy, s: 25 * scale }].slice(0, n);
  if (n === 2) return [{ x: cx - 22 * scale, y: cy, s: 21 * scale }, { x: cx + 22 * scale, y: cy, s: 21 * scale }];
  if (n === 3) {
    return [
      { x: cx - 22 * scale, y: cy - 11 * scale, s: 18 * scale },
      { x: cx + 22 * scale, y: cy - 11 * scale, s: 18 * scale },
      { x: cx, y: cy + 16 * scale, s: 18 * scale },
    ];
  }
  return Array.from({ length: n }, (_, i) => ({
    x: cx + (i % 2 ? 21 * scale : -21 * scale),
    y: cy + (Math.floor(i / 2) * 26 - 11) * scale,
    s: 16 * scale,
  }));
}

function StarMark({ x, y, s, color }: { x: number; y: number; s: number; color: string }) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? s * 0.42 : s;
    return `${(x + r * Math.cos(a)).toFixed(2)},${(y + r * Math.sin(a)).toFixed(2)}`;
  }).join(" ");
  return <polygon points={pts} fill={color} />;
}

/* ---------- Inline Interactive Token Parser ([[Planet]] and [[H#]]) ---------- */

type TokenSeg = { text: string; planet?: GrahaId; house?: number };

function parseWhyTokens(raw: string): TokenSeg[] {
  const out: TokenSeg[] = [];
  const re = /\[\[([A-Za-z0-9]+)\]\]/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    if (m.index > last) out.push({ text: raw.slice(last, m.index) });
    const tok = m[1];
    if (/^H([1-9]|1[0-2])$/.test(tok)) {
      out.push({ text: tok, house: Number(tok.slice(1)) });
    } else if ((ALL_GRAHAS as readonly string[]).includes(tok)) {
      out.push({ text: tok, planet: tok as GrahaId });
    } else {
      out.push({ text: tok });
    }
    last = m.index + m[0].length;
  }
  if (last < raw.length) out.push({ text: raw.slice(last) });
  return out;
}

function RichChainText({
  text,
  lang,
  onPlanet,
  onRoom,
}: {
  text: string;
  lang: GrahaLang;
  onPlanet: (g: GrahaId) => void;
  onRoom: (h: number) => void;
}) {
  const segs = useMemo(() => parseWhyTokens(text), [text]);
  return (
    <p className="text-sm leading-relaxed text-ink">
      {segs.map((s, idx) => {
        if (s.planet) {
          const g = s.planet;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onPlanet(g)}
              className="mx-0.5 inline-flex items-center gap-1 rounded-full border border-line bg-paper px-1.5 py-0.5 align-baseline text-xs font-semibold text-ink transition-colors hover:border-gold-accent hover:bg-gold-wash"
            >
              <GrahaIcon graha={g} size={14} decorative />
              <span>{PNAME_L[lang][g]}</span>
            </button>
          );
        }
        if (s.house) {
          const h = s.house;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onRoom(h)}
              className="mx-0.5 inline-flex items-center rounded-md border border-gold-accent/40 bg-gold-wash/70 px-1.5 py-0.5 align-baseline text-xs font-semibold text-gold-text transition-colors hover:bg-gold-wash"
            >
              {ROOMS_L[lang][h - 1]} ({h})
            </button>
          );
        }
        return <span key={idx}>{s.text}</span>;
      })}
    </p>
  );
}

/* ---------- Main ExplainableKundli Component ---------- */

export type ExplainableKundliProps = {
  model: ChartModel;
  locale: string;
  /** Optional external controlled house selection (e.g. from ReadingBook chapter chips). */
  selectedHouse?: number | null;
  onSelectHouse?: (house: number | null) => void;
  /** Optional external highlight (e.g. YogaList or ReadingBook evidence chip). */
  highlight?: Highlight;
  onClearHighlight?: () => void;
  onBackHighlight?: () => void;
  className?: string;
};

export function ExplainableKundli({
  model,
  locale,
  selectedHouse,
  onSelectHouse,
  highlight,
  onClearHighlight,
  onBackHighlight,
  className,
}: ExplainableKundliProps) {
  const uid = "ek" + useId().replace(/[^a-zA-Z0-9]/g, "") + "_";
  const lang = grahaLang(locale);
  const ui = UI[lang];

  const [mode, setMode] = useState<Mode>("plain");
  const [layout, setLayout] = useState<Layout>("south");
  const [lens, setLens] = useState<LensId>("all");
  const [tint, setTint] = useState(false);
  const [internalRoom, setInternalRoom] = useState<number | null>(null);
  const [selectedPlanet, setSelectedPlanet] = useState<GrahaId | null>(null);
  const [tourStep, setTourStep] = useState<number>(0); // 0 = off, 1..3 = active

  const room = selectedHouse !== undefined ? selectedHouse : internalRoom;
  const setRoom = (h: number | null) => {
    if (onSelectHouse) onSelectHouse(h);
    else setInternalRoom(h);
  };

  const tourSteps = useMemo(() => synthesizeTourSteps(model, lang), [model, lang]);

  const pickRoom = (h: number) => {
    setSelectedPlanet(null);
    setRoom(room === h ? null : h);
  };

  const pickPlanet = (g: GrahaId) => {
    setRoom(null);
    setSelectedPlanet((prev) => (prev === g ? null : g));
  };

  const clearSelection = () => {
    setRoom(null);
    setSelectedPlanet(null);
    onClearHighlight?.();
  };

  const startTour = () => {
    const next = tourStep === 0 ? 1 : 0;
    setTourStep(next);
    if (next === 1) {
      const s = tourSteps[0];
      setLens(s.focusLens ?? "all");
      setSelectedPlanet(null);
      setRoom(s.focusHouse ?? 1);
    }
  };

  const advanceTour = () => {
    if (tourStep >= tourSteps.length) {
      setTourStep(0);
      setRoom(null);
      setLens("all");
      return;
    }
    const next = tourStep + 1;
    setTourStep(next);
    const s = tourSteps[next - 1];
    setLens(s.focusLens ?? "all");
    setSelectedPlanet(null);
    setRoom(s.focusHouse ?? null);
  };

  // Compute visual highlight sets for every house 1..12
  const { lit, owns, asp, strong, activeTint, dimOthers } = useMemo(() => {
    const litS = new Set<number>();
    const ownsS = new Set<number>();
    const aspS = new Set<number>();
    const strongS = new Set<number>(tint ? model.strongHouses : []);
    const activeS = new Set<number>(tint ? model.activeHouses : []);

    if (selectedPlanet) {
      const p = model.planets.find((x) => x.graha === selectedPlanet);
      if (p) {
        litS.add(p.house);
        p.rules.forEach((h) => ownsS.add(h));
        p.aspects.forEach((h) => aspS.add(h));
      }
    } else if (highlight && highlight.houses.length > 0) {
      highlight.houses.forEach((h) => litS.add(h));
    } else if (room) {
      litS.add(room);
    } else if (lens !== "all") {
      lensHouses(model, lens).forEach((h) => litS.add(h));
    }

    const shouldDim =
      !!selectedPlanet ||
      (!!highlight && highlight.houses.length > 0) ||
      lens !== "all";

    return {
      lit: litS,
      owns: ownsS,
      asp: aspS,
      strong: strongS,
      activeTint: activeS,
      dimOthers: shouldDim,
    };
  }, [model, selectedPlanet, highlight, room, lens, tint]);

  const planetsByHouse = useMemo(() => {
    const map = new Map<number, ChartPlanet[]>();
    for (let h = 1; h <= 12; h++) map.set(h, []);
    for (const p of model.planets) map.get(p.house)?.push(p);
    return map;
  }, [model.planets]);

  const roomStory = useMemo(
    () => (room ? synthesizeRoomStory(model, room, lang) : null),
    [model, room, lang],
  );
  const planetStory = useMemo(
    () => (selectedPlanet ? synthesizePlanetStory(model, selectedPlanet, lang) : null),
    [model, selectedPlanet, lang],
  );
  const lensVerdict = useMemo(
    () => synthesizeLensVerdict(model, lens, lang),
    [model, lens, lang],
  );

  const onCellKey = (h: number) => (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pickRoom(h);
    }
  };

  const onPlanetClick = (g: GrahaId) => (e: MouseEvent<SVGGElement>) => {
    e.stopPropagation();
    pickPlanet(g);
  };

  const anchorSignName = SIGNS_L[lang][model.anchor];
  const moonSignName = SIGNS_L[lang][model.moon];

  return (
    <div className={cn("space-y-3", className)} data-testid="explainable-kundli">
      {/* Top toolbar: Plain Rooms vs Classic, South/North, 20-sec tour */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-full border border-line bg-sunken p-0.5 text-xs font-medium">
          <button
            type="button"
            onClick={() => setMode("plain")}
            aria-pressed={mode === "plain"}
            className={cn(
              "rounded-full px-3 py-1 transition-colors",
              mode === "plain" ? "bg-paper text-ink shadow-xs" : "text-ink-secondary hover:text-ink",
            )}
          >
            {ui.plain}
          </button>
          <button
            type="button"
            onClick={() => setMode("classic")}
            aria-pressed={mode === "classic"}
            className={cn(
              "rounded-full px-3 py-1 transition-colors",
              mode === "classic" ? "bg-paper text-ink shadow-xs" : "text-ink-secondary hover:text-ink",
            )}
          >
            {ui.classic}
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-full border border-line bg-sunken p-0.5 text-meta font-medium">
            <button
              type="button"
              onClick={() => setLayout("south")}
              aria-pressed={layout === "south"}
              className={cn(
                "rounded-full px-2.5 py-1 transition-colors",
                layout === "south" ? "bg-paper text-ink shadow-xs" : "text-ink-secondary",
              )}
            >
              {ui.south}
            </button>
            <button
              type="button"
              onClick={() => setLayout("north")}
              aria-pressed={layout === "north"}
              className={cn(
                "rounded-full px-2.5 py-1 transition-colors",
                layout === "north" ? "bg-paper text-ink shadow-xs" : "text-ink-secondary",
              )}
            >
              {ui.north}
            </button>
          </div>

          <button
            type="button"
            onClick={startTour}
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
              tourStep > 0
                ? "border-gold-accent bg-gold-button text-white"
                : "border-gold-accent/60 bg-gold-wash/80 text-gold-text hover:bg-gold-wash",
            )}
          >
            {ui.tour}
          </button>
        </div>
      </div>

      {/* 20-second Guided Tour banner */}
      {tourStep > 0 && tourSteps[tourStep - 1] ? (
        <div className="rounded-2xl border border-gold-accent/60 bg-gold-wash/60 p-3.5 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <p className="text-meta font-semibold uppercase tracking-wider text-gold-text">
                {ui.step} {tourStep} / {tourSteps.length}
              </p>
              <p className="text-sm font-bold text-ink">{tourSteps[tourStep - 1].title}</p>
              <p className="text-xs leading-relaxed text-ink-secondary">{tourSteps[tourStep - 1].body}</p>
            </div>
            <button
              type="button"
              onClick={advanceTour}
              className="shrink-0 rounded-full bg-gold-button px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              {tourStep < tourSteps.length ? ui.tourNext : ui.tourClose}
            </button>
          </div>
        </div>
      ) : null}

      {/* External highlight banner (e.g. from YogaList or ReadingBook chip) */}
      {highlight ? (
        <div role="status" className="flex items-center justify-between gap-2 rounded-xl border border-gold-accent/50 bg-gold-wash/70 px-3 py-2 text-xs">
          <span className="font-semibold text-ink">{highlight.label}</span>
          <div className="flex items-center gap-2">
            {onBackHighlight ? (
              <button type="button" onClick={onBackHighlight} className="font-semibold text-gold-text hover:underline">
                ↑
              </button>
            ) : null}
            <button type="button" onClick={clearSelection} className="font-semibold text-ink-secondary hover:text-ink">
              ×
            </button>
          </div>
        </div>
      ) : null}

      {/* Life-Lens filter pills */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={lang === "te" ? "జీవిత అంశాల ఫిల్టర్లు" : lang === "hi" ? "जीवन क्षेत्र फ़िल्टर" : "Life lens filters"}>
          {(["all", "active", "career", "money", "love", "yogas"] as const).map((id) => {
            const active = lens === id && !selectedPlanet;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSelectedPlanet(null);
                  setLens(id);
                }}
                aria-pressed={active}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                  active
                    ? "border-gold-accent bg-gold-button text-white"
                    : "border-line bg-paper text-ink-secondary hover:border-gold-accent/60 hover:text-ink",
                )}
              >
                {LENS_LABEL_L[lang][id]}
              </button>
            );
          })}
        </div>
        <p className="rounded-xl bg-sunken/70 px-3 py-2 text-xs leading-relaxed text-ink">
          {lensVerdict}
        </p>
      </div>

      {/* Interactive Pro Hybrid SVG Kundli */}
      <div className="relative mx-auto w-full max-w-[420px]">
        <svg
          viewBox="0 0 400 400"
          role="img"
          aria-label={ui.chartAria}
          data-testid="rashi-chart"
          className="block h-auto w-full select-none rounded-2xl border border-line bg-paper shadow-card"
        >
          {layout === "south" ? (
            <>
              {/* Center court */}
              <rect x={100} y={100} width={200} height={200} fill="var(--sunken)" stroke="var(--kundli-strong-border)" strokeWidth={1.1} />
              <text x={200} y={178} textAnchor="middle" fill="var(--gold-text)" fontSize={11} fontWeight={700} letterSpacing="0.08em">
                {model.lagna !== null ? (lang === "en" ? ui.lagna.toUpperCase() : ui.lagna) : (lang === "en" ? ui.moonAnchor.toUpperCase() : ui.moonAnchor)}
              </text>
              <text x={200} y={200} textAnchor="middle" fill="var(--ink)" fontSize={15} fontWeight={700}>
                {anchorSignName}
              </text>
              <text x={200} y={220} textAnchor="middle" fill="var(--ink-secondary)" fontSize={11.5}>
                {anchorSignName === moonSignName ? anchorSignName : `${anchorSignName} · ${moonSignName}`}
              </text>
              {selectedPlanet ? (
                <text x={200} y={244} textAnchor="middle" fill="var(--gold-text)" fontSize={11} fontWeight={700}>
                  {ui.influence} · {PNAME_L[lang][selectedPlanet]}
                </text>
              ) : (
                <text x={200} y={244} textAnchor="middle" fill="var(--ink-secondary)" fontSize={10.5}>
                  {ui.tapHint}
                </text>
              )}

              {/* 12 South Indian cells */}
              {Array.from({ length: 12 }, (_, idx) => {
                const h = idx + 1;
                const sign = signOfHouse(model.anchor, h);
                const { x, y } = southCellOf(sign);
                const occ = planetsByHouse.get(h) ?? [];
                const isLit = lit.has(h);
                const isOwn = owns.has(h);
                const isAsp = asp.has(h);
                const isStrong = strong.has(h);
                const isAct = activeTint.has(h);
                const isDim = dimOthers && !isLit && !isOwn && !isAsp;

                const fill =
                  isLit ? "var(--gold-wash)" :
                  isStrong ? "var(--kundli-strong-bg)" :
                  "var(--paper)";

                const pts = spots(occ.length, x + 50, y + 58, 1);

                return (
                  <g
                    key={h}
                    className="rashi-cell"
                    data-house={h}
                    role="button"
                    tabIndex={0}
                    aria-label={`${ui.house} ${h} ${ROOMS_L[lang][h - 1]} ${SIGNS_L[lang][sign]}`}
                    onClick={() => pickRoom(h)}
                    onKeyDown={onCellKey(h)}
                    style={{ cursor: "pointer", opacity: isDim ? 0.58 : 1, transition: "opacity 160ms ease" }}
                  >
                    <rect
                      x={x}
                      y={y}
                      width={100}
                      height={100}
                      fill={fill}
                      stroke={isLit ? "var(--gold-text)" : "var(--kundli-strong-border)"}
                      strokeWidth={isLit ? 2.2 : 1.1}
                    />
                    {isOwn && !isLit ? (
                      <rect
                        x={x + 2.5}
                        y={y + 2.5}
                        width={95}
                        height={95}
                        fill="none"
                        stroke="var(--gold-text)"
                        strokeWidth={1.6}
                        strokeDasharray="4 3"
                      />
                    ) : null}
                    {isAct && !isLit ? (
                      <rect
                        x={x + 3}
                        y={y + 3}
                        width={94}
                        height={94}
                        fill="none"
                        stroke="var(--kundli-transit-ring)"
                        strokeWidth={1.8}
                      />
                    ) : null}

                    {/* Gold "You start here · Lagna" corner badge on House 1 */}
                    {h === 1 ? (
                      <g>
                        <path d={`M${x} ${y} L${x + 24} ${y} L${x} ${y + 24} Z`} fill="var(--gold-text)" />
                        <text x={x + 4} y={y + 10} fill="var(--paper)" fontSize={7.5} fontWeight={700}>
                          1
                        </text>
                      </g>
                    ) : (
                      <text x={x + 6} y={y + 13} fill="var(--ink-secondary)" fontSize={9.5} fontWeight={600}>
                        {h}
                      </text>
                    )}

                    {/* Room name (Plain) or Sign name (Classic) */}
                    <text
                      x={h === 1 ? x + 22 : x + 20}
                      y={y + 13}
                      fill={h === 1 ? "var(--gold-text)" : "var(--ink-secondary)"}
                      fontSize={9.5}
                      fontWeight={h === 1 ? 700 : 600}
                    >
                      {mode === "plain" ? SHORT_ROOMS_L[lang][h - 1] : SIGNS_L[lang][sign]}
                    </text>

                    {/* Aspect dot badge in influence view */}
                    {isAsp ? (
                      <circle cx={x + 90} cy={y + 11} r={4} fill="var(--gold-text)" />
                    ) : null}

                    {/* Subtle secondary label */}
                    {mode === "plain" ? (
                      <text x={x + 94} y={y + 94} textAnchor="end" fill="var(--ink-tertiary)" fontSize={8}>
                        {SIGNS_L[lang][sign]}
                      </text>
                    ) : null}

                    {/* Planet micro-orbs + 2-letter localized abbrs */}
                    {occ.map((p, i) => {
                      const pt = pts[i];
                      const orbScale = pt.s / 64;
                      const pSelected = selectedPlanet === p.graha;
                      return (
                        <g
                          key={p.graha}
                          transform={`translate(${pt.x}, ${pt.y})`}
                          onClick={onPlanetClick(p.graha)}
                          style={{ cursor: "pointer" }}
                        >
                          {pSelected ? (
                            <circle r={pt.s * 0.65} fill="none" stroke="var(--gold-text)" strokeWidth={1.6} />
                          ) : null}
                          <g transform={`scale(${orbScale})`}>
                            <GrahaOrbShape graha={p.graha} uid={`${uid}s_${p.graha}_`} />
                          </g>
                          {p.dignity === "exalted" ? (
                            <StarMark x={pt.s * 0.44} y={-pt.s * 0.42} s={4.2} color="var(--gold-text)" />
                          ) : null}
                          {p.retro ? (
                            <text x={pt.s * 0.48} y={pt.s * 0.36} fill="var(--kundli-transit-ring)" fontSize={7.5} fontWeight={800}>
                              {lang === "te" ? "వ" : lang === "hi" ? "व" : "R"}
                            </text>
                          ) : null}
                          <text
                            x={0}
                            y={pt.s * 0.6 + 8}
                            textAnchor="middle"
                            fill="var(--ink)"
                            fontSize={9}
                            fontWeight={700}
                          >
                            {GRAHA_ABBR[lang][p.graha]}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </>
          ) : (
            /* North Indian Diamond Chart */
            <>
              {NORTH_POLYS.map((keys, idx) => {
                const h = idx + 1;
                const sign = signOfHouse(model.anchor, h);
                const coords = keys.map((k) => NP[k]);
                const poly = coords.map(([px, py]) => `${px},${py}`).join(" ");
                const cx = coords.reduce((a, [px]) => a + px, 0) / coords.length;
                const cy = coords.reduce((a, [, py]) => a + py, 0) / coords.length;
                const occ = planetsByHouse.get(h) ?? [];
                const isLit = lit.has(h);
                const isOwn = owns.has(h);
                const isAsp = asp.has(h);
                const isStrong = strong.has(h);
                const isDim = dimOthers && !isLit && !isOwn && !isAsp;
                const fill = isLit ? "var(--gold-wash)" : isStrong ? "var(--kundli-strong-bg)" : "var(--paper)";
                const pts = spots(occ.length, cx, cy + 4, 0.78);

                return (
                  <g
                    key={h}
                    className="rashi-cell"
                    data-house={h}
                    role="button"
                    tabIndex={0}
                    aria-label={`${ui.house} ${h} ${ROOMS_L[lang][h - 1]} ${SIGNS_L[lang][sign]}`}
                    onClick={() => pickRoom(h)}
                    onKeyDown={onCellKey(h)}
                    style={{ cursor: "pointer", opacity: isDim ? 0.58 : 1, transition: "opacity 160ms ease" }}
                  >
                    <polygon
                      points={poly}
                      fill={fill}
                      stroke={isLit ? "var(--gold-text)" : "var(--kundli-strong-border)"}
                      strokeWidth={isLit ? 2.2 : 1.1}
                      strokeDasharray={isOwn && !isLit ? "4 3" : undefined}
                    />
                    <text
                      x={cx}
                      y={cy - (occ.length ? 22 : 4)}
                      textAnchor="middle"
                      fill={h === 1 ? "var(--gold-text)" : "var(--ink-secondary)"}
                      fontSize={9}
                      fontWeight={h === 1 ? 700 : 600}
                    >
                      {mode === "plain" ? `${h}·${SHORT_ROOMS_L[lang][h - 1]}` : `${sign + 1}`}
                    </text>
                    {isAsp ? <circle cx={cx + 18} cy={cy - 22} r={3.5} fill="var(--gold-text)" /> : null}
                    {occ.map((p, i) => {
                      const pt = pts[i];
                      const orbScale = pt.s / 64;
                      return (
                        <g
                          key={p.graha}
                          transform={`translate(${pt.x}, ${pt.y})`}
                          onClick={onPlanetClick(p.graha)}
                          style={{ cursor: "pointer" }}
                        >
                          <g transform={`scale(${orbScale})`}>
                            <GrahaOrbShape graha={p.graha} uid={`${uid}n_${p.graha}_`} />
                          </g>
                          <text x={0} y={pt.s * 0.62 + 7} textAnchor="middle" fill="var(--ink)" fontSize={8} fontWeight={700}>
                            {GRAHA_ABBR[lang][p.graha]}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </>
          )}
        </svg>
        {model.lagna !== null ? (
          <div className="mt-1.5 flex items-center justify-between text-meta text-ink-tertiary">
            <span className="inline-flex items-center gap-1.5 font-medium text-gold-text">
              <span className="inline-block h-2 w-2 rounded-xs bg-gold-accent" aria-hidden />
              {ui.startHere}
            </span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink-secondary">
              <input
                type="checkbox"
                checked={tint}
                onChange={(e) => setTint(e.target.checked)}
                className="h-3.5 w-3.5 accent-gold-accent"
              />
              <span>{ui.strength}</span>
            </label>
          </div>
        ) : null}
      </div>

      {/* Compact legend when tint or planet influence view is active */}
      {selectedPlanet ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-sunken/70 px-3 py-2 text-meta text-ink-secondary">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-xs border border-dashed border-gold-accent" />
              {ui.legendOwns}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-gold-accent" />
              {ui.legendAspect}
            </span>
          </div>
          <button type="button" onClick={clearSelection} className="font-semibold text-gold-text hover:underline">
            {ui.close}
          </button>
        </div>
      ) : tint ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-sunken/70 px-3 py-2 text-meta text-ink-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-xs border border-kundli-strong-border bg-kundli-strong-bg" />
            {ui.legendTint}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-xs border-2 border-kundli-transit-ring bg-paper" />
            {ui.legendTransit}
          </span>
        </div>
      ) : null}

      {/* Room Story Sheet (when a house is tapped—including empty rooms) */}
      {room && roomStory ? (
        <section
          aria-live="polite"
          data-testid="chart-detail"
          className="rounded-2xl border border-gold-accent/45 bg-paper p-4 shadow-card space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-meta font-medium text-ink-tertiary">
                {ui.house} {room} · {ROOMS_L[lang][room - 1]} · {SIGNS_L[lang][signOfHouse(model.anchor, room)]}
                {roomStory.occupants.length === 0 ? ` · ${ui.empty}` : ""}
              </p>
              <h3 className="mt-1 font-serif text-lg font-bold leading-snug text-ink">{roomStory.head}</h3>
            </div>
            <button
              type="button"
              onClick={() => setRoom(null)}
              aria-label={ui.close}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line bg-sunken text-sm text-ink-secondary hover:text-ink"
            >
              ×
            </button>
          </div>

          <div className="space-y-1">
            <p className="text-meta font-semibold uppercase tracking-wider text-gold-text">{ui.why}</p>
            <RichChainText text={roomStory.why} lang={lang} onPlanet={pickPlanet} onRoom={pickRoom} />
          </div>

          {/* Ruler, occupants, and aspecting planets chips */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => pickPlanet(roomStory.lord)}
              className="inline-flex items-center gap-1.5 rounded-full border border-gold-accent bg-gold-wash px-2.5 py-1 text-xs font-semibold text-ink"
            >
              <GrahaIcon graha={roomStory.lord} size={18} decorative />
              <span className="font-normal text-ink-secondary">{ui.ruledBy}</span>
              <span>{PNAME_L[lang][roomStory.lord]}</span>
            </button>

            {roomStory.occupants
              .filter((p) => p.graha !== roomStory.lord)
              .map((p) => (
                <button
                  key={"occ-" + p.graha}
                  type="button"
                  onClick={() => pickPlanet(p.graha)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1 text-xs font-medium text-ink hover:border-gold-accent"
                >
                  <GrahaIcon graha={p.graha} size={18} decorative />
                  <span>{PNAME_L[lang][p.graha]}</span>
                </button>
              ))}

            {roomStory.aspecting.map((g) => (
              <button
                key={"asp-" + g}
                type="button"
                onClick={() => pickPlanet(g)}
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1 text-xs font-medium text-ink hover:border-gold-accent"
              >
                <GrahaIcon graha={g} size={18} decorative />
                <span>{PNAME_L[lang][g]}</span>
                <span className="text-meta text-gold-text" aria-hidden>
                  ◉
                </span>
              </button>
            ))}
          </div>

          {/* Side-by-side Watch-out and Work with it */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-sunken/70 p-3">
              <p className="text-meta font-semibold uppercase tracking-wider text-ink-secondary">{ui.shadow}</p>
              <p className="mt-1 text-xs leading-relaxed text-ink">{roomStory.shadow}</p>
            </div>
            <div className="rounded-xl border border-gold-accent/35 bg-gold-wash/55 p-3">
              <p className="text-meta font-semibold uppercase tracking-wider text-gold-text">{ui.lever}</p>
              <p className="mt-1 text-xs leading-relaxed text-ink">{roomStory.lever}</p>
            </div>
          </div>
        </section>
      ) : null}

      {/* Pro Hybrid Planet Card (when a planet is tapped) */}
      {selectedPlanet && planetStory ? (() => {
        const p = model.planets.find((x) => x.graha === selectedPlanet)!;
        const badges: string[] = [];
        if (p.dignity === "exalted") badges.push(ui.exalted);
        if (p.dignity === "own") badges.push(ui.own);
        if (p.dignity === "debilitated") badges.push(ui.debilitated);
        if (p.retro) badges.push(ui.retro);
        if (p.combust) badges.push(ui.combust);

        return (
          <section
            aria-live="polite"
            data-testid="planet-detail"
            className="rounded-2xl border border-gold-accent/45 bg-paper p-4 shadow-card space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-gold-accent/40 bg-gold-wash/50">
                  <GrahaIcon graha={p.graha} size={36} decorative />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="font-serif text-lg font-bold text-ink">{PNAME_L[lang][p.graha]}</h3>
                    {badges.map((b) => (
                      <span
                        key={b}
                        className="rounded-full bg-gold-wash px-2 py-0.5 text-meta font-semibold text-gold-text"
                      >
                        {b}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-ink-secondary">
                    {ui.sitsIn} {ROOMS_L[lang][p.house - 1]} ({ui.house} {p.house} · {SIGNS_L[lang][p.sign]}
                    {p.degree != null ? ` · ${p.degree.toFixed(1)}°` : ""})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={clearSelection}
                aria-label={ui.close}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line bg-sunken text-sm text-ink-secondary hover:text-ink"
              >
                ×
              </button>
            </div>

            <p className="text-sm font-semibold text-ink">{planetStory.job}</p>

            <div className="space-y-1">
              <p className="text-meta font-semibold uppercase tracking-wider text-gold-text">{ui.doingLbl}</p>
              <RichChainText text={planetStory.doing} lang={lang} onPlanet={pickPlanet} onRoom={pickRoom} />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-gold-accent/35 bg-gold-wash/55 p-3">
                <p className="text-meta font-semibold uppercase tracking-wider text-gold-text">{ui.bestLbl}</p>
                <p className="mt-1 text-xs leading-relaxed text-ink">{planetStory.best}</p>
              </div>
              <div className="rounded-xl border border-line bg-sunken/70 p-3">
                <p className="text-meta font-semibold uppercase tracking-wider text-ink-secondary">{ui.watchLbl}</p>
                <p className="mt-1 text-xs leading-relaxed text-ink">{planetStory.watch}</p>
              </div>
            </div>

            {/* Tappable owned & aspected room chips */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs">
              {p.rules.length > 0 ? (
                <>
                  <span className="text-meta font-semibold text-ink-tertiary">{ui.owns}:</span>
                  {p.rules.map((rh) => (
                    <button
                      key={"own-" + rh}
                      type="button"
                      onClick={() => pickRoom(rh)}
                      className="rounded-full border border-dashed border-gold-accent bg-gold-wash/50 px-2.5 py-0.5 text-xs font-medium text-ink hover:bg-gold-wash"
                    >
                      {ROOMS_L[lang][rh - 1]} ({rh})
                    </button>
                  ))}
                </>
              ) : null}
              {p.aspects.length > 0 ? (
                <>
                  <span className="ml-1 text-meta font-semibold text-ink-tertiary">{ui.looksAt}:</span>
                  {p.aspects.map((ah) => (
                    <button
                      key={"asp-" + ah}
                      type="button"
                      onClick={() => pickRoom(ah)}
                      className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-medium text-ink hover:border-gold-accent"
                    >
                      {ROOMS_L[lang][ah - 1]} ({ah})
                    </button>
                  ))}
                </>
              ) : null}
            </div>
          </section>
        );
      })() : null}

      {/* 9-Graha tappable strip */}
      <div className="space-y-1.5">
        <p className="text-meta font-semibold uppercase tracking-wider text-ink-tertiary">{ui.allGrahas}</p>
        <div className="grid grid-cols-9 gap-1">
          {ALL_GRAHAS.map((g) => {
            const p = model.planets.find((x) => x.graha === g);
            const sel = selectedPlanet === g;
            return (
              <button
                key={g}
                type="button"
                onClick={() => pickPlanet(g)}
                aria-label={PNAME_L[lang][g]}
                aria-pressed={sel}
                className={cn(
                  "flex flex-col items-center gap-0.5 rounded-xl border py-1.5 transition-colors",
                  sel
                    ? "border-gold-accent bg-gold-wash shadow-xs"
                    : "border-line bg-paper hover:border-gold-accent/60",
                )}
              >
                <GrahaIcon graha={g} size={24} decorative />
                <span className="text-meta font-semibold leading-none text-ink">{GRAHA_ABBR[lang][g]}</span>
                <span className="text-meta leading-none text-ink-tertiary">{p ? p.house : ""}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
