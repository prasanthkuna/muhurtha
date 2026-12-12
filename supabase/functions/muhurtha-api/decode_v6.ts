/**
 * Decode v6 (MUH-12, Dec 2026): the redesigned Decode screen ("3 sides of you" + 12 life topics).
 * Two calls on the reading model: (1) identity, 3 sides, misread, trio, weekly lines, chapter line;
 * (2) twelve life topics, one per house. The chart layers drive the content (rising sign = how
 * you come across, Moon = inner mind, birth star = core nature, houses = where it plays out) but
 * the text is plain everyday words: no astrology terms, no numbers, no ratings. Stored as
 * content.decode6 next to the old profile/areas (untouched), so old screens and rollback stay
 * trivial. Off for new readings unless env DECODE_V6 is set; admins can dry-run one reading.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { costUsd, createResponse, readingModel, type ResponseObject } from "./openai_responses.ts";
import type { ReadingLocale, V2Facts } from "./reading_v2.ts";
import { decodeJargon, hasAlien, looksTruncated, wrongScript } from "./reading_v5.ts";
import { NAKSHATRAS } from "./vimshottari.ts";

export const DECODE6_VERSION = "decode-v6.1";

/** Env DECODE_V6: unset = ON for every locale (rolled out Dec 2026); "0"/"false" = off; or a list like "en,te". */
export function decodeV6Enabled(locale: string): boolean {
  const env = (Deno.env.get("DECODE_V6") ?? "").trim().toLowerCase();
  if (!env) return true;
  if (env === "0" || env === "false") return false;
  if (env === "1" || env === "true" || env === "all") return true;
  return env.split(",").map((x) => x.trim()).includes(locale);
}

export const TOPICS: { id: string; house: number; en: string; te: string; hi: string }[] = [
  { id: "self", house: 1, en: "You & health", te: "మీరు, మీ ఆరోగ్యం", hi: "आप और सेहत" },
  { id: "money_family", house: 2, en: "Money & family", te: "డబ్బు, కుటుంబం", hi: "पैसा और परिवार" },
  { id: "courage_siblings", house: 3, en: "Courage, siblings & communication", te: "ధైర్యం, తోబుట్టువులు, మాటతీరు", hi: "हिम्मत, भाई-बहन और बातचीत" },
  { id: "home_mother", house: 4, en: "Home, mother & peace", te: "ఇల్లు, అమ్మ, మనశ్శాంతి", hi: "घर, माँ और सुकून" },
  { id: "romance_children", house: 5, en: "Romance, children & creativity", te: "ప్రేమ, పిల్లలు, సరదాలు", hi: "प्यार, बच्चे और रचनात्मकता" },
  { id: "daily_work", house: 6, en: "Daily work, routine & wellbeing", te: "రోజువారీ పని, అలవాట్లు, ఆరోగ్యం", hi: "रोज़ का काम, दिनचर्या और तंदुरुस्ती" },
  { id: "marriage_partners", house: 7, en: "Marriage, partners & deals", te: "పెళ్లి, జీవిత భాగస్వామి, ఒప్పందాలు", hi: "शादी, साझेदार और सौदे" },
  { id: "sudden_shared", house: 8, en: "Sudden changes & shared money", te: "అనుకోని మార్పులు, ఉమ్మడి డబ్బు", hi: "अचानक बदलाव और साझा पैसा" },
  { id: "luck_mentors", house: 9, en: "Luck, beliefs & mentors", te: "అదృష్టం, నమ్మకాలు, పెద్దల అండ", hi: "भाग्य, आस्था और गुरु" },
  { id: "career", house: 10, en: "Career & reputation", te: "ఉద్యోగం, మంచి పేరు", hi: "करियर और नाम" },
  { id: "gains_friends", house: 11, en: "Gains, friends & networks", te: "లాభాలు, స్నేహితులు, పరిచయాలు", hi: "लाभ, दोस्त और जान-पहचान" },
  { id: "spending_letting_go", house: 12, en: "Spending, rest, travel abroad & letting go", te: "ఖర్చులు, విశ్రాంతి, దూర ప్రయాణాలు, వదిలేయడం", hi: "खर्च, आराम, विदेश यात्रा और छोड़ना" },
];
const TOPIC_IDS = TOPICS.map((t) => t.id);
const STAR_LORDS = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
const SIGN_LORD: Record<string, string> = {
  aries: "Mars", taurus: "Venus", gemini: "Mercury", cancer: "Moon", leo: "Sun", virgo: "Mercury",
  libra: "Venus", scorpio: "Mars", sagittarius: "Jupiter", capricorn: "Saturn", aquarius: "Saturn", pisces: "Jupiter",
};

type Ev = { id: string; kind: string; ref: string; meaning: string; grahas?: string[]; houses?: number[] };

/** Houses an evidence item touches (stored list, else parsed from the calculation text). */
function housesOf(e: Ev): number[] {
  if (Array.isArray(e.houses) && e.houses.length) return e.houses.map(Number).filter((n) => n >= 1 && n <= 12);
  return [...(e.ref ?? "").matchAll(/\b(1[0-2]|[1-9])(st|nd|rd|th)\b/g)].map((m) => Number(m[1]));
}
/** The house a planet sits in (from its placement item). */
function seatOf(evs: Ev[], planet: string): number | null {
  const p = evs.find((e) => e.id === `p:${planet.toLowerCase()}`);
  if (!p) return null;
  const m = (p.ref ?? "").match(/\b(1[0-2]|[1-9])(st|nd|rd|th) from/);
  if (m) return Number(m[1]);
  const h = housesOf(p);
  return h.length ? h[0] : null;
}
export function lagnaLord(f: Pick<V2Facts, "chart">): string | null {
  const l = (f.chart?.evidence as Ev[] | undefined)?.find((e) => e.id === "lagna");
  const m = l?.ref.match(/lord (\w+)/i);
  if (m) return m[1];
  return SIGN_LORD[String(f.chart?.ref_sign ?? "").toLowerCase()] ?? null;
}
export function starLord(nakshatra: unknown): string | null {
  const i = NAKSHATRAS.findIndex((x) => x.toLowerCase() === String(nakshatra ?? "").trim().toLowerCase());
  return i >= 0 ? STAR_LORDS[i % 9] : null;
}

/** Which life topics are most active (occupants, conjunctions, yogas, aspects, current chapter).
 * Only the ORDER is used (top 4 open first); no score is ever shown. */
export function topicRank(f: Pick<V2Facts, "chart" | "chapters" | "current_chapter_id">): string[] {
  const evs = (f.chart?.evidence ?? []) as Ev[];
  const score = new Array(13).fill(0);
  for (const e of evs) {
    const hs = housesOf(e);
    if (e.kind === "placement" && hs.length) {
      score[hs[0]] += 3;
      for (const h of hs.slice(1)) score[h] += 0.5;
    } else if (e.kind === "conjunction" || e.kind === "yoga") for (const h of hs) score[h] += 2;
    else if (e.kind === "aspect") for (const h of hs) score[h] += 1;
    else if (e.kind === "dasha") for (const h of hs) score[h] += 1.5;
    else if (e.kind === "lordship" && hs.length > 1) score[hs[1]] += 0.5;
  }
  const cur = f.chapters?.find((c) => c.chapter_id === f.current_chapter_id);
  for (const lord of [cur?.md, cur?.ad].filter(Boolean) as string[]) {
    const s = seatOf(evs, lord);
    if (s) score[s] += 2;
  }
  const prefer = [10, 2, 7, 5, 1, 4, 11, 9, 6, 3, 8, 12];
  return TOPICS.map((t) => t.id).sort((a, b) => {
    const ha = TOPICS.find((t) => t.id === a)!.house, hb = TOPICS.find((t) => t.id === b)!.house;
    return score[hb] - score[ha] || prefer.indexOf(ha) - prefer.indexOf(hb);
  });
}

/** Hidden grounding: the three layers and each house's ruler/occupants, in engine words. */
export function decode6Grounding(f: V2Facts) {
  const evs = (f.chart?.evidence ?? []) as Ev[];
  const n = f.natal as Record<string, unknown>;
  const arch = (n.archetype ?? null) as Record<string, string> | null;
  const ll = lagnaLord(f);
  const sl = starLord(n.nakshatra);
  const pick = (pred: (e: Ev) => boolean) => evs.filter(pred).map((e) => `${e.ref} => ${e.meaning}`);
  const topicOf = (h: number | null) => (h ? TOPICS.find((t) => t.house === h)?.id ?? null : null);
  const exact = f.chart?.ref === "lagna";
  const layers = {
    outer: {
      plain_job: "how they come across and meet life: approach, pace, stamina, first impression",
      facts: [
        ...(exact ? pick((e) => e.id === "lagna") : [`Birth time not exact: use the Moon's sign for this side too`]),
        ...(ll ? pick((e) => e.id === `p:${ll.toLowerCase()}`) : []),
        ...pick((e) => e.kind === "placement" && housesOf(e)[0] === 1),
        ...pick((e) => e.kind === "yoga" && housesOf(e).includes(1)),
      ],
      shows_in_topic: topicOf(ll ? seatOf(evs, ll) : null),
    },
    inner: {
      plain_job: "their mind and feelings: what comforts them, what unsettles them, how they react",
      facts: [`Moon sign ${n.moon_sign ?? "?"}`, ...pick((e) => e.id === "p:moon" || (e.kind === "conjunction" && /moon/i.test(e.id)) || e.id === "d9:moon" || e.id === "y:gajakesari")],
      shows_in_topic: topicOf(seatOf(evs, "Moon")),
    },
    core: {
      plain_job: "their deepest instinctive nature, the core of who they are (this sets the title)",
      facts: [`Birth star ${n.nakshatra ?? "?"}${arch ? `: core ${arch.core}; strength ${arch.strength}; shadow ${arch.shadow}` : ""}`, ...(sl ? pick((e) => e.id === `p:${sl.toLowerCase()}`) : [])],
      shows_in_topic: topicOf(sl ? seatOf(evs, sl) : null),
    },
  };
  const topics = TOPICS.map((t) => ({
    topic_id: t.id,
    plain_name: t.en,
    facts: pick((e) => e.kind !== "transit" && e.kind !== "dasha" && housesOf(e).includes(t.house)).slice(0, 7),
  }));
  const cur = f.chapters?.find((c) => c.chapter_id === f.current_chapter_id);
  return {
    locale: f.locale,
    name: f.subject?.name ?? null,
    age: f.age,
    life_stage: f.life_stage,
    birth_time_exact: exact,
    layers,
    current_chapter: cur ? { md: cur.md, ad: cur.ad, theme: (cur as unknown as { ad_theme?: string }).ad_theme ?? null, period: cur.period } : null,
    story_themes: (f.story?.themes ?? []).map((x) => x.line),
    topics,
  };
}

// ---------------------------------------------------------------- prompt

/** What each life topic must talk about (area-specific behaviour, never generic traits). */
export const TOPIC_ANGLE: Record<string, string> = {
  self: "their body, energy and how they look after themselves",
  money_family: "how they earn, save and spend, and their money duties to family",
  courage_siblings: "how they speak up, take the first step, siblings, short trips, messages",
  home_mother: "the feel of their home, their mother, a place of their own, peace of mind",
  romance_children: "how they flirt and show love, what they need from love, children, fun and hobbies",
  daily_work: "their daily routine, how they handle colleagues and problems, everyday health habits",
  marriage_partners: "what they need in a life partner, how they behave in a partnership or a deal",
  sudden_shared: "how they take sudden change, joint money and loans, secrets, digging deep",
  luck_mentors: "their beliefs, teachers and elders, long journeys, higher learning, luck",
  career: "their work style, ambition, how bosses and the public see them",
  gains_friends: "their friend circle, networks, how income grows, big wishes",
  spending_letting_go: "sleep, time alone, where money leaks, far-away travel, letting go",
};

export const LANG: Record<ReadingLocale, string> = {
  en: "Write in English: warm, witty, plain, like a sharp friend who knows them well. Short punchy lines; contractions are fine.",
  te: [
    "Write in Telugu script only. TONE: urban, young, conversational Telugu of Hyderabad and the coast, like the dialogue of a modern Telugu comedy-drama (think Vivek Athreya's films): natural rhythm, light situational wit, understatement, short punchy lines, a smile in the voice, never loud, never preachy, never bookish.",
    "ADDRESS: always మీరు (respectful, works for elders too), but with relaxed spoken endings: ఉంటారు, చేసేస్తారు, మర్చిపోతారు, అనిపిస్తుంది, వదిలేయండి, చెప్పేయండి, అంతే, కదా. Never నువ్వు, never textbook endings.",
    "NEVER bookish or grandhika forms: no కలదు, కలరు, అగును, చేయవలెను, చేయుము, యొక్క, మరియు, తద్వారా, గలవారు, అయినప్పటికీ, ఎడల.",
    "Everyday words over Sanskrit-heavy ones: పని (not కార్యం), ఆలోచన (not యోచన), ఏర్పాటు (not ప్రణాళిక), కాస్త తేడా (not అసంపూర్ణత), అందరిముందు (not బహిరంగంగా), సంపాదన (not ఆదాయం), తేటగా (not స్పష్టంగా), మెల్లగా (not క్రమంగా), చోట్లు (not ప్రదేశాలు), ప్రయాణాలు (not యాత్రలు), ఉద్యోగం (not వృత్తి), నమ్మకం (not విశ్వాసం), కంగారు (not ఆందోళన), ఓపిక (not సహనశీలత), మనసుపెట్టి or జాగ్రత్తగా (not శ్రద్ధగా), దారి or తేల్చడం (not పరిష్కారం), మెచ్చుకోండి or మంచి మాట చెప్పండి (not కృతజ్ఞత), మాట్లాడండి (not సంప్రదించండి), చెప్పండి (not తెలియజేయండి), పెట్టుకోండి (not కేటాయించండి), మనిషి (not వ్యక్తి), దగ్గరి (not సన్నిహిత), మీ భాగస్వామి or తోడున్న మనిషి (never తోడువారు).",
    "GRAMMAR: correct case endings, e.g. 'ఆ మనిషిని పలకరించండి' (not మనిషికి పలకరించండి). Say వాళ్లు for other people. Never translate English idioms word for word.",
    "PURE TELUGU: not a single English word, even ones people borrow in Telugu script (no టైమ్, ప్లాన్, ఫోకస్, ఆఫీస్, కెరీర్, ఓకే, టెన్షన్, ఫ్రెండ్స్, లైఫ్, బిజీ, సీరియస్, కూల్, జోక్). No Latin letters. Only Telugu letters (U+0C00 to U+0C7F): never Tamil script (like ம, க், ு), Kannada or Malayalam.",
    "WIT: the title, hook, misread and share line should carry a small playful twist, like a friend teasing kindly; the rest stays light and clear.",
    "TONE EXAMPLES (style only, never copy): titles like 'చిక్కులు విప్పే చేతులు' or 'లెక్క తప్పని మనసు'; share lines like 'నేను గొడవ చేయను, పని చేసేస్తాను అంతే.'; 'పని మొదలెడితే మీరు ఆపరు, భోజనం మాత్రం మర్చిపోతారు.' / 'బయటికి ప్రశాంతంగా కనిపిస్తారు, లోపల మాత్రం లెక్కలు నడుస్తూనే ఉంటాయి.' / 'అందరూ మిమ్మల్ని గంభీరం అనుకుంటారు; మీ చమత్కారం దగ్గరివాళ్లకే తెలుసు.' / 'ఖర్చు పెట్టేముందు మీ మనసు ఒక్కసారి లెక్క చూసుకుంటుంది.'",
  ].join(" "),
  hi: "Write in natural spoken Hindi (देवनागरी), warm, witty and respectful (आप). Everyday words, not Sanskrit-heavy; no English sentences. Short punchy lines.",
};

export function decode6System(locale: ReadingLocale): string {
  return [
    "You write the Decode screen of a personal-insight app as ONE short professional story about this person, the kind that makes them say 'this is so me' and share it.",
    "D1. THREE LAYERS (use them in your thinking only, never by name): OUTER = how they come across (rising sign, its ruler, first-house planets). INNER = mind and feelings (Moon's sign and seat). CORE = deepest instinct (birth star and its archetype). HOUSES = where each part of life plays out.",
    "D2. STORY, NOT CARDS: each section moves the story forward and adds a NEW idea. Never restate a trait, word or image already used in another section (no second mention of e.g. patience, details, fixing, steadiness). If an idea is used, find a different true angle from the facts.",
    "D3. SHORT AND INTUITIVE: one sentence per item, punchy, concrete, everyday. No filler, no throat-clearing, no 'this shows that'. Fewer words beat more words.",
    "D4. PLAIN WORDS ONLY. The reader knows NO astrology. Never write: rising sign, ascendant, Lagna, Moon sign, rashi, sign, nakshatra, birth star, star, pada, house, house numbers, lord, ruler, planet names (Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu, Ketu) or their Telugu/Hindi names, dasha, period, yoga, transit, exalted, debilitated, chart, horoscope, zodiac.",
    "D5. NO NUMBERS, NO RATINGS, NO PERCENTAGES, no scores, no digits. Words only.",
    "D6. Concrete and personal (the bill they check twice, the message they draft and delete), never horoscope filler, never fear, never guaranteed outcomes, no medical, legal or money certainty. Never assume a profession, or the gender of siblings, partners or children. Never state past events as fact.",
    "D7. Every text field is a complete sentence ending in punctuation (titles and headlines excepted). Respect length limits by writing less, never by cutting off.",
    `D8. ${LANG[locale]}`,
  ].join("\n");
}

const w = (n: number) => `${n} words max`;

export function decode6ProfileUser(g: ReturnType<typeof decode6Grounding>): string {
  return [
    "TASK 1: write the story part of Decode as JSON (schema given). First fill `plan`: one short English phrase per beat naming the ONE distinct idea that beat will carry (all different, no overlap). Then write each beat carrying only its own idea.",
    "STORY ARC, in order:",
    `- title (${w(4)}): a vivid nickname for who they are (core).`,
    `- one_liner (hook, ${w(12)}): the essence in one line; must not reuse the title's words.`,
    `- sides.outer: how others see them at first (outer). headline ${w(4)}; text one sentence ${w(14)}.`,
    `- sides.inner: what goes on inside (inner): what calms or shakes them. headline ${w(4)}; text one sentence ${w(14)}.`,
    `- sides.core: their true core (core), the thing that drives them. headline ${w(4)}; text one sentence ${w(14)}.`,
    `- misread (the twist): seen_as (${w(12)}) the wrong first impression ('You come across as…'; Telugu 'మీరు … లా కనిపిస్తారు'); really (${w(14)}) the surprising truth. Must be a new angle, not a repeat of the sides.`,
    `- superpower (${w(14)}): one gift not yet mentioned. trap (${w(14)}): the shadow side, not yet mentioned. trap_fix (four to eight words): a verb-first, doable fix in everyday words.`,
    `- week_lines: exactly 6 lines for work, money, people, rest, home, learning (one is shown per week). Each one sentence, ${w(12)}, starting with a verb.`,
    `- chapter_line (${w(14)}): what this stretch of life is about (current_chapter, in plain words).`,
    `- share_line (${w(12)}): first person ('I …'), witty, postable, no emoji.`,
    "",
    "PERSON AND LAYERS (hidden facts, never quote them):",
    JSON.stringify({ name: g.name, age: g.age, life_stage: g.life_stage, birth_time_exact: g.birth_time_exact, layers: g.layers, current_chapter: g.current_chapter, story_themes: g.story_themes }),
  ].join("\n");
}

export function decode6TopicsUser(g: ReturnType<typeof decode6Grounding>, story?: { visible: string; usedWords: string[] }): string {
  return [
    "TASK 2: write the twelve life topics of Decode as JSON (schema given), one per topic_id below, in that order.",
    `- line: ONE sentence, ${w(14)}: how this person behaves in THAT area of life (see each topic's angle: money is about money habits, love is about love), shaped by that topic's own facts. Specific, never a general personality trait.`,
    "- Every line must say something new: no idea, word or image shared with another topic or with the story below. Vary sentence openings.",
    story ? `THE STORY ALREADY TOLD (do not repeat its ideas or words):\n${story.visible}` : "",
    story?.usedWords.length ? `Do not use these words again: ${story.usedWords.join(", ")}` : "",
    "",
    "PERSON, LAYERS AND TOPIC FACTS (hidden facts, never quote them):",
    JSON.stringify({ name: g.name, age: g.age, life_stage: g.life_stage, layers: g.layers, current_chapter: g.current_chapter, topics: g.topics.map((t) => ({ ...t, angle: TOPIC_ANGLE[t.topic_id] })) }),
  ].filter(Boolean).join("\n");
}

const S = (description?: string) => ({ type: "string", ...(description ? { description } : {}) });
const O = (props: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(props), properties: props });
const side = () => O({ headline: S(), text: S() });

export const PROFILE6_SCHEMA = O({
  plan: O({ hook: S(), outer: S(), inner: S(), core: S(), twist: S(), superpower: S(), trap: S(), chapter: S() }),
  title: S(), one_liner: S(),
  sides: O({ outer: side(), inner: side(), core: side() }),
  misread: O({ seen_as: S(), really: S() }),
  superpower: S(), trap: S(), trap_fix: S(),
  week_lines: { type: "array", minItems: 6, maxItems: 6, items: S() },
  chapter_line: S(), share_line: S(),
});
const topicItem = () => O({ topic_id: { type: "string", enum: TOPIC_IDS }, line: S() });
export const TOPICS6_SCHEMA = O({ topics: { type: "array", minItems: 12, maxItems: 12, items: topicItem() } });
export const TOPICS6_FIX_SCHEMA = O({ topics: { type: "array", minItems: 1, maxItems: 12, items: topicItem() } });

export type Side6 = { headline: string; text: string; shows_in?: string };
export type Profile6 = {
  plan?: Record<string, string>;
  title: string; one_liner: string; why?: string;
  sides: { outer: Side6; inner: Side6; core: Side6 };
  misread: { seen_as: string; really: string };
  superpower: string; hidden_strength?: string; trap: string; trap_fix: string;
  week_lines: string[]; chapter_line: string; share_line: string;
};
/** v6.1 topics carry one `line`; v6.0 had headline/body/action (still rendered by the PWA). */
export type Topic6 = { topic_id: string; line?: string; headline?: string; body?: string; action?: string };
export type Decode6 = {
  version: string; locale: ReadingLocale; at: string;
  profile: Profile6; topics: Topic6[];
  /** Topic order: the most active first (the PWA opens the first four). Never shown as a score. */
  top: string[];
  topic_names: Record<string, string>;
};

// ---------------------------------------------------------------- validators

/** Telugu: bookish/grandhika markers and English loanwords written in Telugu script (both blocking). */
export const TE_BOOKISH = /(కలదు|కలరు|అగును|వలెను|చేయుము|యొక్క|మరియు|తద్వారా|గలవారు|అయినప్పటికీ|ఎడల|తోడువారు|శ్రద్ధగా|కృతజ్ఞత)/;
export const TE_LOANS = /(డీల్|బాస్|క్రెడిట్|రిమోట్|స్క్రీన్|ఫంక్షన్|మూడ్|టైమ్|టైం|ప్లాన్|ఫోకస్|ఆఫీస్|కెరీర్|ఓకే|టెన్షన్|ఫ్రెండ్|లైఫ్|వర్క్|మనీ|లవ్|హెల్త్|ఫ్యామిలీ|బిజీ|సూపర్|స్ట్రెస్|ప్రాజెక్ట్|టాస్క్|బడ్జెట్|డెడ్‌లైన్|రిలాక్స్|ఎనర్జీ|బ్యాలెన్స్|ఛాన్స్|మెసేజ్|ఫోన్|బ్రేక్|వీకెండ్|బాస్|టీమ్|మీటింగ్|గోల్|రొటీన్|సపోర్ట్|ప్రెజర్|సీరియస్|కూల్|జోక్)/;
export const NUMBER_RE = /[0-9%\u0C66-\u0C6F\u0966-\u096F]|\b(percent|per cent|out of|score|rating|rated)\b|శాతం|प्रतिशत/i;
const sentences = (t: string) => (t ?? "").trim().split(/(?<=[.!?।])\s+/).map((x) => x.trim()).filter(Boolean);
const words = (t: string) => (t ?? "").trim().split(/\s+/).filter(Boolean).length;

export type Flag6 = { at: string; reason: string; hit?: string };

// Repetition: a content-word stem in more than two story sections is repeated (repair); in more
// than three it is blocking. Grammar words and very short words are ignored.
const STOP_TE = new Set(["మీరు", "మీకు", "మీలో", "మీతో", "మీదే", "మీరే", "మీకే", "మిమ్మ", "మీది", "వాళ్", "దగ్గ", "ఉంటా", "ఉండే", "ఉండా", "ఉంటు", "ఉండం", "ఉండద", "చేస్", "చేయం", "చేయా", "చేసే", "చేసు", "చేయడ", "అనిప", "కూడా", "ఇంకా", "అందు", "ఎప్ప", "ఏదై", "ఒక్క", "కొంచ", "అంతే", "కానీ", "అయిత", "లేదా", "అవుత", "వస్త", "వచ్చ", "పెట్ట", "తీసు", "చూస్", "చూడం", "చూసు", "ఇప్ప", "ముంద", "తర్వ", "మనసు", "మనసే", "జీవి", "మనిష", "విషయ", "ఎక్కు", "బాగా", "అన్ని", "ఎవరి", "మాత్", "లాగా", "అనుక", "వెంట", "కావా", "ఉన్న", "ఉంది", "ఉన్నా", "అంటే", "చెప్", "మాట్", "వదిల", "నుంచ", "కోసం", "మీదా", "ఎలా", "ఏమిట", "అలాగ", "ఇలాగ", "ఇతరు", "అందర", "మొదల", "పనిల", "పనుల", "దాన్ని", "ప్రతి", "కనిపి", "కలిసి", "అవసరం", "ఎందుక", "అయినా", "ఉంటుం", "వల్ల", "గురించి", "ఇంట్లో", "మీరెప", "చేతిక"].map((x) => [...x].slice(0, 4).join("")));
const STOP_EN = new Set(["about", "there", "their", "which", "would", "could", "peopl", "thing", "every", "other", "someo", "somet", "these", "those", "where", "while", "befor", "after", "until", "yours", "yourself", "reall", "often", "still", "alway", "never", "being", "doing", "makes", "makin", "first", "start", "maybe", "throu", "aroun", "witho", "close", "right", "again", "place", "worth", "means", "inste", "befor", "every", "mostl", "quiet", "until", "might", "liste", "takes", "stret", "becom", "perso", "toward", "somebody", "anyth", "every", "littl"].map((x) => x.slice(0, 5)));
const STOP_HI = new Set(["आपके", "आपको", "आपकी", "लेकिन", "सकते", "होते", "करते", "रहते", "जाते", "वाले", "बहुत", "क्यों", "जैसे", "इसलि", "उनके", "लोगों"].map((x) => [...x].slice(0, 4).join("")));
export function stems(text: string, locale: ReadingLocale): string[] {
  const out = new Set<string>();
  for (const raw of (text ?? "").split(/[\s,.!?;:'"()\-–—‘’“”।]+/)) {
    const wd = locale === "en" ? raw.toLowerCase().replace(/[^a-z]/g, "") : raw.replace(/[\u200c\u200d]/g, "");
    const cps = [...wd];
    if (locale === "en" ? cps.length < 5 : cps.length < 4) continue;
    const st = cps.slice(0, locale === "en" ? 5 : 4).join("");
    if ((locale === "en" ? STOP_EN : locale === "te" ? STOP_TE : STOP_HI).has(st)) continue;
    out.add(st);
  }
  return [...out];
}
/** Sections of the visible story (week lines rotate, so they are excluded). */
export function storySections(d: { profile?: Partial<Profile6>; topics?: Topic6[] }): Record<string, string> {
  const p = d.profile ?? {};
  const s: Record<string, string> = {};
  if (p.title || p.one_liner) s.hook = `${p.title ?? ""} ${p.one_liner ?? ""}`;
  for (const k of ["outer", "inner", "core"] as const) if (p.sides?.[k]) s[k] = `${p.sides[k].headline} ${p.sides[k].text}`;
  if (p.misread) s.misread = `${p.misread.seen_as} ${p.misread.really}`;
  if (p.superpower) s.superpower = p.superpower;
  if (p.trap) s.trap = `${p.trap} ${p.trap_fix ?? ""}`;
  if (p.chapter_line) s.chapter = p.chapter_line;
  if (p.share_line) s.share = p.share_line;
  for (const t of d.topics ?? []) s[`topic.${t.topic_id}`] = topicText(t);
  return s;
}
export const topicText = (t: Topic6) => t.line ?? [t.headline, t.body].filter(Boolean).join(" ");
export function repeats(d: { profile?: Partial<Profile6>; topics?: Topic6[] }, locale: ReadingLocale): { stem: string; sections: string[] }[] {
  const where = new Map<string, string[]>();
  for (const [sec, text] of Object.entries(storySections(d))) for (const st of stems(text, locale)) where.set(st, [...(where.get(st) ?? []), sec]);
  return [...where.entries()].filter(([, secs]) => secs.length > 2).map(([stem, sections]) => ({ stem, sections }));
}
/** Most-used content stems of the story (fed to the topics call as words not to reuse). */
export function usedStems(profile: Partial<Profile6>, locale: ReadingLocale): string[] {
  const c = new Map<string, number>();
  for (const text of Object.values(storySections({ profile }))) for (const st of stems(text, locale)) c.set(st, (c.get(st) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([s]) => s);
}

/** Checks a field set: jargon, script (Telugu: no Latin letters at all), numbers, full sentences, repetition. */
export function decode6Flags(d: { profile?: Partial<Profile6>; topics?: Topic6[] }, locale: ReadingLocale): Flag6[] {
  const out: Flag6[] = [];
  const check = (at: string, text: string | undefined, kind: "sentence" | "head", maxW: number) => {
    const t = String(text ?? "").trim();
    if (!t) { out.push({ at, reason: "missing" }); return; }
    const j = decodeJargon(t, locale);
    if (j.length) out.push({ at, reason: "jargon", hit: j.join(",") });
    if (NUMBER_RE.test(t)) out.push({ at, reason: "number", hit: (t.match(NUMBER_RE) ?? [""])[0] });
    if (locale !== "en" && (wrongScript(t, locale) || hasAlien(t, locale))) out.push({ at, reason: "wrong_script" });
    if (locale === "te" && /[A-Za-z]/.test(t)) out.push({ at, reason: "english_in_telugu", hit: (t.match(/[A-Za-z]+/) ?? [""])[0] });
    if (locale === "te" && TE_LOANS.test(t)) out.push({ at, reason: "english_in_telugu", hit: (t.match(TE_LOANS) ?? [""])[0] });
    if (locale === "te" && TE_BOOKISH.test(t)) out.push({ at, reason: "bookish", hit: (t.match(TE_BOOKISH) ?? [""])[0] });
    if (words(t) > Math.ceil(maxW * 1.3)) out.push({ at, reason: "too_long", hit: String(words(t)) });
    if (kind === "sentence") {
      if (looksTruncated(t)) out.push({ at, reason: "not_full_sentence" });
      const ss = sentences(t);
      if (ss.some((s) => words(s) < 3)) out.push({ at, reason: "fragment" });
      if (ss.length > 1) out.push({ at, reason: "sentence_count", hit: String(ss.length) });
    }
  };
  const p = d.profile;
  if (p) {
    check("title", p.title, "head", 4);
    check("one_liner", p.one_liner, "sentence", 12);
    for (const k of ["outer", "inner", "core"] as const) {
      const s = p.sides?.[k];
      check(`sides.${k}.headline`, s?.headline, "head", 4);
      check(`sides.${k}.text`, s?.text, "sentence", 14);
    }
    check("misread.seen_as", p.misread?.seen_as, "sentence", 12);
    check("misread.really", p.misread?.really, "sentence", 14);
    check("superpower", p.superpower, "sentence", 14);
    check("trap", p.trap, "sentence", 14);
    check("trap_fix", p.trap_fix, "sentence", 8);
    (p.week_lines ?? []).forEach((x, i) => check(`week_lines.${i}`, x, "sentence", 12));
    if ((p.week_lines ?? []).length !== 6) out.push({ at: "week_lines", reason: "count" });
    check("chapter_line", p.chapter_line, "sentence", 14);
    check("share_line", p.share_line, "sentence", 12);
  }
  if (d.topics) {
    const ids = d.topics.map((t) => t.topic_id);
    for (const id of TOPIC_IDS) if (!ids.includes(id)) out.push({ at: `topics.${id}`, reason: "missing" });
    if (new Set(ids).size !== ids.length) out.push({ at: "topics", reason: "duplicate" });
    for (const t of d.topics) check(`topics.${t.topic_id}.line`, topicText(t), "sentence", 14);
    const openers = d.topics.map((t) => topicText(t).split(/\s+/).slice(0, 2).join(" ").toLowerCase());
    if (new Set(openers).size < openers.length - 1) out.push({ at: "topics", reason: "same_openers" });
  }
  for (const r of repeats(d, locale)) {
    out.push({ at: r.sections.join("+"), reason: r.sections.length > 3 ? "repeat_heavy" : "repeat", hit: r.stem });
  }
  return out;
}

/** Blocking flags (never shown to a user). Length/opener/light repeats are repaired when possible but not blocking. */
export const BLOCKING6 = new Set(["missing", "jargon", "number", "wrong_script", "english_in_telugu", "bookish", "not_full_sentence", "duplicate", "count", "repeat_heavy"]);

// ---------------------------------------------------------------- generation

type Totals6 = { input_tokens: number; cached_tokens: number; output_tokens: number; reasoning_tokens: number; cost_usd: number; calls: number };
const zero = (): Totals6 => ({ input_tokens: 0, cached_tokens: 0, output_tokens: 0, reasoning_tokens: 0, cost_usd: 0, calls: 0 });

async function call6(
  admin: SupabaseClient | null,
  ctx: { profileId: string; readingId: string; locale: ReadingLocale },
  system: string,
  user: string,
  schemaName: string,
  schema: Record<string, unknown>,
  maxOutputTokens: number,
  tot: Totals6,
  effort?: "low" | "medium",
): Promise<Record<string, unknown> | null> {
  const t0 = Date.now();
  let r: ResponseObject | null = null;
  let err = "";
  try {
    r = await createResponse({
      system, user, schemaName, schema, maxOutputTokens, reasoningEffort: effort ?? (schemaName === "decode6_profile" ? "medium" : "low"), background: false, timeoutMs: 150_000,
      promptCacheKey: `d6:${ctx.profileId}`, metadata: { reading_id: ctx.readingId, purpose: "decode6", part: schemaName },
    });
  } catch (e) {
    err = e instanceof Error ? e.message : String(e);
  }
  const model = r?.model ?? readingModel();
  const cost = costUsd(model, r?.usage ?? null);
  tot.calls += 1;
  tot.cost_usd += cost;
  tot.input_tokens += r?.usage?.input_tokens ?? 0;
  tot.cached_tokens += r?.usage?.cached_tokens ?? 0;
  tot.output_tokens += r?.usage?.output_tokens ?? 0;
  tot.reasoning_tokens += r?.usage?.reasoning_tokens ?? 0;
  if (admin) {
    await admin.from("llm_calls").insert({
      job_id: null, profile_id: ctx.profileId, purpose: "reading_shard", provider: "openai", model, response_id: r?.id ?? null,
      locale: ctx.locale, status: r?.status ?? "error", input_tokens: r?.usage?.input_tokens ?? 0, cached_tokens: r?.usage?.cached_tokens ?? 0,
      output_tokens: r?.usage?.output_tokens ?? 0, reasoning_tokens: r?.usage?.reasoning_tokens ?? 0, cost_usd: cost,
      latency_ms: Date.now() - t0, error: err ? err.slice(0, 300) : null, meta: { decode6: schemaName },
    }).then(() => {}, () => {});
  }
  if (!r || r.status !== "completed" || !r.output_text) return null;
  try {
    return JSON.parse(r.output_text) as Record<string, unknown>;
  } catch {
    return null;
  }
}

const HINT6: Record<string, string> = {
  bookish: "rewrite in everyday spoken Telugu, no bookish word",
  english_in_telugu: "use a plain Telugu word instead of the English one",
  jargon: "say what it means in everyday words, no chart word",
  number: "use words, no digits, scores or ratings",
  repeat: "this word/idea appears in several sections: keep it in ONE section and give the others a fresh idea",
  repeat_heavy: "this word/idea is repeated across many sections: keep it in ONE section only, rewrite the rest with new ideas",
  too_long: "make it shorter and punchier",
  sentence_count: "one sentence only",
  same_openers: "start the lines differently",
};
const repairNote = (flags: Flag6[]) =>
  `\n\nFIX THESE PROBLEMS from your last answer and return the full JSON again (keep everything else the same):\n${flags.map((f) => `- ${f.at}: ${f.reason}${f.hit ? ` (${f.hit})` : ""}${HINT6[f.reason] ? ` → ${HINT6[f.reason]}` : ""}`).join("\n")}`;
const blockingCount = (fs: Flag6[]) => fs.filter((f) => BLOCKING6.has(f.reason)).length;
/** Score for "is the repair better": blocking flags dominate, then repeats, then the rest. */
const badness = (fs: Flag6[]) => blockingCount(fs) * 100 + fs.filter((f) => f.reason === "repeat").length * 5 + fs.length;
const touchesTopic = (f: Flag6) => f.at.startsWith("topics") || f.at.includes("topic.");

function visibleStory(p: Profile6): string {
  return [p.title, p.one_liner, ...(["outer", "inner", "core"] as const).map((k) => `${p.sides[k].headline}: ${p.sides[k].text}`), p.misread.seen_as, p.misread.really, p.superpower, p.trap, p.chapter_line].join("\n");
}

/** Writes Decode v6 for one ready reading. Never touches profile/areas. dryRun returns it unsaved. */
export async function writeDecode6(
  admin: SupabaseClient,
  readingId: string,
  opts: { dryRun?: boolean; locale?: ReadingLocale } = {},
): Promise<{ ok: boolean; error?: string; cost_usd?: number; calls?: number; flags?: string[]; flags_before_repair?: string[]; preview?: Decode6; tokens?: Record<string, number> }> {
  const { data } = await admin.from("readings").select("id, profile_id, locale, status, content, facts, validation, updated_at").eq("id", readingId).maybeSingle();
  const r = data as { id: string; profile_id: string; locale: ReadingLocale; status: string; content: Record<string, unknown> | null; facts: V2Facts | null; validation: Record<string, unknown> | null; updated_at: string } | null;
  if (!r || r.status !== "ready" || !r.content || !r.facts?.chart) return { ok: false, error: "not_ready_or_no_chart" };
  if (r.facts.is_child) return { ok: false, error: "child_chart" };
  // MUH-16: a reading with v7 content uses v7 for Decode; never add v6 on top of it.
  if (r.content.v7 && !opts.dryRun) return { ok: false, error: "v7_present" };
  // A sample in another language is allowed only as a dry run (never saved onto a reading of a different locale).
  if (opts.locale && opts.locale !== r.locale && !opts.dryRun) return { ok: false, error: "locale_override_dry_run_only" };
  const L: ReadingLocale = opts.locale ?? r.locale;
  const g = decode6Grounding(r.facts);
  const sys = decode6System(L);
  const ctx = { profileId: r.profile_id, readingId: r.id, locale: L };
  const tot = zero();

  // 1. The story (one call), one repair if it repeats itself or breaks a rule.
  const u1 = decode6ProfileUser(g);
  let profile = (await call6(admin, ctx, sys, u1, "decode6_profile", PROFILE6_SCHEMA, 9000, tot)) as Profile6 | null;
  // Medium reasoning can run out of output budget ("incomplete"); one retry with low reasoning.
  if (!profile) profile = (await call6(admin, ctx, sys, u1, "decode6_profile", PROFILE6_SCHEMA, 9000, tot, "low")) as Profile6 | null;
  if (!profile) return { ok: false, error: "profile_call_failed", cost_usd: tot.cost_usd, calls: tot.calls };
  const pf = decode6Flags({ profile }, L);
  const beforeProfile = pf;
  if (pf.some((f) => f.reason !== "fragment")) {
    const fixed = (await call6(admin, ctx, sys, u1 + repairNote(pf), "decode6_profile", PROFILE6_SCHEMA, 9000, tot)) as Profile6 | null;
    if (fixed && badness(decode6Flags({ profile: fixed }, L)) < badness(pf)) profile = fixed;
  }

  // 2. Life topics (one call), told what the story already said so they add new ideas.
  const u2 = decode6TopicsUser(g, { visible: visibleStory(profile), usedWords: usedStems(profile, L) });
  const topicsOut = (await call6(admin, ctx, sys, u2, "decode6_topics", TOPICS6_SCHEMA, 2400, tot)) as { topics: Topic6[] } | null;
  if (!topicsOut) return { ok: false, error: "topics_call_failed", cost_usd: tot.cost_usd, calls: tot.calls };
  let topics = topicsOut.topics;
  const before = [...beforeProfile, ...decode6Flags({ profile, topics }, L).filter(touchesTopic)];
  const tf = decode6Flags({ profile, topics }, L).filter(touchesTopic);
  if (tf.some((f) => f.reason !== "fragment")) {
    const fixed = (await call6(admin, ctx, sys, u2 + repairNote(tf), "decode6_topics", TOPICS6_SCHEMA, 2400, tot)) as { topics: Topic6[] } | null;
    if (fixed && badness(decode6Flags({ profile, topics: fixed.topics }, L).filter(touchesTopic)) < badness(tf)) topics = fixed.topics;
  }

  // 3. Targeted fix: rewrite only topics still blocked (e.g. one line drifted into Tamil script, or a heavy repeat).
  const stillBad = decode6Flags({ profile, topics }, L).filter((f) => BLOCKING6.has(f.reason) && touchesTopic(f));
  const blockedIds = [...new Set(stillBad.flatMap((f) => [...f.at.matchAll(/topics?\.([a-z_]+)/g)].map((m) => m[1])))].filter((id) => TOPIC_IDS.includes(id));
  if (blockedIds.length) {
    const bad = topics.filter((t) => blockedIds.includes(t.topic_id));
    const u3 = [
      "Rewrite ONLY these Decode life topics: one sentence each, up to fourteen words, about that area of life, with a fresh idea.",
      "Problems in the last version:" + repairNote(stillBad).replace(/^\n\nFIX THESE PROBLEMS[^\n]*\n/, "\n"),
      "Last version:", JSON.stringify({ topics: bad }),
      `Do not use these words: ${usedStems(profile, L).join(", ")}`,
      "Return JSON {topics:[...]} with exactly these topic_ids: " + blockedIds.join(", ") + ".",
    ].join("\n");
    const fixed = (await call6(admin, ctx, sys, u3, "decode6_topics_fix", TOPICS6_FIX_SCHEMA, 1200, tot)) as { topics: Topic6[] } | null;
    for (const nt of fixed?.topics ?? []) {
      const i = topics.findIndex((t) => t.topic_id === nt.topic_id);
      if (i < 0) continue;
      const trial = topics.map((t, j) => (j === i ? nt : t));
      if (badness(decode6Flags({ profile, topics: trial }, L)) < badness(decode6Flags({ profile, topics }, L))) topics = trial;
    }
  }

  const order = topicRank(r.facts);
  topics = [...topics].sort((a, b) => TOPIC_IDS.indexOf(a.topic_id) - TOPIC_IDS.indexOf(b.topic_id));
  const flags = decode6Flags({ profile, topics }, L);
  const fmt = (fs: Flag6[]) => fs.map((f) => `${f.at}:${f.reason}${f.hit ? `(${f.hit})` : ""}`);
  const d6: Decode6 = {
    version: DECODE6_VERSION, locale: L, at: new Date().toISOString(), profile, topics, top: order,
    topic_names: Object.fromEntries(TOPICS.map((t) => [t.id, t[L]])),
  };
  const res = { cost_usd: Number(tot.cost_usd.toFixed(5)), calls: tot.calls, flags: fmt(flags), flags_before_repair: fmt(before), tokens: { input: tot.input_tokens, cached: tot.cached_tokens, output: tot.output_tokens, reasoning: tot.reasoning_tokens } };
  if (flags.some((f) => BLOCKING6.has(f.reason))) return { ok: false, error: "flags_left", ...res, preview: d6 };
  if (opts.dryRun) return { ok: true, ...res, preview: d6 };
  const v6 = { version: DECODE6_VERSION, at: d6.at, flags: res.flags, cost_usd: res.cost_usd };
  // The day fill writes the same row in parallel: re-read and merge only the decode6 key (3 tries).
  let cur = { content: r.content, validation: r.validation, updated_at: r.updated_at };
  for (let i = 0; i < 3; i++) {
    const { data: upd } = await admin.from("readings").update({
      content: { ...cur.content, decode6: d6 }, validation: { ...(cur.validation ?? {}), decode6: v6 }, updated_at: new Date().toISOString(),
    }).eq("id", r.id).eq("updated_at", cur.updated_at).eq("status", "ready").select("id");
    if ((upd ?? []).length) return { ok: true, ...res };
    const { data: fresh } = await admin.from("readings").select("content, validation, updated_at, status").eq("id", r.id).maybeSingle();
    const f = fresh as { content: Record<string, unknown> | null; validation: Record<string, unknown> | null; updated_at: string; status: string } | null;
    if (!f || f.status !== "ready" || !f.content) return { ok: false, error: "not_ready_anymore", ...res };
    cur = { content: f.content, validation: f.validation, updated_at: f.updated_at };
  }
  return { ok: false, error: "concurrent_update", ...res };
}

/** One-step rollback: drop content.decode6 (Decode falls back to the previous tiles). */
export async function removeDecode6(admin: SupabaseClient, readingId: string): Promise<{ ok: boolean; error?: string }> {
  const { data } = await admin.from("readings").select("id, content, validation, updated_at").eq("id", readingId).maybeSingle();
  const r = data as { id: string; content: Record<string, unknown> | null; validation: Record<string, unknown> | null; updated_at: string } | null;
  if (!r?.content?.decode6) return { ok: false, error: "no_decode6" };
  const { decode6: _d, ...rest } = r.content;
  const { decode6: _v, ...vrest } = r.validation ?? {};
  const { data: upd } = await admin.from("readings").update({ content: rest, validation: { ...vrest, decode6_removed_at: new Date().toISOString() }, updated_at: new Date().toISOString() })
    .eq("id", r.id).eq("updated_at", r.updated_at).select("id");
  return (upd ?? []).length ? { ok: true } : { ok: false, error: "concurrent_update" };
}

/**
 * Sweep backstop: the post-ready background write can be cut off when the worker shuts down.
 * One adult v4/v5 reading per sweep that has no Decode v6 yet; at most 3 tries (validation.decode6_try).
 */
export async function sweepDecode6(admin: SupabaseClient, limit = 1): Promise<Record<string, unknown>[]> {
  const since = new Date(Date.now() - 3 * 86_400_000).toISOString();
  const { data } = await admin.from("readings").select("id, locale, facts->is_child, facts->facts_version, validation, ready_at")
    .eq("status", "ready").gt("ready_at", since).lt("ready_at", new Date(Date.now() - 120_000).toISOString())
    .is("content->decode6", null).is("content->v7", null).order("ready_at", { ascending: false }).limit(25);
  type Row = { id: string; locale: ReadingLocale; is_child: boolean | null; facts_version: number | null; validation: Record<string, unknown> | null };
  const todo = ((data ?? []) as Row[]).filter((x) => {
    if (x.is_child || !(x.facts_version === 4 || x.facts_version === 5) || !decodeV6Enabled(x.locale)) return false;
    const t = x.validation?.decode6_try as { n: number; at: string } | undefined;
    return !t || (t.n < 3 && Date.now() - Date.parse(t.at) > 5 * 60_000);
  }).slice(0, limit);
  const out: Record<string, unknown>[] = [];
  for (const x of todo) {
    const t = x.validation?.decode6_try as { n: number } | undefined;
    const { data: cur } = await admin.from("readings").select("validation").eq("id", x.id).maybeSingle();
    const v = ((cur as { validation: Record<string, unknown> | null } | null)?.validation) ?? {};
    // Mark the try first (no updated_at bump, so the Decode save below is not raced by our own mark).
    await admin.from("readings").update({ validation: { ...v, decode6_try: { n: (t?.n ?? 0) + 1, at: new Date().toISOString() } } }).eq("id", x.id);
    const res = await writeDecode6(admin, x.id);
    out.push({ id: x.id, ok: res.ok, error: res.error, cost_usd: res.cost_usd });
  }
  return out;
}
