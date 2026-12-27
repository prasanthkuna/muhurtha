"use client";

import { useState } from "react";
import { StoryForecast, StoryPast, StoryYou } from "@/components/story/story-screens";
import { LocaleProvider, useLocale } from "@/context/locale-context";
import type { StoryView } from "@/lib/story";

function story(te: boolean): StoryView {
  const t = (en: string, tel: string) => (te ? tel : en);
  return {
    version: "story1",
    locale: te ? "te" : "en",
    exact: true,
    dates_exact: true,
    themes: [{ id: "t1", title: t("Steady work", "నిలకడైన పని"), gist: t("You finish what you start.", "మొదలుపెట్టింది పూర్తి చేస్తారు.") }],
    you: {
      portrait: {
        title: t("Quiet at first, reliable after", "మొదట నిశ్శబ్దం, తర్వాత నమ్మకం"),
        paragraphs: [
          t("People often take you for a quiet, serious person at first. Later they find out how much you notice and how reliably you get things done.", "మిమ్మల్ని మొదట చూసినవాళ్లు మీరు కాస్త సీరియస్‌గా ఉంటారనుకుంటారు. దగ్గరైన తర్వాతే మీరు ఎంత గమనిస్తారో, ఎంత నమ్మకంగా పని చేస్తారో వాళ్లకు తెలుస్తుంది."),
          t("You think before you speak, and you would rather finish one thing properly than start three.", "మాట్లాడే ముందు ఆలోచిస్తారు. మూడు పనులు మొదలుపెట్టడం కంటే ఒక పని సరిగా పూర్తి చేయడం మీకు నచ్చుతుంది."),
        ],
      },
      areas: [
        { id: "y1", title: t("How you carry yourself", "మీరు ఎలా కనిపిస్తారు"), text: t("You keep a calm face even when the day is busy.", "రోజు బిజీగా ఉన్నా ముఖం ప్రశాంతంగా ఉంచుతారు.") },
        { id: "y10", title: t("Work", "పని"), text: t("You do your best work when the job is clear and the finish line is real.", "పని స్పష్టంగా ఉండి, ముగింపు కనిపిస్తే మీరు బాగా చేస్తారు.") },
        { id: "y2", title: t("Money and family", "డబ్బు, కుటుంబం"), text: t("You watch what goes out, and you do not like loose ends in the house accounts.", "ఖర్చు ఎక్కడికి పోతుందో చూస్తారు. ఇంటి లెక్కల్లో వదిలేసిన పనులు మీకు నచ్చవు.") },
        { id: "y7", title: t("Closeness", "దగ్గరితనం"), text: t("You take time to trust, then you stay.", "నమ్మడానికి టైమ్ తీసుకుంటారు, నమ్మాక నిలబడతారు.") },
        { id: "y4", title: t("Home", "ఇల్లు"), text: t("A quiet evening at home puts you back together.", "ఇంట్లో ప్రశాంతమైన సాయంత్రం మిమ్మల్ని మళ్లీ కుదుటపరుస్తుంది.") },
      ],
    },
    past: {
      phases: [
        { id: "p2018", years: "2018–2022", title: t("A heavier stretch", "బరువైన దశ"), felt: t("Those years asked more of you at home and at work than people around you saw.", "ఆ ఏళ్లలో ఇంట్లో, పనిలో మీ మీద ఒత్తిడి ఎక్కువగా ఉండేది. బయటివాళ్లకు అది పూర్తిగా కనిపించేది కాదు."), left: t("You came out of it slower to promise, and surer of what you can carry.", "ఆ తర్వాత మాట ఇవ్వడం నెమ్మదించారు. మీరు ఎంత మోయగలరో మీకే స్పష్టంగా తెలిసింది.") },
        { id: "p2010", years: "2010–2017", title: t("Finding your feet", "నిలదొక్కుకున్న ఏళ్లు"), felt: t("You were still working out where you belonged, and small setbacks stayed with you.", "అప్పుడు మీ స్థానం ఎక్కడో ఇంకా వెతుకుతున్నట్టు ఉండేది. చిన్న ఎదురుదెబ్బలు కూడా మనసులో నిలిచేవి."), left: t("That stretch left you more careful, and more willing to learn in private.", "ఆ ఏళ్లు మిమ్మల్ని జాగ్రత్తగా చేశాయి. గుట్టుగా నేర్చుకోవడం అలవాటైంది.") },
      ],
    },
    forecast: {
      now: { title: t("A steadier few months", "కాస్త నిలకడైన నెలలు"), months: t("Dec 2026 – Mar 2027", "డిసెంబర్ 2026 – మార్చి 2027"), text: t("Work is asking for patience, and home wants a clearer routine.", "పనిలో ఓపిక కావాలి. ఇంట్లో కాస్త స్పష్టమైన రొటీన్ కావాలి.") },
      next: { title: t("A busier turn", "బిజీగా మారే మలుపు"), months: t("Apr 2027 – Aug 2027", "ఏప్రిల్ 2027 – ఆగస్టు 2027"), text: t("More people will lean on you, so keep one priority in front.", "ఎక్కువ మంది మీపై ఆధారపడతారు. ఒక ముఖ్యమైన పని ముందు ఉంచుకోండి.") },
      areas: [
        { id: "f10", title: t("Work", "పని"), months: t("Jan 2027 – Jun 2027", "జనవరి 2027 – జూన్ 2027"), text: t("The useful stretch is the first half of the year.", "ఏడాది మొదటి భాగంలో పని ముందుకు నడుస్తుంది."), action: t("Finish one pending job before you take a new one.", "కొత్త పని తీసుకునే ముందు పెండింగ్‌లో ఉన్న ఒక పని పూర్తి చేయండి."), practice: t("On Sunday evening, write the one work task you will close first.", "ఆదివారం సాయంత్రం ముందు మూసేయాల్సిన పని ఒకటి రాసుకోండి.") },
        { id: "f2", title: t("Money", "డబ్బు"), months: t("Feb 2027 – May 2027", "ఫిబ్రవరి 2027 – మే 2027"), text: t("Keep the household numbers simple through the spring.", "వసంతం వరకు ఇంటి లెక్కలు సింపుల్‌గా ఉంచండి."), action: t("Sit once this month and list what must be paid first.", "ఈ నెల ఒకసారి కూర్చుని ముందు కట్టాల్సినవి రాయండి."), practice: t("Every Friday, check one bill before it becomes a worry.", "ప్రతి శుక్రవారం ఒక బిల్లు టెన్షన్ అయ్యే ముందే చూడండి.") },
      ],
    },
    chart: {
      lagna: 5, moon: 5, star: 12, pada: 2,
      planets: ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"].map((name, i) => ({
        name, house: (i % 12) + 1, degree: 4, sign: i, rules: i < 7 ? [i + 1] : [], aspects: [], dignity: "neutral", retro: false,
      })),
    },
  };
}

function StoryFixtureInner() {
  const { previewLocale } = useLocale();
  const [te, setTe] = useState(false);
  const [tab, setTab] = useState<"you" | "past" | "forecast">("you");
  const [pro, setPro] = useState(true);
  const s = story(te);
  const pick = (next: boolean) => { setTe(next); previewLocale(next ? "te" : "en"); };
  return (
    <main className="mx-auto max-w-lg px-4 py-4">
      <div className="mb-3 flex flex-wrap gap-2">
        <button type="button" className="min-h-11 rounded-full border border-line px-3 text-sm" onClick={() => pick(false)}>English</button>
        <button type="button" className="min-h-11 rounded-full border border-line px-3 text-sm" onClick={() => pick(true)}>తెలుగు</button>
        <button type="button" className="min-h-11 rounded-full border border-line px-3 text-sm" onClick={() => setTab("you")}>You</button>
        <button type="button" className="min-h-11 rounded-full border border-line px-3 text-sm" onClick={() => setTab("past")}>Past</button>
        <button type="button" className="min-h-11 rounded-full border border-line px-3 text-sm" onClick={() => setTab("forecast")}>Forecast</button>
        <button type="button" className="min-h-11 rounded-full border border-line px-3 text-sm" onClick={() => setPro((v) => !v)}>{pro ? "Pro on" : "Pro off"}</button>
      </div>
      {tab === "you" ? <StoryYou story={s} /> : tab === "past" ? <StoryPast story={s} /> : <StoryForecast story={s} isPro={pro} />}
    </main>
  );
}

export default function StoryFixture() {
  return (
    <LocaleProvider>
      <StoryFixtureInner />
    </LocaleProvider>
  );
}
