import { describe, expect, test } from "bun:test";
import { DateTime } from "luxon";
import { safeAppNext, onboardingPath } from "../src/lib/auth/next-path";
import { recipientDestination, sharedEventIcs, validEventInstants } from "../src/lib/share/recipient";
import type { CardPayload, CardSource } from "../src/lib/share/card-types";

const id = "11111111-1111-4111-8111-111111111111";
const eventCard: CardPayload = {
  v: 1, type: "timing", source: "calendar", locale: "en",
  data: { title: "Housewarming", event: {
    date: "2027-01-18", start: "10:20", end: "11:40",
    timezone: "Asia/Kolkata", city: "Hyderabad", intent: "puja",
  } },
};

describe("Recipient routing and sign-in continuation", () => {
  test("uses the corresponding recipient tab, not sender's profile", () => {
    const paths: [CardSource, string][] = [
      ["you", "/you"], ["past", "/past"], ["forecast", "/forecast"], ["today", "/today"],
      ["bond", "/bond"], ["calendar", "/calendar"], ["ask", "/ask"], ["chart", "/you"], ["yoga", "/you"],
    ];
    for (const [source, path] of paths) {
      const d = recipientDestination({ ...eventCard, source, data: { title: "Sample" } }, id);
      expect(new URL(d.ownUrl, "https://local.invalid").pathname).toBe(path);
      expect(new URL(d.ownUrl, "https://local.invalid").searchParams.get("ref")).toBe(id);
    }
  });
  test("retains selected event through welcome, OAuth and onboarding", () => {
    const { ownUrl } = recipientDestination(eventCard, id);
    const d = new URL(ownUrl, "https://local.invalid");
    expect(d.searchParams.get("date")).toBe("2027-01-18");
    expect(d.searchParams.get("intent")).toBe("puja");
    expect(d.searchParams.get("eventZone")).toBe("Asia/Kolkata");
    expect(d.searchParams.get("eventCity")).toBe("Hyderabad");
    expect(d.searchParams.get("eventStart")).toBe("10:20");
    expect(safeAppNext(ownUrl)).toBe(ownUrl);
    expect(new URL(onboardingPath(ownUrl), d.origin).searchParams.get("next")).toBe(ownUrl);
    expect(new URL(onboardingPath("/calendar"), d.origin).searchParams.get("next")).toBe("/past?welcome=1");
  });
  test("rejects external, protocol-relative, auth-loop and ambiguous destinations", () => {
    for (const bad of ["//evil.invalid", "https://evil.invalid", "/\\evil.invalid", "/welcome", "/auth", "/you/../../evil", "/you%5c..", "/onboarding"]) {
      expect(safeAppNext(bad)).toBe("/calendar");
    }
  });
  test("legacy match links offer public compatibility check", () => {
    const d = recipientDestination({ type: "match", locale: "te", data: { title: "Match" } }, id);
    expect(d.source).toBe("bond");
    expect(d.matchUrl).toContain("/match?src=share_bond");
  });
});

describe("Shared calendar file", () => {
  const url = "https://muhurtha-app.vercel.app/s/" + id;
  test("exports the exact approved event timezone converted to UTC, not recipient's local time", () => {
    const ics = sharedEventIcs(eventCard, id, url, DateTime.utc(2026, 12, 27));
    expect(ics).toContain("DTSTART:20270118T045000Z");
    expect(ics).toContain("DTEND:20270118T061000Z");
    expect(ics).toContain("LOCATION:Hyderabad");
    expect(ics).toContain("DESCRIPTION:" + url);
  });
  test("doesn't invent exact dates or export approximate and unsafe times", () => {
    expect(sharedEventIcs({ ...eventCard, data: { ...eventCard.data, approximate: true } }, id, url)).toBeNull();
    expect(sharedEventIcs({ ...eventCard, data: { ...eventCard.data, verdict: "avoid" } }, id, url)).toBeNull();
    expect(validEventInstants({ date: "2027-01-18", city: "Hyderabad" })).toBeNull();
    expect(validEventInstants({ date: "2027-01-18", start: "10:20", end: "11:40", timezone: "invalid" })).toBeNull();
    expect(validEventInstants({ date: "2027-03-14", start: "02:30", end: "03:30", timezone: "America/New_York" })).toBeNull();
    expect(validEventInstants({ date: "2027-11-07", start: "01:30", end: "03:30", timezone: "America/New_York" })).toBeNull();
  });
});
