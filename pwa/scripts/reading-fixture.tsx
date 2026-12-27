// Standalone browser fixture. Uses synthetic chart positions and no app account.
// Cards (consultation2) by default; `?essay=1` renders the older essay edition (consultation1).
"use client";
import { useEffect, useState } from "react";
import { ReadingBook } from "@/components/v7/reading-book";
import { LocaleProvider } from "@/context/locale-context";
import type { Consultation } from "@/lib/consultation";

const IDS = ["portrait", "mind", "work", "wealth", "relationship", "home", "patterns", "closing"];

export default function ReadingFixture() {
  const [te, setTe] = useState(false);
  const [essay, setEssay] = useState(false);
  useEffect(() => setEssay(new URLSearchParams(location.search).has("essay")), []);
  const t = (en: string, tel: string) => te ? tel : en;
  const planets = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"].map((name, i) => ({
    name, house: i + 1, degree: 1.5, sign: i + 1, rules: i < 7 ? [i + 1] : [], aspects: i < 7 ? [(i + 6) % 12 + 1] : [],
    dignity: i === 4 ? "exalted" : null, retro: i === 6,
  }));
  const book: Consultation = {
    version: essay ? "consultation1" : "consultation2", locale: te ? "te" : "en", lagna: 1, moon: 3, star: 7, pada: 1,
    planets,
    chapters: IDS.map((id, i) => ({
      id, title: t("How you reach a difficult decision", "మీ నిర్ణయాల వెనుక ఉన్న ఆలోచన") + " " + (i + 1),
      paragraphs: Array(3).fill(t(
        "You may find the proposal appealing and still want to know who will take responsibility for putting it into practice.",
        "మీకు ఒక ప్రతిపాదన నచ్చినా, దాన్ని అమలు చేసే బాధ్యత ఎవరిదో తెలుసుకున్నాకే మీరు నిర్ణయం తీసుకోవాలనుకోవచ్చు.")),
      basis: ["lagna", "p:Moon"],
      ...(essay ? {} : {
        gist: t("You decide slowly, and you are usually right to.", "మీరు నెమ్మదిగా నిర్ణయిస్తారు, చాలాసార్లు అదే సరైనది."),
        strong: t("Weighing a choice from every side before you commit.", "కట్టుబడే ముందు అన్ని వైపుల నుంచీ ఆలోచించడం."),
        watch: t("Waiting so long that the best moment passes.", "ఎక్కువ ఆలస్యం చేసి మంచి సమయం చేజారడం."),
        action: t("Set a date for each big decision and keep to it.", "ప్రతి పెద్ద నిర్ణయానికి ఒక తేదీ పెట్టి దానికి కట్టుబడండి."),
        chips: [
          { id: "h10", label: t("10th house, work", "10వ భావం, పని"), houses: [10], planets: [] },
          { id: "p:Saturn", label: t("Saturn", "శని"), houses: [], planets: ["Saturn"] },
        ],
      }),
    })),
    yogas: essay ? undefined : [
      { key: "gajakesari", name: t("Gajakesari", "గజకేసరి"), planets: ["Jupiter", "Moon"], houses: [5, 2],
        meaning: t("Steady good judgement and a good name.", "స్థిరమైన మంచి విచక్షణ, మంచి పేరు."),
        rule: t("Jupiter is in a corner house from the Moon.", "గురువు చంద్రుని నుంచి కేంద్రంలో ఉన్నాడు."),
        limit: t("It helps most when Jupiter is not under strain.", "గురువు ఒత్తిడిలో లేనప్పుడు ఎక్కువ సహాయపడుతుంది.") },
    ],
  };
  return <LocaleProvider>
    <main className="mx-auto max-w-lg px-5">
      <button type="button" onClick={() => setTe(true)}>తెలుగు</button>
      <ReadingBook book={book} period={{ md: "Jupiter", ad: "Saturn" }} />
    </main>
  </LocaleProvider>;
}
