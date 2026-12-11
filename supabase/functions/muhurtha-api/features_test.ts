import { assertEquals } from "jsr:@std/assert@1";
import "./engine.ts";
import { featureOn, featureState } from "./features.ts";
import { costOf, pipelineSteps } from "./v7_queue.ts";
import { badTelugu, findHits } from "./v7_repair.ts";
import { noDayNumbers } from "./ask_ai.ts";

Deno.test("features: default on for everyone, kill switch per feature", () => {
  const none = () => undefined;
  assertEquals(Object.values(featureState(none)).every(Boolean), true);
  assertEquals(featureOn("ASK_AI", (k) => (k === "ASK_AI" ? "off" : undefined)), false);
  assertEquals(featureOn("ASK_AI", (k) => (k === "ASK_AI" ? " OFF " : undefined)), false);
  assertEquals(featureOn("ASK_AI", (k) => (k === "ASK_AI" ? "0" : undefined)), false);
  assertEquals(featureOn("V7", (k) => (k === "ASK_AI" ? "off" : undefined)), true);
  assertEquals(featureOn("ASK_AI", (k) => (k === "ASK_AI" ? "owner" : undefined)), true);
});
Deno.test("pipeline: ordered steps, guide after life, pro last", () => {
  assertEquals(pipelineSteps(3), ["decode", "life", "tbc", "sheet:0", "sheet:1", "sheet:2", "guide", "pro_today", "pro_calendar", "pro_bond"]);
  assertEquals(pipelineSteps(1, "te").slice(-2), ["pro_bond", "repair"]);
  assertEquals(pipelineSteps(0), ["decode", "life", "tbc", "guide", "pro_today", "pro_calendar", "pro_bond"]);
  assertEquals(costOf({ cost_usd: 0.01 }), 0.01);
  assertEquals(costOf({ per_locale: [{ cost: 0.02 }, { cost: 0.01 }] }), 0.03);
  assertEquals(costOf({}), 0);
});

Deno.test("repair: finds Tamil, loanwords, bookish, joiners and English sentences, leaves clean Telugu and codes", () => {
  assertEquals(badTelugu("ఈరోజు మీ ఖర్చుల లెక్క రాసుకోండి."), []);
  assertEquals(badTelugu("ధరలను రెండు இடங்களில் ஒப்பிடுங்கள்").includes("script"), true);
  assertEquals(badTelugu("ముఖ్యమైన రిక్వెస్ట్‌లకు చాలా సపోర్ట్").sort(), ["joiner", "loan"]);
  assertEquals(badTelugu("ఫోన్ కాసేపు పక్కన పెట్టండి, టైమ్ చూసుకోండి."), []);
  assertEquals(badTelugu("మీ శ్రద్ధగా చూడండి").includes("bookish"), true);
  assertEquals(badTelugu("అదే పని చేయండి।").includes("danda"), true);
  const hits = findHits({ days: [{ body: "ధరలను இடங்களில் ஒப்பிடுங்கள்", do: ["EMI తేదీ క్యాలెండర్‌లో పెట్టండి", "నీళ్లు తాగండి."] }], v7: { life: { chapters: [{ topics: ["career"], title: "మంచి కాలం" }] } }, plan: { hook: "Duty with room for pleasure" }, basis: ["p:mars"] });
  assertEquals(hits.map((h) => h.path.join(".")), ["days.0.body", "days.0.do.0", "plan.hook"]);
});
Deno.test("ask ai: no day numbers in English text", () => {
  assertEquals(noDayNumbers("Its sub-period begins July 26 and can bring a change."), "Its sub-period begins in late July and can bring a change.");
  assertEquals(noDayNumbers("It runs from 3 June to August 2028."), "It runs from early June to August 2028.");
  assertEquals(noDayNumbers("The window opens in March 2029 and May 2030."), "The window opens in March 2029 and May 2030.");
  assertEquals(noDayNumbers("Between 12 Oct 2027 and mid 2028"), "Between 12 Oct 2027 and mid 2028");
});

Deno.test("ask ai: Telugu interview word is replaced; English cache key ignores case and punctuation", async () => {
  const { teNative, askAiCacheKey, normalizeAskQuestion, lastTurnOf } = await import("./ask_ai.ts");
  assertEquals(teNative("ఇంటర్వ్యూలకు వెళ్లండి, ఇంటర్వ్యూ బాగా సాగుతుంది."), "ఉద్యోగ ముఖాముఖికి వెళ్లండి, ఉద్యోగ ముఖాముఖి బాగా సాగుతుంది.");
  const a = await askAiCacheKey(["askai2", "bi1", "en", "2026-12-11", normalizeAskQuestion("Is next year a good time to change my job?"), lastTurnOf([])]);
  const b = await askAiCacheKey(["askai2", "bi1", "en", "2026-12-11", normalizeAskQuestion("is next year a GOOD time to change my job"), lastTurnOf([])]);
  const c = await askAiCacheKey(["askai2", "bi1", "en", "2026-12-12", normalizeAskQuestion("is next year a good time to change my job"), lastTurnOf([])]);
  assertEquals(a, b);
  assertEquals(a === c, false);
});

Deno.test("telugu validator flags a tip that opens with a verb and a comma", async () => {
  const { badTelugu } = await import("./v7_repair.ts");
  assertEquals(badTelugu("రాయండి, మీ దీర్ఘకాలపు లక్ష్యాలు ఏవో స్పష్టంగా.").includes("verbfirst"), true);
  assertEquals(badTelugu("మీ దీర్ఘకాలపు లక్ష్యాలు ఏవో స్పష్టంగా రాసుకోండి.").length, 0);
});

Deno.test("telugu validator flags the loanword మూడ్", async () => {
  const { badTelugu } = await import("./v7_repair.ts");
  assertEquals(badTelugu("మూడ్ మారినప్పుడు నిర్ణయం తీసుకోకండి.").includes("loan"), true);
});
