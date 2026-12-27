import { assert, assertEquals } from "jsr:@std/assert@1";
import { DateTime } from "luxon";
import { pushPlanMoments } from "./bond.ts";
import { normalizePrefs } from "./push.ts";

// Minimal chainable fake of the Supabase client for read paths.
function fakeAdmin(tables: Record<string, unknown[]>) {
  const q = (rows: unknown[]) => {
    const api: Record<string, unknown> = {};
    const self = () => api;
    for (const k of ["select", "eq", "or", "order", "limit", "in", "gte"]) api[k] = self;
    api.maybeSingle = () => Promise.resolve({ data: rows[0] ?? null, error: null });
    api.then = (r: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(r);
    return api;
  };
  return { from: (t: string) => q(tables[t] ?? []) } as never;
}
const PROF = { id: "p1", display_name: "Test", language_code: "te", current_timezone: "Asia/Kolkata", current_lat: 17.385, current_lng: 78.4867 };
const BI = { id: "b1", profile_id: "p1", date_of_birth: "1990-05-10", exact_birth_time: "06:30:00", time_bucket: null, janma_nakshatra: null, nakshatra_pada: null, birth_timezone: "Asia/Kolkata", birth_lat: 17.385, birth_lng: 78.4867, birth_place: "x", birth_input_mode: "exact_time" };

Deno.test("plan pushes: monthly outlook on the 1st, caution the evening before, purpose on Mondays, prefs respected", async () => {
  const admin = fakeAdmin({ profiles: [PROF], birth_inputs: [BI], purpose_watches: [{ purpose: "travel" }, { purpose: "vehicle_property" }] });
  const all = { monthly: true, purpose: true, caution: true };
  const first = await pushPlanMoments(admin, "p1", "Asia/Kolkata", "2026-12-01", "te", all);
  const m = first.find((x) => x.kind === "monthly_outlook");
  assert(m, "monthly on the 1st");
  assertEquals(m!.at, "09:30");
  assert(!/[A-Za-z]/.test(m!.title + m!.body.replace(/AM|PM/g, "")), "Telugu only: " + m!.body);
  const off = await pushPlanMoments(admin, "p1", "Asia/Kolkata", "2026-12-01", "en", { monthly: false, purpose: false, caution: false });
  assertEquals(off.length, 0);
  // Caution appears exactly on the evening before each Chandrashtama run in a 60-day span.
  let cautions = 0, purposes = 0;
  for (let d = DateTime.fromISO("2026-12-01"); d < DateTime.fromISO("2027-01-30"); d = d.plus({ days: 1 })) {
    const ms = await pushPlanMoments(admin, "p1", "Asia/Kolkata", d.toISODate()!, "en", all);
    cautions += ms.filter((x) => x.kind === "caution_period").length;
    purposes += ms.filter((x) => x.kind === "purpose_opportunity").length;
    for (const x of ms) {
      assert(!/(danger|bad luck|disaster|beware|fear|death)/i.test(x.body + x.title), "no fear copy");
      assert(x.url.startsWith("/calendar"), "deep link");
      if (x.kind === "purpose_opportunity") assertEquals(d.weekday, 1);
    }
  }
  assert(cautions >= 1 && cautions <= 3, `cautions ${cautions}`);
  assert(purposes >= 1, `purposes ${purposes}`);
  // Lighter defaults for new subscriptions.
  const p = normalizePrefs({});
  assertEquals([p.daily, p.good, p.rahu, p.monthly, p.purpose, p.caution], [false, false, false, false, false, false]);
  assertEquals(normalizePrefs({ good: true, rahu: true }).good, true);
});
