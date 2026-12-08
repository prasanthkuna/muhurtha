export type TimingWindow = {
  start: string;
  end: string;
  label: string;
};

export type PurposeCheckResult = {
  status: string;
  headline: string;
  summary: string;
  actionLine: string;
  timingNote: string;
  bestWindows: TimingWindow[];
  cautionWindows: TimingWindow[];
  betterOptions: { label: string; detail: string }[];
  supportingFactors: string[];
  cautionFactors: string[];
  limitations: string[];
  factors: { name?: string; value?: string }[];
  personalSignals: string[];
  domainLenses: string[];
  shareHook?: string;
  targetDate?: string;
  locationLabel?: string;
  timezone?: string;
  candidateDates: {
    date: string;
    status: string;
    tithi: string;
    nakshatra: string;
    rank: number;
  }[];
  method?: string;
};

/** MUH-18 AI Ask answer (owner only for now): headline, chart reasons with a planet, engine dates, one tip. */
export type AskAi = {
  kind: "answer" | "redirect";
  headline: string;
  why: { planet: string; text: string }[];
  when: { from: string; to: string; label: string; good: boolean }[];
  tip: string;
};

export type AskAnswerResult = {
  sessionId: string;
  ai?: AskAi | null;
  directAnswer: string;
  bestTime: string;
  cautionTime: string;
  betterOption: string;
  actionLine: string;
  simpleWhy?: string;
  shareHook?: string;
  goodWindows: TimingWindow[];
  cautionWindows: TimingWindow[];
  freeRemainingToday?: number;
  /** Live AI (streamed Ask): deterministic follow-ups, consent memory candidates, engine date. */
  chips?: { label: string; kind: string; value: string }[];
  remember?: string[];
  suggestedDate?: string | null;
  partial?: boolean;
  answerId?: string;
  /** Screens the answer draws on (shown as "From: Today · Calendar" chips). */
  sources?: ("today" | "calendar" | "life" | "decode")[];
};

function windows(raw: unknown): TimingWindow[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((w): w is Record<string, unknown> => typeof w === "object" && w !== null)
    .map((w) => ({
      start: w.start?.toString() ?? "",
      end: w.end?.toString() ?? "",
      label: w.label?.toString() ?? "",
    }))
    .filter((w) => w.start && w.end);
}

export function parsePurposeCheck(json: Record<string, unknown>): PurposeCheckResult {
  const betterRaw = json.better_options;
  const betterOptions = Array.isArray(betterRaw)
    ? betterRaw
        .filter((o): o is Record<string, unknown> => typeof o === "object" && o !== null)
        .map((o) => ({
          label: o.label?.toString() ?? "",
          detail: o.detail?.toString() ?? "",
        }))
    : [];

  const factorsRaw = json.factors;
  const factors = Array.isArray(factorsRaw)
    ? factorsRaw
        .filter((f): f is Record<string, unknown> => typeof f === "object" && f !== null)
        .map((f) => ({
          name: f.name?.toString(),
          value: f.value?.toString(),
        }))
    : [];

  const strList = (k: string) => {
    const v = json[k];
    return Array.isArray(v) ? v.map(String) : [];
  };

  return {
    status: json.status?.toString() ?? "",
    headline: json.headline?.toString() ?? "",
    summary: json.summary?.toString() ?? "",
    actionLine: json.action_line?.toString() ?? "",
    timingNote: json.timing_note?.toString() ?? "",
    bestWindows: windows(json.best_windows),
    cautionWindows: windows(json.caution_windows),
    betterOptions,
    supportingFactors: strList("supportingFactors"),
    cautionFactors: strList("cautionFactors"),
    limitations: strList("limitations"),
    factors,
    personalSignals: strList("personalSignals"),
    domainLenses: strList("domainLenses"),
    shareHook: json.shareHook?.toString(),
    targetDate: json.targetDate?.toString(),
    locationLabel: json.locationLabel?.toString(),
    timezone: json.timezone?.toString(),
    method: json.method?.toString(),
    candidateDates: Array.isArray(json.candidateDates)
      ? json.candidateDates
          .filter((c): c is Record<string, unknown> => typeof c === "object" && c !== null)
          .map((c) => ({
            date: c.date?.toString() ?? "",
            status: c.status?.toString() ?? "",
            tithi: c.tithi?.toString() ?? "",
            nakshatra: c.nakshatra?.toString() ?? "",
            rank: Number(c.rank) || 0,
          }))
      : [],
  };
}

function parseAskAi(raw: unknown): AskAi | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const headline = typeof o.headline === "string" ? o.headline.trim() : "";
  if (!headline) return null;
  const arr = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]).filter((x) => x && typeof x === "object") : []);
  return {
    kind: o.kind === "redirect" ? "redirect" : "answer",
    headline,
    why: arr(o.why).map((w) => ({ planet: String(w.planet ?? "none"), text: String(w.text ?? "") })).filter((w) => w.text).slice(0, 2),
    when: arr(o.when).map((w) => ({ from: String(w.from ?? ""), to: String(w.to ?? ""), label: String(w.label ?? ""), good: w.good === true })).filter((w) => w.from).slice(0, 3),
    tip: typeof o.tip === "string" ? o.tip : "",
  };
}

export function parseAskAnswer(json: Record<string, unknown>): AskAnswerResult {
  const access =
    json.askAccess && typeof json.askAccess === "object"
      ? (json.askAccess as Record<string, unknown>)
      : {};
  return {
    sessionId: json.sessionId?.toString() ?? "",
    ai: parseAskAi(json.ai),
    directAnswer: json.directAnswer?.toString() ?? "",
    bestTime: json.bestTime?.toString() ?? "",
    cautionTime: json.cautionTime?.toString() ?? "",
    betterOption: json.betterOption?.toString() ?? "",
    actionLine: json.actionLine?.toString() ?? "",
    simpleWhy: json.simpleWhy?.toString(),
    shareHook: json.shareHook?.toString(),
    goodWindows: windows(json.goodWindows),
    cautionWindows: windows(json.cautionWindows),
    chips: Array.isArray(json.chips)
      ? (json.chips as Record<string, unknown>[])
        .filter((c) => c && typeof c === "object" && typeof c.label === "string")
        .map((c) => ({ label: String(c.label), kind: String(c.kind ?? "ask"), value: String(c.value ?? c.label) }))
      : undefined,
    remember: Array.isArray(json.remember) ? (json.remember as unknown[]).filter((x): x is string => typeof x === "string") : undefined,
    suggestedDate: typeof json.suggestedDate === "string" ? json.suggestedDate : null,
    partial: json.partial === true,
    answerId: json.answerId?.toString(),
    sources: Array.isArray(json.sources)
      ? (json.sources as unknown[]).filter((x): x is "today" | "calendar" | "life" | "decode" => x === "today" || x === "calendar" || x === "life" || x === "decode")
      : undefined,
    freeRemainingToday:
      typeof access.freeRemainingToday === "number"
        ? access.freeRemainingToday
        : Number(access.freeRemainingToday) || undefined,
  };
}

export function formatAskMessage(result: AskAnswerResult): string {
  const parts = [result.directAnswer];
  if (result.bestTime) parts.push(`Best time: ${result.bestTime}`);
  if (result.cautionTime) parts.push(`Go lighter: ${result.cautionTime}`);
  if (result.betterOption) parts.push(`Better option: ${result.betterOption}`);
  if (result.actionLine) parts.push(result.actionLine);
  if (result.simpleWhy) parts.push(result.simpleWhy);
  return parts.filter(Boolean).join("\n\n");
}
