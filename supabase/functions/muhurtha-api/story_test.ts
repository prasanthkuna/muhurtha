import { assert, assertEquals } from "jsr:@std/assert@1";
import { natalGrahas } from "./grahas.ts";
import { buildChart } from "./vedic_core.ts";
import {
  buildStoryPlan, composeStory, composeStoryResult, scrubStoryNote, storyAllowed, storyChecks, storyReady, storyWriterBriefs, textIssue, STORY_TRIAL_DEFAULT, STORY_VERSION,
  type Story,
} from "./story.ts";

const birth = Date.parse("1996-03-10T01:00:00Z");
const n = natalGrahas(new Date(birth), 28.6, 77.2, true);
const chart = buildChart({ grahas: n.grahas, lagnaLon: n.lagna!.lon, exact: true, birth });
const moonChart = buildChart({ grahas: n.grahas, lagnaLon: null, exact: false, birth });
const now = Date.parse("2026-12-27T00:00:00Z");
function chartAt(iso: string, lat: number, lon: number) {
  const t = Date.parse(iso);
  const g = natalGrahas(new Date(t), lat, lon, true);
  return buildChart({ grahas: g.grahas, lagnaLon: g.lagna!.lon, exact: true, birth: t });
}
const hyd = chartAt("1988-07-22T04:30:00Z", 17.4, 78.5);
const vizag = chartAt("2001-11-02T18:10:00Z", 17.7, 83.3);

function mark(lang: "en" | "te" | "hi", tag: string) {
  const te = "అఆఇఈఉఊఋౠఎఏఐఒఓఔకఖగఘచఛజఝటఠడఢణతథదధనపఫబభమయరలవశషసహ";
  const hi = "अआइईउऊएऐओऔकखगघचछजझटठडढणतथदधनपफबभमयरलवशषसह";
  return [...tag].map((ch, i) => lang === "te" ? te[(ch.charCodeAt(0) + i) % te.length] : hi[(ch.charCodeAt(0) + i) % hi.length]).join("");
}
function prose(lang: "en" | "te" | "hi", tag: string) {
  if (lang === "te") return `మీరు ${mark(lang, tag)} విషయంలో నిలకడగా ఉంటారు. దగ్గరైన వాళ్లకు అది త్వరగా తెలుస్తుంది. ఇంట్లో ఒక పని పెండింగ్‌లో ఉన్నా మీరు దాన్ని వదిలేయరు.`;
  if (lang === "hi") return `आप ${mark(lang, tag)} में स्थिर रहते हैं। पास वाले लोग यह जल्दी समझ जाते हैं। घर का कोई काम अटका हो तो आप उसे छोड़ते नहीं।`;
  return `People notice how steady you are with ${tag}. Later they see how carefully you finish the work, even when the day at home is already full.`;
}

function fake(lang: "en" | "te" | "hi") {
  return async (name: string, _s: string, payload: string) => {
    const data = JSON.parse(payload) as {
      themes?: { id: string }[];
      areas?: { id: string }[];
      phases?: { id: string }[];
      fields?: Record<string, string>;
    };
    if (name === "story_te_polish") return data.fields ?? {};
    if (name.startsWith("story_fix_")) {
      const fields = data.fields ?? {};
      const tag = lang === "en" ? (name.replace(/\W/g, "").slice(-4) || "fix") : mark(lang, name).slice(0, 4);
      return Object.fromEntries(Object.entries(fields).map(([k]) => {
        if (k === "title") return [k, lang === "en" ? `A steadier way ${tag}` : lang === "te" ? `నిలకడైన తీరు ${tag}` : `स्थिर तरीका ${tag}`];
        if (k === "felt") return [k, lang === "te" ? `ఆ కాలంలో ఇంటి పనులు బరువుగా అనిపించాయి. సాయంత్రం ఇల్లు కాస్త నిశ్శబ్దంగా ఉంటేనే మనసు కుదుటపడేది. ${tag} నిలిచింది.` : lang === "hi" ? `उस दौर में घर का काम भारी लगा। शाम को घर थोड़ा शांत होता तभी मन बैठता था। ${tag} रहा।` : `Home felt heavier then, and a quiet evening was the only time the day seemed to settle. ${tag} stayed with the house.`];
        if (k === "left") return [k, lang === "te" ? `ఆ అనుభవం ఇప్పటికీ ఓపికను ఇస్తోంది. ఇప్పుడు కూడా ఇంట్లో ఒక పని మిగిలితే మనసు అక్కడే ఉంటుంది. ${tag} సాధారణ వారాల్లో.` : lang === "hi" ? `वह दौर आज भी धैर्य देता है। अब भी घर का कोई काम बाकी हो तो मन वहीं अटकता है। ${tag} आम हफ़्तों में।` : `That stretch still gives more patience, and an unfinished job at home still stays on the mind. ${tag} shows in ordinary weeks.`];
        if (k === "action") return [k, lang === "en" ? "Finish one pending job before starting another." : lang === "te" ? "కొత్తది మొదలుపెట్టే ముందు పెండింగ్ పని పూర్తి చేయండి." : "नया शुरू करने से पहले अटका काम पूरा कीजिए।"];
        if (k === "practice") return [k, lang === "en" ? "On Sunday evening, write the one job to finish first." : lang === "te" ? "ఆదివారం సాయంత్రం ముందు పూర్తి చేయాల్సిన పని రాసుకోండి." : "रविवार शाम पहले पूरा करने वाला काम लिख लीजिए।"];
        return [k, prose(lang, name + k)];
      }));
    }
    if (name === "story_themes") {
      return { themes: (data.themes ?? []).slice(0, 4).map((t, i) => ({ id: t.id, title: (lang === "en" ? "Theme " : lang === "te" ? "అంశం " : "विषय ") + (lang === "en" ? "abcd"[i] : lang === "te" ? "అఆఇఈ"[i] : "अआइई"[i]), gist: prose(lang, "gist" + i) })) };
    }
    if (name === "story_you") {
      return {
        portrait: { title: lang === "te" ? "మొదట నిశ్శబ్దంగా కనిపిస్తారు" : lang === "hi" ? "पहले शांत दिखते हैं" : "Quiet at first, steady after", paragraphs: [prose(lang, "portrait-a"), prose(lang, "portrait-b")] },
        areas: (data.areas ?? []).slice(0, 5).map((a, i) => ({ id: a.id, title: (lang === "en" ? "Area " : lang === "te" ? "రంగం " : "क्षेत्र ") + (lang === "en" ? "abcde"[i] : lang === "te" ? "అఆఇఈఉ"[i] : "अआइईउ"[i]), text: prose(lang, "you" + i) })),
      };
    }
    if (name === "story_past") {
      const felt = lang === "te" ? "ఆ కాలంలో ఇంటి బాధ్యతలు ఎక్కువగా అనిపించాయి. సాయంత్రం ఇల్లు కాస్త నిశ్శబ్దంగా ఉంటేనే మనసు కుదుటపడేది." : lang === "hi" ? "उस दौर में घर की ज़िम्मेदारी भारी लगी। शाम को घर थोड़ा शांत होता तभी मन बैठता था।" : "Those years felt heavier at home than they looked from outside. A quiet evening was often the only time the day seemed to settle.";
      const left = lang === "te" ? "ఆ అనుభవం ఇప్పటికీ మీకు ఓపికను ఇస్తోంది. ఇప్పుడు కూడా ఇంట్లో ఒక పని మిగిలితే మనసు అక్కడే ఉంటుంది." : lang === "hi" ? "वह दौर आज भी आपको धैर्य देता है। अब भी घर का कोई काम बाकी हो तो मन वहीं अटकता है।" : "That stretch still gives you more patience than you had before. An unfinished job at home still stays on the mind.";
      const tag = (i: number) => lang === "en" ? "abcdxyzq"[i] : lang === "te" ? "అఆఇఈఉఊఋఎ"[i] : "अआइईउऊऋए"[i];
      return { phases: (data.phases ?? []).map((p, i) => ({ id: p.id, title: (lang === "en" ? "A quieter stretch " : lang === "te" ? "నిశ్శబ్ద దశ " : "शांत दौर ") + tag(i), felt: felt + " " + tag(i) + (lang === "en" ? " stayed with the house." : lang === "te" ? " ఇంట్లో నిలిచింది." : " घर में रहा।"), left: left + " " + tag(i) + (lang === "en" ? " in ordinary weeks." : lang === "te" ? " సాధారణ వారాల్లో." : " आम हफ़्तों में।") })) };
    }
    return {
      now: { title: lang === "en" ? "A steadier few months" : lang === "te" ? "కాస్త నిలకడైన నెలలు" : "कुछ स्थिर महीने", text: prose(lang, "now") },
      next: { title: lang === "en" ? "The next turn" : lang === "te" ? "తర్వాతి మలుపు" : "अगला मोड़", text: prose(lang, "next") },
      areas: (data.areas ?? []).slice(0, 3).map((a, i) => ({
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
  assertEquals(textIssue("That stretch still gives you more patience.", "en", "left"), null);
  assertEquals(textIssue("You are steadier now because of those years.", "en", "left"), null);
  assertEquals(textIssue("Watch for overwork and inflammation.", "en", "you"), "health");
  assertEquals(textIssue("From 2005 to 2023 spending needed care.", "en", "you"), "dates");
  assertEquals(textIssue("How you carry yourself", "en", "title"), "label");
  assertEquals(textIssue("మీరు ఎలా ఉంటారు", "te", "title"), "label");
  assertEquals(textIssue("డిసెంబర్ ౨౦౨౬ నుంచి పని కనిపిస్తుంది.", "te", "forecast"), "digits");
  assertEquals(textIssue("Close bonds carried a mixed tone.", "en", "past"), "label");
  assertEquals(textIssue("Those years felt slower, and rest could not be protected.", "en", "past"), null);
  assertEquals(textIssue("You could wait for a better week.", "en", "you"), "hedge");
  assertEquals(textIssue("ప్లాన్ మార్చి ముందుకు వెళ్లిన రోజులు గుర్తున్నాయి. ఇంట్లో మాట స్పష్టంగా ఉండేది.", "te", "past"), null);
  assertEquals(textIssue("మార్చి 2027 నుంచి పని కనిపిస్తుంది. ఇంటి లెక్కలు కూడా మారతాయి.", "te", "forecast"), "dates");
  assertEquals(textIssue("ఆ వయసులో ఇల్లు, ఆటలు ముఖ్యంగా అనిపించేవి. సాయంత్రం కాస్త ప్రశాంతంగా ఉండేది.", "te", "past"), null);
  assertEquals(textIssue("ఇంటి సంరక్షణ ఆ రోజుల్లో ముఖ్యంగా అనిపించింది. సాయంత్రాలు ప్రశాంతంగా గడిచాయి.", "te", "past"), "stiff");
});

Deno.test("past covers recent years and splits long stretches by life stage", () => {
  for (const sample of [chart, hyd, vizag]) {
    const plan = buildStoryPlan(sample, now);
    assert(plan.past.length >= 3, "expected several life phases");
    const newest = plan.past[0];
    assert(newest.end >= now - 40 * 86400000, newest.years);
    assert(plan.past.some((p) => p.ageEnd >= 18), "expected an adult phase");
    assert(!plan.past.some((p) => p.age < 16 && p.ageEnd >= 22 && /school years/.test(p.stage) && !/youth|building/.test(p.stage)));
    const secondary = plan.past.map((p) => p.areas[1]).filter(Boolean);
    assert(new Set(secondary).size >= 2 || plan.past.length < 3);
    assert(plan.themes.every((t) => t.notes.length >= 1));
    assert(plan.youAreas.every((t) => t.notes.length >= 1));
  }
  const young = buildStoryPlan(chart, now);
  assert(young.past.length > 1);
  assert(!young.past.every((p) => p.years === "1996–2010"));
});

Deno.test("you areas and forecast windows differ by chart and stay inside the coming year", () => {
  const a = buildStoryPlan(chart, now);
  const b = buildStoryPlan(hyd, now);
  assert(a.youAreas.map((x) => x.area).join("|") !== b.youAreas.map((x) => x.area).join("|") || a.youAreas.map((x) => x.notes.join()).join("|") !== b.youAreas.map((x) => x.notes.join()).join("|"));
  for (const plan of [a, b, buildStoryPlan(vizag, now)]) {
    const months = plan.yearAreas.map((x) => x.months);
    assert(new Set(months).size >= 2, months.join(" | "));
    assert(!/2028|2029|2030|2031/.test(plan.now.months + " " + plan.next.months), plan.now.months + " / " + plan.next.months);
    assert(plan.now.months !== plan.next.months);
  }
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

Deno.test("a missing forecast id is not filled from another window or from English area names", async () => {
  const made = await composeStoryResult(chart, "en", async (name, sys, payload) => {
    const out = await fake("en")(name, sys, payload);
    if (name === "story_forecast") return { ...(out as object), areas: [] };
    return out;
  }, now);
  assertEquals(made.story, null);
  assertEquals(made.fail?.error, "forecast_area_missing");
});

Deno.test("a problem on you.y10 does not rewrite you.y1", async () => {
  const seen: string[] = [];
  const story = await composeStory(hyd, "en", async (name, sys, payload) => {
    const out = await fake("en")(name, sys, payload);
    if (name === "story_you") {
      const areas = (out as { areas: { id: string; title: string; text: string }[] }).areas;
      const y1 = areas.find((a) => a.id === "y1");
      const y10 = areas.find((a) => a.id === "y10");
      if (y1 && y10) y10.title = y1.title;
      return { ...out, areas };
    }
    if (name.startsWith("story_fix_repeat_")) seen.push(name);
    return out;
  }, now);
  assert(story);
  assert(seen.some((n) => n.includes("you_y10")), seen.join(","));
  assert(!seen.some((n) => n.includes("you_y1") && !n.includes("you_y10")), seen.join(","));
  const y1 = story.you.areas.find((a) => a.id === "y1");
  const y10 = story.you.areas.find((a) => a.id === "y10");
  assert(y1 && y10 && y1.title !== y10.title);
});

Deno.test("a hidden theme problem is repaired instead of failing the reading", async () => {
  const story = await composeStory(chart, "en", async (name, sys, payload) => {
    const out = await fake("en")(name, sys, payload);
    if (name === "story_themes") {
      const themes = (out as { themes: { id: string; title: string; gist: string }[] }).themes;
      themes[0] = { ...themes[0], gist: "Your 10th house gives structure. People notice the work, and the days feel heavier than they look." };
      return { themes };
    }
    return out;
  }, now);
  assert(story);
  assertEquals(storyChecks(story), []);
});

Deno.test("repeated card text is repaired instead of failing the whole reading", async () => {
  let repairs = 0;
  const story = await composeStory(chart, "en", async (name, sys, payload) => {
    const out = await fake("en")(name, sys, payload);
    if (name === "story_you") {
      const areas = (out as { areas: { id: string; title: string; text: string }[] }).areas;
      areas[1] = { ...areas[1], text: areas[0].text };
      return { ...out, areas };
    }
    if (name === "story_forecast") {
      const areas = (out as { areas: { id: string; title: string }[] }).areas;
      areas[1] = { ...areas[1], title: areas[0].title };
      return { ...out, areas };
    }
    if (name.startsWith("story_fix_")) repairs++;
    return out;
  }, now);
  assert(story);
  assert(repairs >= 1);
  assertEquals(storyChecks(story), []);
});

Deno.test("each screen receives only its own brief", async () => {
  const seen: Record<string, Record<string, unknown>> = {};
  const story = await composeStory(chart, "en", async (name, sys, payload) => {
    seen[name] = JSON.parse(payload) as Record<string, unknown>;
    if (name === "story_you") {
      assert(!/past years|exact years|month windows/i.test(sys) || /no past years/i.test(sys));
      assert(!JSON.stringify(seen[name]).includes("past"));
      assert(!/\b(19|20)\d{2}\b/.test(JSON.stringify(seen[name])));
    }
    if (name === "story_past") {
      assert(!("year_areas" in seen[name]));
      assert(!("now" in seen[name]));
    }
    if (name === "story_forecast") {
      assert(!("past" in seen[name]));
      assert(!("you" in seen[name]));
    }
    return fake("en")(name, sys, payload);
  }, now);
  assert(story);
  const briefs = storyWriterBriefs(buildStoryPlan(chart, now), [{ id: "t1", title: "Steady work", gist: "You finish what you start, even when the first week is slow and nobody is watching." }]);
  assertEquals(Object.keys(briefs.you).sort(), ["age_now", "areas", "birth_time", "portrait_notes", "themes"]);
  assert(Array.isArray(briefs.you.themes) && briefs.you.themes.length >= 1);
  assert(Array.isArray(briefs.forecast.themes) && briefs.forecast.themes.length >= 1);
  assert(!JSON.stringify(briefs.past).includes("2023"));
});

Deno.test("childhood notes differ by chart and forecast notes are period notes", () => {
  const a = buildStoryPlan(hyd, now);
  const b = buildStoryPlan(vizag, now);
  const child = (plan: ReturnType<typeof buildStoryPlan>) => plan.past.filter((p) => p.ageEnd < 12).map((p) => p.notes.join("|")).join("||");
  assert(child(a) !== child(b), "childhood notes should follow the chart");
  assert(!child(a).includes("home, care, sleep and play"));
  assert(!child(b).includes("home, care, sleep and play"));
  const childPhases = a.past.filter((p) => p.ageEnd < 16);
  if (childPhases.length >= 2) assert(childPhases[0].notes.join("|") !== childPhases[1].notes.join("|"));
  for (const area of a.yearAreas) {
    assert(area.notes.some((n) => /coming stretch|what is likely|what helps/.test(n)), area.notes.join(" | "));
    const you = a.youAreas.find((y) => y.id === "y" + area.id.slice(1));
    if (you) assert(area.notes.join("|") !== you.notes.join("|"));
  }
  assert(a.now.notes.some((n) => /coming stretch|what is likely|what helps/.test(n)));
});

Deno.test("plan notes drop health warnings and childhood phases stay child-safe", () => {
  assertEquals(scrubStoryNote("fights problems head-on; beats rivals; strong worker; watch inflammation and overwork"), "fights problems head-on, beats rivals, strong worker");
  assertEquals(scrubStoryNote("Learning"), null);
  for (const sample of [chart, hyd, vizag]) {
    const plan = buildStoryPlan(sample, now);
    const blob = JSON.stringify(plan);
    assert(!/inflammation|overwork|mixed tone/i.test(blob), blob);
    for (const phase of plan.past) {
      assert(phase.end - phase.start >= 300 * 86400000, phase.years);
      if (phase.ageEnd < 18) {
        assert(!phase.notes.some((n) => /career|salary|marriage|romance|shared money|reputation|creative work come naturally/i.test(n)), phase.notes.join(" | "));
      }
    }
  }
});

Deno.test("storyReady hides a partial or wrong-locale record", () => {
  const partial = { version: STORY_VERSION, locale: "en", you: { portrait: { title: "x", paragraphs: ["y"] }, areas: [] }, past: { phases: [] }, forecast: { now: {}, next: {}, areas: [] } } as unknown as Story;
  assert(!storyReady(partial, "en"));
  assert(!storyReady(partial, "te"));
});
