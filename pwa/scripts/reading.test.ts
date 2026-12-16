import { expect, test } from "bun:test";
import { currentPeriod, readingForDate, type V7View } from "../src/lib/v7";
import { edition, type Consultation } from "../src/lib/consultation";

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
