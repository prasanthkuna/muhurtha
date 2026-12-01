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

export const DECODE6_VERSION = "decode-v6";

/** Env DECODE_V6: unset/"0" = off (default); "1"/"all" = every locale; or a list like "en,te". */
export function decodeV6Enabled(locale: string): boolean {
  const env = (Deno.env.get("DECODE_V6") ?? "").trim().toLowerCase();
  if (!env || env === "0" || env === "false") return false;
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

const LANG: Record<ReadingLocale, string> = {
  en: "Write in English: warm, vivid and plain, like a close friend who knows them well. Short sentences, contractions are fine.",
  te: "Write in Telugu script only, the way a close friend from Hyderabad or Andhra talks to you over tea: warm, easy, everyday spoken Telugu (వ్యావహారికం), respectful మీరు. Use spoken verb endings (ఉంటారు, చేస్తారు, అనిపిస్తుంది, పడతారు, చూసుకోండి, చేయండి, పెట్టుకోండి, అడగండి). NEVER bookish or grandhika forms: no కలదు, కలరు, అగును, చేయవలెను, చేయుము, యొక్క, మరియు, తద్వారా, గలవారు, అయినప్పటికీ, ఎడల. Prefer short native words over Sanskrit-heavy ones whenever an everyday word exists: పని (not కార్యం), ఆలోచన (not యోచన), ఏర్పాటు or పద్ధతి (not ప్రణాళిక), ఉద్యోగం (not వృత్తి), నమ్మకం (not విశ్వాసం), కంగారు or ఒత్తిడి (not ఆందోళన), సంతోషం (not ఆనందాతిరేకం), ఓపిక (not సహనశీలత), చక్కగా (not సమర్థవంతంగా), మాట్లాడండి or కలవండి (not సంప్రదించండి), చెప్పండి (not తెలియజేయండి), పెట్టుకోండి (not కేటాయించండి), చూడండి (not పరిశీలించండి), మనిషి (not వ్యక్తి), దగ్గరి (not సన్నిహిత), దారి చూపేవాళ్లు (not మార్గదర్శకత్వం), కొత్తగా ఏదైనా చేయడం (not సృజనాత్మకత). Say వాళ్లు for other people, not వారు. Write it like a voice note from a close friend, not like a newspaper or a textbook. Short sentences that sound natural said aloud. A little warmth is good (కొంచెం, ఒక్కసారి, కదా, అంతే) but don't overdo it. Never translate English idioms word for word; say it the way a Telugu person actually would. PURE TELUGU: not a single English word, not even ones people borrow in Telugu script (no టైమ్, ప్లాన్, ఫోకస్, ఆఫీస్, కెరీర్, ఓకే, టెన్షన్, ఫ్రెండ్స్, లైఫ్, బిజీ, స్ట్రెస్, బ్యాలెన్స్, టాస్క్, ఎనర్జీ): use సమయం, ఏర్పాటు, దృష్టి, ఉద్యోగం, సరే, కంగారు, స్నేహితులు, జీవితం, హడావుడి, ఒత్తిడి. No Latin letters. Only Telugu letters (U+0C00 to U+0C7F): never Tamil script (like ம, க், ு), Kannada or Malayalam, not even for one word. Tone example (do not copy): 'చిన్న విషయాలు కూడా మీ కంట పడతాయి, అందుకే మీ చేతికి వచ్చిన పని చక్కగా పూర్తవుతుంది.' Title: a nickname people would actually say about someone, e.g. 'పని చక్కబెట్టే మనిషి' or 'నిదానంగా గెలిచే రకం'.",
  hi: "Write in natural spoken Hindi (देवनागरी), warm and respectful (आप). Everyday words, not Sanskrit-heavy; no English sentences.",
};

export function decode6System(locale: ReadingLocale): string {
  return [
    "You write the Decode screen of a personal-insight app: who this person is, in a way that makes them say 'this is so me' and want to share it.",
    "D1. THREE LAYERS (use them in your thinking only, never by name): OUTER = how they come across and meet life (from the rising sign, its ruler and planets in the first house). INNER = their mind and feelings (from the Moon's sign and where the Moon sits). CORE = their deepest instinctive nature (from the birth star and its archetype). The core sets the title; outer and inner colour how it shows.",
    "D2. HOUSES: each life topic is read through the three layers PLUS that topic's own facts (its ruler, where the ruler sits, planets in it, aspects). Same person, different stage: say how THEIR nature plays out in that part of life.",
    "D3. PLAIN WORDS ONLY. The reader knows NO astrology. Never write: rising sign, ascendant, Lagna, Moon sign, rashi, sign, nakshatra, birth star, star, pada, house, house numbers, lord, ruler, planet names (Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu, Ketu) or their Telugu/Hindi names, dasha, period, yoga, transit, exalted, debilitated, chart, horoscope, zodiac, or any Sanskrit chart term. Say what it means: 'your steady nature', 'at work', 'with money', 'at home', 'with the people close to you'.",
    "D4. NO NUMBERS, NO RATINGS, NO PERCENTAGES, no scores, no 'out of', no digits at all. Words only.",
    "D5. Concrete and personal: real everyday behaviour (the bill you check twice, the friend who calls you when stuck), never horoscope filler, never fear, never guaranteed outcomes, no medical, legal or money certainty. Never assume a profession. Never state past events as fact.",
    "D6. Every text field is complete sentences ending in punctuation (headlines and titles excepted). Respect the length limits by writing less, never by cutting off. Actions start with a verb and are something doable this week.",
    `D7. ${LANG[locale]}`,
  ].join("\n");
}

const w = (n: number) => `${n} words max`;

export function decode6ProfileUser(g: ReturnType<typeof decode6Grounding>): string {
  return [
    "TASK 1: write the identity part of Decode as JSON (schema given).",
    `- title: ${w(5)}, a vivid nickname for who they are (core nature, coloured by outer and inner), like 'The Steady Fixer'. No 'The' + generic noun like 'Thinker' alone.`,
    `- one_liner: one sentence, ${w(16)}, the essence in everyday words.`,
    `- why: one sentence, ${w(28)}, where this nature comes from, in everyday words (no chart words).`,
    `- sides.outer / sides.inner / sides.core: headline (${w(6)}), text = exactly 2 sentences (${w(38)} total) describing that side, shows_in = a short plain phrase (${w(6)}) naming the part of life where that side shows most, based on layers.*.shows_in_topic (e.g. 'at work', 'in learning, beliefs and elders', 'with money and family').`,
    `- misread.seen_as: one sentence (${w(18)}) starting 'You come across as' (Telugu: 'మీరు … లా కనిపిస్తారు'; Hindi: 'आप … लगते हैं') on how people misjudge them from the outer side; misread.really: one sentence (${w(20)}) on what is actually true from core and inner.`,
    `- superpower (core), hidden_strength (inner, something people only see up close), trap (core shadow + inner): one full sentence each, ${w(22)}, starting with 'You' (Telugu 'మీరు', Hindi 'आप'). trap_fix: one short doable sentence, ${w(12)}, starting with a verb.`,
    `- week_lines: exactly 6 lines, one per theme in this order: work, money, people, rest, home, learning. Each one sentence, ${w(24)}, a personal nudge for a week (starting with a verb or 'This week'), written for this person's nature.`,
    `- chapter_line: one sentence, ${w(18)}, what their current stretch of life is about (from current_chapter, in plain words; no planet or period names).`,
    `- share_line: one warm sentence, ${w(16)}, they'd happily post, first person ('I …'), no emoji.`,
    "",
    "PERSON AND LAYERS (hidden facts, never quote them):",
    JSON.stringify({ name: g.name, age: g.age, life_stage: g.life_stage, birth_time_exact: g.birth_time_exact, layers: g.layers, current_chapter: g.current_chapter, story_themes: g.story_themes }),
  ].join("\n");
}

export function decode6TopicsUser(g: ReturnType<typeof decode6Grounding>, profileTitle?: string): string {
  return [
    "TASK 2: write the twelve life topics of Decode as JSON (schema given), one per topic_id below, in that order.",
    `- headline: a personal verdict, ${w(8)}, no ending punctuation needed.`,
    `- body: exactly 2 sentences (${w(42)} total): how THIS person's nature (outer, inner, core) plays out in this part of life, shaped by that topic's own facts; what this stretch of life asks there.`,
    `- action: one sentence, ${w(16)}, starting with a verb: something concrete to do this week. Do not begin with 'This week' (Telugu 'ఈ వారం', Hindi 'इस हफ़्ते'): the screen already labels it.`,
    "Each topic must sound written for this person; vary openings; no two bodies may start the same way. Topics with few facts get a lighter, still personal note.",
    profileTitle ? `Their Decode title is '${profileTitle}' (keep the same person; do not repeat the title).` : "",
    "",
    "PERSON, LAYERS AND TOPIC FACTS (hidden facts, never quote them):",
    JSON.stringify({ name: g.name, age: g.age, life_stage: g.life_stage, layers: g.layers, current_chapter: g.current_chapter, topics: g.topics }),
  ].filter(Boolean).join("\n");
}

const S = (description?: string) => ({ type: "string", ...(description ? { description } : {}) });
const O = (props: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(props), properties: props });
const side = () => O({ headline: S(), text: S(), shows_in: S() });

export const PROFILE6_SCHEMA = O({
  title: S(), one_liner: S(), why: S(),
  sides: O({ outer: side(), inner: side(), core: side() }),
  misread: O({ seen_as: S(), really: S() }),
  superpower: S(), hidden_strength: S(), trap: S(), trap_fix: S(),
  week_lines: { type: "array", minItems: 6, maxItems: 6, items: S() },
  chapter_line: S(), share_line: S(),
});
export const TOPICS6_SCHEMA = O({
  topics: { type: "array", minItems: 12, maxItems: 12, items: O({ topic_id: { type: "string", enum: TOPIC_IDS }, headline: S(), body: S(), action: S() }) },
});

export const TOPICS6_FIX_SCHEMA = O({
  topics: { type: "array", minItems: 1, maxItems: 12, items: O({ topic_id: { type: "string", enum: TOPIC_IDS }, headline: S(), body: S(), action: S() }) },
});

export type Side6 = { headline: string; text: string; shows_in: string };
export type Profile6 = {
  title: string; one_liner: string; why: string;
  sides: { outer: Side6; inner: Side6; core: Side6 };
  misread: { seen_as: string; really: string };
  superpower: string; hidden_strength: string; trap: string; trap_fix: string;
  week_lines: string[]; chapter_line: string; share_line: string;
};
export type Topic6 = { topic_id: string; headline: string; body: string; action: string };
export type Decode6 = {
  version: string; locale: ReadingLocale; at: string;
  profile: Profile6; topics: Topic6[];
  /** Topic order: the most active first (the PWA opens the first four). Never shown as a score. */
  top: string[];
  topic_names: Record<string, string>;
};

// ---------------------------------------------------------------- validators

/** Telugu: bookish/grandhika markers and English loanwords written in Telugu script (both blocking). */
export const TE_BOOKISH = /(కలదు|కలరు|అగును|వలెను|చేయుము|యొక్క|మరియు|తద్వారా|గలవారు|అయినప్పటికీ|ఎడల)/;
export const TE_LOANS = /(టైమ్|టైం|ప్లాన్|ఫోకస్|ఆఫీస్|కెరీర్|ఓకే|టెన్షన్|ఫ్రెండ్|లైఫ్|వర్క్|మనీ|లవ్|హెల్త్|ఫ్యామిలీ|బిజీ|సూపర్|స్ట్రెస్|ప్రాజెక్ట్|టాస్క్|బడ్జెట్|డెడ్‌లైన్|రిలాక్స్|ఎనర్జీ|బ్యాలెన్స్|ఛాన్స్|మెసేజ్|ఫోన్|బ్రేక్|వీకెండ్|బాస్|టీమ్|మీటింగ్|గోల్|రొటీన్|సపోర్ట్|ప్రెజర్)/;
const NUMBER_RE = /[0-9%\u0C66-\u0C6F\u0966-\u096F]|\b(percent|per cent|out of|score|rating|rated)\b|శాతం|प्रतिशत/i;
const sentences = (t: string) => (t ?? "").trim().split(/(?<=[.!?।])\s+/).map((x) => x.trim()).filter(Boolean);
const words = (t: string) => (t ?? "").trim().split(/\s+/).filter(Boolean).length;

export type Flag6 = { at: string; reason: string; hit?: string };

/** Checks a field set: jargon, script (Telugu: no Latin letters at all), numbers, full sentences. */
export function decode6Flags(d: { profile?: Partial<Profile6>; topics?: Topic6[] }, locale: ReadingLocale): Flag6[] {
  const out: Flag6[] = [];
  const check = (at: string, text: string | undefined, kind: "sentence" | "sentences2" | "head" | "action", maxW: number) => {
    const t = String(text ?? "").trim();
    if (!t) { out.push({ at, reason: "missing" }); return; }
    const j = decodeJargon(t, locale);
    if (j.length) out.push({ at, reason: "jargon", hit: j.join(",") });
    if (NUMBER_RE.test(t)) out.push({ at, reason: "number", hit: (t.match(NUMBER_RE) ?? [""])[0] });
    if (locale !== "en" && (wrongScript(t, locale) || hasAlien(t, locale))) out.push({ at, reason: "wrong_script" });
    if (locale === "te" && /[A-Za-z]/.test(t)) out.push({ at, reason: "english_in_telugu", hit: (t.match(/[A-Za-z]+/) ?? [""])[0] });
    if (locale === "te" && TE_LOANS.test(t)) out.push({ at, reason: "english_in_telugu", hit: (t.match(TE_LOANS) ?? [""])[0] });
    if (locale === "te" && TE_BOOKISH.test(t)) out.push({ at, reason: "bookish", hit: (t.match(TE_BOOKISH) ?? [""])[0] });
    if (words(t) > Math.ceil(maxW * 1.35)) out.push({ at, reason: "too_long", hit: String(words(t)) });
    if (kind !== "head") {
      if (looksTruncated(t)) out.push({ at, reason: "not_full_sentence" });
      const ss = sentences(t);
      if (ss.some((s) => words(s) < 3)) out.push({ at, reason: "fragment" });
      if (kind === "sentences2" && (ss.length < 2 || ss.length > 3)) out.push({ at, reason: "sentence_count", hit: String(ss.length) });
    }
  };
  const p = d.profile;
  if (p) {
    check("title", p.title, "head", 5);
    check("one_liner", p.one_liner, "sentence", 16);
    check("why", p.why, "sentence", 28);
    for (const k of ["outer", "inner", "core"] as const) {
      const s = p.sides?.[k];
      check(`sides.${k}.headline`, s?.headline, "head", 6);
      check(`sides.${k}.text`, s?.text, "sentences2", 38);
      check(`sides.${k}.shows_in`, s?.shows_in, "head", 6);
    }
    check("misread.seen_as", p.misread?.seen_as, "sentence", 18);
    check("misread.really", p.misread?.really, "sentence", 20);
    check("superpower", p.superpower, "sentence", 22);
    check("hidden_strength", p.hidden_strength, "sentence", 22);
    check("trap", p.trap, "sentence", 22);
    check("trap_fix", p.trap_fix, "sentence", 12);
    (p.week_lines ?? []).forEach((x, i) => check(`week_lines.${i}`, x, "sentence", 24));
    if ((p.week_lines ?? []).length !== 6) out.push({ at: "week_lines", reason: "count" });
    check("chapter_line", p.chapter_line, "sentence", 18);
    check("share_line", p.share_line, "sentence", 16);
  }
  if (d.topics) {
    const ids = d.topics.map((t) => t.topic_id);
    for (const id of TOPIC_IDS) if (!ids.includes(id)) out.push({ at: `topics.${id}`, reason: "missing" });
    if (new Set(ids).size !== ids.length) out.push({ at: "topics", reason: "duplicate" });
    for (const t of d.topics) {
      check(`topics.${t.topic_id}.headline`, t.headline, "head", 8);
      check(`topics.${t.topic_id}.body`, t.body, "sentences2", 42);
      check(`topics.${t.topic_id}.action`, t.action, "action", 16);
    }
    const openers = d.topics.map((t) => (t.body ?? "").split(/\s+/).slice(0, 3).join(" ").toLowerCase());
    if (new Set(openers).size < openers.length - 2) out.push({ at: "topics", reason: "same_openers" });
  }
  return out;
}

/** Blocking flags (never shown to a user). Length/opener flags are repaired when possible but not blocking. */
export const BLOCKING6 = new Set(["missing", "jargon", "number", "wrong_script", "english_in_telugu", "bookish", "not_full_sentence", "duplicate", "count"]);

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
): Promise<Record<string, unknown> | null> {
  const t0 = Date.now();
  let r: ResponseObject | null = null;
  let err = "";
  try {
    r = await createResponse({
      system, user, schemaName, schema, maxOutputTokens, reasoningEffort: "low", background: false, timeoutMs: 150_000,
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

const repairNote = (flags: Flag6[]) =>
  `\n\nFIX THESE PROBLEMS from your last answer and return the full JSON again (keep everything else the same):\n${flags.map((f) => `- ${f.at}: ${f.reason}${f.hit ? ` (${f.hit})` : ""}${HINT6[f.reason] ? ` → ${HINT6[f.reason]}` : ""}`).join("\n")}`;
const HINT6: Record<string, string> = {
  bookish: "rewrite in everyday spoken Telugu, no bookish word",
  english_in_telugu: "use a plain Telugu word instead of the English one",
  jargon: "say what it means in everyday words, no chart word",
  number: "use words, no digits, scores or ratings",
};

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
  // A sample in another language is allowed only as a dry run (never saved onto a reading of a different locale).
  if (opts.locale && opts.locale !== r.locale && !opts.dryRun) return { ok: false, error: "locale_override_dry_run_only" };
  const L: ReadingLocale = opts.locale ?? r.locale;
  const g = decode6Grounding(r.facts);
  const sys = decode6System(L);
  const ctx = { profileId: r.profile_id, readingId: r.id, locale: L };
  const tot = zero();
  const u1 = decode6ProfileUser(g);
  let profile = (await call6(admin, ctx, sys, u1, "decode6_profile", PROFILE6_SCHEMA, 2400, tot)) as Profile6 | null;
  if (!profile) return { ok: false, error: "profile_call_failed", cost_usd: tot.cost_usd, calls: tot.calls };
  const u2 = decode6TopicsUser(g, profile.title);
  let topicsOut = (await call6(admin, ctx, sys, u2, "decode6_topics", TOPICS6_SCHEMA, 3600, tot)) as { topics: Topic6[] } | null;
  if (!topicsOut) return { ok: false, error: "topics_call_failed", cost_usd: tot.cost_usd, calls: tot.calls };
  let topics = topicsOut.topics;
  const before = decode6Flags({ profile, topics }, L);
  // One repair per part that has flags (jargon, numbers, script, sentences, length).
  const pf = decode6Flags({ profile }, L);
  if (pf.length) {
    const fixed = (await call6(admin, ctx, sys, u1 + repairNote(pf), "decode6_profile", PROFILE6_SCHEMA, 2400, tot)) as Profile6 | null;
    if (fixed && decode6Flags({ profile: fixed }, L).filter((f) => BLOCKING6.has(f.reason)).length <= pf.filter((f) => BLOCKING6.has(f.reason)).length) profile = fixed;
  }
  const tf = decode6Flags({ topics }, L);
  if (tf.length) {
    const fixed = (await call6(admin, ctx, sys, u2 + repairNote(tf), "decode6_topics", TOPICS6_SCHEMA, 3600, tot)) as { topics: Topic6[] } | null;
    if (fixed && decode6Flags({ topics: fixed.topics }, L).filter((f) => BLOCKING6.has(f.reason)).length <= tf.filter((f) => BLOCKING6.has(f.reason)).length) topics = fixed.topics;
  }
  // Targeted fix: rewrite only the topics still blocked (e.g. one body drifted into Tamil script).
  const blockedIds = [...new Set(decode6Flags({ topics }, L).filter((f) => BLOCKING6.has(f.reason) && f.at.startsWith("topics.")).map((f) => f.at.split(".")[1]))].filter((id) => TOPIC_IDS.includes(id));
  if (blockedIds.length) {
    const bad = topics.filter((t) => blockedIds.includes(t.topic_id));
    const tfl = decode6Flags({ topics: bad }, L).filter((f) => f.reason !== "missing");
    const u3 = [
      "Rewrite ONLY these Decode life topics. Keep each topic's meaning, the same topic_id, the same length limits (headline up to eight words; body exactly two sentences; action one sentence starting with a verb).",
      "Problems in the last version:" + repairNote(tfl).replace(/^\n\nFIX THESE PROBLEMS[^\n]*\n/, "\n"),
      "Last version:", JSON.stringify({ topics: bad }),
      "Return JSON {topics:[...]} with exactly these topic_ids: " + blockedIds.join(", ") + ".",
    ].join("\n");
    const fixed = (await call6(admin, ctx, sys, u3, "decode6_topics_fix", TOPICS6_FIX_SCHEMA, 1600, tot)) as { topics: Topic6[] } | null;
    for (const nt of fixed?.topics ?? []) {
      const i = topics.findIndex((t) => t.topic_id === nt.topic_id);
      if (i < 0) continue;
      const blk = (t: Topic6) => decode6Flags({ topics: [t] }, L).filter((f) => BLOCKING6.has(f.reason) && f.reason !== "missing").length;
      if (blk(nt) < blk(topics[i])) topics = topics.map((t, j) => (j === i ? nt : t));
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
  const validation = { ...(r.validation ?? {}), decode6: { version: DECODE6_VERSION, at: d6.at, flags: res.flags, cost_usd: res.cost_usd } };
  const { data: upd } = await admin.from("readings").update({ content: { ...r.content, decode6: d6 }, validation, updated_at: new Date().toISOString() })
    .eq("id", r.id).eq("updated_at", r.updated_at).select("id");
  return (upd ?? []).length ? { ok: true, ...res } : { ok: false, error: "concurrent_update", ...res };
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
