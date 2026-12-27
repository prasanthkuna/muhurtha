import { deepLensCard, deepOf, deepPeriodHorizon, type DeepView } from "../src/lib/deep";
import { expect, test } from "bun:test";
import { currentPeriod, readingForDate, type V7View } from "../src/lib/v7";
import { edition, type Consultation } from "../src/lib/consultation";
import { storyOf, type StoryView } from "../src/lib/story";

const dates = ["2026-12-30","2026-12-31","2027-01-01"];
const day = {
  locale: "te",
  calendar_pro: { locale: "te", days: dates.map(date => ({ date, h: 4 })) },
  today_pro: { locale: "te", areas: [{ h: 4, cards: [2,0,1].map(variant => ({ variant, title: "రోజు", text: String(variant) })) }] },
} as V7View;

test("three consecutive days use distinct variants across a year boundary", () => {
  expect(dates.map(d => readingForDate(day,d)?.text)).toEqual(["0","1","2"]);
  expect(readingForDate(day,"2027-02-01")).toBeNull();
  expect(readingForDate({ ...day, locale: "en" },dates[0])).toBeNull();
});

test("old and partial records keep their own daily reading", () => {
  const legacy = { calendar: { days: dates.map(date => ({ date, house: 4 })) },
    today: { days: [0,1].map(variant => ({ house: 4, variant, text: String(variant) })) } } as V7View;
  expect(dates.map(d => readingForDate(legacy,d)?.text)).toEqual(["0","1","0"]);
  expect(readingForDate({ ...legacy, calendar_pro: day.calendar_pro },dates[0])?.text).toBe("0");
});

test("live periods switch exactly at the exclusive end timestamp", () => {
  const range = { start_iso: dates[0], end_iso: dates[2] };
  const v = { life: { guide: { mds: [{ ...range, ads: [
    { ...range, end_iso: dates[1], title: "Previous" },
    { ...range, start_iso: dates[1], title: "Current" },
  ] }] } } } as V7View;
  expect(currentPeriod(v,Date.parse(dates[1]))?.ad.title).toBe("Current");
  expect(currentPeriod(v,Date.parse(dates[2]))).toBeUndefined();
});

test("incomplete or mismatched editions stay hidden", () => {
  const book = { version: "consultation1", locale: "te", planets: Array(9).fill({}),
    chapters: ["portrait","mind","work","wealth","relationship","patterns","home","closing"].map(id =>
      ({ id, title: "మీ జాతకం", paragraphs: ["ఒకటి","రెండు","మూడు"], basis: ["lagna","star"] })) } as Consultation;
  expect(edition(book,"te")).toBe(book);
  expect(edition(book,"en")).toBeUndefined();
  expect(edition({ ...book, chapters: book.chapters.slice(1) },"te")).toBeUndefined();
});

test("card editions need every verdict field; essays do not", () => {
  const card = (id: string) => ({ id, title: "శీర్షిక", gist: "సారాంశం", strong: "బలం", watch: "జాగ్రత్త", action: "ప్రయత్నం", paragraphs: ["ఒకటి", "రెండు"], basis: ["lagna", "star"] });
  const cards = { version: "consultation2", locale: "te", planets: Array(9).fill({}),
    chapters: ["portrait","mind","work","wealth","relationship","patterns","home","closing"].map(card) } as Consultation;
  expect(edition(cards,"te")).toBe(cards);
  expect(edition({ ...cards, chapters: cards.chapters.map((c, i) => i === 2 ? { ...c, watch: "" } : c) },"te")).toBeUndefined();
  expect(edition({ ...cards, chapters: cards.chapters.map(c => ({ ...c, paragraphs: ["ఒకటి"] })) },"te")).toBeUndefined();
});

test("story screens stay hidden until a complete matching record exists", () => {
  const story = {
    version: "story1", locale: "te", exact: true, dates_exact: true, themes: [],
    you: { portrait: { title: "మీరు", paragraphs: ["ఒకటి"] }, areas: [1,2,3,4].map(i => ({ id: "y"+i, title: "శీర్షిక", text: "పాఠం" })) },
    past: { phases: [{ id: "p1", years: "2018–2020", title: "దశ", felt: "అనిపించింది", left: "మిగిలింది" }] },
    forecast: { now: { title: "ఇప్పుడు", text: "ఇప్పుడు", months: "Jan 2026" }, next: { title: "తర్వాత", text: "తర్వాత", months: "Jun 2026" },
      areas: [1,2].map(i => ({ id: "f"+i, title: "రంగం", months: "Jan – Jun", text: "పాఠం", action: "చేయండి", practice: "రాయండి" })) },
  } as StoryView;
  expect(storyOf(story, "te")).toBe(story);
  expect(storyOf(story, "en")).toBeUndefined();
  expect(storyOf({ ...story, you: { ...story.you, areas: story.you.areas.slice(0, 2) } }, "te")).toBeUndefined();
});

test("the new trial reading shows only for its own language", () => {
  const card = { id: "you_work_1", title: "t", body: ["b"] };
  const deep = { version: "deep1", locale: "te", you: [card], past: [card], future: [card], calendar: [] } as unknown as DeepView;
  expect(deepOf(deep, "te")).toBe(deep);
  expect(deepOf(deep, "en")).toBeUndefined();
  expect(deepOf({ ...deep, past: [] }, "te")).toBeUndefined();
});

test("notification focus finds the matching part of the new trial reading", () => {
  const c = (id: string, category: string, horizon = "", start = "", end = "") => ({ id, category, horizon, start, end, title: "t", body: ["b"] });
  const deep = { version: "deep1", locale: "en", you: [c("a", "self"), c("b", "work")], past: [c("p", "self", "past")],
    future: [c("m", "work", "month", "2027-01-01", "2027-02-01"), c("y", "money", "year", "2027-01-01", "2028-01-01")], calendar: [] } as unknown as DeepView;
  expect(deepLensCard(deep, "career")?.id).toBe("b");
  expect(deepLensCard(deep, "health")).toBeUndefined();
  expect(deepPeriodHorizon(deep, "current")).toBe("month");
  expect(deepPeriodHorizon(deep, "next")).toBe("year");
  expect(deepPeriodHorizon(deep, "2027-06-01")).toBe("year");
  expect(deepPeriodHorizon(deep, "2040-01-01")).toBeUndefined();
});
