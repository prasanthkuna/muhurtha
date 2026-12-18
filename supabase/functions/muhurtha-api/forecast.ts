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

export type Line = { strength: Strength; text: Tri; from?: string; to?: string; why: string };
export type AreaForecast = { id: AreaId; title: Tri; headline: Tri; lines: Line[]; doNow: Tri; avoid: Tri; remedy: Tri };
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

function areaLines(c: Chart, id: AreaId, now: number, best: { from: number; to: number } | null): { headline: Tri; lines: Line[]; doNow: Tri; avoid: Tri; remedy: Tri } {
  const nowScore = areaScore(c, id, now);
  const { ad } = period(c, now);
  const pd = ad.pds.find((p) => p.s <= now && now < p.e) ?? null;
  const who = PLANET[ad.lord];
  const hard = futureHard(c, now);
  const earn = id === "money" ? earningStretch(c, now) : null;
  const HEAD_STRONG: Record<AreaId, Tri> = {
    money: t(
      `${who.en} opens your earning lane right now, so clear asks and finished deliverables convert into real income.`,
      `ఇప్పుడు ${who.te} మీ ఆదాయ మార్గాన్ని బలంగా నిలబెడుతున్నాడు; పూర్తి చేసిన పనికి తగిన ప్రతిఫలం స్పష్టంగా కనిపిస్తుంది.`,
      `अभी ${who.hi} आपकी कमाई के रास्ते को मज़बूत कर रहे हैं; पूरा किया गया काम सीधे आय में बदलता है।`,
    ),
    career: t(
      `${who.en} backs your standing at work right now — put your clearest work in front of decision-makers.`,
      `ఇప్పుడు ${who.te} మీ ఉద్యోగ ప్రతిష్ఠకు అండగా ఉన్నాడు; మీరు చేసిన ముఖ్యమైన పనిని పైఅధికారుల ముందు స్పష్టంగా ఉంచండి.`,
      `अभी ${who.hi} काम में आपकी साख का साथ दे रहे हैं; अपना सबसे ठोस काम निर्णय लेने वालों के सामने रखें।`,
    ),
    relationship: t(
      `${who.en} warms closeness and mutual trust right now, making honest talks land gently and clearly.`,
      `ఇప్పుడు ${who.te} బంధంలో నమ్మకాన్ని, ఆత్మీయతను పెంచుతున్నాడు; మనసు విప్పి మాట్లాడుకోవడానికి ఇది అనుకూలమైన సమయం.`,
      `अभी ${who.hi} रिश्तों में भरोसा और अपनापन बढ़ा रहे हैं; दिल की बात साफ़ और शांत तरीके से रखें।`,
    ),
    children: t(
      `${who.en} brings warmth and clear progress around children, learning, and family joy right now.`,
      `ఇప్పుడు ${who.te} పిల్లలు, చదువు, ఇంటి సంతోషాల విషయంలో మంచి పురోగతిని ఇస్తున్నాడు.`,
      `अभी ${who.hi} संतान, सीखने और पारिवारिक खुशी के क्षेत्र में साफ़ प्रगति दे रहे हैं।`,
    ),
    health: t(
      `${who.en} supports recovery and stamina right now — lock in the sleep and movement habits that keep you strong.`,
      `ఇప్పుడు ${who.te} మీ శక్తిని, ఆరోగ్య నిలకడను బలపరుస్తున్నాడు; నిద్ర, నడక అలవాట్లను క్రమంగా నిలబెట్టుకోండి.`,
      `अभी ${who.hi} आपकी ऊर्जा और सेहत की स्थिरता का साथ दे रहे हैं; नींद और सैर की नियमित आदत पक्की करें।`,
    ),
  };
  const HEAD_STEADY: Record<AreaId, Tri> = {
    money: t(
      `Income holds steady under ${who.en}, rewarding disciplined follow-through and clean tracking over bold new bets.`,
      `${who.te} ప్రభావంలో ఆదాయం నిలకడగా ఉంటుంది; కొత్త ప్రయోగాల కంటే పెండింగ్ లెక్కలు, పొదుపుపై దృష్టి పెట్టడం మేలు.`,
      `${who.hi} के दौर में आय स्थिर रहती है; नए जोखिम से ज़्यादा बकाया वसूली और हिसाब-किताब पर ध्यान फल देता है।`,
    ),
    career: t(
      `${who.en} makes this a builder's stretch at work: credit arrives late, yet finished visible work builds lasting authority.`,
      `${who.te} కాలంలో పనిలో గుర్తింపు కొంచెం ఆలస్యంగా వచ్చినా, పూర్తి చేసిన పని మీకు దీర్ఘకాలిక గౌరవాన్ని తెస్తుంది.`,
      `${who.hi} का यह दौर काम में नींव मज़बूत करने का है; श्रेय थोड़ा देर से आता है, पर ठोस काम स्थायी साख बनाता है।`,
    ),
    relationship: t(
      `Closeness grows through kept small promises rather than grand gestures right now — listen first before rushing to fix.`,
      `ఈ సమయంలో పెద్ద మాటల కంటే చిన్నచిన్న నమ్మకాలు నిలబెట్టుకోవడం ద్వారా బంధం బలపడుతుంది; పరిష్కారం చెప్పే ముందు ప్రశాంతంగా వినండి.`,
      `अभी बड़े वादों से ज़्यादा छोटे-छोटे निभाए गए वचन रिश्ता मज़बूत करते हैं; हल बताने से पहले शांत मन से सुनें।`,
    ),
    children: t(
      `Family and children thrive on unhurried presence right now; steady routines matter more than big plans.`,
      `పిల్లలు, కుటుంబ విషయాల్లో పెద్ద ప్రణాళికల కంటే మీరు ఇచ్చే ప్రశాంతమైన సమయం, రోజూ నిలకడగా ఉండే అలవాట్లే ఎక్కువ ఆనందాన్నిస్తాయి.`,
      `संतान और परिवार के लिए बड़ी योजनाओं से ज़्यादा आपका शांत समय और नियमित दिनचर्या असर दिखाती है।`,
    ),
    health: t(
      `Your body asks for steady pacing under ${who.en}: protect sleep, keep meals simple, and avoid pushing through fatigue.`,
      `${who.te} నడుస్తున్న ఈ కాలంలో శరీరం క్రమశిక్షణ కోరుకుంటుంది; నిద్రకు, సరళమైన ఆహారానికి ప్రాధాన్యం ఇవ్వండి.`,
      `${who.hi} के इस दौर में शरीर नियमित लय माँगता है; नींद बचाएँ, सादा भोजन रखें और थकान को नज़रअंदाज़ न करें।`,
    ),
  };
  const HEAD_SLOW: Record<AreaId, Tri> = {
    money: t(
      `Protect cash flow and avoid new debt under ${who.en}; tighten leaks now so you enter the next open window strong.`,
      `${who.te} ప్రభావంలో కొత్త అప్పులు, తొందరపాటు ఖర్చులు ఆపండి; ఇప్పుడు పొదుపు నిలబెట్టుకుంటే తర్వాతి మంచి సమయంలో బలంగా అడుగు వేస్తారు.`,
      `${who.hi} के दौर में नए कर्ज़ और जल्दबाज़ी के खर्च से बचें; अभी खर्च संभालना अगली अच्छी अवधि में बड़ा फायदा देगा।`,
    ),
    career: t(
      `Work feels heavier than usual under ${who.en}; stay patient, document your results, and hold big moves for the next open window.`,
      `${who.te} కాలంలో పని భారం కొంచెం ఎక్కువగా అనిపిస్తుంది; కోపంతో నిర్ణయాలు తీసుకోకుండా మీ ఫలితాలను నమోదు చేసుకుంటూ సరైన సమయం కోసం వేచి ఉండండి.`,
      `${who.hi} के इस दौर में काम का बोझ भारी लगता है; धैर्य रखें, अपने नतीजे लिखकर रखें और बड़ा बदलाव अगली खुली अवधि में करें।`,
    ),
    relationship: t(
      `Small misunderstandings flare faster right now; slow the pace, speak plainly, and leave sensitive talks for a calmer evening.`,
      `ఈ సమయంలో చిన్న అపార్థాలు త్వరగా పెరుగుతాయి; తొందరపడకుండా ప్రశాంతంగా మాట్లాడి, సున్నితమైన విషయాలను నింపాదిగా చర్చించండి.`,
      `अभी छोटी गलतफ़हमियाँ जल्दी बढ़ सकती हैं; गति धीमी रखें, साफ़ बोलें और संवेदनशील बातें शांत समय पर करें।`,
    ),
    children: t(
      `Give extra patience and gentle structure around children and family duties right now without forcing quick outcomes.`,
      `పిల్లలు, ఇంటి బాధ్యతల విషయంలో తొందరపడకుండా ఓపికతో, ప్రేమతో తోడుగా ఉండటం ఈ సమయంలో ఎంతో అవసరం.`,
      `संतान और पारिवारिक ज़िम्मेदारियों में अभी जल्दबाज़ी न करें; धैर्य और शांत साथ सबसे ज़्यादा काम आता है।`,
    ),
    health: t(
      `Do not ignore low energy or nagging stress right now — schedule a routine check-up and guard your rest hours.`,
      `అలసటను, చిన్న శారీరక ఇబ్బందులను నిర్లక్ష్యం చేయకండి; సాధారణ ఆరోగ్య పరీక్ష చేయించుకుని విశ్రాంతికి సమయం కేటాయించండి.`,
      `थकान या लगातार तनाव को अनदेखा न करें; नियमित जाँच कराएँ और आराम के घंटे सुरक्षित रखें।`,
    ),
  };
  const head = nowScore >= 1.2 ? HEAD_STRONG[id] : nowScore < 0 ? HEAD_SLOW[id] : HEAD_STEADY[id];
  const lines: Line[] = [{ strength: nowScore >= 1.2 ? "strong" : nowScore < 0 ? "watch" : "likely", text: head, why: `${PLANET[ad.lord].en} is handling the day to day` }];
  const span = (from: number, to: number) => ({ from: iso(from), to: iso(to) });
  if (best) {
    const copy: Record<AreaId, Tri> = {
      money: t("A pending payment, hike or gain comes through. Ask for it in this window.", "రావలసిన చెల్లింపు, జీతం పెంపు లేదా లాభం ఈ సమయంలో వస్తుంది. ఈ లోపు అడగండి.", "बकाया भुगतान, बढ़ोतरी या लाभ इस अवधि में आता है। इसी में माँगें।"),
      career: t("Best window to interview, switch, or ask for a review.", "ఉద్యోగం మార్చడానికి, సమీక్ష అడగడానికి ఇదే మంచి సమయం.", "साक्षात्कार, बदलाव, या समीक्षा माँगने का यही अच्छा समय है।"),
      relationship: t("Best time for marriage, an engagement, or renewing a bond.", "పెళ్లి, నిశ్చయం, లేదా బంధం తిరిగి బలపరచడానికి ఇదే సమయం.", "विवाह, सगाई, या रिश्ता मज़बूत करने का यही समय है।"),
      children: t("A supportive window if you want to begin the effort for a child.", "పిల్లల కోసం ప్రయత్నం మొదలుపెట్టాలనుకుంటే ఇది అనుకూల సమయం.", "संतान के लिए कोशिश शुरू करनी हो तो यह सहायक अवधि है।"),
      health: t("Use this window for a check-up and for building the daily walk.", "పరీక్షకు, రోజువారీ నడకను నిలబెట్టుకోవడానికి ఈ సమయం వాడుకోండి.", "जाँच और रोज़ की चाल के लिए यह अवधि इस्तेमाल करें।"),
    };
    lines.push({ strength: "strong", text: copy[id], ...span(best.from, best.to), why: "Guru supports, and Shani is not sitting hard from your Moon" });
  }
  if (earn) {
    lines.push({
      strength: "strong", ...span(earn.s, earn.e),
      why: `${PLANET[earn.lord].en} takes the day to day`,
      text: t("Your strongest earning years: income from your work and the people around you peaks.", "మీ బలమైన సంపాదన ఏళ్లు: పని నుంచి, చుట్టూ ఉన్నవారి నుంచి ఆదాయం ఎక్కువవుతుంది.", "आपके सबसे मज़बूत कमाई के साल: काम और आस-पास के लोगों से आय चरम पर होती है।"),
    });
  }
  if ((id === "money" || id === "health") && hard && hard.s > now) {
    lines.push({
      strength: "watch", ...span(hard.s, hard.e),
      why: "Shani moves into a hard place from your Moon",
      text: id === "money"
        ? t("Don't stand guarantee for anyone's loan, and don't take a new big debt.", "ఎవరి అప్పుకీ పూచీ వద్దు, కొత్త పెద్ద అప్పు వద్దు.", "किसी के कर्ज़ की ज़मानत नहीं, नया बड़ा कर्ज़ नहीं।")
        : t("Get a full check-up before this stretch. Slow issues surface then.", "ఈ కాలం ముందు పూర్తి పరీక్ష చేయించుకోండి. నెమ్మదిగా పెరిగే ఇబ్బందులు అప్పుడు కనిపిస్తాయి.", "इस अवधि से पहले पूरी जाँच करा लें। धीमी समस्याएँ तब दिखती हैं।"),
    });
  }
  if (id === "money") {
    lines.push({ strength: "watch", why: "Spending runs ahead of what is written down", text: t("Money leaks through things you don't track. Write down every spend you would notice tomorrow.", "లెక్క లేని ఖర్చుల్లో డబ్బు పోతుంది. రేపు గుర్తుండే ప్రతి ఖర్చు రాయండి.", "बिना हिसाब के खर्च में पैसा बहता है। कल याद रहे हर खर्च लिखें।") });
    lines.push({ strength: "avoid", why: "Shortcuts fight this chart", text: t("Quick-profit schemes and same-day trading. This chart rewards slow money.", "త్వరగా లాభం చూపే పథకాలు, రోజులోనే కొనడం-అమ్మడం. ఈ జాతకం నెమ్మది డబ్బుకు ఫలిస్తుంది.", "जल्दी मुनाफ़े की योजनाएँ और उसी दिन की खरीद-बिक्री। यह कुंडली धीमे पैसे को फलती है।") });
  }
  if (id === "career" && ad.lord === "Saturn") {
    lines.push({ strength: "strong", to: iso(ad.e), why: `${who.en} is in charge until then`, text: t("Work is heavy and credit is slow. Don't quit in anger before the good window.", "పని భారంగా ఉంటుంది, గుర్తింపు ఆలస్యం. మంచి సమయం ముందు కోపంతో వదలకండి.", "काम भारी है, श्रेय धीमा है। अच्छी अवधि से पहले गुस्से में न छोड़ें।") });
  }
  if (id === "relationship" && pd?.lord === "Mars") {
    lines.push({ strength: "watch", to: iso(pd.e), why: `${PLANET.Mars.en} colours these weeks`, text: t("Tempers run hot. Wait an hour before you answer in an argument.", "కోపం త్వరగా వస్తుంది. గొడవలో జవాబు ఇవ్వాలంటే ఒక గంట ఆగండి.", "गुस्सा जल्दी आता है। झगड़े में जवाब से पहले एक घंटा रुकें।") });
  }
  if (id === "relationship") {
    const seventh = c.sav[(c.lagna + 6) % 12] ?? 0;
    if (seventh >= 32) lines.push({ strength: "strong", why: "Partnership carries the highest strength in the chart", text: t("Your partner brings luck and good counsel into your life.", "మీ జీవితంలో అదృష్టం, మంచి ఆలోచన భాగస్వామి ద్వారా వస్తాయి.", "साथी आपके जीवन में भाग्य और अच्छी सलाह लाते हैं।") });
  }
  if (id === "health" && pd?.lord === "Mars") {
    lines.push({ strength: "watch", to: iso(pd.e), why: `${PLANET.Mars.en} colours these weeks`, text: t("Mind cuts, burns and the road. Drive carefully.", "కోతలు, కాలిన గాయాలు, రోడ్డు జాగ్రత్త. నెమ్మదిగా నడపండి.", "कटने, जलने और सड़क से बचें। धीरे चलाएँ।") });
  }
  const DO: Record<AreaId, Tri> = {
    money: t("Ask, invoice or collect on a Thursday or Friday this week.", "ఈ వారం గురువారం లేదా శుక్రవారం అడగండి, బిల్లు పంపండి, వసూలు చేయండి.", "इस हफ़्ते गुरुवार या शुक्रवार को माँगें, बिल भेजें या वसूली करें।"),
    career: t("Update your work and let the results speak. Ask for a review inside the good window.", "పని చూపించండి. మంచి సమయంలోనే సమీక్ష అడగండి.", "काम दिखाएँ। समीक्षा अच्छी अवधि में ही माँगें।"),
    relationship: t("Say the warm thing out loud. Keep a commitment inside the good window.", "మంచి మాట బయటకు చెప్పండి. నిశ్చయం మంచి సమయంలో పెట్టుకోండి.", "अच्छी बात ज़ुबान पर लाएँ। निश्चय अच्छी अवधि में करें।"),
    children: t("If you want this, begin the effort inside the good window.", "కావాలంటే ప్రయత్నం మంచి సమయంలో మొదలుపెట్టండి.", "चाहिए तो कोशिश अच्छी अवधि में शुरू करें।"),
    health: t("Walk daily. Book a full check before any heavy stretch.", "రోజూ నడవండి. భారం పెరిగే ముందు పూర్తి పరీక్ష చేయించుకోండి.", "रोज़ चलें। भारी अवधि से पहले पूरी जाँच करा लें।"),
  };
  const AVOID: Record<AreaId, Tri> = {
    money: t("No new big loan and no guarantee for anyone else's loan in a careful month.", "జాగ్రత్త నెలలో కొత్త పెద్ద అప్పు లేదు, ఎవరి అప్పుకీ పూచీ లేదు.", "सावधानी वाले महीने में नया बड़ा कर्ज़ नहीं, किसी की ज़मानत नहीं।"),
    career: t("Do not resign in anger during a careful stretch.", "జాగ్రత్త కాలంలో కోపంతో ఉద్యోగం వద్దు.", "सावधानी की अवधि में गुस्से में इस्तीफ़ा नहीं।"),
    relationship: t("Wait an hour before answering in a fight.", "గొడవలో జవాబు ఇవ్వాలంటే ఒక గంట ఆగండి.", "झगड़े में जवाब से पहले एक घंटा रुकें।"),
    children: t("Nothing here is a warning about having children. It is only about timing the effort.", "పిల్లలు కలగరని ఇది కాదు. ప్రయత్నం ఎప్పుడు మొదలుపెట్టాలో మాత్రమే.", "यह संतान न होने की बात नहीं। केवल कोशिश का समय है।"),
    health: t("This is tradition, not a diagnosis. See a doctor for any real symptom.", "ఇది సంప్రదాయం, వైద్యం కాదు. లక్షణం ఉంటే వైద్యుడిని చూడండి.", "यह परंपरा है, निदान नहीं। लक्षण हो तो डॉक्टर से मिलें।"),
  };
  const FIX: Record<AreaId, Tri> = {
    money: t("Friday: give white rice or sweets, or support a student's fees.", "శుక్రవారం తెల్ల బియ్యం లేదా తీపి పెట్టండి, లేదా ఒక విద్యార్థి ఫీజుకు సాయం చేయండి.", "शुक्रवार को सफ़ेद चावल या मिठाई दें, या किसी विद्यार्थी की फ़ीस में मदद करें।"),
    career: t("Sunday sunrise: offer water to Surya before the phone.", "ఆదివారం సూర్యోదయం: ఫోన్ ముందు సూర్యుడికి నీళ్లు ఇవ్వండి.", "रविवार सूर्योदय: फ़ोन से पहले सूर्य को जल दें।"),
    relationship: t("Monday: offer milk or water at a Shiva temple.", "సోమవారం శివాలయంలో పాలు లేదా నీళ్లు సమర్పించండి.", "सोमवार को शिव मंदिर में दूध या जल चढ़ाएँ।"),
    children: t("Thursday: feed children or support one child's schooling.", "గురువారం పిల్లలకు భోజనం పెట్టండి, లేదా ఒక పిల్లవాడి చదువుకు సాయం చేయండి.", "गुरुवार को बच्चों को भोजन दें, या एक बच्चे की पढ़ाई में मदद करें।"),
    health: t("Saturday: sesame-oil massage, and help an elder.", "శనివారం నువ్వుల నూనెతో మర్దన, మరియు ఒక పెద్దవారికి సాయం.", "शनिवार को तिल के तेल की मालिश, और एक बुज़ुर्ग की मदद।"),
  };
  return { headline: head, lines, doNow: DO[id], avoid: AVOID[id], remedy: FIX[id] };
}

function pastLines(c: Chart, now: number): Line[] {
  const out: Line[] = [];
  const cutoff = now - 25 * Y;
  for (const e of c.events) {
    if (e.e > now || e.s < c.birth || e.e < cutoff) continue;
    if (e.k === "sade_sati") out.push({ strength: "strong", from: iso(e.s), to: iso(e.e), why: "Shani crossed the signs around your Moon", text: t("Studies and early work took twice the effort for the same result. Those years built your work ethic.", "చదువు, తొలి పని ఒకే ఫలితానికి రెట్టింపు కష్టం అడిగాయి. ఆ ఏళ్లు మీ పని తత్వాన్ని నిలబెట్టాయి.", "पढ़ाई और शुरुआती काम ने एक ही नतीजे के लिए दोगुनी मेहनत माँगी। उन सालों ने आपकी काम की आदत बनाई।") });
    if (e.k === "s_return") out.push({ strength: "strong", from: iso(e.s), to: iso(e.e), why: "Shani returned to the sign it held at your birth", text: t("Responsibility jumped: work, a home, or family duties landed on you.", "బాధ్యత పెరిగింది: పని, ఇల్లు, లేదా ఇంటి పనులు మీ మీద పడ్డాయి.", "ज़िम्मेदारी बढ़ी: काम, घर, या घर के फ़र्ज़ आप पर आए।") });
    if (e.k === "ardhashtama") out.push({ strength: "likely", from: iso(e.s), to: iso(e.e), why: "Shani sat over home and your mother", text: t("Home or your mother needed extra care, and peace at home was harder.", "ఇల్లు లేదా అమ్మకు ఎక్కువ శ్రద్ధ కావలసి వచ్చింది, ఇంట్లో ప్రశాంతత కష్టమైంది.", "घर या माँ को ज़्यादा ध्यान चाहिए था, और घर में शांति कठिन रही।") });
  }
  let luck: Seg | null = null;
  for (const md of c.mds) for (const ad of md.ads) {
    if (ad.e > now || ad.s < cutoff || ad.e - ad.s < 200 * 86400000) continue;
    if ((ad.lord === "Venus" || ad.lord === "Jupiter") && (!luck || ad.e > luck.e)) luck = ad;
  }
  if (luck) {
    const p = PLANET[luck.lord];
    out.push({ strength: "strong", from: iso(luck.s), to: iso(luck.e), why: `${p.en} handled the day to day`, text: t(`A big step in work or a relationship. ${p.en} was in charge.`, `పనిలో లేదా బంధంలో ఒక పెద్ద అడుగు. ఆ రోజులు ${p.te} చూశాడు.`, `काम या रिश्ते में एक बड़ा कदम। वे दिन ${p.hi} संभाल रहे थे।`) });
  }
  const md = c.mds.find((m) => m.s <= now && now < m.e);
  const prev = c.mds.filter((m) => m.e <= now).slice(-1)[0];
  if (prev && md && now - prev.e < 8 * Y) {
    const pOld = PLANET[prev.lord], pNew = PLANET[md.lord];
    out.push({
      strength: "likely",
      from: iso(prev.e),
      to: iso(prev.e),
      why: `${pOld.en} handed the years to ${pNew.en}`,
      text: t(
        `${pOld.en} handed your years to ${pNew.en}, shifting the tone of daily life. What felt restless before gave way to steadier priorities, and the base you built in that turn still supports you today.`,
        `${pOld.te} కాలం ముగిసి ${pNew.te} ఏళ్లు మొదలైన ఆ మలుపు మీ జీవిత దిశను స్పష్టంగా మార్చింది. అప్పటి గందరగోళం తగ్గి నిలకడైన ప్రాధాన్యతలు ఏర్పడ్డాయి; ఆ సమయంలో మీరు వేసుకున్న పునాదే ఇప్పటికీ మిమ్మల్ని నిలబెడుతోంది.`,
        `${pOld.hi} का दौर पूरा होकर ${pNew.hi} के साल शुरू हुए और रोज़मर्रा की दिशा बदल गई। पहले की बेचैनी घटकर स्थिर प्राथमिकताओं में बदली, और उस मोड़ पर बनाई नींव आज भी आपका सहारा है।`,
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
        `${who.en}'s years are running, and ${sub.en} handles the day to day until ${iso(ad.e)}.`,
        `${who.te} ఏళ్లు నడుస్తున్నాయి. ${iso(ad.e)} వరకు రోజువారీ పనులు ${sub.te} చూస్తాడు.`,
        `${who.hi} के साल चल रहे हैं। ${iso(ad.e)} तक रोज़ का काम ${sub.hi} संभाल रहे हैं।`,
      ),
    },
    next: next ? {
      planet: PLANET[next.lord], from: iso(next.s), to: iso(next.e),
      line: t(
        `Next, ${PLANET[next.lord].en} takes the day to day, from ${iso(next.s)}.`,
        `తర్వాత ${iso(next.s)} నుంచి రోజువారీ పనులు ${PLANET[next.lord].te} చూస్తాడు.`,
        `इसके बाद ${iso(next.s)} से रोज़ का काम ${PLANET[next.lord].hi} संभालेंगे।`,
      ),
    } : null,
    bestWindow: best ? {
      from: iso(best.from), to: iso(best.to),
      why: "Guru supports, Shani is not in a hard sign from the Moon",
      line: t(
        "Best window for money, a commitment, or a job move.",
        "డబ్బు, నిశ్చయం, లేదా ఉద్యోగ మార్పుకు మంచి సమయం.",
        "पैसे, निश्चय, या नौकरी बदलने का अच्छा समय।",
      ),
    } : null,
    areas: AREAS.map((id) => ({ id, title: AREA_TITLE[id], ...areaLines(c, id, now, best) })),
    months: monthRows(c, now),
    sadeSati: {
      on,
      nextFrom: nxt ? iso(nxt.s) : null,
      nextTo: nxt ? iso(nxt.e) : null,
      line: on
        ? t("Shani's long test is running. Steady effort pays; shortcuts do not.", "శని యొక్క పెద్ద పరీక్ష నడుస్తోంది. నిలకడ కష్టం ఫలిస్తుంది, అడ్డదారులు కావు.", "शनि की लंबी परीक्षा चल रही है। स्थिर मेहनत फलती है, शॉर्टकट नहीं।")
        : t(
          nextYear ? `Shani's long test is not running. Your next one starts in ${nextYear}.` : "Shani's long test is not running.",
          nextYear ? `శని యొక్క పెద్ద పరీక్ష ఇప్పుడు లేదు. తర్వాతిది ${nextYear}లో మొదలవుతుంది.` : "శని యొక్క పెద్ద పరీక్ష ఇప్పుడు లేదు.",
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
