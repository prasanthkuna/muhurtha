export type Tri = { en: string; te: string; hi: string };
export type Strength = "strong" | "likely" | "watch" | "avoid";
export type Cell = "strong" | "good" | "mixed" | "careful";
export type AreaId = "money" | "career" | "relationship" | "children" | "health";

export type AreaWindow = { from: string; to: string };
export type FcLine = { strength: Strength; text: Tri; from?: string; to?: string; why: string; proof?: Tri };
export type AreaForecast = {
  id: AreaId;
  title: Tri;
  headline: Tri;
  lines: FcLine[];
  doNow: Tri;
  avoid: Tri;
  remedy: Tri;
  peakWindow?: AreaWindow | null;
  watchWindow?: AreaWindow | null;
  mitigate?: Tri[];
  practice?: Tri;
  proof?: Tri;
};
export type Forecast = {
  version: string;
  identity: {
    star: Tri; pada: number; syllable: string; rasi: Tri; lagna: Tri | null;
    yoni: Tri; gana: Tri; essence: Tri; line: Tri;
  };
  past: FcLine[];
  running: { planet: Tri; sub: Tri; from: string; to: string; line: Tri; why: string };
  next: { planet: Tri; from: string; to: string; line: Tri } | null;
  bestWindow: { from: string; to: string; line: Tri; why: string } | null;
  areas: AreaForecast[];
  months: { from: string; to: string; cells: Record<AreaId, Cell> }[];
  sadeSati: { on: boolean; nextFrom: string | null; nextTo: string | null; line: Tri };
  remedies: { day: string; text: string; kind: string }[];
  moneyDays?: { date: string; kind: "collect" | "repay" | "hold"; start?: string; end?: string }[];
};

export function parseForecast(raw: unknown): Forecast | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Forecast;
  if (!o.identity?.line || !Array.isArray(o.areas) || !o.running?.line) return null;
  return o;
}

export function pick(tri: Tri | undefined, locale: string): string {
  if (!tri) return "";
  return locale === "te" ? tri.te : locale === "hi" ? tri.hi : tri.en;
}
