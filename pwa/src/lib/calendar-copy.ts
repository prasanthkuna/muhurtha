import type { CalDay, CalDayTier, CalEventType, CalSlotCode } from "@/lib/bond";

export type CalLang = "en" | "te" | "hi";
export type TriText = { en: string; te: string; hi: string };

export function toCalLang(locale: string): CalLang {
  return locale === "te" || locale === "hi" ? locale : "en";
}

export interface EventTypeDef {
  id: CalEventType;
  label: TriText;
  shortRule: TriText;
  windowHint: TriText;
}

export const EVENT_TYPES: EventTypeDef[] = [
  {
    id: "all",
    label: { en: "All Moments", te: "అన్నీ", hi: "सभी मुहूर्त" },
    shortRule: {
      en: "Sunrise Choghadiya, Abhijit & your personal Tarabala",
      te: "సూర్యోదయ చోఘడియా, అభిజిత్ మరియు మీ తారాబలం",
      hi: "सूर्योदय चौघड़िया, अभिजीत और आपका ताराबल",
    },
    windowHint: { en: "45–90m slots", te: "45–90 ని. స్లాట్లు", hi: "45–90 मि. स्लॉट" },
  },
  {
    id: "sign",
    label: { en: "Sign / Launch", te: "సంతకం / ప్రారంభం", hi: "साइन / लॉन्च" },
    shortRule: {
      en: "Fixed & swift stars + Abhijit / Amrit windows",
      te: "స్థిర నక్షత్రాలు + అభిజిత్ / అమృత సమయాలు",
      hi: "स्थिर नक्षत्र + अभिजीत / अमृत समय",
    },
    windowHint: { en: "High-conviction starts", te: "కొత్త పనులకు ఉత్తమం", hi: "नई शुरुआत हेतु" },
  },
  {
    id: "money",
    label: { en: "Buy / Money", te: "కొనుగోలు / డబ్బు", hi: "खरीद / धन" },
    shortRule: {
      en: "Labh & Shubh windows + clean Chandrabala for value",
      te: "లాభ, శుభ వేళలు + బలమైన చంద్రబలం",
      hi: "लाभ व शुभ वेला + शुभ चंद्रबल",
    },
    windowHint: { en: "Purchases & deals", te: "పెట్టుబడులు, కొనుగోళ్లు", hi: "निवेश व सौदे" },
  },
  {
    id: "travel",
    label: { en: "Travel", te: "ప్రయాణం", hi: "यात्रा" },
    shortRule: {
      en: "Swift stars, Char Choghadiya & zero Rahu overlap",
      te: "చర వేళలు, రాహు కాలం లేని సురక్షిత ప్రయాణ సమయం",
      hi: "चर वेला व राहुकाल-मुक्त यात्रा मुहूर्त",
    },
    windowHint: { en: "Departure windows", te: "బయలుదేరే సమయాలు", hi: "प्रस्थान समय" },
  },
  {
    id: "talk",
    label: { en: "Important Talk", te: "ముఖ్యమైన మాట", hi: "अहम बातचीत" },
    shortRule: {
      en: "Supportive Tarabala + clear communication hours",
      te: "అనుకూల తారాబలం + స్పష్టమైన సంభాషణ వేళలు",
      hi: "अनुकूल ताराबल + स्पष्ट संवाद समय",
    },
    windowHint: { en: "Offers & tough talks", te: "చర్చలు, ఇంటర్వ్యూలు", hi: "इंटरव्यू व चर्चा" },
  },
  {
    id: "puja",
    label: { en: "Puja / Vrata", te: "పూజ / వ్రతం", hi: "पूजा / व्रत" },
    shortRule: {
      en: "Ekadashi, Purnima, Sankashti & Brahma / Amrit slots",
      te: "ఏకాదశి, పౌర్ణమి, సంకష్టి & బ్రహ్మ / అమృత వేళలు",
      hi: "एकादशी, पूर्णिमा, संकष्टी व ब्रह्म / अमृत वेला",
    },
    windowHint: { en: "Sacred dates", te: "పవిత్ర దినాలు", hi: "पवित्र तिथियाँ" },
  },
];

export const CAL_UI = {
  eyebrow: { en: "Vedic Pro Scheduler", te: "వేద ప్రో షెడ్యూలర్", hi: "वैदिक प्रो शेड्यूलर" },
  title: { en: "Schedule a moment", te: "శుభ సమయం ఎంచుకోండి", hi: "शुभ मुहूर्त चुनें" },
  weekdays: {
    en: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"],
    te: ["ఆది", "సోమ", "మంగ", "బుధ", "గురు", "శుక్ర", "శని"],
    hi: ["रवि", "सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि"],
  },
  peakDays: { en: "peak days this month", te: "ఉత్తమ రోజులు ఈ నెలలో", hi: "श्रेष्ठ दिन इस माह" },
  nextPeak: { en: "Next peak", te: "తదుపరి ఉత్తమం", hi: "अगला श्रेष्ठ दिन" },
  jumpToday: { en: "Today", te: "ఈరోజు", hi: "आज" },
  showBlocked: { en: "Show blocked", te: "నిషిద్ధ వేళలు", hi: "वर्जित समय" },
  hideBlocked: { en: "Hide blocked", te: "నిషిద్ధ వేళలు దాచు", hi: "वर्जित समय छिपाएँ" },
  bestBadge: { en: "Best", te: "ఉత్తమం", hi: "श्रेष्ठ" },
  confirm: { en: "Confirm", te: "నిర్ధారించండి", hi: "पुष्टि करें" },
  locked: { en: "Locked", te: "లాక్ అయింది", hi: "लॉक हो गया" },
  blockedTag: { en: "Blocked · Avoid new starts", te: "నిషిద్ధం · కొత్త పనులు వద్దు", hi: "वर्जित · नई शुरुआत टालें" },
  lockTitle: { en: "Lock this Muhurta", te: "ఈ ముహూర్తాన్ని లాక్ చేయండి", hi: "यह मुहूर्त लॉक करें" },
  noteLabel: { en: "Short note (optional)", te: "చిన్న నోట్ (ఐచ్ఛికం)", hi: "संक्षिप्त नोट (वैकल्पिक)" },
  notePlaceholder: {
    en: "e.g. Sign lease, Launch v2, Book flight",
    te: "ఉదా: అగ్రిమెంట్ సంతకం, కొత్త పని ప్రారంభం",
    hi: "जैसे: एग्रीमेंट साइन, नई शुरुआत, फ्लाइट बुकिंग",
  },
  notify20m: { en: "Remind me 20 min before", te: "20 నిమిషాల ముందు గుర్తు చేయండి", hi: "20 मिनट पहले सूचना दें" },
  notifySub: {
    en: "Saved to your account · push alert 20 min before start",
    te: "మీ ఖాతాలో సేవ్ అవుతుంది · 20 నిమిషాల ముందు అలర్ట్ వస్తుంది",
    hi: "आपके खाते में सहेजा जाएगा · शुरू होने से 20 मिनट पहले अलर्ट",
  },
  enablePushPrompt: {
    en: "Turn on browser alerts to receive the 20-min reminder",
    te: "20 నిమిషాల అలర్ట్ రావడానికి నోటిఫికేషన్లు ఆన్ చేయండి",
    hi: "20 मिनट पहले अलर्ट पाने के लिए नोटिफिकेशन चालू करें",
  },
  enablePushCta: { en: "Enable alerts", te: "అలర్ట్లు ఆన్ చేయండి", hi: "अलर्ट चालू करें" },
  pushEnabled: { en: "Push alerts active", te: "పుష్ అలర్ట్లు ఆన్‌లో ఉన్నాయి", hi: "पुश अलर्ट चालू हैं" },
  lockCta: { en: "Lock Moment", te: "సమయం లాక్ చేయండి", hi: "मुहूर्त लॉक करें" },
  saving: { en: "Locking…", te: "లాక్ అవుతోంది…", hi: "लॉक हो रहा है…" },
  addIcs: { en: "Download .ics", te: "క్యాలెండర్ (.ics)", hi: "कैलेंडर (.ics)" },
  shareSlot: { en: "Share", te: "షేర్ చేయండి", hi: "शेयर करें" },
  cancel: { en: "Close", te: "మూసివేయండి", hi: "बंद करें" },
  yourLocked: { en: "Locked Moments", te: "మీరు లాక్ చేసిన ముహూర్తాలు", hi: "आपके लॉक मुहूर्त" },
  noLockedYet: {
    en: "Tap any open Muhurta slot to lock it with a 20-min reminder and .ics invite.",
    te: "ఏదైనా శుభ సమయాన్ని ట్యాప్ చేసి 20 ని. అలర్ట్, .ics తో లాక్ చేసుకోండి.",
    hi: "किसी भी शुभ मुहूर्त पर टैप करके 20 मि. रिमाइंडर और .ics के साथ लॉक करें।",
  },
  vedicSpecs: { en: "Vedic specs", te: "పంచాంగ వివరాలు", hi: "वैदिक विवरण" },
  vedicSpecsHint: { en: "Plain-language Panchanga", te: "సులభమైన పంచాంగ అర్థాలు", hi: "सरल भाषा में पंचांग" },
  legendPeak: { en: "Peak", te: "ఉత్తమం", hi: "श्रेष्ठ" },
  legendGood: { en: "Good", te: "మంచిది", hi: "अच्छा" },
  legendCaution: { en: "Caution", te: "జాగ్రత్త", hi: "सावधानी" },
  legendSacred: { en: "Sacred", te: "పవిత్రం", hi: "पवित्र" },
  liveNow: { en: "Live now", te: "ఇప్పుడు", hi: "अभी" },
  nextGood: { en: "Next good window", te: "తదుపరి శుభ వేళ", hi: "अगला शुभ समय" },
  dayComplete: {
    en: "Daytime Muhurtas complete · check tomorrow",
    te: "ఈరోజు పగటి ముహూర్తాలు పూర్తయ్యాయి · రేపటి వేళలు చూడండి",
    hi: "आज के दिन के मुहूर्त पूरे हुए · कल का समय देखें",
  },
  minLeft: (m: number): TriText => ({
    en: `${m}m left`,
    te: `${m} ని. మిగిలింది`,
    hi: `${m} मि. शेष`,
  }),
  inMins: (m: number): TriText => ({
    en: m >= 60 ? `in ${Math.floor(m / 60)}h ${m % 60}m` : `in ${m}m`,
    te: m >= 60 ? `${Math.floor(m / 60)} గం ${m % 60} ని. లో` : `${m} ని. లో`,
    hi: m >= 60 ? `${Math.floor(m / 60)} घं ${m % 60} मि. में` : `${m} मि. में`,
  }),
  icsReady: {
    en: "Calendar file (.ics) downloaded",
    te: "క్యాలెండర్ ఫైల్ (.ics) డౌన్‌లోడ్ అయింది",
    hi: "कैलेंडर फ़ाइल (.ics) डाउनलोड हो गई",
  },
  shareCopied: {
    en: "Slot summary copied to share",
    te: "షేర్ చేయడానికి వివరాలు కాపీ అయ్యాయి",
    hi: "शेयर करने के लिए विवरण कॉपी हो गया",
  },
  lockedToast: {
    en: "Muhurta locked to your calendar",
    te: "ముహూర్తం మీ క్యాలెండర్‌లో లాక్ అయింది",
    hi: "मुहूर्त आपके कैलेंडर में लॉक हो गया",
  },
  removedToast: {
    en: "Locked moment removed",
    te: "లాక్ చేసిన సమయం తొలగించబడింది",
    hi: "लॉक मुहूर्त हटा दिया गया",
  },
  remove: { en: "Remove", te: "తొలగించు", hi: "हटाएँ" },
  proBannerTitle: {
    en: "Unlock the full month",
    te: "నెల మొత్తం అన్‌లాక్ చేయండి",
    hi: "पूरा महीना अनलॉक करें",
  },
  proBannerBody: {
    en: "Today and tomorrow are open. Upgrade to see every peak day and bookable slot all month.",
    te: "ఈరోజు మరియు రేపు తెరిచి ఉన్నాయి. నెలలోని అన్ని ఉత్తమ రోజులు చూడటానికి అప్‌గ్రేడ్ చేయండి.",
    hi: "आज और कल खुले हैं। पूरे महीने के श्रेष्ठ दिन और मुहूर्त देखने के लिए अपग्रेड करें।",
  },
  proCta: { en: "Unlock full calendar", te: "పూర్తి క్యాలెండర్ అన్‌లాక్", hi: "पूरा कैलेंडर अनलॉक करें" },
  birthMissingTitle: {
    en: "Add your birth details",
    te: "మీ జన్మ వివరాలు చేర్చండి",
    hi: "अपना जन्म विवरण जोड़ें",
  },
  birthMissingBody: {
    en: "Your personal Tarabala and Chandrabala need your birth date and place to score each day.",
    te: "మీ తారాబలం, చంద్రబలం లెక్కించడానికి మీ జన్మ తేదీ మరియు ప్రదేశం అవసరం.",
    hi: "आपके ताराबल और चंद्रबल की गणना के लिए जन्म तिथि और स्थान आवश्यक हैं।",
  },
  birthMissingCta: { en: "Add birth details", te: "వివరాలు చేర్చండి", hi: "विवरण जोड़ें" },
  loadError: {
    en: "Could not load your calendar right now.",
    te: "ప్రస్తుతం మీ క్యాలెండర్ లోడ్ కాలేదు.",
    hi: "अभी आपका कैलेंडर लोड नहीं हो सका।",
  },
  retry: { en: "Try again", te: "మళ్లీ ప్రయత్నించండి", hi: "फिर प्रयास करें" },
  scoreLabel: { en: "Score", te: "స్కోర్", hi: "स्कोर" },
  slotsTitle: { en: "Available Muhurta slots", te: "అందుబాటులో ఉన్న ముహూర్తాలు", hi: "उपलब्ध मुहूर्त स्लॉट" },
  noSlots: {
    en: "No open windows for this date.",
    te: "ఈ రోజుకు అందుబాటులో ఉన్న వేళలు లేవు.",
    hi: "इस तिथि के लिए कोई खुला स्लॉट नहीं है।",
  },
  prevMonth: { en: "Previous month", te: "గత నెల", hi: "पिछला माह" },
  nextMonth: { en: "Next month", te: "తదుపరి నెల", hi: "अगला माह" },
};

export const SLOT_COPY: Record<CalSlotCode, { name: TriText; reason: TriText }> = {
  brahma: {
    name: { en: "Brahma Muhurta", te: "బ్రహ్మ ముహూర్తం", hi: "ब्रह्म मुहूर्त" },
    reason: {
      en: "Pre-dawn calm — ideal for prayer, sankalpa, study & deep focus",
      te: "తెల్లవారుజామున ప్రశాంత వేళ — పూజ, సంకల్పం, ధ్యానానికి శ్రేష్ఠం",
      hi: "भोर से पहले का शांत समय — पूजा, संकल्प व गहन ध्यान हेतु उत्तम",
    },
  },
  abhijit: {
    name: { en: "Abhijit Muhurta", te: "అభిజిత్ ముహూర్తం", hi: "अभिजीत मुहूर्त" },
    reason: {
      en: "Midday victory window — strongest all-purpose slot for signing & starts",
      te: "మధ్యాహ్న విజయ వేళ — సంతకాలు, కొత్త ప్రారంభాలకు అత్యంత బలమైన సమయం",
      hi: "दोपहर का विजय मुहूर्त — साइन करने व नई शुरुआत के लिए सबसे सशक्त समय",
    },
  },
  amrit: {
    name: { en: "Amrit Choghadiya", te: "అమృత చోఘడియా", hi: "अमृत चौघड़िया" },
    reason: {
      en: "Nectar window — smooth outcomes for launches, deals & important calls",
      te: "అమృత వేళ — కొత్త పనులు, ఒప్పందాలు, ముఖ్యమైన మాటలకు అత్యుత్తమం",
      hi: "अमृत वेला — लॉन्च, सौदे और अहम बातचीत के लिए सर्वोत्तम",
    },
  },
  shubh: {
    name: { en: "Shubh Choghadiya", te: "శుభ చోఘడియా", hi: "शुभ चौघड़िया" },
    reason: {
      en: "Auspicious window — steady backing for ceremonies, talks & commitments",
      te: "శుభ వేళ — శుభకార్యాలు, చర్చలు, నిర్ణయాలకు స్థిరమైన మద్దతు",
      hi: "शुभ वेला — शुभ कार्यों, बातचीत और निर्णयों के लिए स्थिर सहयोग",
    },
  },
  labh: {
    name: { en: "Labh Choghadiya", te: "లాభ చోఘడియా", hi: "लाभ चौघड़िया" },
    reason: {
      en: "Gain window — tailored for purchases, payments, pricing & business moves",
      te: "లాభ వేళ — కొనుగోళ్లు, చెల్లింపులు, వ్యాపార నిర్ణయాలకు అనుకూలం",
      hi: "लाभ वेला — खरीद, भुगतान और व्यावसायिक कदमों के लिए अनुकूल",
    },
  },
  char: {
    name: { en: "Char Choghadiya", te: "చర చోఘడియా", hi: "चर चौघड़िया" },
    reason: {
      en: "Movable window — best for departures, travel, outreach & momentum",
      te: "చర వేళ — ప్రయాణాలు, బయలుదేరడం, కదలిక ఉన్న పనులకు అనుకూలం",
      hi: "चर वेला — यात्रा, प्रस्थान और गतिशील कार्यों के लिए अनुकूल",
    },
  },
  rahu: {
    name: { en: "Rahu Kalam", te: "రాహు కాలం", hi: "राहुकाल" },
    reason: {
      en: "Avoid starting new ventures, signings or big purchases; routine work is fine",
      te: "కొత్త పనులు, సంతకాలు, పెద్ద కొనుగోళ్లు వద్దు; మామూలు పనులు చేసుకోవచ్చు",
      hi: "नई शुरुआत, साइन या बड़ी खरीद टालें; नियमित कार्य कर सकते हैं",
    },
  },
  yamagandam: {
    name: { en: "Yamagandam", te: "యమగండం", hi: "यमगण्डम" },
    reason: {
      en: "Pause important launches and financial commitments during this slice",
      te: "ముఖ్యమైన ప్రారంభాలు, ఆర్థిక ఒప్పందాలను ఈ వేళలో వాయిదా వేయండి",
      hi: "इस समय में महत्वपूर्ण शुरुआत व वित्तीय निर्णय टालें",
    },
  },
  gulika: {
    name: { en: "Gulika Kalam", te: "గుళిక కాలం", hi: "गुलिक काल" },
    reason: {
      en: "Mixed caution slice — avoid sensitive negotiations or starting fresh",
      te: "జాగ్రత్త వేళ — సున్నితమైన చర్చలు లేదా కొత్త ఆరంభాలు వద్దు",
      hi: "सावधानी का समय — संवेदनशील चर्चा या नई शुरुआत से बचें",
    },
  },
  durmuhurta: {
    name: { en: "Durmuhurta", te: "దుర్ముహూర్తం", hi: "दुर्मुहूर्त" },
    reason: {
      en: "Brief friction window — hold off on formal starts until it passes",
      te: "స్వల్ప అడ్డంకుల వేళ — ఇది ముగిసేవరకు కొత్త పని ఆపండి",
      hi: "संक्षिप्त अशुभ वेला — इसके बीतने तक औपचारिक शुरुआत रोकें",
    },
  },
};

export const VARA_LORDS: Array<{ name: TriText; meaning: TriText }> = [
  { name: { en: "Sunday · Sun", te: "ఆదివారం · సూర్యుడు", hi: "रविवार · सूर्य" }, meaning: { en: "Vitality, leadership & visibility", te: "తేజస్సు, నాయకత్వం, ఆరోగ్యం", hi: "ऊर्जा, नेतृत्व व स्वास्थ्य" } },
  { name: { en: "Monday · Moon", te: "సోమవారం · చంద్రుడు", hi: "सोमवार · चंद्रमा" }, meaning: { en: "Calm mind, home & gentle talks", te: "మనశ్శాంతి, కుటుంబం, మృదువైన మాటలు", hi: "मानसिक शांति, परिवार व सौम्य संवाद" } },
  { name: { en: "Tuesday · Mars", te: "మంగళవారం · కుజుడు", hi: "मंगलवार · मंगल" }, meaning: { en: "Bold execution; keep talks patient", te: "ధైర్యంతో పని పూర్తి; మాటల్లో ఓర్పు అవసరం", hi: "साहसी कार्य; बातचीत में धैर्य रखें" } },
  { name: { en: "Wednesday · Mercury", te: "బుధవారం · బుధుడు", hi: "बुधवार · बुध" }, meaning: { en: "Trade, writing, deals & clarity", te: "వ్యాపారం, ఒప్పందాలు, స్పష్టత", hi: "व्यापार, लेखन, सौदे व स्पष्टता" } },
  { name: { en: "Thursday · Jupiter", te: "గురువారం · గురువు", hi: "गुरुवार · बृहस्पति" }, meaning: { en: "Growth, wisdom & auspicious starts", te: "అభివృద్ధి, జ్ఞానం, శుభ ఆరంభాలు", hi: "वृद्धि, ज्ञान व शुभ शुरुआत" } },
  { name: { en: "Friday · Venus", te: "శుక్రవారం · శుక్రుడు", hi: "शुक्रवार · शुक्र" }, meaning: { en: "Harmony, comfort, value & bonds", te: "సౌఖ్యం, అందం, అనుబంధాలు, కొనుగోళ్లు", hi: "सामंजस्य, सुख, मूल्य व संबंध" } },
  { name: { en: "Saturday · Saturn", te: "శనివారం · శని", hi: "शनिवार · शनि" }, meaning: { en: "Discipline, cleanup & long-term work", te: "క్రమశిక్షణ, పెండింగ్ పనులు, దీర్ఘకాలిక ప్రణాళిక", hi: "अनुशासन, लंबित कार्य व दीर्घकालिक योजना" } },
];

export const SPEC_LABELS = {
  tarabala: { en: "Tarabala (Star strength)", te: "తారాబలం (నక్షత్ర బలం)", hi: "ताराबल (नक्षत्र शक्ति)" },
  chandrabala: { en: "Chandrabala (Moon flow)", te: "చంద్రబలం (చంద్రుని బలం)", hi: "चंद्रबल (चंद्रमा की स्थिति)" },
  tithi: { en: "Tithi (Lunar day)", te: "తిథి", hi: "तिथि" },
  nakshatra: { en: "Nakshatra (Moon star)", te: "నక్షత్రం", hi: "नक्षत्र" },
  yogaKarana: { en: "Yoga & Karana", te: "యోగం & కరణం", hi: "योग व करण" },
  varaLord: { en: "Vara (Weekday lord)", te: "వారం (వారాధిపతి)", hi: "वार (वाराधिपति)" },
  sunWindow: { en: "Sunrise / Sunset", te: "సూర్యోదయం / అస్తమయం", hi: "सूर्योदय / सूर्यास्त" },
  festival: { en: "Sacred observance", te: "పవిత్ర దినం / వ్రతం", hi: "पवित्र तिथि / व्रत" },
};

export function tierBadgeLabel(tier: CalDayTier, lang: CalLang): string {
  const m: Record<CalDayTier, TriText> = {
    peak: { en: "Peak day", te: "ఉత్తమ రోజు", hi: "श्रेष्ठ दिन" },
    good: { en: "Good day", te: "మంచి రోజు", hi: "अच्छा दिन" },
    neutral: { en: "Steady day", te: "సాధారణ రోజు", hi: "सामान्य दिन" },
    caution: { en: "Go gentle", te: "జాగ్రత్తగా ఉండండి", hi: "सावधानी रखें" },
    avoid: { en: "Caution · Rest", te: "జాగ్రత్త · విశ్రాంతి", hi: "सावधानी · विश्राम" },
  };
  return m[tier][lang];
}

export function plainVerdict(day: CalDay, eventType: CalEventType, lang: CalLang): string {
  const tier: CalDayTier = day.event_tiers?.[eventType] ?? (day.tone === "supportive" ? "peak" : day.tone === "rest" ? "avoid" : "neutral");
  if (day.chandrashtama) {
    return lang === "te"
      ? "చంద్రాష్టమ రోజు — కొత్త ఒప్పందాలు వాయిదా వేసి, ప్రశాంతంగా రొటీన్ పనులు పూర్తి చేసుకోండి."
      : lang === "hi"
        ? "चंद्राष्टम का दिन — नई शुरुआत टालें और शांति से नियमित कार्य पूरे करें।"
        : "Chandrashtama day — skip big launches or high-stakes calls; keep things light and routine.";
  }
  if (eventType === "puja" && day.festival_info) {
    const fname = day.festival_info.name[lang];
    return lang === "te"
      ? `${fname} — పూజ, వ్రతం, ప్రార్థనలకు అత్యంత పవిత్రమైన రోజు.`
      : lang === "hi"
        ? `${fname} — पूजा, व्रत और प्रार्थना के लिए अत्यंत पवित्र दिन।`
        : `${fname} — a sacred day with natural lift for prayer, sankalpa and stillness.`;
  }
  if (tier === "peak") {
    const byEv: Record<CalEventType, TriText> = {
      all: {
        en: "Strong personal Tarabala and clean lunar flow — lock your top window with confidence.",
        te: "మీకు బలమైన తారాబలం, శుభ తిథి ఉన్నాయి — ముఖ్యమైన పనిని ఉత్తమ వేళలో లాక్ చేయండి.",
        hi: "आपका ताराबल और चंद्रबल मजबूत हैं — अपने मुख्य कार्य के लिए श्रेष्ठ स्लॉट लॉक करें।",
      },
      sign: {
        en: "High-conviction launch day — Abhijit or Amrit slots give durable momentum.",
        te: "సంతకాలు, కొత్త ప్రారంభాలకు అద్భుతమైన రోజు — అభిజిత్ లేదా అమృత వేళ ఎంచుకోండి.",
        hi: "साइन करने व लॉन्च के लिए श्रेष्ठ दिन — अभिजीत या अमृत स्लॉट चुनें।",
      },
      money: {
        en: "Favourable day for purchases, investments & deals — aim for Labh or Abhijit.",
        te: "కొనుగోళ్లు, పెట్టుబడులు, డబ్బు వ్యవహారాలకు ఉత్తమ రోజు — లాభ లేదా అభిజిత్ వేళ చూడండి.",
        hi: "खरीद, निवेश और सौदों के लिए श्रेष्ठ दिन — लाभ या अभिजीत वेला चुनें।",
      },
      travel: {
        en: "Smooth departure energy — step out during Char or Abhijit, clear of Rahu Kalam.",
        te: "ప్రయాణాలకు సాఫీగా ఉండే రోజు — రాహు కాలం దాటి చర లేదా అభిజిత్ వేళలో బయలుదేరండి.",
        hi: "यात्रा के लिए सुगम दिन — राहुकाल से बचकर चर या अभिजीत वेला में प्रस्थान करें।",
      },
      talk: {
        en: "Clear, receptive energy for offers, negotiations and heartfelt conversations.",
        te: "ముఖ్యమైన చర్చలు, ఆఫర్లు, ఇంటర్వ్యూలకు స్పష్టమైన అనుకూలత ఉంది.",
        hi: "ऑफ़र, बातचीत और अहम संवाद के लिए स्पष्ट और अनुकूल समय है।",
      },
      puja: {
        en: "Deep spiritual receptivity — Brahma Muhurta or Amrit brings quiet focus.",
        te: "పూజ, ధ్యానం, సంకల్పానికి విశేష ఫలం — బ్రహ్మ లేదా అమృత వేళలో చేయండి.",
        hi: "पूजा, ध्यान व संकल्प के लिए उत्तम दिन — ब्रह्म या अमृत वेला चुनें।",
      },
    };
    return byEv[eventType][lang];
  }
  if (tier === "good") {
    return lang === "te"
      ? "మంచి అనుకూల రోజు — రాహు కాలం దాటి క్రింది శుభ వేళల్లో మీ పనిని ప్లాన్ చేయండి."
      : lang === "hi"
        ? "अच्छा और अनुकूल दिन — राहुकाल से बचकर नीचे दिए शुभ स्लॉट में काम तय करें।"
        : "Solid supportive day — pick one of the open Muhurta windows below, clear of Rahu Kalam.";
  }
  if (tier === "neutral") {
    return lang === "te"
      ? "సాధారణ రోజు — రొటీన్ పనులకు బాగుంటుంది; ముఖ్యమైన పని అయితే ఉత్తమ స్లాట్ మాత్రమే ఎంచుకోండి."
      : lang === "hi"
        ? "सामान्य दिन — नियमित काम के लिए ठीक है; जरूरी काम के लिए केवल श्रेष्ठ स्लॉट चुनें।"
        : "Steady, mixed day — great for routine progress; use the top-ranked slot if it cannot wait.";
  }
  return lang === "te"
    ? "కొత్త ఆరంభాలకు జాగ్రత్త రోజు — వీలైతే తదుపరి ఉత్తమ రోజుకు మార్చుకోండి, లేకపోతే ప్రశాంత వేళ వాడండి."
    : lang === "hi"
      ? "नई शुरुआत के लिए सावधानी का दिन — संभव हो तो अगला श्रेष्ठ दिन चुनें, अन्यथा शांत स्लॉट लें।"
      : "Caution for this intent — consider jumping to the next peak date, or use only the calmest window.";
}

export function taraMeaning(tara: string | null | undefined, support: number | null | undefined, lang: CalLang): string {
  if (!tara) {
    return lang === "te" ? "జన్మ నక్షత్రం ఆధారంగా లెక్కించబడింది" : lang === "hi" ? "जन्म नक्षत्र के अनुसार गणना" : "Calculated from your birth star";
  }
  if (support === 1) {
    return lang === "te" ? "మీ జన్మ నక్షత్రానికి బలమైన మద్దతు" : lang === "hi" ? "आपके जन्म नक्षत्र का मजबूत साथ" : "Supportive star alignment for your birth chart";
  }
  if (support === -1) {
    return lang === "te" ? "కొంచెం నెమ్మదిగా వెళ్లే రోజు — పెద్ద రిస్క్ వద్దు" : lang === "hi" ? "धीमी गति का दिन — बड़ा जोखिम टालें" : "Lower-traction star — avoid rushing big risks";
  }
  return lang === "te" ? "మధ్యస్థ బలం — స్థిరంగా పనులు చేసుకోవచ్చు" : lang === "hi" ? "मध्यम बल — शांत गति से कार्य करें" : "Neutral star strength — steady for routine tasks";
}

export function chandraMeaning(house: number | null | undefined, support: number | null | undefined, lang: CalLang): string {
  if (!house) {
    return lang === "te" ? "చంద్రుని స్థానం ఆధారంగా" : lang === "hi" ? "चंद्रमा की स्थिति के अनुसार" : "Based on Moon transit from your sign";
  }
  if (house === 8) {
    return lang === "te" ? "8వ ఇల్లు (చంద్రాష్టమం) — విశ్రాంతి, రొటీన్ పనులకు మంచిది" : lang === "hi" ? "8वाँ भाव (चंद्राष्टम) — विश्राम व नियमित कार्य हेतु" : "8th house (Chandrashtama) — keep stakes low and rest";
  }
  if (support === 1) {
    return lang === "te" ? `${house}వ ఇల్లు — మనసుకు స్పష్టత, సాఫీగా సాగే రోజు` : lang === "hi" ? `${house}वाँ भाव — स्पष्टता और सुगम प्रवाह` : `House ${house} from natal Moon — calm, supportive flow`;
  }
  return lang === "te" ? `${house}వ ఇల్లు — ఓర్పుతో, ప్లాన్‌తో ముందుకు వెళ్లండి` : lang === "hi" ? `${house}वाँ भाव — धैर्य और योजना से आगे बढ़ें` : `House ${house} from natal Moon — pace yourself deliberately`;
}
