/**
 * Deterministic festival and personal-day calendar (amanta, Lahiri, sunrise tithi).
 * No I/O. Names are household words; Telugu and Hindi stay in their own scripts.
 */
import { DateTime } from "luxon";
import { siderealLon } from "./grahas.ts";
import { indices } from "./panchanga.ts";
import { sunriseSunset } from "./solar.ts";

export type Place = { zone: string; lat: number; lng: number };
export type Tri = { en: string; te: string; hi: string };
export type FestivalDay = { date: string; key: string; kind: "festival" | "vrat"; name: Tri };

const tri = (en: string, te: string, hi: string): Tri => ({ en, te, hi });
const MONTH = ["Chaitra", "Vaishakha", "Jyeshtha", "Ashadha", "Shravana", "Bhadrapada", "Ashwin", "Kartika", "Margashirsha", "Pausha", "Magha", "Phalguna"];

function rise(date: string, p: Place): { sunrise: Date; sunset: Date } | null {
  const day = DateTime.fromISO(date, { zone: p.zone });
  if (!day.isValid) return null;
  const sun = sunriseSunset(day.set({ hour: 12, minute: 0 }).toJSDate(), p.lat, p.lng);
  return Number.isFinite(sun.sunrise.getTime()) ? sun : null;
}
function sunSign(at: Date): number {
  return Math.floor(((siderealLon("Sun", at) % 360) + 360) % 360 / 30);
}
function shift(date: string, p: Place, days: number): string {
  return DateTime.fromISO(date, { zone: p.zone }).plus({ days }).toISODate()!;
}

/** Amanta month, 0 = Chaitra. Named by the Sun's sign at the Amavasya that opened the month. */
export function amantaMonth(date: string, p: Place): number | null {
  let d = shift(date, p, -1);
  for (let i = 0; i < 32; i++) {
    const sun = rise(d, p);
    if (!sun) return null;
    if (indices(sun.sunrise).tithi === 29) return (sunSign(sun.sunrise) + 1) % 12;
    d = shift(d, p, -1);
  }
  return null;
}

const EKADASHI: Record<string, Tri> = {
  "2:10": tri("Nirjala Ekadashi", "నిర్జల ఏకాదశి", "निर्जला एकादशी"),
  "3:10": tri("Devshayani Ekadashi", "తొలి ఏకాదశి", "देवशयनी एकादशी"),
  "7:10": tri("Devuthani Ekadashi", "ఉత్థాన ఏకాదశి", "देवउठनी एकादशी"),
  "8:10": tri("Vaikuntha Ekadashi", "ముక్కోటి ఏకాదశి", "वैकुंठ एकादशी"),
};
const NAMED: { key: string; kind: FestivalDay["kind"]; month: number; tithi: number; name: Tri }[] = [
  { key: "ugadi", kind: "festival", month: 0, tithi: 0, name: tri("Ugadi", "ఉగాది", "गुड़ी पड़वा") },
  { key: "rama_navami", kind: "festival", month: 0, tithi: 8, name: tri("Sri Rama Navami", "శ్రీ రామ నవమి", "श्री राम नवमी") },
  { key: "akshaya", kind: "festival", month: 1, tithi: 2, name: tri("Akshaya Tritiya", "అక్షయ తృతీయ", "अक्षय तृतीया") },
  { key: "guru_purnima", kind: "festival", month: 3, tithi: 14, name: tri("Guru Purnima", "గురు పౌర్ణమి", "गुरु पूर्णिमा") },
  { key: "janmashtami", kind: "festival", month: 4, tithi: 22, name: tri("Krishna Janmashtami", "శ్రీకృష్ణ జన్మాష్టమి", "कृष्ण जन्माष्टमी") },
  { key: "vinayaka", kind: "festival", month: 5, tithi: 3, name: tri("Vinayaka Chaturthi", "వినాయక చవితి", "गणेश चतुर्थी") },
  { key: "navaratri", kind: "festival", month: 6, tithi: 0, name: tri("Navaratri begins", "దేవీ నవరాత్రి మొదలు", "नवरात्रि आरंभ") },
  { key: "vijayadashami", kind: "festival", month: 6, tithi: 9, name: tri("Vijayadashami", "విజయదశమి", "विजयादशमी") },
  { key: "dhanteras", kind: "festival", month: 6, tithi: 27, name: tri("Dhanteras", "ధన త్రయోదశి", "धनतेरस") },
  { key: "naraka", kind: "festival", month: 6, tithi: 28, name: tri("Naraka Chaturdashi", "నరక చతుర్దశి", "नरक चतुर्दशी") },
  { key: "deepavali", kind: "festival", month: 6, tithi: 29, name: tri("Deepavali", "దీపావళి", "दीपावली") },
  { key: "karthika_purnima", kind: "festival", month: 7, tithi: 14, name: tri("Karthika Purnima", "కార్తీక పౌర్ణమి", "कार्तिक पूर्णिमा") },
  { key: "dattatreya", kind: "festival", month: 8, tithi: 14, name: tri("Dattatreya Jayanti", "దత్తాత్రేయ జయంతి", "दत्तात्रेय जयंती") },
  { key: "ratha_saptami", kind: "festival", month: 10, tithi: 6, name: tri("Ratha Saptami", "రథ సప్తమి", "रथ सप्तमी") },
  { key: "maha_shivaratri", kind: "vrat", month: 10, tithi: 28, name: tri("Maha Shivaratri", "మహా శివరాత్రి", "महाशिवरात्रि") },
  { key: "holi", kind: "festival", month: 11, tithi: 14, name: tri("Holi", "హోళీ", "होली") },
];

function dayFestivals(date: string, p: Place): FestivalDay[] {
  const sun = rise(date, p);
  if (!sun) return [];
  const n = indices(sun.sunrise);
  const month = amantaMonth(date, p);
  const out: FestivalDay[] = [];
  const push = (key: string, kind: FestivalDay["kind"], name: Tri) => {
    if (!out.some((x) => x.key === key)) out.push({ date, key, kind, name });
  };
  if (month != null) {
    for (const f of NAMED) if (f.month === month && f.tithi === n.tithi) push(f.key, f.kind, f.name);
    if (n.tithi === 10 || n.tithi === 25) {
      const special = EKADASHI[`${month}:${n.tithi}`];
      push(special ? `ekadashi_${MONTH[month]}` : "ekadashi", "vrat", special ?? tri("Ekadashi", "ఏకాదశి", "एकादशी"));
    }
    if (n.tithi === 14) push("purnima", "vrat", tri("Purnima", "పౌర్ణమి", "पूर्णिमा"));
    if (n.tithi === 29) push("amavasya", "vrat", tri("Amavasya", "అమావాస్య", "अमावस्या"));
    if (n.tithi === 18) push("sankashti", "vrat", tri("Sankashti Chaturthi", "సంకష్ట హర చతుర్థి", "संकष्टी चतुर्थी"));
    if (n.tithi === 28 && month !== 10) push("masa_shivaratri", "vrat", tri("Masa Shivaratri", "మాస శివరాత్రి", "मास शिवरात्रि"));
  }
  const set = indices(sun.sunset);
  if (set.tithi === 12 || set.tithi === 27) push("pradosham", "vrat", tri("Pradosham", "ప్రదోషం", "प्रदोष"));
  const prev = rise(shift(date, p, -1), p);
  if (prev) {
    const a = sunSign(prev.sunrise), b = sunSign(sun.sunrise);
    if (a !== b) {
      const name = b === 9 ? tri("Makara Sankranti", "మకర సంక్రాంతి", "मकर संक्रांति") : tri("Sankranti", "సంక్రాంతి", "संक्रांति");
      push("sankranti", "festival", name);
      if (b === 9) out.push({ date: shift(date, p, -1), key: "bhogi", kind: "festival", name: tri("Bhogi", "భోగి", "भोगी") });
    }
  }
  return out;
}

/** Festivals and vrats whose sunrise (or sunset, for Pradosham) falls in [from, to). */
export function festivalsBetween(fromISO: string, toISO: string, place: Place): FestivalDay[] {
  const out: FestivalDay[] = [];
  let d = fromISO;
  const end = DateTime.fromISO(toISO, { zone: place.zone });
  for (let i = 0; i < 400 && DateTime.fromISO(d, { zone: place.zone }) < end; i++) {
    out.push(...dayFestivals(d, place));
    d = shift(d, place, 1);
  }
  // Varalakshmi: the Friday before Shravana Purnima.
  const purnima = out.find((x) => x.key === "purnima" && amantaMonth(x.date, place) === 4);
  if (purnima) {
    let f = purnima.date;
    for (let i = 0; i < 7; i++) {
      f = shift(f, place, -1);
      if (DateTime.fromISO(f, { zone: place.zone }).weekday % 7 === 5) {
        out.push({ date: f, key: "varalakshmi", kind: "vrat", name: tri("Varalakshmi Vratam", "వరలక్ష్మీ వ్రతం", "वरलक्ष्मी व्रत") });
        break;
      }
    }
  }
  return out.filter((x) => x.date >= fromISO && x.date < toISO).sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
}

/** Dates whose sunrise nakshatra is the natal star. */
export function starDays(natalNakIndex: number, fromISO: string, toISO: string, place: Place): string[] {
  const out: string[] = [];
  let d = fromISO;
  const end = DateTime.fromISO(toISO, { zone: place.zone });
  for (let i = 0; i < 400 && DateTime.fromISO(d, { zone: place.zone }) < end; i++) {
    const sun = rise(d, place);
    if (sun && indices(sun.sunrise).nakshatra === natalNakIndex) out.push(d);
    d = shift(d, place, 1);
  }
  return out;
}

/** Next sunrise on/after `fromISO` with the birth tithi while the Sun is in the birth sign. */
export function tithiBirthday(birthUtcISO: string, fromISO: string, place: Place): string | null {
  const birth = new Date(birthUtcISO);
  const want = indices(birth);
  const sign = sunSign(birth);
  let d = fromISO;
  for (let i = 0; i < 400; i++) {
    const sun = rise(d, place);
    if (sun && indices(sun.sunrise).tithi === want.tithi && sunSign(sun.sunrise) === sign) return d;
    d = shift(d, place, 1);
  }
  return null;
}
