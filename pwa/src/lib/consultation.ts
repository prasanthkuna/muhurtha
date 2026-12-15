export const SIGN_TE: Record<string, string> = { Aries: "మేషం", Taurus: "వృషభం", Gemini: "మిథునం", Cancer: "కర్కాటకం", Leo: "సింహం", Virgo: "కన్య", Libra: "తుల", Scorpio: "వృశ్చికం", Sagittarius: "ధనుస్సు", Capricorn: "మకరం", Aquarius: "కుంభం", Pisces: "మీనం" };
export const NAK_TE: Record<string, string> = { Ashwini: "అశ్విని", Bharani: "భరణి", Krittika: "కృత్తిక", Rohini: "రోహిణి", Mrigashira: "మృగశిర", Ardra: "ఆరుద్ర", Punarvasu: "పునర్వసు", Pushya: "పుష్యమి", Ashlesha: "ఆశ్లేష", Magha: "మఖ", "Purva Phalguni": "పుబ్బ", "Uttara Phalguni": "ఉత్తర", Hasta: "హస్త", Chitra: "చిత్త", Swati: "స్వాతి", Vishakha: "విశాఖ", Anuradha: "అనూరాధ", Jyeshtha: "జ్యేష్ఠ", Mula: "మూల", "Purva Ashadha": "పూర్వాషాఢ", "Uttara Ashadha": "ఉత్తరాషాఢ", Shravana: "శ్రవణం", Dhanishta: "ధనిష్ఠ", Shatabhisha: "శతభిషం", "Purva Bhadrapada": "పూర్వాభాద్ర", "Uttara Bhadrapada": "ఉత్తరాభాద్ర", Revati: "రేవతి" };

export type Consultation = {
  version: "consultation1";
  locale: "en" | "te";
  lagna: number;
  moon: number;
  star: number;
  pada: number;
  planets: { name: string; degree?: number; sign: number; house: number; rules: number[]; aspects: number[] }[];
  chapters: { id: string; title: string; paragraphs: string[]; basis: string[] }[];
};

// Only render the complete edition for this reader's selected language.
export function edition(book: Consultation | undefined, locale: string) {
  if (book?.version !== "consultation1" || book.locale !== locale ||
      !Array.isArray(book.planets) || book.planets.length !== 9 ||
      !Array.isArray(book.chapters) || book.chapters.length < 8 ||
      book.chapters[0]?.id !== "portrait" || book.chapters.at(-1)?.id !== "closing" ||
      !book.chapters.every(ch => ch.title && ch.paragraphs?.length >= 3)) return;
  return book;
}
