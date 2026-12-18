"use client";

import { useId, type CSSProperties } from "react";
import { cn } from "@/components/ui/cn";
import { normalizeGraha, grahaName, type GrahaKey } from "@/design-system/graha";

export type GrahaId = Exclude<GrahaKey, "unknown">;
export type GrahaLang = "en" | "te" | "hi";

export const ALL_GRAHAS: readonly GrahaId[] = [
  "Sun",
  "Moon",
  "Mars",
  "Mercury",
  "Jupiter",
  "Venus",
  "Saturn",
  "Rahu",
  "Ketu",
] as const;

export const GRAHA_ABBR: Record<GrahaLang, Record<GrahaId, string>> = {
  en: { Sun: "Su", Moon: "Mo", Mars: "Ma", Mercury: "Me", Jupiter: "Ju", Venus: "Ve", Saturn: "Sa", Rahu: "Ra", Ketu: "Ke" },
  te: { Sun: "సూ", Moon: "చం", Mars: "కు", Mercury: "బు", Jupiter: "గు", Venus: "శు", Saturn: "శ", Rahu: "రా", Ketu: "కే" },
  hi: { Sun: "सू", Moon: "चं", Mars: "मं", Mercury: "बु", Jupiter: "गु", Venus: "शु", Saturn: "श", Rahu: "रा", Ketu: "के" },
};

export function toGrahaId(lord?: string | null): GrahaId | null {
  const k = normalizeGraha(lord);
  return k === "unknown" ? null : k;
}

export function grahaLang(locale?: string | null): GrahaLang {
  if (locale === "te" || locale === "hi") return locale;
  return "en";
}

/**
 * Pure SVG contents for a Pro Hybrid Navagraha orb (viewBox "-32 -32 64 64").
 * Can be embedded directly inside another <svg> (e.g. Kundli cells) or via <GrahaIcon>.
 */
export function GrahaOrbShape({ graha, uid }: { graha: GrahaId; uid: string }) {
  const rg = (id: string, stops: [string, string][]) => (
    <radialGradient id={uid + id} cx="0.36" cy="0.32" r="0.78">
      {stops.map(([o, c]) => (
        <stop key={o} offset={o} stopColor={c} />
      ))}
    </radialGradient>
  );
  const sphere = (id: string, r = 21) => <circle r={r} fill={"url(#" + uid + id + ")"} />;
  const rim = (r: number, c: string) => <circle r={r} fill="none" stroke={c} strokeWidth={0.9} opacity={0.55} />;

  switch (graha) {
    case "Sun":
      return (
        <>
          <defs>
            {rg("s", [
              ["0", "#FFF4C2"],
              ["0.45", "#F6C64B"],
              ["0.85", "#E39A1E"],
              ["1", "#B8701A"],
            ])}
            <radialGradient id={uid + "halo"} cx="0.5" cy="0.5" r="0.5">
              <stop offset="0.55" stopColor="#F6C64B" stopOpacity={0.55} />
              <stop offset="1" stopColor="#F6C64B" stopOpacity={0} />
            </radialGradient>
          </defs>
          <circle r={31} fill={"url(#" + uid + "halo)"} />
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="M-2.6 -22.5 L0 -30 L2.6 -22.5 Z" fill="#E39A1E" transform={"rotate(" + i * 30 + ")"} />
          ))}
          {sphere("s", 18)}
          <circle cx={-5.5} cy={-6} r={4.2} fill="#FFF8DC" opacity={0.45} />
          {rim(18, "#9A5A12")}
        </>
      );
    case "Moon":
      // High-contrast darkened crescent Moon orb so it stays crisp at micro sizes
      return (
        <>
          <defs>
            {rg("m", [
              ["0", "#FFFFFF"],
              ["0.5", "#C3D0DC"],
              ["0.85", "#7E90A3"],
              ["1", "#55677A"],
            ])}
            <mask id={uid + "cres"}>
              <circle r={21} fill="#fff" />
              <circle cx={9.5} cy={-4} r={18} fill="#000" />
            </mask>
          </defs>
          <circle r={21.5} fill="#DDE5EC" />
          <circle r={21.5} fill="none" stroke="#4F6073" strokeWidth={1.8} opacity={0.9} />
          <g mask={"url(#" + uid + "cres)"}>
            {sphere("m")}
            <circle cx={-9} cy={-6} r={3.4} fill="#5F7184" opacity={0.7} />
            <circle cx={-12} cy={5} r={2.3} fill="#5F7184" opacity={0.65} />
            <circle cx={-5} cy={11} r={1.7} fill="#5F7184" opacity={0.65} />
            <circle r={21} fill="none" stroke="#3E4E60" strokeWidth={2.2} opacity={0.55} />
          </g>
          <path d="M-3.2 -20.6 A21 21 0 0 0 -3.2 20.6" fill="none" stroke="#3E4E60" strokeWidth={1.6} opacity={0.85} />
        </>
      );
    case "Mars":
      return (
        <>
          <defs>
            {rg("r", [
              ["0", "#F2A38C"],
              ["0.5", "#D2604A"],
              ["1", "#8E3325"],
            ])}
          </defs>
          {sphere("r")}
          <ellipse cx={-1} cy={-15.5} rx={7} ry={2.6} fill="#FBE9E2" opacity={0.85} />
          <path d="M-13 3 Q-6 -1 1 3 T14 2" fill="none" stroke="#7E2E22" strokeWidth={2.2} opacity={0.35} strokeLinecap="round" />
          <ellipse cx={6} cy={9} rx={4.5} ry={2.4} fill="#7E2E22" opacity={0.28} />
          <circle cx={-7} cy={-6} r={4} fill="#FFD9CC" opacity={0.35} />
          {rim(21, "#7A2C20")}
        </>
      );
    case "Mercury":
      return (
        <>
          <defs>
            {rg("y", [
              ["0", "#E6DCCB"],
              ["0.55", "#B9A88E"],
              ["1", "#75654F"],
            ])}
          </defs>
          <circle r={17} fill={"url(#" + uid + "y)"} />
          <circle cx={-5} cy={2} r={2.6} fill="#6B5C48" opacity={0.35} />
          <circle cx={4} cy={-5} r={1.8} fill="#6B5C48" opacity={0.35} />
          <circle cx={5} cy={6} r={3} fill="#6B5C48" opacity={0.28} />
          <circle cx={-3} cy={-8} r={1.3} fill="#6B5C48" opacity={0.3} />
          <circle cx={-5.5} cy={-6} r={3.4} fill="#FBF6EC" opacity={0.45} />
          {rim(17, "#5E5140")}
        </>
      );
    case "Jupiter":
      return (
        <>
          <defs>
            {rg("j", [
              ["0", "#F6E2B4"],
              ["0.55", "#D9AE62"],
              ["1", "#9C7230"],
            ])}
            <clipPath id={uid + "jc"}>
              <circle r={23} />
            </clipPath>
          </defs>
          {sphere("j", 23)}
          <g clipPath={"url(#" + uid + "jc)"} opacity={0.55}>
            <rect x={-24} y={-17} width={48} height={3.2} fill="#B98A45" />
            <rect x={-24} y={-9.5} width={48} height={4.4} fill="#A8743A" />
            <rect x={-24} y={-1} width={48} height={2.6} fill="#C79A55" />
            <rect x={-24} y={5.5} width={48} height={4.6} fill="#A8743A" />
            <rect x={-24} y={14} width={48} height={3} fill="#B98A45" />
            <ellipse cx={8} cy={7.8} rx={5.2} ry={3} fill="#B4503A" opacity={0.9} />
            <ellipse cx={8} cy={7.8} rx={2.6} ry={1.4} fill="#D9785C" />
          </g>
          <circle cx={-8} cy={-9} r={5} fill="#FFF4D6" opacity={0.35} />
          {rim(23, "#7A5A22")}
        </>
      );
    case "Venus":
      return (
        <>
          <defs>
            {rg("v", [
              ["0", "#FFFDF4"],
              ["0.5", "#F1E2B8"],
              ["1", "#C9AE74"],
            ])}
          </defs>
          {sphere("v")}
          <path d="M-18 -6 Q-6 -11 6 -6 T20 -8" fill="none" stroke="#D8C18A" strokeWidth={2.4} opacity={0.55} />
          <path d="M-19 6 Q-8 2 4 7 T19 5" fill="none" stroke="#D8C18A" strokeWidth={2.2} opacity={0.5} />
          <circle cx={-7} cy={-8} r={4.5} fill="#FFFFFF" opacity={0.6} />
          {rim(21, "#9C8350")}
        </>
      );
    case "Saturn": {
      const ringBack = "M-30 0 A30 9.5 0 0 1 30 0";
      const ringFront = "M-30 0 A30 9.5 0 0 0 30 0";
      return (
        <>
          <defs>
            {rg("t", [
              ["0", "#EEDDB4"],
              ["0.55", "#CDB27A"],
              ["1", "#8E774A"],
            ])}
            <clipPath id={uid + "tc"}>
              <circle r={16} />
            </clipPath>
          </defs>
          <g transform="rotate(-22)">
            <path d={ringBack} fill="none" stroke="#C2A56A" strokeWidth={4.2} opacity={0.9} />
            <path d={ringBack} fill="none" stroke="#F1ECE1" strokeWidth={1} opacity={0.9} transform="scale(0.86 0.8)" />
          </g>
          {sphere("t", 16)}
          <g clipPath={"url(#" + uid + "tc)"} opacity={0.4}>
            <rect x={-17} y={-7} width={34} height={2.4} fill="#A68C55" />
            <rect x={-17} y={2} width={34} height={3} fill="#A68C55" />
          </g>
          <g transform="rotate(-22)">
            <path d={ringFront} fill="none" stroke="#C2A56A" strokeWidth={4.2} />
            <path d={ringFront} fill="none" stroke="#F1ECE1" strokeWidth={1} transform="scale(0.86 0.82)" />
          </g>
          {rim(16, "#6F5B34")}
        </>
      );
    }
    case "Rahu":
      return (
        <>
          <defs>
            <radialGradient id={uid + "cor"} cx="0.5" cy="0.5" r="0.5">
              <stop offset="0.62" stopColor="#F3D48A" stopOpacity={0} />
              <stop offset="0.74" stopColor="#F7E2A8" stopOpacity={0.95} />
              <stop offset="0.86" stopColor="#D9AE62" stopOpacity={0.45} />
              <stop offset="1" stopColor="#D9AE62" stopOpacity={0} />
            </radialGradient>
            {rg("h", [
              ["0", "#4A4458"],
              ["0.7", "#2A2634"],
              ["1", "#15131B"],
            ])}
          </defs>
          <circle r={30} fill={"url(#" + uid + "cor)"} />
          {Array.from({ length: 16 }, (_, i) => (
            <line
              key={i}
              x1={0}
              y1={-23}
              x2={0}
              y2={i % 2 ? -27 : -29}
              stroke="#E9CC86"
              strokeWidth={1}
              opacity={0.7}
              transform={"rotate(" + i * 22.5 + ")"}
            />
          ))}
          {sphere("h", 19)}
          <circle cx={14} cy={-9} r={2.4} fill="#FFF6DC" />
          <circle cx={14} cy={-9} r={4.6} fill="#FFF6DC" opacity={0.25} />
          <circle r={19} fill="none" stroke="#0E0C12" strokeWidth={0.8} opacity={0.6} />
        </>
      );
    case "Ketu":
      return (
        <>
          <defs>
            {rg("k", [
              ["0", "#F4EEFB"],
              ["0.5", "#B9A3CF"],
              ["1", "#6E5489"],
            ])}
            <linearGradient id={uid + "tail"} x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="#CDBBE0" stopOpacity={0.95} />
              <stop offset="1" stopColor="#CDBBE0" stopOpacity={0} />
            </linearGradient>
          </defs>
          <path d="M4 -4 L30 -28 L12 6 Z" fill={"url(#" + uid + "tail)"} />
          <path d="M2 -6 L28 -30" stroke="#E6DCF2" strokeWidth={1.2} opacity={0.8} />
          <path d="M6 2 L30 -20" stroke="#B9A3CF" strokeWidth={1} opacity={0.6} />
          {sphere("k", 15)}
          <circle cx={-4.5} cy={-5} r={3.2} fill="#FFFFFF" opacity={0.55} />
          {rim(15, "#5A3870")}
        </>
      );
  }
}

export type GrahaIconProps = {
  graha?: string | null;
  size?: number;
  variant?: "orb" | "micro";
  locale?: string;
  retro?: boolean;
  exalted?: boolean;
  className?: string;
  style?: CSSProperties;
  decorative?: boolean;
};

/**
 * Approved Pro Hybrid Navagraha icon.
 * - variant="orb": standalone crisp astronomical orb for cards, strips, headers, dashas, remedies.
 * - variant="micro": compact orb + localized 2-letter abbreviation (EN / తెలుగు / हिन्दी) for tight badges/cells.
 */
export function GrahaIcon({
  graha,
  size = 24,
  variant = "orb",
  locale = "en",
  retro = false,
  exalted = false,
  className,
  style,
  decorative = false,
}: GrahaIconProps) {
  const rawId = useId();
  const uid = "g" + rawId.replace(/[^a-zA-Z0-9]/g, "") + "_";
  const id = toGrahaId(graha) ?? "Moon";
  const lang = grahaLang(locale);
  const label = grahaName(id, lang) || id;

  const orb = (
    <svg
      width={size}
      height={size}
      viewBox="-32 -32 64 64"
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative ? true : undefined}
      className={cn("inline-block shrink-0 overflow-visible align-middle", variant === "orb" && className)}
      style={variant === "orb" ? style : undefined}
    >
      <GrahaOrbShape graha={id} uid={uid} />
    </svg>
  );

  if (variant === "orb") return orb;

  return (
    <span
      className={cn("inline-flex flex-col items-center justify-center leading-none select-none", className)}
      style={style}
      aria-label={decorative ? undefined : label}
    >
      <span className="relative inline-flex items-center justify-center">
        {orb}
        {exalted ? (
          <span
            aria-hidden
            className="absolute -right-1 -top-1 text-[8px] leading-none text-gold-text"
          >
            ★
          </span>
        ) : null}
        {retro ? (
          <span
            aria-hidden
            className="absolute -bottom-0.5 -right-1.5 text-[8px] font-bold leading-none text-warning-ink"
          >
            R
          </span>
        ) : null}
      </span>
      <span className="mt-0.5 text-[10px] font-semibold leading-none text-ink">
        {GRAHA_ABBR[lang][id]}
      </span>
    </span>
  );
}

/** Compact Temple-Paper planet pill with Pro Hybrid orb + localized name. */
export function GrahaChip({
  graha,
  locale = "en",
  size = 18,
  active = false,
  suffix,
  onClick,
  className,
}: {
  graha?: string | null;
  locale?: string;
  size?: number;
  active?: boolean;
  suffix?: string;
  onClick?: () => void;
  className?: string;
}) {
  const id = toGrahaId(graha);
  if (!id) return null;
  const lang = grahaLang(locale);
  const label = grahaName(id, lang) || id;
  const base = cn(
    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium leading-none transition-colors",
    active
      ? "border-gold-accent bg-gold-wash text-ink"
      : "border-line bg-paper text-ink hover:bg-sunken/70",
    onClick && "cursor-pointer",
    className,
  );
  const content = (
    <>
      <GrahaIcon graha={id} size={size} decorative />
      <span>{label}</span>
      {suffix ? <span className="text-[11px] font-semibold text-gold-text">{suffix}</span> : null}
    </>
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={base}>
        {content}
      </button>
    );
  }
  return <span className={base}>{content}</span>;
}
