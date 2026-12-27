import { ALL_GRAHAS, toGrahaId, type GrahaId, type GrahaLang } from "@/components/celestial/graha-icon";
import type { Consultation } from "@/lib/consultation";
import type { Forecast } from "@/lib/forecast-types";
import type { V7Guide4, V7View } from "@/lib/v7";

export type LensId = "all" | "active" | "career" | "money" | "love" | "yogas";
export type Dignity = "exalted" | "own" | "friendly" | "neutral" | "enemy" | "debilitated";

export type ChartPlanet = {
  graha: GrahaId;
  sign: number; // 0 = Aries ... 11 = Pisces
  house: number; // 1 ... 12 from anchor (lagna or moon)
  degree?: number;
  retro: boolean;
  combust: boolean;
  dignity: Dignity;
  rules: number[]; // houses 1..12 ruled by this planet
  aspects: number[]; // houses 1..12 aspected by this planet (excluding own house)
};

export type DetectedYoga = {
  key: string;
  name: Record<GrahaLang, string>;
  planets: GrahaId[];
  houses: number[];
  summary: Record<GrahaLang, string>;
};

export type ChartModel = {
  lagna: number | null; // null if birth time unknown
  moon: number;
  anchor: number; // lagna ?? moon
  planets: ChartPlanet[];
  yogas: DetectedYoga[];
  activeMd: GrahaId | null;
  activeAd: GrahaId | null;
  activeHouses: number[];
  strongHouses: number[];
  transitHouse: number | null;
};

/* ---------- Parashari Vedic Constants ---------- */

export const SIGN_LORD: readonly GrahaId[] = [
  "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury",
  "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter",
];

const EXALTED_SIGN: Record<GrahaId, number> = {
  Sun: 0, Moon: 1, Mars: 9, Mercury: 5, Jupiter: 3, Venus: 11, Saturn: 6, Rahu: 1, Ketu: 7,
};

const DEBILITATED_SIGN: Record<GrahaId, number> = {
  Sun: 6, Moon: 7, Mars: 3, Mercury: 11, Jupiter: 9, Venus: 5, Saturn: 0, Rahu: 7, Ketu: 1,
};

const OWN_SIGNS: Record<GrahaId, number[]> = {
  Sun: [4], Moon: [3], Mars: [0, 7], Mercury: [2, 5], Jupiter: [8, 11], Venus: [1, 6], Saturn: [9, 10], Rahu: [10], Ketu: [7],
};

const FRIENDS: Record<GrahaId, GrahaId[]> = {
  Sun: ["Moon", "Mars", "Jupiter"],
  Moon: ["Sun", "Mercury"],
  Mars: ["Sun", "Moon", "Jupiter"],
  Mercury: ["Sun", "Venus"],
  Jupiter: ["Sun", "Moon", "Mars"],
  Venus: ["Mercury", "Saturn"],
  Saturn: ["Mercury", "Venus"],
  Rahu: ["Venus", "Saturn", "Mercury"],
  Ketu: ["Mars", "Jupiter", "Venus"],
};

const ENEMIES: Record<GrahaId, GrahaId[]> = {
  Sun: ["Venus", "Saturn"],
  Moon: [],
  Mars: ["Mercury"],
  Mercury: ["Moon"],
  Jupiter: ["Mercury", "Venus"],
  Venus: ["Sun", "Moon"],
  Saturn: ["Sun", "Moon", "Mars"],
  Rahu: ["Sun", "Moon", "Mars"],
  Ketu: ["Sun", "Moon", "Saturn"],
};

const COMBUST_ORB: Partial<Record<GrahaId, number>> = {
  Moon: 12, Mars: 17, Mercury: 13, Jupiter: 11, Venus: 9, Saturn: 15,
};

const SIGN_NAME_MAP: Record<string, number> = {
  aries: 0, mesha: 0, "మేషం": 0, "मेष": 0,
  taurus: 1, vrishabha: 1, vrushabha: 1, "వృషభం": 1, "वृषभ": 1,
  gemini: 2, mithuna: 2, "మిథునం": 2, "मिथुन": 2,
  cancer: 3, karka: 3, karkataka: 3, "కర్కాటకం": 3, "कर्क": 3,
  leo: 4, simha: 4, "సింహం": 4, "सिंह": 4,
  virgo: 5, kanya: 5, "కన్య": 5, "कन्या": 5,
  libra: 6, tula: 6, "తుల": 6, "तुला": 6,
  scorpio: 7, vrishchika: 7, vrischika: 7, "వృశ్చికం": 7, "वृश्चिक": 7,
  sagittarius: 8, dhanu: 8, dhanus: 8, "ధనుస్సు": 8, "धनु": 8,
  capricorn: 9, makara: 9, "మకరం": 9, "मकर": 9,
  aquarius: 10, kumbha: 10, "కుంభం": 10, "कुंभ": 10,
  pisces: 11, meena: 11, mina: 11, "మీనం": 11, "मीन": 11,
};

export function parseSignIndex(raw: string | number | null | undefined): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return ((Math.floor(raw) % 12) + 12) % 12;
  if (typeof raw !== "string" || !raw.trim()) return null;
  const s = raw.trim().toLowerCase();
  if (s in SIGN_NAME_MAP) return SIGN_NAME_MAP[s];
  for (const [k, v] of Object.entries(SIGN_NAME_MAP)) {
    if (s.includes(k)) return v;
  }
  return null;
}

export const signOfHouse = (anchor: number, house: number) => (anchor + house - 1 + 12) % 12;
export const houseOfSign = (anchor: number, sign: number) => ((sign - anchor + 12) % 12) + 1;
export const lordOfHouse = (anchor: number, house: number): GrahaId => SIGN_LORD[signOfHouse(anchor, house)];
export const countFrom = (fromHouse: number, n: number) => ((fromHouse - 1 + n - 1) % 12) + 1;

export function parashariAspects(graha: GrahaId, fromHouse: number): number[] {
  const offsets =
    graha === "Mars" ? [4, 7, 8] :
    graha === "Jupiter" ? [5, 7, 9] :
    graha === "Saturn" ? [3, 7, 10] :
    graha === "Rahu" || graha === "Ketu" ? [5, 7, 9] :
    [7];
  return offsets.map((n) => countFrom(fromHouse, n));
}

export function computeDignity(graha: GrahaId, sign: number, apiDignity?: string | null): Dignity {
  const api = (apiDignity ?? "").toLowerCase();
  if (api.includes("exalt") || sign === EXALTED_SIGN[graha]) return "exalted";
  if (api.includes("debilit") || sign === DEBILITATED_SIGN[graha]) return "debilitated";
  if (api.includes("own") || OWN_SIGNS[graha].includes(sign)) return "own";
  const lord = SIGN_LORD[sign];
  if (FRIENDS[graha].includes(lord)) return "friendly";
  if (ENEMIES[graha].includes(lord)) return "enemy";
  return "neutral";
}

/* ---------- Localized Vocabulary ---------- */

export const SIGNS_L: Record<GrahaLang, readonly string[]> = {
  en: ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"],
  te: ["మేషం", "వృషభం", "మిథునం", "కర్కాటకం", "సింహం", "కన్య", "తుల", "వృశ్చికం", "ధనుస్సు", "మకరం", "కుంభం", "మీనం"],
  hi: ["मेष", "वृषभ", "मिथुन", "कर्क", "सिंह", "कन्या", "तुला", "वृश्चिक", "धनु", "मकर", "कुंभ", "मीन"],
};

export const ROOMS_L: Record<GrahaLang, readonly string[]> = {
  en: ["Self", "Money", "Voice", "Home", "Joy", "Work", "Partner", "Change", "Luck", "Career", "Gains", "Rest"],
  te: ["నేను", "ధనం", "మాట", "ఇల్లు", "ఆనందం", "పని", "జీవిత భాగస్వామి", "మార్పు", "అదృష్టం", "వృత్తి", "లాభాలు", "విశ్రాంతి"],
  hi: ["स्वयं", "धन", "वाणी", "घर", "आनंद", "काम", "जीवनसाथी", "बदलाव", "भाग्य", "करियर", "लाभ", "विश्राम"],
};

export const SHORT_ROOMS_L: Record<GrahaLang, readonly string[]> = {
  en: ROOMS_L.en,
  te: ["నేను", "ధనం", "మాట", "ఇల్లు", "ఆనందం", "పని", "భాగస్వామి", "మార్పు", "అదృష్టం", "వృత్తి", "లాభాలు", "విశ్రాంతి"],
  hi: ROOMS_L.hi,
};

export const PNAME_L: Record<GrahaLang, Record<GrahaId, string>> = {
  en: { Sun: "Sun", Moon: "Moon", Mars: "Mars", Mercury: "Mercury", Jupiter: "Jupiter", Venus: "Venus", Saturn: "Saturn", Rahu: "Rahu", Ketu: "Ketu" },
  te: { Sun: "సూర్యుడు", Moon: "చంద్రుడు", Mars: "కుజుడు", Mercury: "బుధుడు", Jupiter: "గురువు", Venus: "శుక్రుడు", Saturn: "శని", Rahu: "రాహువు", Ketu: "కేతువు" },
  hi: { Sun: "सूर्य", Moon: "चंद्र", Mars: "मंगल", Mercury: "बुध", Jupiter: "गुरु", Venus: "शुक्र", Saturn: "शनि", Rahu: "राहु", Ketu: "केतु" },
};

export const LENS_LABEL_L: Record<GrahaLang, Record<LensId, string>> = {
  en: { all: "All", active: "Active Now", career: "Career", money: "Money", love: "Love", yogas: "Yogas" },
  te: { all: "అన్నీ", active: "ఇప్పుడు నడుస్తున్నవి", career: "వృత్తి", money: "ధనం", love: "ప్రేమ", yogas: "యోగాలు" },
  hi: { all: "सभी", active: "अभी सक्रिय", career: "करियर", money: "धन", love: "प्रेम", yogas: "योग" },
};

/* ---------- Yoga Detection ---------- */

const MAHAPURUSHA: Record<string, { key: string; name: Record<GrahaLang, string>; summary: Record<GrahaLang, string> }> = {
  Mars: {
    key: "ruchaka",
    name: { en: "Ruchaka Mahapurusha Yoga", te: "రుచక మహాపురుష యోగం", hi: "रुचक महापुरुष योग" },
    summary: {
      en: "Decisive courage, executive command, and physical stamina that peaks when you lead from the front.",
      te: "ధైర్యం, నాయకత్వ శక్తి, ముందుండి నడిపించే తత్వం స్పష్టంగా పనిచేస్తాయి.",
      hi: "निर्णायक साहस, नेतृत्व क्षमता और सामने से अगुवाई करने की ताकत साफ दिखती है।",
    },
  },
  Mercury: {
    key: "bhadra",
    name: { en: "Bhadra Mahapurusha Yoga", te: "భద్ర మహాపురుష యోగం", hi: "भद्र महापुरुष योग" },
    summary: {
      en: "Sharp pattern-recognition, persuasive speech, and commercial intelligence that turn ideas into leverage.",
      te: "చురుకైన ఆలోచన, మాటలోని స్పష్టత, వ్యాపార తెలివి మంచి ఫలితాలు ఇస్తాయి.",
      hi: "तेज़ समझ, प्रभावशाली वाणी और व्यावसायिक बुद्धि विचारों को परिणाम में बदलती है।",
    },
  },
  Jupiter: {
    key: "hamsa",
    name: { en: "Hamsa Mahapurusha Yoga", te: "హంస మహాపురుష యోగం", hi: "हंस महापुरुष योग" },
    summary: {
      en: "Grounded judgment, earned respect, and timely mentorship that open doors without force.",
      te: "సరైన విచక్షణ, గౌరవం, సమయానికి మంచి మార్గదర్శకత్వం సహజంగా అందుతాయి.",
      hi: "संतुलित विवेक, अर्जित सम्मान और सही समय पर मार्गदर्शन स्वाभाविक रूप से मिलता है।",
    },
  },
  Venus: {
    key: "malavya",
    name: { en: "Malavya Mahapurusha Yoga", te: "మాలవ్య మహాపురుష యోగం", hi: "मालव्य महापुरुष योग" },
    summary: {
      en: "Refined taste, magnetic warmth, and an instinct for beauty, comfort, and high-trust relationships.",
      te: "మంచి అభిరుచి, ఆకర్షణీయమైన ప్రవర్తన, సుఖం మరియు బలమైన బంధాలు ఏర్పడతాయి.",
      hi: "सुरुचि, स्वाभाविक आकर्षण और सुख-सुविधा तथा भरोसेमंद रिश्तों की समझ मिलती है।",
    },
  },
  Saturn: {
    key: "shasha",
    name: { en: "Shasha Mahapurusha Yoga", te: "శశ మహాపురుష యోగం", hi: "शश महापुरुष योग" },
    summary: {
      en: "Enduring authority built through systems, discipline, and outlasting shortcuts.",
      te: "క్రమశిక్షణ, స్థిరమైన పనితీరు ద్వారా దీర్ఘకాలిక అధికారం మరియు గుర్తింపు వస్తాయి.",
      hi: "अनुशासन, व्यवस्था और धैर्य से लंबे समय तक टिकने वाला अधिकार बनता है।",
    },
  },
};

function detectYogas(planets: ChartPlanet[], anchor: number): DetectedYoga[] {
  const byG = new Map(planets.map((p) => [p.graha, p]));
  const out: DetectedYoga[] = [];
  const seen = new Set<string>();
  const add = (y: DetectedYoga) => {
    if (seen.has(y.key)) return;
    seen.add(y.key);
    out.push(y);
  };

  // 1. Pancha Mahapurusha: strictly Mars/Mercury/Jupiter/Venus/Saturn in Kendra (1,4,7,10) AND own/exalted
  for (const g of ["Mars", "Mercury", "Jupiter", "Venus", "Saturn"] as const) {
    const p = byG.get(g);
    if (p && [1, 4, 7, 10].includes(p.house) && (p.dignity === "own" || p.dignity === "exalted")) {
      const m = MAHAPURUSHA[g];
      add({ key: m.key, name: m.name, planets: [g], houses: [p.house], summary: m.summary });
    }
  }

  // 2. Budhaditya: Sun + Mercury in same house
  const sun = byG.get("Sun");
  const mer = byG.get("Mercury");
  if (sun && mer && sun.house === mer.house) {
    add({
      key: "budhaditya",
      name: { en: "Budhaditya Yoga", te: "బుధాదిత్య యోగం", hi: "बुधादित्य योग" },
      planets: ["Sun", "Mercury"],
      houses: [sun.house],
      summary: {
        en: "Clarity meets authority—your ideas carry weight when you articulate them directly.",
        te: "స్పష్టమైన ఆలోచనకు అధికారం తోడవుతుంది—మీరు సూటిగా చెప్పిన మాటలకు విలువ పెరుగుతుంది.",
        hi: "स्पष्ट सोच के साथ नेतृत्व जुड़ता है—सीधे कही गई आपकी बात का असर बढ़ता है।",
      },
    });
  }

  // 3. Gajakesari: Jupiter in 1, 4, 7, or 10 from Moon
  const moon = byG.get("Moon");
  const jup = byG.get("Jupiter");
  if (moon && jup) {
    const dist = ((jup.house - moon.house + 12) % 12) + 1;
    if ([1, 4, 7, 10].includes(dist)) {
      add({
        key: "gajakesari",
        name: { en: "Gajakesari Yoga", te: "గజకేసరి యోగం", hi: "गजकेसरी योग" },
        planets: ["Jupiter", "Moon"],
        houses: Array.from(new Set([moon.house, jup.house])),
        summary: {
          en: "Emotional composure paired with wise judgment—people instinctively trust your counsel under pressure.",
          te: "మనసులోని స్థిరత్వం, వివేకం కలిసి ఉంటాయి—క్లిష్ట సమయాల్లో కూడా మీ సలహాకు విలువ ఉంటుంది.",
          hi: "मानसिक संतुलन और विवेक साथ चलते हैं—दबाव के समय भी लोग आपकी सलाह पर भरोसा करते हैं।",
        },
      });
    }
  }

  // 4. Dharma-Karmadhipati: 9th & 10th lords conjunct or in mutual reception
  const l9 = lordOfHouse(anchor, 9);
  const l10 = lordOfHouse(anchor, 10);
  if (l9 !== l10) {
    const p9 = byG.get(l9);
    const p10 = byG.get(l10);
    if (p9 && p10 && (p9.house === p10.house || (p9.house === 10 && p10.house === 9))) {
      add({
        key: "dharma_karma",
        name: { en: "Dharma-Karmadhipati Yoga", te: "ధర్మ-కర్మాధిపతి యోగం", hi: "धर्म-कर्माधिपति योग" },
        planets: [l9, l10],
        houses: Array.from(new Set([p9.house, p10.house, 9, 10])),
        summary: {
          en: "Purpose and career reinforce each other—meaningful work attracts visible rise and backing.",
          te: "విలువలు మరియు వృత్తి ఒకదానికొకటి బలం ఇస్తాయి—మంచి పని ద్వారా గుర్తింపు, ఉన్నతి వస్తాయి.",
          hi: "उद्देश्य और करियर एक-दूसरे को मजबूती देते हैं—सार्थक काम से बड़ी पहचान और प्रगति मिलती है।",
        },
      });
    }
  }

  // 5. Dhana Yoga: 2nd or 11th lord conjunct with 1st, 5th, 9th, or 10th lord
  const wealthLords = new Set([lordOfHouse(anchor, 2), lordOfHouse(anchor, 11)]);
  const pillarLords = new Set([lordOfHouse(anchor, 1), lordOfHouse(anchor, 5), lordOfHouse(anchor, 9), lordOfHouse(anchor, 10)]);
  for (const wl of wealthLords) {
    const pw = byG.get(wl);
    if (!pw) continue;
    for (const pl of pillarLords) {
      if (pl === wl) continue;
      const pp = byG.get(pl);
      if (pp && pp.house === pw.house) {
        add({
          key: "dhana",
          name: { en: "Dhana Yoga", te: "ధన యోగం", hi: "धन योग" },
          planets: [wl, pl],
          houses: Array.from(new Set([pw.house, 2, 11])),
          summary: {
            en: "Wealth-building channels tie directly into your core strengths—income compounds when you own your niche.",
            te: "ఆదాయ మార్గాలు మీ ప్రధాన బలంతో నేరుగా కలుస్తాయి—మీ ప్రత్యేకతపై దృష్టి పెడితే ధనం నిలకడగా పెరుగుతుంది.",
            hi: "धन के स्रोत आपकी मुख्य क्षमता से सीधे जुड़ते हैं—अपनी खासियत पर टिकने से आय लगातार बढ़ती है।",
          },
        });
        break;
      }
    }
  }

  // 6. Vipareeta Raja Yoga: 6/8/12 lord placed in 6/8/12
  for (const dh of [6, 8, 12] as const) {
    const dl = lordOfHouse(anchor, dh);
    const pd = byG.get(dl);
    if (pd && [6, 8, 12].includes(pd.house) && pd.house !== dh) {
      add({
        key: "vipareeta",
        name: { en: "Vipareeta Raja Yoga", te: "విపరీత రాజయోగం", hi: "विपरीत राजयोग" },
        planets: [dl],
        houses: [dh, pd.house],
        summary: {
          en: "Setbacks and delays tend to flip into unexpected breakthroughs once you stay steady through the first friction.",
          te: "మొదట్లో అడ్డంకులుగా కనిపించిన పరిస్థితులే, మీరు నిలకడగా ఉంటే అనూహ్యమైన మంచి మలుపుగా మారుతాయి.",
          hi: "शुरुआती अड़चनें और देरी, धैर्य बनाए रखने पर अचानक बड़े लाभ और मौके में बदल जाती हैं।",
        },
      });
      break;
    }
  }

  return out;
}

/* ---------- Extract ChartModel from live PWA data ---------- */

function isGuide4(g: unknown): g is V7Guide4 {
  return !!g && typeof g === "object" && "planets" in g && Array.isArray((g as V7Guide4).planets);
}

function resolveActiveDashas(v7?: V7View | null, forecast?: Forecast | null): { md: GrahaId | null; ad: GrahaId | null } {
  const guide = v7?.life?.guide;
  if (isGuide4(guide) && Array.isArray(guide.mds)) {
    const now = Date.now();
    const curMd =
      guide.mds.find((m) => m.section === "current") ??
      guide.mds.find((m) => Date.parse(m.start_iso) <= now && now < Date.parse(m.end_iso));
    if (curMd) {
      const curAd = curMd.ads?.find((a) => Date.parse(a.start_iso) <= now && now < Date.parse(a.end_iso)) ?? curMd.ads?.[0];
      return {
        md: toGrahaId(curMd.planet),
        ad: toGrahaId(curAd?.planet),
      };
    }
  }
  if (forecast?.running) {
    return {
      md: toGrahaId(forecast.running.planet?.en),
      ad: toGrahaId(forecast.running.sub?.en),
    };
  }
  return { md: null, ad: null };
}

function resolveTodayTransitHouse(v7?: V7View | null): number | null {
  const days = v7?.calendar?.days;
  if (!Array.isArray(days) || !days.length) return null;
  const now = new Date();
  const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const hit = days.find((d) => d.date === iso);
  return hit && hit.house >= 1 && hit.house <= 12 ? hit.house : null;
}

export function buildChartModelFromBook(book: Consultation, v7?: V7View | null, forecast?: Forecast | null): ChartModel {
  const lagna = typeof book.lagna === "number" ? ((book.lagna % 12) + 12) % 12 : null;
  const moon = typeof book.moon === "number" ? ((book.moon % 12) + 12) % 12 : 0;
  const anchor = lagna ?? moon;

  const sunRaw = book.planets.find((p) => toGrahaId(p.name) === "Sun");
  const sunLon = sunRaw && typeof sunRaw.degree === "number" ? sunRaw.sign * 30 + sunRaw.degree : null;

  const planets: ChartPlanet[] = [];
  for (const raw of book.planets) {
    const graha = toGrahaId(raw.name);
    if (!graha) continue;
    const sign = ((raw.sign % 12) + 12) % 12;
    const house = houseOfSign(anchor, sign);
    const rules = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter((h) => lordOfHouse(anchor, h) === graha);
    const aspects = parashariAspects(graha, house);
    let combust = false;
    const orb = COMBUST_ORB[graha];
    if (orb && sunLon !== null && typeof raw.degree === "number") {
      const pLon = sign * 30 + raw.degree;
      const diff = Math.abs(pLon - sunLon);
      const sep = Math.min(diff, 360 - diff);
      combust = sep <= orb;
    }
    planets.push({
      graha,
      sign,
      house,
      degree: typeof raw.degree === "number" ? raw.degree : undefined,
      retro: !!raw.retro,
      combust,
      dignity: computeDignity(graha, sign, raw.dignity),
      rules,
      aspects,
    });
  }

  return finalizeChartModel(lagna, moon, anchor, planets, v7, forecast);
}

export function extractChartModel(v7?: V7View | null, forecast?: Forecast | null): ChartModel | null {
  // 1. Prefer v7.book regardless of locale—astronomical positions are language-independent
  if (v7?.book && Array.isArray(v7.book.planets) && v7.book.planets.length === 9) {
    return buildChartModelFromBook(v7.book, v7, forecast);
  }

  // 2. Fallback: v7.life.guide (V7Guide4)
  const guide = v7?.life?.guide;
  if (isGuide4(guide) && guide.planets.length >= 7) {
    const lagna = guide.lagna_known === false ? null : parseSignIndex(guide.lagna);
    const moon = parseSignIndex(guide.moon_sign) ?? 0;
    const anchor = lagna ?? moon;
    const planets: ChartPlanet[] = [];
    for (const gp of guide.planets) {
      const graha = toGrahaId(gp.planet);
      if (!graha) continue;
      let sign = parseSignIndex(gp.sign);
      let house = typeof gp.house === "number" && gp.house >= 1 && gp.house <= 12 ? gp.house : null;
      if (sign === null && house !== null) sign = signOfHouse(anchor, house);
      if (house === null && sign !== null) house = houseOfSign(anchor, sign);
      if (sign === null || house === null) continue;
      const rules = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter((h) => lordOfHouse(anchor, h) === graha);
      const aspects = parashariAspects(graha, house);
      const rowsText = (gp.rows ?? []).map((r) => `${r.k} ${r.v}`).join(" ").toLowerCase();
      planets.push({
        graha,
        sign,
        house,
        retro: rowsText.includes("retro") || rowsText.includes("వక్ర"),
        combust: rowsText.includes("combust") || rowsText.includes("అస్తం"),
        dignity: computeDignity(graha, sign, rowsText),
        rules,
        aspects,
      });
    }
    if (planets.length >= 7) {
      return finalizeChartModel(lagna, moon, anchor, planets, v7, forecast);
    }
  }

  return null;
}

function finalizeChartModel(
  lagna: number | null,
  moon: number,
  anchor: number,
  planets: ChartPlanet[],
  v7?: V7View | null,
  forecast?: Forecast | null,
): ChartModel {
  // Ensure canonical order
  planets.sort((a, b) => ALL_GRAHAS.indexOf(a.graha) - ALL_GRAHAS.indexOf(b.graha));
  const yogas = detectYogas(planets, anchor);
  const { md, ad } = resolveActiveDashas(v7, forecast);
  const transitHouse = resolveTodayTransitHouse(v7);

  const activeSet = new Set<number>();
  for (const g of [md, ad]) {
    if (!g) continue;
    const p = planets.find((x) => x.graha === g);
    if (p) {
      activeSet.add(p.house);
      for (const rh of p.rules) activeSet.add(rh);
    }
  }
  if (transitHouse) activeSet.add(transitHouse);
  if (activeSet.size === 0) {
    // Fallback to lagna lord's house + 10th house so Active lens is never blank
    const l1 = planets.find((p) => p.graha === lordOfHouse(anchor, 1));
    if (l1) activeSet.add(l1.house);
    activeSet.add(10);
  }

  const strongSet = new Set<number>();
  for (const y of yogas) y.houses.forEach((h) => strongSet.add(h));
  for (const p of planets) {
    if (p.dignity === "exalted" || p.dignity === "own") strongSet.add(p.house);
  }

  return {
    lagna,
    moon,
    anchor,
    planets,
    yogas,
    activeMd: md,
    activeAd: ad,
    activeHouses: Array.from(activeSet).sort((a, b) => a - b),
    strongHouses: Array.from(strongSet).sort((a, b) => a - b),
    transitHouse,
  };
}

/* ---------- Lens House Mapping ---------- */

export function lensHouses(model: ChartModel, lens: LensId): number[] {
  switch (lens) {
    case "all":
      return [];
    case "active":
      return model.activeHouses;
    case "career": {
      const set = new Set<number>([10, 6]);
      const l10 = model.planets.find((p) => p.graha === lordOfHouse(model.anchor, 10));
      if (l10) set.add(l10.house);
      return Array.from(set);
    }
    case "money": {
      const set = new Set<number>([2, 11]);
      const l2 = model.planets.find((p) => p.graha === lordOfHouse(model.anchor, 2));
      const l11 = model.planets.find((p) => p.graha === lordOfHouse(model.anchor, 11));
      if (l2) set.add(l2.house);
      if (l11) set.add(l11.house);
      return Array.from(set);
    }
    case "love": {
      const set = new Set<number>([7, 5]);
      const l7 = model.planets.find((p) => p.graha === lordOfHouse(model.anchor, 7));
      const ven = model.planets.find((p) => p.graha === "Venus");
      if (l7) set.add(l7.house);
      if (ven) set.add(ven.house);
      return Array.from(set);
    }
    case "yogas": {
      const set = new Set<number>(model.strongHouses);
      if (set.size === 0) set.add(1);
      return Array.from(set);
    }
  }
}

/* ---------- Pro Jyotish Editorial Synthesis (EN / TE / HI) ---------- */

export type RoomStory = {
  head: string;
  why: string; // contains [[Sun]] and [[H1]]..[[H12]] tokens for interactive inline links
  shadow: string;
  lever: string;
  lord: GrahaId;
  lordHouse: number;
  occupants: ChartPlanet[];
  aspecting: GrahaId[];
};

export type PlanetStory = {
  job: string;
  doing: string;
  best: string;
  watch: string;
};

const ROOM_CORE: Record<GrahaLang, Record<number, { theme: string; watchBase: string; leverBase: string }>> = {
  en: {
    1: { theme: "how you walk into a room and set your pace", watchBase: "Taking every problem personally before stepping back to read the room.", leverBase: "Lead with your natural rhythm—when your energy is steady, everything else aligns faster." },
    2: { theme: "how you build savings, voice your value, and anchor family security", watchBase: "Under-pricing your work or letting emotional spending quietly drain momentum.", leverBase: "Tie your income to clear systems and speak your numbers plainly." },
    3: { theme: "your initiative, everyday courage, and how you pitch ideas", watchBase: "Starting three bold moves at once and leaving the last 20% unfinished.", leverBase: "Ship small, consistent wins—repetition turns your voice into real authority." },
    4: { theme: "your inner peace, home base, and emotional recharge", watchBase: "Carrying work tension into your private space until rest stops feeling restorative.", leverBase: "Protect one quiet daily anchor at home; your outer decisions sharpen when your base is calm." },
    5: { theme: "creative spark, conviction, romance, and what brings you joy", watchBase: "Over-analyzing a spark until the joy cools off, or chasing approval instead of craft.", leverBase: "Back one creative bet or personal passion consistently—your best instincts live here." },
    6: { theme: "daily craft, problem-solving, stamina, and beating friction", watchBase: "Letting routine obligations turn into quiet resentment or burnout.", leverBase: "Treat habits and health as leverage—your consistency here quietly outlasts louder rivals." },
    7: { theme: "committed partnerships, marriage, and high-trust agreements", watchBase: "Expecting a partner to read unspoken standards instead of naming them warmly.", leverBase: "Choose transparency over mind-reading; clear expectations make your bonds deeply loyal." },
    8: { theme: "deep reinvention, shared finances, and navigating sudden turns", watchBase: "Holding onto an old chapter past its expiry date out of caution.", leverBase: "Use turning points to prune what no longer fits—you emerge sharper after every reset." },
    9: { theme: "mentorship, big-picture vision, ethics, and timely fortune", watchBase: "Waiting for a perfect sign instead of testing your principles in the real world.", leverBase: "Stay close to wise mentors and higher learning; your luck responds to honest curiosity." },
    10: { theme: "public reputation, career peak, and the work people know you for", watchBase: "Measuring your entire worth by short-term applause or external titles.", leverBase: "Build visible, durable proof of work—substance here compounds into lasting respect." },
    11: { theme: "network leverage, long-term gains, and goals that scale", watchBase: "Spreading yourself thin across lukewarm circles instead of backing high-trust allies.", leverBase: "Invest in communities that share your standards; your biggest leaps arrive through people." },
    12: { theme: "rest, solitude, foreign links, and letting go of noise", watchBase: "Running on fumes until exhaustion forces a pause you could have chosen earlier.", leverBase: "Schedule intentional quiet and behind-the-scenes planning—your clearest breakthroughs form off-stage." },
  },
  te: {
    1: { theme: "మీ వ్యక్తిత్వం, ఆత్మవిశ్వాసం మరియు మీరు ముందుకు సాగే తీరు", watchBase: "ప్రతి విషయాన్ని మీపైనే వేసుకుని అనవసర ఒత్తిడి పెంచుకోవడం.", leverBase: "మీ సహజమైన వేగంతో నిలకడగా అడుగు వేయండి—మీరు స్థిరంగా ఉంటే మిగతా పనులు సులభంగా కుదురుతాయి." },
    2: { theme: "మీ పొదుపు, మాట విలువ మరియు కుటుంబ భద్రత", watchBase: "మీ శ్రమకు తగిన విలువ అడగకపోవడం లేదా ఆలోచించకుండా ఖర్చు చేయడం.", leverBase: "ఆదాయాన్ని స్పష్టమైన ప్రణాళికతో జత చేయండి; డబ్బు విషయాల్లో సూటిగా మాట్లాడండి." },
    3: { theme: "మీ చొరవ, ధైర్యం మరియు మీ ఆలోచనలను ముందుకు తీసుకెళ్లే తీరు", watchBase: "ఒకేసారి చాలా పనులు మొదలుపెట్టి చివరి దశలో వదిలేయడం.", leverBase: "చిన్నదైనా నిరంతరం పూర్తి చేయండి—ఆ నిలకడ మీ మాటకు బలాన్ని ఇస్తుంది." },
    4: { theme: "మీ మనశ్శాంతి, ఇల్లు మరియు అంతర్గత స్థిరత్వం", watchBase: "బయటి పని ఒత్తిడిని ఇంట్లోకి తీసుకురావడం వల్ల విశ్రాంతి తగ్గిపోవడం.", leverBase: "ఇంట్లో రోజుకొక ప్రశాంతమైన అలవాటును కాపాడుకోండి; మనసు కుదురుగా ఉంటే నిర్ణయాలు స్పష్టంగా ఉంటాయి." },
    5: { theme: "మీ సృజనాత్మకత, నమ్మకం, ప్రేమ మరియు సంతోషం", watchBase: "అతిగా ఆలోచించి ఉత్సాహాన్ని తగ్గించుకోవడం.", leverBase: "మీకు నిజంగా నచ్చిన ఒక సృజనాత్మక పనిపై స్థిరంగా సమయం పెట్టండి—అక్కడే మంచి ఫలితాలు వస్తాయి." },
    6: { theme: "మీ రోజువారీ పనితీరు, సమస్యల పరిష్కారం మరియు ఆరోగ్య నిలకడ", watchBase: "రోజువారీ బాధ్యతలు భారంగా మారి అలసట పెరగడం.", leverBase: "ఆరోగ్యం మరియు అలవాట్లను మీ బలంగా మార్చుకోండి—మీ ఓర్పు ఇతరుల కంటే మిమ్మల్ని ముందుంచుతుంది." },
    7: { theme: "మీ జీవిత భాగస్వామి, బలమైన బంధాలు మరియు పరస్పర నమ్మకం", watchBase: "మీ అంచనాలను స్పష్టంగా చెప్పకుండా అవతలి వారు అర్థం చేసుకోవాలని ఆశించడం.", leverBase: "మనసులోని మాటను సౌమ్యంగా, స్పష్టంగా పంచుకోండి—అది బంధాన్ని మరింత బలంగా ఉంచుతుంది." },
    8: { theme: "లోతైన మార్పులు, ఉమ్మడి ఆర్థిక విషయాలు మరియు కొత్త మలుపులు", watchBase: "కాలం చెల్లిన అలవాట్లు లేదా పరిస్థితులను భయంతో పట్టుకుని ఉండటం.", leverBase: "మార్పు వచ్చినప్పుడు పాత భారాన్ని వదిలేయండి—ప్రతి మలుపు తర్వాత మీరు మరింత స్పష్టంగా ఎదుగుతారు." },
    9: { theme: "మీ గురుబలం, దూరదృష్టి, విలువలు మరియు సమయానికి కలిసొచ్చే అదృష్టం", watchBase: "అన్నీ పూర్తిగా సిద్ధమయ్యే వరకు ఆగిపోయి మంచి అవకాశాన్ని ఆలస్యం చేయడం.", leverBase: "మంచి మార్గదర్శకులు, కొత్త నేర్చుకోవడం దగ్గరగా ఉంచుకోండి—నిజాయితీ ప్రయత్నానికి అదృష్టం తోడవుతుంది." },
    10: { theme: "మీ వృత్తి, గుర్తింపు మరియు సమాజంలో మీ పని విలువ", watchBase: "తాత్కాలిక ప్రశంసల మీదే మీ విలువను కొలుచుకోవడం.", leverBase: "కనిపించే, నిలబడే పనిని నిర్మించండి—ఇక్కడ నాణ్యత దీర్ఘకాలిక గౌరవాన్ని తెస్తుంది." },
    11: { theme: "మీ పరిచయాల బలం, దీర్ఘకాలిక లాభాలు మరియు పెద్ద లక్ష్యాలు", watchBase: "సరైన విలువ లేని పరిచయాల్లో సమయం వృథా చేయడం.", leverBase: "నమ్మకమైన వ్యక్తులతో కలిసి పనిచేయండి—మీ పెద్ద ఎదుగుదల సరైన మనుషుల ద్వారానే వస్తుంది." },
    12: { theme: "మీ విశ్రాంతి, ఏకాంత ఆలోచన, దూర ప్రాంత సంబంధాలు మరియు భారాలను వదిలేయడం", watchBase: "పూర్తిగా అలసిపోయే వరకు ఆగకుండా పనిచేస్తూ ఉండటం.", leverBase: "రోజులో కాస్త నిశ్శబ్ద సమయం కేటాయించుకోండి—మీ ఉత్తమ ఆలోచనలు ప్రశాంతతలోనే పుడతాయి." },
  },
  hi: {
    1: { theme: "आपका व्यक्तित्व, आत्मविश्वास और आगे बढ़ने की रफ़्तार", watchBase: "हर बात को निजी तौर पर लेकर अनावश्यक दबाव बढ़ा लेना।", leverBase: "अपनी स्वाभाविक लय से आगे बढ़ें—जब आप भीतर से स्थिर रहते हैं, तो बाकी काम आसानी से बनते हैं।" },
    2: { theme: "आपकी बचत, वाणी का असर और पारिवारिक सुरक्षा", watchBase: "अपने काम की सही कीमत न माँगना या भावनाओं में आकर खर्च बढ़ा देना।", leverBase: "आय को साफ व्यवस्था से जोड़ें और पैसों के मामलों में स्पष्ट बात करें।" },
    3: { theme: "आपकी पहल, रोज़मर्रा का साहस और विचारों को सामने रखने की कला", watchBase: "एक साथ कई काम शुरू करके आख़िरी हिस्से को अधूरा छोड़ देना।", leverBase: "छोटे लेकिन लगातार परिणाम पूरे करें—यही निरंतरता आपकी बात को वज़न देती है।" },
    4: { theme: "आपका मन का सुकून, घर और भीतर की स्थिरता", watchBase: "काम का तनाव घर तक ले आना जिससे विश्राम का असर कम हो जाए।", leverBase: "घर में एक शांत दैनिक नियम बचाकर रखें; भीतर की शांति से बाहर के फैसले पैने होते हैं।" },
    5: { theme: "आपकी रचनात्मकता, विश्वास, प्रेम और आनंद", watchBase: "ज्यादा सोच-विचार कर के अपने उत्साह को ठंडा कर लेना।", leverBase: "किसी एक रचनात्मक पहल या शौक को लगातार समय दें—आपकी सबसे अच्छी समझ यहीं से आती है।" },
    6: { theme: "आपका दैनिक अनुशासन, समस्याएँ सुलझाना और सेहत की मजबूती", watchBase: "रोज़ की ज़िम्मेदारियों को बोझ बनाकर थकान बढ़ा लेना।", leverBase: "सेहत और आदतों को अपनी ताकत बनाएँ—आपकी निरंतरता शोर मचाने वालों से आगे निकल जाती है।" },
    7: { theme: "आपका जीवनसाथी, साझेदारी और भरोसेमंद रिश्ते", watchBase: "अपनी उम्मीदें साफ न कहकर सामने वाले से अंदाज़ा लगाने की अपेक्षा करना।", leverBase: "मन की बात स्नेह और स्पष्टता से कहें—यही आपके रिश्तों को गहरा और टिकाऊ बनाती है।" },
    8: { theme: "गहरे बदलाव, साझा धन और अचानक आने वाले मोड़", watchBase: "जो अध्याय पूरा हो चुका है उसे डर की वजह से पकड़े रहना।", leverBase: "बदलाव के समय गैर-ज़रूरी बोझ छोड़ दें—हर नए मोड़ के बाद आप पहले से अधिक निखरते हैं।" },
    9: { theme: "मार्गदर्शन, बड़ी दृष्टि, मूल्य और सही समय पर साथ देने वाला भाग्य", watchBase: "परिपूर्ण संकेत के इंतज़ार में अच्छे मौके को टालते रहना।", leverBase: "अनुभवी मार्गदर्शकों और सीखने के करीब रहें—सच्ची जिज्ञासा से आपका भाग्य सक्रिय होता है।" },
    10: { theme: "आपकी प्रतिष्ठा, करियर की ऊँचाई और आपके काम की पहचान", watchBase: "अपनी पूरी कीमत केवल तात्कालिक तारीफ़ या पद से आँकना।", leverBase: "ठोस और दिखने वाला काम खड़ा करें—यहाँ गुणवत्ता ही स्थायी सम्मान दिलाती है।" },
    11: { theme: "आपका नेटवर्क, दीर्घकालिक लाभ और बड़े लक्ष्य", watchBase: "कमज़ोर संपर्कों में समय बिखेर देना।", leverBase: "विश्वसनीय और समान सोच वाले लोगों में निवेश करें—आपकी बड़ी छलांग लोगों के ज़रिए ही आती है।" },
    12: { theme: "विश्राम, एकांत चिंतन, विदेश संपर्क और व्यर्थ शोर छोड़ना", watchBase: "पूरी तरह थक जाने तक रुकने का इंतज़ार करना।", leverBase: "जानबूझकर शांत समय और पर्दे के पीछे की तैयारी रखें—आपके सबसे स्पष्ट विचार यहीं बनते हैं।" },
  },
};

const PLANET_STYLE: Record<GrahaLang, Record<GrahaId, { drive: string; best: string; watch: string }>> = {
  en: {
    Sun: { drive: "clarity, self-respect, and visible leadership", best: "Decisive warmth, clean boundaries, and earning trust without chasing it.", watch: "Letting pride turn a small disagreement into a standoff." },
    Moon: { drive: "emotional radar, intuition, and rhythm", best: "Deep empathy, quick social instinct, and knowing what people actually need.", watch: "Making permanent decisions during a temporary mood dip." },
    Mars: { drive: "speed, courage, and direct execution", best: "Cutting through hesitation and turning stalled plans into immediate action.", watch: "Pushing so hard for speed that you scorch goodwill along the way." },
    Mercury: { drive: "pattern-sense, wit, and sharp communication", best: "Translating complex problems into crisp plans, deals, and persuasive writing.", watch: "Over-thinking a simple move or scattering focus across too many tabs." },
    Jupiter: { drive: "wisdom, expansion, and protective judgment", best: "Seeing the five-year arc, attracting mentors, and growing through generosity.", watch: "Assuming goodwill alone will handle details that still need structure." },
    Venus: { drive: "harmony, craft, magnetism, and comfort", best: "Creating beauty, smooth diplomacy, and loyal relationships that enrich life.", watch: "Saying yes to keep the peace when a clean boundary is healthier." },
    Saturn: { drive: "structure, endurance, and compounding results", best: "Quiet mastery—building systems and credibility that nobody can rush or fake.", watch: "Being so harsh on yourself that progress feels slower than it really is." },
    Rahu: { drive: "unconventional ambition, hunger, and breakthrough energy", best: "Spotting emerging waves early and daring to build outside old scripts.", watch: "Chasing the next shiny peak before enjoying or consolidating the last win." },
    Ketu: { drive: "precision, detachment, and deep inner knowing", best: "Cutting straight to the essence and staying calm when everyone else panics.", watch: "Pulling away too abruptly from people or wins that still deserve your presence." },
  },
  te: {
    Sun: { drive: "స్పష్టత, ఆత్మగౌరవం మరియు నాయకత్వ బలం", best: "ధైర్యమైన నిర్ణయాలు, స్పష్టమైన సరిహద్దులు మరియు సహజమైన గౌరవం.", watch: "చిన్న విభేదంలో కూడా అహం అడ్డుపడి చర్చ ఆగిపోవడం." },
    Moon: { drive: "భావోద్వేగ అవగాహన, అంతర్దృష్టి మరియు మనసు లయ", best: "ఇతరుల మనసును త్వరగా అర్థం చేసుకోవడం మరియు సరైన స్పందన ఇవ్వడం.", watch: "తాత్కాలిక ఆందోళనలో దీర్ఘకాలిక నిర్ణయాలు తీసుకోవడం." },
    Mars: { drive: "వేగం, ధైర్యం మరియు సూటిగా పని పూర్తి చేయడం", best: "సంకోచాన్ని పక్కన పెట్టి ఆగిపోయిన పనులను వెంటనే ముందుకు తీసుకెళ్లడం.", watch: "తొందరపాటులో మాట కఠినమై సంబంధాల్లో ఒత్తిడి రావడం." },
    Mercury: { drive: "తెలివి, విశ్లేషణ మరియు స్పష్టమైన మాట", best: "క్లిష్టమైన విషయాలను సులభమైన ప్రణాళికగా మార్చి ఒప్పించగలగడం.", watch: "చిన్న విషయంపై అతిగా ఆలోచించి దృష్టి చెదరగొట్టుకోవడం." },
    Jupiter: { drive: "వివేకం, విస్తరణ మరియు సరైన మార్గదర్శకత్వం", best: "దూరదృష్టితో ఆలోచించడం, మంచి సలహాదారులను ఆకర్షించడం, గౌరవం పెంచుకోవడం.", watch: "అన్నీ బాగానే జరుగుతాయని వివరాలు, క్రమశిక్షణను వదిలేయడం." },
    Venus: { drive: "సౌమ్యత, అభిరుచి, ఆకర్షణ మరియు సుఖం", best: "మంచి కళాదృష్టి, మృదువైన సంభాషణ మరియు బలమైన బంధాలను నిర్మించడం.", watch: "అందరినీ సంతోషపెట్టాలని మీ సరిహద్దులను వదులుకోవడం." },
    Saturn: { drive: "క్రమశిక్షణ, ఓర్పు మరియు దీర్ఘకాలిక ఫలితాలు", best: "నిశ్శబ్దమైన నైపుణ్యం—ఎవరూ కదిలించలేని స్థిరమైన పునాది వేయడం.", watch: "మీపై మీరే అతిగా కఠినంగా ఉండి, సాధించిన ప్రగతిని గుర్తించకపోవడం." },
    Rahu: { drive: "కొత్త ఆలోచనలు, పెద్ద లక్ష్యాలు మరియు వేగవంతమైన మలుపులు", best: "కొత్త అవకాశాలను ముందుగానే పసిగట్టి పాత పరిమితులను దాటి ఎదగడం.", watch: "సాధించిన విజయాన్ని ఆస్వాదించకముందే మరొక పరుగు వెనుక పడటం." },
    Ketu: { drive: "సూక్ష్మదృష్టి, నిర్లిప్తత మరియు లోతైన అవగాహన", best: "అనవసర గందరగోళాన్ని వదిలి అసలు సారాంశాన్ని పట్టేయడం.", watch: "అవసరమైన చోట కూడా తొందరగా వెనక్కి తగ్గి దూరం పాటించడం." },
  },
  hi: {
    Sun: { drive: "स्पष्टता, आत्मसम्मान और नेतृत्व की ऊर्जा", best: "निर्णायक गर्मजोशी, साफ सीमाएँ और बिना दिखावे के अर्जित सम्मान।", watch: "छोटे मतभेद में स्वाभिमान को जिद बनने देना।" },
    Moon: { drive: "भावनात्मक समझ, अंतर्ज्ञान और मन की लय", best: "गहरी संवेदनशीलता और लोगों की अनकही ज़रूरत को तुरंत भाँप लेना।", watch: "अस्थायी मनोदशा में बड़े और स्थायी फैसले ले लेना।" },
    Mars: { drive: "गति, साहस और सीधा क्रियान्वयन", best: "झिझक तोड़कर रुके हुए कामों को तुरंत आगे बढ़ा देना।", watch: "जल्दबाज़ी में शब्दों की कठोरता से संबंधों पर दबाव डाल देना।" },
    Mercury: { drive: "तेज़ बुद्धि, विश्लेषण और प्रभावशाली संवाद", best: "जटिल बातों को सरल योजना और समझौतों में बदल देना।", watch: "सीधे कदम पर ज़्यादा सोच-विचार कर ध्यान बिखेर लेना।" },
    Jupiter: { drive: "विवेक, विस्तार और सही मार्गदर्शन", best: "लंबी तस्वीर देखना, अच्छे मार्गदर्शक पाना और उदारता से आगे बढ़ना।", watch: "अच्छी नीयत के भरोसे ज़रूरी विवरण और ढाँचा छोड़ देना।" },
    Venus: { drive: "संतुलन, सुरुचि, आकर्षण और सुख", best: "सौंदर्य बोध, मधुर कूटनीति और जीवन को समृद्ध करने वाले रिश्ते।", watch: "शांति बनाए रखने के लिए अपनी ज़रूरी सीमा से समझौता करना।" },
    Saturn: { drive: "अनुशासन, धैर्य और टिकाऊ परिणाम", best: "शांत महारत—ऐसी व्यवस्था और साख बनाना जिसे कोई जल्दी नहीं हिला सकता।", watch: "खुद के प्रति इतने सख्त हो जाना कि अपनी प्रगति भी कम लगे।" },
    Rahu: { drive: "बड़ी महत्वाकांक्षा, नयापन और तेज़ छलांग", best: "नई लहरों को पहले पहचानना और पुराने ढर्रे से बाहर कुछ बड़ा बनाना।", watch: "पिछली जीत को मजबूत किए बिना अगली चमक के पीछे भागना।" },
    Ketu: { drive: "पैनी स्पष्टता, वैराग्य और गहरी सूझ", best: "शोर हटाकर सीधे मूल बात पकड़ लेना और दबाव में शांत रहना।", watch: "जहाँ आपकी मौजूदगी ज़रूरी है वहाँ से अचानक पीछे हट जाना।" },
  },
};

function dignityPhrase(d: Dignity, retro: boolean, combust: boolean, lang: GrahaLang): string {
  const parts: string[] = [];
  if (d === "exalted") parts.push(lang === "te" ? "ఉచ్చ స్థితిలో బలంగా" : lang === "hi" ? "उच्च स्थिति में अत्यंत प्रबल" : "exalted and operating at peak clarity");
  else if (d === "own") parts.push(lang === "te" ? "స్వక్షేత్రంలో పూర్తి బలంతో" : lang === "hi" ? "स्वराशि में पूर्ण अधिकार के साथ" : "in its own sign with full authority");
  else if (d === "debilitated") parts.push(lang === "te" ? "నీచ స్థితిలో (అదనపు శ్రద్ధ కోరుతూ)" : lang === "hi" ? "नीच स्थिति में (अतिरिक्त साधना माँगते हुए)" : "in debilitation (asking for conscious calibration)");
  else if (d === "friendly") parts.push(lang === "te" ? "మిత్ర క్షేత్రంలో సౌకర్యంగా" : lang === "hi" ? "मित्र राशि में सहज" : "comfortably placed in a friendly sign");
  else if (d === "enemy") parts.push(lang === "te" ? "శత్రు క్షేత్రంలో కాస్త ఒత్తిడితో" : lang === "hi" ? "शत्रु राशि में थोड़ी चुनौती के साथ" : "working against the grain in an unfamiliar sign");

  if (retro) parts.push(lang === "te" ? "వక్రగతిలో లోతుగా ఆలోచిస్తూ" : lang === "hi" ? "वक्री होकर भीतर से गहन कार्य करते हुए" : "retrograde, turning its focus inward for revision");
  if (combust) parts.push(lang === "te" ? "సూర్యుడికి దగ్గరగా అస్తంగతమై" : lang === "hi" ? "सूर्य के निकट अस्त होकर" : "close to the Sun (combust), needing quiet space to be heard");

  return parts.join(lang === "en" ? ", " : ", ");
}

function joinTokens(tokens: string[], lang: GrahaLang): string {
  if (tokens.length <= 1) return tokens[0] ?? "";
  const conj = lang === "te" ? " మరియు " : lang === "hi" ? " और " : " and ";
  if (tokens.length === 2) return tokens[0] + conj + tokens[1];
  return tokens.slice(0, -1).join(", ") + conj + tokens[tokens.length - 1];
}

export function synthesizeRoomStory(model: ChartModel, house: number, lang: GrahaLang): RoomStory {
  const lord = lordOfHouse(model.anchor, house);
  const lordP = model.planets.find((p) => p.graha === lord)!;
  const lordHouse = lordP?.house ?? house;
  const occupants = model.planets.filter((p) => p.house === house);
  const aspecting = model.planets.filter((p) => p.house !== house && p.aspects.includes(house)).map((p) => p.graha);
  const roomYogas = model.yogas.filter((y) => y.houses.includes(house));

  const core = ROOM_CORE[lang][house];
  const rName = ROOMS_L[lang][house - 1];
  const lRoomName = ROOMS_L[lang][lordHouse - 1];
  const dom = occupants[0] ?? lordP;
  const domStyle = PLANET_STYLE[lang][dom.graha];

  // 1. Personal 1-line headline
  let head: string;
  if (occupants.length === 0) {
    if (lordHouse === house) {
      head =
        lang === "te" ? `మీ ${rName} గది తన అధిపతి బలంతో స్థిరంగా నడుస్తుంది.` :
        lang === "hi" ? `आपका ${rName} कमरा अपने स्वामी के बल से स्थिर चलता है।` :
        `Your ${rName} room runs on steady, self-directed footing.`;
    } else if ([1, 4, 5, 7, 9, 10, 11].includes(lordHouse)) {
      head =
        lang === "te" ? `మీ ${rName} ఫలితాలు నేరుగా ${lRoomName} ద్వారా బలంగా వస్తాయి.` :
        lang === "hi" ? `आपके ${rName} के परिणाम सीधे ${lRoomName} के ज़रिए मज़बूती से बनते हैं।` :
        `Your ${rName} room draws its momentum straight from ${lRoomName}.`;
    } else {
      head =
        lang === "te" ? `మీ ${rName} గది ఓర్పుతో, ${lRoomName} అనుభవాల ద్వారా మెరుగుపడుతుంది.` :
        lang === "hi" ? `आपका ${rName} कमरा धैर्य और ${lRoomName} के अनुभवों से निखरता है।` :
        `Your ${rName} room matures through ${lRoomName}—patience turns friction into leverage.`;
    }
  } else if (occupants.length === 1) {
    const p = occupants[0];
    const pN = PNAME_L[lang][p.graha];
    if (p.dignity === "exalted" || p.dignity === "own") {
      head =
        lang === "te" ? `${pN} ఇక్కడ బలంగా ఉండి మీ ${rName} గదిని ప్రధాన శక్తిగా మారుస్తోంది.` :
        lang === "hi" ? `${pN} यहाँ प्रबल होकर आपके ${rName} कमरे को बड़ी ताकत देता है।` :
        `${pN} anchors your ${rName} room at full strength—a natural pillar of your chart.`;
    } else if (p.dignity === "debilitated") {
      head =
        lang === "te" ? `${pN} ఇక్కడ మీ ${rName} గదిని సృజనాత్మకంగా, భిన్నమైన దారిలో నడిపిస్తోంది.` :
        lang === "hi" ? `${pN} आपके ${rName} कमरे को पारंपरिक ढर्रे से हटकर एक नए ढंग से गढ़ता है।` :
        `${pN} makes your ${rName} room an unconventional growth edge rather than a textbook script.`;
    } else {
      head =
        lang === "te" ? `${pN} మీ ${rName} గదికి ${PLANET_STYLE[lang][p.graha].drive} అందిస్తోంది.` :
        lang === "hi" ? `${pN} आपके ${rName} कमरे को ${PLANET_STYLE[lang][p.graha].drive} देता है।` :
        `${pN} gives your ${rName} room ${PLANET_STYLE[lang][p.graha].drive}.`;
    }
  } else {
    const names = joinTokens(occupants.map((o) => PNAME_L[lang][o.graha]), lang);
    head =
      lang === "te" ? `${names} కలిసి మీ ${rName} గదిని మీ జాతకంలో కీలక కేంద్రంగా మారుస్తున్నాయి.` :
      lang === "hi" ? `${names} मिलकर आपके ${rName} कमरे को कुंडली का प्रमुख केंद्र बनाते हैं।` :
      `${names} gather in your ${rName} room, making it one of your chart's loudest engines.`;
  }

  // 2. Why: the chart chain (fluid cause-and-effect with interactive [[Planet]] and [[H#]] links)
  const parts: string[] = [];
  if (occupants.length === 0) {
    const lDig = dignityPhrase(lordP.dignity, lordP.retro, lordP.combust, lang);
    if (lang === "te") {
      parts.push(`ఈ గది ${core.theme} సూచిస్తుంది. దీనికి అధిపతి అయిన [[${lord}]] [[H${lordHouse}]] లో${lDig ? ` (${lDig})` : ""} ఉండటం వల్ల, ఈ రెండు రంగాలు ఒకదానితో ఒకటి నేరుగా ముడిపడి పనిచేస్తాయి.`);
    } else if (lang === "hi") {
      parts.push(`यह कमरा ${core.theme} से जुड़ा है। इसके स्वामी [[${lord}]] का [[H${lordHouse}]] में${lDig ? ` (${lDig})` : ""} बैठना इस कमरे के नतीजों को सीधे [[H${lordHouse}]] के प्रयासों से जोड़ देता है।`);
    } else {
      parts.push(`This room governs ${core.theme}. Its ruler [[${lord}]] sits in [[H${lordHouse}]]${lDig ? ` (${lDig})` : ""}, which wires your ${rName.toLowerCase()} outcomes directly through what you build in [[H${lordHouse}]].`);
    }
  } else {
    const occTokens = occupants.map((o) => `[[${o.graha}]]`);
    const lead = occupants[0];
    const leadDig = dignityPhrase(lead.dignity, lead.retro, lead.combust, lang);
    if (occupants.length === 1) {
      if (lang === "te") {
        parts.push(`[[${lead.graha}]] ఇక్కడ${leadDig ? ` ${leadDig}` : ""} కూర్చుని ${core.theme}పై తన స్పష్టమైన ముద్ర వేస్తోంది.`);
      } else if (lang === "hi") {
        parts.push(`[[${lead.graha}]] यहाँ${leadDig ? ` ${leadDig}` : ""} बैठकर ${core.theme} पर अपनी सीधी छाप छोड़ता है।`);
      } else {
        parts.push(`[[${lead.graha}]] sits right inside this room${leadDig ? `, ${leadDig}` : ""}, directly shaping ${core.theme}.`);
      }
    } else {
      const pairStr = joinTokens(occTokens, lang);
      if (lang === "te") {
        parts.push(`${pairStr} ఈ గదిలో కలిసి కూర్చోవడం వల్ల ${core.theme} విషయంలో ఒకేసారి రెండు బలమైన ధోరణులు పనిచేస్తాయి—ఇది మీకు ప్రత్యేకమైన శక్తిని ఇస్తుంది.`);
      } else if (lang === "hi") {
        parts.push(`${pairStr} के एक साथ बैठने से ${core.theme} में कई ऊर्जाएँ एक ही मंच पर मिलती हैं—सही दिशा मिलने पर यहाँ बड़ा परिणाम बनता है।`);
      } else {
        parts.push(`${pairStr} share this room, blending their agendas directly into ${core.theme} so this area stays high-energy and impossible to ignore.`);
      }
    }
    if (lordHouse !== house) {
      if (lang === "te") {
        parts.push(`ఈ గది అధిపతి [[${lord}]] [[H${lordHouse}]] నుంచి దీన్ని నడిపిస్తూ, ఆ గది అనుభవాలతో దీన్ని కలుపుతోంది.`);
      } else if (lang === "hi") {
        parts.push(`कमरे का स्वामी [[${lord}]] इसे [[H${lordHouse}]] से संचालित करता है, इसलिए यहाँ की प्रगति [[H${lordHouse}]] से जुड़ी रहती है।`);
      } else {
        parts.push(`Its ruler [[${lord}]] steers the room from [[H${lordHouse}]], tying these two life areas together.`);
      }
    }
  }

  if (aspecting.length > 0) {
    const aspTokens = joinTokens(aspecting.map((g) => `[[${g}]]`), lang);
    if (lang === "te") {
      parts.push(`బయటి నుంచి ${aspTokens} దృష్టి ఈ గదిపై పడుతుండటంతో, సమయానుసారం కొత్త అవకాశాలు మరియు పరీక్షలు రెండూ కలుగుతాయి.`);
    } else if (lang === "hi") {
      parts.push(`बाहर से ${aspTokens} की दृष्टि इस कमरे पर पड़ रही है, जो समय-समय पर इसे सक्रिय करती और निखारती है।`);
    } else {
      parts.push(`From across the chart, ${aspTokens} cast a direct glance here, adding an extra layer of scrutiny and momentum whenever they activate.`);
    }
  }

  if (roomYogas.length > 0) {
    const y = roomYogas[0];
    if (lang === "te") {
      parts.push(`ఇక్కడ ${y.name.te} కూడా తోడవుతోంది: ${y.summary.te}`);
    } else if (lang === "hi") {
      parts.push(`यहाँ ${y.name.hi} भी सक्रिय है: ${y.summary.hi}`);
    } else {
      parts.push(`This room also participates in ${y.name.en}: ${y.summary.en}`);
    }
  }

  // 3. Shadow & Lever tailored to actual planet + room
  const shadow = occupants.length > 0 ? domStyle.watch : core.watchBase;
  const lever = occupants.length > 0 ? `${core.leverBase}` : core.leverBase;

  return {
    head,
    why: parts.join(" "),
    shadow,
    lever,
    lord,
    lordHouse,
    occupants,
    aspecting,
  };
}

export function synthesizePlanetStory(model: ChartModel, graha: GrahaId, lang: GrahaLang): PlanetStory {
  const p = model.planets.find((x) => x.graha === graha)!;
  const style = PLANET_STYLE[lang][graha];
  const ownedNames = p.rules.map((h) => ROOMS_L[lang][h - 1]);
  const sitRoom = ROOMS_L[lang][p.house - 1];
  const dig = dignityPhrase(p.dignity, p.retro, p.combust, lang);
  const companions = model.planets.filter((x) => x.house === p.house && x.graha !== graha).map((x) => x.graha);

  let job: string;
  if (ownedNames.length > 0) {
    const ownStr = joinTokens(ownedNames, lang);
    job =
      lang === "te" ? `మీ ${ownStr} విషయాలు చూసుకుంటుంది. ఇప్పుడు ${sitRoom} నుంచి పనిచేస్తోంది.` :
      lang === "hi" ? `आपके ${ownStr} कमरों का स्वामी—अभी ${sitRoom} कमरे से काम कर रहा है।` :
      `Runs your ${ownStr} ${ownedNames.length > 1 ? "rooms" : "room"}, operating from ${sitRoom}.`;
  } else {
    job =
      lang === "te" ? `${sitRoom} గదిలో ${style.drive} పెంచే ప్రత్యేక శక్తి.` :
      lang === "hi" ? `${sitRoom} कमरे में ${style.drive} को गहरा करने वाली शक्ति।` :
      `Amplifies ${style.drive} directly inside your ${sitRoom} room.`;
  }

  const doingParts: string[] = [];
  if (lang === "te") {
    doingParts.push(`[[H${p.house}]] లో${dig ? ` ${dig}` : ""} ఉండి, ${style.drive} ద్వారా ఫలితాలు ఇస్తోంది.`);
    if (companions.length) {
      doingParts.push(`ఇక్కడే ${joinTokens(companions.map((c) => `[[${c}]]`), lang)} తో కలిసి ఉండటం వల్ల వీరిద్దరి ప్రభావం కలిపి కనిపిస్తుంది.`);
    }
    if (p.aspects.length) {
      doingParts.push(`తన దృష్టితో ${joinTokens(p.aspects.map((h) => `[[H${h}]]`), lang)} గదులను కూడా నిరంతరం ప్రభావితం చేస్తోంది.`);
    }
  } else if (lang === "hi") {
    doingParts.push(`[[H${p.house}]] में${dig ? ` ${dig}` : ""} बैठकर यह ${style.drive} के ज़रिए परिणाम देता है।`);
    if (companions.length) {
      doingParts.push(`यहाँ ${joinTokens(companions.map((c) => `[[${c}]]`), lang)} के साथ होने से दोनों का असर एक साथ जुड़कर सामने आता है।`);
    }
    if (p.aspects.length) {
      doingParts.push(`अपनी दृष्टि से यह ${joinTokens(p.aspects.map((h) => `[[H${h}]]`), lang)} को भी लगातार दिशा देता है।`);
    }
  } else {
    doingParts.push(`Placed in [[H${p.house}]]${dig ? ` (${dig})` : ""}, it channels ${style.drive} into that arena.`);
    if (companions.length) {
      doingParts.push(`Sharing the room with ${joinTokens(companions.map((c) => `[[${c}]]`), lang)} blends their agendas into one storyline.`);
    }
    if (p.aspects.length) {
      doingParts.push(`Its direct glance also reaches ${joinTokens(p.aspects.map((h) => `[[H${h}]]`), lang)}, quietly shaping those rooms whenever its period runs.`);
    }
  }

  return {
    job,
    doing: doingParts.join(" "),
    best: style.best,
    watch: style.watch,
  };
}

export function synthesizeLensVerdict(model: ChartModel, lens: LensId, lang: GrahaLang): string {
  const lagnaSign = SIGNS_L[lang][model.anchor];
  const l1 = lordOfHouse(model.anchor, 1);
  const l1P = model.planets.find((p) => p.graha === l1)!;
  const l10 = lordOfHouse(model.anchor, 10);
  const l10P = model.planets.find((p) => p.graha === l10)!;
  const l2 = lordOfHouse(model.anchor, 2);
  const l2P = model.planets.find((p) => p.graha === l2)!;
  const l7 = lordOfHouse(model.anchor, 7);
  const l7P = model.planets.find((p) => p.graha === l7)!;

  switch (lens) {
    case "all": {
      const topYoga = model.yogas[0];
      if (lang === "te") {
        return `${lagnaSign} ${model.lagna !== null ? "లగ్నం" : "చంద్ర రాశి"}—మీ లగ్నాధిపతి ${PNAME_L.te[l1]} ${ROOMS_L.te[l1P.house - 1]} గదిలో ఉండి దిశను చూపిస్తోంది${topYoga ? ` · ${topYoga.name.te} బలంగా ఉంది` : ""}.`;
      }
      if (lang === "hi") {
        return `${lagnaSign} ${model.lagna !== null ? "लग्न" : "चंद्र राशि"}—आपके स्वामी ${PNAME_L.hi[l1]} ${ROOMS_L.hi[l1P.house - 1]} कमरे से दिशा तय करते हैं${topYoga ? ` · ${topYoga.name.hi} सक्रिय है` : ""}।`;
      }
      return `${lagnaSign} ${model.lagna !== null ? "rising" : "Moon chart"}—your chart ruler ${l1} steers from ${ROOMS_L.en[l1P.house - 1]}${topYoga ? `, backed by ${topYoga.name.en}` : ""}.`;
    }
    case "active": {
      if (model.activeMd && model.activeAd) {
        const mdN = PNAME_L[lang][model.activeMd];
        const adN = PNAME_L[lang][model.activeAd];
        const litNames = model.activeHouses.slice(0, 3).map((h) => ROOMS_L[lang][h - 1]);
        if (lang === "te") return `ప్రస్తుతం ${mdN}–${adN} దశ నడుస్తోంది—మీ ${joinTokens(litNames, "te")} గదులు ఇప్పుడు ప్రధానంగా పనిచేస్తున్నాయి.`;
        if (lang === "hi") return `अभी ${mdN}–${adN} दशा चल रही है—आपके ${joinTokens(litNames, "hi")} कमरे इस समय सबसे सक्रिय हैं।`;
        return `You're in ${mdN}–${adN} period—${joinTokens(litNames, "en")} are the rooms carrying live momentum right now.`;
      }
      if (lang === "te") return `ప్రస్తుతం మీ ${ROOMS_L.te[l1P.house - 1]} మరియు వృత్తి గదుల్లో కదలిక ఎక్కువగా ఉంది.`;
      if (lang === "hi") return `अभी आपके ${ROOMS_L.hi[l1P.house - 1]} और करियर कमरों में सबसे ज़्यादा हलचल है।`;
      return `Live momentum is centered around your ${ROOMS_L.en[l1P.house - 1]} and Career rooms right now.`;
    }
    case "career": {
      const h10Occ = model.planets.filter((p) => p.house === 10).map((p) => PNAME_L[lang][p.graha]);
      if (lang === "te") {
        return h10Occ.length
          ? `వృత్తి గదిలో ${joinTokens(h10Occ, "te")} ఉండి, దాని అధిపతి ${PNAME_L.te[l10]} ${ROOMS_L.te[l10P.house - 1]} నుంచి నడిపిస్తోంది.`
          : `మీ వృత్తి అధిపతి ${PNAME_L.te[l10]} ${ROOMS_L.te[l10P.house - 1]} గదిలో ఉంది—అక్కడి శ్రమ ద్వారానే ఎదుగుదల వస్తుంది.`;
      }
      if (lang === "hi") {
        return h10Occ.length
          ? `करियर कमरे में ${joinTokens(h10Occ, "hi")} बैठे हैं और स्वामी ${PNAME_L.hi[l10]} ${ROOMS_L.hi[l10P.house - 1]} से दिशा दे रहा है।`
          : `आपका करियर स्वामी ${PNAME_L.hi[l10]} ${ROOMS_L.hi[l10P.house - 1]} कमरे में है—प्रगति यहीं के काम से खुलती है।`;
      }
      return h10Occ.length
        ? `${joinTokens(h10Occ, "en")} sit directly in Career while its ruler ${l10} connects it to ${ROOMS_L.en[l10P.house - 1]}.`
        : `Career ruler ${l10} works from ${ROOMS_L.en[l10P.house - 1]}—your visible rise comes through that channel.`;
    }
    case "money": {
      const l11 = lordOfHouse(model.anchor, 11);
      const l11P = model.planets.find((p) => p.graha === l11)!;
      if (lang === "te") {
        return `ధన అధిపతి ${PNAME_L.te[l2]} ${ROOMS_L.te[l2P.house - 1]} లో, లాభ అధిపతి ${PNAME_L.te[l11]} ${ROOMS_L.te[l11P.house - 1]} లో ఉండి మీ ఆదాయ ప్రవాహాన్ని నడిపిస్తున్నాయి.`;
      }
      if (lang === "hi") {
        return `धन स्वामी ${PNAME_L.hi[l2]} ${ROOMS_L.hi[l2P.house - 1]} में और लाभ स्वामी ${PNAME_L.hi[l11]} ${ROOMS_L.hi[l11P.house - 1]} में बैठकर आपकी आय की दिशा तय करते हैं।`;
      }
      return `Money ruler ${l2} sits in ${ROOMS_L.en[l2P.house - 1]} while Gains ruler ${l11} works from ${ROOMS_L.en[l11P.house - 1]}—that's your wealth engine.`;
    }
    case "love": {
      const ven = model.planets.find((p) => p.graha === "Venus")!;
      if (lang === "te") {
        return `భాగస్వామి గది అధిపతి ${PNAME_L.te[l7]} ${ROOMS_L.te[l7P.house - 1]} లో, శుక్రుడు ${ROOMS_L.te[ven.house - 1]} లో ఉండి మీ బంధాల స్వభావాన్ని చూపుతున్నాయి.`;
      }
      if (lang === "hi") {
        return `जीवनसाथी के स्वामी ${PNAME_L.hi[l7]} ${ROOMS_L.hi[l7P.house - 1]} में और शुक्र ${ROOMS_L.hi[ven.house - 1]} में बैठकर आपके रिश्तों का मिज़ाज तय करते हैं।`;
      }
      return `Partner ruler ${l7} operates from ${ROOMS_L.en[l7P.house - 1]} while Venus sits in ${ROOMS_L.en[ven.house - 1]}—shaping how you bond.`;
    }
    case "yogas": {
      if (model.yogas.length > 0) {
        const names = model.yogas.slice(0, 2).map((y) => y.name[lang]).join(" · ");
        if (lang === "te") return `ఈ జాతకంలో ${names} గుర్తించబడ్డాయి—మెరుస్తున్న గదులను తాకి వాటి బలాన్ని చూడండి.`;
        if (lang === "hi") return `इस कुंडली में ${names} बन रहे हैं—चमकते कमरों को छूकर उनका असर देखें।`;
        return `Highlighted strengths: ${names}—tap any glowing room to see how they fire.`;
      }
      if (lang === "te") return `మీ జాతకంలో బలమైన గదులు మెరుస్తున్నాయి—ఒక్కో గదిని తాకి దాని ప్రత్యేకతను చూడండి.`;
      if (lang === "hi") return `आपकी कुंडली के मजबूत कमरे उभरे हुए हैं—किसी भी कमरे को छूकर उसकी ताकत देखें।`;
      return `Your highest-leverage rooms are highlighted—tap any glowing room to read its chain.`;
    }
  }
}

export type TourStep = {
  title: string;
  body: string;
  focusHouse?: number | null;
  focusPlanet?: GrahaId | null;
  focusLens?: LensId;
};

export function synthesizeTourSteps(model: ChartModel, lang: GrahaLang): TourStep[] {
  const lagnaSign = SIGNS_L[lang][model.anchor];
  const l1 = lordOfHouse(model.anchor, 1);
  const l1P = model.planets.find((p) => p.graha === l1)!;

  // Pick a real empty room in THIS user's chart (prefer 2, 7, 10, 5, 9, 11)
  const occupied = new Set(model.planets.map((p) => p.house));
  const emptyPref = [2, 7, 10, 5, 9, 11, 4, 3, 6, 8, 12, 1];
  const emptyH = emptyPref.find((h) => !occupied.has(h)) ?? 2;
  const emptyLord = lordOfHouse(model.anchor, emptyH);
  const emptyLordP = model.planets.find((p) => p.graha === emptyLord)!;

  const mdN = model.activeMd ? PNAME_L[lang][model.activeMd] : PNAME_L[lang][l1];
  const adN = model.activeAd ? PNAME_L[lang][model.activeAd] : null;

  if (lang === "te") {
    return [
      {
        title: `1. మీరు ఇక్కడ మొదలవుతారు · ${lagnaSign}`,
        body: `బంగారు రంగులో ఉన్న గది 1 (నేను) మీ జాతకానికి ప్రధాన ఆధారం. దీని అధిపతి ${PNAME_L.te[l1]} ${ROOMS_L.te[l1P.house - 1]} గదిలో కూర్చుని మీ జీవన శైలిని నడిపిస్తోంది.`,
        focusHouse: 1,
        focusPlanet: null,
        focusLens: "all",
      },
      {
        title: `2. ఖాళీ గది ఎప్పుడూ శూన్యం కాదు (${ROOMS_L.te[emptyH - 1]})`,
        body: `మీ ${ROOMS_L.te[emptyH - 1]} గదిలో ఏ గ్రహమూ లేదు—కానీ దీని అధిపతి ${PNAME_L.te[emptyLord]} ${ROOMS_L.te[emptyLordP.house - 1]} గదిలో ఉంది. ఏ ఖాళీ గదినైనా తాకితే ఆ సంబంధం వెంటనే కనిపిస్తుంది.`,
        focusHouse: emptyH,
        focusPlanet: null,
        focusLens: "all",
      },
      {
        title: `3. ఇప్పుడు నడుస్తున్న అధ్యాయం & ఫిల్టర్లు`,
        body: `ప్రస్తుతం ${adN ? `${mdN}–${adN}` : mdN} ప్రభావం నడుస్తోంది. పైన ఉన్న 'వృత్తి', 'ధనం', 'ప్రేమ' బటన్లను తాకి మీకు కావాల్సిన అంశాన్ని ఒక్క క్షణంలో చూడండి.`,
        focusHouse: null,
        focusPlanet: null,
        focusLens: "active",
      },
    ];
  }

  if (lang === "hi") {
    return [
      {
        title: `1. आप यहाँ से शुरू होते हैं · ${lagnaSign}`,
        body: `सुनहरे टैग वाला कमरा 1 (स्वयं) आपकी पूरी कुंडली का केंद्र है। इसके स्वामी ${PNAME_L.hi[l1]} ${ROOMS_L.hi[l1P.house - 1]} कमरे में बैठकर आपकी दिशा तय करते हैं।`,
        focusHouse: 1,
        focusPlanet: null,
        focusLens: "all",
      },
      {
        title: `2. खाली कमरा कभी खाली नहीं होता (${ROOMS_L.hi[emptyH - 1]})`,
        body: `आपके ${ROOMS_L.hi[emptyH - 1]} कमरे में कोई ग्रह नहीं बैठा—पर इसके स्वामी ${PNAME_L.hi[emptyLord]} ${ROOMS_L.hi[emptyLordP.house - 1]} कमरे से इसे चलाते हैं। किसी भी खाली कमरे को छूकर यह कड़ी देखें।`,
        focusHouse: emptyH,
        focusPlanet: null,
        focusLens: "all",
      },
      {
        title: `3. अभी का अध्याय और लाइफ-लेंस`,
        body: `अभी ${adN ? `${mdN}–${adN}` : mdN} का समय सक्रिय है। ऊपर दिए गए 'करियर', 'धन', 'प्रेम' फ़िल्टर छूकर एक नज़र में पूरा निचोड़ पढ़ें।`,
        focusHouse: null,
        focusPlanet: null,
        focusLens: "active",
      },
    ];
  }

  return [
    {
      title: `1. Start at your anchor · ${lagnaSign}`,
      body: `Room 1 (Self) with the gold corner tag is where your chart begins. Its ruler ${l1} sits in ${ROOMS_L.en[l1P.house - 1]}, setting the core tone for how you move through life.`,
      focusHouse: 1,
      focusPlanet: null,
      focusLens: "all",
    },
    {
      title: `2. Empty rooms aren't silent (${ROOMS_L.en[emptyH - 1]})`,
      body: `No planet sits inside your ${ROOMS_L.en[emptyH - 1]} room—instead, its ruler ${emptyLord} runs it from ${ROOMS_L.en[emptyLordP.house - 1]}. Tap any empty room to trace its live ruler chain.`,
      focusHouse: emptyH,
      focusPlanet: null,
      focusLens: "all",
    },
    {
      title: `3. Follow what's live right now`,
      body: `${adN ? `${mdN}–${adN}` : mdN} is lighting up specific rooms today. Use the Career, Money, Love, and Yogas pills above to isolate any life question in one tap.`,
      focusHouse: null,
      focusPlanet: null,
      focusLens: "active",
    },
  ];
}
