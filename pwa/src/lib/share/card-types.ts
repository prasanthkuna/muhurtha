import { GLYPHS, type GlyphName } from "@/lib/glyphs";

export const CARD_TYPES = [
  "today",
  "window",
  "chapter",
  "decode",
  "timing",
  "finddate",
  "ask",
  "milestone",
  "match",
  "bond",
  "calendar",
  "quote",
] as const;
export type CardType = (typeof CARD_TYPES)[number];
export const CARD_SOURCES = ["you", "past", "forecast", "bond", "calendar", "today", "ask", "yoga", "chart"] as const;
export type CardSource = (typeof CARD_SOURCES)[number];
export const CARD_PLANETS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"] as const;
export type CardPlanet = (typeof CARD_PLANETS)[number];
export type CardChart = { lagna: number; planets: { name: CardPlanet; sign: number }[] };
export type CardTransition = { title: string; body?: string; period?: string };
export type CardEvent = { date: string; start?: string; end?: string; timezone?: string; city?: string; intent?: string };
export type CardLocale = "en" | "te" | "hi";
export type CardSize = "feed" | "og" | "story";
export type CardVerdict = "good" | "mixed" | "avoid";

export const CARD_DIMENSIONS: Record<CardSize, { w: number; h: number }> = {
  feed: { w: 1080, h: 1350 },
  og: { w: 1200, h: 630 },
  story: { w: 1080, h: 1920 },
};

/** Everything a card shows. Built on the device from data the user can already see. */
export type CardData = {
  title: string;
  value?: string;
  subtitle?: string;
  body?: string;
  chips?: string[];
  glyph?: GlyphName;
  verdict?: CardVerdict;
  /** Explicitly shown for provisional dates or compatibility estimates. */
  approximate?: boolean;
  /** Optional next chapter; no private birth details or inferred event dates. */
  transition?: CardTransition;
  /** Explicit exact-chart export, excluding degrees and birth inputs. */
  chart?: CardChart;
  event?: CardEvent;
  /** Sharer's first name only; never on Bond/match cards. Birth details never go on a card. */
  name?: string;
};

export type CardPayload = {
  v: 1;
  type: CardType;
  source?: CardSource;
  locale: CardLocale;
  data: CardData;
};

export const CARD_LABELS: Record<
  CardLocale,
  {
    eyebrow: Record<CardType, string>;
    cta: string;
    forName: (name: string) => string;
    brand: string;
  }
> = {
  en: {
    eyebrow: {
      today: "Today's brief",
      window: "Best time today",
      chapter: "Life chapter",
      decode: "Who I am",
      timing: "Timing check",
      finddate: "Best dates",
      ask: "Asked Muhūrta",
      milestone: "Child milestone",
      match: "Guna Milan",
      bond: "Our bond today",
      calendar: "Good days ahead",
      quote: "A line for you",
    },
    cta: "See your own reading",
    forName: (n) => `For ${n}`,
    brand: "Muhūrta",
  },
  te: {
    eyebrow: {
      today: "ఈరోజు సమ్మరీ",
      window: "ఈరోజు మంచి టైమ్",
      chapter: "లైఫ్ చాప్టర్",
      decode: "నా స్వభావం",
      timing: "టైమ్ చెక్",
      finddate: "మంచి తేదీలు",
      ask: "Muhūrta ని అడిగాను",
      milestone: "పిల్లల మంచి రోజు",
      match: "గుణ మేళనం",
      bond: "ఈరోజు మా బంధం",
      calendar: "రాబోయే మంచి రోజులు",
      quote: "మీకో మాట",
    },
    cta: "మీ గురించి తెలుసుకోండి",
    forName: (n) => `${n} కోసం`,
    brand: "Muhūrta",
  },
  hi: {
    eyebrow: {
      today: "आज का सार",
      window: "आज का शुभ समय",
      chapter: "जीवन अध्याय",
      decode: "मैं कैसा हूँ",
      timing: "समय जाँच",
      finddate: "शुभ तिथियाँ",
      ask: "मुहूर्त से पूछा",
      milestone: "शिशु संस्कार",
      match: "गुण मिलान",
      bond: "आज हमारा रिश्ता",
      calendar: "आने वाले शुभ दिन",
      quote: "आपके लिए एक बात",
    },
    cta: "अपनी रीडिंग देखें",
    forName: (n) => `${n} के लिए`,
    brand: "Muhūrta",
  },
};

export const DEFAULT_GLYPH: Record<CardType, GlyphName> = {
  today: "sunrise",
  window: "goodWindow",
  chapter: "chapter",
  decode: "decode",
  timing: "goodWindow",
  finddate: "findDate",
  ask: "ask",
  milestone: "child",
  match: "bond",
  bond: "bond",
  calendar: "findDate",
  quote: "decode",
};

/** Per-type call to action on the card and the share landing page (falls back to `cta`). */
export const CARD_CTA: Partial<Record<CardType, Record<CardLocale, string>>> = {
  match: { en: "Check your compatibility", te: "మీ బంధం గురించి తెలుసుకోండి", hi: "अपना मिलान देखें" },
};

const SOURCE_COPY: Record<CardSource, Record<CardLocale, { eyebrow: string; cta: string }>> = {
  you: { en: { eyebrow: "My personality", cta: "Discover your personality" }, te: { eyebrow: "నా స్వభావం", cta: "మీ స్వభావం తెలుసుకోండి" }, hi: { eyebrow: "मेरा स्वभाव", cta: "अपना स्वभाव जानें" } },
  past: { en: { eyebrow: "My journey", cta: "Explore your past" }, te: { eyebrow: "నా గతం", cta: "మీ గతం తెలుసుకోండి" }, hi: { eyebrow: "मेरी जीवन यात्रा", cta: "अपना अतीत देखें" } },
  forecast: { en: { eyebrow: "My next chapter", cta: "Explore your next chapter" }, te: { eyebrow: "నా రాబోయే దశ", cta: "మీ రాబోయే దశ చూడండి" }, hi: { eyebrow: "मेरा अगला दौर", cta: "अपना अगला दौर देखें" } },
  bond: { en: { eyebrow: "Our bond", cta: "Check your compatibility" }, te: { eyebrow: "మా బంధం", cta: "మీ బంధం తెలుసుకోండి" }, hi: { eyebrow: "हमारा रिश्ता", cta: "अपना मिलान देखें" } },
  calendar: { en: { eyebrow: "A time to remember", cta: "Check another date" }, te: { eyebrow: "ఎంచుకున్న సమయం", cta: "మరో తేదీ చూడండి" }, hi: { eyebrow: "चुना हुआ समय", cta: "दूसरी तारीख देखें" } },
  today: { en: { eyebrow: "My day", cta: "See your day" }, te: { eyebrow: "నా రోజు", cta: "మీ రోజు చూడండి" }, hi: { eyebrow: "मेरा दिन", cta: "अपना दिन देखें" } },
  ask: { en: { eyebrow: "A shared insight", cta: "Ask your own question" }, te: { eyebrow: "ఒక ఆలోచన", cta: "మీ ప్రశ్న అడగండి" }, hi: { eyebrow: "एक विचार", cta: "अपना सवाल पूछें" } },
  yoga: { en: { eyebrow: "A classical yoga", cta: "Discover your yogas" }, te: { eyebrow: "ఒక జ్యోతిష్య యోగం", cta: "మీ యోగాలు చూడండి" }, hi: { eyebrow: "एक ज्योतिष योग", cta: "अपने योग देखें" } },
  chart: { en: { eyebrow: "My birth chart", cta: "Explore your chart" }, te: { eyebrow: "నా రాశి చక్రం", cta: "మీ చక్రం చూడండి" }, hi: { eyebrow: "मेरी जन्म कुंडली", cta: "अपनी कुंडली देखें" } },
};

export function isCardSource(v: unknown): v is CardSource {
  return typeof v === "string" && (CARD_SOURCES as readonly string[]).includes(v);
}

export function cardSource(p: Pick<CardPayload, "type" | "source">): CardSource {
  if (p.source) return p.source;
  switch (p.type) {
    case "chapter": return "forecast";
    case "match": case "bond": return "bond";
    case "timing": case "finddate": case "calendar": case "milestone": return "calendar";
    case "today": case "window": return "today";
    case "ask": return "ask";
    default: return "you";
  }
}

export function cardEyebrow(p: Pick<CardPayload, "type" | "source" | "locale">): string {
  return p.source ? SOURCE_COPY[p.source][p.locale].eyebrow : CARD_LABELS[p.locale].eyebrow[p.type];
}

export function cardCTA(p: Pick<CardPayload, "type" | "source" | "locale">): string {
  return SOURCE_COPY[cardSource(p)][p.locale].cta;
}

const SHARE_ACTIONS: Record<CardSource, Record<CardLocale, string>> = {
  you: { en:"Share my personality", te:"నా స్వభావం పంచుకోండి", hi:"मेरा स्वभाव शेयर करें" },
  past: { en:"Share my journey", te:"నా గతాన్ని పంచుకోండి", hi:"मेरी यात्रा शेयर करें" },
  forecast: { en:"Share my next chapter", te:"నా రాబోయే దశ పంచుకోండి", hi:"मेरा अगला दौर शेयर करें" },
  bond: { en:"Share our bond", te:"మా బంధం పంచుకోండి", hi:"हमारा रिश्ता शेयर करें" },
  calendar: { en:"Share this date", te:"ఈ తేదీ పంచుకోండి", hi:"यह तारीख शेयर करें" },
  today: { en:"Share my day", te:"నా రోజు పంచుకోండి", hi:"मेरा दिन शेयर करें" },
  ask: { en:"Share selected insight", te:"ఎంచుకున్న మాట పంచుకోండి", hi:"चुनी हुई बात शेयर करें" },
  yoga: { en:"Share this yoga", te:"ఈ యోగం పంచుకోండి", hi:"यह योग शेयर करें" },
  chart: { en:"Share my chart", te:"నా చక్రం పంచుకోండి", hi:"मेरी कुंडली शेयर करें" },
};
export function shareActionLabel(source: CardSource, locale: string) {
  return SHARE_ACTIONS[source][locale === "te" || locale === "hi" ? locale : "en"];
}

export const CARD_NOTES: Record<CardLocale, { approximate: string; interpretation: string; now: string; next: string; chart: string }> = {
  en: { approximate: "Approximate · not a confirmed result", interpretation: "Traditional interpretation · not a guarantee", now: "Now", next: "Next", chart: "Lahiri sidereal · whole signs" },
  te: { approximate: "అంచనా మాత్రమే · ఖచ్చితం కాదు", interpretation: "సంప్రదాయ విశ్లేషణ · హామీ కాదు", now: "ఇప్పుడు", next: "తదుపరి", chart: "లాహిరి అయనాంశం · రాశికి ఒక భావం" },
  hi: { approximate: "अनुमानित · पक्का परिणाम नहीं", interpretation: "पारंपरिक व्याख्या · गारंटी नहीं", now: "अभी", next: "आगे", chart: "लाहिड़ी अयनांश · राशि आधारित भाव" },
};

function clean(raw: unknown, max: number): string | undefined {
  if (typeof raw !== "string") return undefined;
  // Strip control chars and markdown emphasis; collapse whitespace.
  const s = raw
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/[*_`#>]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return undefined;
  if (s.length <= max) return s;
  // Keep Indic grapheme clusters intact and prefer a word boundary.
  let cut = "";
  for (const part of new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s)) {
    if (cut.length + part.segment.length > max - 1) break;
    cut += part.segment;
  }
  const lastSpace = cut.lastIndexOf(" ");
  if (lastSpace > max * 0.75) cut = cut.slice(0, lastSpace);
  return `${cut.trimEnd()}…`;
}

export function isCardType(v: unknown): v is CardType {
  return typeof v === "string" && (CARD_TYPES as readonly string[]).includes(v);
}

/** Validate + clamp an untrusted payload. Returns null when unusable. */
export function sanitizeCardPayload(input: unknown): CardPayload | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  if (!isCardType(o.type)) return null;
  const locale: CardLocale = o.locale === "te" || o.locale === "hi" ? o.locale : "en";
  const d = (o.data && typeof o.data === "object" ? o.data : {}) as Record<string, unknown>;
  const source = isCardSource(o.source) ? o.source : undefined;
  const title = clean(d.title, o.type === "quote" && !source ? 240 : 110);
  if (!title) return null;
  const glyph =
    typeof d.glyph === "string" && Object.prototype.hasOwnProperty.call(GLYPHS, d.glyph) ? (d.glyph as GlyphName) : undefined;
  const verdict =
    d.verdict === "good" || d.verdict === "mixed" || d.verdict === "avoid" ? d.verdict : undefined;
  const chips = Array.isArray(d.chips)
    ? d.chips.map((c) => clean(c, 40)).filter((c): c is string => Boolean(c)).slice(0, 3)
    : undefined;
  const noNames = o.type === "match" || o.type === "bond" || o.type === "quote" || o.type === "milestone" || source === "bond" || source === "chart" || source === "ask";
  const rawTransition = d.transition && typeof d.transition === "object" ? d.transition as Record<string, unknown> : null;
  const transitionTitle = source === "forecast" ? clean(rawTransition?.title, 110) : undefined;
  const transition = transitionTitle ? { title: transitionTitle, body: clean(rawTransition?.body, 240), period: clean(rawTransition?.period, 65) } : undefined;
  const rawChart = d.chart && typeof d.chart === "object" ? d.chart as Record<string, unknown> : null;
  const validSign = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 12;
  let chart: CardChart | undefined;
  if (source === "chart") {
    if (!rawChart || !validSign(rawChart.lagna) || !Array.isArray(rawChart.planets) || rawChart.planets.length !== 9 || d.approximate === true) return null;
    const planets: CardChart["planets"] = [];
    for (const raw of rawChart.planets) {
      if (!raw || typeof raw !== "object") return null;
      const item = raw as Record<string, unknown>;
      if (!CARD_PLANETS.includes(item.name as CardPlanet) || !validSign(item.sign)) return null;
      planets.push({ name: item.name as CardPlanet, sign: item.sign });
    }
    if (new Set(planets.map(p => p.name)).size !== 9) return null;
    // Canonical ordering keeps identical chart snapshots stable.
    chart = { lagna: rawChart.lagna, planets: CARD_PLANETS.map(name => planets.find(p => p.name === name)!) };
  }
  const rawEvent = d.event && typeof d.event === "object" ? d.event as Record<string, unknown> : null;
  let event: CardEvent | undefined;
  if (rawEvent && (source === "calendar" || source === "today")) {
    const validTime = (x: unknown): x is string => typeof x === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(x);
    const date = rawEvent.date;
    const validDate = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
    const zone = typeof rawEvent.timezone === "string" && rawEvent.timezone.length <= 80 ? rawEvent.timezone : undefined;
    let timezone: string | undefined;
    if (zone) try { timezone = new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions().timeZone; } catch { /* reject invalid IANA zone */ }
    if (validDate) {
      const timesValid = validTime(rawEvent.start) && validTime(rawEvent.end) && (rawEvent.start as string) < (rawEvent.end as string) && !!timezone;
      event = { date: date as string, start: timesValid ? rawEvent.start as string : undefined, end: timesValid ? rawEvent.end as string : undefined, timezone, city: clean(rawEvent.city, 65), intent: typeof rawEvent.intent === "string" && /^[a-z][a-z0-9_]{0,39}$/.test(rawEvent.intent) ? rawEvent.intent : undefined };
    }
  }
  return {
    v: 1,
    type: o.type,
    source,
    locale,
    data: {
      title,
      value: clean(d.value, o.type === "quote" && !source ? 110 : 85),
      subtitle: clean(d.subtitle, 100),
      body: clean(d.body, 360),
      chips: chips && chips.length ? chips : undefined,
      glyph,
      verdict,
      approximate: d.approximate === true ? true : undefined,
      transition,
      chart,
      event,
      name: noNames ? undefined : clean(d.name, 24)?.split(" ")[0],
    },
  };
}

/** Plain-text caption that travels with the image / link. */
export function cardCaption(p: CardPayload, url: string): string {
  const lines = [cardEyebrow(p), p.data.title];
  if (p.type === "quote" && !p.source && p.data.value) lines.splice(1, 0, p.data.value);
  else if (p.data.value) lines.push(p.data.value);
  if (p.data.subtitle) lines.push(p.data.subtitle);
  if (p.data.event) {
    const ev = p.data.event;
    lines.push([ev.date, ev.start && ev.end ? ev.start + "–" + ev.end : "", ev.city, ev.timezone].filter(Boolean).join(" · "));
  }
  if (p.data.body) lines.push(p.data.body);
  if (p.data.transition) {
    lines.push(`${CARD_NOTES[p.locale].next}: ${p.data.transition.title}`);
    if (p.data.transition.period) lines.push(p.data.transition.period);
    if (p.data.transition.body) lines.push(p.data.transition.body);
  }
  if (p.data.approximate) lines.push(CARD_NOTES[p.locale].approximate);
  else if (["you", "past", "forecast", "bond", "yoga", "ask"].includes(cardSource(p))) lines.push(CARD_NOTES[p.locale].interpretation);
  lines.push("", `${cardCTA(p)}: ${url}`);
  return lines.join("\n");
}
