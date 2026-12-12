/**
 * V2 Vedic Remedy tables (Parashari tradition): weekday, deity, mantra, daana, colour, metal, stone, seva, micro-act
 * for the nine grahas in EN / TE / HI. Plain everyday wording; mantras are the short beeja-free name mantras that are
 * safe for anyone. Stones, metals and colours are STRENGTHENING remedies: remedy_engine.ts only offers them when the
 * strict gate (strengthenEligible) passes. Daana, seva, mantra and micro-acts are PACIFYING/neutral and always safe.
 */
import type { P } from "./vedic_core.ts";
export type Loc = "en" | "te" | "hi";
export type Tri = Record<Loc, string>;
export type RemedyCategory = "mantra" | "daana" | "seva" | "colour" | "stone" | "micro";
export type PlanetRemedies = { weekday: Tri; deity: Tri; mantra: Tri; daana: Tri; seva: Tri; colour: Tri; metal: Tri; stone: Tri | null; micro: Tri };
const t = (en: string, te: string, hi: string): Tri => ({ en, te, hi });
export const REMEDY_TABLE: Record<P, PlanetRemedies> = {
  Sun: {
    weekday: t("Sunday", "ఆదివారం", "रविवार"), deity: t("Surya", "సూర్య భగవానుడు", "सूर्य देव"),
    mantra: t("Say 'Om Suryaya Namah' 11 times at sunrise.", "సూర్యోదయం వేళ 'ఓం సూర్యాయ నమః' 11 సార్లు చెప్పండి.", "सूर्योदय पर 11 बार 'ॐ सूर्याय नमः' बोलें।"),
    daana: t("On Sundays, give wheat or jaggery to someone in need.", "ఆదివారం గోధుమలు గానీ బెల్లం గానీ అవసరం ఉన్నవాళ్లకు ఇవ్వండి.", "रविवार को गेहूं या गुड़ किसी ज़रूरतमंद को दें।"),
    seva: t("Spend real time with your father or an elder, and ask for their view.", "మీ నాన్నగారితో గానీ పెద్దవాళ్లతో గానీ కొంచెం సమయం గడిపి, వాళ్ల మాట అడగండి.", "पिता या किसी बुज़ुर्ग के साथ समय बिताएं और उनकी राय लें।"),
    colour: t("Wear a touch of saffron or copper-red on Sundays.", "ఆదివారం కొంచెం కాషాయం గానీ ఎరుపు గానీ వేసుకోండి.", "रविवार को केसरिया या तांबे जैसा लाल रंग पहनें।"),
    metal: t("copper", "రాగి", "तांबा"), stone: t("ruby", "కెంపు", "माणिक"),
    micro: t("Offer a little water to the morning sun before you pick up your phone.", "ఫోన్ చేతిలోకి తీసుకునే ముందు ఉదయం సూర్యుడికి కొంచెం నీళ్లు అర్పించండి.", "फ़ोन उठाने से पहले सुबह सूर्य को थोड़ा जल अर्पित करें।"),
  },
  Moon: {
    weekday: t("Monday", "సోమవారం", "सोमवार"), deity: t("Parvati and Shiva", "పార్వతీ పరమేశ్వరులు", "माँ पार्वती और शिव"),
    mantra: t("Say 'Om Chandraya Namah' 11 times on Monday evenings.", "సోమవారం సాయంత్రం 'ఓం చంద్రాయ నమః' 11 సార్లు చెప్పండి.", "सोमवार शाम 11 बार 'ॐ चन्द्राय नमः' बोलें।"),
    daana: t("On Mondays, give rice or milk to someone who needs it.", "సోమవారం బియ్యం గానీ పాలు గానీ అవసరం ఉన్నవాళ్లకు ఇవ్వండి.", "सोमवार को चावल या दूध किसी ज़रूरतमंद को दें।"),
    seva: t("Call or sit with your mother or an elderly woman this week.", "ఈ వారం మీ అమ్మగారికి గానీ ఒక పెద్దావిడకు గానీ ఫోన్ చేయండి, లేదా దగ్గర కూర్చోండి.", "इस हफ़्ते माँ या किसी बुज़ुर्ग महिला के पास बैठें या फ़ोन करें।"),
    colour: t("Wear white or soft cream on Mondays.", "సోమవారం తెలుపు గానీ లేత రంగు గానీ వేసుకోండి.", "सोमवार को सफ़ेद या हल्का क्रीम रंग पहनें।"),
    metal: t("silver", "వెండి", "चांदी"), stone: t("pearl", "ముత్యం", "मोती"),
    micro: t("Drink one glass of water slowly and take three calm breaths.", "ఒక గ్లాసు నీళ్లు నెమ్మదిగా తాగి, మూడు సార్లు ప్రశాంతంగా ఊపిరి తీసుకోండి.", "एक गिलास पानी धीरे पिएं और तीन शांत साँसें लें।"),
  },
  Mars: {
    weekday: t("Tuesday", "మంగళవారం", "मंगलवार"), deity: t("Hanuman and Subrahmanya", "హనుమంతుడు, సుబ్రహ్మణ్య స్వామి", "हनुमान जी"),
    mantra: t("Read the Hanuman Chalisa once on Tuesdays.", "మంగళవారం ఒకసారి హనుమాన్ చాలీసా చదవండి.", "मंगलवार को एक बार हनुमान चालीसा पढ़ें।"),
    daana: t("On Tuesdays, give red lentils to someone in need.", "మంగళవారం ఎర్ర కందిపప్పు అవసరం ఉన్నవాళ్లకు ఇవ్వండి.", "मंगलवार को मसूर दाल किसी ज़रूरतमंद को दें।"),
    seva: t("Help a brother, sister or teammate with something physical.", "తమ్ముడికో అక్కకో తోటి పనివాళ్లకో ఒక చేతి సాయం చేయండి.", "भाई-बहन या साथी की किसी काम में हाथ से मदद करें।"),
    colour: t("Wear a touch of red on Tuesdays.", "మంగళవారం కొంచెం ఎరుపు వేసుకోండి.", "मंगलवार को थोड़ा लाल रंग पहनें।"),
    metal: t("copper", "రాగి", "तांबा"), stone: t("red coral", "పగడం", "मूंगा"),
    micro: t("Walk briskly for ten minutes before you react to anything heated.", "ఏదైనా కోపం వచ్చే విషయానికి స్పందించే ముందు పది నిమిషాలు వేగంగా నడవండి.", "किसी गरम बात पर जवाब देने से पहले दस मिनट तेज़ चलें।"),
  },
  Mercury: {
    weekday: t("Wednesday", "బుధవారం", "बुधवार"), deity: t("Vishnu", "శ్రీ మహావిష్ణువు", "भगवान विष्णु"),
    mantra: t("Say 'Om Budhaya Namah' 11 times on Wednesdays.", "బుధవారం 'ఓం బుధాయ నమః' 11 సార్లు చెప్పండి.", "बुधवार को 11 बार 'ॐ बुधाय नमः' बोलें।"),
    daana: t("On Wednesdays, give green gram or a notebook to a student.", "బుధవారం పెసలు గానీ ఒక పుస్తకం గానీ ఒక విద్యార్థికి ఇవ్వండి.", "बुधवार को मूंग या एक कॉपी किसी विद्यार्थी को दें।"),
    seva: t("Teach a child or a junior one small thing you know well.", "మీకు బాగా తెలిసిన ఒక చిన్న విషయం ఒక పిల్లాడికి గానీ మీకంటే చిన్నవాళ్లకు గానీ నేర్పండి.", "किसी बच्चे या जूनियर को अपनी जानी हुई एक छोटी बात सिखाएं।"),
    colour: t("Wear green on Wednesdays.", "బుధవారం ఆకుపచ్చ వేసుకోండి.", "बुधवार को हरा रंग पहनें।"),
    metal: t("bronze", "కంచు", "कांसा"), stone: t("emerald", "పచ్చ", "पन्ना"),
    micro: t("Write tomorrow's three tasks before you sleep.", "పడుకునే ముందు రేపటి మూడు పనులు రాసుకోండి.", "सोने से पहले कल के तीन काम लिख लें।"),
  },
  Jupiter: {
    weekday: t("Thursday", "గురువారం", "गुरुवार"), deity: t("Dakshinamurthy", "దక్షిణామూర్తి", "दक्षिणामूर्ति / गुरु"),
    mantra: t("Say 'Om Gurave Namah' 11 times on Thursdays.", "గురువారం 'ఓం గురవే నమః' 11 సార్లు చెప్పండి.", "गुरुवार को 11 बार 'ॐ गुरवे नमः' बोलें।"),
    daana: t("On Thursdays, give chana dal, turmeric or books to students or a temple.", "గురువారం శనగపప్పు, పసుపు గానీ పుస్తకాలు గానీ విద్యార్థులకు లేదా గుడికి ఇవ్వండి.", "गुरुवार को चने की दाल, हल्दी या किताबें विद्यार्थियों या मंदिर को दें।"),
    seva: t("Thank a teacher or mentor in person this month.", "ఈ నెల ఒక గురువుకు గానీ మీకు దారి చూపినవాళ్లకు గానీ నేరుగా కృతజ్ఞత చెప్పండి.", "इस महीने किसी शिक्षक या मार्गदर्शक का खुद जाकर धन्यवाद करें।"),
    colour: t("Wear yellow on Thursdays.", "గురువారం పసుపు రంగు వేసుకోండి.", "गुरुवार को पीला रंग पहनें।"),
    metal: t("gold", "బంగారం", "सोना"), stone: t("yellow sapphire", "పుష్యరాగం", "पुखराज"),
    micro: t("Read ten minutes of something wise before the day starts.", "రోజు మొదలయ్యే ముందు పది నిమిషాలు మంచి విషయం ఏదైనా చదవండి.", "दिन शुरू होने से पहले दस मिनट कुछ ज्ञान की बात पढ़ें।"),
  },
  Venus: {
    weekday: t("Friday", "శుక్రవారం", "शुक्रवार"), deity: t("Lakshmi", "శ్రీ లక్ష్మీదేవి", "माँ लक्ष्मी"),
    mantra: t("Say 'Om Shukraya Namah' 11 times on Fridays.", "శుక్రవారం 'ఓం శుక్రాయ నమః' 11 సార్లు చెప్పండి.", "शुक्रवार को 11 बार 'ॐ शुक्राय नमः' बोलें।"),
    daana: t("On Fridays, give rice, curd or a sweet to a woman in need.", "శుక్రవారం బియ్యం, పెరుగు గానీ ఒక మిఠాయి గానీ అవసరం ఉన్న ఆడవాళ్లకు ఇవ్వండి.", "शुक्रवार को चावल, दही या मिठाई किसी ज़रूरतमंद महिला को दें।"),
    seva: t("Do one kind, unasked thing for your partner or a woman at home.", "మీ జీవిత భాగస్వామికి గానీ ఇంట్లో ఆడవాళ్లకు గానీ అడగకుండానే ఒక మంచి పని చేయండి.", "जीवनसाथी या घर की किसी महिला के लिए बिना कहे एक अच्छा काम करें।"),
    colour: t("Wear white or soft pastel on Fridays.", "శుక్రవారం తెలుపు గానీ లేత రంగులు గానీ వేసుకోండి.", "शुक्रवार को सफ़ेद या हल्के रंग पहनें।"),
    metal: t("silver", "వెండి", "चांदी"), stone: t("diamond or white sapphire", "వజ్రం లేదా తెల్ల పుష్యరాగం", "हीरा या सफ़ेद पुखराज"),
    micro: t("Tidy and brighten one small corner of your space.", "మీ చుట్టూ ఒక చిన్న మూలను శుభ్రం చేసి అందంగా పెట్టండి.", "अपनी जगह का एक छोटा कोना साफ़ करके सजाएं।"),
  },
  Saturn: {
    weekday: t("Saturday", "శనివారం", "शनिवार"), deity: t("Hanuman and Shani", "హనుమంతుడు, శనీశ్వరుడు", "हनुमान जी और शनि देव"),
    mantra: t("Say 'Om Shanaischaraya Namah' 11 times on Saturdays.", "శనివారం 'ఓం శనైశ్చరాయ నమః' 11 సార్లు చెప్పండి.", "शनिवार को 11 बार 'ॐ शनैश्चराय नमः' बोलें।"),
    daana: t("On Saturdays, give sesame, oil or a blanket to a worker or an elderly person.", "శనివారం నువ్వులు, నూనె గానీ ఒక దుప్పటి గానీ కష్టజీవికి లేదా పెద్దవాళ్లకు ఇవ్వండి.", "शनिवार को तिल, तेल या कंबल किसी मज़दूर या बुज़ुर्ग को दें।"),
    seva: t("Help a cleaner, driver or labourer with something real, without being asked.", "అడగకుండానే ఒక పనిమనిషికి గానీ వాహనం నడిపేవాళ్లకు గానీ కష్టజీవికి గానీ నిజమైన సాయం చేయండి.", "बिना कहे किसी सफ़ाईकर्मी, ड्राइवर या मज़दूर की सच्ची मदद करें।"),
    colour: t("Wear dark blue or black on Saturdays.", "శనివారం ముదురు నీలం గానీ నలుపు గానీ వేసుకోండి.", "शनिवार को गहरा नीला या काला पहनें।"),
    metal: t("iron", "ఇనుము", "लोहा"), stone: t("blue sapphire", "నీలం", "नीलम"),
    micro: t("Finish one pending chore you keep postponing.", "వాయిదా వేస్తున్న ఒక చిన్న పని ఈరోజే పూర్తి చేయండి.", "टलता आ रहा एक काम आज पूरा करें।"),
  },
  Rahu: {
    weekday: t("Saturday", "శనివారం", "शनिवार"), deity: t("Durga", "దుర్గమ్మ", "माँ दुर्गा"),
    mantra: t("Say 'Om Rahave Namah' 11 times on Saturday evenings.", "శనివారం సాయంత్రం 'ఓం రాహవే నమః' 11 సార్లు చెప్పండి.", "शनिवार शाम 11 बार 'ॐ राहवे नमः' बोलें।"),
    daana: t("Give black gram or a blanket to a sweeper or someone on the street.", "మినుములు గానీ ఒక దుప్పటి గానీ వీధిలో ఉండేవాళ్లకు ఇవ్వండి.", "उड़द या कंबल किसी सफ़ाईकर्मी या ज़रूरतमंद को दें।"),
    seva: t("Clean up one shared space nobody else will.", "ఎవరూ పట్టించుకోని ఒక ఉమ్మడి చోటును శుభ్రం చేయండి.", "कोई साझा जगह साफ़ करें जिसे कोई और नहीं करता।"),
    colour: t("", "", ""), metal: t("", "", ""), stone: null,
    micro: t("Keep the first and last ten minutes of the day free of your phone.", "రోజు మొదటి పది నిమిషాలు, చివరి పది నిమిషాలు ఫోన్ లేకుండా ఉండండి.", "दिन के पहले और आख़िरी दस मिनट फ़ोन से दूर रहें।"),
  },
  Ketu: {
    weekday: t("Tuesday", "మంగళవారం", "मंगलवार"), deity: t("Ganesha", "వినాయకుడు", "गणेश जी"),
    mantra: t("Say 'Om Gam Ganapataye Namah' 11 times before you start work.", "పని మొదలుపెట్టే ముందు 'ఓం గం గణపతయే నమః' 11 సార్లు చెప్పండి.", "काम शुरू करने से पहले 11 बार 'ॐ गं गणपतये नमः' बोलें।"),
    daana: t("Feed a street dog or give a blanket to someone in need.", "ఒక వీధి కుక్కకు అన్నం పెట్టండి, లేదా ఒకరికి దుప్పటి ఇవ్వండి.", "किसी गली के कुत्ते को खाना दें या किसी को कंबल दें।"),
    seva: t("Sit quietly with someone who is unwell or alone.", "ఒంట్లో బాగాలేని వాళ్లతో గానీ ఒంటరిగా ఉన్నవాళ్లతో గానీ కాసేపు కూర్చోండి.", "किसी बीमार या अकेले व्यक्ति के पास कुछ देर बैठें।"),
    colour: t("", "", ""), metal: t("", "", ""), stone: null,
    micro: t("Take five minutes of silent breathing before a big decision.", "పెద్ద నిర్ణయం ముందు ఐదు నిమిషాలు మౌనంగా ఊపిరి గమనించండి.", "बड़े फ़ैसले से पहले पाँच मिनट चुपचाप साँस पर ध्यान दें।"),
  },
};
export const WHY: Record<"strengthen" | "pacify" | "phase" | "transit" | "daily", Tri> = {
  strengthen: t("This lifts a helpful force in your chart that sits weak.", "మీ జాతకంలో మీకు సాయం చేసే, కానీ బలహీనంగా ఉన్న శక్తిని ఇది పెంచుతుంది.", "यह आपकी कुंडली की मददगार पर कमज़ोर शक्ति को बल देता है।"),
  pacify: t("This calms a force that pinches you, without feeding it.", "మిమ్మల్ని ఇబ్బంది పెట్టే శక్తిని, దానికి బలం ఇవ్వకుండా, శాంతింపజేస్తుంది.", "यह चुभने वाली शक्ति को बल दिए बिना शांत करता है।"),
  phase: t("This matches the force running your life right now.", "ఇప్పుడు మీ జీవితాన్ని నడిపిస్తున్న శక్తికి ఇది సరిపోతుంది.", "यह अभी आपके जीवन को चला रही शक्ति से मेल खाता है।"),
  transit: t("This eases the slow pressure of the current sky.", "ఇప్పటి ఆకాశం పెట్టే నెమ్మదైన ఒత్తిడిని ఇది తగ్గిస్తుంది.", "यह अभी के आकाश के धीमे दबाव को हल्का करता है।"),
  daily: t("One small act, every day, for the force running this stretch.", "ఈ సమయాన్ని నడిపించే శక్తి కోసం రోజూ ఒక చిన్న పని.", "इस दौर को चलाने वाली शक्ति के लिए रोज़ एक छोटा काम।"),
};
export const NO_STONE: Tri = t("No gemstone is needed or safe for your chart. The free remedies above do the work.", "మీ జాతకానికి రత్నం అవసరం లేదు, సురక్షితం కూడా కాదు. పైన ఉన్న ఉచిత పరిహారాలే చాలు.", "आपकी कुंडली के लिए कोई रत्न ज़रूरी या सुरक्षित नहीं है। ऊपर के मुफ़्त उपाय ही काफ़ी हैं।");
export const NO_STONE_TIME: Tri = t("Gemstones need an exact birth time, so none is suggested. The free remedies above are safe for everyone.", "రత్నానికి ఖచ్చితమైన పుట్టిన టైమ్ కావాలి, అందుకే సూచించలేదు. పైన ఉన్న ఉచిత పరిహారాలు అందరికీ సురక్షితం.", "रत्न के लिए जन्म का सही समय चाहिए, इसलिए नहीं सुझाया। ऊपर के मुफ़्त उपाय सबके लिए सुरक्षित हैं।");
export const STONE_LINE = (stone: Tri, metal: Tri, day: Tri): Tri => t(
  "A " + stone.en + " in " + metal.en + " can help, worn first on a " + day.en + ". Check with a trusted astrologer before buying.",
  metal.te + "లో " + stone.te + " పెట్టుకుంటే బలం వస్తుంది, మొదటిసారి " + day.te + " ధరించండి. కొనే ముందు నమ్మకమైన జ్యోతిష్యులను అడగండి.",
  stone.hi + " " + metal.hi + " में पहनना मदद कर सकता है, पहली बार " + day.hi + " को। ख़रीदने से पहले भरोसेमंद ज्योतिषी से पूछें।");
