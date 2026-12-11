/**
 * MUH-25 plain, bilingual (English + Hyderabad Telugu) code-written lines for the Life map.
 * Every line here is shown as-is: two short sentences, no chart words, no semicolons, no brackets.
 * Written natively in both languages, so no translation call is needed.
 */
export type Bi = { en: string; te: string };
type Tone = "support" | "mixed" | "cost";

export const PLANET_TE: Record<string, string> = { Sun: "సూర్యుడు", Moon: "చంద్రుడు", Mars: "కుజుడు", Mercury: "బుధుడు", Jupiter: "గురుడు", Venus: "శుక్రుడు", Saturn: "శని", Rahu: "రాహువు", Ketu: "కేతువు" };
/** Short life-area names that read naturally inside a sentence (index = area - 1). */
export const AREA_SHORT: Bi[] = [
  { en: "your health and the way you carry yourself", te: "మీ ఆరోగ్యం, మీరు కనిపించే తీరు" },
  { en: "money and family", te: "డబ్బు, కుటుంబం" },
  { en: "courage and your siblings", te: "ధైర్యం, తోబుట్టువులు" },
  { en: "home and peace of mind", te: "ఇల్లు, మనశ్శాంతి" },
  { en: "children, study and fun", te: "పిల్లలు, చదువు, సరదాలు" },
  { en: "daily work and health habits", te: "రోజువారీ పని, ఆరోగ్యం" },
  { en: "your partner and close deals", te: "జీవిత భాగస్వామి, ఒప్పందాలు" },
  { en: "sudden changes and shared money", te: "అనుకోని మార్పులు, ఉమ్మడి డబ్బు" },
  { en: "luck, faith and good teachers", te: "అదృష్టం, నమ్మకం, పెద్దల అండ" },
  { en: "work and your good name", te: "ఉద్యోగం, మంచి పేరు" },
  { en: "income and friends", te: "సంపాదన, స్నేహితులు" },
  { en: "rest, spending and far places", te: "విశ్రాంతి, ఖర్చులు, దూర ప్రయాణాలు" },
];
const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
export const pick = <T>(xs: T[], key: string) => xs[hash(key) % xs.length];
const two = (a: Bi[]): Bi => a.length === 1 ? a[0] : { en: `${a[0].en} and ${a[1].en}`, te: `${a[0].te}, ${a[1].te}` };

/** What each planet is about in life (planet card subtitle). */
export const KARAKA: Record<string, Bi> = {
  Sun: { en: "Confidence, your father and how others see you.", te: "ఆత్మవిశ్వాసం, నాన్న, బయటివాళ్లు మిమ్మల్ని చూసే తీరు." },
  Moon: { en: "Your mind, your moods, your mother and what makes you feel safe.", te: "మీ మనసు, భావాలు, అమ్మ, మీకు భద్రంగా అనిపించే విషయాలు." },
  Mars: { en: "Drive, courage, property and your siblings.", te: "దూకుడు, ధైర్యం, ఆస్తి, తోబుట్టువులు." },
  Mercury: { en: "Thinking, talking, trade and learning new skills.", te: "ఆలోచన, మాట, వ్యాపారం, కొత్త పనులు నేర్చుకోవడం." },
  Jupiter: { en: "Good sense, teachers, children and money that grows.", te: "మంచి ఆలోచన, పెద్దలు, పిల్లలు, పెరిగే డబ్బు." },
  Venus: { en: "Love, comfort, beauty and the good things in life.", te: "ప్రేమ, సౌకర్యం, అందం, జీవితంలోని సంతోషాలు." },
  Saturn: { en: "Duty, hard work, patience and results that last.", te: "బాధ్యత, కష్టం, ఓపిక, ఎక్కువ కాలం నిలిచే ఫలితాలు." },
  Rahu: { en: "Big hungers, unusual paths and sudden rises.", te: "పెద్ద ఆశలు, కొత్త దారులు, అనుకోని ఎదుగుదల." },
  Ketu: { en: "Letting go, digging deep and a quiet inner pull.", te: "వదిలేయడం, లోతుగా వెతకడం, లోపలి ఆకర్షణ." },
};

/** Planet card "Its job in your life": which areas it looks after and where it works from. */
export function jobLine(p: string, rules: number[], house: number): Bi {
  const at = AREA_SHORT[house - 1];
  if (p === "Rahu" || p === "Ketu") return { en: `It has no area of its own. It pours its pull into ${at.en}.`, te: `దీనికి సొంత విషయం అంటూ లేదు. దీని లాగుడు అంతా ${at.te} మీదే పడుతుంది.` };
  const own = rules.filter((h) => h !== house).slice(0, 2).map((h) => AREA_SHORT[h - 1]);
  if (!own.length) return { en: `In your life it looks after ${at.en}. It sits right there, so its results show up directly.`, te: `మీ జీవితంలో ఇది ${at.te} చూసుకుంటుంది. అక్కడే ఉంది కాబట్టి దీని ప్రభావం నేరుగా కనిపిస్తుంది.` };
  const o = two(own);
  return rules.includes(house)
    ? { en: `In your life it looks after ${o.en}, and ${at.en} too. It works from that last one, so it shows up there first.`, te: `మీ జీవితంలో ఇది ${o.te} విషయాలు చూసుకుంటుంది, ${at.te} కూడా. ఎక్కువగా ${at.te} దగ్గరే ముందు కనిపిస్తుంది.` }
    : { en: `In your life it looks after ${o.en}. It does that work from ${at.en}, so what happens there spills into both.`, te: `మీ జీవితంలో ఇది ${o.te} విషయాలు చూసుకుంటుంది. ఆ పనిని ${at.te} వైపు నుంచి చేస్తుంది, అందుకే అక్కడ జరిగేది వీటి మీదా పడుతుంది.` };
}

/** Planet card "For you": helper, tough or neutral, in plain words. */
export function natureText(rule: string, dispFunc: number): Bi {
  switch (rule) {
    case "lagna": return { en: "This is the planet that steers your chart. Its years are about you and what you build yourself.", te: "మీ జాతకాన్ని నడిపించేది ఇదే. దీని కాలం మీ గురించి, మీరు సొంతంగా కట్టుకునే దాని గురించి." };
    case "yogakaraka": return { en: "This is the best helper in your chart. When its time comes, many parts of life lift together.", te: "మీ జాతకంలో అసలైన తోడు ఇదే. దీని టైమ్ వచ్చినప్పుడు చాలా విషయాలు ఒకేసారి కలిసొస్తాయి." };
    case "trikona": return { en: "This one is on your side. Its time brings luck and good advice.", te: "ఇది మీ వైపు నిలబడే బలం. దీని టైమ్‌లో అదృష్టం, మంచి సలహా దొరుకుతాయి." };
    case "trishadaya": return { en: "For you its gifts come through effort. What it gives arrives after a real push.", te: "దీని మేలు కష్టపడితేనే వస్తుంది. గట్టిగా ప్రయత్నించిన తర్వాతే చేతికి అందుతుంది." };
    case "eighth": return { en: "This one brings sudden turns for you. Its stretches ask for patience and some savings on the side.", te: "ఇది మీకు అనుకోని మలుపులు తెస్తుంది. దీని టైమ్‌లో ఓపిక, కొంచెం దాచుకున్న డబ్బు అవసరం." };
    case "eighth_exempt": return { en: "It touches sudden changes, but it does you no harm. For you it stays neutral.", te: "అనుకోని మార్పులతో దీనికి సంబంధం ఉన్నా మీకు నష్టం చేయదు. మీకు ఇది తటస్థంగానే ఉంటుంది." };
    case "kendra_benefic": return { en: "It is kind by nature, but for you it stays neutral. Its help shows where you put it to use.", te: "స్వభావంగా మంచిదే, కానీ మీకు తటస్థంగా ఉంటుంది. మీరు ఎక్కడ వాడుకుంటే అక్కడే దీని మేలు కనిపిస్తుంది." };
    case "kendra_malefic": return { en: "It is tough by nature, but for you it turns helpful. Its pressure ends up making you stronger.", te: "స్వభావంగా గట్టిదే, కానీ మీకు మేలు చేస్తుంది. దీని ఒత్తిడి చివరికి మిమ్మల్ని బలంగా చేస్తుంది." };
    case "node": return dispFunc > 0
      ? { en: "It has no nature of its own and copies a helpful one for you. Its time brings new openings.", te: "దీనికి సొంత స్వభావం లేదు, మీకు మేలు చేసే తీరునే తీసుకుంటుంది. దీని టైమ్‌లో కొత్త అవకాశాలు వస్తాయి." }
      : dispFunc < 0
        ? { en: "It has no nature of its own and copies a tough one for you. Its time asks for care.", te: "దీనికి సొంత స్వభావం లేదు, మీకు కష్టం పెట్టే తీరునే తీసుకుంటుంది. దీని టైమ్‌లో జాగ్రత్తగా ఉండండి." }
        : { en: "It has no nature of its own and copies a mixed one for you. Its time brings a bit of both.", te: "దీనికి సొంత స్వభావం లేదు, కలగలుపు తీరునే తీసుకుంటుంది. దీని టైమ్‌లో రెండూ కనిపిస్తాయి." };
    default: return { en: "For you it is neither a helper nor a troublemaker. What it brings depends on the part of life it sits in.", te: "మీకు ఇది మేలూ చేయదు, కీడూ చేయదు. ఇది ఉన్న జీవిత భాగాన్ని బట్టే దీని ప్రభావం ఉంటుంది." };
  }
}

/** Planet card "How strong": the sign's comfort in plain words. */
export function comfortText(dignity: string, rescued: boolean, node: boolean): Bi {
  if (node || !dignity) return { en: "It has no home of its own. It acts through the part of life it sits in.", te: "దీనికి సొంత ఇల్లు లేదు. ఇది ఉన్న జీవిత భాగం ద్వారానే పనిచేస్తుంది." };
  switch (dignity) {
    case "exalted": return { en: "It is at its very strongest in your chart. What it touches goes well.", te: "మీ జాతకంలో ఇది పూర్తి బలంగా ఉంది. ఇది తాకే విషయాలు బాగా నడుస్తాయి." };
    case "moolatrikona": case "own": return { en: "It is at home and strong in your chart. Its results are steady and they last.", te: "ఇది సొంతింట్లో ఉన్నంత బలంగా ఉంది. దీని ఫలితాలు నిలకడగా, ఎక్కువ కాలం ఉంటాయి." };
    case "friendly": return { en: "It sits comfortably in your chart. It gives without much pushing.", te: "ఇది హాయిగా ఉంది. పెద్దగా ఒత్తిడి లేకుండానే మేలు చేస్తుంది." };
    case "enemy": return { en: "It feels a little uneasy where it sits. Its results come late or after effort.", te: "ఇది ఉన్న చోట కాస్త ఇబ్బందిగా ఉంది. దీని ఫలితాలు ఆలస్యంగా, కష్టపడిన తర్వాతే వస్తాయి." };
    case "debilitated": return rescued
      ? { en: "It starts weak, but your chart comes to its rescue. Early struggle turns into real strength later.", te: "మొదట్లో బలహీనంగా ఉన్నా మీ జాతకమే దానికి అండగా నిలుస్తుంది. మొదట్లో పడిన కష్టమే తర్వాత అసలైన బలంగా మారుతుంది." }
      : { en: "It starts weak in your chart. Its gifts come with patient practice.", te: "మీ జాతకంలో ఇది బలహీనంగా మొదలవుతుంది. ఓపికగా సాధన చేస్తేనే దీని మేలు అందుతుంది." };
    default: return { en: "It sits in a middle place. It works in an even way, neither strong nor weak.", te: "ఇది మధ్యస్థంగా ఉంది. మరీ బలంగానూ కాదు, బలహీనంగానూ కాదు, సమంగా పనిచేస్తుంది." };
  }
}
export function notesText(combust: boolean, retro: boolean): Bi | null {
  const xs: Bi[] = [];
  if (combust) xs.push({ en: "A brighter light drowns out its voice. It answers when you use it on purpose.", te: "పక్కనున్న పెద్ద వెలుగు వల్ల దీని గొంతు తక్కువగా వినిపిస్తుంది. మీరు కావాలని వాడుకుంటేనే ఇది పలుకుతుంది." });
  if (retro) xs.push({ en: "It was moving backwards when you were born. Its results come on the second try, after a rethink.", te: "మీరు పుట్టినప్పుడు ఇది వెనక్కి నడుస్తోంది. దీని ఫలితం రెండో ప్రయత్నంలో, మళ్లీ ఆలోచించిన తర్వాత వస్తుంది." });
  return xs.length ? { en: xs.map((x) => x.en).join(" "), te: xs.map((x) => x.te).join(" ") } : null;
}
export const SOUL: Bi = { en: "This is your soul planet. Its lessons run through your whole life.", te: "ఇది మీ ఆత్మ గ్రహం. దీని పాఠాలు జీవితమంతా వెంట వస్తాయి." };

/** Special combinations: a plain title and what it means. */
export const YOGA: Record<string, { title: Bi; gloss: Bi }> = {
  gajakesari: { title: { en: "Wise mind", te: "తెలివైన మనసు" }, gloss: { en: "Good sense sits right beside your mind. People trust your word, and help turns up in hard times.", te: "మీ మనసు పక్కనే మంచి ఆలోచన ఉంటుంది. జనం మీ మాట నమ్ముతారు, కష్టంలో సాయం దొరుకుతుంది." } },
  budha_aditya: { title: { en: "Sharp thinker", te: "పదునైన ఆలోచన" }, gloss: { en: "Your mind is quick and your words land well. You think best when your name is on the work.", te: "మీ బుర్ర చురుకు, మీ మాట బాగా తగులుతుంది. మీ పేరు ఉన్న పనిలో ఆలోచన ఇంకా పదునెక్కుతుంది." } },
  chandra_mangala: { title: { en: "Feeling plus drive", te: "మనసు, దూకుడు కలిసి" }, gloss: { en: "Your feelings turn into action fast. You earn through boldness and hard work.", te: "మీ భావాలు వెంటనే పనిగా మారతాయి. ధైర్యంతో, కష్టంతో సంపాదిస్తారు." } },
  mahapurusha: { title: { en: "A standout strength", te: "ప్రత్యేకమైన బలం" }, gloss: { en: "One planet's best side stands out in you. People notice it before anything else.", te: "ఒక గ్రహం మంచి గుణం మీలో బాగా కనిపిస్తుంది. జనం మొదట గమనించేది అదే." } },
  yogakaraka: { title: { en: "Best helper", te: "అసలైన తోడు" }, gloss: { en: "One planet looks after both your effort and your luck. Its years lift many things at once.", te: "ఒకే గ్రహం మీ కష్టాన్నీ, అదృష్టాన్నీ చూసుకుంటుంది. దాని కాలంలో చాలా విషయాలు ఒకేసారి పైకి వస్తాయి." } },
  raja: { title: { en: "Rise through effort", te: "కష్టంతో ఎదుగుదల" }, gloss: { en: "Your effort and your luck are linked. Hard work here gets noticed and rewarded.", te: "మీ కష్టం, మీ అదృష్టం ముడిపడి ఉన్నాయి. ఇక్కడ పడే కష్టం కనిపిస్తుంది, ఫలం ఇస్తుంది." } },
  dhana: { title: { en: "Wealth over time", te: "నెమ్మదిగా పెరిగే సంపద" }, gloss: { en: "Money builds up for you over the years. Patience with savings pays off.", te: "ఏళ్లు గడిచే కొద్దీ డబ్బు పెరుగుతుంది. పొదుపులో ఓపిక పడితే ఫలం ఉంటుంది." } },
  vipareeta: { title: { en: "Trouble turns to gain", te: "కష్టం లాభంగా మారడం" }, gloss: { en: "Hard spells end up working in your favour. The gain usually comes late.", te: "కష్టకాలాలు చివరికి మీకే మేలు చేస్తాయి. ఆ లాభం సాధారణంగా ఆలస్యంగా వస్తుంది." } },
  parivartana: { title: { en: "Two areas swap help", te: "రెండు విషయాల మార్పిడి" }, gloss: { en: "Two parts of your life lean on each other. A win in one helps the other.", te: "మీ జీవితంలో రెండు విషయాలు ఒకదానిపై ఒకటి ఆధారపడతాయి. ఒకదాంట్లో గెలుపు రెండోదానికీ మేలు చేస్తుంది." } },
  neecha_bhanga: { title: { en: "Weakness turns to strength", te: "బలహీనత బలంగా మారడం" }, gloss: { en: "Something that starts weak in you grows strong. The struggle itself becomes your edge.", te: "మొదట్లో బలహీనంగా ఉన్నది తర్వాత బలంగా మారుతుంది. ఆ కష్టమే మీకు ప్రత్యేకత అవుతుంది." } },
  kemadruma: { title: { en: "A mind that needs company", te: "తోడు కోరే మనసు" }, gloss: { en: "Your mind feels alone more than it shows. Regular time with people you trust keeps you steady.", te: "పైకి కనిపించేదానికంటే మనసుకు ఎక్కువ ఒంటరితనం అనిపిస్తుంది. నమ్మినవాళ్లతో తరచూ గడిపితే మనసు నిలకడగా ఉంటుంది." } },
};
export const YOGA_WEAK: Bi = { en: "In your chart it works at half strength.", te: "మీ జాతకంలో ఇది సగం బలంతోనే పనిచేస్తుంది." };

export function workLine(dig: string): Bi {
  switch (dig) {
    case "exalted": return { en: "Work is one of your strongest suits. Once you find the right field, you rise in it.", te: "పని విషయంలో మీకు గట్టి బలం ఉంది. సరైన రంగం దొరికితే అందులో బాగా ఎదుగుతారు." };
    case "own": return { en: "Your work life rests on a steady base. What you build there lasts.", te: "మీ పని జీవితానికి గట్టి పునాది ఉంది. అక్కడ మీరు కట్టేది నిలుస్తుంది." };
    case "friendly": return { en: "Work comes fairly naturally to you. You find a comfortable place and stay in it a long time.", te: "పనిలో మీకు సహజంగానే చోటు దొరుకుతుంది. నచ్చిన పనిలో ఎక్కువ కాలం నిలబడతారు." };
    case "enemy": return { en: "Work moves need extra effort from you. Each step up comes after a real push.", te: "పనిలో ముందుకు వెళ్లాలంటే కాస్త ఎక్కువ కష్టపడాలి. ప్రతి మెట్టూ గట్టి ప్రయత్నం తర్వాతే వస్తుంది." };
    case "debilitated": return { en: "Work gains come slowly for you. Patience and skill carry you further than luck.", te: "పనిలో ఎదుగుదల నెమ్మదిగా వస్తుంది. అదృష్టం కంటే ఓపిక, నైపుణ్యమే మిమ్మల్ని ముందుకు తీసుకెళ్తాయి." };
    default: return { en: "Your work life runs on an even keel. Progress follows the effort you put in.", te: "మీ పని జీవితం సమంగా నడుస్తుంది. మీరు పెట్టే కష్టానికి తగ్గట్టే ముందుకు వెళ్తారు." };
  }
}

/** Sub-period card "How it gets along": how the two planets relate, then how it goes. Varied by key. */
const REL: Record<string, Bi[]> = {
  friend: [{ en: "The two get along well.", te: "రెండూ బాగా కలిసిపోతాయి." }, { en: "These two pull in the same direction.", te: "రెండూ ఒకే వైపు లాగుతాయి." }, { en: "They work as a team.", te: "రెండూ కలిసి పనిచేస్తాయి." }],
  enemy: [{ en: "The two pull in different directions.", te: "రెండూ చెరో వైపు లాగుతాయి." }, { en: "These two don't see eye to eye.", te: "రెండింటికీ పెద్దగా పడదు." }, { en: "They rub against each other.", te: "రెండింటి మధ్య కాస్త ఘర్షణ ఉంటుంది." }],
  neutral: [{ en: "The two neither help nor block each other.", te: "రెండూ ఒకదానికొకటి అడ్డు రావు, సాయమూ చేయవు." }, { en: "They keep a polite distance.", te: "రెండూ దూరం దూరంగానే ఉంటాయి." }, { en: "They walk side by side, no more.", te: "రెండూ పక్కపక్కనే నడుస్తాయి, అంతే." }],
  self: [{ en: "One force runs both layers, so its theme comes through loud and clear.", te: "ఒకే బలం రెండు పొరలనూ నడుపుతుంది, అందుకే దాని ప్రభావం బాగా కనిపిస్తుంది." }],
};
const RES: Record<Tone, Bi[]> = {
  support: [{ en: "Help shows up when you ask.", te: "అడిగితే సాయం దొరుకుతుంది." }, { en: "Things move without much pushing.", te: "పెద్దగా తోయకుండానే పనులు జరుగుతాయి." }, { en: "Doors open more easily than usual.", te: "మామూలు కంటే సులువుగా దారి దొరుకుతుంది." }],
  mixed: [{ en: "Some things come easily, others need a push.", te: "కొన్ని సులువుగా జరుగుతాయి, కొన్నింటికి తోపు కావాలి." }, { en: "Expect a bit of both.", te: "మంచీ కష్టమూ రెండూ కనిపిస్తాయి." }, { en: "Half of it flows, half needs work.", te: "సగం సాఫీగా, సగం కష్టంగా నడుస్తుంది." }],
  cost: [{ en: "Results come late or after hard work.", te: "ఫలితాలు ఆలస్యంగా, కష్టపడిన తర్వాతే వస్తాయి." }, { en: "Patience pays more than speed here.", te: "ఇక్కడ వేగం కంటే ఓపికే ఎక్కువ పనిచేస్తుంది." }, { en: "Progress comes through steady effort.", te: "నిలకడగా కష్టపడితేనే ముందుకు వెళ్తారు." }],
};
export function alongLine(fr: string, tone: Tone, key: string): Bi {
  const a = pick(REL[fr] ?? REL.neutral, key + "r"), b = pick(RES[tone], key + "t");
  return { en: `${a.en} ${b.en}`, te: `${a.te} ${b.te}` };
}

export function bestHeavyLine(kind: "all_easy" | "all_hard" | "normal", best: string, by: string, heavy: string, hy: string): Bi {
  const bt = PLANET_TE[best] ?? best, ht = PLANET_TE[heavy] ?? heavy;
  if (kind === "all_easy") return { en: `Every stretch here leans easy. The smoothest is the ${best} stretch, ${by}.`, te: `ఇందులో అన్ని భాగాలూ సులువుగానే ఉంటాయి. అన్నిటికంటే సాఫీగా సాగేది ${bt} భాగం, ${by}.` };
  if (kind === "all_hard") return { en: `Every stretch here asks for effort. The lightest is the ${best} stretch, ${by}, and the heaviest is ${heavy}, ${hy}.`, te: `ఇందులో ప్రతి భాగం కష్టం అడుగుతుంది. తేలికైనది ${bt} భాగం, ${by}. బరువైనది ${ht} భాగం, ${hy}.` };
  return { en: `Easiest stretch: ${best}, ${by}. Hardest: ${heavy}, ${hy}.`, te: `సులువైన భాగం: ${bt}, ${by}. కష్టమైన భాగం: ${ht}, ${hy}.` };
}

/** Saturn and Jupiter events in plain words (name is a short card label). */
export const EV_TEXT: Record<string, { name: Bi; mean: Bi; prio: number }> = {
  sade_sati: { name: { en: "Saturn's long test", te: "శని పెట్టే ఏడున్నరేళ్ల పరీక్ష" }, mean: { en: "A long stretch that tests duty and stamina. Work piles up, and slow, honest effort is what pays.", te: "బాధ్యతలు, ఓపిక రెండూ పరీక్షకు వచ్చే కాలం. పని బరువు పెరుగుతుంది, నెమ్మదిగా నిజాయితీగా చేసే కష్టానికే ఫలం వస్తుంది." }, prio: 5 },
  ashtama: { name: { en: "A heavy Saturn spell", te: "శని బరువు కాలం" }, mean: { en: "Results slow down for a while. Watch health and money, and skip big risks.", te: "కొంత కాలం ఫలితాలు నెమ్మదిస్తాయి. ఆరోగ్యం, డబ్బు మీద కన్నేసి ఉంచండి, పెద్ద సాహసాలు వద్దు." }, prio: 4 },
  ardhashtama: { name: { en: "Saturn's pressure on home", te: "ఇంటి మీద శని ఒత్తిడి" }, mean: { en: "Home and peace of mind need extra care. Inner pressure runs higher than it looks.", te: "ఇల్లు, ఆస్తి, మనశ్శాంతి మీద దృష్టి పెట్టాలి. బయటికి కనిపించేదానికంటే లోపలి ఒత్తిడి ఎక్కువ ఉంటుంది." }, prio: 2 },
  s_return: { name: { en: "Saturn's thirty-year reset", te: "ముప్పై ఏళ్లకోసారి వచ్చే శని మలుపు" }, mean: { en: "You take stock of the last thirty years. Then you rebuild on firmer ground.", te: "గడిచిన ముప్పై ఏళ్లను ఒకసారి వెనక్కి చూసుకుంటారు. తర్వాత గట్టి పునాది మీద మళ్లీ కట్టుకుంటారు." }, prio: 3 },
  j_return: { name: { en: "Jupiter's twelve-year reset", te: "పన్నెండేళ్లకోసారి వచ్చే గురు మలుపు" }, mean: { en: "Luck, learning and good advice start fresh. It is a good time to begin long plans.", te: "అదృష్టం, చదువు, మంచి సలహా మళ్లీ కొత్తగా మొదలవుతాయి. పెద్ద పనులు మొదలుపెట్టడానికి ఇది మంచి టైమ్." }, prio: 3 },
};
const DOUBLE_VAR: Bi[] = [
  { en: "A clear turning point. Things in this part of life move forward.", te: "ఇది స్పష్టమైన మలుపు. ఈ విషయాల్లో పనులు ముందుకు కదులుతాయి." },
  { en: "Stuck plans here start to move. Act while the door is open.", te: "ఇక్కడ ఆగిన పనులు కదలడం మొదలవుతుంది. తలుపు తెరిచి ఉన్నప్పుడే అడుగు వేయండి." },
  { en: "This part of life gets a strong nudge. Small steps now go far.", te: "ఈ విషయాలకు గట్టి ఊపు వస్తుంది. ఇప్పుడు వేసే చిన్న అడుగు దూరం తీసుకెళ్తుంది." },
  { en: "Things here speed up for a while. Decisions you put off come back to the table.", te: "కొంత కాలం ఇక్కడ పనులు వేగంగా నడుస్తాయి. వాయిదా వేసిన నిర్ణయాలు మళ్లీ ముందుకొస్తాయి." },
];
/** Meaning line for a "big push" (double transit), varied by area and date. */
export const doubleMean = (key: string): Bi => pick(DOUBLE_VAR, key);
export const DOUBLE_MEAN: Bi = DOUBLE_VAR[0];
const GRADE_VAR: Record<string, Bi[]> = {
  hard: [
    { en: "For you this one lands harder than usual.", te: "మీకు ఇది మామూలు కంటే కొంచెం గట్టిగా ఉంటుంది." },
    { en: "You feel this one more than most people do.", te: "చాలామంది కంటే మీకు ఇది ఎక్కువగా తెలుస్తుంది." },
    { en: "Give yourself extra time during this one.", te: "ఈ సమయంలో మీకు మీరే కొంచెం ఎక్కువ సమయం ఇచ్చుకోండి." },
  ],
  mixed: [
    { en: "For you this one is a mixed run.", te: "మీకు ఇది కలగలుపుగా ఉంటుంది." },
    { en: "Some weeks go well, some ask for patience.", te: "కొన్ని వారాలు బాగుంటాయి, కొన్ని ఓపిక అడుగుతాయి." },
    { en: "Expect both easy days and slow days here.", te: "ఇందులో సులువైన రోజులూ ఉంటాయి, నెమ్మదిగా సాగే రోజులూ ఉంటాయి." },
  ],
  soft: [
    { en: "For you this one is softer than usual.", te: "మీకు ఇది మామూలు కంటే మెత్తగా గడుస్తుంది." },
    { en: "This one goes easier on you than on most.", te: "చాలామంది కంటే మీకు ఇది తేలికగా గడుస్తుంది." },
    { en: "You get through this one with less strain.", te: "ఇది మీకు పెద్ద ఒత్తిడి లేకుండానే గడిచిపోతుంది." },
  ],
};
export const GRADE_TEXT: Record<string, Bi> = { hard: GRADE_VAR.hard[0], mixed: GRADE_VAR.mixed[0], soft: GRADE_VAR.soft[0] };
/** Grade line varied by date so the same event type does not read the same every time. */
export const gradeText = (g: string, key: string): Bi | null => (GRADE_VAR[g] ? pick(GRADE_VAR[g], key) : null);

/** What each life area holds in the birth chart: two short sentences per area (index = area - 1). */
export const PROMISE: Record<"strong" | "mixed" | "weak", Bi[]> = {
  strong: [
    { en: "You carry yourself with natural steadiness. You bounce back well.", te: "మీరు సహజంగానే నిలకడగా కనిపిస్తారు. దెబ్బ తగిలినా త్వరగా లేచి నిలబడతారు." },
    { en: "Money builds up and stays with you. People at home listen to you.", te: "డబ్బు పోగవుతుంది, చేతిలో నిలుస్తుంది. ఇంట్లో మీ మాటకు విలువ ఉంటుంది." },
    { en: "You act on ideas without much fear. Your courage grows each time you try.", te: "ఆలోచన రాగానే భయం లేకుండా దిగుతారు. ప్రతిసారీ ప్రయత్నించే కొద్దీ ధైర్యం పెరుగుతుంది." },
    { en: "Home is a real anchor for you. Comfort and property come your way.", te: "ఇల్లే మీకు అసలైన బలం. సౌకర్యం, ఆస్తి మీ దగ్గరికి వస్తాయి." },
    { en: "Learning and creative work come naturally. Ideas flow when you sit with them.", te: "చదువు, సృజనాత్మక పని మీకు సహజంగా వస్తాయి. కూర్చుని ఆలోచిస్తే ఆలోచనలు ధారగా వస్తాయి." },
    { en: "You beat problems by facing them. Work and routines reward you.", te: "సమస్యకు ఎదురు నిలబడే గెలుస్తారు. రోజువారీ పని, అలవాట్లు మీకు మేలు చేస్తాయి." },
    { en: "Partners stand by you. Agreements you make hold.", te: "భాగస్వాములు మీకు అండగా ఉంటారు. మీరు చేసుకునే ఒప్పందాలు నిలుస్తాయి." },
    { en: "You recover well from shocks. Joint money grows.", te: "అనుకోని దెబ్బల నుంచి బాగా కోలుకుంటారు. ఉమ్మడి డబ్బు పెరుగుతుంది." },
    { en: "Good guidance finds you. Faith and long plans pay off.", te: "మంచి సలహా మిమ్మల్ని వెతుక్కుంటూ వస్తుంది. నమ్మకం, దూరపు ఆలోచనలు ఫలిస్తాయి." },
    { en: "Work brings you visible respect. What you build gets noticed.", te: "పనిలో మీకు అందరికీ కనిపించే గౌరవం వస్తుంది. మీరు కట్టేది జనం గమనిస్తారు." },
    { en: "Gains come through people. Your wishes have a way of coming true.", te: "మనుషుల ద్వారానే లాభం వస్తుంది. మీ కోరికలు ఏదో రకంగా తీరుతాయి." },
    { en: "Rest and distance restore you. Your spending goes to things that matter.", te: "విశ్రాంతి, దూర ప్రయాణాలు మిమ్మల్ని మళ్లీ నింపుతాయి. మీ ఖర్చు అవసరమైన వాటికే పోతుంది." },
  ],
  mixed: [
    { en: "Confidence comes in waves. Some days you lead, other days you hold back.", te: "ఆత్మవిశ్వాసం అలలలా వస్తుంది. కొన్ని రోజులు ముందుంటారు, కొన్ని రోజులు వెనక్కి తగ్గుతారు." },
    { en: "Money comes in and goes out. Savings need a habit.", te: "డబ్బు వస్తుంది, పోతుంది. పొదుపుకు ఒక అలవాటు కావాలి." },
    { en: "Your courage shows when it has to. Siblings bring both help and friction.", te: "అవసరమైనప్పుడు ధైర్యం బయటికి వస్తుంది. తోబుట్టువుల నుంచి సాయమూ ఉంటుంది, గొడవలూ ఉంటాయి." },
    { en: "Home gives you both comfort and pressure. Peace there takes some work.", te: "ఇంట్లో సౌకర్యమూ ఉంటుంది, ఒత్తిడీ ఉంటుంది. అక్కడ ప్రశాంతతకు కొంచెం కృషి కావాలి." },
    { en: "Ideas come easily, but finishing them needs structure. A simple routine helps.", te: "ఆలోచనలు సులువుగా వస్తాయి, కానీ పూర్తి చేయడానికి పద్ధతి కావాలి. చిన్న అలవాటు బాగా పనిచేస్తుంది." },
    { en: "Work runs steady but asks for routine. Your health needs regular care.", te: "పని నిలకడగా నడుస్తుంది, కానీ క్రమం కావాలి. ఆరోగ్యాన్ని తరచూ చూసుకోవాలి." },
    { en: "Partnerships give and take in equal measure. Clear talk keeps them smooth.", te: "భాగస్వామ్యంలో ఇవ్వడం, తీసుకోవడం సమంగా ఉంటాయి. స్పష్టంగా మాట్లాడితే సాఫీగా సాగుతుంది." },
    { en: "Change arrives in bursts. Shared money needs clear terms.", te: "మార్పులు ఒక్కసారిగా వస్తాయి. ఉమ్మడి డబ్బు విషయంలో లెక్కలు స్పష్టంగా ఉండాలి." },
    { en: "Luck comes through steady trying. The right teacher makes a big difference.", te: "నిలకడగా ప్రయత్నిస్తేనే అదృష్టం కలిసొస్తుంది. సరైన పెద్దల సలహా పెద్ద తేడా తెస్తుంది." },
    { en: "Work moves in steps, with stretches of waiting. Each step holds once you reach it.", te: "పనిలో ఎదుగుదల మెట్టు మెట్టుగా, మధ్యలో ఎదురుచూపులతో వస్తుంది. ఎక్కిన మెట్టు మాత్రం నిలుస్తుంది." },
    { en: "Gains depend on the people around you. Choose your circle well.", te: "లాభం మీ చుట్టూ ఉన్న మనుషుల మీదే ఆధారపడుతుంది. స్నేహితులను జాగ్రత్తగా ఎంచుకోండి." },
    { en: "Spending and rest need a balance. Time away recharges you.", te: "ఖర్చుకీ, విశ్రాంతికీ మధ్య సమతూకం కావాలి. కొంచెం దూరంగా గడిపితే మళ్లీ ఉత్సాహం వస్తుంది." },
  ],
  weak: [
    { en: "Confidence is built slowly, by practice. Each small win adds to it.", te: "ఆత్మవిశ్వాసం సాధనతో నెమ్మదిగా పెరుగుతుంది. ప్రతి చిన్న గెలుపూ దాన్ని పెంచుతుంది." },
    { en: "Money needs a firm plan before it stays. Saving first works better than saving last.", te: "డబ్బు నిలవాలంటే ముందే గట్టి లెక్క వేసుకోవాలి. ఖర్చు తర్వాత కాకుండా ముందే దాచుకుంటే బాగుంటుంది." },
    { en: "Starting things takes a push. You find your nerve over time.", te: "ఏదైనా మొదలుపెట్టడానికి కొంచెం తోపు కావాలి. కాలం గడిచే కొద్దీ ధైర్యం వస్తుంది." },
    { en: "Peace at home needs conscious work. Small, regular fixes keep it calm.", te: "ఇంట్లో ప్రశాంతతకు కావాలని కృషి చేయాలి. చిన్న చిన్న సర్దుబాట్లే ఇంటిని చల్లగా ఉంచుతాయి." },
    { en: "Study and creative work ask for patience. A clear method helps more than talent.", te: "చదువు, సృజనాత్మక పనికి ఓపిక కావాలి. ప్రతిభ కంటే ఒక పద్ధతే ఎక్కువ పనిచేస్తుంది." },
    { en: "Daily problems and health need regular attention. Small habits matter more than big fixes.", te: "రోజువారీ సమస్యలు, ఆరోగ్యం మీద తరచూ దృష్టి పెట్టాలి. పెద్ద మార్పుల కంటే చిన్న అలవాట్లే ముఖ్యం." },
    { en: "Partnerships need patience and clear words. Trust builds slowly here.", te: "భాగస్వామ్యంలో ఓపిక, స్పష్టమైన మాట కావాలి. ఇక్కడ నమ్మకం నెమ్మదిగా పెరుగుతుంది." },
    { en: "Sudden turns hit harder without a cushion. Keep some savings aside.", te: "చేతిలో దాచుకున్నది లేకపోతే అనుకోని మలుపులు ఎక్కువ బాధిస్తాయి. కొంచెం డబ్బు పక్కన పెట్టుకోండి." },
    { en: "Beliefs get tested before they settle. Your own experience becomes your guide.", te: "నమ్మకాలు నిలబడే ముందు పరీక్షకు వస్తాయి. మీ సొంత అనుభవమే మీకు దారి చూపిస్తుంది." },
    { en: "Recognition at work comes late, through persistence. It stays once it comes.", te: "పనిలో గుర్తింపు ఆలస్యంగా, పట్టుదలతో వస్తుంది. వచ్చాక మాత్రం నిలుస్తుంది." },
    { en: "Gains come slowly. Choose your circle with care.", te: "లాభాలు నెమ్మదిగా వస్తాయి. చుట్టూ ఉండే మనుషులను జాగ్రత్తగా ఎంచుకోండి." },
    { en: "Money leaks out easily on spending. Your rest has to be protected.", te: "ఖర్చుల్లో డబ్బు సులువుగా జారిపోతుంది. మీ విశ్రాంతిని కాపాడుకోవాలి." },
  ],
};
