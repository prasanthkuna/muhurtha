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
    label: { en: "All Moments", te: "అన్నీ", hi: "सभी समय" },
    shortRule: {
      en: "Your personal daily rhythm & cleanest open windows",
      te: "మీ జాతకానికి అనుకూలమైన రోజువారీ స్పష్టమైన వేళలు",
      hi: "आपके चार्ट के अनुसार आज के सबसे साफ और अनुकूल समय",
    },
    windowHint: { en: "Personal windows", te: "వ్యక్తిగత వేళలు", hi: "व्यक्तिगत स्लॉट" },
  },
  {
    id: "sign",
    label: { en: "Sign / Launch", te: "సంతకం / ప్రారంభం", hi: "साइन / लॉन्च" },
    shortRule: {
      en: "Steady, high-conviction hours for new starts & commitments",
      te: "కొత్త పనులు, ఒప్పందాలు, సంతకాలకు స్థిరమైన సమయాలు",
      hi: "नई शुरुआत, साइन करने व बड़े निर्णयों के लिए स्थिर समय",
    },
    windowHint: { en: "High-conviction starts", te: "కొత్త పనులకు ఉత్తమం", hi: "नई शुरुआत हेतु" },
  },
  {
    id: "money",
    label: { en: "Buy / Money", te: "కొనుగోలు / డబ్బు", hi: "खरीद / धन" },
    shortRule: {
      en: "Clear-headed personal windows for purchases, payments & deals",
      te: "కొనుగోళ్లు, పెట్టుబడులు, డబ్బు నిర్ణయాలకు అనుకూల వేళలు",
      hi: "खरीद, भुगतान, निवेश और सौदों के लिए अनुकूल समय",
    },
    windowHint: { en: "Purchases & deals", te: "పెట్టుబడులు, కొనుగోళ్లు", hi: "निवेश व सौदे" },
  },
  {
    id: "travel",
    label: { en: "Travel", te: "ప్రయాణం", hi: "यात्रा" },
    shortRule: {
      en: "Smooth departure hours, clear of today's avoid periods",
      te: "నిషిద్ధ వేళలు లేకుండా సాఫీగా బయలుదేరే సమయాలు",
      hi: "वर्जित समय से मुक्त सुगम प्रस्थान के घंटे",
    },
    windowHint: { en: "Departure windows", te: "బయలుదేరే సమయాలు", hi: "प्रस्थान समय" },
  },
  {
    id: "talk",
    label: { en: "Important Talk", te: "ముఖ్యమైన మాట", hi: "अहम बातचीत" },
    shortRule: {
      en: "Clear, receptive hours for offers, interviews & tough calls",
      te: "ఆఫర్లు, ఇంటర్వ్యూలు, ముఖ్యమైన చర్చలకు స్పష్టమైన వేళలు",
      hi: "ऑफ़र, इंटरव्यू व अहम बातचीत के लिए स्पष्ट और सहज समय",
    },
    windowHint: { en: "Offers & tough talks", te: "చర్చలు, ఇంటర్వ్యూలు", hi: "इंटरव्यू व चर्चा" },
  },
  {
    id: "puja",
    label: { en: "Prayer / Stillness", te: "పూజ / ధ్యానం", hi: "पूजा / ध्यान" },
    shortRule: {
      en: "Sacred dates & peaceful personal hours for reflection",
      te: "పవిత్ర దినాలు, పూజ, ప్రార్థన, ధ్యానానికి ప్రశాంత వేళలు",
      hi: "पवित्र तिथियाँ व पूजा-ध्यान के लिए शांत समय",
    },
    windowHint: { en: "Sacred dates", te: "పవిత్ర దినాలు", hi: "पवित्र दिन" },
  },
];

export const CAL_UI = {
  eyebrow: { en: "Personal Timing", te: "మీ వ్యక్తిగత సమయాలు", hi: "आपका व्यक्तिगत समय" },
  title: { en: "Your best hours", te: "మీకు అనుకూలమైన వేళలు", hi: "आपके सबसे अनुकूल समय" },
  weekdays: {
    en: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"],
    te: ["ఆది", "సోమ", "మంగ", "బుధ", "గురు", "శుక్ర", "శని"],
    hi: ["रवि", "सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि"],
  },
  peakDays: { en: "peak days this month", te: "ఉత్తమ రోజులు ఈ నెలలో", hi: "श्रेष्ठ दिन इस माह" },
  nextPeak: { en: "Next peak", te: "తదుపరి ఉత్తమం", hi: "अगला श्रेष्ठ दिन" },
  jumpToday: { en: "Today", te: "ఈరోజు", hi: "आज" },
  showBlocked: { en: "Excluded windows", te: "తొలగించిన వేళలు", hi: "हटाए गए समय" },
  hideBlocked: { en: "Hide excluded", te: "తొలగించినవి దాచండి", hi: "हटाए गए समय छिपाएँ" },
  bestBadge: { en: "Best for you", te: "మీకు ఉత్తమం", hi: "आपके लिए श्रेष्ठ" },
  confirm: { en: "Confirm", te: "నిర్ధారించండి", hi: "पुष्टि करें" },
  locked: { en: "Locked", te: "లాక్ అయింది", hi: "लॉक हो गया" },
  blockedTag: { en: "Avoid window · removed automatically", te: "నిషిద్ధ వేళ · ఆటోమేటిక్‌గా తొలగించబడింది", hi: "वर्जित समय · स्वतः हटाया गया" },
  cautionTag: { en: "Mixed window · okay for routine starts", te: "మిశ్రమ వేళ · రొటీన్ పనులకు పర్వాలేదు", hi: "मिश्रित समय · नियमित काम के लिए ठीक" },
  lockTitle: { en: "Lock this window", te: "ఈ సమయాన్ని లాక్ చేయండి", hi: "यह समय लॉक करें" },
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
  lockCta: { en: "Lock Window", te: "సమయం లాక్ చేయండి", hi: "समय लॉक करें" },
  saving: { en: "Locking…", te: "లాక్ అవుతోంది…", hi: "लॉक हो रहा है…" },
  addIcs: { en: "Download .ics", te: "క్యాలెండర్ (.ics)", hi: "कैलेंडर (.ics)" },
  shareSlot: { en: "Share", te: "షేర్ చేయండి", hi: "शेयर करें" },
  cancel: { en: "Close", te: "మూసివేయండి", hi: "बंद करें" },
  yourLocked: { en: "Locked Windows", te: "మీరు లాక్ చేసిన వేళలు", hi: "आपके लॉक समय" },
  noLockedYet: { en:"Save a personal window and choose optional reminders.",te:"మీకు సరైన సమయాన్ని సేవ్ చేసి, కావాలంటే గుర్తులు ఎంచుకోండి.",hi:"अनुकूल समय सेव करें और चाहें तो रिमाइंडर चुनें।" },
  vedicSpecs: { en: "How this was calculated", te: "లెక్కింపు వివరాలు", hi: "गणना का विवरण" },
  vedicSpecsHint: { en: "Your chart & today's sky", te: "మీ జాతకం & ఈరోజు ఆకాశ స్థితి", hi: "आपका चार्ट व आज का पंचांग" },
  specsChartSection: { en: "For your chart", te: "మీ జాతకం ప్రకారం", hi: "आपके चार्ट के लिए" },
  specsSkySection: { en: "Today's sky", te: "ఈరోజు ఆకాశ స్థితి", hi: "आज का पंचांग" },
  legendPeak: { en: "Peak", te: "ఉత్తమం", hi: "श्रेष्ठ" },
  legendGood: { en: "Good", te: "మంచిది", hi: "अच्छा" },
  legendCaution: { en: "Rest / Caution", te: "విశ్రాంతి / జాగ్రత్త", hi: "विश्राम / सावधानी" },
  legendSacred: { en: "Sacred", te: "పవిత్రం", hi: "पवित्र" },
  liveNow: { en: "Now", te: "ఇప్పుడు", hi: "अभी" },
  nextGood: { en: "Next personal window", te: "తదుపరి అనుకూల వేళ", hi: "अगला अनुकूल समय" },
  dayComplete: {
    en: "Today's daytime windows are complete — check tomorrow's openings.",
    te: "ఈరోజు పగటి వేళలు ముగిశాయి — రేపటి అనుకూల వేళలు చూడండి.",
    hi: "आज के दिन के समय पूरे हो चुके हैं — कल के अनुकूल समय देखें।",
  },
  minLeft: (m: number): TriText => ({
    en: `${m}m left`,
    te: `${m} ని. మిగిలి ఉంది`,
    hi: `${m} मि. शेष`,
  }),
  inMins: (m: number): TriText => {
    const hrs = Math.floor(m / 60);
    const rem = m % 60;
    const span = hrs > 0 ? `${hrs}h ${rem}m` : `${m}m`;
    return {
      en: `in ${span}`,
      te: `${span} లో`,
      hi: `${span} में`,
    };
  },
  lockedToast: {en:"Window saved",te:"సమయం సేవ్ అయింది",hi:"समय सेव हुआ"},
  lockedRemindersToast: {en:"Window and selected reminders saved",te:"సమయం, ఎంచుకున్న గుర్తులు సేవ్ అయ్యాయి",hi:"समय और चुने रिमाइंडर सेव हुए"},
  lockSaveError: {en:"Couldn't confirm save. Try again.",te:"సేవ్ అయిందో నిర్ధారణ కాలేదు. మళ్లీ ప్రయత్నించండి.",hi:"सेव की पुष्टि नहीं हुई। फिर कोशिश करें।"},
  lockRemoveError: {en:"Couldn't remove the window. Try again.",te:"సమయం తొలగించలేకపోయాం. మళ్లీ ప్రయత్నించండి.",hi:"समय हट नहीं सका। फिर कोशिश करें।"},
  lockTimezoneError: {en:"Saved time zone is unknown. Save the window again to export.",te:"టైమ్ జోన్ తెలియదు. మళ్లీ సేవ్ చేసి డౌన్‌లోడ్ చేయండి.",hi:"समय क्षेत्र अज्ञात है। फिर सेव कर डाउनलोड करें।"},
  icsReady: {
    en: "Calendar invite (.ics) downloaded",
    te: "క్యాలెండర్ ఇన్వైట్ (.ics) డౌన్‌లోడ్ అయింది",
    hi: "कैलेंडर इनवाइट (.ics) डाउनलोड हो गया",
  },
  shareCopied: { en: "Copied to share", te: "షేర్ చేయడానికి కాపీ అయింది", hi: "शेयर करने के लिए कॉपी हुआ" },
  loadError: {
    en: "Could not load your personal calendar right now.",
    te: "ప్రస్తుతం మీ వ్యక్తిగత క్యాలెండర్ లోడ్ కాలేదు.",
    hi: "अभी आपका व्यक्तिगत कैलेंडर लोड नहीं हो सका।",
  },
  retry: { en: "Try again", te: "మళ్లీ ప్రయత్నించండి", hi: "फिर प्रयास करें" },
  removedToast: { en: "Removed from locked windows", te: "లాక్ లిస్ట్ నుండి తొలగించబడింది", hi: "लॉक सूची से हटाया गया" },
  remove: { en: "Remove", te: "తొలగించండి", hi: "हटाएँ" },
  proBannerTitle: {
    en: "Unlock the full month of personal windows",
    te: "నెల మొత్తం మీ వ్యక్తిగత వేళలను చూడండి",
    hi: "पूरे महीने के व्यक्तिगत समय अनलॉक करें",
  },
  proBannerBody: {
    en: "Free shows today & tomorrow. Pro unlocks all 30 days, intent filters and instant peak jumps.",
    te: "ఫ్రీలో ఈరోజు, రేపు మాత్రమే కనిపిస్తాయి. ప్రోతో నెల మొత్తం, ఉత్తమ రోజుల ఫిల్టర్లు వస్తాయి.",
    hi: "फ्री में आज और कल दिखते हैं। प्रो के साथ पूरे माह के श्रेष्ठ दिन व फ़िल्टर खुलते हैं।",
  },
  proCta: { en: "Unlock Full Calendar", te: "పూర్తి క్యాలెండర్ అన్‌లాక్ చేయండి", hi: "पूरा कैलेंडर अनलॉक करें" },
  birthMissingTitle: {
    en: "Add your birth details to unlock personal hours",
    te: "మీ వ్యక్తిగత వేళల కోసం జన్మ వివరాలు నమోదు చేయండి",
    hi: "अपने व्यक्तिगत समय देखने के लिए जन्म विवरण जोड़ें",
  },
  birthMissingBody: {
    en: "Your daily windows are computed specifically for your chart and current city.",
    te: "ప్రతి రోజు వేళలు మీ జాతకం మరియు మీ నగరం ఆధారంగా ప్రత్యేకంగా లెక్కించబడతాయి.",
    hi: "हर दिन के समय आपके चार्ट और शहर के अनुसार विशेष रूप से गणना किए जाते हैं।",
  },
  birthMissingCta: { en: "Add birth details", te: "జన్మ వివరాలు నమోదు చేయండి", hi: "जन्म विवरण जोड़ें" },
  scoreLabel: { en: "Score", te: "స్కోర్", hi: "स्कोर" },
  slotsTitle: { en: "Your personal windows", te: "మీ వ్యక్తిగత వేళలు", hi: "आपके व्यक्तिगत समय" },
  noSlots: {
    en: "No open peak windows today — save major starts for a stronger day.",
    te: "ఈరోజు పెద్ద ప్రారంభాలకు అనుకూల వేళలు లేవు — మరో బలమైన రోజుకు వాయిదా వేయండి.",
    hi: "आज बड़ी शुरुआत के लिए खुला समय नहीं है — अगले मजबूत दिन के लिए टालें।",
  },
  restDayTitle: {
    en: "Better day to pause & wrap up",
    te: "ప్రశాంతంగా పెండింగ్ పనులు పూర్తి చేసుకునే రోజు",
    hi: "ठहरने और पुराने काम पूरे करने का दिन",
  },
  restDayBody: {
    en: "Your chart is on a low-energy cycle today. Keep things routine and hold major launches or big decisions for a stronger day.",
    te: "ఈరోజు మీ జాతకంలో నెమ్మదిగా వెళ్లే దశ ఉంది. పెద్ద నిర్ణయాలు, కొత్త ప్రారంభాలు వాయిదా వేసి రొటీన్ పనులు పూర్తి చేసుకోండి.",
    hi: "आज आपके चार्ट में धीमी ऊर्जा का दौर है। बड़े निर्णय और नई शुरुआत टालें, नियमित काम आराम से निपटाएँ।",
  },
  restDayJump: {
    en: "Jump to next strong day",
    te: "తదుపరి బలమైన రోజుకు వెళ్లండి",
    hi: "अगले मजबूत दिन पर जाएँ",
  },
  prevMonth: { en: "Previous month", te: "గత నెల", hi: "पिछला माह" },
  nextMonth: { en: "Next month", te: "తదుపరి నెల", hi: "अगला माह" },
};

export const SLOT_COPY: Record<CalSlotCode, { name: TriText; reason: TriText }> = {
  personal_peak: {
    name: { en: "Best window for you", te: "మీకు అత్యుత్తమ వేళ", hi: "आपके लिए सबसे श्रेष्ठ समय" },
    reason: {
      en: "Strongest personal alignment today — clear of all avoid periods",
      te: "ఈరోజు మీ జాతకానికి అత్యంత బలమైన వేళ — నిషిద్ధ సమయాలు తొలగించబడ్డాయి",
      hi: "आज आपके चार्ट के लिए सबसे मजबूत समय — सभी वर्जित वेलाओं से मुक्त",
    },
  },
  strong_momentum: {
    name: { en: "Strong personal window", te: "బలమైన వ్యక్తిగత వేళ", hi: "मजबूत व्यक्तिगत समय" },
    reason: {
      en: "Smooth momentum tailored to your chart for important moves",
      te: "ముఖ్యమైన పనులకు మీ జాతకం నుండి సాఫీగా మద్దతు ఉండే వేళ",
      hi: "अहम कार्यों के लिए आपके चार्ट से सुगम सहयोग वाला समय",
    },
  },
  money_sign_flow: {
    name: { en: "Strong for signing & money", te: "సంతకాలు & డబ్బుకు ఉత్తమం", hi: "साइन व धन के लिए मजबूत" },
    reason: {
      en: "Well-suited for deals, purchases, offers and clear commitments",
      te: "ఒప్పందాలు, కొనుగోళ్లు, చెల్లింపులు, ముఖ్యమైన నిర్ణయాలకు అనుకూలం",
      hi: "सौदे, खरीद, भुगतान और स्पष्ट निर्णयों के लिए बेहद अनुकूल",
    },
  },
  morning_clarity: {
    name: { en: "Clear morning window", te: "స్పష్టమైన ఉదయ వేళ", hi: "स्पष्ट सुबह का समय" },
    reason: {
      en: "Sharp early-day focus for planning, calls and clean starts",
      te: "ఉదయాన్నే స్పష్టమైన ఆలోచనలతో ప్లానింగ్, కాల్స్, కొత్త పనులకు మంచిది",
      hi: "सुबह की स्पष्ट एकाग्रता — योजना, कॉल और नई शुरुआत के लिए अच्छा",
    },
  },
  after_midday_shift: {
    name: { en: "Stronger later today", te: "మధ్యాహ్నం తర్వాత బలమైన వేళ", hi: "दोपहर बाद मजबूत समय" },
    reason: {
      en: "Your personal rhythm turns supportive here — clear of avoid periods",
      te: "ఈ వేళ నుండి మీకు అనుకూలత పెరుగుతుంది — నిషిద్ధ సమయాలు లేవు",
      hi: "इस समय से आपका व्यक्तिगत प्रवाह मजबूत होता है — वर्जित समय से मुक्त",
    },
  },
  sacred_focus: {
    name: { en: "Peaceful focus window", te: "ప్రశాంత ధ్యాన వేళ", hi: "शांत व केंद्रित समय" },
    reason: {
      en: "Calm, centered hours ideal for prayer, reflection or steady deep work",
      te: "పూజ, ప్రార్థన, ధ్యానం లేదా ప్రశాంతంగా చేసే పనులకు శ్రేష్ఠం",
      hi: "पूजा, प्रार्थना, ध्यान या गहरे शांत कार्य के लिए उत्तम",
    },
  },
  calm_focus: {
    name: { en: "Quiet focus window", te: "ప్రశాంత పని వేళ", hi: "शांत फोकस समय" },
    reason: {
      en: "Best for routine wrap-up, reading, review and low-stakes work",
      te: "రొటీన్ పనులు, సమీక్ష, చదువు వంటి ప్రశాంత పనులకు సరిపోతుంది",
      hi: "नियमित काम निपटाने, समीक्षा और कम जोखिम वाले कार्यों के लिए उपयुक्त",
    },
  },
  // Excluded windows (plain-language surface labels; Vedic names live only inside the collapsed calculation drawer)
  rahu: {
    name: { en: "Avoid window · removed", te: "నిషిద్ధ వేళ · తొలగించబడింది", hi: "वर्जित समय · हटाया गया" },
    reason: {
      en: "Daily high-friction window — automatically carved out of your slots",
      te: "కొత్త పనులకు అడ్డంకులు కలిగే రోజువారీ వేళ — ఆటోమేటిక్‌గా తొలగించబడింది",
      hi: "नई शुरुआत के लिए दैनिक अवरोध समय — आपके स्लॉट से स्वतः हटाया गया",
    },
  },
  yamagandam: {
    name: { en: "Low-traction window · removed", te: "తక్కువ ఫలిత వేళ · తొలగించబడింది", hi: "धीमा समय · हटाया गया" },
    reason: {
      en: "Heavy energy for launches or agreements — automatically excluded",
      te: "కొత్త ఒప్పందాలు, ప్రారంభాలకు అనుకూలం కాదు — తొలగించబడింది",
      hi: "नए सौदों व लॉन्च के लिए उपयुक्त नहीं — स्वतः हटाया गया",
    },
  },
  durmuhurta: {
    name: { en: "Low-clarity window · removed", te: "అస్పష్ట వేళ · తొలగించబడింది", hi: "कम स्पष्टता · हटाया गया" },
    reason: {
      en: "Short daily avoid span — automatically carved out of your slots",
      te: "రోజువారీ స్వల్ప నిషిద్ధ వేళ — మీ స్లాట్ల నుండి తొలగించబడింది",
      hi: "दैनिक संक्षिप्त वर्जित अवधि — आपके स्लॉट से स्वतः हटाया गया",
    },
  },
  varjyam: {
    name: { en: "Avoid window · removed", te: "నిషిద్ధ వేళ · తొలగించబడింది", hi: "वर्जित समय · हटाया गया" },
    reason: {
      en: "Lunar avoid window today — automatically excluded from open slots",
      te: "ఈరోజు చంద్ర గతి ప్రకారం నిషిద్ధ వేళ — ఆటోమేటిక్‌గా తొలగించబడింది",
      hi: "आज की चंद्र गति के अनुसार वर्जित समय — स्वतः हटाया गया",
    },
  },
  gulika: {
    name: { en: "Mixed window · routine okay", te: "మిశ్రమ వేళ · రొటీన్ పర్వాలేదు", hi: "मिश्रित समय · नियमित काम ठीक" },
    reason: {
      en: "Not ideal for endings, but generally fine for recurring or routine starts",
      te: "ముగింపు పనులకు కాదు కానీ, రెగ్యులర్ లేదా రొటీన్ పనులకు పర్వాలేదు",
      hi: "समापन कार्यों के लिए नहीं, पर नियमित व दोहराए जाने वाले काम के लिए ठीक है",
    },
  },
  // Legacy fallback codes (mapped to 100% plain language so no jargon ever leaks)
  brahma: {
    name: { en: "Early focus window", te: "ఉదయపు ప్రశాంత వేళ", hi: "प्रातः शांत समय" },
    reason: {
      en: "Quiet pre-dawn hours for reflection, study and planning",
      te: "తెల్లవారుజామున ప్రశాంతంగా ధ్యానం, చదువు, ప్లానింగ్‌కు మంచిది",
      hi: "भोर से पहले ध्यान, अध्ययन और योजना के लिए शांत समय",
    },
  },
  abhijit: {
    name: { en: "Strong midday window", te: "మధ్యాహ్న బలమైన వేళ", hi: "दोपहर का मजबूत समय" },
    reason: {
      en: "Reliable midday window for signing and decisive moves",
      te: "సంతకాలు, ముఖ్యమైన నిర్ణయాలకు బలమైన మధ్యాహ్న వేళ",
      hi: "साइन करने व ठोस निर्णयों के लिए भरोसेमंद दोपहर का समय",
    },
  },
  amrit: {
    name: { en: "Peak personal window", te: "ఉత్తమ వేళ", hi: "श्रेष्ठ समय" },
    reason: {
      en: "Smooth outcomes for launches, deals and important calls",
      te: "కొత్త పనులు, ఒప్పందాలు, ముఖ్యమైన మాటలకు అత్యుత్తమం",
      hi: "लॉन्च, सौदे और अहम बातचीत के लिए सर्वोत्तम",
    },
  },
  shubh: {
    name: { en: "Supportive window", te: "అనుకూల వేళ", hi: "अनुकूल समय" },
    reason: {
      en: "Steady backing for discussions, planning and commitments",
      te: "చర్చలు, ప్రణాళికలు, నిర్ణయాలకు స్థిరమైన మద్దతు",
      hi: "चर्चा, योजना और निर्णयों के लिए स्थिर सहयोग",
    },
  },
  labh: {
    name: { en: "Strong for money & deals", te: "డబ్బు & ఒప్పందాలకు మంచిది", hi: "धन व सौदों के लिए अच्छा" },
    reason: {
      en: "Well-suited for purchases, payments and business moves",
      te: "కొనుగోళ్లు, చెల్లింపులు, వ్యాపార నిర్ణయాలకు అనుకూలం",
      hi: "खरीद, भुगतान और व्यावसायिक कदमों के लिए अनुकूल",
    },
  },
  char: {
    name: { en: "Good for travel & calls", te: "ప్రయాణం & కాల్స్‌కు మంచిది", hi: "यात्रा व कॉल के लिए अच्छा" },
    reason: {
      en: "Fluid momentum for departures, outreach and active conversations",
      te: "ప్రయాణాలు, కొత్త పరిచయాలు, చురుకైన సంభాషణలకు బాగుంటుంది",
      hi: "यात्रा, संपर्क और सक्रिय बातचीत के लिए सहज समय",
    },
  },
};

export function slotCopyFor(code: CalSlotCode): { name: TriText; reason: TriText } {
  return SLOT_COPY[code] ?? SLOT_COPY.strong_momentum;
}

export function intradayShiftNote(
  shiftKind: "improves_after" | "caution_after" | null | undefined,
  formattedTime: string | null,
  lang: CalLang,
): string | null {
  if (!shiftKind || !formattedTime) return null;
  if (shiftKind === "improves_after") {
    return lang === "te"
      ? `మీకు బలమైన అనుకూల వేళ ఈరోజు ${formattedTime} తర్వాత మొదలవుతుంది.`
      : lang === "hi"
        ? `आज ${formattedTime} के बाद आपका समय ज्यादा अनुकूल हो जाता है।`
        : `Your stronger personal window opens after ${formattedTime} today.`;
  }
  return lang === "te"
    ? `ముఖ్యమైన పనులు ఈరోజు ${formattedTime} లోపు పూర్తి చేసుకోవడం మంచిది.`
    : lang === "hi"
      ? `आज के मुख्य काम ${formattedTime} से पहले निपटा लेना बेहतर रहेगा।`
      : `Best to wrap up key starts before ${formattedTime} today.`;
}

export const SPEC_LABELS = {
  personalBasis: { en: "Calculation basis", te: "లెక్కింపు ఆధారం", hi: "गणना का आधार" },
  risingWindow: { en: "Top rising window (Lagna)", te: "ఉత్తమ లగ్న వేళ", hi: "श्रेष्ठ लग्न अवधि" },
  planetaryHour: { en: "Supportive planetary hour (Hora)", te: "అనుకూల హోరా గ్రహం", hi: "अनुकूल होरा ग्रह" },
  tithi: { en: "Lunar day (Tithi)", te: "తిథి", hi: "तिथि" },
  nakshatra: { en: "Moon star (Nakshatra)", te: "నక్షత్రం", hi: "नक्षत्र" },
  tarabala: { en: "Personal star rhythm (Tarabala)", te: "తారాబలం", hi: "ताराबल" },
  chandrabala: { en: "Moon transit (Chandrabala)", te: "చంద్రబలం", hi: "चंद्रबल" },
  varaLord: { en: "Weekday ruler (Vara)", te: "వారాధిపతి", hi: "वार स्वामी" },
  yogaKarana: { en: "Yoga & Karana", te: "యోగం & కరణం", hi: "योग व करण" },
  sunWindow: { en: "Sunrise / Sunset", te: "సూర్యోదయం / అస్తమయం", hi: "सूर्योदय / सूर्यास्त" },
};

export const VARA_LORDS: Record<number, { name: TriText; meaning: TriText }> = {
  0: {
    name: { en: "Sun (Sunday)", te: "సూర్యుడు (ఆదివారం)", hi: "सूर्य (रविवार)" },
    meaning: { en: "Vitality, leadership & visibility", te: "నాయకత్వం, ఆత్మవిశ్వాసం, ఆరోగ్యం", hi: "नेतृत्व, आत्मविश्वास व ऊर्जा" },
  },
  1: {
    name: { en: "Moon (Monday)", te: "చంద్రుడు (సోమవారం)", hi: "चंद्र (सोमवार)" },
    meaning: { en: "Calm mind, home & gentle care", te: "మనశ్శాంతి, కుటుంబం, ప్రశాంతత", hi: "मानसिक शांति, परिवार व सहजता" },
  },
  2: {
    name: { en: "Mars (Tuesday)", te: "కుజుడు (మంగళవారం)", hi: "मंगल (मंगलवार)" },
    meaning: { en: "Courage & execution — avoid heated talks", te: "ధైర్యం, పట్టుదల — తొందరపాటు మాటలు వద్దు", hi: "साहस व कर्म — तीखी बहस से बचें" },
  },
  3: {
    name: { en: "Mercury (Wednesday)", te: "బుధుడు (బుధవారం)", hi: "बुध (बुधवार)" },
    meaning: { en: "Clarity, trade, signing & communication", te: "వ్యాపారం, సంతకాలు, స్పష్టమైన మాటలు", hi: "व्यापार, लेखन, साइन व स्पष्ट संवाद" },
  },
  4: {
    name: { en: "Jupiter (Thursday)", te: "గురువు (గురువారం)", hi: "गुरु (गुरुवार)" },
    meaning: { en: "Growth, wisdom & long-term launches", te: "అభివృద్ధి, జ్ఞానం, దీర్ఘకాలిక ప్రారంభాలు", hi: "वृद्धि, ज्ञान व दीर्घकालिक शुरुआत" },
  },
  5: {
    name: { en: "Venus (Friday)", te: "శుక్రుడు (శుక్రవారం)", hi: "शुक्र (शुक्रवार)" },
    meaning: { en: "Harmony, comfort, value & agreements", te: "సౌఖ్యం, సంపద, సామరస్యం, కొనుగోళ్లు", hi: "सौहार्द, समृद्धि, खरीद व समझौते" },
  },
  6: {
    name: { en: "Saturn (Saturday)", te: "శని (శనివారం)", hi: "शनि (शनिवार)" },
    meaning: { en: "Discipline, clearing backlog & patience", te: "క్రమశిక్షణ, పెండింగ్ పనులు పూర్తి చేయడం", hi: "अनुशासन, पुराने काम पूरा करना व धैर्य" },
  },
};

export function tierBadgeLabel(tier: CalDayTier, lang: CalLang): string {
  const m: Record<CalDayTier, TriText> = {
    peak: { en: "Peak day", te: "ఉత్తమ రోజు", hi: "श्रेष्ठ दिन" },
    good: { en: "Good day", te: "మంచి రోజు", hi: "अच्छा दिन" },
    neutral: { en: "Steady", te: "సాధారణం", hi: "सामान्य" },
    caution: { en: "Go gentle", te: "జాగ్రత్తగా ఉండండి", hi: "सावधानी रखें" },
    avoid: { en: "Rest day", te: "విశ్రాంతి రోజు", hi: "विश्राम का दिन" },
  };
  return m[tier][lang];
}

export function plainVerdict(day: CalDay, eventType: CalEventType, lang: CalLang): string {
  const tier: CalDayTier = day.event_tiers?.[eventType] ?? (day.tone === "supportive" ? "peak" : day.tone === "rest" ? "avoid" : "neutral");
  if (day.rest_day || day.chandrashtama) {
    return lang === "te"
      ? "మీకు ప్రశాంతంగా గడపాల్సిన రోజు — కొత్త ఒప్పందాలు వాయిదా వేసి, రొటీన్ పనులు పూర్తి చేసుకోండి."
      : lang === "hi"
        ? "आज आपके लिए धीमी गति का दिन है — नई शुरुआत टालें और शांति से नियमित काम पूरे करें।"
        : "Low-energy day for your chart — skip big launches or high-stakes calls and keep things light.";
  }
  if (eventType === "puja" && day.festival_info) {
    const fname = day.festival_info.name[lang];
    return lang === "te"
      ? `${fname} — పూజ, ప్రార్థన, ధ్యానానికి అత్యంత పవిత్రమైన రోజు.`
      : lang === "hi"
        ? `${fname} — पूजा, प्रार्थना और ध्यान के लिए अत्यंत पवित्र दिन।`
        : `${fname} — a sacred day with natural lift for prayer, intention and stillness.`;
  }
  if (tier === "peak") {
    const byEv: Record<CalEventType, TriText> = {
      all: {
        en: "Strong personal alignment today — lock your top window below with confidence.",
        te: "ఈరోజు మీ జాతకానికి బలమైన అనుకూలత ఉంది — క్రింది ఉత్తమ వేళలో మీ పనిని లాక్ చేసుకోండి.",
        hi: "आज आपके चार्ट का मजबूत साथ है — नीचे दिए अपने श्रेष्ठ समय को विश्वास के साथ लॉक करें।",
      },
      sign: {
        en: "High-conviction launch day for your chart — your top window gives durable momentum.",
        te: "సంతకాలు, కొత్త ప్రారంభాలకు అద్భుతమైన రోజు — క్రింది ఉత్తమ వేళ ఎంచుకోండి.",
        hi: "साइन करने व लॉन्च के लिए श्रेष्ठ दिन — नीचे दिए शीर्ष समय को चुनें।",
      },
      money: {
        en: "Favourable personal rhythm for purchases, investments & clear deals.",
        te: "కొనుగోళ్లు, పెట్టుబడులు, డబ్బు వ్యవహారాలకు మీకు ఉత్తమ రోజు.",
        hi: "खरीद, निवेश और सौदों के लिए आज आपका व्यक्तिगत प्रवाह बेहद अनुकूल है।",
      },
      travel: {
        en: "Smooth departure energy for you — every window below is already clear of avoid periods.",
        te: "ప్రయాణాలకు సాఫీగా ఉండే రోజు — క్రింది వేళలన్నీ నిషిద్ధ సమయాలు తొలగించి ఇవ్వబడ్డాయి.",
        hi: "यात्रा के लिए सुगम दिन — नीचे दिए सभी समय वर्जित वेलाओं से मुक्त हैं।",
      },
      talk: {
        en: "Clear, receptive personal energy for offers, negotiations and heartfelt talks.",
        te: "ముఖ్యమైన చర్చలు, ఆఫర్లు, ఇంటర్వ్యూలకు స్పష్టమైన అనుకూలత ఉంది.",
        hi: "ऑफ़र, बातचीत और अहम संवाद के लिए स्पष्ट और अनुकूल समय है।",
      },
      puja: {
        en: "Deep inner calm today — ideal for prayer, reflection and setting quiet intentions.",
        te: "పూజ, ధ్యానం, సంకల్పానికి ప్రశాంతమైన, విశేషమైన రోజు.",
        hi: "पूजा, ध्यान व संकल्प के लिए आज गहरी शांति और अनुकूलता है।",
      },
    };
    return byEv[eventType][lang];
  }
  if (tier === "good") {
    return lang === "te"
      ? "మంచి అనుకూల రోజు — నిషిద్ధ వేళలు తొలగించిన క్రింది వ్యక్తిగత సమయాల్లో మీ పనిని ప్లాన్ చేయండి."
      : lang === "hi"
        ? "अच्छा और अनुकूल दिन — नीचे दिए आपके साफ व्यक्तिगत समय में काम तय करें।"
        : "Solid supportive day for you — pick any of your clean personal windows below.";
  }
  if (tier === "neutral") {
    return lang === "te"
      ? "సాధారణ రోజు — రొటీన్ పనులకు బాగుంటుంది; ముఖ్యమైన పని అయితే ఉత్తమ వేళ మాత్రమే ఎంచుకోండి."
      : lang === "hi"
        ? "सामान्य दिन — नियमित काम के लिए ठीक है; जरूरी काम के लिए केवल शीर्ष समय चुनें।"
        : "Steady, mixed day — great for routine progress; use your top-ranked window if it cannot wait.";
  }
  return lang === "te"
    ? "కొత్త ఆరంభాలకు జాగ్రత్త రోజు — వీలైతే తదుపరి ఉత్తమ రోజుకు మార్చుకోండి, లేకపోతే ప్రశాంత వేళ వాడండి."
    : lang === "hi"
      ? "नई शुरुआत के लिए सावधानी का दिन — संभव हो तो अगला श्रेष्ठ दिन चुनें, अन्यथा शांत समय लें।"
      : "Caution for this intent — jump to the next peak date if you can, or use only the quietest window.";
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
