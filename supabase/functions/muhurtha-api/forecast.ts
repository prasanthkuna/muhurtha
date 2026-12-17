/**
 * Plain-language forecast. Every sentence the user reads names only planets, stars and rasis.
 * Dates, actions and precautions are computed here; the "why" line stays behind a tap.
 */
import { DateTime } from "luxon";
import { windows, type Grade } from "./classical.ts";
import { starTraits } from "./koota.ts";
import { nakMeaning } from "./meanings.ts";
import { type RemedyItem, selectRemedies } from "./remedy_engine.ts";
import { NAK_EN, nth, SIGN_EN, type Chart, type P, stayAt } from "./vedic_core.ts";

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
};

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
  career: t("Career", "ఉద్యోగం", "करियर"),
  relationship: t("Relationship", "బంధం", "रिश्ता"),
  children: t("Children", "పిల్లలు", "संतान"),
  health: t("Health", "ఆరోగ్యం", "सेहत"),
};

function areaLines(c: Chart, id: AreaId, now: number, best: { from: number; to: number } | null): { headline: Tri; lines: Line[]; doNow: Tri; avoid: Tri; remedy: Tri } {
  const nowScore = areaScore(c, id, now);
  const later = best ? areaScore(c, id, best.from + 86400000) : nowScore;
  const { ad } = period(c, now);
  const who = PLANET[ad.lord];
  const head = nowScore >= 1.2
    ? t(`${who.en} is helping this area right now.`, `ఇప్పుడు ${who.te} ఈ విషయానికి తోడుగా ఉన్నాడు.`, `अभी ${who.hi} इस विषय में साथ दे रहे हैं।`)
    : nowScore < 0
    ? t(`Go slow here until the next good window.`, `తర్వాతి మంచి సమయం వరకు ఇక్కడ నెమ్మదిగా వెళ్లండి.`, `अगली अच्छी अवधि तक यहाँ धीरे चलें।`)
    : t(`Steady, not a peak. Finish what is already open.`, `నిలకడగా ఉంది, శిఖరం కాదు. తెరిచిన పని ముగించండి.`, `स्थिर है, शिखर नहीं। जो खुला है उसे पूरा करें।`);
  const lines: Line[] = [{ strength: nowScore >= 1.2 ? "strong" : nowScore < 0 ? "watch" : "likely", text: head, why: `${id} score ${nowScore} under ${ad.lord}` }];
  if (best && later >= nowScore) {
    lines.push({
      strength: "strong", text: t(
        "Your strongest stretch for this starts in the window below.",
        "దీనికి మీ బలమైన కాలం కింద చూపిన సమయంలో మొదలవుతుంది.",
        "इसके लिए आपकी मज़बूत अवधि नीचे दी गई खिड़की में शुरू होती है।",
      ), from: iso(best.from), to: iso(best.to), why: `Guru and Shani both favourable ${iso(best.from)}`,
    });
  }
  const DO: Record<AreaId, Tri> = {
    money: t("Ask, invoice or collect on a Thursday or Friday this week.", "ఈ వారం గురువారం లేదా శుక్రవారం అడగండి, బిల్లు పంపండి, వసూలు చేయండి.", "इस हफ़्ते गुरुवार या शुक्रवार को माँगें, बिल भेजें या वसूली करें।"),
    career: t("Update your work and let results speak. Ask for a review inside the good window.", "పని చూపించండి. మంచి సమయంలోనే సమీక్ష అడగండి.", "काम दिखाएँ। समीक्षा अच्छी अवधि में ही माँगें।"),
    relationship: t("Say the warm thing out loud. Plan a commitment inside the good window.", "మంచి మాట బయటకు చెప్పండి. నిశ్చయం మంచి సమయంలో పెట్టుకోండి.", "अच्छी बात ज़ुबान पर लाएँ। निश्चय अच्छी अवधि में करें।"),
    children: t("If you are planning, the good window is the time to begin the effort.", "ప్లాన్ చేస్తుంటే, ప్రయత్నం మంచి సమయంలో మొదలుపెట్టండి.", "योजना हो तो कोशिश अच्छी अवधि में शुरू करें।"),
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
  for (const e of c.events) {
    if (e.e > now || e.s < c.birth || e.e < now - 25 * 365.25 * 86400000) continue;
    if (e.k === "sade_sati") out.push({ strength: "strong", from: iso(e.s), to: iso(e.e), why: "sade_sati", text: t("Those years asked twice the effort for the same result, and they built your stamina.", "ఆ ఏళ్లు ఒకే ఫలితానికి రెట్టింపు కష్టం అడిగాయి, మీ ఓపికను నిలబెట్టాయి.", "उन सालों ने एक ही नतीजे के लिए दोगुनी मेहनत माँगी, और आपकी सहनशक्ति बनाई।") });
    if (e.k === "s_return") out.push({ strength: "likely", from: iso(e.s), to: iso(e.e), why: "saturn_return", text: t("Responsibility jumped: work, a home, or family duties landed on you.", "బాధ్యత పెరిగింది: పని, ఇల్లు, లేదా ఇంటి పనులు మీ మీద పడ్డాయి.", "ज़िम्मेदारी बढ़ी: काम, घर, या घर के फ़र्ज़ आप पर आए।") });
    if (e.k === "ardhashtama") out.push({ strength: "likely", from: iso(e.s), to: iso(e.e), why: "ardhashtama", text: t("Home or your mother needed extra care, and peace at home was harder.", "ఇల్లు లేదా అమ్మకు ఎక్కువ శ్రద్ధ కావలసి వచ్చింది, ఇంట్లో ప్రశాంతత కష్టమైంది.", "घर या माँ को ज़्यादा ध्यान चाहिए था, और घर में शांति कठिन रही।") });
  }
  const md = c.mds.find((m) => m.s <= now && now < m.e);
  const prev = c.mds.filter((m) => m.e <= now).slice(-1)[0];
  if (prev && md && now - prev.e < 8 * 365.25 * 86400000) {
    out.push({ strength: "likely", from: iso(prev.e), to: iso(prev.e), why: `${prev.lord}_to_${md.lord}`, text: t("Life turned steadier and more meaningful around then.", "ఆ సమయంలో జీవితం నిలకడగా, అర్థవంతంగా మారింది.", "उस समय ज़िंदगी स्थिर और सार्थक हुई।") });
  }
  return out.slice(-5);
}

export function buildForecast(c: Chart, now: number): Forecast {
  const { md, ad, next } = period(c, now);
  const moon = c.planets.Moon;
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
  const gradeNow = (id: AreaId): Grade => cellOf(areaScore(c, id, now)) === "careful" ? "heavy" : "steady";
  void gradeNow;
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
        : t("Shani's long test is not running.", "శని యొక్క పెద్ద పరీక్ష ఇప్పుడు లేదు.", "शनि की लंबी परीक्षा अभी नहीं चल रही।"),
    },
    remedies: remedies.filter((r) => r.kind === "en").map(({ day, text }) => ({ day, text, kind: "phase" })),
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
