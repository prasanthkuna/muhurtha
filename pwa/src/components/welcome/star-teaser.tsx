"use client";

import { useState } from "react";
import { MuhInput, MuhSelect } from "@/components/ui/form-fields";
import { useLocale } from "@/context/locale-context";
import { TIME_BUCKETS } from "@/lib/chart-profiles";
import { NAKSHATRAS } from "@/lib/nakshatras";
import { nakLabel } from "@/lib/messages-bond";
import { logProduct } from "@/lib/product-events";
import { fetchTeaser, saveTeaser, type TeaserResult } from "@/lib/teaser";
import { whatsappHref } from "@/lib/share/share-client";
import { CANONICAL_ORIGIN } from "@/lib/site";

const COPY = {
  en: { known: "Birth star (if known)", unsure: "Possible birth stars", cannot: "We can't fix your birth star from these inputs yet.", conflict: "The birth date or time does not match the entered star. Check the details.", zone: "Birth time zone", zoneHint: "India is the default; change this for a birth elsewhere.", exact: "Exact time", own: "Try your own birth details on Muhūrta", noStar: "Not sure", indicative: "Traditional interpretation, not a guaranteed result.", next: "Save my details and see my reading", share: "Invite a friend to check theirs" },
  te: { known: "జన్మ నక్షత్రం (తెలిస్తే)", unsure: "సాధ్యమైన జన్మ నక్షత్రాలు", cannot: "ఈ వివరాలతో మీ నక్షత్రాన్ని ఇంకా ఖచ్చితంగా చెప్పలేం.", conflict: "ఇచ్చిన నక్షత్రం, పుట్టిన తేదీ లేదా సమయంతో సరిపోలడం లేదు. మళ్లీ చూసుకోండి.", zone: "పుట్టిన చోట టైమ్ జోన్", zoneHint: "భారతదేశ సమయం డిఫాల్ట్. వేరే దేశంలో పుడితే మార్చండి.", exact: "ఖచ్చితమైన సమయం", own: "ముహూర్తలో మీ జన్మ వివరాలతో చూసుకోండి", noStar: "తెలియదు", indicative: "సంప్రదాయ జ్యోతిష్య విశ్లేషణ మాత్రమే.", next: "నా వివరాలు సేవ్ చేసి రీడింగ్ చూడండి", share: "మిత్రులను కూడా చూడమని ఆహ్వానించండి" },
  hi: { known: "जन्म नक्षत्र (यदि पता हो)", unsure: "संभावित जन्म नक्षत्र", cannot: "इन विवरणों से अभी आपका नक्षत्र निश्चित नहीं है।", conflict: "जन्म तारीख या समय दिए हुए नक्षत्र से मेल नहीं खाता। विवरण जाँचें।", zone: "जन्म स्थान का समय क्षेत्र", zoneHint: "भारत का समय डिफ़ॉल्ट है; अन्य स्थान में जन्म हुआ हो तो बदलें।", exact: "सटीक समय", own: "मुहूर्त पर अपने जन्म विवरण से देखें", noStar: "पता नहीं", indicative: "पारंपरिक व्याख्या है, गारंटी नहीं।", next: "मेरे विवरण सेव करें और रीडिंग देखें", share: "दोस्त को अपना नक्षत्र जाँचने के लिए बुलाएँ" },
} as const;

function validTimezone(zone: string): boolean {
  try { new Intl.DateTimeFormat("en", { timeZone: zone }).format(); return true; } catch { return false; }
}

/** Public star check; uncertain or conflicting stars never become an asserted identity
 * or a public share card. No DOB, time or name travels in the invitation link. */
export function StarTeaser({ onSave, surface }: {
  onSave: () => void;
  surface: "welcome" | "share";
  shareUrl?: string;
  destination?: string;
}) {
  const { t, locale } = useLocale();
  const c = COPY[locale];
  const [dob, setDob] = useState("");
  const [bucket, setBucket] = useState<string>("unknown");
  const [exactTime, setExactTime] = useState("");
  const [knownStar, setKnownStar] = useState("");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<TeaserResult | null>(null);
  const today = new Date().toISOString().slice(0, 10);

  async function submit() {
    if (!dob) { setErr(t("welcome.teaserNeedDob")); return; }
    if (!validTimezone(timezone) || (bucket === "exact" && !/^\d{2}:\d{2}$/.test(exactTime))) {
      setErr(t("welcome.teaserFailed")); return;
    }
    setErr(null); setBusy(true);
    const timeBucket = bucket === "unknown" || bucket === "exact" ? null : bucket;
    logProduct("teaser_submit", { surface, time: bucket !== "unknown", locale, known_star: Boolean(knownStar) });
    const r = await fetchTeaser({ dob, timeBucket, time: bucket === "exact" ? exactTime : undefined, timezone, nakshatra: knownStar || undefined, locale });
    setBusy(false);
    if (!r) { setErr(t("welcome.teaserFailed")); return; }
    // Only the star the user typed is prefilled; never persist the modal candidate as an input.
    logProduct("teaser_result", { surface, locale, stable: r.star_stable === true && !r.conflict });
    setRes(r);
  }

  if (res) {
    const starSure = res.star_stable === true && !res.conflict;
    const shareUrl = `${CANONICAL_ORIGIN}/welcome?src=teaser_share&lang=${locale}&next=%2Fyou`;
    return (
      <section className="rounded-2xl border border-gold-accent/45 bg-paper px-5 py-5 shadow-card" data-testid="teaser-result">
        <p className="text-xs font-semibold text-gold-text">{starSure ? t("welcome.result.eyebrow") : c.unsure}</p>
        {starSure ? (
          <>
            <p className="mt-1 font-serif text-3xl leading-tight text-ink">{res.nakshatra_label}</p>
            {res.rashi_label && <p className="mt-2 text-sm text-ink-secondary">{res.rashi_label}</p>}
            {res.dasha_label && res.dasha_end_year && <p className="mt-1 text-sm text-ink-secondary">{res.dasha_label} · {res.dasha_end_year}</p>}
            <p className="mt-3 rounded-xl bg-gold-wash/50 px-3 py-2.5 text-sm text-ink-secondary">“{res.line}”</p>
            <p className="mt-2 text-xs text-ink-tertiary">{c.indicative}</p>
            {res.window_fixed_star && <p className="mt-2 text-xs font-medium text-success-ink" data-testid="teaser-window-fixed">{locale === "te" ? "మీరు ఇచ్చిన సమయ పరిధిలో ఈ నక్షత్రం మారడం లేదు." : locale === "hi" ? "आपके दिए समय की सीमा में नक्षत्र नहीं बदलता।" : "The star does not change inside the time range you entered."}</p>}
          </>
        ) : (
          <>
            <p className="mt-2 text-sm text-ink-secondary">{res.conflict ? c.conflict : c.cannot}</p>
            {!res.conflict && Boolean(res.possible_stars?.length) && <p className="mt-3 text-lg font-semibold text-ink" data-testid="teaser-possible">{res.possible_stars?.join(" / ")}</p>}
          </>
        )}
        <p className="mt-2 text-xs text-ink-secondary">{c.zone}: {timezone}</p>
        {res.approximate && <p className="mt-2 text-xs text-ink-tertiary">{t("welcome.result.approx")}</p>}
        {!res.conflict && <button type="button" onClick={() => { saveTeaser({ dob, timeBucket: bucket === "unknown" ? "unknown" : bucket === "exact" ? null : bucket, exactTime: bucket === "exact" ? exactTime : undefined, nakshatra: knownStar || undefined, at: Date.now() }); logProduct("signin_click", { surface, from: "teaser" }); onSave(); }} className="mt-4 min-h-12 w-full rounded-full bg-ink px-5 text-sm font-semibold text-paper" data-testid="teaser-save">{c.next}</button>}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <a href={whatsappHref(`${c.own}\n${shareUrl}`)} target="_blank" rel="noopener noreferrer" onClick={() => logProduct("share_whatsapp", { surface, from: "teaser", locale })} className="inline-flex min-h-11 items-center text-sm font-semibold text-success-ink">{c.share} →</a>
          <button type="button" onClick={() => setRes(null)} className="min-h-11 text-xs text-ink-tertiary underline underline-offset-2">{t("welcome.result.again")}</button>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-[1.25rem] border border-line bg-paper p-4 shadow-card" data-testid="teaser">
      <p className="font-serif text-lg text-ink">{t("welcome.teaserTitle")}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="block min-w-0">
          <span className="mb-1 block text-xs font-medium text-ink-tertiary">{t("welcome.teaserLabel")}</span>
          <MuhInput type="date" value={dob} max={today} min="1920-01-01" onChange={(e) => setDob(e.target.value)} data-testid="teaser-dob" />
        </label>
        <label className="block min-w-0">
          <span className="mb-1 block text-xs font-medium text-ink-tertiary">{t("welcome.teaserTime")}</span>
          <MuhSelect value={bucket} onChange={(e) => setBucket(e.target.value)}>
            <option value="unknown">{t("welcome.timeUnknown")}</option>
            <option value="exact">{c.exact}</option>
            {TIME_BUCKETS.filter((b) => b.value !== "unknown").map((b) => <option key={b.value} value={b.value}>{t(b.key)}</option>)}
          </MuhSelect>
        </label>
        {bucket === "exact" && <label className="block min-w-0"><span className="mb-1 block text-xs font-medium text-ink-tertiary">{c.exact}</span><MuhInput type="time" value={exactTime} onChange={(e) => setExactTime(e.target.value)} /></label>}
        <label className="block min-w-0">
          <span className="mb-1 block text-xs font-medium text-ink-tertiary">{c.known}</span>
          <MuhSelect value={knownStar} onChange={(e) => setKnownStar(e.target.value)}>
            <option value="">{c.noStar}</option>
            {NAKSHATRAS.map((star) => <option key={star} value={star}>{nakLabel(star, locale)}</option>)}
          </MuhSelect>
        </label>
      </div>
      <label className="mt-2 block min-w-0">
        <span className="mb-1 block text-xs font-medium text-ink-tertiary">{c.zone}</span>
        <MuhInput value={timezone} maxLength={80} onChange={(e) => setTimezone(e.target.value)} placeholder="Asia/Kolkata" />
        <span className="mt-1 block text-xs text-ink-tertiary">{c.zoneHint}</span>
      </label>
      {err && <p className="mt-2 text-xs text-warning-ink" role="alert">{err}</p>}
      <button type="button" onClick={() => void submit()} disabled={busy} className="mt-3 min-h-11 w-full rounded-full bg-gold-button px-5 text-sm font-semibold text-white disabled:opacity-60" data-testid="teaser-cta">{busy ? t("welcome.teaserBusy") : t("welcome.teaserCta")}</button>
    </section>
  );
}
