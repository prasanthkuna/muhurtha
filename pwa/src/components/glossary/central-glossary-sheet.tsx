"use client";

import { useMemo, useState } from "react";
import { BookOpen, Search, X } from "lucide-react";
import { Sheet, SheetHeader } from "@/components/ui/sheet";
import { cn } from "@/components/ui/cn";
import { useLocale } from "@/context/locale-context";

type Lang = "en" | "te" | "hi";
type Tri = Record<Lang, string>;
type CategoryId = "all" | "chart" | "planets" | "timing" | "cycles" | "bond";

type GlossaryEntry = {
  id: string;
  category: Exclude<CategoryId, "all">;
  title: Tri;
  alias?: string;
  meaning: Tri;
  example: Tri;
};

const UI: Record<
  Lang,
  {
    eyebrow: string;
    title: string;
    searchPlaceholder: string;
    clearSearch: string;
    exampleLabel: string;
    emptyTitle: string;
    emptyBody: string;
    count: (n: number) => string;
    close: string;
  }
> = {
  en: {
    eyebrow: "Vedic dictionary",
    title: "Words explained",
    searchPlaceholder: "Search any word (Rahu, Lagna, Sade Sati…)",
    clearSearch: "Clear search",
    exampleLabel: "In real life",
    emptyTitle: "No matching word",
    emptyBody: "Try searching in English, Telugu, or Hindi, or switch category to All.",
    count: (n) => `${n} ${n === 1 ? "term" : "terms"}`,
    close: "Close glossary",
  },
  te: {
    eyebrow: "జ్యోతిష్య పదకోశం",
    title: "పదాల అర్థాలు",
    searchPlaceholder: "ఏ పదమైనా వెతకండి (రాహు, లగ్నం, ఏలినాటి శని…)",
    clearSearch: "వెతుకులాట తొలగించండి",
    exampleLabel: "నిజ జీవితంలో",
    emptyTitle: "సరిపోయే పదం కనిపించలేదు",
    emptyBody: "ఇంగ్లీష్, తెలుగు లేదా హిందీలో వెతకండి, లేదా 'అన్నీ' ఎంచుకోండి.",
    count: (n) => `${n} పదాలు`,
    close: "పదకోశం మూసివేయండి",
  },
  hi: {
    eyebrow: "वैदिक शब्दकोश",
    title: "शब्दों के अर्थ",
    searchPlaceholder: "कोई भी शब्द खोजें (राहु, लग्न, साढ़ेसाती…)",
    clearSearch: "खोज साफ़ करें",
    exampleLabel: "असल ज़िंदगी में",
    emptyTitle: "कोई मिलता शब्द नहीं मिला",
    emptyBody: "अंग्रेज़ी, तेलुगु या हिंदी में खोजें, या श्रेणी 'सभी' चुनें।",
    count: (n) => `${n} शब्द`,
    close: "शब्दकोश बंद करें",
  },
};

const CATEGORIES: { id: CategoryId; label: Tri }[] = [
  { id: "all", label: { en: "All", te: "అన్నీ", hi: "सभी" } },
  { id: "chart", label: { en: "Chart & Houses", te: "జాతకం & భావాలు", hi: "कुंडली व भाव" } },
  { id: "planets", label: { en: "Planets", te: "గ్రహాలు", hi: "ग्रह" } },
  { id: "timing", label: { en: "Timing & Muhurta", te: "ముహూర్తం", hi: "मुहूर्त व समय" } },
  { id: "cycles", label: { en: "Life Cycles", te: "దశలు & గోచారం", hi: "दशा व गोचर" } },
  { id: "bond", label: { en: "Bond & Matching", te: "బంధం & పొంతన", hi: "बंधन व मिलान" } },
];

const GLOSSARY_TERMS: GlossaryEntry[] = [
  // Chart & Houses
  {
    id: "lagna",
    category: "chart",
    title: { en: "Lagna (Ascendant)", te: "లగ్నం (ఉదయ రాశి)", hi: "लग्न (उदय राशि)" },
    alias: "ascendant rising first house 1st house",
    meaning: {
      en: "The zodiac sign rising on the eastern horizon at your exact birth minute. It sets all 12 houses of your chart.",
      te: "మీరు పుట్టిన నిమిషంలో తూర్పు దిక్కున ఉదయించిన రాశి. మీ జాతకంలోని 12 భావాలూ దీని నుంచే మొదలవుతాయి.",
      hi: "आपके जन्म के समय पूर्व क्षितिज पर उदित राशि। आपकी कुंडली के सभी 12 भाव यहीं से तय होते हैं।",
    },
    example: {
      en: "Two people born on the same day can have completely different career houses because their Lagna changes every ~2 hours.",
      te: "ఒకే రోజు పుట్టిన ఇద్దరికి కెరీర్, డబ్బు భావాలు వేరుగా ఉండటానికి కారణం ప్రతి 2 గంటలకు లగ్నం మారడమే.",
      hi: "एक ही दिन जन्मे दो लोगों के करियर भाव अलग हो सकते हैं क्योंकि लग्न हर ~2 घंटे में बदलता है।",
    },
  },
  {
    id: "rashi",
    category: "chart",
    title: { en: "Rashi (Moon Sign)", te: "రాశి (చంద్ర రాశి)", hi: "राशि (चंद्र राशि)" },
    alias: "janma rashi moon sign",
    meaning: {
      en: "The zodiac sign where the Moon sat at your birth. It governs your emotional rhythm, instincts, and daily transit timing.",
      te: "మీరు పుట్టినప్పుడు చంద్రుడు ఉన్న రాశి. మీ మనసు, స్పందనలు, రోజువారీ గోచార ఫలితాలు దీని మీద ఆధారపడతాయి.",
      hi: "जन्म के समय चंद्र जिस राशि में थे। यह आपके मन, भावनाओं और रोज़ के गोचर को दर्शाती है।",
    },
    example: {
      en: "Daily Chandrashtama, Sade Sati, and Tara Bala are always calculated from your Janma Rashi.",
      te: "చంద్రాష్టమం, ఏలినాటి శని, రోజువారీ గోచారం అన్నీ మీ జన్మ రాశి నుంచే లెక్కిస్తారు.",
      hi: "चंद्राष्टम, साढ़ेसाती और रोज़ का गोचर हमेशा आपकी जन्म राशि से देखा जाता है।",
    },
  },
  {
    id: "nakshatra",
    category: "chart",
    title: { en: "Nakshatra (Birth Star)", te: "నక్షత్రం (జన్మ నక్షత్రం)", hi: "नक्षत्र (जन्म नक्षत्र)" },
    alias: "janma nakshatra star pada",
    meaning: {
      en: "One of 27 lunar mansions where the Moon sat at your birth, split into 4 quarters (Padas). It defines your deeper temperament and starting Dasha.",
      te: "మీరు పుట్టినప్పుడు చంద్రుడు ఉన్న 27 నక్షత్రాలలో ఒకటి (4 పాదాలుగా విభజించబడింది). మీ సహజ స్వభావం, తొలి దశ దీనితోనే మొదలవుతాయి.",
      hi: "27 नक्षत्रों में वह नक्षत्र जहाँ जन्म के समय चंद्र थे (4 चरणों में बँटा)। यही आपका स्वभाव और पहली दशा तय करता है।",
    },
    example: {
      en: "Checking today's Nakshatra against your birth Nakshatra gives your personal Tara Bala for the day.",
      te: "ఈరోజు నక్షత్రాన్ని మీ జన్మ నక్షత్రంతో పోల్చి చూస్తే మీకు ఈరోజు తారాబలం తెలుస్తుంది.",
      hi: "आज के नक्षत्र को आपके जन्म नक्षत्र से मिलाकर दिन का तारा बल निकाला जाता है।",
    },
  },
  {
    id: "bhava",
    category: "chart",
    title: { en: "Bhava (House)", te: "భావం (ఇల్లు)", hi: "भाव (घर)" },
    alias: "house room 12 houses kundli",
    meaning: {
      en: "One of the 12 life rooms in your birth chart—like 1st for self, 2nd for savings, 4th for home, 7th for marriage, and 10th for career.",
      te: "మీ జాతకంలోని 12 జీవిత విభాగాలు—1వది వ్యక్తిత్వం, 2వది ధనం, 4వది ఇల్లు, 7వది వివాహం, 10వది వృత్తి.",
      hi: "कुंडली के 12 जीवन क्षेत्र—1ला स्वयं, 2रा बचत, 4था घर, 7वाँ विवाह और 10वाँ करियर दिखाता है।",
    },
    example: {
      en: "An empty house is not weak; its ruling planet and planets looking at it still run that area of life.",
      te: "ఏ భావంలోనూ గ్రహం లేకపోతే అది బలహీనం కాదు; ఆ భావ అధిపతి, చూసే గ్రహాలు ఆ ఫలితాన్ని ఇస్తాయి.",
      hi: "खाली भाव कमज़ोर नहीं होता; उसका स्वामी ग्रह और उस पर दृष्टि डालने वाले ग्रह उसे चलाते हैं।",
    },
  },
  {
    id: "yoga",
    category: "chart",
    title: { en: "Yoga (Planetary Pattern)", te: "యోగం (గ్రహ కలయిక)", hi: "योग (ग्रह संयोजन)" },
    alias: "raja yoga dhana yoga gajakesari",
    meaning: {
      en: "A special combination of two or more planets in houses or signs that creates a noticeable life pattern—such as leadership, wealth, or sharp focus.",
      te: "రెండు లేదా అంతకంటే ఎక్కువ గ్రహాల ప్రత్యేక కలయిక. ఇది నాయకత్వం, ధన యోగం లేదా ప్రత్యేక నైపుణ్యం వంటి ఫలితాలను ఇస్తుంది.",
      hi: "दो या अधिक ग्रहों का विशेष संयोग जो नेतृत्व, धन या किसी ख़ास प्रतिभा जैसा स्थायी पैटर्न बनाता है।",
    },
    example: {
      en: "A Yoga stays quiet in the background until its planets' Dasha or transit wakes it up.",
      te: "యోగం జాతకంలో ఉన్నా, ఆ గ్రహాల దశ లేదా గోచారం వచ్చినప్పుడే పూర్తిగా ఫలితాన్ని ఇస్తుంది.",
      hi: "कोई योग जन्म से होने पर भी अपनी दशा या गोचर आने पर ही पूरी तरह सक्रिय होता है।",
    },
  },
  {
    id: "ashtakavarga",
    category: "chart",
    title: { en: "Ashtakavarga (SAV Bindus)", te: "అష్టకవర్గం (బిందువులు)", hi: "अष्टकवर्ग (बिंदु)" },
    alias: "sav bindu strength points",
    meaning: {
      en: "A 0–56 point strength score for each of the 12 signs in your chart, showing which houses handle transits easily (28+ is strong).",
      te: "మీ జాతకంలోని ప్రతి రాశికి ఉండే బలపు పాయింట్లు (బిందువులు). 28 కంటే ఎక్కువ ఉంటే ఆ భావంలో గోచారం సులభంగా సాగుతుంది.",
      hi: "कुंडली की हर राशि का शक्ति स्कोर (बिंदु)। 28 से अधिक बिंदु हों तो उस भाव में गोचर सहज फल देता है।",
    },
    example: {
      en: "Even a tough Saturn transit feels much smoother if it passes through a sign where you have 32+ bindus.",
      te: "మీకు 32+ బిందువులు ఉన్న రాశిలో శని గోచారం నడిచినప్పుడు ఇబ్బంది చాలా తక్కువగా ఉంటుంది.",
      hi: "अगर किसी राशि में आपके 32+ बिंदु हैं, तो वहाँ शनि का गोचर भी काफ़ी संतुलित रहता है।",
    },
  },
  {
    id: "navamsa",
    category: "chart",
    title: { en: "Navamsa (D9 Chart)", te: "నవాంశ చక్రం (D9)", hi: "नवांश कुंडली (D9)" },
    alias: "d9 marriage inner strength",
    meaning: {
      en: "The 9th-division chart that shows the inner strength of every planet, marriage durability, and how your life matures after your late 20s.",
      te: "ప్రతి గ్రహం యొక్క లోపలి బలం, వివాహ బంధం, 30 ఏళ్ల తర్వాత జీవితం ఎలా స్థిరపడుతుందో చూపే ముఖ్యమైన ఉప-చక్రం.",
      hi: "वह सूक्ष्म कुंडली जो हर ग्रह की असली ताकत, वैवाहिक स्थिरता और 30 के बाद की परिपक्वता दिखाती है।",
    },
    example: {
      en: "A planet that looks ordinary in the main chart can deliver huge results if it is strong in Navamsa.",
      te: "ప్రధాన రాశి చక్రంలో సాధారణంగా కనిపించే గ్రహం, నవాంశలో బలంగా ఉంటే గొప్ప ఫలితాలను ఇస్తుంది.",
      hi: "मुख्य कुंडली में सामान्य दिखने वाला ग्रह नवांश में मज़बूत हो तो बहुत अच्छा फल देता है।",
    },
  },

  // Planets
  {
    id: "graha",
    category: "planets",
    title: { en: "Graha (Planet)", te: "గ్రహం (నవగ్రహాలు)", hi: "ग्रह (नवग्रह)" },
    alias: "navagraha sun moon mars mercury jupiter venus saturn rahu ketu",
    meaning: {
      en: "The 9 Vedic forces—Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu, and Ketu—each acting as a distinct drive inside your life.",
      te: "సూర్య, చంద్ర, కుజ, బుధ, గురు, శుక్ర, శని, రాహు, కేతు—ఈ 9 గ్రహాలూ మీ జీవితంలోని వివిధ శక్తులను నడిపిస్తాయి.",
      hi: "सूर्य, चंद्र, मंगल, बुध, गुरु, शुक्र, शनि, राहु और केतु—ये 9 ग्रह जीवन के अलग-अलग क्षेत्रों को चलाते हैं।",
    },
    example: {
      en: "Mercury drives speech and deals; Saturn drives discipline, structure, and long-term patience.",
      te: "బుధుడు మాట, వ్యాపారాన్ని నడిపిస్తే; శని క్రమశిక్షణ, దీర్ఘకాలిక నిలకడను ఇస్తారు.",
      hi: "बुध संवाद और व्यापार संभालते हैं, जबकि शनि अनुशासन और टिकाऊ मेहनत के कारक हैं।",
    },
  },
  {
    id: "dignity",
    category: "planets",
    title: { en: "Exalted / Own / Debilitated", te: "ఉచ్చ / స్వక్షేత్రం / నీచ", hi: "उच्च / स्वराशि / नीच" },
    alias: "dignity uchcha neecha swakshetra strength",
    meaning: {
      en: "How comfortable a planet feels in its sign. Exalted and Own sign mean natural ease; Debilitated means it grows through conscious effort.",
      te: "ఒక గ్రహం తన రాశిలో ఎంత సౌకర్యంగా ఉందో తెలిపే స్థితి. ఉచ్చ/స్వక్షేత్రంలో ఫలితం సహజంగా వస్తుంది; నీచలో కృషితో బలం పెరుగుతుంది.",
      hi: "ग्रह अपनी राशि में कितना सहज है। उच्च व स्वराशि में सहज बल मिलता है; नीच में प्रयास से निखार आता है।",
    },
    example: {
      en: "An exalted Jupiter in Cancer naturally attracts good mentors, while a debilitated planet teaches you mastery the hard way.",
      te: "కర్కాటకంలో ఉచ్చ గురువు సహజంగా మంచి గురువులను అందిస్తారు; నీచ గ్రహం అనుభవం ద్వారా పట్టును నేర్పుతుంది.",
      hi: "कर्क में उच्च गुरु सहज मार्गदर्शन दिलाते हैं, जबकि नीच ग्रह अनुभव से गहराई सिखाता है।",
    },
  },
  {
    id: "retrograde",
    category: "planets",
    title: { en: "Vakri (Retrograde)", te: "వక్రం (తిరోగమనం)", hi: "वक्री (उल्टी चाल)" },
    alias: "retro vakri mercury retrograde",
    meaning: {
      en: "When a planet appears to move backward from Earth's view. In a birth chart it makes that planet's drive more inward and unconventional; in transit it favors review over rushing.",
      te: "భూమి నుంచి చూస్తే గ్రహం వెనక్కి కదులుతున్నట్లు కనిపించే స్థితి. జన్మ జాతకంలో లోతైన ఆలోచనను, గోచారంలో పాత పనుల సమీక్షను సూచిస్తుంది.",
      hi: "पृथ्वी से देखने पर ग्रह की उल्टी चाल। जन्म कुंडली में यह भीतर की तीव्रता देता है, और गोचर में पुनर्विचार का समय होता है।",
    },
    example: {
      en: "During Mercury retrograde, double-check contracts, flight dates, and messages before hitting send.",
      te: "బుధ వక్ర సమయంలో ఒప్పందాలు, ప్రయాణ తేదీలు, ముఖ్యమైన మెసేజ్‌లను మరోసారి సరిచూసుకోండి.",
      hi: "बुध वक्री के समय अनुबंध, टिकट की तारीखें और ज़रूरी संदेश भेजने से पहले दोबारा जाँचें।",
    },
  },
  {
    id: "drishti",
    category: "planets",
    title: { en: "Drishti (Planetary Aspect)", te: "దృష్టి (గ్రహ చూపు)", hi: "दृष्टि (ग्रह की नज़र)" },
    alias: "aspect looks at",
    meaning: {
      en: "Every planet influences the house directly opposite it (7th), and Mars, Jupiter, and Saturn also cast special glances onto extra houses.",
      te: "ప్రతి గ్రహం తనకు ఎదురుగా ఉన్న 7వ భావాన్ని చూస్తుంది. కుజ, గురు, శని గ్రహాలకు అదనపు ప్రత్యేక దృష్టులు కూడా ఉంటాయి.",
      hi: "हर ग्रह अपने सामने के 7वें भाव को देखता है; मंगल, गुरु और शनि की विशेष दृष्टियाँ भी होती हैं।",
    },
    example: {
      en: "Jupiter's glance on your career house can protect and grow your work even if no planet sits in that house.",
      te: "మీ వృత్తి భావంలో ఏ గ్రహం లేకపోయినా, గురువు దృష్టి పడితే ఉద్యోగంలో మంచి రక్షణ, ఎదుగుదల ఉంటాయి.",
      hi: "करियर भाव में कोई ग्रह न होने पर भी गुरु की दृष्टि काम को सुरक्षा और विस्तार देती है।",
    },
  },
  {
    id: "rahu_ketu",
    category: "planets",
    title: { en: "Rahu & Ketu (Lunar Nodes)", te: "రాహువు & కేతువు", hi: "राहु और केतु" },
    alias: "nodes shadow planets",
    meaning: {
      en: "Two opposite points where the Moon's path crosses the Sun's. Rahu pulls you toward ambition, novelty, and hunger; Ketu pulls toward detachment, intuition, and past mastery.",
      te: "సూర్య-చంద్ర మార్గాలు కలిసే బిందువులు. రాహువు కొత్త కోరికలు, ఆశయాలను పెంచితే; కేతువు లోతైన అవగాహన, వైరాగ్యాన్ని ఇస్తాడు.",
      hi: "सूर्य और चंद्र के पथ के कटान बिंदु। राहु महत्वाकांक्षा और नए प्रयोग की ओर खींचता है, जबकि केतु अंतर्ज्ञान और अनासक्ति देता है।",
    },
    example: {
      en: "Rahu in the 10th house often pushes someone toward unconventional or high-visibility careers.",
      te: "10వ భావంలో రాహువు ఉంటే సాధారణ దారిలో కాకుండా భిన్నమైన, పెద్ద స్థాయి కెరీర్ వైపు ఆకర్షణ ఉంటుంది.",
      hi: "10वें भाव में राहु अक्सर लीक से हटकर बड़े और चर्चित करियर की ओर प्रेरित करता है।",
    },
  },

  // Timing & Muhurta
  {
    id: "muhurta",
    category: "timing",
    title: { en: "Muhurta (Auspicious Window)", te: "ముహూర్తం (శుభ సమయం)", hi: "मुहूर्त (शुभ समय)" },
    alias: "good slot timing auspicious",
    meaning: {
      en: "A chosen slice of time whose planetary quality supports the specific action you are starting—signing, buying, launching, or traveling.",
      te: "మీరు మొదలుపెట్టే పనికి (సంతకం, కొనుగోలు, ప్రయాణం, ప్రారంభం) అనుకూలంగా ఉండే శుభ సమయం.",
      hi: "किसी ख़ास काम—जैसे साइन, ख़रीदारी, शुरुआत या यात्रा—को शुरू करने के लिए सबसे अनुकूल समय खंड।",
    },
    example: {
      en: "Starting a new agreement in a clean morning window instead of Rahu Kalam gives a smoother kickoff.",
      te: "రాహుకాలం కాకుండా ఉదయం శుభ సమయంలో ఒప్పందం సంతకం చేస్తే పని సాఫీగా సాగుతుంది.",
      hi: "राहुकाल के बजाय सुबह के शुभ मुहूर्त में समझौता शुरू करने से शुरुआत सहज रहती है।",
    },
  },
  {
    id: "rahu_kalam",
    category: "timing",
    title: { en: "Rahu Kalam", te: "రాహుకాలం", hi: "राहुकाल" },
    alias: "rahu kaal avoid window",
    meaning: {
      en: "A ~90-minute daily window ruled by Rahu, shifted by weekday and local sunrise. Routine work is fine, but avoid starting brand-new commitments.",
      te: "ప్రతి రోజూ సూర్యోదయాన్ని బట్టి వచ్చే సుమారు 90 నిమిషాల సమయం. రోజువారీ పనులు చేయవచ్చు, కానీ కొత్త శుభ కార్యాలు మొదలుపెట్టకండి.",
      hi: "सूर्योदय के अनुसार रोज़ का लगभग 90 मिनट का समय। रोज़मर्रा के काम ठीक हैं, पर नई शुरुआत या बड़ा समझौता टालें।",
    },
    example: {
      en: "If you have a contract ready at 10:40 AM on a Friday, waiting until Rahu Kalam ends at 12:00 PM is simple and clean.",
      te: "శుక్రవారం ఉదయం 10:40కి ఒప్పందం సిద్ధంగా ఉంటే, 12:00కి రాహుకాలం ముగిసిన తర్వాత సంతకం చేయడం మంచిది.",
      hi: "शुक्रवार सुबह 10:40 पर समझौता तैयार हो तो 12:00 बजे राहुकाल ख़त्म होने के बाद साइन करना बेहतर है।",
    },
  },
  {
    id: "yamagandam",
    category: "timing",
    title: { en: "Yamagandam", te: "యమగండం", hi: "यमगंड" },
    alias: "yamaganda avoid",
    meaning: {
      en: "Another ~90-minute daily caution window. Best kept for wrapping up existing tasks rather than launching new ventures or long journeys.",
      te: "ప్రతి రోజూ వచ్చే మరో సుమారు 90 నిమిషాల జాగ్రత్త సమయం. పాత పనులు పూర్తి చేయడానికి బాగుంటుంది; కొత్త పనులకు వద్దు.",
      hi: "रोज़ का लगभग 90 मिनट का सावधानी वाला समय। पुराने काम निपटाने के लिए ठीक है, नई शुरुआत या लंबी यात्रा के लिए नहीं।",
    },
    example: {
      en: "Use Yamagandam for emails, admin, or editing—and save final launches for an open Muhurta slot.",
      te: "యమగండంలో మెయిల్స్, రొటీన్ పనులు పూర్తి చేసి; ముఖ్యమైన ప్రారంభాలను శుభ సమయంలో పెట్టండి.",
      hi: "यमगंड में ईमेल या रूटीन काम करें और बड़ी शुरुआत किसी शुभ स्लॉट में रखें।",
    },
  },
  {
    id: "gulika",
    category: "timing",
    title: { en: "Gulika Kalam", te: "గుళిక కాలం", hi: "गुलिक काल" },
    alias: "gulikai repeatability",
    meaning: {
      en: "A daily ~90-minute window tied to repetition: whatever starts here tends to repeat. Good for deposits or habits you want repeated; avoid for loans or disputes.",
      te: "ఈ సమయంలో మొదలుపెట్టిన పని మళ్లీ మళ్లీ జరిగే స్వభావం ఉంటుంది. పొదుపు, మంచి అలవాట్లకు ఓకే; అప్పులు, వివాదాలకు దూరంగా ఉండండి.",
      hi: "इस समय शुरू हुआ काम दोहराया जाता है। बचत या अच्छी आदत के लिए ठीक है, पर क़र्ज़ या विवाद से बचें।",
    },
    example: {
      en: "Never take a loan or pay a penalty during Gulika Kalam, as it symbolizes recurring outflows.",
      te: "గుళిక కాలంలో అప్పు తీసుకోవడం లేదా జరిమానా కట్టడం వంటివి చేయకపోవడమే మంచిది.",
      hi: "गुलिक काल में क़र्ज़ लेने या विवाद करने से बचें क्योंकि यह दोहराव का संकेत देता है।",
    },
  },
  {
    id: "abhijit",
    category: "timing",
    title: { en: "Abhijit Muhurta", te: "అభిజిత్ ముహూర్తం", hi: "अभिजीत मुहूर्त" },
    alias: "midday victory window",
    meaning: {
      en: "A ~48-minute golden window right around solar noon (local midday). Traditionally considered a universal green light for important starts.",
      te: "మధ్యాహ్నం సూర్యుడు సరిగ్గా నడినెత్తిపై ఉన్నప్పుడు వచ్చే సుమారు 48 నిమిషాల అద్భుత శుభ సమయం. ముఖ్య పనులకు సర్వశ్రేష్ఠం.",
      hi: "दोपहर के ठीक मध्य के आसपास लगभग 48 मिनट का स्वर्णिम समय। ज़्यादातर ज़रूरी कामों के लिए अत्यंत शुभ माना जाता है।",
    },
    example: {
      en: "When your whole morning is packed, locking a key call or payment inside Abhijit Muhurta is the cleanest move.",
      te: "ఉదయం అంతా బిజీగా ఉన్నా, ముఖ్యమైన కాల్ లేదా పేమెంట్‌ను అభిజిత్ ముహూర్తంలో చేయడం ఉత్తమం.",
      hi: "अगर सुबह व्यस्त रही हो, तो ज़रूरी कॉल या भुगतान अभिजीत मुहूर्त में करना सबसे बेहतर रहता है।",
    },
  },
  {
    id: "choghadiya",
    category: "timing",
    title: { en: "Choghadiya", te: "చోఘడియా", hi: "चौघड़िया" },
    alias: "amrit shubh labh char rog kaal udveg",
    meaning: {
      en: "Daylight and night each split into 8 equal slots (~90 min each). Amrit, Shubh, Labh, and Char are supportive; Rog, Kaal, and Udveg are avoided.",
      te: "పగలు, రాత్రిని 8 సమాన భాగాలుగా (~90 నిమిషాలు) విభజించే సమయ పట్టిక. అమృత్, శుభ్, లాభ్, చర్ అనుకూలం; రోగ్, కాల్, ఉద్వేగ్ వద్దు.",
      hi: "दिन और रात के 8-8 बराबर खंड (~90 मिनट)। अमृत, शुभ, लाभ और चर शुभ हैं; रोग, काल और उद्वेग टाले जाते हैं।",
    },
    example: {
      en: "Labh Choghadiya is ideal for business and money moves; Char Choghadiya is classic for travel.",
      te: "వ్యాపార, ఆర్థిక పనులకు 'లాభ్' చోఘడియా, ప్రయాణాలకు 'చర్' చోఘడియా చాలా అనుకూలం.",
      hi: "व्यापार व पैसों के काम के लिए 'लाभ' और यात्रा के लिए 'चर' चौघड़िया बहुत अच्छा माना जाता है।",
    },
  },
  {
    id: "tithi",
    category: "timing",
    title: { en: "Tithi (Lunar Day)", te: "తిథి", hi: "तिथि" },
    alias: "lunar day shukla krishna ekadashi purnima amavasya",
    meaning: {
      en: "One of 30 lunar phases based on the exact angle between Sun and Moon—15 waxing (Shukla) and 15 waning (Krishna).",
      te: "సూర్య-చంద్రుల మధ్య దూరాన్ని బట్టి మారే 30 చంద్ర దశలు—15 శుక్ల పక్షం, 15 కృష్ణ పక్షం.",
      hi: "सूर्य और चंद्र के कोण से बनने वाले 30 चंद्र दिवस—15 शुक्ल पक्ष और 15 कृष्ण पक्ष के।",
    },
    example: {
      en: "Panchami and Dashami are great for building and launches; Amavasya is better for quiet reflection than big public starts.",
      te: "పంచమి, దశమి కొత్త పనులకు బాగుంటాయి; అమావాస్య హడావుడి కంటే ప్రశాంతమైన ఆలోచనకు మంచిది.",
      hi: "पंचमी व दशमी नए कामों के लिए बढ़िया हैं; अमावस्या बड़े लॉन्च के बजाय शांति व चिंतन के लिए बेहतर है।",
    },
  },
  {
    id: "tara_bala",
    category: "timing",
    title: { en: "Tara Bala (Star Strength)", te: "తారాబలం", hi: "तारा बल" },
    alias: "star strength daily alignment",
    meaning: {
      en: "Measures how today's Nakshatra aligns with your personal birth Nakshatra on a 9-star cycle—telling you whether the day's energy flows with you.",
      te: "ఈరోజు నక్షత్రం మీ జన్మ నక్షత్రంతో ఎంత బాగా కుదురుతుందో తెలిపే 9-తారల లెక్క. రోజు మీకు అనుకూలంగా ఉందో లేదో ఇది చెబుతుంది.",
      hi: "आज का नक्षत्र आपके जन्म नक्षत्र से कितना मेल खाता है, यह 9-तारा चक्र से बताता है।",
    },
    example: {
      en: "A strong Tara Bala (Sampat, Kshema, Sadhana, Mitra) boosts negotiations, interviews, and travel.",
      te: "సంపత్, క్షేమ, సాధన, మిత్ర తారలు ఉన్న రోజున ఇంటర్వ్యూలు, చర్చలు, ప్రయాణాలు బాగా కలిసి వస్తాయి.",
      hi: "संपत, क्षेम, साधना या मित्र तारा वाले दिन इंटरव्यू, बातचीत और यात्रा में सहज सफलता मिलती है।",
    },
  },
  {
    id: "chandra_bala",
    category: "timing",
    title: { en: "Chandra Bala (Moon Strength)", te: "చంద్రబలం", hi: "चंद्र बल" },
    alias: "moon strength transit",
    meaning: {
      en: "Checks which house today's Moon sits in from your birth Moon sign. Houses 1, 3, 6, 7, 10, and 11 give clear mental flow; 8th is Chandrashtama.",
      te: "ఈరోజు చంద్రుడు మీ జన్మ రాశి నుంచి ఏ స్థానంలో ఉన్నాడో చూస్తుంది. 1, 3, 6, 7, 10, 11 స్థానాలు మంచి మనోబలాన్ని ఇస్తాయి.",
      hi: "आज का चंद्र आपकी जन्म राशि से किस भाव में है। 1, 3, 6, 7, 10, 11 भाव में मन स्पष्ट और मज़बूत रहता है।",
    },
    example: {
      en: "When both Tara Bala and Chandra Bala are strong, a calendar date earns a Peak score.",
      te: "తారాబలం, చంద్రబలం రెండూ బలంగా ఉన్న రోజులు మీ క్యాలెండర్‌లో అత్యుత్తమ రోజులుగా కనిపిస్తాయి.",
      hi: "जब तारा बल और चंद्र बल दोनों मज़बूत हों, तो वह तारीख़ आपके कैलेंडर में सर्वश्रेष्ठ बन जाती है।",
    },
  },
  {
    id: "chandrashtama",
    category: "timing",
    title: { en: "Chandrashtama", te: "చంద్రాష్టమం", hi: "चंद्राष्टम" },
    alias: "8th moon caution days",
    meaning: {
      en: "About 2.25 days every month when the transiting Moon passes through the 8th sign from your birth Moon. Energy feels edgier, so avoid high-stakes decisions.",
      te: "ప్రతి నెలా సుమారు రెండు రోజులు చంద్రుడు మీ రాశి నుంచి 8వ రాశిలో ఉండే సమయం. మనసు కాస్త అస్థిరంగా ఉంటుంది; పెద్ద నిర్ణయాలు వాయిదా వేయండి.",
      hi: "हर महीने लगभग सवा दो दिन जब चंद्र आपकी जन्म राशि से 8वें भाव में रहते हैं। बड़े फ़ैसले या बहस टालना बेहतर है।",
    },
    example: {
      en: "During Chandrashtama, sleep well, stick to routine work, and sign major papers two days later.",
      te: "చంద్రాష్టమం రోజుల్లో రొటీన్ పనులు చేసుకుని, పెద్ద సంతకాలు రెండు రోజుల తర్వాత చేయడం తెలివైన పని.",
      hi: "चंद्राष्टम में नियमित काम करें और बड़े कागज़ात पर दो दिन बाद हस्ताक्षर करें।",
    },
  },

  // Life Cycles
  {
    id: "mahadasha",
    category: "cycles",
    title: { en: "Mahadasha (Major Life Chapter)", te: "మహాదశ (ప్రధాన దశ)", hi: "महादशा (बड़ा जीवन अध्याय)" },
    alias: "vimshottari dasha major period",
    meaning: {
      en: "A multi-year chapter (6 to 20 years) ruled by one planet in the 120-year Vimshottari cycle. It sets the main theme, opportunities, and lessons of that era.",
      te: "6 నుంచి 20 ఏళ్ల పాటు ఒక ప్రధాన గ్రహం నడిపించే పెద్ద జీవిత అధ్యాయం. ఆ కాలానికి ప్రధాన దిశ, అవకాశాలు దీనివల్లే ఏర్పడతాయి.",
      hi: "6 से 20 साल का बड़ा जीवन अध्याय जिसे एक ग्रह चलाता है। उस पूरे दौर की मुख्य दिशा और अवसर यही तय करती है।",
    },
    example: {
      en: "A Jupiter Mahadasha (16 years) emphasizes growth, teaching, and expansion; a Saturn Mahadasha (19 years) builds lasting structure.",
      te: "గురు మహాదశ (16 ఏళ్లు) ఎదుగుదల, జ్ఞానాన్ని ఇస్తే; శని మహాదశ (19 ఏళ్లు) స్థిరమైన పునాదిని నిర్మిస్తుంది.",
      hi: "गुरु महादशा (16 साल) विस्तार और सीखने पर केंद्रित होती है; शनि महादशा (19 साल) टिकाऊ नींव बनाती है।",
    },
  },
  {
    id: "antardasha",
    category: "cycles",
    title: { en: "Antardasha (Sub-Chapter)", te: "అంతర్దశ (ఉప దశ)", hi: "अंतर्दशा (उप-अध्याय)" },
    alias: "bhukti sub period",
    meaning: {
      en: "A shorter sub-period (a few months to ~3 years) inside your Mahadasha that handles the day-to-day focus and triggers specific events.",
      te: "మహాదశ లోపల కొన్ని నెలల నుంచి మూడేళ్ల వరకు నడిచే ఉప-కాలం. ప్రస్తుతం ఏ అంశం కీలకంగా ఉందో ఇదే సూచిస్తుంది.",
      hi: "महादशा के भीतर कुछ महीनों से ~3 साल तक चलने वाला उप-दौर, जो वर्तमान घटनाओं और फ़ोकस को सक्रिय करता है।",
    },
    example: {
      en: "Think of Mahadasha as the season (winter) and Antardasha as this month's actual weather.",
      te: "మహాదశను ఒక ఋతువు అనుకుంటే, అంతర్దశ ఈ నెల వాతావరణం లాంటిది.",
      hi: "महादशा को मौसम समझें और अंतर्दशा को इस महीने का असल तापमान।",
    },
  },
  {
    id: "sade_sati",
    category: "cycles",
    title: { en: "Sade Sati (Shani's Long Test)", te: "ఏలినాటి శని", hi: "साढ़ेसाती (शनि की परीक्षा)" },
    alias: "shani saturn 7.5 years rising peak setting",
    meaning: {
      en: "A 7.5-year period every ~29.5 years when Saturn transits the 12th, 1st, and 2nd signs around your Moon (Rising, Peak, Setting). It strips away shortcuts and rewards real discipline.",
      te: "ప్రతి ~29.5 ఏళ్లకు ఒకసారి శని మీ రాశికి 12, 1, 2 స్థానాల మీదుగా వెళ్లే 7.5 ఏళ్ల కాలం. అడ్డదారులను తొలగించి, నిజమైన క్రమశిక్షణకు గొప్ప ఫలితం ఇస్తుంది.",
      hi: "लगभग हर 29.5 साल में शनि आपकी चंद्र राशि से 12वें, 1ले और 2रे भाव से 7.5 साल गुज़रते हैं। यह शॉर्टकट हटाकर सच्ची मेहनत को निखारता है।",
    },
    example: {
      en: "Many people build their most durable career, home, or maturity during Sade Sati when they stay patient and steady.",
      te: "ఓపిక, నిలకడతో పనిచేసిన చాలామందికి జీవితంలో అత్యంత స్థిరమైన ఎదుగుదల ఏలినాటి శని కాలంలోనే పునాది పడుతుంది.",
      hi: "धैर्य और अनुशासन रखने वाले बहुत से लोग अपने जीवन की सबसे मज़बूत नींव साढ़ेसाती में ही बनाते हैं।",
    },
  },
  {
    id: "gochara",
    category: "cycles",
    title: { en: "Gochara (Live Transit)", te: "గోచారం (గ్రహ సంచారం)", hi: "गोचर (वर्तमान ग्रह चाल)" },
    alias: "transit current planets",
    meaning: {
      en: "Where planets are moving in the sky right now compared to your birth chart. Slow planets (Saturn, Jupiter, Rahu) shape the year; the Moon shapes the day.",
      te: "ప్రస్తుతం ఆకాశంలో గ్రహాలు ఎక్కడ తిరుగుతున్నాయో మీ జాతకంతో పోల్చి చూడటం. శని, గురువు ఏడాదిని; చంద్రుడు రోజును ప్రభావితం చేస్తారు.",
      hi: "आज आकाश में ग्रह आपकी जन्म कुंडली के किस भाव से गुज़र रहे हैं। शनि-गुरु साल की दिशा और चंद्र दिन का माहौल तय करते हैं।",
    },
    example: {
      en: "Jupiter transiting a supportive house from your Moon often brings a noticeable 12-month lift in ease and doors opening.",
      te: "గురు బలం ఉన్న ఏడాదిలో ప్రయత్నాలు తక్కువ శ్రమతోనే త్వరగా ఫలించే అవకాశం పెరుగుతుంది.",
      hi: "गुरु का शुभ गोचर पूरे साल अवसरों और सहज प्रगति को बढ़ावा देता है।",
    },
  },

  // Bond & Matching
  {
    id: "koota",
    category: "bond",
    title: { en: "Ashtakoota (36-Point Match)", te: "అష్టకూట (36 గుణాల పొంతన)", hi: "अष्टकूट (36 गुण मिलान)" },
    alias: "guna milan compatibility score yoni gana nadi bhakoot",
    meaning: {
      en: "The classic 8-part, 36-point compatibility check between two Moon signs and birth stars—covering temperament (Gana), chemistry (Yoni), friendship (Maitri), flow (Bhakoot), and vitality (Nadi).",
      te: "ఇద్దరి రాశులు, నక్షత్రాల మధ్య 8 విభాగాల్లో 36 పాయింట్లకు చేసే పొంతన పరిశీలన—స్వభావం, స్నేహం, అనుబంధం, ఆరోగ్యం ఇందులో చూస్తారు.",
      hi: "दो कुंडलियों के बीच 8 भागों में 36 अंकों का मिलान—स्वभाव (गण), आकर्षण (योनि), मैत्री, भकूट और नाड़ी।",
    },
    example: {
      en: "A score of 18+ is workable and 24+ is strong, but checking both charts' 7th house and Venus matters just as much as the raw number.",
      te: "18+ సాధారణ పొంతన, 24+ మంచి పొంతన; అయితే కేవలం పాయింట్లే కాకుండా ఇద్దరి 7వ భావం, శుక్ర బలం కూడా చూడాలి.",
      hi: "18+ स्वीकार्य और 24+ अच्छा स्कोर है, लेकिन अकेले अंकों के साथ दोनों का 7वाँ भाव और शुक्र भी देखना ज़रूरी है।",
    },
  },
  {
    id: "kuja_dosha",
    category: "bond",
    title: { en: "Kuja / Mangal Dosha", te: "కుజ దోషం", hi: "मंगल दोष" },
    alias: "manglik mars marriage",
    meaning: {
      en: "High Mars intensity in relationship houses (1, 2, 4, 7, 8, or 12). It is widely over-feared—it cancels naturally in many charts and balances easily when matched thoughtfully.",
      te: "1, 2, 4, 7, 8, 12 స్థానాల్లో కుజుడు ఉన్నప్పుడు కనిపించే తీవ్రత. దీనికి భయపడాల్సిన అవసరం లేదు—చాలా జాతకాల్లో ఇది సహజంగానే పరిహారం అవుతుంది.",
      hi: "1, 2, 4, 7, 8 या 12वें भाव में मंगल की तीव्र ऊर्जा। इसे लेकर अनावश्यक डर रहता है—अधिकांश कुंडलियों में इसका स्वतः संतुलन या परिहार हो जाता है।",
    },
    example: {
      en: "When both partners have matching Mars energy—or Jupiter aspects the 7th house—Kuja Dosha stops being an obstacle.",
      te: "ఇద్దరి జాతకాల్లో కుజ బలం సరిపోయినా, లేదా 7వ భావంపై గురు దృష్టి ఉన్నా కుజ దోషం అడ్డంకి కాదు.",
      hi: "दोनों की कुंडली में मंगल संतुलित हो या 7वें भाव पर गुरु की दृष्टि हो, तो मंगल दोष बाधा नहीं बनता।",
    },
  },
  {
    id: "nadi_bhakoot",
    category: "bond",
    title: { en: "Nadi & Bhakoot", te: "నాడి & భకూట", hi: "नाड़ी और भकूट" },
    alias: "nadi 8 points bhakoot 7 points",
    meaning: {
      en: "The two highest-weighted compatibility checks (8 and 7 points). Nadi reflects constitutional balance and family vitality; Bhakoot reflects emotional and financial rhythm together.",
      te: "పొంతనలో అత్యధిక పాయింట్లు (8, 7) ఉన్న రెండు అంశాలు. నాడి శారీరక-వంశ సమతుల్యతను, భకూట భావోద్వేగ-ఆర్థిక లయను సూచిస్తాయి.",
      hi: "गुण मिलान के दो सबसे बड़े स्तंभ (8 और 7 अंक)। नाड़ी स्वास्थ्य व संतुलन और भकूट भावनात्मक व आर्थिक तालमेल दिखाता है।",
    },
    example: {
      en: "Even when Nadi or Bhakoot scores 0 on paper, friendly Moon sign lords often provide a valid classical cancellation.",
      te: "నాడి లేదా భకూట 0 వచ్చినా, ఇద్దరి రాశ్యధిపతులు మిత్రులైతే శాస్త్రపరంగా దోషం తొలగిపోతుంది.",
      hi: "नाड़ी या भकूट 0 होने पर भी यदि दोनों के राशि स्वामी मित्र हों, तो शास्त्रानुसार इसका परिहार हो जाता है।",
    },
  },
];

export function CentralGlossarySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { locale } = useLocale();
  const lang: Lang = locale === "te" || locale === "hi" ? locale : "en";
  const ui = UI[lang];

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryId>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GLOSSARY_TERMS.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (!q) return true;
      const haystack = [
        item.title.en,
        item.title.te,
        item.title.hi,
        item.alias ?? "",
        item.meaning[lang],
        item.meaning.en,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [query, category, lang]);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      size="tall"
      testId="central-glossary-sheet"
      labelledBy="central-glossary-title"
      lang={lang}
    >
      <SheetHeader
        id="central-glossary-title"
        eyebrow={ui.eyebrow}
        title={ui.title}
        className="mb-3"
        action={
          <button
            type="button"
            onClick={onClose}
            aria-label={ui.close}
            className="flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary ring-1 ring-line transition-colors hover:bg-sunken hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        }
      />

      {/* Instant search (16px text-base prevents iOS/Android auto-zoom) */}
      <div className="relative mb-3">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-tertiary"
          aria-hidden
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={ui.searchPlaceholder}
          aria-label={ui.searchPlaceholder}
          data-testid="glossary-search-input"
          className="min-h-11 w-full rounded-2xl border border-line bg-canvas pl-10 pr-10 text-base text-ink placeholder:text-ink-tertiary focus:border-gold-accent focus:outline-none"
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label={ui.clearSearch}
            className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-ink-tertiary hover:bg-sunken hover:text-ink"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        ) : null}
      </div>

      {/* Category filter pills */}
      <div
        role="tablist"
        aria-label={ui.title}
        className="mb-3 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar"
      >
        {CATEGORIES.map((cat) => {
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setCategory(cat.id)}
              className={cn(
                "min-h-9 shrink-0 rounded-full px-3.5 text-xs font-semibold transition-colors",
                active
                  ? "bg-gold-wash text-gold-text ring-1 ring-gold-accent/40"
                  : "bg-sunken/70 text-ink-secondary hover:text-ink",
              )}
            >
              {cat.label[lang]}
            </button>
          );
        })}
      </div>

      <p className="t-meta mb-2.5">{ui.count(filtered.length)}</p>

      {/* Results list */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-line bg-sunken/50 px-4 py-8 text-center">
          <BookOpen className="mx-auto mb-2 h-6 w-6 text-ink-tertiary" aria-hidden />
          <p className="text-sm font-semibold text-ink">{ui.emptyTitle}</p>
          <p className="mt-1 text-xs text-ink-secondary">{ui.emptyBody}</p>
        </div>
      ) : (
        <ul className="space-y-2.5 pb-4" data-testid="glossary-term-list">
          {filtered.map((item) => (
            <li
              key={item.id}
              className="rounded-2xl border border-line bg-canvas/70 p-3.5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-serif text-base font-medium text-ink">
                  {item.title[lang]}
                </h3>
                {lang !== "en" ? (
                  <span className="t-meta">{item.title.en}</span>
                ) : null}
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                {item.meaning[lang]}
              </p>
              <p className="mt-2 rounded-xl bg-paper px-3 py-2 text-xs leading-relaxed text-ink ring-1 ring-line/60">
                <span className="font-semibold text-gold-text">{ui.exampleLabel}: </span>
                {item.example[lang]}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
