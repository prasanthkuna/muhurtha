import { grahaName } from "@/design-system/graha";
import { NAK_TE, SIGN_TE, type Consultation, type Planet } from "@/lib/consultation";

export type Loc = "en" | "te";

export const signNames = (loc: Loc) => loc === "te" ? Object.values(SIGN_TE) : Object.keys(SIGN_TE);
export const starName = (loc: Loc, i: number) => (loc === "te" ? Object.values(NAK_TE) : Object.keys(NAK_TE))[i] ?? "";
export const planetName = (loc: Loc, p: string) => loc === "te" ? grahaName(p, "te") : p;

const ABBR: Record<Loc, Record<string, string>> = {
  en: { Sun: "Su", Moon: "Mo", Mars: "Ma", Mercury: "Me", Jupiter: "Ju", Venus: "Ve", Saturn: "Sa", Rahu: "Ra", Ketu: "Ke" },
  te: { Sun: "సూ", Moon: "చం", Mars: "కు", Mercury: "బు", Jupiter: "గు", Venus: "శు", Saturn: "శ", Rahu: "రా", Ketu: "కే" },
};
export const planetAbbr = (loc: Loc, p: string) => ABBR[loc][p] ?? p.slice(0, 2);

/** Signs a planet rules (own signs), 0-based from Aries; used to mark "own sign" without relying on the engine. */
const OWN: Record<string, number[]> = {
  Sun: [4], Moon: [3], Mars: [0, 7], Mercury: [2, 5], Jupiter: [8, 11], Venus: [1, 6], Saturn: [9, 10],
};
export function dignityOf(p: Planet): "exalted" | "debilitated" | "own" | null {
  const d = (p.dignity ?? "").toLowerCase();
  if (d.startsWith("exalt")) return "exalted";
  if (d.startsWith("debil")) return "debilitated";
  if (d === "own" || d.startsWith("own")) return "own";
  return OWN[p.name]?.includes(p.sign) ? "own" : null;
}

export const houseOfSign = (book: Pick<Consultation, "lagna">, sign: number) => ((sign - book.lagna + 12) % 12) + 1;
export const signOfHouse = (book: Pick<Consultation, "lagna">, house: number) => (book.lagna + house - 1) % 12;

export const TOPIC_HOUSE_NO: Record<string, number> = {
  portrait: 1, mind: 4, authority: 10, work: 10, wealth: 2, relationship: 7, home: 4,
  learning: 5, distance: 12, friction: 6, patterns: 9, closing: 1,
};

type Copy = Record<string, string>;
const EN: Copy = {
  kicker: "Your birth chart",
  asc: "Rising", moon: "Moon", star: "Birth star",
  rising: "{s} rising", moonSign: "{s} Moon", pada: "pada {n}",
  strong: "Strong at", watch: "Watch for", action: "Try this",
  reasoning: "Read the reasoning", hide: "Hide the reasoning",
  ask: "Ask about this", showing: "Showing", clear: "Clear", back: "Back to reading",
  chartTitle: "Your chart", chartHint: "Tap a house to see what sits there. Tap a point on any card to light it up here.",
  chartNote: "Whole-sign houses · Lahiri sidereal", chartAria: "Birth chart, south Indian style. Twelve houses; tap one for details.",
  centre: "Rāśi chart", south: "South", north: "North",
  house: "House {n}", empty: "No planet sits here.", ruler: "Ruled by {p}, sitting in house {h}.", seenBy: "Looked at by {p}.",
  emptyRead: "An empty house is not a weak one. It is read through its ruler.",
  here: "In this house", retro: "moving backward", exalted: "at its best here", debilitated: "under strain here", own: "at home here",
  table: "All twelve houses in a table", tableNote: "Lahiri sidereal · Whole signs · Nodal aspects excluded",
  occupants: "Planets", rulerLbl: "Ruler", aspectedBy: "Looked at by", houseIn: "house {h}",
  yogasTitle: "Special patterns in your chart", yogasLead: "Classical combinations that your chart actually forms, and the condition each one needs.",
  yogaWhy: "Why it is in your chart", yogaLimit: "Where it stops", yogaNow: "Active in your current period", yogaNowTail: "See your life map",
  yogaHighlight: "Show on chart", yogaStanding: "A pattern like this is there from birth. A period can bring it forward; it cannot guarantee an event.",
  cont: "Your current period", bond: "Relationships",
  chapters: "Chapters",
  mark_asc: "Asc", mark_moon: "Moon",
};
const TE: Copy = {
  kicker: "మీ జన్మ జాతకం",
  asc: "లగ్నం", moon: "జన్మరాశి", star: "జన్మ నక్షత్రం",
  rising: "{s} లగ్నం", moonSign: "{s} రాశి", pada: "{n}వ పాదం",
  strong: "బలం", watch: "జాగ్రత్త", action: "ప్రయత్నించండి",
  reasoning: "కారణాలు చదవండి", hide: "కారణాలు మూసివేయండి",
  ask: "దీని గురించి అడగండి", showing: "చూపిస్తున్నది", clear: "తొలగించు", back: "చదువుతున్న చోటికి",
  chartTitle: "మీ జాతక చక్రం", chartHint: "ఒక ఇంటిని తాకితే అక్కడి వివరాలు కనిపిస్తాయి. ఏ కార్డులోనైనా ఒక అంశాన్ని తాకితే ఇక్కడ వెలుగుతుంది.",
  chartNote: "రాశికి ఒక భావం · లాహిరి అయనాంశం", chartAria: "జాతక చక్రం, దక్షిణ భారత శైలి. పన్నెండు గృహాలు; వివరాల కోసం ఒకటి తాకండి.",
  centre: "రాశి చక్రం", south: "దక్షిణ", north: "ఉత్తర",
  house: "{n}వ భావం", empty: "ఇక్కడ ఏ గ్రహమూ లేదు.", ruler: "అధిపతి {p}, {h}వ భావంలో ఉన్నాడు.", seenBy: "{p} దృష్టి ఉంది.",
  emptyRead: "ఖాళీగా ఉన్న భావం బలహీనమైనది కాదు. దాన్ని దాని అధిపతి ద్వారా చదువుతారు.",
  here: "ఈ భావంలో", retro: "వక్రగతిలో", exalted: "ఇక్కడ అత్యుత్తమ స్థితి", debilitated: "ఇక్కడ ఒత్తిడిలో", own: "ఇక్కడ స్వస్థానంలో",
  table: "పన్నెండు భావాలు, పట్టికలో", tableNote: "లాహిరి అయనాంశం · రాశికి ఒక భావం · రాహుకేతువుల దృష్టులు లెక్కించలేదు",
  occupants: "గ్రహాలు", rulerLbl: "అధిపతి", aspectedBy: "దృష్టులు", houseIn: "{h}వ భావం",
  yogasTitle: "మీ జాతకంలోని ప్రత్యేక కలయికలు", yogasLead: "మీ జాతకంలో నిజంగా ఏర్పడిన సంప్రదాయ కలయికలు, ప్రతిదానికీ కావలసిన షరతు.",
  yogaWhy: "మీ జాతకంలో ఎందుకు ఉంది", yogaLimit: "ఎక్కడ ఆగుతుంది", yogaNow: "మీ ప్రస్తుత దశలో చురుకుగా ఉంది", yogaNowTail: "జీవిత పటం చూడండి",
  yogaHighlight: "చక్రంలో చూపించు", yogaStanding: "ఇలాంటి కలయిక పుట్టుక నుంచే ఉంటుంది. దశ దాన్ని ముందుకు తీసుకురావచ్చు; ఏదైనా జరుగుతుందని హామీ ఇవ్వదు.",
  cont: "ప్రస్తుత దశ", bond: "బంధాలు",
  chapters: "అధ్యాయాలు",
  mark_asc: "లగ్న", mark_moon: "చంద్ర",
};

export const TOPIC_LABEL: Record<Loc, Record<string, string>> = {
  en: { portrait: "The whole picture", mind: "Mind and feelings", authority: "Responsibility", work: "Work", wealth: "Money", relationship: "Relationships", home: "Home and family", learning: "Learning", distance: "Distance and letting go", friction: "Under pressure", patterns: "How it fits together", closing: "In closing" },
  te: { portrait: "మొత్తం చిత్రం", mind: "మనసు, భావాలు", authority: "బాధ్యత", work: "పని", wealth: "డబ్బు", relationship: "బంధాలు", home: "ఇల్లు, కుటుంబం", learning: "నేర్చుకోవడం", distance: "దూరం, వదులుకోవడం", friction: "ఒత్తిడిలో", patterns: "అన్నీ కలిసే తీరు", closing: "చివరిగా" },
};

export function tr(loc: Loc, key: string, vars?: Record<string, string | number>) {
  let s = (loc === "te" ? TE : EN)[key] ?? EN[key] ?? key;
  for (const [k, v] of Object.entries(vars ?? {})) s = s.replace(`{${k}}`, String(v));
  return s;
}
