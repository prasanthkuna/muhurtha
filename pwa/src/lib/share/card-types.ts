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
  /** Sharer's first name only; never on Bond/match cards. Birth details never go on a card. */
  name?: string;
};

export type CardPayload = {
  v: 1;
  type: CardType;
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
    cta: "See your own day · free",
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
    cta: "మీ రోజు కూడా చూడండి · ఫ్రీ",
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
    cta: "अपना दिन भी देखें · मुफ़्त",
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
  match: { en: "Check your match · free", te: "మీ జోడీ మ్యాచ్ చూడండి · ఫ్రీ", hi: "अपना मिलान देखें · मुफ़्त" },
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
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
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
  const title = clean(d.title, o.type === "quote" ? 240 : 90);
  if (!title) return null;
  const glyph =
    typeof d.glyph === "string" && d.glyph in GLYPHS ? (d.glyph as GlyphName) : undefined;
  const verdict =
    d.verdict === "good" || d.verdict === "mixed" || d.verdict === "avoid" ? d.verdict : undefined;
  const chips = Array.isArray(d.chips)
    ? d.chips.map((c) => clean(c, 40)).filter((c): c is string => Boolean(c)).slice(0, 3)
    : undefined;
  const noNames = o.type === "match" || o.type === "bond" || o.type === "quote";
  return {
    v: 1,
    type: o.type,
    locale,
    data: {
      title,
      value: clean(d.value, o.type === "quote" ? 90 : 48),
      subtitle: clean(d.subtitle, 70),
      body: clean(d.body, 300),
      chips: chips && chips.length ? chips : undefined,
      glyph,
      verdict,
      name: noNames ? undefined : clean(d.name, 24)?.split(" ")[0],
    },
  };
}

/** Plain-text caption that travels with the image / link. */
export function cardCaption(p: CardPayload, url: string): string {
  const L = CARD_LABELS[p.locale];
  if (p.type === "quote") {
    // Title on its own line, then the line, then the link (same shape as the WhatsApp mark).
    return [p.data.value ?? "", `“${p.data.title}”`, "", `${url}`].filter((x, i) => x || i === 2).join("\n");
  }
  const lines = [`${L.eyebrow[p.type]} · ${p.data.title}`];
  if (p.data.value) lines.push(p.data.value);
  lines.push("", `${CARD_CTA[p.type]?.[p.locale] ?? L.cta}: ${url}`);
  return lines.join("\n");
}
