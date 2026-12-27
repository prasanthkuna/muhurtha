import type { SupabaseClient } from "@supabase/supabase-js";
import { onboardingPath, safeAppNext } from "./next-path";

/** Mirrors Flutter `ProfileRepository.initialSignedInRoute`. */
export async function resolveInitialAppPath(
  supabase: SupabaseClient,
  fallbackNext = "/calendar",
): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const next = safeAppNext(fallbackNext);
  if (!user) return "/welcome?next=" + encodeURIComponent(next);

  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!profile?.id) return onboardingPath(next);

  const { data: birth } = await supabase
    .from("birth_inputs")
    .select("id")
    .eq("profile_id", profile.id)
    .or("source.is.null,source.neq.chart_profile")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!birth?.id) return onboardingPath(next);

  return next;
}
