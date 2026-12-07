"use client";

import { useState } from "react";
import { ChevronRight } from "@/components/celestial/muh-icon";
import { PageHeader } from "@/components/editorial/page-header";
import { cn } from "@/components/ui/cn";
import { useLocale } from "@/context/locale-context";
import { grahaName, grahaSymbol } from "@/design-system/graha";
import type { V7GuideAd, V7GuideMd, V7GuideSky, V7LifeGuide, V7ProTone } from "@/lib/v7";
import { IconMedallion } from "./icons";
import { useV7Label, v7Tile } from "./why";

type L = "en" | "te" | "hi";
const COPY: Record<"en" | "te", Record<string, string>> = {
  en: {
    eyebrow: "Your life map", title: "Your life, phase by phase",
    how: "How to read this", md: "Mahadasha", ad: "Antardasha", pd: "Pratyantar",
    howText: "A Mahadasha (main phase) is a long stretch of years run by one planet. Inside it, each Antardasha (sub-phase) is run by another planet that adds its own colour for months to a few years.",
    howMore: "The Mahadasha sets the big theme; the Antardasha decides what shows up day to day. Each planet is good at certain things and, for your chart, looks after certain life areas (bhavas).",
    areas: "The twelve life areas (bhavas)", star: "Your birth star {s} is ruled by {p}, so your life began in the {p} Mahadasha.",
    rising: "Rising sign (Lagna): {l} · Moon sign: {m}", now: "Now", nowCard: "Where you are now", left: "about {n} months left in this sub-phase",
    early: "Early years", earlyHint: "Ages {a}–{b} · tap to open", gist: "How this phase runs", goodAt: "What {p} is good at",
    rules: "For your chart it rules", sits: "Where it sits", nature: "For your chart", moon: "With your Moon (birth star)",
    subs: "Sub-phases (Antardasha)", brings: "What {p} brings", relation: "With the main planet", window: "Key window",
    windowText: "Around {d}, Jupiter and Saturn together touch your {a}.", tip: "Tip", suggest: "A gentle suggestion",
    slices: "Smaller slices now (Pratyantar)", walk: "Planets walking over your Moon sign now", ages: "Ages {a}–{b}",
    past: "Past", future: "Ahead", noArea: "No area of its own (a shadow planet).",
    support: "Flows well", mixed: "Mixed", cost: "Takes effort", later: "Later life",
    oneLine: "{p} in one line", job: "Its job in your chart", placed: "How it's placed for you", verdict: "So, this phase for you",
    sky: "Big sky events in this phase", fallsIn: "Falls in: {p} sub-phase", subJob: "Its job in your chart", along: "How it gets along with {p}", subSky: "Sky event in this sub-phase",
  },
  te: {
    eyebrow: "మీ జీవిత పటం", title: "దశల వారీగా మీ జీవితం",
    how: "ఇది ఎలా చదవాలి", md: "మహాదశ", ad: "అంతర్దశ", pd: "ప్రత్యంతర దశ",
    howText: "మహాదశ అంటే ఒక గ్రహం నడిపే పెద్ద కాలం. దాని లోపల ప్రతి అంతర్దశను ఇంకో గ్రహం కొన్ని నెలల నుంచి కొన్నేళ్ల వరకు నడుపుతుంది.",
    howMore: "మహాదశ పెద్ద విషయం చెబుతుంది, అంతర్దశ రోజువారీగా ఏం జరుగుతుందో చెబుతుంది. ప్రతి గ్రహానికి కొన్ని బలాలు ఉంటాయి, మీ జాతకంలో కొన్ని భావాలను చూసుకుంటుంది.",
    areas: "పన్నెండు భావాలు", star: "మీ జన్మ నక్షత్రం {s}, దానికి అధిపతి {p}. అందుకే మీ జీవితం {p} మహాదశతో మొదలైంది.",
    rising: "లగ్నం: {l} · చంద్ర రాశి: {m}", now: "ఇప్పుడు", nowCard: "మీరు ఇప్పుడు ఇక్కడ", left: "ఈ అంతర్దశలో ఇంకా సుమారు {n} నెలలు",
    early: "చిన్ననాటి సంవత్సరాలు", earlyHint: "వయసు {a}–{b} · తెరవడానికి నొక్కండి", gist: "ఈ దశ ఎలా సాగుతుంది", goodAt: "{p} బలం",
    rules: "మీ జాతకంలో చూసుకునేవి", sits: "ఎక్కడ ఉంది", nature: "మీ జాతకానికి", moon: "మీ చంద్రుడితో (జన్మ నక్షత్రం)",
    subs: "అంతర్దశలు", brings: "{p} తెచ్చేది", relation: "మహాదశ గ్రహంతో", window: "ముఖ్యమైన సమయం",
    windowText: "{d} దగ్గర గురు, శని కలిసి మీ {a} వైపు తాకుతారు.", tip: "సూచన", suggest: "చిన్న సూచన",
    slices: "ఇప్పటి చిన్న దశలు (ప్రత్యంతర)", walk: "ఇప్పుడు మీ చంద్ర రాశి మీద గ్రహ సంచారం", ages: "వయసు {a}–{b}",
    past: "గతం", future: "ముందు", noArea: "దీనికి సొంత భావం లేదు (ఛాయా గ్రహం).",
    support: "కలిసొస్తుంది", mixed: "మిశ్రమం", cost: "కష్టం అడుగుతుంది", later: "తర్వాతి జీవితం",
    oneLine: "{p} ఒక్క మాటలో", job: "మీ జాతకంలో దీని పని", placed: "మీకు ఎలా ఉంది", verdict: "మీకు ఈ దశ ఎలా",
    sky: "ఈ దశలో పెద్ద గ్రహ సంచారాలు", fallsIn: "{p} అంతర్దశలో", subJob: "మీ జాతకంలో దీని పని", along: "{p}తో ఎలా కలుస్తుంది", subSky: "ఈ అంతర్దశలో గ్రహ సంచారం",
  },
};
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
const TONE_CLS: Record<V7ProTone, string> = {
  support: "border-emerald-700/30 bg-emerald-50 text-emerald-800",
  mixed: "border-gold-accent/40 bg-gold-wash/40 text-gold-text",
  cost: "border-rose-700/25 bg-rose-50 text-rose-800",
};

function useG(g: V7LifeGuide) {
  useLocale();
  const lang = (g.locale === "te" ? "te" : "en") as "en" | "te";
  const c = (k: string, v: Record<string, string | number> = {}) => fill(COPY[lang][k] ?? COPY.en[k] ?? k, v);
  const pn = (p: string) => (lang === "en" ? p : grahaName(p, lang as L) || p);
  const mon = (iso: string) => new Date(iso).toLocaleDateString(lang === "te" ? "te-IN" : "en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  return { c, pn, mon };
}

function Tone({ t, c }: { t: V7ProTone; c: (k: string) => string }) {
  return <span className={cn("shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold", TONE_CLS[t])}>{c(t)}</span>;
}
function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="py-2">
      <p className="text-[12px] font-semibold text-gold-text">{label}</p>
      <div className="mt-0.5 text-[14px] leading-relaxed text-ink">{children}</div>
    </div>
  );
}
function Chips({ xs }: { xs: string[] }) {
  return <div className="mt-1 flex flex-wrap gap-1.5">{xs.map((x) => <span key={x} className="rounded-full border border-line bg-canvas px-2.5 py-1 text-[13px] text-ink">{x}</span>)}</div>;
}
function SkyList({ xs, c, pn }: { xs: V7GuideSky[]; c: (k: string, v?: Record<string, string | number>) => string; pn: (p: string) => string }) {
  return (
    <ul className="mt-1 space-y-2">
      {xs.map((x) => (
        <li key={`${x.k}-${x.when}`} className="rounded-xl border border-line/70 bg-canvas px-3 py-2" data-testid={`guide-sky-${x.k}`}>
          <p className="text-[12px] font-semibold text-ink-tertiary">{x.when}</p>
          <p className="text-[14px] font-semibold leading-snug text-ink">{x.event}</p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-ink-secondary">{x.meaning}</p>
          {x.falls_in ? <p className="mt-1 text-[12px] font-semibold text-gold-text">{c("fallsIn", { p: pn(x.falls_in) })}</p> : null}
        </li>
      ))}
    </ul>
  );
}
function Placed({ rows }: { rows: { k: string; v: string }[] }) {
  return (
    <dl className="mt-1 divide-y divide-line/70 rounded-xl border border-line/70" data-testid="guide-placed">
      {rows.map((r) => (
        <div key={r.k} className="grid grid-cols-[96px_1fr] gap-3 px-3 py-2">
          <dt className="text-[12px] font-semibold text-ink-tertiary">{r.k}</dt>
          <dd className="text-[13px] leading-relaxed text-ink">{r.v}</dd>
        </div>
      ))}
    </dl>
  );
}
const monthsLeft = (end: string, now: string) => Math.max(0, Math.round((Date.parse(end) - Date.parse(now)) / (30.44 * 86400000)));
const progress = (s: string, e: string, now: string) => Math.min(100, Math.max(0, ((Date.parse(now) - Date.parse(s)) / (Date.parse(e) - Date.parse(s))) * 100));

function AdRow({ a, g, mdPlanet }: { a: V7GuideAd; g: V7LifeGuide; mdPlanet: string }) {
  const { c, pn, mon } = useG(g);
  const cur = a.tense === "current";
  const [open, setOpen] = useState(cur);
  return (
    <li id={cur ? "current-chapter" : undefined} className={cn("rounded-2xl border", cur ? "border-gold-accent bg-gold-wash/25" : "border-line bg-paper", a.tense === "past" ? "opacity-90" : "")} data-testid={`guide-ad-${a.id}`}>
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 px-3 py-3 text-left" aria-expanded={open}>
        <IconMedallion kind="force" id={a.planet} size="md" active={cur} className="mt-0.5" />
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-semibold text-ink-tertiary">
            {cur ? <span className="mr-1.5 rounded-full bg-gold-accent px-1.5 py-0.5 text-[11px] text-paper">{c("now")}</span> : null}
            {mon(a.start_iso)} – {mon(a.end_iso)}
          </span>
          <span className="mt-0.5 block text-[13px] font-semibold text-gold-text"><span aria-hidden className="mr-1">{`${grahaSymbol(a.planet)}\uFE0E`}</span>{pn(a.planet)} {c("ad")}</span>
          {a.title ? <span className="block font-serif text-[17px] leading-snug text-ink">{a.title}</span> : null}
          {!open && a.story ? <span className="mt-0.5 line-clamp-2 block text-[14px] leading-relaxed text-ink-secondary">{a.story}</span> : null}
          {!open && !a.story ? <span className="mt-0.5 block text-[13px] leading-snug text-ink-secondary">{a.job ?? a.relation}</span> : null}
        </span>
        <span className="flex flex-col items-end gap-2">
          <Tone t={a.tone} c={c} />
          <ChevronRight className={cn("h-4 w-4 text-gold-text transition-transform", open ? "rotate-90" : "")} aria-hidden />
        </span>
      </button>
      {open ? (
        <div className="space-y-1 border-t border-line/70 px-4 pb-4 pt-2">
          {a.story ? <p className="pt-1 text-[15px] leading-relaxed text-ink">{a.story}</p> : null}
          {cur && a.suggestion ? (
            <div className="mt-2 rounded-xl border border-gold-accent/40 bg-paper px-3 py-2">
              <p className="text-[12px] font-semibold text-gold-text">{c("suggest")}</p>
              <p className="text-[14px] font-medium leading-relaxed text-ink">{a.suggestion}</p>
            </div>
          ) : null}
          {a.tip && a.tense === "future" ? <Fact label={c("tip")}>{a.tip}</Fact> : null}
          {a.job ? (
            <>
              <Fact label={c("subJob")}>{a.job}</Fact>
              <Fact label={c("along", { p: pn(mdPlanet) })}>{a.along}</Fact>
              {a.sky?.length ? <Fact label={c("subSky")}><SkyList xs={a.sky} c={c} pn={pn} /></Fact> : null}
            </>
          ) : (
            <>
              <Fact label={c("brings", { p: pn(a.planet) })}>{a.good_at}</Fact>
              <Fact label={c("rules")}>{a.rules.length ? <Chips xs={a.rules} /> : c("noArea")}</Fact>
              <Fact label={c("sits")}>{a.sits}</Fact>
              <Fact label={c("nature")}>{a.nature}</Fact>
              <Fact label={c("relation")}>{a.relation}</Fact>
            </>
          )}
          {a.window ? <Fact label={c("window")}>{c("windowText", { d: mon(a.window.month_iso), a: a.window.area })}</Fact> : null}
          {cur && a.slices?.length ? (
            <div className="pt-2">
              <p className="text-[12px] font-semibold text-gold-text">{c("slices")}</p>
              <ol className="mt-2 space-y-2">
                {a.slices.map((s) => (
                  <li key={s.id} className={cn("flex gap-2.5 rounded-xl border px-3 py-2", s.tense === "current" ? "border-gold-accent bg-paper" : "border-line/70", s.tense === "past" ? "opacity-70" : "")} data-testid={`guide-slice-${s.id}`}>
                    <IconMedallion kind="force" id={s.planet} size="xs" active={s.tense === "current"} className="mt-0.5" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-semibold text-ink-tertiary">{mon(s.start_iso)} – {mon(s.end_iso)} · {pn(s.planet)}</span>
                        <Tone t={s.tone} c={c} />
                      </span>
                      {s.title ? <span className="block text-[14px] font-semibold text-ink">{s.title}</span> : null}
                      {s.line ? <span className="block text-[13px] leading-snug text-ink-secondary">{s.line}</span> : null}
                    </span>
                  </li>
                ))}
              </ol>
              <div className="mt-3 rounded-xl border border-line/70 px-3 py-2">
                <p className="text-[12px] font-semibold text-gold-text">{c("walk")}</p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-ink-secondary">{g.walk.jupiter}</p>
                <p className="mt-1 text-[13px] leading-relaxed text-ink-secondary">{g.walk.saturn}</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function MdCard({ m, g }: { m: V7GuideMd; g: V7LifeGuide }) {
  const { c, pn, mon } = useG(g);
  const cur = m.section === "current";
  const [open, setOpen] = useState(cur);
  return (
    <section className={cn("rounded-2xl border", cur ? "border-gold-accent/60 bg-gradient-to-br from-paper via-paper to-gold-wash/40" : "border-line bg-paper")} data-testid={`guide-md-${m.id}`}>
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 px-4 py-4 text-left" aria-expanded={open}>
        <IconMedallion kind="force" id={m.planet} size="lg" active={cur} />
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-semibold text-ink-tertiary">{c("ages", { a: m.age_from, b: m.age_to })} · {mon(m.start_iso)} – {mon(m.end_iso)}</span>
          <span className="mt-0.5 block text-[14px] font-semibold text-gold-text"><span aria-hidden className="mr-1">{`${grahaSymbol(m.planet)}\uFE0E`}</span>{pn(m.planet)} {c("md")}</span>
          {m.title ? <span className="block font-serif text-[21px] leading-tight text-ink">{m.title}</span> : null}
          {!open && (m.verdict || m.gist) ? <span className="mt-1 line-clamp-2 block text-[14px] leading-relaxed text-ink-secondary">{m.verdict || m.gist}</span> : null}
        </span>
        <span className="flex flex-col items-end gap-2">
          <Tone t={m.tone} c={c} />
          <ChevronRight className={cn("h-4 w-4 text-gold-text transition-transform", open ? "rotate-90" : "")} aria-hidden />
        </span>
      </button>
      {open ? (
        <div className="border-t border-line/70 px-4 pb-4 pt-2">
          {m.one_line ? (
            <>
              <Fact label={c("oneLine", { p: pn(m.planet) })}>{m.one_line}</Fact>
              {m.job ? <Fact label={c("job")}>{m.job}</Fact> : null}
              {m.placed?.length ? <Fact label={c("placed")}><Placed rows={m.placed} /></Fact> : null}
              {m.verdict ? (
                <Fact label={c("verdict")}>
                  <span className="text-[15px]">{m.verdict}</span>
                  {m.best_heavy ? <span className="mt-1.5 block text-[13px] leading-relaxed text-ink-secondary" data-testid="guide-best-heavy">{m.best_heavy}</span> : null}
                </Fact>
              ) : null}
              {m.sky?.length ? <Fact label={c("sky")}><SkyList xs={m.sky} c={c} pn={pn} /></Fact> : null}
            </>
          ) : (
            <>
              {m.gist ? <Fact label={c("gist")}><span className="text-[15px]">{m.gist}</span></Fact> : null}
              <Fact label={c("goodAt", { p: pn(m.planet) })}>{m.good_at}</Fact>
              <Fact label={c("rules")}>{m.rules.length ? <Chips xs={m.rules} /> : c("noArea")}</Fact>
              <Fact label={c("sits")}>{m.sits}{m.dignity ? `, ${m.dignity}` : ""}</Fact>
              <Fact label={c("nature")}>{m.nature}</Fact>
              <Fact label={c("moon")}>{m.moon}</Fact>
            </>
          )}
          <p className="pb-2 pt-3 text-[12px] font-semibold text-gold-text">{c("subs")}</p>
          <ol className="space-y-2">{m.ads.map((a) => <AdRow key={a.id} a={a} g={g} mdPlanet={m.planet} />)}</ol>
        </div>
      ) : null}
    </section>
  );
}

/** MUH-16 Life map Vedic Guide: explainer → now → early years (folded) → each Mahadasha with its Antardashas. */
export function LifeGuide({ g }: { g: V7LifeGuide }) {
  const { c, pn, mon } = useG(g);
  const label = useV7Label();
  const [how, setHow] = useState(false);
  const [early, setEarly] = useState(false);
  const curMd = g.mds.find((m) => m.section === "current");
  const curAd = curMd?.ads.find((a) => a.tense === "current");
  const earlyMds = g.mds.filter((m) => m.section === "early");
  const pastMds = g.mds.filter((m) => m.section === "recent");
  const futMds = g.mds.filter((m) => m.section === "next" || m.section === "later");
  return (
    <div className="space-y-5" data-testid="life-loaded" data-life-version="guide">
      <PageHeader eyebrow={c("eyebrow")} title={c("title")} className="mb-0" />
      <section className={v7Tile} data-testid="guide-explainer">
        <p className={label}>{c("how")}</p>
        <p className="mt-2 text-[15px] leading-relaxed text-ink">{c("howText")}</p>
        {g.star ? <p className="mt-2 text-[14px] leading-relaxed text-ink-secondary">{c("star", { s: g.star.name, p: pn(g.star.lord) })}</p> : null}
        <p className="mt-1 text-[13px] text-ink-tertiary">{c("rising", { l: g.lagna, m: g.moon_sign })}</p>
        <button type="button" onClick={() => setHow(!how)} className="mt-2 inline-flex items-center gap-1 text-[13px] font-semibold text-gold-text" aria-expanded={how}>
          {c("areas")}<ChevronRight className={cn("h-3.5 w-3.5 transition-transform", how ? "rotate-90" : "")} aria-hidden />
        </button>
        {how ? (
          <div className="mt-2">
            <p className="text-[14px] leading-relaxed text-ink-secondary">{c("howMore")}</p>
            <ul className="mt-2 grid grid-cols-1 gap-1">
              {g.areas.map((a) => <li key={a.vedic} className="flex justify-between gap-3 border-b border-line/60 py-1 text-[13px]"><span className="text-ink">{a.name}</span><span className="text-ink-tertiary">{a.vedic}</span></li>)}
            </ul>
          </div>
        ) : null}
      </section>
      {curMd && curAd ? (
        <a href="#current-chapter" className="block rounded-2xl border border-gold-accent/40 bg-gradient-to-br from-paper via-paper to-gold-wash/40 px-5 py-5" data-testid="guide-now">
          <div className="flex items-center gap-3">
            <span className="flex -space-x-2"><IconMedallion kind="force" id={curMd.planet} size="md" className="bg-paper" /><IconMedallion kind="force" id={curAd.planet} size="lg" active /></span>
            <div className="min-w-0">
              <p className={label}>{c("nowCard")}</p>
              <p className="text-[13px] font-semibold text-ink-tertiary">{pn(curMd.planet)} {c("md")} › {pn(curAd.planet)} {c("ad")}</p>
            </div>
          </div>
          {curAd.title ? <h2 className="mt-3 font-serif text-[24px] leading-tight text-ink">{curAd.title}</h2> : null}
          <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">{curAd.story}</p>
          <div className="mt-4">
            <div className="h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-gold-accent" style={{ width: `${progress(curAd.start_iso, curAd.end_iso, g.now_iso)}%` }} /></div>
            <p className="mt-1.5 text-[12px] font-semibold text-ink-tertiary">{mon(curAd.start_iso)} – {mon(curAd.end_iso)} · {c("left", { n: monthsLeft(curAd.end_iso, g.now_iso) })}</p>
          </div>
        </a>
      ) : null}
      <div className="space-y-3" data-testid="guide-flow">
        {earlyMds.length ? (
          <section className="rounded-2xl border border-line bg-paper" data-testid="guide-early">
            <button type="button" onClick={() => setEarly(!early)} className="flex w-full items-center gap-3 px-4 py-3 text-left" aria-expanded={early}>
              <span className="flex -space-x-2">{earlyMds.map((m) => <IconMedallion key={m.id} kind="force" id={m.planet} size="sm" className="bg-paper" />)}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-serif text-[18px] text-ink">{c("early")}</span>
                <span className="block text-[12px] font-semibold text-ink-tertiary">{c("earlyHint", { a: earlyMds[0].age_from, b: earlyMds[earlyMds.length - 1].age_to })} · {earlyMds.map((m) => `${pn(m.planet)} ${c("md")}`).join(" · ")}</span>
              </span>
              <ChevronRight className={cn("h-4 w-4 shrink-0 text-gold-text transition-transform", early ? "rotate-90" : "")} aria-hidden />
            </button>
            {early ? <div className="space-y-2 border-t border-line p-2">{earlyMds.map((m) => <MdCard key={m.id} m={m} g={g} />)}</div> : null}
          </section>
        ) : null}
        {pastMds.length ? <p className={`${label} pt-1`}>{c("past")}</p> : null}
        {pastMds.map((m) => <MdCard key={m.id} m={m} g={g} />)}
        {curMd ? <p className={`${label} pt-1`}>{c("now")}</p> : null}
        {curMd ? <MdCard m={curMd} g={g} /> : null}
        {futMds.length ? <p className={`${label} pt-1`}>{c("future")}</p> : null}
        {futMds.map((m) => <MdCard key={m.id} m={m} g={g} />)}
      </div>
    </div>
  );
}
