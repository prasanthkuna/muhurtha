import { assert, assertEquals } from "jsr:@std/assert@1";
import { DateTime } from "luxon";
import {
  clipTitle, dispatchDuePush, eventExpiry, eventsForDay, normalizePrefs,
  notificationBirthFacts, notificationLocation, planSlotDue, privateNotification,
  savedReminderEvents,
} from "./push.ts";

const prof = {
  id: "p", current_city: "Hyderabad", current_lat: 17.4, current_lng: 78.4,
  current_timezone: "Asia/Kolkata", language_code: "te",
};
const birth = {
  id: "b", profile_id: "p", date_of_birth: "1990-05-10", birth_place: "Test",
  birth_input_mode: "exact_time", exact_birth_time: "06:30:00", time_bucket: null,
  janma_nakshatra: null, nakshatra_pada: null, birth_timezone: "Asia/Kolkata",
  birth_lat: 17.4, birth_lng: 78.4,
};

Deno.test("missing/malformed prefs fail closed; obsolete approximate exact transits disabled", () => {
  assert(Object.values(normalizePrefs({})).every((v) => v === false));
  assertEquals(normalizePrefs({ daily: "true" }).daily, false);
  assertEquals(normalizePrefs({ daily: true }).daily, true);
  assertEquals(normalizePrefs({ transit: true }).transit, false);
  assertEquals(normalizePrefs({ events: true }).events, true);
});

Deno.test("location and natal certainty gate personalized notifications", () => {
  assertEquals(notificationLocation({ ...prof, current_lat: null }), null);
  assertEquals(notificationLocation({ ...prof, current_timezone: "Invalid/Zone" }), null);
  assertEquals(notificationLocation({ ...prof, current_lat: 999 }), null);
  assertEquals(notificationBirthFacts({ ...birth, birth_timezone: null }), null);
  const b = notificationBirthFacts(birth)!;
  assert(b.exact && b.rashi && b.nak, "exact known birthplace/time supplies stable natal facts");
  const rough = notificationBirthFacts({ ...birth, exact_birth_time: null, time_bucket: "morning" });
  assert(!rough?.exact);
  assertEquals(eventsForDay("2026-12-28", "Asia/Kolkata", 17.4, 78.4, "en", normalizePrefs({ daily: true, good: true }), null).length, 0);
});

Deno.test("monthly and purpose actual producer slots are reachable", () => {
  const zone = "Asia/Kolkata", date = "2027-01-01";
  assertEquals(planSlotDue(date, zone, DateTime.fromISO(date + "T09:31", { zone }).toMillis()), "09:30");
  assertEquals(planSlotDue(date, zone, DateTime.fromISO(date + "T09:50", { zone }).toMillis()), null);
  assertEquals(planSlotDue(date, zone, DateTime.fromISO(date + "T19:04", { zone }).toMillis()), "19:00");
});

Deno.test("saved reminders are independent, private, zone-bound and expire before start", () => {
  const e = { id: "saved-id", title: "Private medical note", event_date: "2026-12-28", timezone: "America/New_York",
    window_start: "08:00", window_end: "09:00", remind_20m: true, remind_evening: false };
  const a = savedReminderEvents(e, "en");
  assertEquals(a.length, 1);
  assertEquals(new Date(a[0].at).toISOString(), "2026-12-28T12:40:00.000Z");
  assertEquals(new Date(eventExpiry(a[0])).toISOString(), "2026-12-28T13:00:00.000Z");
  assert(!JSON.stringify(privateNotification(a[0].payload)).includes(e.title));
  assert(a[0].payload.url.includes("event=saved-id"));
  const night = savedReminderEvents({ ...e, remind_20m: false, remind_evening: true }, "te");
  assertEquals(night.length, 1);
  assertEquals(new Date(night[0].at).toISOString(), "2026-12-28T00:00:00.000Z");
  assertEquals(savedReminderEvents({ ...e, timezone: null }, "hi"), []);
  assertEquals(savedReminderEvents({ ...e, timezone: "America/New_York", event_date: "2027-03-14", window_start: "02:30" }, "en"), []);
  assertEquals(savedReminderEvents({ ...e, timezone: "America/New_York", event_date: "2027-11-07", window_start: "01:30" }, "en"), []);
});

Deno.test("golden and Rahu alerts expire at their verified start and keep precise date/window target", () => {
  const date = "2026-12-28", zone = "Asia/Kolkata";
  const ev = eventsForDay(date, zone, 17.4, 78.4, "en", normalizePrefs({ good: true, rahu: true }),
    { tone: "supportive", best: { start: "12:10", end: "12:50" }, best_kind: "go" });
  const good = ev.find((x) => x.payload.kind === "good_window")!;
  assert(good);
  assertEquals(eventExpiry(good), DateTime.fromISO(date + "T12:10", { zone }).toMillis());
  assert(good.payload.url.includes("windowStart=12%3A10") && good.payload.url.includes("date=" + date));
  const rahu = ev.find((x) => x.payload.kind === "rahu_heads_up")!;
  assert(rahu && rahu.ttl === 600);
  assertEquals(privateNotification(good.payload).image, undefined);
});

Deno.test("grapheme clipping does not cut Indic clusters", () => {
  const raw = "క్ష".repeat(50);
  const clipped = clipTitle(raw, "te");
  assert(clipped.endsWith("…"));
  assertEquals(clipped, "క్ష".repeat(33) + "…");
});

Deno.test("dry dispatcher reads real schema/consented device only, fails closed on unavailable facts", async () => {
  const selections: string[] = [];
  let writes = 0;
  const sub = {
    id: "s", profile_id: "p", endpoint: "https://example.invalid", auth: "a", p256dh: "b",
    locale: "en", timezone: "Asia/Kolkata", prefs: { daily: true }, consented_at: "2026-12-01T00:00:00Z",
    ready_only: false, created_at: "2026-12-01T00:00:00Z", preset: "balanced", failure_count: 0,
  };
  const fake = (location: typeof prof | null) => ({
    from(table: string) {
      const rows = table === "push_subscriptions" ? [sub] : table === "profiles" ? (location ? [location] : []) : table === "birth_inputs" ? [birth] : [];
      const api: Record<string, unknown> = {};
      for (const method of ["eq", "is", "not", "order", "limit", "gt", "gte", "lte", "in", "or"]) api[method] = () => api;
      api.select = (cols: string) => { selections.push(cols); return api; };
      api.update = () => { writes++; throw Error("dry run must not write"); };
      api.maybeSingle = () => Promise.resolve({ data: rows[0] ?? null, error: null });
      api.then = (cb: (x: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(cb);
      return api;
    },
    rpc() { writes++; throw Error("dry run must not claim"); },
  }) as never;
  const now = DateTime.fromISO("2026-12-28T07:02:00", { zone: "Asia/Kolkata" }).toMillis();
  const ready = await dispatchDuePush(fake(prof), now, undefined, undefined, { dryRun: true });
  assertEquals(ready.considered, 1);
  assertEquals(ready.sent, 0);
  const missing = await dispatchDuePush(fake(null), now, undefined, undefined, { dryRun: true });
  assertEquals(missing.considered, 0);
  assertEquals(writes, 0);
  assert(selections.some((s) => s.includes("language_code")));
  assert(selections.some((s) => s.includes("janma_nakshatra")));
  assert(!selections.some((s) => /preferred_language|birth_utc_iso|moon_nakshatra|moon_rashi/.test(s)));
});
