"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale } from "@/context/locale-context";
import { cn } from "@/components/ui/cn";
import type { V7LifePro, V7ProTone } from "@/lib/v7";
import { WhyChip, WhyProvider } from "./why";

/** MUH-16 Life map Pro (t163u): rule-driven timeline, no icons, no input from the user. Everything is tap-to-open. */
const COPY = {
  en: {
    eyebrow: "Your life map", title: "Your life, as your chart tells it", reading: "Reading your timeline",
    behind: "Turning points behind you", here: "You are here", ahead: "Turning points ahead", arc: "Your life arc", tracks: "Life tracks",
    left: "{n} months left in this phase", now: "Now", tip: "Try this", more: "Tap to read more", less: "Show less",
    support: "Flows with you", cost: "Asks more effort", mixed: "Mixed", slicesHint: "Tap a slice to see that stretch", nowTick: "now",
    tracksHint: "Bright stretches are when your timing lines up for that part of life.", steady: "Steady for now",
  },
  te: {
    eyebrow: "మీ జీవిత పటం", title: "మీ జాతకం చెప్పే మీ జీవితం", reading: "మీ జీవిత గీత చదువుతున్నాం",
    behind: "దాటి వచ్చిన మలుపులు", here: "మీరు ఇక్కడ ఉన్నారు", ahead: "రాబోయే మలుపులు", arc: "మీ జీవిత గీత", tracks: "జీవితంలో ఒక్కో వైపు",
    left: "ఈ సమయం ఇంకా {n} నెలలు", now: "ఇప్పుడు", tip: "ఇలా చేయండి", more: "ఇంకా చదవండి", less: "తక్కువ చూపించండి",
    support: "తోడుగా ఉండే సమయం", cost: "కష్టం అడిగే సమయం", mixed: "రెండూ కలిసిన సమయం", slicesHint: "ఏ ముక్క అయినా నొక్కి చూడండి", nowTick: "ఇప్పుడు",
    tracksHint: "వెలిగే చోట్లు మీ టైమ్ ఆ వైపు కలిసొచ్చే రోజులు.", steady: "ప్రస్తుతానికి నిలకడగా ఉంది",
  },
  hi: {
    eyebrow: "आपका जीवन नक्शा", title: "आपकी कुंडली के हिसाब से आपकी ज़िंदगी", reading: "आपकी समय-रेखा पढ़ी जा रही है",
    behind: "पीछे छूटे मोड़", here: "आप यहाँ हैं", ahead: "आगे के मोड़", arc: "आपकी जीवन रेखा", tracks: "ज़िंदगी के हिस्से",
    left: "इस दौर के {n} महीने बाकी", now: "अभी", tip: "यह करें", more: "और पढ़ें", less: "कम दिखाएँ",
    support: "साथ चलने वाला समय", cost: "मेहनत माँगने वाला समय", mixed: "मिला-जुला", slicesHint: "किसी हिस्से को छूकर देखें", nowTick: "अभी",
    tracksHint: "चमकते हिस्से वो समय हैं जब आपका समय उस ओर साथ देता है।", steady: "अभी स्थिर",
  },
} as const;
type K = keyof typeof COPY.en;

const TONE_BG: Record<V7ProTone, string> = { support: "bg-success-ink/70", cost: "bg-warning-ink/70", mixed: "bg-gold-accent/70" };
const TONE_SOFT: Record<V7ProTone, string> = { support: "bg-success-wash", cost: "bg-warning-wash", mixed: "bg-gold-wash/60" };
const TRACK_HEX: Record<string, string> = { career: "#B07D2B", money: "#2F7D5B", love: "#B8577A", family: "#4E6FA8", health: "#6D8F4E", partner: "#B8577A", home: "#4E6FA8", children: "#4E6FA8", move: "#7A6AA8" };
const ms = (iso?: string) => (iso ? Date.parse(iso) : 0);
const ist = (iso: string) => new Date(ms(iso) + 5.5 * 3600000);
const yearOf = (iso: string) => ist(iso).getUTCFullYear();
const loc = (l: string) => (l === "te" ? "te-IN" : l === "hi" ? "hi-IN" : "en-IN");
const monYr = (iso: string, l: string) => new Date(iso).toLocaleDateString(loc(l), { month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const yrSpan = (a: string, b: string) => { const x = yearOf(a), y = yearOf(b); return x === y ? `${x}` : `${x}–${String(y).slice(2)}`; };

function Reveal({ i, children, className }: { i: number; children: React.ReactNode; className?: string }) {
  return <div className={cn("ngl-fade", className)} style={{ animationDelay: `${Math.min(i, 10) * 70}ms` }}>{children}</div>;
}

function Intro({ c }: { c: (k: K) => string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4" data-testid="pro-intro">
      <svg width="120" height="120" viewBox="0 0 120 120" aria-hidden>
        <circle cx="60" cy="60" r="50" fill="none" stroke="currentColor" className="text-line" strokeWidth="2" />
        <path d="M60 10 A50 50 0 1 1 59.9 10" fill="none" stroke="currentColor" className="ngl-drishti text-gold-accent" strokeWidth="3" pathLength={1} strokeLinecap="round" />
        <circle cx="60" cy="60" r="5" className="ngl-pulse fill-gold-accent" />
      </svg>
      <p className="text-[15px] font-medium text-ink-secondary">{c("reading")}</p>
    </div>
  );
}

function AreaDot({ area, name }: { area: string; name: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2 py-0.5 text-[12px] font-semibold text-ink-secondary">
      <span className="h-2 w-2 rounded-full" style={{ background: TRACK_HEX[area] ?? "#999" }} />{name}
    </span>
  );
}

function TurnCard({ t, locale, c, i }: { t: V7LifePro["turning_points"][number]; locale: string; c: (k: K) => string; i: number }) {
  const past = t.kind === "past";
  return (
    <Reveal i={i}>
      <article className="relative overflow-hidden rounded-2xl border border-line bg-paper px-4 py-4" data-testid={`pro-tp-${t.id}`}>
        <span className="absolute inset-y-0 left-0 w-1" style={{ background: TRACK_HEX[t.area] ?? "#999" }} aria-hidden />
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-serif text-[28px] leading-none text-ink">{past ? yearOf(t.peak_iso) : monYr(t.from_iso, locale)}</p>
            <div className="mt-2"><AreaDot area={t.area} name={t.area_name} /></div>
          </div>
          <WhyChip why={t.why} />
        </div>
        <h3 className="mt-3 text-[17px] font-semibold leading-snug text-ink">{t.title}</h3>
        <p className="mt-1 text-[15px] leading-relaxed text-ink-secondary">{t.text}</p>
        {!past && t.tip ? (
          <p className="mt-3 rounded-xl bg-gold-wash/50 px-3 py-2 text-[14px] font-medium leading-snug text-ink"><span className="mr-1 font-semibold text-gold-text">{c("tip")}:</span>{t.tip}</p>
        ) : null}
      </article>
    </Reveal>
  );
}

function NowCard({ p, locale, c }: { p: V7LifePro; locale: string; c: (k: K) => string }) {
  const nowIdx = Math.max(0, p.slices.findIndex((s) => s.tense === "current"));
  const [sel, setSel] = useState(nowIdx);
  const n = p.now;
  if (!n) return null;
  const a = ms(n.start_iso), b = ms(n.end_iso), t = Date.now();
  const pct = Math.min(100, Math.max(0, ((t - a) / Math.max(1, b - a)) * 100));
  const left = Math.max(0, Math.round((b - t) / (30.44 * 86400000)));
  const s = p.slices[sel];
  const total = p.slices.reduce((x, y) => x + (ms(y.end_iso) - ms(y.start_iso)), 0) || 1;
  return (
    <section className="rounded-3xl border border-gold-accent/50 bg-gradient-to-br from-paper via-paper to-gold-wash/40 px-5 py-5" data-testid="pro-now">
      <div className="flex items-center gap-2">
        <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold-accent/60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-gold-accent" /></span>
        <p className="text-[13px] font-semibold text-gold-text">{c("here")} · {monYr(n.start_iso, locale)} – {monYr(n.end_iso, locale)}</p>
      </div>
      <h2 className="mt-2 font-serif text-[26px] leading-tight text-ink">{n.title}</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">{n.text}</p>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-gold-accent" style={{ width: `${pct}%` }} /></div>
      <p className="mt-1.5 text-[12px] font-semibold text-ink-tertiary">{c("left").replace("{n}", String(left))}</p>
      {p.slices.length ? (
        <div className="mt-5">
          <p className="text-[12px] font-semibold text-ink-tertiary">{c("slicesHint")}</p>
          <div className="mt-2 flex h-9 gap-[3px]" role="tablist" data-testid="pro-slices">
            {p.slices.map((x, i) => {
              const w = ((ms(x.end_iso) - ms(x.start_iso)) / total) * 100;
              return (
                <button key={x.id} type="button" role="tab" aria-selected={i === sel} onClick={() => setSel(i)} style={{ width: `${w}%` }}
                  className={cn("relative min-w-[14px] rounded-md transition-all", TONE_BG[x.tone], x.tense === "past" ? "opacity-40" : "", i === sel ? "ring-2 ring-ink ring-offset-2 ring-offset-paper" : "")}
                  data-testid={`pro-slice-${x.id}`}>
                  {x.tense === "current" ? <span className="absolute -top-2 left-1/2 h-2 w-0.5 -translate-x-1/2 bg-ink" aria-hidden /> : null}
                  <span className="sr-only">{x.title}</span>
                </button>
              );
            })}
          </div>
          {s ? (
            <div key={s.id} className="ngl-fade mt-3 rounded-2xl border border-line bg-paper px-4 py-3" data-testid="pro-slice-open">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-semibold text-ink-tertiary">{s.tense === "current" ? `${c("now")} · ` : ""}{monYr(s.start_iso, locale)} – {monYr(s.end_iso, locale)}</p>
                <WhyChip why={s.why} />
              </div>
              <p className="mt-1 text-[16px] font-semibold text-ink">{s.title}</p>
              <p className="mt-1 text-[15px] leading-relaxed text-ink-secondary">{s.text}</p>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function PhaseRow({ ph, locale, c, last }: { ph: V7LifePro["phases"][number]; locale: string; c: (k: K) => string; last: boolean }) {
  const cur = ph.tense === "current";
  const [open, setOpen] = useState(cur);
  return (
    <li className="relative flex gap-3" id={cur ? "current-chapter" : undefined} data-testid={`pro-phase-${ph.id}`}>
      <div className="flex w-12 shrink-0 flex-col items-end pt-3">
        <span className={cn("text-[12px] font-semibold tabular-nums", cur ? "text-gold-text" : "text-ink-tertiary")}>{yearOf(ph.start_iso)}</span>
      </div>
      <div className="relative flex w-3 shrink-0 justify-center">
        <span className={cn("absolute inset-y-0 w-1.5 rounded-full", TONE_BG[ph.tone], ph.tense === "past" ? "opacity-50" : "", last ? "bottom-3" : "")} aria-hidden />
        {cur ? <span className="absolute top-4 h-4 w-4 rounded-full border-[3px] border-paper bg-ink shadow" aria-hidden /> : null}
      </div>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        className={cn("mb-3 min-w-0 flex-1 rounded-2xl border px-4 py-3 text-left transition-colors", cur ? "border-gold-accent bg-gold-wash/30" : "border-line bg-paper")}>
        <p className="text-[12px] font-semibold text-ink-tertiary">{cur ? <span className="mr-1.5 rounded-full bg-ink px-1.5 py-0.5 text-[11px] text-paper">{c("now")}</span> : null}{monYr(ph.start_iso, locale)} – {monYr(ph.end_iso, locale)}</p>
        <p className="mt-0.5 font-serif text-[18px] leading-snug text-ink">{ph.title}</p>
        <p className="mt-1 text-[14px] leading-relaxed text-ink-secondary">{ph.text}</p>
        {open ? (
          <div className="ngl-fade mt-3 space-y-3 border-t border-line pt-3">
            <p className="text-[14px] leading-relaxed text-ink">{ph.more}</p>
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn("rounded-full px-2 py-0.5 text-[12px] font-semibold text-ink", TONE_SOFT[ph.tone])}>{c(ph.tone)}</span>
              {ph.areas.map((a, i) => <AreaDot key={a} area={a} name={ph.area_names[i] ?? a} />)}
              <WhyChip why={ph.why} />
            </div>
          </div>
        ) : <p className="mt-1.5 text-[12px] font-semibold text-gold-text">{c("more")}</p>}
      </button>
    </li>
  );
}

function Tracks({ p, c }: { p: V7LifePro; c: (k: K) => string }) {
  const [open, setOpen] = useState<string | null>(null);
  const a = ms(p.phases[0]?.start_iso), b = ms(p.phases[p.phases.length - 1]?.end_iso);
  const now = Date.now();
  const x = (t: number) => Math.min(100, Math.max(0, ((t - a) / Math.max(1, b - a)) * 100));
  return (
    <section className="rounded-2xl border border-line bg-paper px-4 py-4" data-testid="pro-tracks">
      <p className="text-[13px] text-ink-tertiary">{c("tracksHint")}</p>
      <ul className="mt-3 space-y-1">
        {p.tracks.map((t) => (
          <li key={t.id}>
            <button type="button" onClick={() => setOpen(open === t.id ? null : t.id)} aria-expanded={open === t.id} className="w-full py-2 text-left" data-testid={`pro-track-${t.id}`}>
              <div className="flex items-center gap-3">
                <span className="w-16 shrink-0 text-[13px] font-semibold text-ink">{t.name}</span>
                <span className="relative h-2.5 flex-1 rounded-full bg-line/60">
                  {t.windows.map((w, i) => (
                    <span key={i} className="absolute inset-y-0 rounded-full" style={{ left: `${x(ms(w.start_iso))}%`, width: `${Math.max(1.5, x(ms(w.end_iso)) - x(ms(w.start_iso)))}%`, background: TRACK_HEX[t.id], opacity: 0.45 + 0.55 * Math.min(1, w.strength) }} />
                  ))}
                  <span className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `${x(now)}%` }} aria-hidden />
                </span>
              </div>
            </button>
            {open === t.id ? (
              <div className="ngl-fade mb-2 ml-[76px] flex items-start justify-between gap-2">
                <p className="text-[14px] leading-relaxed text-ink-secondary">{t.text || c("steady")}</p>
                <WhyChip why={t.why} />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <div className="mt-2 flex justify-between pl-[76px] text-[11px] font-semibold text-ink-tertiary">
        <span>{p.phases[0] ? yearOf(p.phases[0].start_iso) : ""}</span>
        <span>{p.phases.length ? yearOf(p.phases[p.phases.length - 1].end_iso) : ""}</span>
      </div>
    </section>
  );
}

function Legend({ c }: { c: (k: K) => string }) {
  return (
    <div className="flex flex-wrap gap-3 text-[12px] font-semibold text-ink-tertiary">
      {(["support", "mixed", "cost"] as V7ProTone[]).map((t) => (
        <span key={t} className="inline-flex items-center gap-1.5"><span className={cn("h-2.5 w-5 rounded-full", TONE_BG[t])} />{c(t)}</span>
      ))}
    </div>
  );
}

export function LifePro({ p }: { p: V7LifePro }) {
  const { locale } = useLocale();
  const d = (locale === "te" ? COPY.te : locale === "hi" ? COPY.hi : COPY.en) as Record<K, string>;
  const c = (k: K) => d[k];
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const seen = typeof window !== "undefined" && window.sessionStorage.getItem("muh-life-pro-intro") === "1";
    if (seen) { setReady(true); return; }
    const id = window.setTimeout(() => { setReady(true); try { window.sessionStorage.setItem("muh-life-pro-intro", "1"); } catch { /* private mode */ } }, 900);
    return () => window.clearTimeout(id);
  }, []);
  const past = p.turning_points.filter((t) => t.kind === "past");
  const next = p.turning_points.filter((t) => t.kind === "next");
  const groups = useMemo(() => p.arc.map((m) => ({ m, items: p.phases.filter((ph) => ms(ph.start_iso) >= ms(m.start_iso) && ms(ph.start_iso) < ms(m.end_iso)) })).filter((g) => g.items.length), [p]);
  if (!ready) return <Intro c={c} />;
  const label = locale === "en" ? "text-xs font-semibold uppercase tracking-[0.12em] text-gold-text" : "text-[13px] font-semibold text-gold-text";
  let k = 0;
  return (
    <WhyProvider>
      <div className="space-y-7" data-testid="life-loaded" data-life-version="pro">
        <Reveal i={k++}>
          <header className="space-y-2">
            <p className={label}>{c("eyebrow")}</p>
            <h1 className="font-serif text-[1.75rem] leading-tight text-ink">{c("title")}</h1>
          </header>
        </Reveal>
        {past.length ? (
          <section className="space-y-3" data-testid="pro-behind">
            <Reveal i={k++}><p className={label}>{c("behind")}</p></Reveal>
            {past.map((t) => <TurnCard key={t.id} t={t} locale={locale} c={c} i={k++} />)}
          </section>
        ) : null}
        <Reveal i={k++}><NowCard p={p} locale={locale} c={c} /></Reveal>
        {next.length ? (
          <section className="space-y-3" data-testid="pro-ahead">
            <Reveal i={k++}><p className={label}>{c("ahead")}</p></Reveal>
            {next.map((t) => <TurnCard key={t.id} t={t} locale={locale} c={c} i={k++} />)}
          </section>
        ) : null}
        <Reveal i={k++}>
          <section className="space-y-3" data-testid="pro-arc">
            <p className={label}>{c("arc")}</p>
            <Legend c={c} />
            {groups.map(({ m, items }) => (
              <div key={m.id} className="space-y-1">
                <div className="flex items-center gap-2 pt-2">
                  <span className={cn("h-1 w-6 rounded-full", TONE_BG[m.tone])} aria-hidden />
                  <p className="text-[13px] font-semibold text-ink">{m.title}</p>
                  <span className="text-[12px] text-ink-tertiary">{yrSpan(m.start_iso, m.end_iso)}</span>
                </div>
                <ol>{items.map((ph, i) => <PhaseRow key={ph.id} ph={ph} locale={locale} c={c} last={i === items.length - 1} />)}</ol>
              </div>
            ))}
          </section>
        </Reveal>
        <Reveal i={k++}>
          <section className="space-y-3">
            <p className={label}>{c("tracks")}</p>
            <Tracks p={p} c={c} />
          </section>
        </Reveal>
      </div>
    </WhyProvider>
  );
}
