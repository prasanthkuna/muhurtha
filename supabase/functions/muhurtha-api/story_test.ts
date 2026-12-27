import { assert, assertEquals } from "jsr:@std/assert@1";
import { natalGrahas } from "./grahas.ts";
import { buildChart } from "./vedic_core.ts";
import {
  buildStoryPlan, composeStory, storyAllowed, storyChecks, storyReady, textIssue, STORY_TRIAL_DEFAULT, STORY_VERSION,
  type Story,
} from "./story.ts";

const birth = Date.parse("1996-03-10T01:00:00Z");
const n = natalGrahas(new Date(birth), 28.6, 77.2, true);
const chart = buildChart({ grahas: n.grahas, lagnaLon: n.lagna!.lon, exact: true, birth });
const moonChart = buildChart({ grahas: n.grahas, lagnaLon: null, exact: false, birth });
const now = Date.parse("2026-12-27T00:00:00Z");

function mark(lang: "en" | "te" | "hi", tag: string) {
  const te = "అఆఇఈఉఊఋౠఎఏఐఒఓఔకఖగఘచఛజఝటఠడఢణతథదధనపఫబభమయరలవశషసహ";
  const hi = "अआइईउऊएऐओऔकखगघचछजझटठडढणतथदधनपफबभमयरलवशषसह";
  return [...tag].map((ch, i) => lang === "te" ? te[(ch.charCodeAt(0) + i) % te.length] : hi[(ch.charCodeAt(0) + i) % hi.length]).join("");
}
function prose(lang: "en" | "te" | "hi", tag: string) {
  if (lang === "te") return `మీరు ${mark(lang, tag)} విషయంలో నిలకడగా ఉంటారు. దగ్గరైన వాళ్లకు అది త్వరగా తెలుస్తుంది.`;
  if (lang === "hi") return `आप ${mark(lang, tag)} में स्थिर रहते हैं। पास वाले लोग यह जल्दी समझ जाते हैं।`;
  return `People notice how steady you are with ${tag}. Later they see how carefully you finish the work.`;
}

function fake(lang: "en" | "te" | "hi") {
  return async (name: string, _s: string, payload: string) => {
    const data = JSON.parse(payload) as {
      themes?: { id: string }[];
      you_areas?: { id: string }[];
      past?: { id: string }[];
      year_areas?: { id: string }[];
      fields?: Record<string, string>;
    };
    if (name.startsWith("story_fix_")) return data.fields ?? {};
    if (name === "story_themes") {
      return { themes: (data.themes ?? []).slice(0, 4).map((t, i) => ({ id: t.id, title: (lang === "en" ? "Theme " : lang === "te" ? "అంశం " : "विषय ") + (lang === "en" ? "abcd"[i] : lang === "te" ? "అఆఇఈ"[i] : "अआइई"[i]), gist: prose(lang, "gist" + i) })) };
    }
    if (name === "story_you") {
      return {
        portrait: { title: lang === "te" ? "మొదట నిశ్శబ్దంగా కనిపిస్తారు" : lang === "hi" ? "पहले शांत दिखते हैं" : "Quiet at first, steady after", paragraphs: [prose(lang, "portrait-a"), prose(lang, "portrait-b")] },
        areas: (data.you_areas ?? []).slice(0, 5).map((a, i) => ({ id: a.id, title: (lang === "en" ? "Area " : lang === "te" ? "రంగం " : "क्षेत्र ") + (lang === "en" ? "abcde"[i] : lang === "te" ? "అఆఇఈఉ"[i] : "अआइईउ"[i]), text: prose(lang, "you" + i) })),
      };
    }
    if (name === "story_past") {
      const felt = lang === "te" ? "ఆ ఏళ్లలో ఇంటి బాధ్యతలు ఎక్కువగా అనిపించాయి." : lang === "hi" ? "उन सालों में घर की ज़िम्मेदारी भारी लगी।" : "Those years felt heavier at home than they looked from outside.";
      const left = lang === "te" ? "ఆ అనుభవం మీకు ఓపికను మిగిల్చింది." : lang === "hi" ? "उस दौर ने आपको धैर्य दिया।" : "That stretch left you with more patience than you had before.";
      return { phases: (data.past ?? []).map((p, i) => ({ id: p.id, title: (lang === "en" ? "A quieter stretch " : lang === "te" ? "నిశ్శబ్ద దశ " : "शांत दौर ") + String(i).replace(/\d/g, (d) => lang === "te" ? "౦౧౨౩౪౫౬౭౮౯"[Number(d)] : lang === "hi" ? "०१२३४५६७८९"[Number(d)] : d), felt: felt + (lang === "en" ? " " + i : ""), left: left + (lang === "en" ? " " + i : lang === "te" ? " ఇంకా" : " और") })) };
    }
    return {
      now: { title: lang === "en" ? "A steadier few months" : lang === "te" ? "కాస్త నిలకడైన నెలలు" : "कुछ स्थिर महीने", text: prose(lang, "now") },
      next: { title: lang === "en" ? "The next turn" : lang === "te" ? "తర్వాతి మలుపు" : "अगला मोड़", text: prose(lang, "next") },
      areas: (data.year_areas ?? []).slice(0, 3).map((a, i) => ({
        id: a.id, title: (lang === "en" ? "Year " : lang === "te" ? "ఏడాది " : "साल ") + (lang === "en" ? "abc"[i] : lang === "te" ? "అఆఇ"[i] : "अआइ"[i]), text: prose(lang, "year" + i),
        action: lang === "en" ? `Finish one job ${i} before starting another.` : lang === "te" ? `కొత్తది మొదలుపెట్టే ముందు ${"ఒకటి రెండు మూడు".split(" ")[i]} పని పూర్తి చేయండి.` : `नया शुरू करने से पहले ${"एक दो तीन".split(" ")[i]} काम पूरा कीजिए।`,
        practice: lang === "en" ? `On Sunday evening, write the thing ${i} you will finish first.` : lang === "te" ? `${"ఆదివారం సోమవారం మంగళవారం".split(" ")[i]} సాయంత్రం ముందు పూర్తి చేయాల్సిన పని రాసుకోండి.` : `${"रविवार सोमवार मंगलवार".split(" ")[i]} शाम पहले पूरा करने वाला काम लिख लीजिए।`,
      })),
    };
  };
}

Deno.test("trial gate defaults to one profile and can open later", () => {
  const env = (m: Record<string, string>) => (k: string) => m[k];
  assert(storyAllowed(STORY_TRIAL_DEFAULT, env({})));
  assert(!storyAllowed("someone-else", env({})));
  assert(!storyAllowed(STORY_TRIAL_DEFAULT, env({ STORY: "off" })));
  assert(storyAllowed("anyone", env({ STORY_USERS: "all" })));
});

Deno.test("the plan has three or four themes and no house numbers", () => {
  const plan = buildStoryPlan(chart, now);
  assert(plan.themes.length >= 3 && plan.themes.length <= 4);
  assert(plan.youAreas.length >= 4 && plan.youAreas.length <= 5);
  assert(plan.past.length >= 1);
  assert(plan.yearAreas.length >= 2);
  const blob = JSON.stringify(plan);
  assert(!/\b\d+(st|nd|rd|th) house\b/i.test(blob));
  assert(!blob.includes("h10"));
});

Deno.test("an inexact birth still gets a full plan without claiming exact months", () => {
  const plan = buildStoryPlan(moonChart, now);
  assertEquals(plan.exact, false);
  assertEquals(plan.datesExact, false);
  assert(plan.themes.length >= 3);
  assert(plan.past.length >= 1);
  assert(plan.youAreas.length >= 4);
  assert(!/Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec/.test(JSON.stringify(plan.yearAreas)));
});

Deno.test("ordinary Telugu words pass, house numbers and Tamil letters fail", () => {
  assertEquals(textIssue("మీ స్థానం ఇంట్లో స్థిరంగా ఉంది. భావం స్పష్టంగా ఉంది.", "te", "other"), null);
  assertEquals(textIssue("పదో స్థానంలో ఈ బలం కనిపిస్తుంది.", "te", "other"), "jargon");
  assertEquals(textIssue("Your 10th house gives structure.", "en", "other"), "jargon");
  assertEquals(textIssue("You are quiet at first.", "en", "past"), "tense");
  assertEquals(textIssue("Try to rest more in those years.", "en", "past"), "advice");
});

Deno.test("compose writes all three screens in English, Telugu and Hindi", async () => {
  for (const lang of ["en", "te", "hi"] as const) {
    const story = await composeStory(chart, lang, fake(lang), now);
    assert(story, lang);
    assertEquals(story.version, STORY_VERSION);
    assert(storyReady(story, lang));
    assert(story.you.areas.length >= 4);
    assert(story.past.phases.length >= 1);
    assert(story.forecast.areas.length >= 2);
    if (lang === "te") assert(/జనవరి|ఫిబ్రవరి|మార్చి|ఏప్రిల్|మే|జూన్|జులై|ఆగస్టు|సెప్టెంబర్|అక్టోబర్|నవంబర్|డిసెంబర్|\d{4}/.test(story.forecast.now.months));
    if (lang === "te") assert(!/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/.test(story.forecast.now.months + story.forecast.areas.map((a) => a.months).join(" ")));
    const years = story.past.phases.map((p) => p.years);
    assertEquals(years, [...years].sort((a, b) => b.localeCompare(a)));
  }
});

Deno.test("an inexact chart still publishes a story", async () => {
  const story = await composeStory(moonChart, "en", fake("en"), now);
  assert(story);
  assertEquals(story.exact, false);
  assertEquals(story.chart.lagna, null);
});

Deno.test("a failing card is repaired without dropping the rest", async () => {
  let repairs = 0;
  const story = await composeStory(chart, "en", async (name, sys, payload) => {
    const out = await fake("en")(name, sys, payload);
    if (name === "story_you") {
      const areas = (out as { areas: { id: string; title: string; text: string }[] }).areas;
      areas[0] = { ...areas[0], text: "Your 10th house gives structure. People notice the work." };
      return { ...out, areas };
    }
    if (name.startsWith("story_fix_")) {
      repairs++;
      const fields = (JSON.parse(payload) as { fields?: Record<string, string> }).fields ?? {};
      return { title: fields.title && !/10th house/i.test(fields.title) ? fields.title : "Work that people can lean on", text: "People lean on you because you finish what you start. That steadiness shows up in ordinary weeks." };
    }
    return out;
  }, now);
  assert(story);
  assert(repairs >= 1);
  assert(story.you.areas.length >= 4);
  assert(!storyChecks(story).some((f) => f.reason === "jargon"));
});

Deno.test("storyReady hides a partial or wrong-locale record", () => {
  const partial = { version: STORY_VERSION, locale: "en", you: { portrait: { title: "x", paragraphs: ["y"] }, areas: [] }, past: { phases: [] }, forecast: { now: {}, next: {}, areas: [] } } as unknown as Story;
  assert(!storyReady(partial, "en"));
  assert(!storyReady(partial, "te"));
});
