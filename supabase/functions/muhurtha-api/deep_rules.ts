/** Concise traditional rules given to the deep1 interpreter. Rules, not sentences to copy. */
import { GRAHA_KARAKA, HOUSE_MEANING } from "./jyotisha.ts";

import { REMEDY_TABLE } from "./remedy_tables.ts";
import { GRAHA_KEYS } from "./grahas.ts";
import { NAK_EN, type P } from "./vedic_core.ts";
import type { DeepFacts } from "./deep_facts.ts";

const HOUSES = Object.entries(HOUSE_MEANING).map(([h, m]) => `${h}: ${m.replace(", longevity", "")}`).join("; ");
const GRAHAS = Object.entries(GRAHA_KARAKA).map(([p, m]) => `${p}: ${m}`).join("; ");

export const RULES = [
  `Houses — ${HOUSES}.`,
  `Grahas — ${GRAHAS}.`,
  "Synthesis: read a life area from its house, the house lord's placement and strength, occupants, aspects and the natural significator together. A single placement is never a conclusion.",
  "Lordship: a planet carries the matters of the houses it rules into the house it occupies. Functional nature for the Lagna outranks natural benefic or malefic. Functional roles exist only for an exact Lagna; houses counted from the Moon (M1..M12) describe the mind and experience, not Lagna lordship.",
  "Dignity and strength: exalted, moolatrikona and own signs give results readily; enemy and debilitated signs give them with friction unless cancelled. Combustion, affliction and low bindus reduce delivery.",
  "Nakshatra: colours how a planet expresses itself; the nakshatra lord's placement and dignity show where that expression leads. Read the presiding deity, symbol and nature of the star together with the planet. Pada: each pada is one navamsa. Traditionally pada 1 leans to dharma (purpose), 2 to artha (material security), 3 to kama (desire and relationships), 4 to moksha (release and inner life). Use pada as a nuance, with the navamsa sign it falls in.",
  "D9 (Navamsa) refines the D1 promise, shows inner strength and marriage, and how results mature with age. Vargottama strengthens a planet. D10 (Dasamsa) refines work and public standing only. Neither replaces D1.",
  "Yogas: a yoga is a combination that colours the whole life area of its planets. Weigh it by grade and weaknesses, and say how a weakness or cancellation changes the result (delayed, mixed, or turned around). Merge yogas that promise the same thing. A yoga shows most in the periods of its planets.",
  "Behaviour: translate every combination into what the person does, wants, avoids or struggles with in ordinary situations at work, at home, with money and with people.",
  "Jaimini: Atmakaraka shows the soul's drive, Amatyakaraka the career helper, Darakaraka the spouse, Putrakaraka children. Arudha Lagna is how the world sees the person; Upapada concerns marriage.",
  "Vimshottari: a period activates the natal promise of its lord (houses ruled, occupied, aspected, signified). The sub-period lord works inside the main period. 6/8 and 2/12 relations between the two lords bring friction or expense; 5/9 and 3/11 flow more easily.",
  "Transits: from the natal Moon, Jupiter is favourable in 2, 5, 7, 9, 11 and Saturn in 3, 6, 11. Saturn in 12, 1, 2, 4 or 8 from the Moon is testing, softened by good bindus. A house touched by both Jupiter and Saturn is more likely to be active. Transits time what the dasha has switched on.",
  "Never discuss longevity, death or maraka. Never invent a rule or a chart fact.",
].join("\n");

/** Presiding deity, symbol, nature and gana of each nakshatra, with its traditional themes. */
export const STAR_RULES: Record<string, string> = {
  Ashwini: "Ashwini Kumaras; horse's head; swift; Deva. Initiative, healing, speed, helping others start.",
  Bharani: "Yama; yoni; fierce; Manushya. Restraint, endurance, carrying burdens, transformation.",
  Krittika: "Agni; razor; mixed; Rakshasa. Purification, sharp discernment, courage, cutting away excess.",
  Rohini: "Prajapati; ox cart; fixed; Manushya. Growth, fertility, comfort, beauty, material steadiness.",
  Mrigashira: "Soma; deer's head; soft; Deva. Searching, curiosity, gentle inquiry, restlessness.",
  Ardra: "Rudra; teardrop; sharp; Manushya. Storm and renewal, intense feeling, effort after upheaval.",
  Punarvasu: "Aditi; quiver of arrows; movable; Deva. Return, renewal, generosity, contentment.",
  Pushya: "Brihaspati; cow's udder; swift; Deva. Nourishment, teaching, care, protection.",
  Ashlesha: "Nagas; coiled serpent; sharp; Rakshasa. Insight, strategy, holding on, guarded intensity.",
  Magha: "Pitris; throne; fierce; Rakshasa. Ancestry, lineage, authority, pride in tradition.",
  "Purva Phalguni": "Bhaga; front legs of a bed; fierce; Manushya. Pleasure, creativity, romance, rest.",
  "Uttara Phalguni": "Aryaman; back legs of a bed; fixed; Manushya. Patronage, contracts, friendship, reliability.",
  Hasta: "Savitar; hand; swift; Deva. Skill of the hands, craft, resourcefulness, cleverness.",
  Chitra: "Tvashtar; bright jewel; soft; Rakshasa. Design, craftsmanship, appearance, building.",
  Swati: "Vayu; young shoot in the wind; movable; Deva. Independence, flexibility, trade, self-reliance.",
  Vishakha: "Indra and Agni; triumphal arch; mixed; Rakshasa. Focused ambition, determination, rivalry.",
  Anuradha: "Mitra; lotus; soft; Deva. Friendship, devotion, cooperation, loyalty.",
  Jyeshtha: "Indra; earring; sharp; Rakshasa. Seniority, protection, responsibility, control.",
  Mula: "Nirriti; tied roots; sharp; Rakshasa. Getting to the root, uprooting, inquiry, letting go.",
  "Purva Ashadha": "Apas; fan; fierce; Manushya. Invigoration, conviction, persuasion, pride.",
  "Uttara Ashadha": "Vishvadevas; elephant tusk; fixed; Manushya. Lasting victory, integrity, principled effort.",
  Shravana: "Vishnu; ear; movable; Deva. Listening, learning, preserving knowledge, connection.",
  Dhanishta: "Vasus; drum; movable; Rakshasa. Rhythm, wealth, group effort, music.",
  Shatabhisha: "Varuna; empty circle; movable; Rakshasa. Healing, secrecy, independence, research.",
  "Purva Bhadrapada": "Aja Ekapada; sword; fierce; Manushya. Intensity, idealism, austerity, extremes.",
  "Uttara Bhadrapada": "Ahirbudhnya; twins; fixed; Manushya. Depth, patience, wisdom, steadiness.",
  Revati: "Pushan; fish; soft; Deva. Safe passage, nourishment, compassion, guidance.",
};

/** How each star tends to show in everyday behaviour. Reference notes, not sentences to copy. */
export const STAR_BEHAVIOUR: Record<string, string> = {
  "Ashwini": "Acts first; can start more than they finish.",
  "Bharani": "Carries heavy duty; holds resentment when limits are crossed.",
  "Krittika": "Blunt and exacting; can sound harsh while trying to improve things.",
  "Rohini": "Builds comfort steadily; clings to what is familiar.",
  "Mrigashira": "Keeps exploring options; delays the decision.",
  "Ardra": "Thinks through upheaval; can brood in mental storms.",
  "Punarvasu": "Restarts after setbacks; can repeat old cycles.",
  "Pushya": "Looks after others; over-gives and tires.",
  "Ashlesha": "Reads hidden motives; can turn guarded or suspicious.",
  "Magha": "Wants dignity and respect; hurt when it is missing.",
  "Purva Phalguni": "Warm and pleasure-loving; puts off hard choices.",
  "Uttara Phalguni": "Keeps commitments; can feel bound by promises made too soon.",
  "Hasta": "Fixes details with skill; over-corrects and fusses.",
  "Chitra": "Cares about design and polish; can favour appearance over substance.",
  "Swati": "Values freedom and adapts; drifts without an anchor.",
  "Vishakha": "Pursues a target relentlessly; impatience and rivalry.",
  "Anuradha": "Loyal friend; carries loyalty even when it weighs.",
  "Jyeshtha": "Takes charge under pressure; can become controlling.",
  "Mula": "Digs to the root; can tear down before rebuilding.",
  "Purva Ashadha": "Persuades with conviction; overstates before proof.",
  "Uttara Ashadha": "Wins slowly by principle; can turn rigid with duty.",
  "Shravana": "Listens and remembers; worries about what people say.",
  "Dhanishta": "Coordinates people and money; pushes the pace too hard.",
  "Shatabhisha": "Diagnoses quietly; isolates instead of asking for help.",
  "Purva Bhadrapada": "Intense ideals; swings to extremes when disappointed.",
  "Uttara Bhadrapada": "Calm depth; holds feelings in for too long.",
  "Revati": "Guides and protects others; can be too trusting."
};

/** Only the nakshatras this chart actually uses. */
export function starRules(f: DeepFacts) {
  const used = NAK_EN.filter((n) => f.facts.some((x) => (x.kind === "nakshatra" || x.kind === "lagna") && x.text.includes(n)));
  return used.map((n) => `- ${n}: ${STAR_RULES[n] ?? ""} In behaviour: ${STAR_BEHAVIOUR[n] ?? ""}`).join("\n");
}

/** Safe, free traditional practices per planet. No gemstones. */
export function remedyOptions() {
  return Object.fromEntries(GRAHA_KEYS.map((p) => {
    const r = REMEDY_TABLE[p];
    return [p, `${r.weekday.en}; deity ${r.deity.en}; ${r.daana.en} ${r.seva.en}`];
  })) as Record<P, string>;
}
