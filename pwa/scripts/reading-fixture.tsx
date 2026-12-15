// Standalone browser fixture. Uses synthetic chart positions and no app account.
"use client";
import { useState } from "react";
import { ReadingBook } from "@/components/v7/reading-book";
import type { Consultation } from "@/lib/consultation";

export default function ReadingFixture() {
const [te, setTe] = useState(false);
const book: Consultation = {
  version: "consultation1", locale: te ? "te" : "en", lagna: 1, moon: 3, star: 7, pada: 1,
  planets: ["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn","Rahu","Ketu"].map((name,i) => ({
    name, house: i + 1, degree: 1.5, sign: i + 1, rules: i < 7 ? [i + 1] : [], aspects: i < 7 ? [(i+6)%12+1] : [],
  })),
  chapters: ["portrait","mind","work","wealth","relationship","home","patterns","closing"].map((id,i) => ({
    id, title: (te ? "మీ నిర్ణయాల వెనుక ఉన్న ఆలోచన" : "How you reach a difficult decision") + " " + (i + 1),
    paragraphs: Array(3).fill(te
      ? "మీకు ఒక ప్రతిపాదన నచ్చినా, దాన్ని అమలు చేసే బాధ్యత ఎవరిదో తెలుసుకున్నాకే మీరు నిర్ణయం తీసుకోవాలనుకోవచ్చు."
      : "You may find the proposal appealing and still want to know who will take responsibility for putting it into practice."),
    basis: ["lagna", "p:moon"],
  })),
};
return <main className="mx-auto max-w-lg px-5">
  <button type="button" onClick={() => setTe(true)}>తెలుగు</button>
  <ReadingBook book={book} readerKey="fixture" />
</main>;
}
