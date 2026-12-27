import { expect, test } from "bun:test";
import { prepareSharePayload, hasPrivateShareText, ShareRequestError, shareExpiresAt } from "../src/lib/share/server";

const base = { type: "decode", source: "you", locale: "en", data: { title: "I learn by doing", body: "I prefer to understand a system before deciding." } };

test("ordinary calendar timing and years are not treated as private identifiers", () => {
  expect(hasPrivateShareText("October 2027 · 2019–2023 · 10:20–11:40 IST")).toBe(false);
  expect(prepareSharePayload(base, "Example Reader", [])).toMatchObject(base);
});
test("obvious identifiers are rejected in English, Telugu and Hindi", () => {
  for (const text of [
    "Email me at sample@example.invalid", "Call 98765 43210", "Date of birth: 19 May 1992",
    "పుట్టిన తేదీ: ౧౯-౦౫-౧౯౯౨", "जन्म समय ०७:३०", "00000000-0000-0000-0000-000000000000",
  ]) {
    expect(hasPrivateShareText(text)).toBe(true);
    expect(() => prepareSharePayload({ ...base, data: { ...base.data, body: text } }, null, [])).toThrow(ShareRequestError);
  }
});
test("known names inside narrative, transition or event city are not exposed", () => {
  const samples = [
    { ...base, data: { title: "Example Reader likes learning" } },
    { type: "chapter", source: "forecast", locale: "en", data: { title: "Next chapter", transition: { title: "Working with Example" } } },
    { type: "calendar", source: "calendar", locale: "en", data: { title: "Meeting", event: { date: "2027-02-01", city: "Example Reader" } } },
  ];
  for (const s of samples) expect(() => prepareSharePayload(s, "Example Reader", ["Example Reader"])).toThrow(ShareRequestError);
});
test("name is absent by default and only the owner's first name can be opted in", () => {
  const input = { ...base, data: { ...base.data, name: "Reader" } };
  expect(prepareSharePayload(input, "Reader Example", []).data.name).toBeUndefined();
  expect(prepareSharePayload({ ...input, includeName: true }, "Reader Example", []).data.name).toBe("Reader");
  expect(prepareSharePayload({ ...input, includeName: true }, "Another Example", []).data.name).toBeUndefined();
  expect(prepareSharePayload({ ...input, source: "bond", includeName: true }, "Reader Example", []).data.name).toBeUndefined();
});
test("hidden payload attributes and birth coordinates are rejected; chart export has no names or degrees", () => {
  expect(() => prepareSharePayload({ ...base, data: { ...base.data, dateOfBirth: "1991-01-01" } }, null, [])).toThrow(ShareRequestError);
  const planets = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"].map((name, sign) => ({ name, sign }));
  const chart = { ...base, source: "chart", data: { title: "Chart", chart: { lagna: 0, planets }, name: "Reader" }, includeName: true };
  expect(prepareSharePayload(chart, "Reader Example", []).data.chart?.planets).toHaveLength(9);
  expect(prepareSharePayload(chart, "Reader Example", []).data.name).toBeUndefined();
  expect(() => prepareSharePayload({ ...chart, data: { ...chart.data, chart: { lagna: 0, planets: [{ ...planets[0], degrees: 3 }, ...planets.slice(1)] } } }, null, [])).toThrow(ShareRequestError);
});
test("expiration is 365 days, not one calendar year", () => {
  expect(shareExpiresAt("2024-01-01T00:00:00.000Z")).toBe("2024-12-31T00:00:00.000Z");
});
