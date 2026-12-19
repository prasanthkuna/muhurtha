/**
 * Muhūrta voice (v3, 2026-11-12): one adaptive voice per language (no personas). English is
 * polished, Telugu is casual and friendly but respectful enough for elders, Hindi is natural
 * spoken Hindi (not bookish). One place for how the app talks in each language.
 * Used by the reading prompt, the Ask prompt, sanitizers and the voice lint tests.
 * Pure module (no Deno APIs) so tests and the PWA lint can import it.
 */
export type VoiceLocale = "en" | "te" | "hi";

export const ENGLISH_VOICE = [
  "ENGLISH VOICE: sharp, warm, and clear, like a seasoned mentor who knows Jyotisha well. Short, punchy sentences (10–20 words), natural contractions (you're, it's, don't); no slang, no hype, no jokes at the reader's expense.",
  "Plain words: say 'good time' or 'slot', never 'window'; 'good' or 'lucky', never 'auspicious' or 'favourable'; never 'energies', 'harness', 'navigate', 'delve', 'embark', 'journey', 'tapestry', 'realm', 'align', 'resonate', 'standing', 'measure', or 'unlock your potential'.",
  "No LinkedIn or fortune-cookie lines (no 'clarity', 'momentum', 'follow-through', 'structure', 'steady' stacked together). Give one concrete, real-life example or practical mitigation step instead.",
  "Astro words only when needed, with a 2–4 word gloss the first time: 'Jupiter–Saturn (your current planet period)', '<natal nakshatra> (your birth star)', 'Rahu Kalam (the daily ~90-min no-new-starts slot)'.",
  "Don't lean on pet words: 'routine', 'clean', 'practical', 'calm', 'gentle', 'clear' at most 3 times each across the whole reading. Vary them.",
  "No em-dash chains, no 'not X, but Y' templates, no rhetorical triplets, no fear, no doom.",
  "'Birth star' means only the natal nakshatra. Name today's star or tithi in plain words when it's the day's hook; never write the words 'tara', 'yoga' or 'day tone'.",
].join(" ");

export const TELUGU_VOICE = [
  "TELUGU VOICE: సహజమైన, మర్యాదపూర్వక హైదరాబాద్ తెలుగు — దగ్గరి పెద్దవారు లేదా నమ్మకమైన గురువు ఎదురుగా కూర్చుని మాట్లాడినట్టు. Telugu script ONLY (U+0C00–U+0C7F); ZERO Tamil, Kannada, Malayalam, Devanagari, or Latin letters.",
  "Always respectful మీరు (చేయండి, చూడండి, ఉంటారు, occasional అండీ); never bare నువ్వు commands (చేయి, చూడు, ఉంచు); never రా, రేయ్, నీకు, నీ, బ్రో, మచ్చా.",
  "Write natively in everyday spoken Telugu — never translate English word-for-word and never invent calques like అసలు లాగుడు, ప్రధానకాలం, అంతరకాలం. Keep English loanwords minimal (only ఫోన్, టైమ్, and month names); prefer everyday Telugu like ఏర్పాటు, అండ, కంగారు, కుటుంబం, ఉద్యోగం, డబ్బు.",
  "Use spoken forms: చేయొచ్చు (not చేయవచ్చు), వద్దు/చేయకండి, అయిపోయింది, కాస్త, కొంచెం, ఇంకా, కానీ, అలాగే. Never use bookish words: కలదు, యొక్క, మరియు, కిటికీ, విండో, సమయ విండో, అనుకూలమైన కాలం, ప్రయత్నించండి, శుభప్రదమైన, దయచేసి, తదుపరి, అధ్యాయం, ప్రణాళిక, ఆందోళన.",
  "Short, crisp sentences with one real-life example or concrete step. Astro words: plain Telugu names (గురువు, శని, రాహుకాలం, నక్షత్రం) with a brief plain gloss when needed.",
].join(" ");

export const HINDI_VOICE = [
  "HINDI VOICE: warm, natural spoken Hindi in Devanagari (U+0900–U+097F only; zero Tamil/Telugu/other script drift), respectful आप, easy for both young adults and elders.",
  "Short, clear sentences; everyday words like समय, काम, घर, पैसा, आराम (only फ़ोन and टाइम as loans). Never use heavy bookish words: खिड़की, ब्रह्मांड, कॉस्मिक, एवं, तथा, अतः, हेतु, फलदायी, कदापि.",
  "Give one concrete real-life step or example instead of abstract filler. Astro words only when needed, with a brief plain gloss.",
].join(" ");

export const VOICE_BLOCK: Record<VoiceLocale, string> = { en: ENGLISH_VOICE, te: TELUGU_VOICE, hi: HINDI_VOICE };

export const DATE_RULE =
  "Dates: never write ISO dates (2026-10-24) or YYYY-MM. Write them like people do: '24 Oct', 'next Friday', 'mid-November', 'early 2027' (Telugu: '24 అక్టోబర్', Hindi: '24 अक्टूबर').";

/** Words the voice lint rejects in static strings and sampled LLM output (case-insensitive). */
export const VOICE_BANNED: Record<VoiceLocale, string[]> = {
  en: ["auspicious", "favourable", "favorable", "energies", "harness", "navigate", "delve", "tapestry", "embark", "the universe", "cosmic", "stars align", "manifest"],
  te: ["కిటికీ", "విండో", "మరియు", "అధ్యాయం", "దయచేసి", "శుభప్రదమైన", "ఐచ్ఛికం", "విఫలమైంది", "ధృవీకరించబడింది", "బ్రో", "మచ్చా", "ఒరేయ్"],
  hi: ["खिड़की", "ब्रह्मांड", "कॉस्मिक", "एवं", "तथा", "अतः", "हेतु", "फलदायी", "कदापि"],
};

/**
 * Corporate / tech-job jargon that reads like a work ticket, not a personal reading
 * ("fixing backend operational glitches", "internal workflow bottlenecks"). Allowed only when
 * the user's own profession is known (the reading facts never carry one today).
 */
export const JARGON_RE: Record<VoiceLocale, RegExp> = {
  en: /\b(back-?end|front-?end|operational|operations|workflows?|bottlenecks?|stakeholders?|deliverables?|kpis?|synerg(y|ies)|bandwidth|pipelines?|sprints?|tech stack|scal(e|ing) up|scalab\w*|optimi[sz]e\w*|leverag(e|ing)|action items?|deep dive|circle back|low-hanging fruit|glitch(es)?|debug\w*|deploy\w*|onboarding|roadmaps?|ROI|SOPs?|escalat\w*|ticket(s)?|backlogs?|coding)\b/i,
  te: /(కోడింగ్|బ్యాకెండ్|ఫ్రంటెండ్|వర్క్‌ఫ్లో|వర్క్ ఫ్లో|బాటిల్‌నెక్|బాటిల్ నెక్|స్టేక్‌హోల్డర్|డెలివరబుల్|ఆపరేషనల్|ఆపరేషన్స్|పైప్‌లైన్|స్ప్రింట్|బ్యాండ్‌విడ్త్|గ్లిచ్|డీబగ్|డిప్లాయ్|రోడ్‌మ్యాప్|బ్యాక్‌లాగ్)/,
  hi: /(बैकएंड|फ्रंटएंड|वर्कफ़्लो|वर्कफ्लो|बॉटलनेक|स्टेकहोल्डर|डिलीवरेबल|ऑपरेशनल|पाइपलाइन|स्प्रिंट|बैंडविड्थ|ग्लिच|डीबग|डिप्लॉय)/,
};

export function jargonHits(text: string, locale: VoiceLocale): string[] {
  const re = new RegExp(JARGON_RE[locale].source, JARGON_RE[locale].flags.includes("g") ? JARGON_RE[locale].flags : JARGON_RE[locale].flags + "g");
  return [...new Set([...text.matchAll(re)].map((m) => m[0].toLowerCase()))];
}

/** Bare నువ్వు imperatives that must not appear on buttons / CTAs (word-final). */
export const TE_BARE_IMPERATIVE_RE = /(?:^|\s)(?:చేయి|చూడు|ఉంచు|పంపు|జోడించు|తొలగించు|దాచు|ఆపు|అడుగు|గుర్తించు|తెరువు|ఎంచుకో|రాయి|వెతుకు)(?=$|[\s.!?,])/u;

export const ISO_DATE_RE = /\b\d{4}-\d{2}-\d{2}\b|\b\d{4}-\d{2}\b(?!-)/;

const MONTHS: Record<VoiceLocale, string[]> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  te: ["జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జూలై", "ఆగస్టు", "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్"],
  hi: ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"],
};

/** "2026-10-24" -> "24 Oct" (year kept when it isn't `currentYear`). */
export function humanDate(iso: string, locale: VoiceLocale, currentYear = new Date().getUTCFullYear()): string {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(iso);
  if (!m) return iso;
  const y = Number(m[1]), mo = Number(m[2]);
  if (mo < 1 || mo > 12) return iso;
  const mon = MONTHS[locale][mo - 1];
  const yr = y === currentYear ? "" : ` ${y}`;
  if (!m[3]) return `${mon} ${y}`;
  return `${Number(m[3])} ${mon}${yr}`;
}

/** Replace any ISO date / year-month in prose with a human date. */
export function humanizeDates(text: string, locale: VoiceLocale, currentYear?: number): string {
  return text
    .replace(/\b(\d{4}-\d{2}-\d{2})\b/g, (d) => humanDate(d, locale, currentYear))
    .replace(/\b(\d{4}-\d{2})\b(?!-)/g, (d) => humanDate(d, locale, currentYear));
}

const EN_FIX: [RegExp, string][] = [
  [/\btime windows\b/gi, "time slots"],
  [/\btime window\b/gi, "time slot"],
  [/\bwindows\b/g, "slots"],
  [/\bWindows\b/g, "Slots"],
  [/\bwindow\b/g, "slot"],
  [/\bWindow\b/g, "Slot"],
  [/\bauspicious\b/g, "lucky"],
  [/\bAuspicious\b/g, "Lucky"],
  [/\bfavou?rable\b/g, "good"],
  [/\bFavou?rable\b/g, "Good"],
  [/\benergies\b/g, "energy"],
  [/\bharness\b/g, "use"],
  [/\bnavigate\b/g, "handle"],
  [/\bnavigating\b/g, "handling"],
  [/\s+—\s+/g, ", "],
];
const TE_FIX: [RegExp, string][] = [
  [/\s*,?\s*మరియు\s+/g, ", "],
  [/\s+అండ్\s+/g, ", "],
  [/కిటికీలు/g, "టైమ్స్"],
  [/విండోలు/g, "టైమ్స్"],
  [/విండో/g, "టైమ్"],
  [/అనుకూలమైన/g, "మంచి"],
  [/కిటికీ/g, "టైమ్"],
  [/దయచేసి\s*/g, ""],
  [/([\u0c15-\u0c39])వచ్చు/g, "$1ొచ్చు"],
  [/ప్రయత్నించండి/g, "ట్రై చేయండి"],
  [/శుభప్రదమైన/g, "మంచి"],
  [/వాగ్దానం చేయడం/g, "మాట ఇచ్చేయడం"],
  [/వాగ్దానాలు/g, "మాటలు"],
  [/వాగ్దానం/g, "మాట"],
  [/అధ్యాయాలు/g, "చాప్టర్లు"],
  [/అధ్యాయం/g, "చాప్టర్"],
  [/అధ్యాయ/g, "చాప్టర్"],
];
const HI_FIX: [RegExp, string][] = [
  [/खिड़कियाँ/g, "समय"],
  [/खिड़की/g, "समय"],
];

/** Deterministic last-mile voice fixes applied to every model string. */
export function polishVoice(text: string, locale: VoiceLocale, currentYear?: number): string {
  if (!text) return text;
  let t = humanizeDates(text, locale, currentYear);
  const rules = locale === "en" ? EN_FIX : locale === "te" ? TE_FIX : HI_FIX;
  for (const [re, to] of rules) t = t.replace(re, to);
  return t.replace(/^,\s*/, "").replace(/\s+,/g, ",").replace(/,\s*,/g, ",");
}

/** Walk any JSON-ish value and polish every string (keys untouched). */
export function polishDeep<T>(v: T, locale: VoiceLocale, skipKeys: Set<string> = new Set(), currentYear?: number): T {
  const walk = (x: unknown, key?: string): unknown => {
    if (typeof x === "string") return key && skipKeys.has(key) ? x : polishVoice(x, locale, currentYear);
    if (Array.isArray(x)) return x.map((y) => walk(y, key));
    if (x && typeof x === "object") {
      return Object.fromEntries(Object.entries(x as Record<string, unknown>).map(([k, y]) => [k, walk(y, k)]));
    }
    return x;
  };
  return walk(v) as T;
}

/** Lint one string; returns human-readable problems. */
export function voiceProblems(text: string, locale: VoiceLocale, opts: { isButton?: boolean } = {}): string[] {
  const out: string[] = [];
  const low = text.toLowerCase();
  for (const w of VOICE_BANNED[locale]) if (low.includes(w.toLowerCase())) out.push(`banned:${w}`);
  if (locale === "en" && /\bwindows?\b/i.test(text)) out.push("banned:window");
  if (ISO_DATE_RE.test(text)) out.push("iso_date");
  for (const j of jargonHits(text, locale)) out.push(`jargon:${j}`);
  if (locale === "te" && opts.isButton && TE_BARE_IMPERATIVE_RE.test(text)) out.push("bare_imperative");
  return out;
}
