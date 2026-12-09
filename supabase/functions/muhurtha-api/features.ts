/**
 * MUH-19 feature flags (t199u): one place for every new-feature gate on the edge. Every flag defaults to ON for every
 * user (existing and new). Kill switch per feature: set the Supabase secret of the same name to "off" (or 0/false).
 *   V7           v7 screens content writer (admin v7_generate)
 *   LIFE_GUIDE   guide5 Life map writer
 *   SCREENS_PRO  pro Today / Calendar / Bond writer
 *   ASK_PRO      classic pro Ask fact sheet
 *   ASK_AI       AI Ask (askai2); off falls back to the classic Ask
 *   V7_PIPELINE  new-user generation queue (v7 base -> guide5 -> screens pro)
 * Child guard stays outside these flags: kids' charts and under-13 charts never get AI Ask, the pro sheet or v7 writers.
 */
export type Feature = "V7" | "LIFE_GUIDE" | "SCREENS_PRO" | "ASK_PRO" | "ASK_AI" | "V7_PIPELINE";
export const FEATURES: Feature[] = ["V7", "LIFE_GUIDE", "SCREENS_PRO", "ASK_PRO", "ASK_AI", "V7_PIPELINE"];
const OFF = new Set(["off", "0", "false", "no", "disabled"]);
export function featureOn(name: Feature, env: (k: string) => string | undefined = (k) => Deno.env.get(k)): boolean {
  const v = (env(name) ?? "on").trim().toLowerCase();
  return !OFF.has(v);
}
export function featureState(env?: (k: string) => string | undefined): Record<Feature, boolean> {
  return Object.fromEntries(FEATURES.map((f) => [f, featureOn(f, env)])) as Record<Feature, boolean>;
}
