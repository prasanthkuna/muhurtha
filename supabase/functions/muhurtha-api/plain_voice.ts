// Shared plain-language rules for Decode, Life map, Past, Forecast, Ask, Bond, and Pro screens (EN/TE/HI).
/**
 * Single source of truth for how Muhūrta writes in Indian English, Andhra Telugu, and Hindi.
 * Pure strings, no imports, so any module can use it without import cycles.
 * LANG = language and register rules. PLAIN = everyday life copy without astro jargon walls. EXAMPLES = good vs bad lines.
 */
export type VoiceLocale = "en" | "te" | "hi";

/** Words the model overuses; ordinary words (act, effort, support, settle, steady, quiet) are allowed. */
export const AVOID = [
  "journey", "navigate", "embrace", "foster", "thrive", "resilience", "realm", "tapestry",
  "universe", "blessing", "a sense of", "selfhood", "intertwine", "meaningful", "chapter",
  "plot", "scene", "logline", "twist", "standing", "measure", "alignment unfolds", "underlying capacity",
  "high-leverage", "follow-through", "earning lane", "bandwidth", "deliverables",
];

export const LANG: Record<VoiceLocale, string> = {
  en: [
    "LANGUAGE: warm, grounded, clear Indian English — like a wise, trusted advisor or elder speaking directly to you across the table. Short, natural sentences (10–20 words) that feel human and practical; natural contractions are fine.",
    "NO WESTERN CORPORATE JARGON: never sound like a US productivity blog or LinkedIn post (no 'agree on what finished means', 'lock your fixed expenses before Friday', 'high-leverage', 'follow-through', 'momentum', 'alignment', or vague horoscopese).",
    "PAST & TURNING POINTS: make them grounded, vivid, and concrete — name the real life arena (work pressure, money crunch, family responsibilities, relationship shift, inner stress) tied to exact years/ages. Never use vague clichés or generic filler.",
    "FUTURE & FORECAST: be clear and practical. Give concrete date/month stretches, say what is easing or tightening, give practical ways to handle friction or use good stretches well, plus one simple, respectful daily/weekly practice when asked.",
    "SAY IT STRAIGHT: state the pattern cleanly so the reader feels seen. Never hedge with may, might, could, perhaps, probably, tends to, or likely (mention uncertainty only when birth time is approximate). Never use meta engine-speak like 'not especially foregrounded', 'underlying capacity', or 'no notable activation'.",
    "No semicolons, no brackets, no abstract noun piles ('a sense of grounded stability'): give one real-life scene instead. Sentence case for titles. No emoji, no scores, no house numbers, no film or movie words.",
    "A tip or step is one crisp everyday sentence that starts with a verb ('Spend 10 quiet minutes every Sunday evening writing down your top three priorities for the week.').",
  ].join("\n"),
  te: [
    "LANGUAGE: Telugu script ONLY (U+0C00–U+0C7F) for every single word and title. ZERO Tamil, Kannada, Malayalam, Devanagari, or Latin letters. Sentences end with a full stop (.), never ।.",
    "VOICE: సహజమైన, మర్యాదపూర్వక ఆంధ్ర తెలుగు (విజయవాడ, గుంటూరు, గోదావరి, వైజాగ్ వైపు రోజువారీగా మాట్లాడే తీరు) — నమ్మకమైన పెద్దవారు ఎదురుగా కూర్చుని ప్రేమగా, సూటిగా మాట్లాడినట్టు. ఎప్పుడూ గౌరవంగా 'మీరు' (చేయండి, చూడండి, ఉంటారు, చేస్తారు). ఎప్పుడూ నువ్వు, నీకు, నీ, రా, రేయ్, బ్రో, మచ్చా వాడకండి.",
    "NATIVE ANDHRA TELUGU (NO TRANSLATIONESE OR GRANTHIKA): write directly in natural spoken Andhra Telugu — never translate English word-for-word, never sound like a stiff newsreader or textbook. Everyday words Andhra people naturally use in Telugu script are welcome when they fit naturally (ప్లాన్, ఫ్యామిలీ, కెరీర్, టెన్షన్, టైమ్, పెండింగ్, క్లారిటీ, ఫోన్, ఆఫీస్). Never force awkward textbook replacements like 'ఉద్యోగం కోసం మాట్లాడటం', 'నెలవారీ చెల్లింపులను ఒక్కసారి వేరు చేసి చూడండి', 'భావోద్వేగాల ప్రభావంతో నిర్ణయాలు మారిన సందర్భాలూ', 'అసలు లాగుడు', 'ప్రధానకాలం', 'అంతరకాలం', 'సమయ విండో', or 'కిటికీ'.",
    "WORDS: simple everyday Andhra Telugu that parents and young adults both read effortlessly. Use spoken forms: చేయొచ్చు (not చేయవచ్చు), వద్దు/చేయకండి, కాస్త, కొంచెం, ఇంకా, కానీ, అలాగే, అయిపోయింది. Never use stiff granthika/bookish words: కలదు, కలరు, అగును, వలెను, యొక్క, మరియు, తద్వారా, గలవారు, ప్రణాళిక, విశ్వాసం, ఆందోళన, తెలియజేయ, కేటాయించ, శ్రద్ధగా, అధిపతి, సూచన, విభాగం, ఫలితాలు ఇస్తాడు, శుభప్రదమైన, దయచేసి, తదుపరి, అధ్యాయం, పఠనం.",
    "PAST & FUTURE: గతం గురించి చెప్పేటప్పుడు కచ్చితమైన ఏళ్లు, ఆ టైమ్‌లో ఎదురైన అసలు పరిస్థితి (ఇంటి బాధ్యతలు, పని ఒత్తిడి, డబ్బు, బంధాలు) సూటిగా, మనసుకు తాకేలా చెప్పండి. భవిష్యత్తు కోసం స్పష్టమైన నెలలు/తేదీలు, ఇబ్బందిని తగ్గించుకునే ఆచరణాత్మక మార్గాలు, ఇంకా రోజువారీగా చేయదగ్గ చిన్న మంచి అలవాటు చెప్పండి.",
    "SAY IT STRAIGHT: సందేహ పదాలు (బహుశా, కావచ్చు, ఉండవచ్చు) వాడకండి (పుట్టిన సమయం సుమారుగా ఉంటే తప్ప). 'ఈ రంగం ఇప్పుడు నిశ్శబ్దంగా ఉంది' లాంటి యంత్ర భాష వద్దు. సెమికోలన్ (;), బ్రాకెట్లు, ఇమోజీలు, మార్కులు, స్థానం సంఖ్యలు రాయకండి. చిట్కా క్రియతో ముగియాలి ('చేయండి.', 'రాసుకోండి.').",
  ].join("\n"),
  hi: [
    "LANGUAGE: warm, natural, everyday spoken Hindi in Devanagari (U+0900–U+097F only; zero Tamil/Telugu/Kannada/Malayalam/Latin drift), respectful (आप), like a trusted advisor speaking across a table. Short, clear sentences; everyday words, no heavy Sanskrit or bookish words (एवं, तथा, अतः, हेतु, फलदायी, कदापि).",
    "PAST & FUTURE: अतीत के मोड़ स्पष्ट और सटीक वर्षों के साथ लिखें ताकि पढ़ने वाले को लगे कि यह सचमुच उनकी कहानी है। भविष्य में सटीक महीने/तारीखें, मुश्किल कम करने के व्यावहारिक तरीके और एक सरल दैनिक/साप्ताहिक अभ्यास बताएँ।",
    "SAY IT STRAIGHT: साफ़ और सीधी बात कहें (शायद / हो सकता है / संभवतः न लिखें) और कोई मेटा-भाषा न डालें। सेमिकोलन, ब्रैकेट, इमोजी, स्कोर या भाव संख्या न लिखें।",
  ].join("\n"),
};

/** Plain everyday copy: keep raw planet/tithi/nakshatra/dasha jargon out of main user copy (astro proofs belong only in proof drawers). */
export const PLAIN: Record<VoiceLocale, string> = {
  en: "NO ASTRO JARGON IN MAIN COPY: Write in plain everyday life language — never put raw planet names, tithi names, nakshatra names, dasha labels, house numbers ('10th house', '4th lord'), scores, or technical terms (kendra, trikona, dusthana, D9, D10, navamsa, ashtakavarga) into main user-facing sentences. Astrological proofs belong only in dedicated proof or how-calculated fields.",
  te: "సాధారణ రోజువారీ భాష మాత్రమే: ముఖ్య రీడింగ్ వాక్యాల్లో గ్రహాల పేర్లు (శని తొమ్మిదో ఇంట్లో..., సూర్యుడి ధైర్యం...), తిథులు (శుక్ల నవమి...), నక్షత్రాల పేర్లు (మూల నక్షత్రం...), దశల పేర్లు, స్థానం సంఖ్యలు లేదా క్లిష్టమైన శాస్త్ర పదాలు రాయకండి. రోజువారీ జీవితంలో ఏం జరుగుతుందో సూటిగా చెప్పండి (జాతక ఆధారాలు కేవలం proof విభాగానికి మాత్రమే).",
  hi: "मुख्य पंक्तियों में सरल रोज़मर्रा की भाषा लिखें: ग्रहों, तिथि, नक्षत्र, दशा या भाव संख्या के तकनीकी नाम मुख्य वाक्यों में न डालें (ज्योतिषीय आधार केवल अलग proof अनुभाग के लिए रखें)।",
};

export const EXAMPLES: Record<VoiceLocale, string> = {
  en: [
    "GOOD vs BAD (style only, never copy):",
    "BAD: 'A shared household task can be a kind way to spend time together. Shukla Navami suits clearing what is left hanging.' GOOD: 'Good day to finish a pending job at home together instead of getting into heavy talks. Clear one small thing that has been sitting on your mind since last week.'",
    "BAD: 'Choose one important task this week and agree on what finished means before polishing it further.' GOOD: 'Work rewards steady effort right now, even if results feel slower than you would like. Finish one priority properly before taking on anything new.'",
    "BAD: 'This phase pulled on your underlying capacity for resilience.' GOOD: 'This phase pulled you between family responsibilities and work pressure. A few decisions came from stress rather than calm thinking, which pushed you to look for steadier ground.'",
    "GOOD tip: 'Spend 10 quiet minutes every Sunday evening writing down your top three priorities for the week.'",
  ].join("\n"),
  te: [
    "మంచి ఆంధ్ర తెలుగు vs చెడు తెలుగు (శైలి కోసం మాత్రమే, కాపీ చేయకండి):",
    "చెడు: 'మూల నక్షత్రం లోతుగా చూసి అసలు కారణం పట్టుకోవడానికి తోడ్పడుతుంది కాబట్టి నెలవారీ చెల్లింపులను ఒక్కసారి వేరు చేసి చూడండి.' మంచి: 'ఈరోజు పెద్ద చర్చలు మొదలుపెట్టే బదులు, ఇంట్లో పెండింగ్‌లో ఉన్న చిన్న పని కలిసి పూర్తి చేయండి. నెలవారీ ఖర్చులు ఎక్కడికి పోతున్నాయో ఒక్కసారి చూసుకోవడానికి కూడా ఇది మంచి రోజు.'",
    "చెడు: 'భావోద్వేగాల ప్రభావంతో నిర్ణయాలు మారిన సందర్భాలూ వచ్చి ఉండొచ్చు; భద్రత కోసం ఏది నిలకడగా ఉంటుందో ఆలోచించడం ముఖ్యం అయింది.' మంచి: 'ఆ టైమ్‌లో ఇంటి బాధ్యతలు, పని ఒత్తిడి మధ్య మీరు బాగా నలిగిపోయినట్టు అనిపించి ఉండొచ్చు. కొన్ని నిర్ణయాలు టెన్షన్‌లో తీసుకున్నా, చివరికి స్థిరంగా ఏది నిలుస్తుందో మీకు క్లారిటీ వచ్చింది.'",
    "చెడు: 'శని తొమ్మిదో ఇంట్లో ఉండటం వల్ల దీర్ఘకాలిక నేర్చుకోవడం, బాధ్యత తీసుకోవడం మీ పనికి బలం.' మంచి: 'పని విషయంలో కొంచెం ఓపికగా ఉంటే మంచి ఫలితం వస్తుంది. ఫలితాలు కాస్త నెమ్మదిగా కనిపించినా, మీరు ఇప్పుడు వేస్తున్న పునాది గట్టిగా నిలుస్తుంది.'",
    "మంచి చిట్కా: 'ప్రతి ఆదివారం సాయంత్రం 10 నిమిషాలు ప్రశాంతంగా కూర్చుని, ఆ వారం చేయాల్సిన ముఖ్యమైన మూడు పనులు రాసుకోండి.'",
  ].join("\n"),
  hi: [
    "अच्छा vs बुरा (सिर्फ़ शैली के लिए):",
    "बुरा: 'आपके कार्यक्षेत्र में अनुकूल समय विंडो उपलब्ध है एवं प्रयास फलदायी हो सकते हैं।' अच्छा: 'मई से अगस्त के बीच काम में साफ रफ़्तार दिखेगी। बड़े बदलाव की बातचीत इसी समय पक्की कीजिए।'",
    "अच्छा सुझाव: 'हर रविवार दस मिनट बैठकर अगले हफ्ते के तीन ज़रूरी काम कागज़ पर लिख लीजिए।'",
  ].join("\n"),
};

/** Short reminder appended to the end of every Telugu request (prevents script drift into Tamil/Devanagari/Latin). */
export const TE_TAIL = "REMINDER: Write strictly in Telugu script (U+0C00–U+0C7F) only — ZERO Tamil, Kannada, Malayalam, Hindi, or English letters. Use polite మీరు/-ండి, natural everyday Andhra Telugu, full stop (.) at sentence end, no semicolons, and end tips with the verb.";

/** One rule block for a writer: language + (optional) plain everyday rule + examples. */
export function voice(L: VoiceLocale, opts: { plain?: boolean; examples?: boolean } = {}) {
  return [LANG[L], opts.plain === false ? "" : PLAIN[L], opts.examples === false ? "" : EXAMPLES[L]].filter(Boolean).join("\n");
}

/** The one Telugu fix prompt (script guard and repair pass share it). */
export const TE_FIX_SYS = [
  "You fix lines of a Telugu personal-insight app for a reader in Andhra. Rewrite ONLY the numbered lines, keeping the exact meaning, facts, month names with years, and sentence count.",
  LANG.te,
  PLAIN.te,
  "Keep natural everyday Andhra Telugu (everyday words like ప్లాన్, ఫ్యామిలీ, టెన్షన్, టైమ్, పెండింగ్, క్లారిటీ in Telugu script are completely fine — never force stiff textbook substitutions). Replace any archaic granthika, awkward translationese, or ANY Tamil/foreign Indic script with clean, natural spoken Andhra Telugu.",
  TE_TAIL,
].join("\n");
