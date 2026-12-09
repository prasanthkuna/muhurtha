/**
 * MUH-19 feature flags (t199u): the one place for new-feature gates in the PWA. Every flag defaults to ON for every
 * user. Kill switch per feature: set the Vercel env NEXT_PUBLIC_FEATURE_<NAME>=off and redeploy.
 *   V7     v7 screens (Decode, Life, Life map guide, Today, Calendar, Bond) whenever the reading carries v7 content;
 *          without it each screen keeps its classic version. Also the plain (no score) Bond view and Telugu nav labels.
 * AI Ask, the pro sheet and the generation pipeline are switched on the edge (supabase/functions/muhurtha-api/features.ts).
 */
export type Feature = "V7";
const RAW: Record<Feature, string | undefined> = {
  V7: process.env.NEXT_PUBLIC_FEATURE_V7,
};
const OFF = new Set(["off", "0", "false", "no", "disabled"]);
export function featureOn(name: Feature, raw: Record<Feature, string | undefined> = RAW): boolean {
  return !OFF.has((raw[name] ?? "on").trim().toLowerCase());
}
