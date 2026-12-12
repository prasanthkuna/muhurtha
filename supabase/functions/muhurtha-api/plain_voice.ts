// MUH-25 shared plain-language rules for Decode, the Life map, Ask and the Pro screens (EN/TE/HI). Separate from voice.ts (Ask voice v3).
/**
 * MUH-25 one voice for every writer (Decode, Life map, Today/Bond/Calendar, Ask, Telugu repair).
 * Pure strings, no imports, so any module can use it without import cycles.
 * LANG = language and register rules. PLAIN = no chart words in the reader's text. EXAMPLES = good vs bad lines.
 */
export type VoiceLocale = "en" | "te" | "hi";

/** Words the model overuses; ordinary words (act, effort, support, settle, steady, quiet) are allowed. */
export const AVOID = ["journey", "navigate", "embrace", "foster", "thrive", "resilience", "realm", "tapestry", "universe", "blessing", "a sense of", "selfhood", "intertwine", "meaningful", "chapter", "plot", "scene", "logline", "twist"];

export const LANG: Record<VoiceLocale, string> = {
  en: [
    "LANGUAGE: plain, warm English, like a sharp friend who knows you well talking over tea. Grade-6 words, short sentences, contractions fine.",
    "Say it straight: state the pattern as a fact about this person. Never hedge with may, might, could, perhaps, probably, tends to or likely. No abstract noun piles ('a sense of grounded stability'): give one concrete everyday picture.",
    "No semicolons, no brackets, no lists of three nouns. Sentence case for titles (capitalise only the first word and names). No emoji, no scores, no house numbers, no film or movie words.",
    "A tip is one short sentence that starts with a verb ('Write down one goal for this year.').",
  ].join("\n"),
  te: [
    "LANGUAGE: Telugu script only (U+0C00 to U+0C7F), every word, every title. Never Tamil, Kannada, Malayalam, Devanagari or Latin letters. Sentences end with a full stop, never ।.",
    "VOICE: warm, polite-casual Hyderabad Telugu, the way a close, respectful friend talks. Always మీరు with spoken endings (ఉంటారు, చేస్తారు, అనిపిస్తుంది, -ండి). Never నువ్వు, నీకు, రా, రేయ్.",
    "WORDS: everyday spoken words only. The only English loanwords allowed are ఫోన్ and టైమ్ (plus month names). No డీల్, బాస్, క్రెడిట్, రిమోట్, స్క్రీన్, ఫంక్షన్, ప్లాన్, కెరీర్, ఫ్యామిలీ, సపోర్ట్, మూడ్, టెన్షన్. No bookish words: కలదు, యొక్క, మరియు, తద్వారా, ప్రణాళిక, విశ్వాసం, ఆందోళన, తెలియజేయ, కేటాయించ, శ్రద్ధగా, అధిపతి, సూచన, విభాగం, ఫలితాలు ఇస్తాడు, ఆరోగ్య సంరక్షణ, స్నేహపూర్వక. Say టైమ్ పెట్టండి (not సమయం కేటాయించండి), చెప్పండి (not తెలియజేయండి), జాగ్రత్తగా (not శ్రద్ధగా). Join with ఇంకా, కానీ, అలాగే, never మరియు.",
    "THINK IN TELUGU: write the way a Hyderabad friend says it out loud, never an English sentence translated word for word. Bad calques: 'మాటలు మండుతుండటంతో', 'సులువుగా తెరుచుకుంటుంది', 'ఆకలి' for ambition, long noun chains joined by commas.",
    "Say it straight: no ఉండొచ్చు / రావచ్చు / అవ్వొచ్చు hedges, state the pattern plainly. No semicolons, no brackets. No emoji, no scores, no house numbers.",
    "A tip or suggestion is one short sentence that ENDS with its verb (…రాసి పెట్టుకోండి.). Never open it with a verb and a comma.",
  ].join("\n"),
  hi: [
    "LANGUAGE: natural spoken Hindi in Devanagari, warm and respectful (आप). Everyday words, no heavy Sanskrit, no English loanwords except फ़ोन and टाइम.",
    "State the pattern plainly, no hedging. No semicolons, no brackets, no emoji, no scores, no house numbers. A tip is one short sentence.",
  ].join("\n"),
};

/** For screen copy (not Ask, which may name planets the way its data does). */
export const PLAIN: Record<VoiceLocale, string> = {
  en: "NO CHART WORDS in the reader's text: never write planet names, signs, stars, houses, lords, rulers, periods, phases, transits or Sanskrit terms (Mahadasha, Antardasha, Pratyantar, Lagna, rising, nakshatra, D9, D10, yoga names, Sade Sati, Ashtama Shani, Atmakaraka). The facts you get already say what the chart means: turn them into life, habits and feelings.",
  te: "జాతకం మాటలు వద్దు: గ్రహాల పేర్లు, రాశి, నక్షత్రం, లగ్నం, స్థానం, అధిపతి, దశ, మహాదశ, అంతర్దశ, గోచారం, ఏలినాటి శని, అష్టమ శని, అర్ధాష్టమ శని, యోగం పేర్లు, పదో విభాగం, దశాంశ అనే మాటలు రాయకండి. ఇచ్చిన వాస్తవాలు జాతకం అర్థాన్ని ఇప్పటికే చెబుతున్నాయి: వాటిని జీవితం, అలవాట్లు, మనసులోని భావాలుగా మార్చి చెప్పండి. గురువు అని రాయాల్సి వస్తే పెద్దలు అని రాయండి (గురువు గ్రహం పేరుగా కూడా చదువుతారు).",
  hi: "No chart words in the text: no planet, sign, house, period or Sanskrit astrology terms. Turn the facts into everyday life.",
};

export const EXAMPLES: Record<VoiceLocale, string> = {
  en: [
    "GOOD vs BAD (style only, never copy):",
    "BAD: 'Ashtama Shani, Saturn in the hidden spot from your Moon sign, strained home life.' GOOD: 'Those years made home feel heavy. You carried more than you let anyone see.'",
    "BAD: 'Mars rules daily work, health upkeep and rivals, and works from home.' GOOD: 'You bring a lot of fire home with you. Small arguments there flare up fast and cool down just as fast.'",
    "BAD: 'Recognition may come in steps; you might feel unseen.' GOOD: 'Work notices what you build, just slowly. Credit arrives late, and it stays.'",
    "GOOD tip: 'Keep one evening a week free of work talk.'",
  ].join("\n"),
  te: [
    "మంచి వాక్యం, చెడు వాక్యం (శైలి కోసం మాత్రమే, కాపీ చేయకండి):",
    "చెడు: 'అర్ధాష్టమ శని, చంద్రరాశి నుంచి నాలుగో స్థానంలోని శని, ఇంటి నెమ్మదిని కుదిపాడు.' మంచి: 'ఆ రోజుల్లో ఇంట్లో కాస్త బరువుగా అనిపించింది. పైకి చెప్పకపోయినా మనసులో చాలా మోశారు.'",
    "చెడు: 'ఇంట్లో మాటలు మండుతుండటంతో తల్లి దగ్గర సౌఖ్యం కుదరడం లేదు.' మంచి: 'ఇంట్లో చిన్న మాటకే వేడి పెరుగుతుంది. అమ్మతో కాసేపు నెమ్మదిగా మాట్లాడితే అంతా చల్లబడుతుంది.'",
    "చెడు: 'వృత్తి స్థానానికి అధిపతి స్నేహపూర్వక రాశిలో ఉన్నాడు; ఇది సౌకర్యమైన సూచన.' మంచి: 'పనిలో మీకు సహజంగానే చోటు దొరుకుతుంది. నచ్చిన పనిలో ఎక్కువ కాలం నిలబడతారు.'",
    "మంచి చిట్కా: 'వారానికి ఒక సాయంత్రం పని మాటలు లేకుండా గడపండి.'",
  ].join("\n"),
  hi: "",
};

/** Short reminder appended to the end of every Telugu request (the model drifted into other scripts mid-answer). */
export const TE_TAIL = "REMINDER: Telugu letters only, every word (ఫోన్, టైమ్ and month names are the only loans). Full stop at the end of each sentence, never ।. No semicolons. Tips end with the verb.";

/** One rule block for a writer: language + (optional) no chart words + examples. */
export function voice(L: VoiceLocale, opts: { plain?: boolean; examples?: boolean } = {}) {
  return [LANG[L], opts.plain === false ? "" : PLAIN[L], opts.examples === false ? "" : EXAMPLES[L]].filter(Boolean).join("\n");
}

/** The one Telugu fix prompt (script guard and repair pass share it). */
export const TE_FIX_SYS = [
  "You fix a few lines of a Telugu personal-insight app for a reader in Hyderabad. Rewrite ONLY the numbered lines, keeping the meaning, the facts, any month names with years and the number of sentences (two sentences stay two, a short label stays a short label).",
  LANG.te,
  PLAIN.te,
  "Swap English loans for the everyday Telugu word: ప్లాన్ = ఏర్పాటు చేసుకోవడం, సపోర్ట్ = అండ, రిక్వెస్ట్ = అడగడం, క్యాలెండర్ = తేదీలు, ఇంటర్వ్యూ = ఉద్యోగం కోసం మాట్లాడటం, మూడ్ = మనసు, టెన్షన్ = కంగారు, ఫ్యామిలీ = కుటుంబం, కెరీర్ = ఉద్యోగం. If a line has another script, write the whole line again in clean Telugu.",
  TE_TAIL,
].join("\n");
