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
    "LANGUAGE: warm, direct, grounded English, like a trusted family astrologer talking across a table. Mix short crisp beats with natural 16-to-24-word flowing sentences; contractions are fine.",
    "ARC (Name → Mean → Care point → One act): anchor in the real chart pattern, show what it feels like in everyday life, name the honest care point or tradeoff, and close with one concrete act.",
    "SAY IT STRAIGHT: state the pattern as a clear fact about this person so they feel seen. Never hedge with may, might, could, perhaps, probably, tends to or likely (mention uncertainty only when birth time is approximate, never as lazy prose hedging). Never use meta engine-speak like 'not especially foregrounded', 'not especially highlighted', 'underlying capacity', 'no notable activation', 'background emphasis' or 'this area is quiet now'.",
    "No semicolons, no brackets, no abstract noun piles ('a sense of grounded stability'): give one concrete everyday scene. Sentence case for titles. No emoji, no scores, no house numbers, no film or movie words.",
    "A tip is one concrete sentence that starts with a verb ('Write down one goal before Friday and keep it visible.').",
  ].join("\n"),
  te: [
    "LANGUAGE: Telugu script only (U+0C00 to U+0C7F), every word, every title. Never Tamil, Kannada, Malayalam, Devanagari or Latin letters. Sentences end with a full stop, never ।.",
    "VOICE: warm, respectful Hyderabad Telugu, the way a wise, trusted elder or close friend speaks across a table. Always మీరు with natural spoken endings (ఉంటారు, చేస్తారు, అనిపిస్తుంది, -ండి). Never నువ్వు, నీకు, రా, రేయ్.",
    "ARC (పేరు → అర్థం → శ్రద్ధ → ఒక పని): అసలు జాతక బలాన్ని సహజంగా చెప్పి, రోజువారీ జీవితంలో అది ఎలా అనిపిస్తుందో వివరించి, జాగ్రత్త పడాల్సిన విషయం చూపి, చివరగా ఒక చిన్న ఆచరణాత్మక పనితో ముగించండి.",
    "WORDS: natural spoken-literary Telugu with smooth cadence, never choppy translated English. The only English loanwords allowed are ఫోన్ and టైమ్ (plus month names). No డీల్, బాస్, క్రెడిట్, రిమోట్, స్క్రీన్, ఫంక్షన్, ప్లాన్, కెరీర్, ఫ్యామిలీ, సపోర్ట్, మూడ్, టెన్షన్. No stiff bookish words: కలదు, యొక్క, మరియు, తద్వారా, ప్రణాళిక, విశ్వాసం, ఆందోళన, తెలియజేయ, కేటాయించ, శ్రద్ధగా, అధిపతి, సూచన, విభాగం, ఫలితాలు ఇస్తాడు, ఆరోగ్య సంరక్షణ, స్నేహపూర్వక. Say టైమ్ పెట్టండి, చెప్పండి, జాగ్రత్తగా. Join with ఇంకా, కానీ, అలాగే, never మరియు.",
    "SAY IT STRAIGHT: no ఉండొచ్చు / రావచ్చు / అవ్వొచ్చు / కావచ్చు hedges and no robotic filler like 'పెద్దగా ముందుకు రాకపోవచ్చు' or 'ప్రస్తుతం నిశ్శబ్దంగా ఉంది'. State the pattern clearly and warmly. No semicolons, no brackets, no emoji, no scores, no house numbers.",
    "A tip or suggestion is one clear sentence that ENDS with its verb (…రాసి పెట్టుకోండి.). Never open it with a verb and a comma.",
  ].join("\n"),
  hi: [
    "LANGUAGE: warm, natural spoken Hindi in Devanagari, respectful (आप), like a trusted family astrologer speaking across a table. Mix short crisp sentences with natural flowing ones; everyday words, no heavy Sanskrit, no English loanwords except फ़ोन and टाइम.",
    "ARC (नाम → अर्थ → सावधानी → एक कदम): name the chart pattern naturally, show what it feels like in daily life, point out the honest care point, and close with one concrete act.",
    "SAY IT STRAIGHT: state the pattern clearly with no lazy hedging (no शायद / हो सकता है / संभवतः) and no meta engine-speak. No semicolons, no brackets, no emoji, no scores, no house numbers.",
  ].join("\n"),
};

/** Grounded chart language: allow naming the driving planet/star/dasha once with a plain everyday gloss; never a jargon wall or house numbers. */
export const PLAIN: Record<VoiceLocale, string> = {
  en: "GROUNDED CHART TERMS: You may naturally name the driving planet, birth star, sign or period (e.g., Shani, Guru, Rahu, Moon, Hasta) once when it anchors the insight — always immediately glossed in plain everyday life so the reader feels the Vedic root without a textbook jargon wall. Never write house numbers ('10th house', '4th lord'), scores, or technical terms like kendra, trikona, dusthana, D9, D10, navamsa or ashtakavarga.",
  te: "సహజమైన జాతక ప్రస్తావన: అసలు కారణాన్ని చూపడానికి అవసరమైన చోట ముఖ్య గ్రహం, నక్షత్రం లేదా దశ పేరును (ఉదా: శని, గురుడు, చంద్రుడు, రాహువు, హస్త) ఒకసారి సహజంగా రాసి, వెంటనే దాని అర్థాన్ని రోజువారీ జీవితంలో వివరించండి. స్థానం సంఖ్యలు (పదో స్థానం, నాలుగో భావం), మార్కులు లేదా క్లిష్టమైన శాస్త్ర పదాలు (కేంద్రం, త్రికోణం, నవాంశ, దశాంశ, అష్టకవర్గ) రాయకండి.",
  hi: "संतुलित ज्योतिष संदर्भ: जब बात को स्पष्ट करना हो तो मुख्य ग्रह, नक्षत्र या दशा का नाम (जैसे शनि, गुरु, राहु, चंद्र) एक बार सहजता से लिखें और तुरंत उसका रोज़मर्रा का अर्थ समझाएँ। भाव संख्या (जैसे दसवाँ भाव), स्कोर या भारी शास्त्रीय शब्दावली (केंद्र, त्रिकोण, नवांश, दशांश) न लिखें।",
};

export const EXAMPLES: Record<VoiceLocale, string> = {
  en: [
    "GOOD vs BAD (style only, never copy):",
    "BAD: 'Your underlying capacity to be heard at home remains, though family themes are not especially foregrounded now.' GOOD: 'Home and savings sit in the background right now, yet your voice at the table still carries real weight. Because you are usually the steady one, others assume you are fine with whatever gets decided, so state your preference plainly before a choice drifts.'",
    "BAD: 'Recognition may come in steps; you might feel unseen.' GOOD: 'Shani handles your day-to-day stretch right now, so credit arrives late and follows finished, visible work rather than promises. Keep a short weekly list of what you complete so your case is ready when the next open window starts.'",
    "GOOD tip: 'Before offering a solution at home, ask whether they want you to listen or help fix it.'",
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
