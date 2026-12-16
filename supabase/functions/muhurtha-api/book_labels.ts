/**
 * Deterministic, language-correct labels for the natal reading: evidence chips (the technical layer behind a
 * plain-language card) and plain explanations of yogas. Nothing here calls a model, so English and Telugu
 * always describe exactly the same chart facts.
 */
import { NAK_EN, SIGN_EN, type Chart, type P } from "./vedic_core.ts";

export type Lang = "en" | "te";
export type Chip = { id: string; label: string; houses: number[]; planets: P[] };
export type BookYoga = { key: string; name: string; planets: P[]; houses: number[]; meaning: string; rule: string; limit: string | null };

export const PLANET_TE: Record<P, string> = {
  Sun: "సూర్యుడు", Moon: "చంద్రుడు", Mars: "కుజుడు", Mercury: "బుధుడు", Jupiter: "గురువు",
  Venus: "శుక్రుడు", Saturn: "శని", Rahu: "రాహువు", Ketu: "కేతువు",
};
export const SIGN_TE_LIST = ["మేషం", "వృషభం", "మిథునం", "కర్కాటకం", "సింహం", "కన్య", "తుల", "వృశ్చికం", "ధనుస్సు", "మకరం", "కుంభం", "మీనం"];
export const NAK_TE_LIST = ["అశ్విని", "భరణి", "కృత్తిక", "రోహిణి", "మృగశిర", "ఆరుద్ర", "పునర్వసు", "పుష్యమి", "ఆశ్లేష", "మఖ", "పుబ్బ", "ఉత్తర", "హస్త", "చిత్త", "స్వాతి", "విశాఖ", "అనూరాధ", "జ్యేష్ఠ", "మూల", "పూర్వాషాఢ", "ఉత్తరాషాఢ", "శ్రవణం", "ధనిష్ఠ", "శతభిషం", "పూర్వాభాద్ర", "ఉత్తరాభాద్ర", "రేవతి"];

const planet = (p: P, L: Lang) => L === "te" ? PLANET_TE[p] : p;
const sign = (s: number, L: Lang) => L === "te" ? SIGN_TE_LIST[s] : SIGN_EN[s];
const house = (h: number, L: Lang) => L === "te" ? `${h}వ భావం` : `house ${h}`;
const DIGNITY: Record<Lang, Record<string, string>> = {
  en: { own: "own sign", exalted: "exalted", moolatrikona: "strong home sign", debilitated: "debilitated", friendly: "friend's sign", enemy: "rival's sign" },
  te: { own: "స్వక్షేత్రం", exalted: "ఉచ్చ", moolatrikona: "మూలత్రికోణం", debilitated: "నీచ", friendly: "మిత్రక్షేత్రం", enemy: "శత్రుక్షేత్రం" },
};
const planetKey = (id: string): P | null => {
  const name = id.slice(2);
  return (Object.keys(PLANET_TE) as P[]).find(p => p.toLowerCase() === name) ?? null;
};

/** One chip per evidence id: what the chart literally says, plus the houses and planets to highlight. */
export function evidenceChip(c: Chart, id: string, L: Lang): Chip | null {
  if (id === "lagna") return { id, label: (L === "te" ? "లగ్నం · " : "Ascendant · ") + sign(c.lagna, L), houses: [1], planets: [] };
  if (id === "star") return {
    id, houses: [c.planets.Moon.house], planets: ["Moon"],
    label: L === "te" ? `జన్మ నక్షత్రం · ${NAK_TE_LIST[c.moonNak]}, ${c.moonPada}వ పాదం` : `Moon star · ${NAK_EN[c.moonNak]}, pada ${c.moonPada}`,
  };
  if (id.startsWith("p:")) {
    const p = planetKey(id);
    if (!p) return null;
    const f = c.planets[p], dig = DIGNITY[L][f.dignity];
    return { id, houses: [f.house], planets: [p], label: [planet(p, L), sign(f.sign, L), house(f.house, L), dig].filter(Boolean).join(" · ") };
  }
  if (/^h\d+$/.test(id)) {
    const h = Number(id.slice(1)), lord = c.lords[h];
    if (!lord) return null;
    const lh = c.planets[lord].house;
    return { id, houses: [...new Set([h, lh])], planets: [lord],
      label: L === "te" ? `${h}వ భావం · అధిపతి ${planet(lord, L)} (${lh}వ భావంలో)` : `House ${h} · ruled by ${lord} in house ${lh}` };
  }
  if (id.startsWith("cycle:")) {
    const path = id.slice(6).split("-").map(Number).filter(n => n >= 1 && n <= 12);
    return { id, houses: path, planets: [], label: (L === "te" ? "అధిపతుల గొలుసు · భావాలు " : "Ruler chain · houses ") + path.join(" → ") };
  }
  if (id.startsWith("y:")) {
    const y = c.yogas.find(x => x.key === id.slice(2));
    return y ? { id, houses: [...new Set(y.houses)], planets: y.planets, label: yogaName(y.key, y.planets, L, y.name) } : null;
  }
  return null;
}
export const evidenceChips = (c: Chart, ids: string[], L: Lang, max = 4): Chip[] =>
  [...new Set(ids)].map(id => evidenceChip(c, id, L)).filter((x): x is Chip => !!x).slice(0, max);

// ------------------------------------------------------------------ yogas
const NAMES_TE: Record<string, string> = {
  gajakesari: "గజకేసరి యోగం", budha_aditya: "బుధాదిత్య యోగం", chandra_mangala: "చంద్రమంగళ యోగం",
  yogakaraka: "యోగకారక గ్రహం", raja: "రాజయోగం", dhana: "ధనయోగం", vipareeta: "విపరీత రాజయోగం",
  parivartana: "పరివర్తన యోగం", neecha_bhanga: "నీచభంగం", kemadruma: "కేమద్రుమ యోగం",
};
const MAHAPURUSHA_TE: Partial<Record<P, string>> = { Saturn: "శశ", Jupiter: "హంస", Mercury: "భద్ర", Venus: "మాలవ్య", Mars: "రుచక" };
const kindOf = (key: string) => key.split(":")[0];

export function yogaName(key: string, planets: P[], L: Lang, english: string) {
  const kind = kindOf(key);
  if (L === "en") return english;
  return kind === "mahapurusha" ? `${MAHAPURUSHA_TE[planets[0]] ?? ""} యోగం`.trim() : NAMES_TE[kind] ?? english;
}

const MEANING: Record<string, Record<Lang, string>> = {
  gajakesari: {
    en: "Good judgement and a steady reputation tend to grow around you over time, especially while you keep learning.",
    te: "మీ విచక్షణకు, మంచి పేరుకు కాలం గడిచేకొద్దీ బలం వస్తుంది. నేర్చుకోవడం ఆపకపోతే ఇది మరింత కనిపిస్తుంది.",
  },
  budha_aditya: {
    en: "Your word carries more weight when you can explain why one option works better than another.",
    te: "ఒక ఆలోచన కంటే మరొకటి ఎందుకు మెరుగో వివరించగలిగినప్పుడు మీ మాటకు విలువ పెరుగుతుంది.",
  },
  chandra_mangala: {
    en: "There is little distance between what you feel and what you do. You work hard for what genuinely matters to you.",
    te: "మీ భావాలకూ చేతలకూ మధ్య దూరం తక్కువ. మనసుకు నచ్చినదాని కోసం మీరు నిజంగా కష్టపడతారు.",
  },
  yogakaraka: {
    en: "One planet works doubly in your favour, supporting both stability and good fortune. Its themes tend to help more than they hinder.",
    te: "ఈ గ్రహం మీకు రెండు విధాలుగా తోడుగా నిలుస్తుంది. స్థిరత్వానికీ, అదృష్టానికీ ఇది సహాయపడుతుంది.",
  },
  raja: {
    en: "Two parts of your chart that carry purpose and authority support each other. Committing to one path tends to raise your standing.",
    te: "మీ జాతకంలో లక్ష్యాన్నీ, అధికారాన్నీ సూచించే రెండు అంశాలు ఒకదానికొకటి తోడుగా ఉన్నాయి. ఒక దారిని నిశ్చయించుకుంటే మీ స్థానం బలపడుతుంది.",
  },
  dhana: {
    en: "The parts of your chart tied to earning and gains support each other. Steady effort tends to turn into resources.",
    te: "సంపాదనకూ లాభాలకూ సంబంధించిన అంశాలు ఒకదానికొకటి తోడుగా ఉన్నాయి. క్రమమైన కృషి నెమ్మదిగా వనరులుగా మారుతుంది.",
  },
  vipareeta: {
    en: "Setbacks tend to turn into strength here. A difficulty in one area can clear the way in another.",
    te: "ఒక చోట కష్టం ఎదురైతే మరొక చోట దారి సులభమవుతుంది. ఎదురుదెబ్బలే మీకు బలంగా మారే అవకాశం ఉంది.",
  },
  parivartana: {
    en: "Two areas of life exchange support. Progress in one tends to lift the other.",
    te: "జీవితంలోని రెండు రంగాలు ఒకదానికొకటి మద్దతు ఇస్తాయి. ఒకదాంట్లో పురోగతి మరొకదాన్ని ముందుకు నడిపిస్తుంది.",
  },
  neecha_bhanga: {
    en: "A weak spot in your chart has a built-in remedy, so it behaves better than its first reading suggests. It does not disappear.",
    te: "మీ జాతకంలో బలహీనంగా కనిపించే చోట దానికి ఉపశమనం కూడా ఉంది. అందుకే అది మొదట అనిపించినంత ఇబ్బంది పెట్టదు, కానీ పూర్తిగా మాయం కాదు.",
  },
  kemadruma: {
    en: "You may feel inwardly alone with your thoughts even when people are around. A few trusted people make a real difference.",
    te: "చుట్టూ మనుషులున్నా మీ ఆలోచనల్లో మీరు ఒంటరిగా ఉన్నట్లు అనిపించవచ్చు. నమ్మకమైన కొద్దిమందితో మాట్లాడటం ఉపయోగపడుతుంది.",
  },
};
const MAHAPURUSHA: Partial<Record<P, Record<Lang, string>>> = {
  Saturn: {
    en: "People tend to trust your judgement after watching you carry difficult responsibilities for a long time.",
    te: "కష్టమైన బాధ్యతలను చాలా కాలం నిభాయించడం చూశాక ఇతరులు మీ నిర్ణయాలను నమ్ముతారు.",
  },
  Jupiter: {
    en: "Your fairness and good sense lead other people to come to you for advice.",
    te: "మీలోని నిజాయితీ, వివేకం చూసి ఇతరులు సలహా కోసం మీ దగ్గరకు వస్తారు.",
  },
  Mars: {
    en: "You have the courage to act decisively under pressure.",
    te: "ఒత్తిడిలో కూడా ధైర్యంగా, నిర్ణయాత్మకంగా ముందడుగు వేసే శక్తి మీకు ఉంది.",
  },
  Mercury: {
    en: "You think clearly and say it clearly, and others rely on you for that clarity.",
    te: "స్పష్టంగా ఆలోచించి, స్పష్టంగా చెప్పే నేర్పు మీకు ఉంది. ఇతరులు మీ దగ్గర స్పష్టత కోసం చూస్తారు.",
  },
  Venus: {
    en: "You have a natural taste for harmony and comfort, and it shows in your relationships and surroundings.",
    te: "సామరస్యం, సౌకర్యం పట్ల మీకు సహజమైన అభిరుచి ఉంది. అది మీ బంధాలలో, మీ చుట్టూ ఉన్న వాతావరణంలో కనిపిస్తుంది.",
  },
};

/** The plain meaning of one yoga, in the reader's language. */
export function yogaMeaning(key: string, planets: P[], L: Lang): string {
  const kind = kindOf(key);
  if (kind === "mahapurusha") return MAHAPURUSHA[planets[0]]?.[L] ?? "";
  return MEANING[kind]?.[L] ?? "";
}

const HOW_TE: Record<string, string> = { together: "ఒకే రాశిలో కలిసి", exchange: "రాశుల మార్పిడితో", "mutual aspect": "పరస్పర దృష్టితో" };
/** Why this yoga exists in this chart: the formation rule, with the actual planets named. */
function yogaRule(y: Chart["yogas"][number], L: Lang): string {
  const kind = kindOf(y.key), [a, b] = y.planets, h = y.houses[0], how = /linked by (.+)$/.exec(y.cond)?.[1] ?? "";
  if (L === "en") switch (kind) {
    case "mahapurusha": return `${a} is in its own or exalted sign and stands in house ${h}, one of the four angle houses (1, 4, 7, 10).`;
    case "gajakesari": return y.cond.includes("with the Moon") ? "Jupiter shares a sign with the Moon." : "Jupiter stands in an angle house (1, 4, 7 or 10) counted from the Moon.";
    case "budha_aditya": return "The Sun and Mercury share a sign. How close they are also matters.";
    case "chandra_mangala": return "The Moon and Mars share a sign or face each other.";
    case "yogakaraka": return `${a} rules both an angle house and a triangle house (5 or 9).`;
    case "raja": return `${a} and ${b} rule an angle house and a triangle house, and they are linked by ${how}.`;
    case "dhana": return `${a} and ${b} rule earning and gain houses and are linked by ${how}.`;
    case "vipareeta": return `${a}, ruler of a difficult house, sits in another difficult house.`;
    case "parivartana": return `${a} and ${b} sit in each other's signs.`;
    case "neecha_bhanga": return `${a} is in a weak sign, and a classical rule cancels part of that weakness. The sign itself does not change.`;
    case "kemadruma": return "No planet other than the Sun sits beside the Moon, and none stands in an angle house from it.";
    default: return y.cond;
  }
  const t = (p: P) => PLANET_TE[p];
  switch (kind) {
    case "mahapurusha": return `${t(a)} స్వక్షేత్రంలో లేదా ఉచ్చలో ఉండి, ${h}వ భావంలో (1, 4, 7, 10 కేంద్ర స్థానాల్లో ఒకటి) ఉన్నాడు.`;
    case "gajakesari": return y.cond.includes("with the Moon") ? "గురువు చంద్రునితో ఒకే రాశిలో ఉన్నాడు." : "చంద్రుని నుంచి లెక్కిస్తే గురువు కేంద్ర స్థానంలో (1, 4, 7, 10) ఉన్నాడు.";
    case "budha_aditya": return "సూర్యుడు, బుధుడు ఒకే రాశిలో ఉన్నారు. వారి మధ్య దూరం కూడా ముఖ్యమే.";
    case "chandra_mangala": return "చంద్రుడు, కుజుడు ఒకే రాశిలో ఉన్నారు లేదా ఒకరినొకరు చూస్తున్నారు.";
    case "yogakaraka": return `${t(a)} ఒక కేంద్ర స్థానానికీ, ఒక త్రికోణ స్థానానికీ (5 లేదా 9) అధిపతి.`;
    case "raja": return `${t(a)}, ${t(b)} కేంద్ర, త్రికోణ స్థానాల అధిపతులు. వారు ${HOW_TE[how] ?? "సంబంధంతో"} ముడిపడి ఉన్నారు.`;
    case "dhana": return `${t(a)}, ${t(b)} సంపాదన, లాభ స్థానాల అధిపతులు. వారు ${HOW_TE[how] ?? "సంబంధంతో"} ముడిపడి ఉన్నారు.`;
    case "vipareeta": return `కష్ట స్థానానికి అధిపతి అయిన ${t(a)} మరొక కష్ట స్థానంలో ఉన్నాడు.`;
    case "parivartana": return `${t(a)}, ${t(b)} ఒకరి రాశిలో మరొకరు ఉన్నారు.`;
    case "neecha_bhanga": return `${t(a)} బలహీన రాశిలో ఉన్నాడు. ఒక సంప్రదాయ నియమం ఆ బలహీనతను కొంత తగ్గిస్తుంది. గ్రహం ఉన్న రాశి మాత్రం మారదు.`;
    case "kemadruma": return "చంద్రుని పక్కన సూర్యుడు తప్ప మరే గ్రహమూ లేదు, చంద్రుని నుంచి కేంద్ర స్థానంలోనూ లేదు.";
    default: return "";
  }
}

function yogaLimit(y: Chart["yogas"][number], L: Lang): string | null {
  const kind = kindOf(y.key);
  if (kind === "neecha_bhanga") return L === "te"
    ? "ఆ గ్రహం ఉన్న స్థానం మారదు. ఈ నియమం దాని ప్రభావాన్ని తగ్గిస్తుంది అంతే."
    : "The weak placement stays. The rule only softens its effect.";
  if (!y.weak) return null;
  if (kind === "gajakesari" && y.weak.includes("unfriendly")) return L === "te"
    ? "గురువు శత్రు రాశిలో ఉన్నందున సాధారణ నియమం సరిపోతుంది. కఠినమైన నిర్వచనం ప్రకారం ఈ యోగం ఏర్పడదు."
    : "Jupiter stands in an unfriendly sign. The broad rule applies, but the stricter definition would not count it.";
  return L === "te"
    ? "ఇందులోని గ్రహాలలో ఒకటి ఒత్తిడిలో ఉంది. ఈ యోగాన్ని జాగ్రత్తగా అర్థం చేసుకోవాలి."
    : `One of the planets involved is under strain (${y.weak}). Read this pattern with care.`;
}

const ORDER = ["mahapurusha", "yogakaraka", "raja", "dhana", "gajakesari", "neecha_bhanga", "budha_aditya", "vipareeta", "parivartana", "chandra_mangala", "kemadruma"];
/** Every recognised yoga in this chart with a plain meaning. Never empty text, never invented. */
export function bookYogas(c: Chart, L: Lang, max = 6): BookYoga[] {
  return c.yogas
    .filter(y => ORDER.includes(kindOf(y.key)))
    .sort((x, y) => ORDER.indexOf(kindOf(x.key)) - ORDER.indexOf(kindOf(y.key)))
    .slice(0, max)
    .map(y => ({
      key: y.key, name: yogaName(y.key, y.planets, L, y.name), planets: y.planets, houses: [...new Set(y.houses)],
      meaning: yogaMeaning(y.key, y.planets, L), rule: yogaRule(y, L), limit: yogaLimit(y, L),
    }))
    .filter(y => y.meaning && y.rule);
}
