"use client";

import { useState } from "react";
import { ChevronRight } from "@/components/celestial/muh-icon";
import { PageHeader } from "@/components/editorial/page-header";
import { cn } from "@/components/ui/cn";
import { useLocale } from "@/context/locale-context";
import { grahaName, grahaSymbol } from "@/design-system/graha";
import type { V7GAd, V7GArea, V7GMd, V7GSky, V7Guide4, V7ProTone } from "@/lib/v7";
import { ShareUnit } from "@/components/share/share-unit";
import { PhaseSwitcher } from "./balance";
import { IconMedallion } from "./icons";
import { useV7Label, v7Tile } from "./why";

/** MUH-16 Life map guide4/guide5: timeline → now → your planets (once) → yogas → life areas (guide5) → main phases with sub-phases. All facts come from the shared Vedic engine. */
type L = "en" | "te" | "hi";
const COPY: Record<"en" | "te", Record<string, string>> = {
  en: {
    eyebrow: "Your life map", title: "Your life, stretch by stretch", how: "How to read this",
    howText: "Your life moves in long periods of several years. Each period has a main mood. Inside it, shorter stretches of a few months to a few years add their own flavour. Tap any card to open it.",
    chart: "Rising sign: {l} · Moon sign: {m} · Birth star: {s}", ak: "Planet closest to your heart: {p}",
    timeline: "Your long periods", now: "Now", nowCard: "Where you are now", left: "about {n} months left in this stretch",
    planets: "Your planets", planetsHint: "Tap a planet to see what it does for you", job: "What it does for you", nature: "How it treats you",
    yogas: "Your special strengths", career: "Your work style", md: "period", ad: "stretch", slices: "The next few weeks and months",
    early: "Early years", earlyHint: "Ages {a} · tap to open", past: "Past", future: "Ahead", ages: "Ages {a}",
    opening: "Start", turning: "Turning point", ending: "End", subs: "Shorter stretches", along: "How it fits this period",
    sky: "Big moment", tip: "Try this", suggest: "One thing to do now", support: "Goes well", mixed: "Mixed", cost: "Takes effort", weak: "",
    areas: "Parts of your life", areasHint: "Tap one to see when it gets busy, in a good way or a hard way", inChart: "From birth", earlier: "Show earlier years", later: "Show later years", none: "No big stretch ahead",
    "s.strong": "Strong", "s.mixed": "Mixed", "s.weak": "Needs care", "o.comes easily": "Goes well", "o.mixed": "Mixed", "o.needs work": "Needs care", switches: "Busy now",
  },
  te: {
    eyebrow: "మీ జీవిత పటం", title: "కాలం వారీగా మీ జీవితం", how: "ఇది ఎలా చదవాలి",
    howText: "మీ జీవితం కొన్నేళ్ల పెద్ద కాలాలుగా నడుస్తుంది. ప్రతి కాలానికి ఒక ముఖ్యమైన రంగు ఉంటుంది. దాని లోపల కొన్ని నెలల నుంచి కొన్నేళ్ల చిన్న భాగాలు తమ రుచిని కలుపుతాయి. ఏ కార్డునైనా నొక్కి తెరవండి.",
    chart: "ఉదయ రాశి: {l} · చంద్ర రాశి: {m} · జన్మ నక్షత్రం: {s}", ak: "మనసుకు దగ్గరి గ్రహం: {p}",
    timeline: "మీ పెద్ద కాలాలు", now: "ఇప్పుడు", nowCard: "మీరు ఇప్పుడు ఇక్కడ ఉన్నారు", left: "ఈ భాగంలో ఇంకా సుమారు {n} నెలలు",
    planets: "మీ గ్రహాలు", planetsHint: "మీకు ఏం చేస్తుందో చూడటానికి గ్రహాన్ని నొక్కండి", job: "మీకు ఇది ఏం చేస్తుంది", nature: "మీతో ఇది ఎలా ఉంటుంది",
    yogas: "మీ ప్రత్యేక బలాలు", career: "మీ పని తీరు", md: "కాలం", ad: "భాగం", slices: "రాబోయే కొన్ని వారాలు, నెలలు",
    early: "చిన్ననాటి సంవత్సరాలు", earlyHint: "వయసు {a} · తెరవడానికి నొక్కండి", past: "గతం", future: "ముందు", ages: "వయసు {a}",
    opening: "మొదలు", turning: "మలుపు", ending: "ముగింపు", subs: "చిన్న భాగాలు", along: "ఈ కాలంతో ఎలా కలుస్తుంది",
    sky: "పెద్ద సందర్భం", tip: "ఇలా చేయండి", suggest: "ఇప్పుడు చేయాల్సిన ఒక పని", support: "కలిసొస్తుంది", mixed: "మిశ్రమం", cost: "కష్టం అడుగుతుంది", weak: "",
    areas: "మీ జీవితంలోని భాగాలు", areasHint: "ఏది ఎప్పుడు బాగా లేదా కష్టంగా నడుస్తుందో చూడటానికి నొక్కండి", inChart: "పుట్టుకతో", earlier: "ముందటి సంవత్సరాలు చూపించండి", later: "తర్వాతి సంవత్సరాలు చూపించండి", none: "ముందు పెద్ద కాలం లేదు",
    "s.strong": "బలంగా ఉంది", "s.mixed": "మిశ్రమం", "s.weak": "జాగ్రత్త కావాలి", "o.comes easily": "బాగా కలిసొస్తుంది", "o.mixed": "మిశ్రమం", "o.needs work": "జాగ్రత్త కావాలి", switches: "ఇప్పుడు నడుస్తున్నవి",
  },
};
const SIGN_TE: Record<string, string> = { Aries: "మేషం", Taurus: "వృషభం", Gemini: "మిథునం", Cancer: "కర్కాటకం", Leo: "సింహం", Virgo: "కన్య", Libra: "తుల", Scorpio: "వృశ్చికం", Sagittarius: "ధనుస్సు", Capricorn: "మకరం", Aquarius: "కుంభం", Pisces: "మీనం" };
const NAK_TE: Record<string, string> = { Ashwini: "అశ్విని", Bharani: "భరణి", Krittika: "కృత్తిక", Rohini: "రోహిణి", Mrigashira: "మృగశిర", Ardra: "ఆరుద్ర", Punarvasu: "పునర్వసు", Pushya: "పుష్యమి", Ashlesha: "ఆశ్లేష", Magha: "మఖ", "Purva Phalguni": "పుబ్బ", "Uttara Phalguni": "ఉత్తర", Hasta: "హస్త", Chitra: "చిత్త", Swati: "స్వాతి", Vishakha: "విశాఖ", Anuradha: "అనూరాధ", Jyeshtha: "జ్యేష్ఠ", Mula: "మూల", "Purva Ashadha": "పూర్వాషాఢ", "Uttara Ashadha": "ఉత్తరాషాఢ", Shravana: "శ్రవణం", Dhanishta: "ధనిష్ఠ", Shatabhisha: "శతభిషం", "Purva Bhadrapada": "పూర్వాభాద్ర", "Uttara Bhadrapada": "ఉత్తరాభాద్ర", Revati: "రేవతి" };
const ROW_T: Record<"en" | "te", Record<string, string>> = {
  en: { Comfort: "How at ease it is", Notes: "Worth knowing", "Soul planet": "Closest to your heart" },
  te: { Comfort: "ఎంత హాయిగా ఉంది", Notes: "తెలుసుకోవాల్సింది", "Soul planet": "మనసుకు దగ్గరగా" },
};
const AREA_T: Record<"en" | "te", string[]> = {
  en: ["Self", "Family and savings", "Courage and siblings", "Home and mother", "Children and study", "Daily work and health", "Partner", "Sudden changes", "Luck and teachers", "Career", "Income and friends", "Rest and far places"],
  te: ["మీరు, మీ తీరు", "కుటుంబం, పొదుపు", "ధైర్యం, తోబుట్టువులు", "ఇల్లు, అమ్మ", "పిల్లలు, చదువు", "రోజువారీ పని, ఆరోగ్యం", "భాగస్వామి", "అనుకోని మార్పులు", "అదృష్టం, పెద్దలు", "ఉద్యోగం, పేరు", "ఆదాయం, స్నేహితులు", "విశ్రాంతి, దూర ప్రాంతాలు"],
};
const OUT_TONE = (o: string): V7ProTone => (o === "comes easily" ? "support" : o === "needs work" ? "cost" : "mixed");
const STR_TONE = (s: string): V7ProTone => (s === "strong" ? "support" : s === "weak" ? "cost" : "mixed");
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
const TONE_CLS: Record<V7ProTone, string> = {
  support: "border-emerald-700/30 bg-emerald-50 text-emerald-800",
  mixed: "border-gold-accent/40 bg-gold-wash/40 text-gold-text",
  cost: "border-rose-700/25 bg-rose-50 text-rose-800",
};
const BAR_CLS: Record<V7ProTone, string> = { support: "bg-emerald-600/70", mixed: "bg-gold-accent/70", cost: "bg-rose-600/60" };
type C = (k: string, v?: Record<string, string | number>) => string;

/** Audit P0 #91-#94: past / current / future always from the real clock, never the tense stored at generation time. */
const liveTense = (x: { start_iso: string; end_iso: string }, now = Date.now()) => { const s = Date.parse(x.start_iso), e = Date.parse(x.end_iso); return e <= now ? "past" : s > now ? "future" : "current"; };
const STALE = { en: "This chapter began after your reading was written. It refreshes with your next reading.", te: "మీ రీడింగ్ రాసిన తర్వాత ఈ దశ మొదలైంది. తదుపరి రీడింగ్‌తో ఇది కొత్తగా వస్తుంది.", hi: "यह अध्याय आपकी रीडिंग लिखे जाने के बाद शुरू हुआ। अगली रीडिंग के साथ यह नया हो जाएगा।" } as const;
function useG(g: V7Guide4) {
  useLocale();
  const lang = (g.locale === "te" ? "te" : "en") as "en" | "te";
  const c: C = (k, v = {}) => fill(COPY[lang][k] ?? COPY.en[k] ?? k, v);
  const pn = (p: string) => (lang === "en" ? p : grahaName(p, lang as L) || p);
  // Audit P0 #19/#20: when the birth time is not exact and the sub-chapter is not settled, show years only.
  // Audit P1 #97: dates in the reader's own time zone, not a hardcoded IST.
  const approxDates = (g as { dates_exact?: boolean }).dates_exact === false && (g as { dasha_stable?: boolean | null }).dasha_stable !== true;
  const mon = (iso: string) => new Date(iso).toLocaleDateString(lang === "te" ? "te-IN" : "en-IN", approxDates ? { year: "numeric" } : { month: "short", year: "numeric" });
  const yr = (iso: string) => new Date(iso).getUTCFullYear();
  const at = (h: number) => AREA_T[lang][h - 1] ?? "";
  return { c, pn, mon, yr, at };
}
const sym = (p: string) => `${grahaSymbol(p)}\uFE0E`;
function Tone({ t, c }: { t: V7ProTone; c: C }) {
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
function Sky({ xs, c }: { xs: V7GSky[]; c: C }) {
  if (!xs.length) return null;
  return (
    <Fact label={c("sky")}>
      <ul className="mt-1 space-y-2">
        {xs.map((x) => (
          <li key={`${x.k}-${x.start_iso}`} className="rounded-xl border border-line/70 bg-canvas px-3 py-2" data-testid={`guide-sky-${x.k}`}>
            <p className="text-[12px] font-semibold text-ink-secondary">{x.when}</p>
            <p className="text-[14px] font-semibold leading-snug text-ink">{x.event}</p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-ink-secondary">{x.meaning}</p>
            {x.grade ? <p className="mt-1 text-[12px] leading-relaxed text-gold-text">{x.grade}</p> : null}
          </li>
        ))}
      </ul>
    </Fact>
  );
}
/** Audit B2: progress and months-left use the real clock, never the generation time. */
const nowIso = () => new Date().toISOString();
const monthsLeft = (end: string, now: string) => Math.max(0, Math.round((Date.parse(end) - Date.parse(now)) / (30.44 * 86400000)));
const progress = (s: string, e: string, now: string) => Math.min(100, Math.max(0, ((Date.parse(now) - Date.parse(s)) / (Date.parse(e) - Date.parse(s))) * 100));

function Timeline({ g }: { g: V7Guide4 }) {
  const { c, pn, yr } = useG(g);
  const label = useV7Label();
  const t = g.timeline;
  if (!t.length) return null;
  const s0 = Date.parse(t[0].start_iso), span = Date.parse(t[t.length - 1].end_iso) - s0;
  const nowPct = ((Date.parse(nowIso()) - s0) / span) * 100;
  return (
    <section className={v7Tile} data-testid="guide-timeline">
      <p className={label}>{c("timeline")}</p>
      <div className="relative mt-3">
        <div className="flex h-9 overflow-hidden rounded-xl border border-line/70">
          {t.map((x) => (
            <div key={x.start_iso} title={pn(x.planet)} style={{ width: `${((Date.parse(x.end_iso) - Date.parse(x.start_iso)) / span) * 100}%` }}
              className={cn("flex items-center justify-center border-r border-paper/70 text-[13px] font-semibold text-paper", BAR_CLS[x.tone], x.current ? "ring-2 ring-inset ring-ink/60" : "")}>
              <span aria-hidden>{sym(x.planet)}</span>
            </div>
          ))}
        </div>
        {nowPct > 0 && nowPct < 100 ? <div className="absolute -bottom-1 top-0 w-0.5 bg-ink" style={{ left: `${nowPct}%` }} aria-label={c("now")} /> : null}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] font-semibold text-ink-secondary"><span>{yr(t[0].start_iso)}</span><span>{yr(t[t.length - 1].end_iso)}</span></div>
    </section>
  );
}

function Planets({ g }: { g: V7Guide4 }) {
  const { c, pn } = useG(g);
  const label = useV7Label();
  const [sel, setSel] = useState<string | null>(null);
  const p = g.planets.find((x) => x.planet === sel);
  return (
    <section className={v7Tile} data-testid="guide-planets">
      <p className={label}>{c("planets")}</p>
      <p className="mt-1 text-[13px] text-ink-secondary">{c("planetsHint")}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {g.planets.map((x) => (
          <button key={x.planet} type="button" onClick={() => setSel(sel === x.planet ? null : x.planet)} aria-pressed={sel === x.planet}
            className={cn("flex flex-col items-center gap-0.5 rounded-xl border px-1.5 py-1", sel === x.planet ? "border-gold-accent bg-gold-wash/30" : "border-line/70")} data-testid={`guide-planet-${x.planet}`}>
            <IconMedallion kind="force" id={x.planet} size="sm" active={sel === x.planet} />
            <span className="text-[11px] font-semibold text-ink">{pn(x.planet)}</span>
          </button>
        ))}
      </div>
      {p ? (
        <ShareUnit source="life" title={pn(p.planet)} line={p.gist || p.one_line} planet={p.planet} className="mt-3 border-t border-line/70 pt-2">
        <div data-testid="guide-planet-open">
          <p className="pr-9 font-serif text-[18px] text-ink"><span aria-hidden className="mr-1">{sym(p.planet)}</span>{pn(p.planet)}</p>
          <p className="mt-1 text-[15px] leading-relaxed text-ink">{p.gist || p.one_line}</p>
          {p.sign && p.house ? <Fact label={g.locale === "te" ? "మీ జాతకంలో స్థానం" : g.locale === "hi" ? "कुंडली में स्थान" : "In your chart"}>{g.locale === "te" ? `${SIGN_TE[p.sign] ?? p.sign} · ${p.house}వ ఇల్లు` : `${p.sign} · ${g.locale === "hi" ? "भाव" : "House"} ${p.house}`}</Fact> : null}
          <Fact label={c("job")}>{p.job}</Fact>
          <Fact label={c("nature")}>{p.nature}</Fact>
          {p.rows.map((r) => <Fact key={r.k} label={ROW_T[g.locale === "te" ? "te" : "en"][r.k] ?? r.k}>{r.v}</Fact>)}
        </div>
        </ShareUnit>
      ) : null}
    </section>
  );
}

function Yogas({ g }: { g: V7Guide4 }) {
  const { c } = useG(g);
  const label = useV7Label();
  if (!g.yogas.length && !g.d10) return null;
  return (
    <section className={v7Tile} data-testid="guide-yogas">
      <p className={label}>{c("yogas")}</p>
      <ul className="mt-2 space-y-2">
        {g.yogas.map((y) => (
          <li key={y.key} className="rounded-xl border border-line/70 px-3 py-2">
            <p className="text-[14px] font-semibold text-ink"><span aria-hidden className="mr-1">{y.planets.map(sym).join(" ")}</span>{y.name}</p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-ink-secondary">{y.gloss}</p>
            {y.weak ? <p className="mt-0.5 text-[13px] leading-relaxed text-ink-secondary">{y.weak}</p> : null}
          </li>
        ))}
      </ul>
      {g.d10 ? <Fact label={c("career")}>{g.d10}</Fact> : null}
    </section>
  );
}

function AreaChips({ xs, g }: { xs?: V7GArea[]; g: V7Guide4 }) {
  const { c, at } = useG(g);
  if (!xs?.length) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-1" data-testid="guide-area-chips">
      {xs.map((x) => <span key={x.id} className={cn("rounded-full border px-2 py-0.5 text-[11px] font-semibold", TONE_CLS[OUT_TONE(x.outcome)])} title={c(`o.${x.outcome}`)}>{at(x.h)}</span>)}
    </span>
  );
}

function LifeAreas({ g }: { g: V7Guide4 }) {
  const { c, pn, mon, yr, at } = useG(g);
  const label = useV7Label();
  const xs = g.life_areas ?? [];
  const now = Date.parse(nowIso());
  const curAd = g.mds.flatMap((m) => m.ads).find((a) => liveTense(a) === "current");
  const first = curAd?.areas?.[0]?.id ?? xs[0]?.id;
  const [sel, setSel] = useState<string | undefined>(first);
  const [past, setPast] = useState(false);
  const [more, setMore] = useState(false);
  if (!xs.length) return null;
  const a = xs.find((x) => x.id === sel) ?? xs[0];
  const t = g.timeline, s0 = Date.parse(t[0].start_iso), span = Date.parse(t[t.length - 1].end_iso) - s0;
  const pct = (iso: string) => ((Date.parse(iso) - s0) / span) * 100;
  const done = a.windows.filter((w) => Date.parse(w.end_iso) <= now), ahead = a.windows.filter((w) => Date.parse(w.end_iso) > now);
  const shown = [...(past ? done : []), ...(more ? ahead : ahead.slice(0, 4))];
  return (
    <section className={v7Tile} data-testid="guide-areas">
      <p className={label}>{c("areas")}</p>
      <p className="mt-1 text-[13px] text-ink-secondary">{c("areasHint")}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {xs.map((x) => (
          <button key={x.id} type="button" onClick={() => { setSel(x.id); setPast(false); setMore(false); }} aria-pressed={x.id === a.id} data-testid={`guide-area-${x.id}`}
            className={cn("rounded-full border px-2.5 py-1 text-[12px] font-semibold", x.id === a.id ? "border-gold-accent bg-gold-accent text-paper" : "border-line bg-paper text-ink-secondary")}>
            {at(x.h)}
          </button>
        ))}
      </div>
      <ShareUnit source="life" title={at(a.h)} line={a.promise ?? ""} planet={curAd?.planet} className="mt-4">
      <div className="rounded-xl border border-line/70 bg-canvas px-3 py-3" data-testid="guide-area-detail">
        <div className={cn("flex items-center justify-between gap-2", a.promise ? "pr-9" : "")}>
          <p className="font-serif text-[18px] leading-snug text-ink">{at(a.h)}</p>
          <span className={cn("shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold", TONE_CLS[STR_TONE(a.strength)])}>{c("inChart")}: {c(`s.${a.strength}`)}</span>
        </div>
        {a.promise ? <p className="mt-1 text-[14px] leading-relaxed text-ink-secondary">{a.promise}</p> : null}
        <div className="relative mt-3 h-4 overflow-hidden rounded-full border border-line/70 bg-paper">
          {a.windows.map((w) => <div key={w.start_iso} className={cn("absolute inset-y-0", BAR_CLS[OUT_TONE(w.outcome)])} style={{ left: `${pct(w.start_iso)}%`, width: `${Math.max(0.6, pct(w.end_iso) - pct(w.start_iso))}%` }} />)}
          <div className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: `${pct(nowIso())}%` }} aria-label={c("now")} />
        </div>
        <div className="mt-1 flex justify-between text-[11px] font-semibold text-ink-secondary"><span>{yr(t[0].start_iso)}</span><span>{yr(t[t.length - 1].end_iso)}</span></div>
        {done.length && !past ? <button type="button" onClick={() => setPast(true)} className="mt-2 text-[12px] font-semibold text-gold-text">{c("earlier")} ({done.length})</button> : null}
        <ol className="mt-2 space-y-1.5">
          {shown.map((w) => {
            const cur = Date.parse(w.start_iso) <= now && now < Date.parse(w.end_iso);
            return (
              <li key={w.start_iso} className={cn("flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5", cur ? "border-gold-accent bg-paper" : "border-line/60", liveTense(w) === "past" ? "opacity-70" : "")}>
                <span className="min-w-0 text-[12px] font-semibold text-ink-secondary">
                  {cur ? <span className="mr-1.5 rounded-full bg-gold-accent px-1.5 py-0.5 text-[11px] text-paper">{c("now")}</span> : null}
                  {mon(w.start_iso)} – {mon(w.end_iso)} · {pn(w.md)}{w.ad !== w.md ? ` › ${pn(w.ad)}` : ""}
                </span>
                <Tone t={OUT_TONE(w.outcome)} c={(k) => c(k === OUT_TONE(w.outcome) ? `o.${w.outcome}` : k)} />
              </li>
            );
          })}
        </ol>
        {!ahead.length ? <p className="mt-2 text-[13px] text-ink-secondary">{c("none")}</p> : null}
        {ahead.length > 4 && !more ? <button type="button" onClick={() => setMore(true)} className="mt-2 text-[12px] font-semibold text-gold-text">{c("later")} ({ahead.length - 4})</button> : null}
      </div>
      </ShareUnit>
    </section>
  );
}

function AdRow({ a, g, md }: { a: V7GAd; g: V7Guide4; md: string }) {
  const { c, pn, mon } = useG(g);
  const { locale } = useLocale();
  const cur = liveTense(a) === "current";
  const [open, setOpen] = useState(cur);
  return (
    <li id={cur ? "current-chapter" : undefined} className={cn("rounded-2xl border", cur ? "border-gold-accent bg-gold-wash/25" : "border-line bg-paper", liveTense(a) === "past" ? "opacity-90" : "")} data-testid={`guide-ad-${a.id}`}>
      {cur && a.tense !== "current" ? <p className="px-3 pt-2 text-[11px] text-ink-tertiary" data-testid="guide-stale">{STALE[(locale === "te" || locale === "hi" ? locale : "en") as keyof typeof STALE]}</p> : null}
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 px-3 py-3 text-left" aria-expanded={open}>
        <IconMedallion kind="force" id={a.planet} size="md" active={cur} className="mt-0.5" />
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-semibold text-ink-secondary">
            {cur ? <span className="mr-1.5 rounded-full bg-gold-accent px-1.5 py-0.5 text-[11px] text-paper">{c("now")}</span> : null}
            {mon(a.start_iso)} – {mon(a.end_iso)} · {pn(a.planet)} {c("ad")}
          </span>
          {a.title ? <span className="block font-serif text-[17px] leading-snug text-ink">{a.title}</span> : null}
          <AreaChips xs={a.areas} g={g} />
          {!open && a.story ? <span className="mt-0.5 line-clamp-2 block text-[14px] leading-relaxed text-ink-secondary">{a.story}</span> : null}
        </span>
        <span className="flex flex-col items-end gap-2">
          <Tone t={a.tone} c={c} />
          <ChevronRight className={cn("h-4 w-4 text-gold-text transition-transform", open ? "rotate-90" : "")} aria-hidden />
        </span>
      </button>
      {open ? (
        <ShareUnit source="life" title={a.title || pn(a.planet)} line={a.story ?? ""} planet={a.planet} className="border-t border-line/70">
        <div className="space-y-1 px-4 pb-4 pt-2">
          {a.story ? <p className="pt-1 pr-9 text-[15px] leading-relaxed text-ink">{a.story}</p> : null}
          {cur && a.suggestion ? (
            <div className="mt-2 rounded-xl border border-gold-accent/40 bg-paper px-3 py-2">
              <p className="text-[12px] font-semibold text-gold-text">{c("suggest")}</p>
              <p className="text-[14px] font-medium leading-relaxed text-ink">{a.suggestion}</p>
            </div>
          ) : null}
          {liveTense(a) === "future" && a.tip ? <Fact label={c("tip")}>{a.tip}</Fact> : null}
          <Fact label={c("along", { p: pn(md) })}>{a.along}</Fact>
          <Sky xs={a.sky} c={c} />
          {cur && a.slices.length ? (
            <div className="pt-2">
              <p className="text-[12px] font-semibold text-gold-text">{c("slices")}</p>
              <ol className="mt-2 space-y-2">
                {a.slices.map((s) => (
                  <li key={s.id} className={cn("flex gap-2.5 rounded-xl border px-3 py-2", liveTense(s) === "current" ? "border-gold-accent bg-paper" : "border-line/70", liveTense(s) === "past" ? "opacity-70" : "")} data-testid={`guide-slice-${s.id}`}>
                    <IconMedallion kind="force" id={s.planet} size="xs" active={liveTense(s) === "current"} className="mt-0.5" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-semibold text-ink-secondary">{mon(s.start_iso)} – {mon(s.end_iso)} · {pn(s.planet)}</span>
                        <Tone t={s.tone} c={c} />
                      </span>
                      {s.title ? <span className="block text-[14px] font-semibold text-ink">{s.title}</span> : null}
                      {s.line ? <span className="block text-[13px] leading-snug text-ink-secondary">{s.line}</span> : null}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </div>
        </ShareUnit>
      ) : null}
    </li>
  );
}

function MdCard({ m, g }: { m: V7GMd; g: V7Guide4 }) {
  const { c, pn, mon } = useG(g);
  const cur = liveTense(m) === "current";
  const [open, setOpen] = useState(cur);
  return (
    <section className={cn("rounded-2xl border", cur ? "border-gold-accent/60 bg-gradient-to-br from-paper via-paper to-gold-wash/40" : "border-line bg-paper")} data-testid={`guide-md-${m.id}`}>
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 px-4 py-4 text-left" aria-expanded={open}>
        <IconMedallion kind="force" id={m.planet} size="lg" active={cur} />
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-semibold text-ink-secondary">{c("ages", { a: m.ages })} · {mon(m.start_iso)} – {mon(m.end_iso)}</span>
          <span className="mt-0.5 block text-[14px] font-semibold text-gold-text"><span aria-hidden className="mr-1">{sym(m.planet)}</span>{pn(m.planet)} {c("md")}</span>
          {m.title ? <span className="block font-serif text-[21px] leading-tight text-ink">{m.title}</span> : null}
          <AreaChips xs={m.areas} g={g} />
          {!open && m.gist ? <span className="mt-1 line-clamp-2 block text-[14px] leading-relaxed text-ink-secondary">{m.gist}</span> : null}
        </span>
        <span className="flex flex-col items-end gap-2">
          <Tone t={m.tone} c={c} />
          <ChevronRight className={cn("h-4 w-4 text-gold-text transition-transform", open ? "rotate-90" : "")} aria-hidden />
        </span>
      </button>
      {open ? (
        <ShareUnit source="life" title={m.title || pn(m.planet)} line={m.gist ?? ""} planet={m.planet} className="border-t border-line/70">
        <div className="px-4 pb-4 pt-2">
          {m.gist ? <p className="pt-1 pr-9 text-[15px] leading-relaxed text-ink">{m.gist}</p> : null}
          {m.best_heavy ? <p className="mt-1.5 text-[13px] leading-relaxed text-ink-secondary" data-testid="guide-best-heavy">{m.best_heavy}</p> : null}
          <ol className="mt-2 space-y-1">
            {m.beats.filter((b) => b.text).map((b) => (
              <li key={b.k} className="border-l-2 border-gold-accent/50 py-1 pl-3">
                <p className="text-[12px] font-semibold text-gold-text">{c(b.k)} · {b.when}</p>
                <p className="text-[14px] leading-relaxed text-ink">{b.text}</p>
              </li>
            ))}
          </ol>
          <p className="pb-2 pt-3 text-[12px] font-semibold text-gold-text">{c("subs")}</p>
          <ol className="space-y-2">{m.ads.map((a) => <AdRow key={a.id} a={a} g={g} md={m.planet} />)}</ol>
        </div>
        </ShareUnit>
      ) : null}
    </section>
  );
}

export function LifeGuide({ g }: { g: V7Guide4 }) {
  const { c, pn, mon } = useG(g);
  const label = useV7Label();
  const [early, setEarly] = useState(false);
  const hasPhases = !!g.phases?.length;
  const [full, setFull] = useState(!hasPhases);
  const fullLabel = g.locale === "te" ? "పూర్తి కాలక్రమం" : g.locale === "hi" ? "पूरी समयरेखा" : "Your full timeline";
  const curMd = g.mds.find((m) => liveTense(m) === "current");
  const curAd = curMd?.ads.find((a) => liveTense(a) === "current");
  const earlyMds = g.mds.filter((m) => m.section === "early");
  const pastMds = g.mds.filter((m) => m.section === "recent");
  const futMds = g.mds.filter((m) => m.section === "next" || m.section === "later");
  return (
    <div className={cn("space-y-5", g.locale === "te" ? "[&_p]:leading-[1.75] [&_li]:leading-[1.7] [&_span]:leading-[1.65]" : "")} lang={g.locale === "te" ? "te" : undefined} data-testid="life-loaded" data-life-version={g.version}>
      <PageHeader eyebrow={c("eyebrow")} title={c("title")} className="mb-0" />
      <PhaseSwitcher g={g} />
      <section className={v7Tile} data-testid="guide-explainer">
        <p className={label}>{c("how")}</p>
        <p className="mt-2 text-[15px] leading-relaxed text-ink">{c("howText")}</p>
        <p className="mt-2 text-[13px] text-ink-secondary">{!g.lagna ? (g.locale === "te" ? "చంద్రుని ఆధారంగా చదివినది, జన్మ సమయం లేనందున ఉదయ రాశి లెక్కించలేదు" : g.locale === "hi" ? "चंद्र-आधारित पढ़ाई, लग्न की गणना नहीं हुई" : "Moon-based reading, ascendant not calculated") : g.locale === "te" ? c("chart", { l: SIGN_TE[g.lagna] ?? g.lagna, m: SIGN_TE[g.moon_sign] ?? g.moon_sign, s: NAK_TE[g.star] ?? g.star }) : c("chart", { l: g.lagna, m: g.moon_sign, s: g.star })}</p>
        {g.atmakaraka ? <p className="mt-0.5 text-[13px] text-ink-secondary">{c("ak", { p: pn(g.atmakaraka) })}</p> : null}
      </section>
      {curMd && curAd && !hasPhases ? (
        <ShareUnit source="life" title={curAd.title || c("nowCard")} line={curAd.story || curAd.title || ""} planet={curAd.planet}>
        <a href="#current-chapter" className="block rounded-2xl border border-gold-accent/40 bg-gradient-to-br from-paper via-paper to-gold-wash/40 px-5 py-5" data-testid="guide-now">
          <div className="flex items-center gap-3">
            <span className="flex -space-x-2"><IconMedallion kind="force" id={curMd.planet} size="md" className="bg-paper" /><IconMedallion kind="force" id={curAd.planet} size="lg" active /></span>
            <div className="min-w-0">
              <p className={label}>{c("nowCard")}</p>
              <p className="text-[13px] font-semibold text-ink-secondary">{pn(curMd.planet)} {c("md")} › {pn(curAd.planet)} {c("ad")}</p>
            </div>
          </div>
          {curAd.title ? <h2 className="mt-3 pr-8 font-serif text-[24px] leading-tight text-ink">{curAd.title}</h2> : null}
          <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">{curAd.story}</p>
          <div className="mt-4">
            <div className="h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-gold-accent" style={{ width: `${progress(curAd.start_iso, curAd.end_iso, nowIso())}%` }} /></div>
            <p className="mt-1.5 text-[12px] font-semibold text-ink-secondary">{mon(curAd.start_iso)} – {mon(curAd.end_iso)} · {c("left", { n: monthsLeft(curAd.end_iso, nowIso()) })}</p>
          </div>
        </a>
        </ShareUnit>
      ) : null}
      <Planets g={g} />
      <Yogas g={g} />
      <LifeAreas g={g} />
      {hasPhases ? (
        <button type="button" onClick={() => setFull(!full)} aria-expanded={full} className="flex w-full items-center justify-between rounded-2xl border border-line bg-paper px-4 py-3 text-left" data-testid="guide-full-toggle">
          <span className="font-serif text-[18px] text-ink">{fullLabel}</span>
          <ChevronRight className={cn("h-4 w-4 shrink-0 text-gold-text transition-transform", full ? "rotate-90" : "")} aria-hidden />
        </button>
      ) : null}
      {full ? <Timeline g={g} /> : null}
      {full ? <div className="space-y-3" data-testid="guide-flow">
        {earlyMds.length ? (
          <section className="rounded-2xl border border-line bg-paper" data-testid="guide-early">
            <button type="button" onClick={() => setEarly(!early)} className="flex w-full items-center gap-3 px-4 py-3 text-left" aria-expanded={early}>
              <span className="flex -space-x-1">{earlyMds.map((m) => <IconMedallion key={m.id} kind="force" id={m.planet} size="sm" className="bg-paper" />)}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-serif text-[18px] text-ink">{c("early")}</span>
                <span className="block text-[12px] font-semibold text-ink-secondary">{c("earlyHint", { a: `${earlyMds[0].ages.split("–")[0]}–${earlyMds[earlyMds.length - 1].ages.split("–")[1] ?? ""}` })}</span>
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
      </div> : null}
    </div>
  );
}
export const isGuide4 = (g: unknown): g is V7Guide4 => !!g && typeof g === "object" && ["guide4", "guide5"].includes(String((g as { version?: string }).version)) && Array.isArray((g as V7Guide4).mds) && (g as V7Guide4).mds.length > 0;
