/**
 * Plain-language forecast. Every sentence the user reads names only planets, stars and rasis.
 * Dates, actions and precautions are computed here; the "why" line stays behind a tap.
 */
import { DateTime } from "luxon";
import { scoreDay } from "./calendar.ts";
import { windows } from "./classical.ts";
import { starTraits } from "./koota.ts";
import { nakMeaning } from "./meanings.ts";
import { quickDayFacts } from "./panchanga.ts";
import { type RemedyItem, selectRemedies } from "./remedy_engine.ts";
import { NAK_EN, nth, SIGN_EN, type Chart, type P, type Seg, stayAt } from "./vedic_core.ts";

export type Loc = "en" | "te" | "hi";
export type Tri = { en: string; te: string; hi: string };
export type Strength = "strong" | "likely" | "watch" | "avoid";
export type Cell = "strong" | "good" | "mixed" | "careful";
export type AreaId = "money" | "career" | "relationship" | "children" | "health";
const AREAS: AreaId[] = ["money", "career", "relationship", "children", "health"];
const HOUSES: Record<AreaId, number[]> = { money: [2, 11], career: [10, 6], relationship: [7], children: [5], health: [1, 6] };

const t = (en: string, te: string, hi: string): Tri => ({ en, te, hi });
const PLANET: Record<P, Tri> = {
  Sun: t("Surya", "సూర్యుడు", "सूर्य"), Moon: t("Chandra", "చంద్రుడు", "चंद्र"),
  Mars: t("Kuja", "కుజుడు", "मंगल"), Mercury: t("Budha", "బుధుడు", "बुध"),
  Jupiter: t("Guru", "గురువు", "गुरु"), Venus: t("Shukra", "శుక్రుడు", "शुक्र"),
  Saturn: t("Shani", "శని", "शनि"), Rahu: t("Rahu", "రాహు", "राहु"), Ketu: t("Ketu", "కేతు", "केतु"),
};
const SIGN: Record<Loc, string[]> = {
  en: ["Mesha", "Vrishabha", "Mithuna", "Karka", "Simha", "Kanya", "Tula", "Vrishchika", "Dhanu", "Makara", "Kumbha", "Meena"],
  te: ["మేషం", "వృషభం", "మిథునం", "కర్కాటకం", "సింహం", "కన్య", "తుల", "వృశ్చికం", "ధనుస్సు", "మకరం", "కుంభం", "మీనం"],
  hi: ["मेष", "वृषभ", "मिथुन", "कर्क", "सिंह", "कन्या", "तुला", "वृश्चिक", "धनु", "मकर", "कुंभ", "मीन"],
};
const NAK: Record<Loc, string[]> = {
  en: [...NAK_EN],
  te: ["అశ్విని", "భరణి", "కృత్తిక", "రోహిణి", "మృగశిర", "ఆరుద్ర", "పునర్వసు", "పుష్యమి", "ఆశ్లేష", "మఖ", "పుబ్బ", "ఉత్తర", "హస్త", "చిత్త", "స్వాతి", "విశాఖ", "అనూరాధ", "జ్యేష్ఠ", "మూల", "పూర్వాషాఢ", "ఉత్తరాషాఢ", "శ్రవణం", "ధనిష్ఠ", "శతభిషం", "పూర్వాభాద్ర", "ఉత్తరాభాద్ర", "రేవతి"],
  hi: ["अश्विनी", "भरणी", "कृत्तिका", "रोहिणी", "मृगशिरा", "आर्द्रा", "पुनर्वसु", "पुष्य", "आश्लेषा", "मघा", "पूर्व फाल्गुनी", "उत्तर फाल्गुनी", "हस्त", "चित्रा", "स्वाति", "विशाखा", "अनुराधा", "ज्येष्ठा", "मूल", "पूर्वाषाढ़ा", "उत्तराषाढ़ा", "श्रवण", "धनिष्ठा", "शतभिषा", "पूर्व भाद्रपद", "उत्तर भाद्रपद", "रेवती"],
};
/** Name syllable for nakshatra pada 1..4 (index 0 = Ashwini pada 1). */
const SYLLABLE = ("Chu Che Cho La Li Lu Le Lo A I U E O Va Vi Vu Ve Vo Ka Ki Ku Gha Ng Chha Ke Ko Ha Hi Hu He Ho Da Di Du De Do Ma Mi Mu Me Mo Ta Ti Tu Te To Pa Pi Pu Sha Na Tha Pe Po Ra Ri Ru Re Ro Ta Ti Tu Te To Na Ni Nu Ne No Ya Yi Yu Ye Yo Ba Bi Bu Dha Pha Dha Bhe Bho Ja Ji Ju Je Jo Gha Ga Gi Gu Ge Go Sa Si Su Se So Da Di Du Tha Jha Na De Do Cha Chi").split(" ");
const YONI: Record<string, Tri> = {
  horse: t("Horse", "గుర్రం", "घोड़ा"), elephant: t("Elephant", "ఏనుగు", "हाथी"), sheep: t("Sheep", "గొర్రె", "भेड़"),
  serpent: t("Serpent", "పాము", "सर्प"), dog: t("Dog", "కుక్క", "कुत्ता"), cat: t("Cat", "పిల్లి", "बिल्ली"),
  rat: t("Rat", "ఎలుక", "चूहा"), cow: t("Cow", "ఆవు", "गाय"), buffalo: t("Buffalo", "ఎనుము", "भैंस"),
  tiger: t("Tiger", "పులి", "बाघ"), deer: t("Deer", "జింక", "हिरन"), monkey: t("Monkey", "కోతి", "वानर"),
  mongoose: t("Mongoose", "ముంగిస", "नेवला"), lion: t("Lion", "సింహం", "सिंह"),
};
const GANA: Record<string, Tri> = { deva: t("gentle", "సౌమ్యం", "कोमल"), manushya: t("practical", "ఆచరణకు", "व्यावहारिक"), rakshasa: t("intense", "తీవ్రం", "तीव्र") };

export type Line = { strength: Strength; text: Tri; from?: string; to?: string; why: string; proof?: Tri };
export type AreaWindow = { from: string; to: string };
export type AreaForecast = {
  id: AreaId;
  title: Tri;
  headline: Tri;
  lines: Line[];
  doNow: Tri;
  avoid: Tri;
  remedy: Tri;
  peakWindow: AreaWindow | null;
  watchWindow: AreaWindow | null;
  mitigate: Tri[];
  practice: Tri;
  proof: Tri;
};
export type MonthRow = { from: string; to: string; cells: Record<AreaId, Cell> };
export type Forecast = {
  version: "forecast1";
  identity: {
    star: Tri; pada: number; syllable: string; rasi: Tri; lagna: Tri | null;
    yoni: Tri; gana: Tri; essence: Tri; line: Tri;
  };
  past: Line[];
  running: { planet: Tri; sub: Tri; from: string; to: string; line: Tri; why: string };
  next: { planet: Tri; from: string; to: string; line: Tri } | null;
  bestWindow: { from: string; to: string; line: Tri; why: string } | null;
  areas: AreaForecast[];
  months: MonthRow[];
  sadeSati: { on: boolean; nextFrom: string | null; nextTo: string | null; line: Tri };
  remedies: { day: string; text: string; kind: string }[];
  /** Collect, repay, or hold. Times are the day's good window. */
  moneyDays: MoneyDay[];
};

export type MoneyDay = { date: string; kind: "collect" | "repay" | "hold"; start?: string; end?: string };
export type ForecastPlace = { zone: string; latitude: number; longitude: number };

const iso = (ms: number) => DateTime.fromMillis(ms, { zone: "Asia/Kolkata" }).toISODate()!;
const J_GOOD = [2, 5, 7, 9, 11], S_HARD = [12, 1, 2, 4, 8];

function period(c: Chart, now: number) {
  const md = c.mds.find((m) => m.s <= now && now < m.e) ?? c.mds[0]!;
  const ad = md.ads.find((a) => a.s <= now && now < a.e) ?? md.ads[0]!;
  const next = md.ads.find((a) => a.s >= ad.e) ?? null;
  return { md, ad, next };
}

function cellOf(n: number): Cell {
  return n >= 2.5 ? "strong" : n >= 1.2 ? "good" : n >= 0 ? "mixed" : "careful";
}

/** How a life area stands at instant t: natal promise + who is running + Guru and Shani from the Moon. */
export function areaScore(c: Chart, id: AreaId, t: number): number {
  const { ad } = period(c, t);
  const js = stayAt(c, "Jupiter", t), ss = stayAt(c, "Saturn", t);
  const jm = nth(c.moonSign, js), sm = nth(c.moonSign, ss);
  let s = 0;
  for (const h of HOUSES[id]) {
    const sign = (c.lagna + h - 1) % 12;
    const sav = c.sav[sign] ?? 28;
    s += sav >= 30 ? 1 : sav <= 24 ? -0.6 : 0.2;
    if (c.planets[ad.lord].rules.includes(h) || c.planets[ad.lord].house === h) s += 0.8;
  }
  s /= HOUSES[id].length;
  if (id === "money" || id === "relationship" || id === "children") s += J_GOOD.includes(jm) ? 1 : [6, 8, 12].includes(jm) ? -0.4 : 0;
  if (id === "career") s += jm === 10 || jm === 11 ? 0.8 : 0;
  if (id === "money" || id === "health") s += S_HARD.includes(sm) ? -1 : sm === 3 || sm === 6 || sm === 11 ? 0.4 : 0;
  if (id === "relationship" && (sm === 7 || sm === 8)) s -= 0.4;
  return Math.round(s * 10) / 10;
}

function bestOpen(c: Chart, now: number): { from: number; to: number } | null {
  const w = windows(c, now, now + 3 * 365.25 * 86400000);
  const open = w.find((x) => x.grade === "open" && x.e - x.s > 40 * 86400000 && !S_HARD.includes(x.sat.fromMoon));
  return open ? { from: Math.max(open.s, now), to: open.e } : null;
}

const AREA_TITLE: Record<AreaId, Tri> = {
  money: t("Money", "డబ్బు", "पैसा"),
  career: t("Career", "ఉద్యోగం", "नौकरी"),
  relationship: t("Relationship", "బంధం", "रिश्ता"),
  children: t("Children", "పిల్లలు", "संतान"),
  health: t("Health", "ఆరోగ్యం", "सेहत"),
};

const Y = 365.25 * 86400000;

function futureHard(c: Chart, now: number) {
  return c.events.find((e) => (e.k === "ashtama" || e.k === "sade_sati") && e.e > now && e.s < now + 8 * Y) ?? null;
}

function earningStretch(c: Chart, now: number): Seg | null {
  const yk = (Object.keys(c.planets) as P[]).find((p) => c.planets[p].funcRule === "yogakaraka");
  let best: Seg | null = null;
  for (const md of c.mds) for (const ad of md.ads) {
    if (ad.s < now || ad.s > now + 12 * Y || ad.e - ad.s < 300 * 86400000) continue;
    const rules = c.planets[ad.lord].rules;
    if (ad.lord === yk || rules.some((h) => h === 2 || h === 10 || h === 11)) {
      if (!best || ad.e - ad.s > best.e - best.s) best = ad;
    }
  }
  return best;
}

function windowFromMonths(rows: MonthRow[], id: AreaId, wanted: Cell[]): AreaWindow | null {
  let bestStart = -1, bestLen = 0, curStart = -1, curLen = 0;
  for (let i = 0; i < rows.length; i++) {
    if (wanted.includes(rows[i]!.cells[id])) {
      if (curStart < 0) curStart = i;
      curLen++;
      if (curLen > bestLen) { bestStart = curStart; bestLen = curLen; }
    } else { curStart = -1; curLen = 0; }
  }
  if (bestStart < 0) return null;
  return { from: rows[bestStart]!.from, to: rows[bestStart + bestLen - 1]!.to };
}

function categoryMitigation(id: AreaId, lord: P, hard: { s: number; e: number } | null, score: number): Tri[] {
  const slow = score < 0 || lord === "Saturn" || lord === "Rahu" || lord === "Ketu" || Boolean(hard);
  if (id === "money") {
    if (lord === "Rahu" || lord === "Mars") {
      return [
        t(
          "Put a 48-hour cooling rule on every purchase, investment, or loan above your monthly comfort line.",
          "మీ నెలవారీ పరిమితికి మించిన ఖర్చు, పెట్టుబడి లేదా అప్పు ముందు 48 గంటలు ఆగి ఆలోచించండి.",
          "अपनी मासिक सीमा से बड़े हर खर्च, निवेश या कर्ज़ से पहले 48 घंटे रुककर फ़ैसला कीजिए।",
        ),
        t(
          "Keep every recurring bill, EMI, and pending payment on one single list and review it every Sunday.",
          "ప్రతి నెలవారీ బిల్లు, EMI, రావాల్సిన డబ్బు ఒకే పట్టికలో రాసి ప్రతి ఆదివారం పది నిమిషాలు చూసుకోండి.",
          "हर नियमित बिल, EMI और बकाया रकम एक ही सूची में लिखिए और हर रविवार दस मिनट देखिए।",
        ),
      ];
    }
    if (slow) {
      return [
        t(
          "Cut silent subscription leaks first and avoid standing guarantee for anyone else's borrowing.",
          "తెలియకుండా పోతున్న చిన్న ఖర్చులను ముందు ఆపండి; ఎవరి అప్పుకీ పూచీ ఉండకండి.",
          "बिना पता चले बहने वाले छोटे खर्च पहले रोकिए और किसी और के कर्ज़ की ज़मानत मत दीजिए।",
        ),
        t(
          "Follow up on pending invoices or dues in writing during your peak stretch instead of taking risky bets.",
          "కొత్త రిస్కుల కంటే రావాల్సిన బాకీలు, బిల్లులను మీ మంచి నెలల్లో స్పష్టంగా అడిగి వసూలు చేయండి.",
          "नए जोखिम उठाने के बजाय अपने मज़बूत महीनों में बकाया रकम और बिल लिखित रूप से वसूल कीजिए।",
        ),
      ];
    }
    return [
      t(
        "Automate a fixed savings transfer on payday so higher inflow turns into lasting cushion.",
        "జీతం లేదా ఆదాయం వచ్చిన రోజే ఒక స్థిర భాగాన్ని పొదుపులోకి పక్కన పెట్టండి.",
        "आय आते ही एक तय हिस्सा बचत में अलग कीजिए ताकि बढ़ी कमाई टिकाऊ सुरक्षा बने।",
      ),
      t(
        "Use your peak months to renegotiate rates, close delayed dues, or lock in a clean long-term asset.",
        "మీ మంచి నెలల్లో ఆదాయం పెంచుకునే మాటలు, పెండింగ్ చెల్లింపులు లేదా దీర్ఘకాల పొదుపు నిర్ణయాలు పూర్తి చేయండి.",
        "अपने मज़बूत महीनों में कमाई बढ़ाने की बातचीत, बकाया वसूली या टिकाऊ निवेश पक्का कीजिए।",
      ),
    ];
  }
  if (id === "career") {
    if (lord === "Saturn" || slow) {
      return [
        t(
          "Keep a crisp weekly log of finished outcomes so your work speaks clearly when reviews open.",
          "ప్రతి వారం మీరు పూర్తి చేసిన ముఖ్య పనులను చిన్న నోట్‌లో రాసి పెట్టుకోండి — సమయం వచ్చినప్పుడు అవే మీకు బలంగా నిలుస్తాయి.",
          "हर हफ्ते अपने पूरे किए कामों की छोटी सूची लिखकर रखिए — सही समय पर यही आपकी सबसे बड़ी ताक़त बनेगी।",
        ),
        t(
          "Do not quit in frustration during heavy months; line up interviews quietly and make the leap in your peak stretch.",
          "ఒత్తిడిగా ఉన్న నెలల్లో కోపంతో ఉద్యోగం వదలకండి; నిశ్శబ్దంగా సిద్ధమై మీ మంచి నెలల్లో ముందడుగు వేయండి.",
          "भारी महीनों में नाराज़ होकर काम मत छोड़िए; चुपचाप तैयारी कीजिए और मज़बूत महीनों में बड़ा कदम उठाइए।",
        ),
      ];
    }
    return [
      t(
        "Put your clearest finished work in front of decision-makers during your peak months — do not wait to be noticed.",
        "మీరు పూర్తి చేసిన మంచి పనిని మీ బలమైన నెలల్లో పైవారి ముందు స్పష్టంగా ఉంచండి — ఎవరో గుర్తిస్తారని ఎదురుచూడకండి.",
        "अपने सबसे ठोस काम को मज़बूत महीनों में निर्णय लेने वालों के सामने खुद रखिए — इंतज़ार मत कीजिए।",
      ),
      t(
        "Pick one high-leverage skill or ownership track and protect 60 uninterrupted minutes for it each morning.",
        "మీ ఎదుగుదలకు నేరుగా ఉపయోగపడే ఒక ముఖ్య పనిని ఎంచుకుని ప్రతి ఉదయం గంటపాటు నిరంతరంగా దానిపై పెట్టండి.",
        "अपनी बढ़त के लिए एक सबसे असरदार कौशल या ज़िम्मेदारी चुनिए और हर सुबह एक घंटा उसी को दीजिए।",
      ),
    ];
  }
  if (id === "relationship") {
    if (lord === "Mars" || lord === "Rahu" || lord === "Ketu" || slow) {
      return [
        t(
          "Pause 60 minutes before replying when a conversation heats up — most friction here comes from speed, not intent.",
          "మాటలు వేడెక్కినప్పుడు వెంటనే బదులివ్వకుండా ఒక గంట ఆగండి — ఇక్కడ చాలా అపార్థాలు తొందరపాటు వల్లే వస్తాయి.",
          "बात गरम होने पर तुरंत जवाब देने के बजाय एक घंटा रुकिए — यहाँ ज़्यादातर तनाव जल्दी बोलने से बढ़ता है।",
        ),
        t(
          "Name what you need in one calm sentence instead of expecting the other person to guess.",
          "ఎదుటివారు అర్థం చేసుకుంటారని అనుకోకుండా, మీకు ఏం కావాలో ప్రశాంతంగా ఒకే మాటలో చెప్పండి.",
          "सामने वाला खुद समझ लेगा यह मानने के बजाय, अपनी बात एक शांत वाक्य में साफ़ कहिए।",
        ),
      ];
    }
    return [
      t(
        "Protect one phone-free evening every week for unhurried conversation without work talk.",
        "వారానికి ఒక సాయంత్రం ఫోన్ పక్కన పెట్టి, పని మాటలు లేకుండా ప్రశాంతంగా కలిసి గడపండి.",
        "हफ्ते में एक शाम फ़ोन अलग रखकर और काम की बातों से दूर, शांत बातचीत के लिए बचाकर रखिए।",
      ),
      t(
        "Use your peak months to settle lingering household or commitment decisions cleanly.",
        "ఇన్నాళ్లూ ఆగిన ముఖ్య కుటుంబ లేదా బంధ నిర్ణయాలను మీ మంచి నెలల్లో స్పష్టంగా మాట్లాడి ముందుకు తీసుకెళ్లండి.",
        "लंबे समय से अटके बड़े पारिवारिक या रिश्ते के फ़ैसले अपने मज़बूत महीनों में साफ़ बातचीत से तय कीजिए।",
      ),
    ];
  }
  if (id === "children") {
    return [
      t(
        "Anchor the home around predictable small routines — shared meals and calm bedtimes beat big lectures.",
        "పెద్ద ఉపన్యాసాల కంటే రోజూ కలిసి తినడం, ప్రశాంతంగా మాట్లాడటం వంటి చిన్న అలవాట్లు ఇంట్లో బలాన్ని ఇస్తాయి.",
        "बड़े उपदेशों से ज़्यादा साथ भोजन और शांत दिनचर्या जैसी छोटी आदतें घर में स्थिरता लाती हैं।",
      ),
      t(
        "When family duties pile up, ask for help early instead of carrying everything silently until burnout.",
        "ఇంటి బాధ్యతలు ఎక్కువైనప్పుడు అన్నీ ఒంటరిగా మోయకుండా ముందుగానే ఇంట్లో వారితో పంచుకోండి.",
        "घर की ज़िम्मेदारियाँ बढ़ें तो सब कुछ चुपचाप अकेले उठाने के बजाय समय रहते अपनों से मदद बाँटिए।",
      ),
    ];
  }
  return [
    t(
      "Lock a fixed lights-out time and a 25-minute morning walk before checking your phone — your nervous system resets through rhythm.",
      "రోజూ ఒకే సమయానికి నిద్రపోవడం, ఉదయం ఫోన్ చూసే ముందు 25 నిమిషాలు నడవడం అలవాటు చేసుకోండి — మీ శరీరానికి నిలకడైన లయ ఎంతో మేలు చేస్తుంది.",
      "रोज़ तय समय पर सोने और सुबह फ़ोन देखने से पहले 25 मिनट टहलने की आदत बनाइए — नियमित लय से शरीर जल्दी संभलता है।",
    ),
    t(
      "Book a preventive routine check-up before your watch stretch begins instead of pushing through low energy.",
      "అలసటను పక్కన పెట్టకుండా, జాగ్రత్తగా ఉండాల్సిన నెలలు మొదలయ్యే ముందే సాధారణ ఆరోగ్య పరీక్ష చేయించుకోండి.",
      "थकान को टालने के बजाय सावधानी वाले महीने शुरू होने से पहले सामान्य स्वास्थ्य जाँच करा लीजिए।",
    ),
  ];
}

function categoryPractice(id: AreaId, lord: P): Tri {
  if (id === "money") {
    return t(
      "Every Friday morning, review your cash balance with gratitude and set aside a small sum to help someone quietly.",
      "ప్రతి శుక్రవారం ఉదయం మీ ఆదాయంపై కృతజ్ఞతతో లెక్కలు చూసుకుని, చిన్న భాగాన్ని ఎవరికైనా నిశ్శబ్దంగా సాయం చేయడానికి పక్కన పెట్టండి.",
      "हर शुक्रवार सुबह अपने हिसाब पर संतोष के साथ नज़र डालिए और थोड़ा हिस्सा चुपचाप किसी ज़रूरतमंद की मदद के लिए अलग रखिए।",
    );
  }
  if (id === "career") {
    return t(
      "Start each workday by finishing one hard task before opening messages, and keep Saturday evenings free from work guilt.",
      "రోజు మొదలైన వెంటనే మెసేజ్‌లు చూసే ముందు ఒక ముఖ్య పనిని పూర్తి చేయండి; శనివారం సాయంత్రం పని ఆలోచనలకు విరామం ఇవ్వండి.",
      "हर दिन संदेश देखने से पहले एक ज़रूरी काम पूरा कीजिए और शनिवार शाम को काम के तनाव से पूरी तरह आज़ाद रखिए।",
    );
  }
  if (id === "relationship") {
    return t(
      "End one conversation each day by genuinely acknowledging one small effort your partner or family made.",
      "రోజులో కనీసం ఒక్కసారైనా మీ భాగస్వామి లేదా ఇంట్లో వారు చేసిన చిన్న ప్రయత్నాన్ని మనస్ఫూర్తిగా అభినందించండి.",
      "दिन में कम से कम एक बार अपने साथी या परिवार की किसी छोटी कोशिश की दिल से सराहना कीजिए।",
    );
  }
  if (id === "children") {
    return t(
      "Give 20 minutes of undivided, screen-free presence at home each evening — warmth multiplies when attention is clean.",
      "ప్రతి సాయంత్రం 20 నిమిషాలు ఫోన్ లేకుండా పూర్తి మనసుతో పిల్లలు, ఇంట్లో వారితో గడపండి.",
      "हर शाम 20 मिनट बिना फ़ोन के पूरा ध्यान बच्चों और परिवार को दीजिए — साफ मौजूदगी से घर में सुकून बढ़ता है।",
    );
  }
  return lord === "Saturn" || lord === "Rahu"
    ? t(
      "Drink warm water on waking, eat a light dinner before 8:30 PM, and take 5 minutes of slow breathing before sleep.",
      "ఉదయం లేవగానే గోరువెచ్చని నీరు తాగండి, రాత్రి 8:30 లోపు తేలికపాటి భోజనం చేసి, పడుకునే ముందు ఐదు నిమిషాలు నెమ్మదిగా శ్వాస తీసుకోండి.",
      "सुबह उठकर गुनगुना पानी पीजिए, रात 8:30 से पहले हल्का भोजन कीजिए और सोने से पहले पाँच मिनट धीमी साँस लीजिए।",
    )
    : t(
      "Step into morning sunlight for 10 minutes within an hour of waking and keep one meal a day completely device-free.",
      "ఉదయం లేచిన గంటలోపు పది నిమిషాలు ఎండలో నిలబడండి, రోజులో కనీసం ఒక భోజనం ఫోన్ చూడకుండా ప్రశాంతంగా చేయండి.",
      "सुबह उठने के एक घंटे के भीतर दस मिनट धूप में रहिए और दिन का कम से कम एक भोजन बिना फ़ोन के शांत मन से कीजिए।",
    );
}

function areaLines(c: Chart, id: AreaId, now: number, best: { from: number; to: number } | null, rows: MonthRow[]): Omit<AreaForecast, "id" | "title"> {
  const { md, ad } = period(c, now);
  const pd = ad.pds.find((p) => p.s <= now && now < p.e) ?? ad.pds[0] ?? null;
  const span = (s: number, e: number) => ({ from: iso(Math.max(s, now)), to: iso(e) });
  const nowScore = areaScore(c, id, now);
  const who = PLANET[ad.lord];
  const mainWho = PLANET[md.lord];
  const hard = futureHard(c, now);
  const earn = id === "money" ? earningStretch(c, now) : null;
  const peakWindow = windowFromMonths(rows, id, ["strong"]) ?? windowFromMonths(rows, id, ["strong", "good"]) ?? (best ? { from: iso(best.from), to: iso(best.to) } : null);
  const watchWindow = windowFromMonths(rows, id, ["careful"]) ?? windowFromMonths(rows, id, ["mixed"]) ?? (hard ? { from: iso(hard.s), to: iso(hard.e) } : null);

  const HEAD_STRONG: Record<AreaId, Tri> = {
    money: t(
      `${who.en} opens your earning lane right now — clear asks and finished work convert cleanly into cash flow.`,
      `ఇప్పుడు ${who.te} మీ ఆదాయ మార్గాన్ని బలంగా నిలబెడుతున్నారు; పూర్తి చేసిన పనికి స్పష్టమైన ప్రతిఫలం వస్తుంది.`,
      `अभी ${who.hi} आपकी कमाई के रास्ते को मज़बूत कर रहे हैं; पूरा किया गया काम सीधे आय में बदलता है।`,
    ),
    career: t(
      `${who.en} backs your momentum at work right now — put your sharpest finished work in front of decision-makers.`,
      `ఇప్పుడు ${who.te} మీ ఉద్యోగ ఎదుగుదలకు అండగా ఉన్నారు; మీరు పూర్తి చేసిన ముఖ్య పనిని పైవారి ముందు స్పష్టంగా ఉంచండి.`,
      `अभी ${who.hi} काम में आपकी रफ़्तार का साथ दे रहे हैं; अपना सबसे ठोस काम निर्णय लेने वालों के सामने रखिए।`,
    ),
    relationship: t(
      `${who.en} warms closeness and trust right now, making honest conversations land gently and clearly.`,
      `ఇప్పుడు ${who.te} బంధంలో నమ్మకాన్ని, ఆత్మీయతను పెంచుతున్నారు; మనసు విప్పి మాట్లాడుకోవడానికి ఇది మంచి సమయం.`,
      `अभी ${who.hi} रिश्तों में भरोसा और अपनापन बढ़ा रहे हैं; दिल की बात साफ़ और शांत तरीके से रखिए।`,
    ),
    children: t(
      `${who.en} brings warmth and visible progress around children, learning, and home life right now.`,
      `ఇప్పుడు ${who.te} పిల్లలు, చదువు, ఇంటి సంతోషాల విషయంలో స్పష్టమైన ముందడుగు ఇస్తున్నారు.`,
      `अभी ${who.hi} संतान, सीखने और पारिवारिक खुशी के क्षेत्र में साफ़ प्रगति दे रहे हैं।`,
    ),
    health: t(
      `${who.en} supports recovery and steady stamina right now — lock in the sleep and movement habits that keep you strong.`,
      `ఇప్పుడు ${who.te} మీ శక్తిని, ఆరోగ్య నిలకడను బలపరుస్తున్నారు; నిద్ర, నడక అలవాట్లను క్రమంగా నిలబెట్టుకోండి.`,
      `अभी ${who.hi} आपकी ऊर्जा और सेहत की स्थिरता का साथ दे रहे हैं; नींद और सैर की नियमित आदत पक्की कीजिए।`,
    ),
  };
  const HEAD_STEADY: Record<AreaId, Tri> = {
    money: t(
      `Income holds steady under ${who.en}, rewarding clean tracking and disciplined follow-through over risky bets.`,
      `${who.te} ప్రభావంలో ఆదాయం నిలకడగా ఉంటుంది; కొత్త రిస్కుల కంటే పెండింగ్ లెక్కలు, పొదుపుపై దృష్టి పెట్టడం మేలు.`,
      `${who.hi} के दौर में आय स्थिर रहती है; नए जोखिम से ज़्यादा बकाया वसूली और हिसाब पर ध्यान फल देता है।`,
    ),
    career: t(
      `${who.en} makes this a builder's stretch at work: credit arrives late, yet visible finished work builds lasting authority.`,
      `${who.te} కాలంలో పనిలో గుర్తింపు కాస్త ఆలస్యంగా వచ్చినా, పూర్తి చేసిన పని మీకు దీర్ఘకాల గౌరవాన్ని తెస్తుంది.`,
      `${who.hi} का यह दौर काम में नींव मज़बूत करने का है; श्रेय थोड़ा देर से आता है, पर ठोस काम स्थायी भरोसा बनाता है।`,
    ),
    relationship: t(
      `Closeness grows through kept small promises rather than grand gestures right now — listen first before rushing to fix.`,
      `ఈ సమయంలో పెద్ద మాటల కంటే చిన్నచిన్న నమ్మకాలు నిలబెట్టుకోవడం వల్ల బంధం బలపడుతుంది; పరిష్కారం చెప్పే ముందు ప్రశాంతంగా వినండి.`,
      `अभी बड़े वादों से ज़्यादा छोटे-छोटे निभाए गए वचन रिश्ता मज़बूत करते हैं; हल बताने से पहले शांत मन से सुनिए।`,
    ),
    children: t(
      `Family and children thrive on unhurried presence right now; steady daily routines matter more than grand efforts.`,
      `పిల్లలు, ఇంటి విషయాల్లో పెద్ద ఏర్పాట్ల కంటే మీరు ఇచ్చే ప్రశాంతమైన సమయం, రోజూ నిలకడగా ఉండే అలవాట్లే ఎక్కువ ఆనందాన్నిస్తాయి.`,
      `संतान और परिवार के लिए बड़े आयोजनों से ज़्यादा आपका शांत समय और नियमित दिनचर्या असर दिखाती है।`,
    ),
    health: t(
      `Your body asks for steady pacing under ${who.en}: protect sleep, keep meals simple, and never push through fatigue.`,
      `${who.te} నడుస్తున్న ఈ కాలంలో శరీరం క్రమశిక్షణ కోరుకుంటుంది; నిద్రకు, తేలికపాటి భోజనానికి ప్రాధాన్యం ఇవ్వండి.`,
      `${who.hi} के इस दौर में शरीर नियमित लय माँगता है; नींद बचाइए, सादा भोजन रखिए और थकान को नज़रअंदाज़ मत कीजिए।`,
    ),
  };
  const HEAD_SLOW: Record<AreaId, Tri> = {
    money: t(
      `Protect cash flow and avoid new debt under ${who.en}; plug leaks now so you enter your next peak stretch strong.`,
      `${who.te} ప్రభావంలో కొత్త అప్పులు, తొందరపాటు ఖర్చులు ఆపండి; ఇప్పుడు పొదుపు నిలబెట్టుకుంటే తర్వాతి మంచి నెలల్లో బలంగా ముందడుగు వేస్తారు.`,
      `${who.hi} के दौर में नए कर्ज़ और जल्दबाज़ी के खर्च से बचिए; अभी खर्च संभालना अगले मज़बूत महीनों में बड़ा फायदा देगा।`,
    ),
    career: t(
      `Work feels heavier than usual under ${who.en}; document every win quietly and hold big moves for your next open stretch.`,
      `${who.te} కాలంలో పని భారం కాస్త ఎక్కువగా అనిపిస్తుంది; కోపంతో నిర్ణయాలు తీసుకోకుండా మీ ఫలితాలను రాసుకుంటూ సరైన నెలల కోసం సిద్ధమవ్వండి.`,
      `${who.hi} के इस दौर में काम का बोझ भारी लगता है; धैर्य रखिए, अपने नतीजे लिखकर रखिए और बड़ा बदलाव अगली खुली अवधि में कीजिए।`,
    ),
    relationship: t(
      `Small misunderstandings flare faster right now; slow the pace, speak plainly, and leave sensitive talks for calmer evenings.`,
      `ఈ సమయంలో చిన్న అపార్థాలు త్వరగా పెరుగుతాయి; తొందరపడకుండా ప్రశాంతంగా మాట్లాడి, సున్నితమైన విషయాలను నింపాదిగా చర్చించండి.`,
      `अभी छोटी गलतफ़हमियाँ जल्दी बढ़ सकती हैं; गति धीमी रखिए, साफ़ बोलिए और संवेदनशील बातें शांत समय पर कीजिए।`,
    ),
    children: t(
      `Give extra patience and gentle structure around children and family duties right now without forcing quick outcomes.`,
      `పిల్లలు, ఇంటి బాధ్యతల విషయంలో తొందరపడకుండా ఓపికతో, ప్రేమతో తోడుగా ఉండటం ఈ సమయంలో ఎంతో అవసరం.`,
      `संतान और पारिवारिक ज़िम्मेदारियों में अभी जल्दबाज़ी मत कीजिए; धैर्य और शांत साथ सबसे ज़्यादा काम आता है।`,
    ),
    health: t(
      `Do not brush off low energy or nagging stress right now — book a routine check-up and guard your rest hours.`,
      `అలసటను, చిన్న శారీరక ఇబ్బందులను పక్కన పెట్టకండి; సాధారణ ఆరోగ్య పరీక్ష చేయించుకుని విశ్రాంతికి తగిన సమయం ఇవ్వండి.`,
      `थकान या लगातार तनाव को अनदेखा मत कीजिए; नियमित जाँच कराइए और आराम के घंटे सुरक्षित रखिए।`,
    ),
  };
  const head = nowScore >= 1.2 ? HEAD_STRONG[id] : nowScore < 0 ? HEAD_SLOW[id] : HEAD_STEADY[id];
  const lines: Line[] = [{ strength: nowScore >= 1.2 ? "strong" : nowScore < 0 ? "watch" : "likely", text: head, why: `${who.en} runs the day to day right now` }];
  if (best && (id === "money" || id === "career" || id === "relationship")) {
    lines.push({
      strength: "strong", from: iso(best.from), to: iso(best.to),
      why: "Guru supports while Shani is clear of your Moon",
      text: id === "money"
        ? t("Best stretch for a raise, a big sale, or a clean new start.", "జీతం పెరుగుదలకు, పెద్ద ఒప్పందానికి, లేదా కొత్త ప్రారంభానికి బలమైన నెలలు.", "वेतन वृद्धि, बड़े सौदे, या नई शुरुआत के लिए सबसे मज़बूत समय।")
        : id === "career"
        ? t("Best stretch to switch roles, ask for ownership, or launch your next move.", "ఉద్యోగం మారడానికి, పెద్ద బాధ్యత తీసుకోవడానికి, లేదా కొత్త అడుగుకు మంచి నెలలు.", "नौकरी बदलने, बड़ी ज़िम्मेदारी लेने, या नए कदम के लिए सबसे अच्छा समय।")
        : t("Best stretch for a clear commitment, marriage talk, or deeper closeness.", "వివాహ మాటలు, స్పష్టమైన నిశ్చయం, లేదా బంధం బలపడటానికి మంచి నెలలు.", "शादी की बात, स्पष्ट निश्चय, या रिश्ते को गहरा करने का सबसे अच्छा समय।"),
    });
  }
  if (earn) {
    lines.push({
      strength: "strong", ...span(earn.s, earn.e),
      why: `${PLANET[earn.lord].en} backs your earning path here`,
      text: t("A distinct earning push opens here — press your strongest work.", "ఆదాయం పెరిగే స్పష్టమైన దశ ఇక్కడ మొదలవుతుంది — మీ బలమైన పనిని ముందుకు తీసుకెళ్లండి.", "कमाई बढ़ने का स्पष्ट दौर यहाँ खुलता है — अपने सबसे मज़बूत काम को आगे बढ़ाइए।"),
    });
  }
  if (hard && (id === "money" || id === "health")) {
    lines.push({
      strength: "watch", ...span(hard.s, hard.e),
      why: "Shani moves into a hard stretch from your Moon",
      text: id === "money"
        ? t("Don't stand guarantee for anyone's loan, and hold off on big new debt.", "ఎవరి అప్పుకీ పూచీ ఉండకండి, కొత్త పెద్ద అప్పు తీసుకోకండి.", "किसी के कर्ज़ की ज़मानत मत दीजिए, और नया बड़ा कर्ज़ टालिए।")
        : t("Get a full check-up before this stretch — slow issues surface here.", "ఈ నెలలు మొదలయ్యే ముందే పూర్తి ఆరోగ్య పరీక్ష చేయించుకోండి — నెమ్మదిగా పెరిగే ఇబ్బందులు ఇక్కడ బయటపడతాయి.", "इस अवधि से पहले पूरी जाँच करा लीजिए — धीमी समस्याएँ यहाँ दिखती हैं।"),
    });
  }
  if (id === "money") {
    lines.push({ strength: "watch", why: "Unplanned spending leaks cash fast here", text: t("Money leaks through small untracked spends. Put every recurring outflow on one sheet.", "లెక్క లేని చిన్న ఖర్చుల్లో డబ్బు పోతుంది. ప్రతి నెలవారీ ఖర్చును ఒకే చోట రాసుకోండి.", "बिना हिसाब के छोटे खर्च में पैसा बहता है। हर नियमित खर्च एक जगह लिखिए।") });
    lines.push({ strength: "avoid", why: "Shortcuts fight this chart", text: t("Quick-profit schemes and same-day trading fight your pattern — steady compounding wins.", "త్వరగా లాభం చూపే పథకాలు, ఒకే రోజు కొని అమ్మడాలు మీకు సరిపడవు — నిలకడైన పొదుపే గెలుస్తుంది.", "जल्दी मुनाफ़े की योजनाएँ और उसी दिन की खरीद-बिक्री आपकी कुंडली के विरुद्ध हैं — टिकाऊ बढ़त जीतती है।") });
  }
  if (id === "career" && ad.lord === "Saturn") {
    lines.push({ strength: "strong", to: iso(ad.e), why: `${who.en} is in charge until then`, text: t("Work is heavy and credit is slow right now. Hold steady — do not quit in anger before your peak stretch.", "పని భారంగా ఉంటుంది, గుర్తింపు కాస్త ఆలస్యం. మీ మంచి నెలలు వచ్చే ముందు కోపంతో ఉద్యోగం వదలకండి.", "काम भारी है और श्रेय धीमा है। अपनी अच्छी अवधि से पहले गुस्से में काम मत छोड़िए।") });
  }
  if (id === "relationship" && pd?.lord === "Mars") {
    lines.push({ strength: "watch", to: iso(pd.e), why: `${PLANET.Mars.en} heats these weeks`, text: t("Tempers run hot right now. Wait an hour before answering in an argument.", "కోపం త్వరగా వస్తుంది. గొడవలో జవాబు ఇచ్చే ముందు ఒక గంట ఆగండి.", "गुस्सा जल्दी आता है। बहस में जवाब देने से पहले एक घंटा रुकिए।") });
  }
  if (id === "relationship") {
    const seventh = c.sav[(c.lagna + 6) % 12] ?? 0;
    if (seventh >= 32) lines.push({ strength: "strong", why: "Partnership carries high natural strength in your chart", text: t("Your partner brings grounded perspective and timely luck into your decisions.", "మీ భాగస్వామి ఆలోచన, తోడు మీ నిర్ణయాలకు మంచి అండగా నిలుస్తాయి.", "आपके साथी की समझ और साथ आपके फ़ैसलों में मज़बूत सहारा बनते हैं।") });
  }
  if (id === "health" && pd?.lord === "Mars") {
    lines.push({ strength: "watch", to: iso(pd.e), why: `${PLANET.Mars.en} raises speed and heat right now`, text: t("Take extra care on the road, in the kitchen, and with sharp tools these weeks.", "ఈ వారాలు ప్రయాణంలో, వంటగదిలో, పదునైన వస్తువులతో కాస్త జాగ్రత్తగా ఉండండి.", "इन हफ़्तों में सड़क पर, रसोई में और तेज़ चीज़ों के साथ अतिरिक्त सावधानी रखिए।") });
  }
  if (id === "children") {
    const fifth = c.sav[(c.lagna + 4) % 12] ?? 0;
    lines.push({
      strength: fifth >= 28 ? "strong" : "likely",
      why: "Strong natural warmth around family and children",
      text: fifth >= 28
        ? t("Children and creative projects bring real pride and warmth into your home.", "పిల్లలు, ఇంట్లో కొత్త ఆలోచనలు మీకు నిజమైన ఆనందాన్ని, గర్వాన్ని ఇస్తాయి.", "संतान और रचनात्मक काम आपके घर में सच्ची खुशी और गर्व लाते हैं।")
        : t("Patience around children and family timings pays off more than rushing milestones.", "పిల్లలు, ఇంటి విషయాల్లో తొందరపడకుండా ఓపికగా అడుగులు వేస్తే మంచి ఫలితం ఉంటుంది.", "संतान और परिवार के मामलों में जल्दबाज़ी से ज़्यादा धैर्य अच्छा फल देता है।"),
    });
  }
  const mitigate = categoryMitigation(id, ad.lord, hard, nowScore);
  const practice = categoryPractice(id, ad.lord);
  const proof = t(
    `Active cycle: ${mainWho.en}–${who.en} (until ${iso(ad.e)}). Scored from monthly Guru and Shani transits against your natal Moon and birth chart.`,
    `ప్రస్తుత దశ: ${mainWho.te}–${who.te} (${iso(ad.e)} వరకు). మీ జన్మ రాశి, జాతకంపై గురు–శని సంచార బలంతో లెక్కించబడింది.`,
    `वर्तमान दशा: ${mainWho.hi}–${who.hi} (${iso(ad.e)} तक)। आपकी जन्म राशि और कुंडली पर गुरु–शनि गोचर के बल से गणना की गई।`,
  );
  const DO: Record<AreaId, Tri> = {
    money: mitigate[0]!,
    career: mitigate[0]!,
    relationship: mitigate[0]!,
    children: mitigate[0]!,
    health: mitigate[0]!,
  };
  const AVOID: Record<AreaId, Tri> = {
    money: t("Unchecked lending, impulse big buys, or quick-profit schemes.", "లెక్క లేని అప్పులు ఇవ్వడం, తొందరపాటు పెద్ద కొనుగోళ్లు, త్వరగా లాభం చూపే పథకాలు.", "बिना सोचे उधार देना, जल्दबाज़ी की बड़ी खरीदारी, या जल्दी मुनाफ़े की योजनाएँ।"),
    career: t("Burning bridges or quitting in anger during heavy months.", "ఒత్తిడి నెలల్లో కోపంతో ఉద్యోగం వదలడం లేదా సంబంధాలు చెడగొట్టుకోవడం.", "भारी महीनों में गुस्से में काम छोड़ना या रिश्ते बिगाड़ना।"),
    relationship: t("Replying in heat, silent scorekeeping, or leaving expectations unspoken.", "కోపంలో వెంటనే బదులివ్వడం, మనసులో దాచుకోవడం, చెప్పకుండా అర్థం చేసుకోవాలనుకోవడం.", "गुस्से में तुरंत जवाब देना, मन में हिसाब रखना, या बात बिना कहे उम्मीद लगाना।"),
    children: t("Comparing milestones or carrying every duty alone without asking for help.", "ఇతరులతో పోల్చడం లేదా ఇంటి బాధ్యతలన్నీ ఒంటరిగా మోయడం.", "दूसरों से तुलना करना या बिना मदद माँगे सारा बोझ अकेले उठाना।"),
    health: t("Late screens, skipped meals, and brushing off recurring fatigue.", "రాత్రి ఆలస్యంగా ఫోన్ చూడటం, సమయానికి తినకపోవడం, అలసటను పక్కన పెట్టడం.", "देर रात स्क्रीन, समय पर न खाना, और लगातार थकान को अनदेखा करना।"),
  };
  return { headline: head, lines, doNow: DO[id], avoid: AVOID[id], remedy: practice, peakWindow, watchWindow, mitigate, practice, proof };
}

function pastLines(c: Chart, now: number): Line[] {
  const Y = 365.25 * 86400000;
  const out: Line[] = [];
  const cutoff = now - 25 * Y;
  for (const e of c.events) {
    if (e.e > now || e.s < c.birth || e.e < cutoff) continue;
    if (e.k === "sade_sati") {
      out.push({
        strength: "strong", from: iso(e.s), to: iso(e.e),
        why: "Shani crossed the signs around your Moon",
        proof: t("Shani's 7.5-year transit across your natal Moon sign", "మీ జన్మ రాశి చుట్టూ శని ఏడున్నర ఏళ్ల సంచారం", "आपकी जन्म राशि के आसपास शनि का साढ़े सात साल का गोचर"),
        text: t(
          "Nothing came easy in this stretch — you carried grown-up pressure early, learned to count on your own grit, and built the backbone you still rely on.",
          "ఈ ఏళ్లలో ఏదీ తేలికగా రాలేదు — చిన్న వయసులోనే పెద్ద బాధ్యతలు మోసి, స్వంత కష్టంతో నిలబడే ధైర్యాన్ని సంపాదించారు.",
          "इन सालों में कुछ भी आसानी से नहीं मिला — आपने कम उम्र में बड़ा दबाव संभाला और वही आत्मबल बनाया जो आज भी आपका सहारा है।",
        ),
      });
    }
    if (e.k === "s_return") {
      out.push({
        strength: "strong", from: iso(e.s), to: iso(e.e),
        why: "Shani returned to the sign it held at your birth",
        proof: t("Shani returned to its birth sign in your chart", "మీ జాతకంలో శని తిరిగి జన్మ స్థానానికి చేరిన మలుపు", "आपकी कुंडली में शनि की जन्म राशि में वापसी"),
        text: t(
          "A decisive coming-of-age turn: real responsibility landed on your shoulders — career direction, home, or family expectations — forcing you to choose what lasts.",
          "జీవితంలో ఒక బలమైన మలుపు: ఉద్యోగ దిశ, ఇల్లు, లేదా కుటుంబ బాధ్యతలు నేరుగా మీ భుజాలపై పడి, నిలకడైన దారిని ఎంచుకునేలా చేశాయి.",
          "यह एक निर्णायक मोड़ था: काम की दिशा, घर या परिवार की असली ज़िम्मेदारी आपके कंधों पर आई और आपको टिकाऊ रास्ता चुनना पड़ा।",
        ),
      });
    }
    if (e.k === "ardhashtama") {
      out.push({
        strength: "likely", from: iso(e.s), to: iso(e.e),
        why: "Shani moved across your home and emotional base",
        proof: t("Shani transited the 4th sign from your natal Moon", "మీ జన్మ రాశి నుంచి నాలుగో రాశిలో శని సంచారం", "आपकी जन्म राशि से चौथे स्थान में शनि का गोचर"),
        text: t(
          "Home felt heavier than you let on — family duties, a relocation, or a parent's well-being asked for quiet strength behind closed doors.",
          "పైకి చెప్పకపోయినా ఇంట్లో బాధ్యత బరువుగా అనిపించిన కాలం — ఇల్లు మారడం, అమ్మ లేదా కుటుంబ శ్రద్ధ మీ నుంచి ఎంతో సహనం కోరాయి.",
          "बाहर से शांत रहते हुए भी घर के भीतर दबाव ज़्यादा था — परिवार की देखभाल, घर बदलाव या माँ की चिंता ने आपसे गहरा धैर्य माँगा।",
        ),
      });
    }
  }
  let luck: Seg | null = null;
  for (const md of c.mds) for (const ad of md.ads) {
    if (ad.e > now || ad.s < cutoff || ad.e - ad.s < 200 * 86400000) continue;
    if ((ad.lord === "Venus" || ad.lord === "Jupiter") && (!luck || ad.e > luck.e)) luck = ad;
  }
  if (luck) {
    const p = PLANET[luck.lord];
    out.push({
      strength: "strong", from: iso(luck.s), to: iso(luck.e),
      why: `${p.en} ran your sub-period`,
      proof: t(`${p.en} sub-period active in your chart`, `మీ జాతకంలో ${p.te} అంతర్దశ నడిచిన కాలం`, `आपकी कुंडली में ${p.hi} की अंतर्दशा का दौर`),
      text: t(
        `A clear breakthrough stretch: doors opened in work, income, or a defining relationship under ${p.en}, lifting you onto a higher track.`,
        `ఉద్యోగం, ఆదాయం లేదా ముఖ్యమైన బంధంలో ఒక స్పష్టమైన ముందడుగు పడిన కాలం — ${p.te} అండతో మీరు కొత్త స్థాయికి ఎదిగారు.`,
        `यह एक साफ़ उछाल का दौर था — ${p.hi} के साथ से काम, कमाई या किसी खास रिश्ते में नया दरवाज़ा खुला।`,
      ),
    });
  }
  const md = c.mds.find((m) => m.s <= now && now < m.e);
  const prev = c.mds.filter((m) => m.e <= now).slice(-1)[0];
  if (prev && md && now - prev.e < 8 * Y) {
    const pOld = PLANET[prev.lord], pNew = PLANET[md.lord];
    out.push({
      strength: "likely",
      from: iso(prev.e),
      to: iso(prev.e),
      why: `${pOld.en} handed your main chapter to ${pNew.en}`,
      proof: t(`Major cycle shift from ${pOld.en} to ${pNew.en}`, `${pOld.te} మహాదశ ముగిసి ${pNew.te} మహాదశ మొదలైన మలుపు`, `${pOld.hi} महादशा से ${pNew.hi} महादशा में बड़ा बदलाव`),
      text: t(
        `Your whole rhythm shifted when ${pOld.en} gave way to ${pNew.en} — old restlessness faded, priorities sharpened, and the foundation you laid here still carries you today.`,
        `${pOld.te} కాలం ముగిసి ${pNew.te} ఏళ్లు మొదలైనప్పుడు మీ జీవిత వేగం పూర్తిగా మారింది — పాత గందరగోళం తగ్గి, ఆ మలుపులో వేసుకున్న పునాదే ఇప్పటికీ మిమ్మల్ని నిలబెడుతోంది.`,
        `${pOld.hi} का दौर खत्म होकर ${pNew.hi} के साल शुरू होते ही आपकी पूरी लय बदल गई — पुरानी बेचैनी कम हुई और उसी मोड़ पर बनी नींव आज भी आपका सहारा है।`,
      ),
    });
  }
  return out.sort((a, b) => (a.from ?? "").localeCompare(b.from ?? "")).slice(-5);
}

function moneyDays(c: Chart, now: number, place: ForecastPlace): MoneyDay[] {
  const natalNakshatra = NAK_EN[c.moonNak] ?? "Ashwini";
  const natalRashi = SIGN_EN[c.moonSign] ?? "Mesha";
  const start = DateTime.fromMillis(now, { zone: place.zone }).startOf("day");
  const out: MoneyDay[] = [];
  for (let i = 0; i < 21; i++) {
    const date = start.plus({ days: i }).toISODate()!;
    const q = quickDayFacts({ date, zone: place.zone, latitude: place.latitude, longitude: place.longitude, natalNakshatra, natalRashi });
    if (!q) continue;
    if (q.chandraGrade === "hard") {
      if (!out.some((d) => d.kind === "hold")) out.push({ date, kind: "hold" });
      continue;
    }
    if (q.weekday === 2 && !out.some((d) => d.kind === "repay")) {
      const w = q.good[0];
      out.push({ date, kind: "repay", start: w?.start, end: w?.end });
    }
    const scored = scoreDay(q);
    if (scored.scores.money >= 1.5 && q.good[0] && out.filter((d) => d.kind === "collect").length < 3) {
      out.push({ date, kind: "collect", start: q.good[0].start, end: q.good[0].end });
    }
  }
  return out.slice(0, 6);
}

export function buildForecast(c: Chart, now: number, place?: ForecastPlace): Forecast {
  const { md, ad, next } = period(c, now);
  const traits = starTraits(c.moonNak);
  const best = bestOpen(c, now);
  const ss = c.events.filter((e) => e.k === "sade_sati");
  const on = ss.some((e) => e.s <= now && now < e.e);
  const nxt = ss.find((e) => e.s > now) ?? null;
  const syllable = SYLLABLE[c.moonNak * 4 + (c.moonPada - 1)] ?? "";
  const star = (L: Loc) => NAK[L][c.moonNak] ?? NAK.en[c.moonNak]!;
  const rasi = (L: Loc) => SIGN[L][c.moonSign] ?? SIGN_EN[c.moonSign]!;
  const lagna = c.exact ? (L: Loc) => SIGN[L][c.lagna]! : null;
  const who = PLANET[md.lord], sub = PLANET[ad.lord];
  const remedies = (["en", "te", "hi"] as Loc[]).flatMap((L) => selectRemedies(c, now, L).phase.map((r: RemedyItem) => ({ day: r.day, text: r.text, kind: L })));
  const nextYear = nxt ? iso(nxt.s).slice(0, 4) : "";
  const months = monthRows(c, now);
  return {
    version: "forecast1",
    identity: {
      star: t(star("en"), star("te"), star("hi")),
      pada: c.moonPada,
      syllable,
      rasi: t(rasi("en"), rasi("te"), rasi("hi")),
      lagna: lagna ? t(lagna("en"), lagna("te"), lagna("hi")) : null,
      yoni: YONI[traits.yoni] ?? t(traits.yoni, traits.yoni, traits.yoni),
      gana: GANA[traits.gana] ?? t(traits.gana, traits.gana, traits.gana),
      essence: t(nakMeaning(NAK_EN[c.moonNak] ?? "", "en"), nakMeaning(NAK_EN[c.moonNak] ?? "", "te"), nakMeaning(NAK_EN[c.moonNak] ?? "", "hi")),
      line: t(
        `You are a ${star("en")}, pada ${c.moonPada}. Your Moon is in ${rasi("en")}.`,
        `మీ నక్షత్రం ${star("te")}, ${c.moonPada}వ పాదం. చంద్రుడు ${rasi("te")}లో ఉన్నాడు.`,
        `आपका नक्षत्र ${star("hi")} है, चरण ${c.moonPada}। चंद्र ${rasi("hi")} में हैं।`,
      ),
    },
    past: pastLines(c, now),
    running: {
      planet: who, sub, from: iso(ad.s), to: iso(ad.e),
      why: `${md.lord} / ${ad.lord}`,
      line: t(
        `${who.en} sets the wider chapter while ${sub.en} drives your day-to-day pace until ${iso(ad.e)}.`,
        `ఇప్పుడు ${who.te} పెద్ద దశ నడుస్తోంది; ${iso(ad.e)} వరకు రోజువారీ వేగాన్ని ${sub.te} నడిపిస్తున్నారు.`,
        `अभी ${who.hi} का बड़ा दौर चल रहा है और ${iso(ad.e)} तक रोज़ की रफ़्तार ${sub.hi} संभाल रहे हैं।`,
      ),
    },
    next: next ? {
      planet: PLANET[next.lord], from: iso(next.s), to: iso(next.e),
      line: t(
        `Next shift: ${PLANET[next.lord].en} takes over your day-to-day pace from ${iso(next.s)}.`,
        `తర్వాతి మలుపు: ${iso(next.s)} నుంచి ${PLANET[next.lord].te} మీ రోజువారీ వేగాన్ని నడిపిస్తారు.`,
        `अगला बदलाव: ${iso(next.s)} से ${PLANET[next.lord].hi} आपकी रोज़ की रफ़्तार संभालेंगे।`,
      ),
    } : null,
    bestWindow: best ? {
      from: iso(best.from), to: iso(best.to),
      why: "Guru supports while Shani is clear of your Moon",
      line: t(
        "Best stretch for money, a commitment, or a career move.",
        "డబ్బు, నిశ్చయం, లేదా ఉద్యోగ మార్పుకు బలమైన నెలలు.",
        "पैसे, निश्चय, या नौकरी बदलने का सबसे मज़बूत समय।",
      ),
    } : null,
    areas: AREAS.map((id) => ({ id, title: AREA_TITLE[id], ...areaLines(c, id, now, best, months) })),
    months,
    sadeSati: {
      on,
      nextFrom: nxt ? iso(nxt.s) : null,
      nextTo: nxt ? iso(nxt.e) : null,
      line: on
        ? t("Shani's long test is running. Steady effort pays; shortcuts do not.", "శని పెద్ద పరీక్ష నడుస్తోంది. నిలకడైన కష్టమే ఫలిస్తుంది, అడ్డదారులు కావు.", "शनि की लंबी परीक्षा चल रही है। स्थिर मेहनत फलती है, शॉर्टकट नहीं।")
        : t(
          nextYear ? `Shani's long test is not running. Your next one starts in ${nextYear}.` : "Shani's long test is not running.",
          nextYear ? `శని పెద్ద పరీక్ష ఇప్పుడు లేదు. తర్వాతిది ${nextYear}లో మొదలవుతుంది.` : "శని పెద్ద పరీక్ష ఇప్పుడు లేదు.",
          nextYear ? `शनि की लंबी परीक्षा अभी नहीं चल रही। अगली ${nextYear} में शुरू होती है।` : "शनि की लंबी परीक्षा अभी नहीं चल रही।",
        ),
    },
    remedies: remedies.filter((r) => r.kind === "en").map(({ day, text }) => ({ day, text, kind: "phase" })),
    moneyDays: place ? moneyDays(c, now, place) : [],
  };
}

function monthRows(c: Chart, now: number): MonthRow[] {
  const start = DateTime.fromMillis(now, { zone: "Asia/Kolkata" }).startOf("month");
  const rows: MonthRow[] = [];
  for (let i = 0; i < 12; i++) {
    const a = start.plus({ months: i });
    const b = a.plus({ months: 1 });
    const mid = a.plus({ days: 14 }).toMillis();
    const cells = {} as Record<AreaId, Cell>;
    for (const id of AREAS) cells[id] = cellOf(areaScore(c, id, mid));
    rows.push({ from: a.toISODate()!, to: b.toISODate()!, cells });
  }
  return rows;
}

export const FORECAST_VERSION = "forecast1";
