"use client";

import { Dot, NakshatraMark, PlanetMark } from "@/components/celestial/marks";
import { cn } from "@/components/ui/cn";
import { grahaName } from "@/design-system/graha";
import type { V7ProDay, V7View } from "@/lib/v7";
import { useV7Label, v7Tile } from "./why";
import { ShareUnit } from "@/components/share/share-unit";

/** MUH-16 pro1 (owner-only keys): Today / Calendar / Bond on the shared Life-map engine. Rendered only when the key exists. */
type Lg = "en" | "te" | "hi";
const AREA: Record<Lg, string[]> = {
  en: ["Self", "Family and savings", "Courage and siblings", "Home and mother", "Children and study", "Daily work and health", "Partner", "Sudden changes", "Luck and teachers", "Career", "Income and friends", "Rest and far places"],
  te: ["మీరు, మీ తీరు", "కుటుంబం, పొదుపు", "ధైర్యం, తోబుట్టువులు", "ఇల్లు, అమ్మ", "పిల్లలు, చదువు", "రోజువారీ పని, ఆరోగ్యం", "భాగస్వామి", "అనుకోని మార్పులు", "అదృష్టం, గురువులు", "ఉద్యోగం, పేరు", "ఆదాయం, స్నేహితులు", "విశ్రాంతి, దూర ప్రాంతాలు"],
  hi: ["आप स्वयं", "परिवार और बचत", "हिम्मत और भाई-बहन", "घर और माँ", "बच्चे और पढ़ाई", "रोज़ का काम और सेहत", "जीवनसाथी", "अचानक बदलाव", "भाग्य और गुरु", "करियर", "आय और दोस्त", "आराम और दूर की जगहें"],
};
const T: Record<Lg, Record<string, string>> = {
  en: { today: "Today, from your chart", area: "Moon passes", on: "Switched on now", star: "Star", tara: "Tara bala (star strength)", chandra: "Chandra bala (Moon strength)", good: "good", weak: "weak", tip: "Tip", cal: "Days that suit you", date: "Date", best: "Best days", bestOn: "Best days in an area switched on now", bond: "Your bonds, from your chart", needs: "What you need", click: "Where you click", rub: "Where it rubs", fix: "Fix", areas: "Area by area", strong: "Strong", mixed: "Mixed", weakS: "Needs care", next: "Next windows", none: "none ahead", "comes easily": "goes well", "needs work": "needs care" },
  te: { today: "మీ జాతకం ప్రకారం ఈరోజు", area: "చంద్రుడు ఉన్న రంగం", on: "ఇప్పుడు నడుస్తున్న రంగం", star: "నక్షత్రం", tara: "తారాబలం", chandra: "చంద్రబలం", good: "బాగుంది", weak: "బలహీనం", tip: "సూచన", cal: "మీకు సరిపోయే రోజులు", date: "తేదీ", best: "మంచి రోజులు", bestOn: "ఇప్పుడు నడుస్తున్న రంగంలో మంచి రోజులు", bond: "మీ జాతకంలో బంధాలు", needs: "మీకు కావాల్సింది", click: "ఎక్కడ కలుస్తారు", rub: "ఎక్కడ రాపిడి", fix: "సూచన", areas: "రంగాల వారీగా", strong: "బలంగా", mixed: "మిశ్రమం", weakS: "జాగ్రత్త కావాలి", next: "తర్వాతి కాలాలు", none: "ముందు లేదు", "comes easily": "బాగా కలిసొస్తుంది", mixedO: "మిశ్రమం", "needs work": "జాగ్రత్త కావాలి" },
  hi: { today: "आपकी कुंडली से आज", area: "चंद्रमा का क्षेत्र", on: "अभी सक्रिय", star: "नक्षत्र", tara: "तारा बल", chandra: "चंद्र बल", good: "अच्छा", weak: "कमज़ोर", tip: "सुझाव", cal: "आपके लिए अच्छे दिन", date: "तारीख", best: "अच्छे दिन", bestOn: "अभी सक्रिय क्षेत्र में अच्छे दिन", bond: "आपकी कुंडली में रिश्ते", needs: "आपको क्या चाहिए", click: "कहाँ जमता है", rub: "कहाँ खटकता है", fix: "सुझाव", areas: "रिश्तों के क्षेत्र", strong: "मज़बूत", mixed: "मिला-जुला", weakS: "ध्यान चाहिए", next: "अगले समय", none: "आगे नहीं", "comes easily": "अच्छा चलेगा", "needs work": "ध्यान चाहिए" },
};
const TARA_N: Record<string, [string, string]> = { Janma: ["జన్మ", "जन्म"], Sampat: ["సంపత్", "संपत"], Vipat: ["విపత్", "विपत"], Kshema: ["క్షేమ", "क्षेम"], Pratyak: ["ప్రత్యక్", "प्रत्यक"], Sadhana: ["సాధన", "साधक"], Naidhana: ["నైధన", "नैधन"], Mitra: ["మిత్ర", "मित्र"], "Parama Mitra": ["పరమ మిత్ర", "परम मित्र"] };
const taraName = (t: string, l: Lg) => (l === "en" ? t : TARA_N[t]?.[l === "te" ? 0 : 1] ?? t);
const lg = (l: string): Lg => (l === "te" || l === "hi" ? l : "en");
const fmt = (iso: string, l: Lg, o: Intl.DateTimeFormatOptions) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString(l === "te" ? "te-IN" : l === "hi" ? "hi-IN" : "en-IN", { ...o, timeZone: "Asia/Kolkata" });
const pill = (ok: boolean) => cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold", ok ? "border-emerald-700/30 bg-emerald-50 text-emerald-800" : "border-rose-700/25 bg-rose-50 text-rose-800");

function variantFor(days: V7ProDay[], date: string) {
  const i = days.findIndex((d) => d.date === date);
  return i > 0 && days[i - 1].h === days[i].h ? 1 : 0;
}

export function TodayPro({ v, date }: { v: V7View; date: string }) {
  const tp = v.today_pro, cp = v.calendar_pro;
  const label = useV7Label();
  if (!tp || !cp) return null;
  const l = lg(tp.locale), t = T[l];
  const d = cp.days.find((x) => x.date === date);
  if (!d) return null;
  const a = tp.areas.find((x) => x.h === d.h);
  const card = a?.cards[variantFor(cp.days, date)] ?? a?.cards[0];
  return (
    <ShareUnit source="today" title={card?.title || t.today} line={card?.text || card?.title || ""}>
    <section className={v7Tile} data-testid="pro-today">
      <p className={label}>{t.today}</p>
      {card ? <h2 className="mt-1 font-serif text-[22px] leading-snug text-ink">{card.title}</h2> : null}
      {card ? <p className="mt-2 text-[15px] leading-relaxed text-ink">{card.text}</p> : null}
      {card?.tip ? <p className="mt-2 text-[14px] text-ink-secondary"><span className="font-semibold text-gold-text">{t.tip}: </span>{card.tip}</p> : null}
      <table className="mt-3 w-full text-[13px]"><tbody>
        <tr className="border-t border-line/60"><td className="py-1.5 text-ink-tertiary">{t.area}</td><td className="py-1.5 text-right font-semibold text-ink">{AREA[l][d.h - 1]}{d.on ? ` · ${t.on}` : ""}</td></tr>
        <tr className="border-t border-line/60"><td className="py-1.5 text-ink-tertiary">{t.star}</td><td className="py-1.5 text-right font-semibold text-ink"><span className="inline-flex items-center gap-1.5"><NakshatraMark size={14} className="text-gold-text" />{d.star_name}</span></td></tr>
        <tr className="border-t border-line/60"><td className="py-1.5 text-ink-tertiary">{t.tara}</td><td className="py-1.5 text-right"><span className={pill(d.tara_good)}><Dot tone={d.tara_good ? "good" : "weak"} />{taraName(d.tara, l)} · {d.tara_good ? t.good : t.weak}</span></td></tr>
        <tr className="border-t border-line/60"><td className="py-1.5 text-ink-tertiary">{t.chandra}</td><td className="py-1.5 text-right"><span className={pill(d.chandra_good)}><Dot tone={d.chandra_good ? "good" : "weak"} />{d.chandra_good ? t.good : t.weak}</span></td></tr>
      </tbody></table>
      {tp.tara[d.tara] ? <p className="mt-2 text-[13px] leading-relaxed text-ink-secondary first-letter:uppercase">{tp.tara[d.tara]}</p> : null}
    </section>
    </ShareUnit>
  );
}

export function CalendarPro({ v, month }: { v: V7View; month: string }) {
  const cp = v.calendar_pro;
  const label = useV7Label();
  if (!cp) return null;
  const l = lg(cp.locale), t = T[l];
  const m = cp.months.find((x) => x.key === month);
  const rows = cp.days.filter((d) => d.date.startsWith(month) && d.best);
  if (!m && !rows.length) return null;
  return (
    <ShareUnit source="calendar" title={t.cal} line={m?.gist || t.cal}>
    <section className={v7Tile} data-testid="pro-calendar">
      <p className={label}>{t.cal}</p>
      {m?.gist ? <p className="mt-2 text-[15px] leading-relaxed text-ink">{m.gist}</p> : null}
      <p className="mt-3 text-[12px] font-semibold text-gold-text">{t.best} ({rows.length}) · {t.bestOn} ({rows.filter((d) => d.on).length})</p>
      <table className="mt-2 w-full text-[12px]">
        <thead><tr className="text-left text-ink-tertiary"><th className="py-1 font-semibold">{t.date}</th><th className="py-1 font-semibold">{t.star}</th><th className="py-1 font-semibold">{t.tara}</th><th className="py-1 font-semibold">{t.area}</th></tr></thead>
        <tbody>{rows.map((d) => (
          <tr key={d.date} className={cn("border-t border-line/60", d.on ? "font-semibold text-ink" : "text-ink-secondary")}>
            <td className="py-1"><span className="inline-flex items-center gap-1.5"><Dot tone="gold" />{fmt(d.date, l, { day: "numeric", month: "short" })}</span></td><td className="py-1">{d.star_name}</td><td className="py-1">{taraName(d.tara, l)}</td><td className="py-1"><span className="inline-flex items-center gap-1.5">{AREA[l][d.h - 1]}{d.on ? <Dot tone="hollow" /> : null}</span></td>
          </tr>
        ))}</tbody>
      </table>
    </section>
    </ShareUnit>
  );
}

/** Bond windows more than 15 years out say little for today; keep the near ones. */
const near = <W extends { start_iso: string }>(ws: W[]) => ws.filter((w) => new Date(w.start_iso).getFullYear() <= new Date().getFullYear() + 15);

export function BondPro({ v }: { v: V7View }) {
  const bp = v.bond_pro;
  const label = useV7Label();
  if (!bp) return null;
  const l = lg(bp.locale), t = T[l];
  const sw = (s: string) => (s === "strong" ? t.strong : s === "weak" ? t.weakS : t.mixed);
  return (
    <ShareUnit source="bond" title={t.bond} line={bp.headline || bp.needs || t.bond}>
    <section className={v7Tile} data-testid="pro-bond">
      <p className={label}>{t.bond}</p>
      {bp.headline ? <h2 className="mt-1 font-serif text-[20px] leading-snug text-ink">{bp.headline}</h2> : null}
      {bp.needs ? <><p className="mt-3 text-[12px] font-semibold text-gold-text">{t.needs}</p><p className="text-[14px] leading-relaxed text-ink">{bp.needs}</p></> : null}
      {bp.click.length ? <><p className="mt-3 text-[12px] font-semibold text-gold-text">{t.click}</p>{bp.click.map((k) => <p key={k.label} className="mt-1 text-[14px] leading-relaxed text-ink"><span className="font-semibold">{k.label}: </span>{k.text}</p>)}</> : null}
      {bp.rub ? <><p className="mt-3 text-[12px] font-semibold text-gold-text">{t.rub}</p><p className="text-[14px] leading-relaxed text-ink"><span className="font-semibold">{bp.rub.label}: </span>{bp.rub.text}</p><p className="mt-1 text-[13px] text-ink-secondary">{t.fix}: {bp.rub.fix}</p></> : null}
      <p className="mt-4 text-[12px] font-semibold text-gold-text">{t.areas}</p>
      <table className="mt-1 w-full text-[12px]"><tbody>{bp.rows.map((r) => (
        <tr key={r.h} className="border-t border-line/60 align-top">
          <td className="py-1.5 pr-2 font-semibold text-ink">{AREA[l][r.h - 1]}<br /><span className="inline-flex items-center gap-1.5 font-normal text-ink-tertiary"><Dot tone={r.strength === "strong" ? "good" : r.strength === "weak" ? "weak" : "gold"} />{sw(r.strength)}</span></td>
          <td className="py-1.5 text-ink-secondary">{r.line}<br />{near(r.next).length ? <span className="text-ink-tertiary">{t.next}: {near(r.next).map((w, i) => <span key={i} className="mr-2 inline-block whitespace-nowrap">{fmt(w.start_iso, l, { year: "numeric" })}–{fmt(w.end_iso, l, { year: "numeric" })} <PlanetMark planet={w.ad} className="text-gold-text" /> {grahaName(w.ad, l) || w.ad}, {t[w.outcome] ?? w.outcome}</span>)}</span> : r.next.length ? null : <span className="text-ink-tertiary">{t.next}: {t.none}</span>}</td>
        </tr>
      ))}</tbody></table>
    </section>
    </ShareUnit>
  );
}
