"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { grahaName } from "@/design-system/graha";
import { NAK_TE, SIGN_TE, type Consultation } from "@/lib/consultation";

const labels = (names: Record<string, string>, te: boolean) => te ? Object.values(names) : Object.keys(names);

function ChartTable({ book }: { book: Consultation }) {
  const te = book.locale === "te";
  const signs = labels(SIGN_TE, te);
  const planet = (p: string) => te ? grahaName(p, "te") : p;
  const occupants = (h: number, field: "house" | "aspects") =>
    book.planets.filter(p => field === "house" ? p.house === h : p.aspects.includes(h)).map(p => field === "house" && p.degree != null ? planet(p.name) + " " + p.degree.toFixed(2) + "°" : planet(p.name)).join(", ") || "—";
  return (
    <details className="reading-facts">
      <summary>{te ? "పన్నెండు భావాలు, గ్రహస్థితులు" : "The twelve houses and their rulers"}</summary>
      <p>{te ? "లాహిరి అయనాంశం · రాశికి ఒక భావం · రాహుకేతువుల దృష్టులు లెక్కించలేదు" : "Lahiri sidereal · Whole signs · Nodal aspects excluded"}</p>
      <ol>
        {Array.from({ length: 12 }, (_, i) => {
          const h = i + 1;
          const lord = book.planets.find(p => p.rules.includes(h));
          return (
            <li key={h}>
              <h3>{h} · {signs[(book.lagna + i) % 12]}</h3>
              <dl>
                <dt>{te ? "గ్రహాలు" : "Occupants"}</dt><dd>{occupants(h, "house")}</dd>
                <dt>{te ? "అధిపతి" : "Ruler"}</dt>
                <dd>{lord ? (te ? `${planet(lord.name)} · ${lord.house}వ భావం` : `${planet(lord.name)} in house ${lord.house}`) : "—"}</dd>
                <dt>{te ? "దృష్టులు" : "Aspected by"}</dt><dd>{occupants(h, "aspects")}</dd>
              </dl>
            </li>
          );
        })}
      </ol>
    </details>
  );
}

export function ReadingBook({ book, readerKey }: { book: Consultation; readerKey: string }) {
  const storageKey = "reading-progress:" + readerKey + ":" + book.locale;
  const [resume, setResume] = useState("");
  useEffect(() => {
    try { setResume(sessionStorage.getItem(storageKey) ?? ""); } catch { /* optional */ }
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(entries => {
      const current = entries.find(e => e.isIntersecting);
      if (!current) return;
      try { sessionStorage.setItem(storageKey, current.target.id); } catch { /* private mode */ }
    }, { rootMargin: "-20% 0px -50% 0px" });
    document.querySelectorAll(".reading-chapter").forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [storageKey]);
  const continueAt = book.chapters.find(ch => "part-" + ch.id === resume && ch.id !== "portrait");
  function jump(id: string) {
    const target = document.getElementById(id);
    if (id === "houses") target?.querySelector("details")?.setAttribute("open", "");
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "start" });
    setResume("");
  }
  const te = book.locale === "te";
  const sign = labels(SIGN_TE, te);
  const star = labels(NAK_TE, te)[book.star];
  return (
    <article className="reading-book" data-testid="decode-loaded" data-decode-version={book.version} lang={book.locale} id="reading">
      <header>
        <p className="reading-kicker">{te ? "మీ జన్మ జాతకం" : "Your birth chart"}</p>
        <p className="reading-signature">
          {te ? `లగ్నం ${sign[book.lagna]} · జన్మరాశి ${sign[book.moon]} · ${star}, ${book.pada}వ పాదం`
              : `${sign[book.lagna]} rising · ${sign[book.moon]} Moon · ${star}, pada ${book.pada}`}
        </p>
        {continueAt ? <button type="button" className="reading-link text-left" onClick={() => jump(resume)}>
          {te ? "చదవడం కొనసాగించండి" : "Continue reading"} · {continueAt.title}
        </button> : null}
      </header>
      <nav aria-label={te ? "అధ్యాయాలు" : "Chapters"}>
        <label className="sr-only" htmlFor="jump">{te ? "అధ్యాయాలు" : "Contents"}</label>
        <select id="jump" defaultValue="" onChange={event => {
          jump(event.currentTarget.value);
          event.currentTarget.value = "";
        }}>
          <option value="" disabled>{te ? "అధ్యాయం ఎంచుకోండి" : "Jump to a chapter"}</option>
          {book.chapters.map((ch,i) => <option key={ch.id} value={"part-" + ch.id}>{i + 1}. {ch.title}</option>)}
        </select>
        <button type="button" className="min-h-11 font-semibold text-gold-text" onClick={() => jump("houses")}>
          {te ? "గ్రహస్థితులు" : "Chart"}
        </button>
      </nav>
      {book.chapters.map((ch, i) => (
        <section className="reading-chapter" key={ch.id} tabIndex={-1} id={"part-" + ch.id}>
          {i === 0 ? <h1>{ch.title}</h1> : <>
            <span className="reading-index" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
            <h2>{ch.title}</h2>
          </>}
          {ch.paragraphs.map((para,j) => <p key={j}>{para}</p>)}
          <Link className="reading-link" href={"/ask?screen=decode&chapter=" + encodeURIComponent(ch.id)}>
            {te ? "ఈ విషయం గురించి అడగండి" : "Ask about this chapter"} <span aria-hidden>↗</span>
          </Link>
        </section>
      ))}
      <div id="houses" tabIndex={-1}><ChartTable book={book} /></div>
      <footer>
        <Link href="/life">{te ? "ప్రస్తుత దశ" : "Your current period"} →</Link>
        <Link href="/bond">{te ? "బంధాలు" : "Relationships"} →</Link>
      </footer>
    </article>
  );
}
