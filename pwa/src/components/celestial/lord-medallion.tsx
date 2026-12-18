import { cn } from "@/components/ui/cn";
import { GrahaIcon } from "@/components/celestial/graha-icon";
import { normalizeGraha, type GrahaKey } from "@/design-system/graha";

export const GRAHA_THEME: Record<GrahaKey, { rim: string; glow: string; core: string; ink: string }> = {
  Sun: { rim: "#e09030", glow: "rgba(224,144,48,0.38)", core: "#fff8ed", ink: "#9a5a12" },
  Moon: { rim: "#7a9eb8", glow: "rgba(122,158,184,0.36)", core: "#f2f8fc", ink: "#3d5a72" },
  Mars: { rim: "#c45c4a", glow: "rgba(196,92,74,0.38)", core: "#fff5f2", ink: "#8b3a2f" },
  Mercury: { rim: "#9a8668", glow: "rgba(154,134,104,0.35)", core: "#fbf7ef", ink: "#5e5140" },
  Jupiter: { rim: "#d4a843", glow: "rgba(212,168,67,0.38)", core: "#fffaf0", ink: "#7a5a18" },
  Venus: { rim: "#c9ae74", glow: "rgba(201,174,116,0.36)", core: "#fffdf4", ink: "#7a6332" },
  Saturn: { rim: "#8e774a", glow: "rgba(142,119,74,0.36)", core: "#f6f1e4", ink: "#5a4a2b" },
  Rahu: { rim: "#8a7a62", glow: "rgba(138,122,98,0.35)", core: "#f7f3eb", ink: "#3d364a" },
  Ketu: { rim: "#9a6bb8", glow: "rgba(154,107,184,0.38)", core: "#f8f2fc", ink: "#5a3870" },
  unknown: { rim: "#a67b35", glow: "rgba(166,123,53,0.36)", core: "#fffcf6", ink: "#77541f" },
};

const SIZE = { sm: 36, md: 56, lg: 84 } as const;
const ORB_SIZE = { sm: 24, md: 38, lg: 60 } as const;

export function GrahaMedallion({
  lord,
  size = "md",
  shimmer = false,
  className,
}: {
  lord?: string | null;
  size?: keyof typeof SIZE;
  shimmer?: boolean;
  className?: string;
}) {
  const graha = normalizeGraha(lord);
  const theme = GRAHA_THEME[graha];
  const box = SIZE[size];

  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-full border",
        shimmer && "sign-medallion-shimmer",
        className,
      )}
      style={{
        width: box,
        height: box,
        borderColor: `${theme.rim}88`,
        background: `radial-gradient(circle at 32% 28%, ${theme.core} 0%, #fffcf6 52%, ${theme.core} 100%)`,
        boxShadow: size === "lg" ? `0 8px 24px ${theme.glow}, inset 0 1px 0 rgba(255,255,255,0.85)` : `0 3px 10px ${theme.glow}`,
      }}
    >
      <GrahaIcon graha={graha} size={ORB_SIZE[size]} decorative />
    </div>
  );
}
