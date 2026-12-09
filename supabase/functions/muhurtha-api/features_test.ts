import { assertEquals } from "jsr:@std/assert@1";
import "./engine.ts";
import { featureOn, featureState } from "./features.ts";
import { costOf, pipelineSteps } from "./v7_queue.ts";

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
  assertEquals(pipelineSteps(3), ["decode", "life", "tbc", "sheet:0", "sheet:1", "sheet:2", "guide", "pro_today", "pro_bond"]);
  assertEquals(pipelineSteps(0), ["decode", "life", "tbc", "guide", "pro_today", "pro_bond"]);
  assertEquals(costOf({ cost_usd: 0.01 }), 0.01);
  assertEquals(costOf({ per_locale: [{ cost: 0.02 }, { cost: 0.01 }] }), 0.03);
  assertEquals(costOf({}), 0);
});
