"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/editorial/page-header";
import { useLocale } from "@/context/locale-context";
import { listShareCards, revokeShareCard, type SharedCardRecord } from "@/lib/share/share-client";
import { Glyph } from "@/components/ui/glyph";
import { logProduct } from "@/lib/product-events";

const COPY = {
  en: { title: "My shared cards", subtitle: "Manage the links you created. Turning a link off does not erase saved images or cached social previews.", loading: "Loading cards…", failed: "Could not load or update cards.", retry: "Try again", empty: "No shared links yet. Create one from You, Past, Future, Bond or Calendar.", open: "View card", revoke: "Turn off link", revoked: "Link off", expired: "Expired", active: "Active", copy: "Copy link", copied: "Copied", view: "Explore my reading", unknown: "Shared card", confirm: "Turn off this link?", cancel: "Cancel", done: "Link turned off." },
  te: { title: "నేను షేర్ చేసిన కార్డులు", subtitle: "మీరు చేసిన షేర్ లింకులు ఇక్కడ చూడండి. లింక్ ఆపినా ఇప్పటికే సేవ్ చేసిన ఇమేజ్‌లు లేదా ప్రివ్యూలు ఉండవచ్చు.", loading: "కార్డులు లోడ్ అవుతున్నాయి…", failed: "కార్డులు తెరవలేకపోయాం లేదా మార్చలేకపోయాం.", retry: "మళ్లీ ప్రయత్నించండి", empty: "ఇంకా షేర్ లింకులు లేవు. మీ రీడింగ్, బంధం లేదా క్యాలెండర్ నుంచి షేర్ చేయండి.", open: "కార్డ్ చూడండి", revoke: "లింక్ ఆపండి", revoked: "లింక్ ఆఫ్", expired: "గడువు ముగిసింది", active: "లింక్ ఆన్", copy: "లింక్ కాపీ", copied: "కాపీ అయింది", view: "నా రీడింగ్ చూడండి", unknown: "షేర్ కార్డ్", confirm: "ఈ లింక్ ఆపాలా?", cancel: "వద్దు", done: "లింక్ ఆపేశాం." },
  hi: { title: "मेरे शेयर किए कार्ड", subtitle: "अपने बनाए लिंक प्रबंधित करें। लिंक बंद करने से पहले सेव किए गए चित्र या कैश किए गए पूर्वावलोकन नहीं मिटते।", loading: "कार्ड लोड हो रहे हैं…", failed: "कार्ड लोड या अपडेट नहीं हो पाए।", retry: "फिर कोशिश करें", empty: "अभी कोई शेयर लिंक नहीं है। अपना, अतीत, भविष्य, रिश्ता या कैलेंडर से शेयर करें।", open: "कार्ड देखें", revoke: "लिंक बंद करें", revoked: "लिंक बंद", expired: "अवधि समाप्त", active: "सक्रिय", copy: "लिंक कॉपी", copied: "कॉपी हुआ", view: "अपनी रीडिंग देखें", unknown: "शेयर कार्ड", confirm: "यह लिंक बंद करें?", cancel: "रद्द करें", done: "लिंक बंद किया गया।" },
} as const;

export default function SharePage() {
  const { locale } = useLocale();
  const lang = locale === "te" || locale === "hi" ? locale : "en";
  const c = COPY[lang];
  const [cards,setCards] = useState<SharedCardRecord[] | null>(null);
  const [nextOffset,setNextOffset] = useState<number | null>(null);
  const [paging,setPaging] = useState(false);
  const [error,setError] = useState(false);
  const [busy,setBusy] = useState<string | null>(null);
  const [confirm,setConfirm] = useState<string | null>(null);
  const [note,setNote] = useState("");
  const [manual,setManual] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(false);
    try { const page = await listShareCards(); setCards(page.cards); setNextOffset(page.nextOffset); } catch { setError(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function loadMore() {
    if (nextOffset === null || paging) return;
    setPaging(true);
    try {
      const page = await listShareCards(nextOffset);
      setCards(prev => [...(prev ?? []), ...page.cards.filter(c => !prev?.some(p => p.id === c.id))]);
      setNextOffset(page.nextOffset);
    } catch { setError(true); }
    finally { setPaging(false); }
  }
  async function revoke(card: SharedCardRecord) {
    if (busy) return;
    setBusy(card.id); setError(false); setNote("");
    try {
      await revokeShareCard(card.id);
      logProduct("share_revoked", { type: card.type, locale: card.locale, card_id: card.id });
      setCards(prev => prev?.map(x => x.id === card.id ? {...x, revokedAt: new Date().toISOString()} : x) ?? null);
      setConfirm(null); setNote(c.done);
    } catch { setError(true); }
    finally { setBusy(null); }
  }
  async function copy(card: SharedCardRecord) {
    try { await navigator.clipboard.writeText(card.url); setNote(c.copied); }
    catch { setManual(card.id); }
  }
  return <div className="space-y-4" data-testid="my-shared-cards">
    <PageHeader title={c.title} subtitle={c.subtitle}/>
    {note ? <p className="text-sm text-success-ink" role="status">{note}</p> : null}
    {error ? <div role="alert" className="rounded-xl bg-sunken p-3 text-sm text-warning-ink">{c.failed} <button onClick={() => void load()} className="min-h-11 font-semibold underline">{c.retry}</button></div> : null}
    {!cards && !error ? <p className="t-muted">{c.loading}</p> : null}
    {cards?.length === 0 ? <section className="rounded-2xl border border-line bg-paper p-5"><p className="t-body">{c.empty}</p><Link href="/you" className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-gold-button px-4 font-semibold text-white">{c.view}</Link></section> : null}
    {cards?.map(card => {
      const expired = !!card.expiresAt && Date.parse(card.expiresAt) <= Date.now();
      const active = !expired && !card.revokedAt;
      return <article key={card.id} className="rounded-2xl border border-line bg-paper p-4 shadow-card space-y-2">
        <div className="flex gap-2 items-center justify-between">
          <span className="t-meta">{new Date(card.createdAt).toLocaleDateString(lang === "en" ? "en-IN" : lang === "te" ? "te-IN" : "hi-IN")}</span>
          <span className={`rounded-full px-2 py-1 text-xs font-semibold ${active ? "bg-sunken text-success-ink" : "bg-sunken text-ink-secondary"}`}>{card.revokedAt ? c.revoked : expired ? c.expired : c.active}</span>
        </div>
        <h2 className="t-h2 break-words">{card.title || c.unknown}</h2>
        {active ? <div className="flex flex-wrap gap-2 text-sm">
          <a href={card.url} target="_blank" rel="noopener noreferrer" className="btn-share min-h-11"><Glyph name="link" size={15}/>{c.open}</a>
          <button onClick={() => void copy(card)} className="btn-share min-h-11">{c.copy}</button>
          <button onClick={() => setConfirm(card.id)} className="min-h-11 px-2 text-warning-ink">{c.revoke}</button>
        </div> : null}
        {manual === card.id && active ? <input readOnly value={card.url} onFocus={e => e.currentTarget.select()} className="w-full rounded-lg border border-line p-2 text-sm" aria-label={c.copy}/> : null}
        {confirm === card.id && active ? <div className="space-y-2 rounded-lg border border-line bg-sunken p-3"><p className="text-sm">{c.confirm}</p><div className="flex gap-2"><button onClick={() => void revoke(card)} disabled={busy !== null} className="btn-share min-h-11 text-warning-ink">{c.revoke}</button><button onClick={() => setConfirm(null)} disabled={busy !== null} className="btn-share min-h-11">{c.cancel}</button></div></div> : null}
      </article>;
    })}
    {nextOffset !== null ? <button className="btn-share w-full min-h-11" disabled={paging} onClick={() => void loadMore()}>{paging ? c.loading : lang === "te" ? "మరిన్ని కార్డులు" : lang === "hi" ? "और कार्ड" : "Load more cards"}</button> : null}
  </div>;
}
