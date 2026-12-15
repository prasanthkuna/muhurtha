"use client";

import { useState } from "react";
import { grahaName } from "@/design-system/graha";
import { ShareUnit } from "@/components/share/share-unit";
import { useLocale } from "@/context/locale-context";
import type { V7Balance, V7Guide4, V7Phase, V7RemedyItem } from "@/lib/v7";
import { IconMedallion } from "./icons";
import { useV7Label, v7Tile as tile } from "./why";

/** V2: Your balance (You screen) and the Previous / Current / Next switcher (Life map). Both render only when the
 *  regenerated reading carries them, so older stored readings keep their current screens untouched. */
type L = "en" | "te" | "hi";
const COPY: Record<L, Record<string, string>> = {
  en: { balance: "Your balance", lifelong: "For life", phase: "For this stretch", daily: "Every day", stone: "About gemstones", previous: "Previous", current: "Now", next: "Next", phases: "Your three stretches", open: "Your best window", heavy: "Go slow", helps: "What helps in this stretch", on: "on" },
  te: { balance: "మీ సమతుల్యం", lifelong: "జీవితాంతం", phase: "ఈ సమయానికి", daily: "రోజూ", stone: "రత్నాల గురించి", previous: "ముందటిది", current: "ఇప్పుడు", next: "తర్వాతది", phases: "మీ మూడు దశలు", open: "మీకు బాగా కలిసొచ్చే సమయం", heavy: "నెమ్మదిగా వెళ్లాల్సిన సమయం", helps: "ఈ సమయంలో సాయం చేసేవి", on: "" },
  hi: { balance: "आपका संतुलन", lifelong: "जीवन भर", phase: "इस दौर के लिए", daily: "हर दिन", stone: "रत्नों के बारे में", previous: "पिछला", current: "अभी", next: "अगला", phases: "आपके तीन दौर", open: "आपकी सबसे अच्छी खिड़की", heavy: "धीरे चलें", helps: "इस दौर में क्या मदद करता है", on: "" },
};
const useC = () => { const { locale } = useLocale(); const l = (["en", "te", "hi"].includes(locale) ? locale : "en") as L; return (k: string) => COPY[l][k] ?? COPY.en[k] ?? k; };

function Item({ x, title }: { x: V7RemedyItem; title: string }) {
  return (
    <ShareUnit source="decode" title={title} line={x.text} planet={x.planet}>
      <li className="flex gap-3 pr-9" data-testid={"remedy-" + x.kind + "-" + x.planet}>
        <IconMedallion kind="force" id={x.planet} size="sm" className="mt-0.5" />
        <div className="min-w-0">
          <p className="text-[15px] leading-relaxed text-ink">{x.text}</p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-ink-tertiary">{x.why}</p>
        </div>
      </li>
    </ShareUnit>
  );
}

export function YourBalance({ b }: { b: V7Balance }) {
  const c = useC();
  const label = useV7Label();
  return (
    <section className={tile + " space-y-4"} data-testid="v7-balance">
      <h2 className="font-serif text-xl text-ink">{c("balance")}</h2>
      {b.lifelong.length ? (<div><p className={label}>{c("lifelong")}</p><ul className="mt-2 space-y-3">{b.lifelong.map((x, i) => <Item key={"l" + i} x={x} title={c("balance")} />)}</ul></div>) : null}
      {b.phase.length ? (<div><p className={label}>{c("phase")}</p><ul className="mt-2 space-y-3">{b.phase.map((x, i) => <Item key={"p" + i} x={x} title={c("phase")} />)}</ul></div>) : null}
      {b.daily ? (<div><p className={label}>{c("daily")}</p><ul className="mt-2 space-y-3"><Item x={b.daily} title={c("daily")} /></ul></div>) : null}
      <div className="border-t border-line/70 pt-3">
        <p className={label}>{c("stone")}</p>
        <p className="mt-1 text-[14px] leading-relaxed text-ink-secondary">{b.stone ? b.stone.text : b.stone_note}</p>
      </div>
    </section>
  );
}

const fmt = (iso: string, locale: string) => { try { return new Date(iso).toLocaleDateString(locale === "te" ? "te-IN" : locale === "hi" ? "hi-IN" : "en-IN", { month: "short", year: "numeric" }); } catch { return iso.slice(0, 7); } };

export function PhaseSwitcher({ g }: { g: V7Guide4 }) {
  const c = useC();
  const label = useV7Label();
  const { locale } = useLocale();
  const phases = (g.phases ?? []) as V7Phase[];
  // Audit B2: "Now" comes from the real clock, not from when the reading was written. If the stored "current"
  // stretch has ended, the labels shift and the old stretch's remedies are hidden (they belonged to that stretch).
  const nowMs = Date.now();
  const liveIdx = phases.findIndex((x) => Date.parse(x.start_iso) <= nowMs && nowMs < Date.parse(x.end_iso));
  const keyOf = (i: number): "previous" | "current" | "next" => liveIdx < 0 ? phases[i].key : i < liveIdx ? "previous" : i === liveIdx ? "current" : "next";
  const view = phases.map((x, i) => ({ ...x, key: keyOf(i), remedies: x.key === keyOf(i) ? x.remedies : [] }))
    .filter((_,i) => liveIdx >= 0 && Math.abs(i - liveIdx) <= 1);
  const [k, setK] = useState<string>("current");
  if (!view.length) return null;
  const p = view.find((x) => x.key === k) ?? view.find((x) => x.key === "current") ?? view[0];
  const md = g.mds.find(m => m.ads.some(a => a.id === p.ad_id));
  const ad = md?.ads.find(a => a.id === p.ad_id);
  const main = grahaName(p.md, locale), sub = grahaName(p.ad, locale);
  const heading = locale === "te" ? `${main} మహాదశ · ${sub} అంతర్దశ`
    : locale === "hi" ? `${main} महादशा · ${sub} अंतर्दशा` : `${main} Mahadasha · ${sub} Antardasha`;
  return (
    <section id="now" className="scroll-mt-20 rounded-2xl border border-gold-accent/40 bg-gradient-to-br from-paper via-paper to-gold-wash/40 px-4 py-4" data-testid="life-phases">
      <p className={label}>{c("phases")}</p>
      <div className="mt-3 flex gap-1 rounded-full border border-line bg-canvas p-1" role="tablist" aria-label={c("phases")}>
        {view.map((x) => (
          <button key={x.key} type="button" role="tab" aria-selected={x.key === p.key} onClick={() => setK(x.key)} data-testid={"phase-tab-" + x.key}
            className={"min-h-10 flex-1 rounded-full text-[14px] font-semibold " + (x.key === p.key ? "bg-ink text-paper" : "text-ink-secondary")}>{c(x.key)}</button>
        ))}
      </div>
      <ShareUnit source="life" title={ad?.title || c(p.key)} line={ad?.story || ad?.title || ""} planet={p.ad} className="mt-4">
        <div className="pr-9" data-testid={"phase-card-" + p.key}>
          <div className="flex items-center gap-3">
            <span className="flex -space-x-2"><IconMedallion kind="force" id={p.md} size="sm" className="bg-paper" /><IconMedallion kind="force" id={p.ad} size="md" active /></span>
            <p className="text-[13px] font-semibold text-ink-secondary">{fmt(p.start_iso, locale)} – {fmt(p.end_iso, locale)}</p>
          </div>
          <p className="mt-3 text-sm font-semibold text-gold-text">{heading}</p>
          {p.key === "current" && md?.gist && md.gist !== ad?.story ? <p className="mt-2 text-base leading-relaxed text-ink-secondary">{md.gist}</p> : null}
          {ad?.title ? <h2 className="mt-2 font-serif text-[24px] leading-snug text-ink">{ad.title}</h2> : null}
          {ad?.story ? <p className="mt-3 text-base leading-relaxed text-ink">{ad.story}</p> : null}
          {p.key === "current" && ad?.suggestion ? <p className="mt-3 border-l-2 border-gold-accent pl-3 text-[15px] leading-relaxed text-ink-secondary">{ad.suggestion}</p> : null}
          {p.key === "next" && ad?.tip ? <p className="mt-2 text-sm text-ink-secondary">{ad.tip}</p> : null}
        </div>
      </ShareUnit>
      {p.open || p.heavy ? (
        <div className="mt-3 grid gap-2" data-testid="phase-windows">
          {p.open ? (
            <ShareUnit source="life" title={c("open")} line={p.open.label} planet={p.ad}>
              <div className="rounded-xl border border-line bg-paper px-3 py-2 pr-10"><p className="text-[12px] font-semibold uppercase tracking-wide text-gold-text">{c("open")}</p><p className="text-[15px] font-semibold text-ink">{p.open.label}</p></div>
            </ShareUnit>
          ) : null}
          {p.heavy ? (
            <ShareUnit source="life" title={c("heavy")} line={p.heavy.label} planet={p.ad}>
              <div className="rounded-xl border border-line bg-paper px-3 py-2 pr-10"><p className="text-[12px] font-semibold uppercase tracking-wide text-ink-tertiary">{c("heavy")}</p><p className="text-[15px] font-semibold text-ink">{p.heavy.label}</p></div>
            </ShareUnit>
          ) : null}
        </div>
      ) : null}
      {p.remedies?.length ? (
        <div className="mt-4 border-t border-line/70 pt-3">
          <p className={label}>{c("helps")}</p>
          <ul className="mt-2 space-y-3">{p.remedies.map((x, i) => <Item key={i} x={x} title={c("helps")} />)}</ul>
        </div>
      ) : null}
    </section>
  );
}
