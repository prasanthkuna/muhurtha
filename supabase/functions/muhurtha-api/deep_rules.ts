/** Concise traditional rules given to the deep1 interpreter. Rules, not sentences to copy. */
import { GRAHA_KARAKA, HOUSE_MEANING } from "./jyotisha.ts";
import { NAK_MEANING } from "./meanings.ts";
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
  "Lordship: a planet carries the matters of the houses it rules into the house it occupies. Functional nature for the Lagna outranks natural benefic or malefic.",
  "Dignity and strength: exalted, moolatrikona and own signs give results readily; enemy and debilitated signs give them with friction unless cancelled. Combustion, affliction and low bindus reduce delivery.",
  "Nakshatra: colours how a planet expresses itself; the nakshatra lord's placement shows where that expression leads. Pada is a fine nuance only.",
  "D9 (Navamsa) refines the D1 promise, shows inner strength and marriage, and how results mature with age. Vargottama strengthens a planet. D10 (Dasamsa) refines work and public standing only. Neither replaces D1.",
  "Yogas: weigh by grade and weaknesses. Merge yogas that promise the same thing.",
  "Jaimini: Atmakaraka shows the soul's drive, Amatyakaraka the career helper, Darakaraka the spouse, Putrakaraka children. Arudha Lagna is how the world sees the person; Upapada concerns marriage.",
  "Vimshottari: a period activates the natal promise of its lord (houses ruled, occupied, aspected, signified). The sub-period lord works inside the main period. 6/8 and 2/12 relations between the two lords bring friction or expense; 5/9 and 3/11 flow more easily.",
  "Transits: from the natal Moon, Jupiter is favourable in 2, 5, 7, 9, 11 and Saturn in 3, 6, 11. Saturn in 12, 1, 2, 4 or 8 from the Moon is testing, softened by good bindus. A house touched by both Jupiter and Saturn is more likely to be active. Transits time what the dasha has switched on.",
  "Never discuss longevity, death or maraka. Never invent a rule or a chart fact.",
].join("\n");

/** Only the nakshatras this chart actually uses. */
export function starRules(f: DeepFacts) {
  const used = NAK_EN.filter((n) => f.facts.some((x) => (x.kind === "nakshatra" || x.kind === "lagna") && x.text.includes(n)));
  return used.map((n) => `${n}: ${NAK_MEANING[n]?.meaning.en ?? ""}`).join("; ");
}

/** Safe, free traditional practices per planet. No gemstones. */
export function remedyOptions() {
  return Object.fromEntries(GRAHA_KEYS.map((p) => {
    const r = REMEDY_TABLE[p];
    return [p, `${r.weekday.en}; deity ${r.deity.en}; ${r.daana.en} ${r.seva.en}`];
  })) as Record<P, string>;
}
