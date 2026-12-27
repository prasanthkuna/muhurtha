"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Glyph } from "@/components/ui/glyph";
import { useOptionalAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { type CardData, type CardSize, type CardType, type CardSource, type CardLocale } from "@/lib/share/card-types";
import {
  canShareFiles, createShareCard, downloadFile, previewShareCard,
  revokeShareCard, whatsappHref, type CreatedShare,
} from "@/lib/share/share-client";
import { Sheet } from "@/components/ui/sheet";
import { logProduct } from "@/lib/product-events";
import Link from "next/link";

const copy = {
  en: {
    preview: "Preview & share", private: "Private preview. Nothing is published yet.",
    review: "Check that this card contains nothing you want to keep private.",
    publish: "Create share link", publishing: "Creating link…",
    public: "Anyone with the link can view this card until it expires or you turn the link off.",
    sent: "Opened share options", failed: "Couldn’t complete that action. Try again.",
    retry: "Try again", wa: "WhatsApp · link", share: "Share image", save: "Save image",
    copied: "Link copied", copy: "Copy link", copyFailed: "Select and copy the link below.",
    revoked: "Link turned off. Previously saved images or previews may still be visible.",
    revoke: "Turn off link", manage: "My shared cards", close: "Close",
    include: "Include my first name", chart: "I understand that chart placements may reveal personal birth information.",
    selected: "Image ready", preparing: "Preparing card…",
    ask: "I reviewed the excerpt and removed private details.", confirm: "I reviewed the card and want to share it.",
    post: "Post", status: "Status", link: "Link preview", signIn: "Please sign in again to prepare this card.",
  },
  te: {
    preview: "చూసి షేర్ చేయండి", private: "ఇది మీకు మాత్రమే కనిపిస్తుంది. ఇంకా షేర్ కాలేదు.",
    review: "మీ వ్యక్తిగత విషయాలు ఇందులో లేవని చూసుకోండి.",
    publish: "షేర్ లింక్ తయారు చేయండి", publishing: "లింక్ రెడీ అవుతోంది…",
    public: "లింక్ ఉన్నవాళ్లు గడువు ముగిసేవరకు లేదా మీరు ఆపేవరకు ఈ కార్డ్ చూడగలరు.",
    sent: "షేర్ ఆప్షన్లు తెరుచుకున్నాయి", failed: "పూర్తి కాలేదు. మళ్లీ ప్రయత్నించండి.",
    retry: "మళ్లీ ప్రయత్నించండి", wa: "WhatsApp · లింక్", share: "ఇమేజ్ షేర్", save: "ఇమేజ్ సేవ్",
    copied: "లింక్ కాపీ అయింది", copy: "లింక్ కాపీ", copyFailed: "కింద ఉన్న లింక్‌ను కాపీ చేసుకోండి.",
    revoked: "లింక్ ఆపేశాం. ఇంతకు ముందు సేవ్ చేసిన ఇమేజ్‌లు కనిపించవచ్చు.",
    revoke: "లింక్ ఆపండి", manage: "నేను షేర్ చేసిన కార్డులు", close: "మూసేయండి",
    include: "నా మొదటి పేరు పెట్టండి", chart: "జాతకంలోని గ్రహాల స్థానాల వల్ల పుట్టిన వివరాలు తెలిసే అవకాశం ఉందని నాకు తెలుసు.",
    selected: "కార్డ్ రెడీ", preparing: "కార్డ్ రెడీ అవుతోంది…",
    ask: "చదివి వ్యక్తిగత విషయాలు తీసేశాను.", confirm: "కార్డ్ చూసి షేర్ చేయడానికి ఒప్పుకుంటున్నాను.",
    post: "పోస్ట్", status: "స్టేటస్", link: "లింక్ ప్రివ్యూ", signIn: "కార్డ్ తయారు చేయడానికి మళ్లీ సైన్ ఇన్ చేయండి.",
  },
  hi: {
    preview: "देखें और शेयर करें", private: "यह निजी पूर्वावलोकन है। अभी कुछ प्रकाशित नहीं हुआ।",
    review: "जाँच लें कि कार्ड में कोई निजी जानकारी नहीं है।",
    publish: "शेयर लिंक बनाएँ", publishing: "लिंक तैयार हो रहा है…",
    public: "लिंक वाला कोई भी व्यक्ति कार्ड देख सकता है, जब तक लिंक बंद न हो या उसकी अवधि पूरी न हो।",
    sent: "शेयर विकल्प खुल गए", failed: "कार्य पूरा नहीं हुआ। फिर कोशिश करें।",
    retry: "फिर कोशिश करें", wa: "WhatsApp · लिंक", share: "इमेज शेयर", save: "इमेज सेव",
    copied: "लिंक कॉपी हुआ", copy: "लिंक कॉपी", copyFailed: "नीचे दिया लिंक कॉपी करें।",
    revoked: "लिंक बंद है। पहले सेव किए गए चित्र या पूर्वावलोकन दिख सकते हैं।",
    revoke: "लिंक बंद करें", manage: "मेरे शेयर किए कार्ड", close: "बंद करें",
    include: "मेरा पहला नाम दिखाएँ", chart: "मैं समझता हूँ कि ग्रहों की स्थिति से जन्म संबंधी जानकारी पता चल सकती है।",
    selected: "कार्ड तैयार", preparing: "कार्ड तैयार हो रहा है…",
    ask: "मैंने निजी जानकारी हटा दी है।", confirm: "मैंने कार्ड देख लिया है और इसे शेयर करना चाहता हूँ।",
    post: "पोस्ट", status: "स्टेटस", link: "लिंक पूर्वावलोकन", signIn: "कार्ड बनाने के लिए फिर साइन इन करें।",
  },
} as const;

export function ShareSheet({ open, onClose, type, source, data }: {
  open: boolean;
  onClose: () => void;
  type: CardType;
  source?: CardSource;
  data: CardData;
}) {
  const { locale, t } = useLocale();
  const app = useOptionalAppData();
  const { pack, activeChartProfileId } = app ?? {};
  const lang: CardLocale = locale === "te" || locale === "hi" ? locale : "en";
  const c = copy[lang];
  const [size, setSize] = useState<CardSize>("feed");
  const [share, setShare] = useState<CreatedShare | null>(null);
  const [image, setImage] = useState<{ file: File; url: string; size: CardSize } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [note, setNote] = useState<{ text: string; warn?: boolean } | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [includeName, setIncludeName] = useState(false);
  const [manualLink, setManualLink] = useState(false);
  const logged = useRef(false);
  const inAction = useRef(false);
  // Never infer that a saved family profile should be publicly named.
  const name = !activeChartProfileId && (source === "you" || ["decode", "chapter", "today"].includes(type))
    ? pack?.displayName?.trim().split(/\s+/)[0] : undefined;
  const draft = useMemo(() => ({
    type, locale: lang, source, includeName: Boolean(includeName && name),
    data: { ...data, name: includeName && name ? name : undefined },
  }), [type, lang, source, data, name, includeName]);

  useEffect(() => {
    if (!open || logged.current) return;
    logged.current = true;
    logProduct("share_opened", { type, source, locale: lang });
  }, [open, type, source, lang]);

  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    let objectUrl: string | undefined;
    setImage(null);
    setPreviewError(false);
    setLoading(true);
    setNote(null);
    previewShareCard(draft, size, abort.signal).then((file) => {
      if (abort.signal.aborted) return;
      objectUrl = URL.createObjectURL(file);
      setImage({ file, url: objectUrl, size });
    }).catch((err) => {
      if (abort.signal.aborted) return;
      setPreviewError(true);
      setNote({ text: err?.status === 401 ? c.signIn : err?.message === "private_content" ? (lang === "te" ? "ఈ కార్డ్‌లో వ్యక్తిగత సమాచారం ఉండవచ్చు. షేర్ చేయలేం." : lang === "hi" ? "इस कार्ड में निजी जानकारी हो सकती है। इसे शेयर नहीं किया जा सकता।" : "This card may contain private information and cannot be shared.") : c.failed, warn: true });
    }).finally(() => {
      if (!abort.signal.aborted) setLoading(false);
    });
    return () => {
      abort.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, draft, size, retry, c, lang]);

  const ready = !!image && image.size === size && !loading && !previewError;
  const allowed = ready && reviewed && !busy;
  const link = share?.url ?? "";
  const startAction = () => {
    if (inAction.current) return false;
    inAction.current = true; setBusy(true); setNote(null); return true;
  };
  const stopAction = () => { inAction.current = false; setBusy(false); };

  async function publish() {
    if (!allowed || share || !startAction()) return;
    try {
      const made = await createShareCard(draft);
      setShare(made);
      logProduct("share_published", { type, source, locale: lang, card_id: made.id });
    } catch { setNote({ text: c.failed, warn: true }); }
    finally { stopAction(); }
  }

  function logAction(channel: string) {
    logProduct("share_action", { type, source, locale: lang, channel, card_id: share?.id });
  }
  async function shareImage() {
    if (!allowed || !image || !startAction()) return;
    try {
      // No network await here: browsers require the original user gesture.
      if (canShareFiles(image.file)) {
        await navigator.share({ files: [image.file], text: share?.caption ?? "Muhūrta · https://muhurtha-app.vercel.app", title: "Muhūrta" });
        logAction("native_image"); setNote({ text: c.sent });
      } else if (share && navigator.share) {
        await navigator.share({ title: "Muhūrta", text: share.caption });
        logAction("native_link"); setNote({ text: c.sent });
      } else {
        downloadFile(image.file); logAction("download"); setNote({ text: t("shareCard.saved") });
      }
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") setNote({ text: c.failed, warn: true });
    } finally { stopAction(); }
  }

  async function copyLink() {
    if (!share || !startAction()) return;
    try {
      await navigator.clipboard.writeText(link);
      logAction("copy_link"); setNote({ text: c.copied });
    } catch { setManualLink(true); setNote({ text: c.copyFailed, warn: true }); }
    finally { stopAction(); }
  }

  async function revoke() {
    if (!share || !startAction()) return;
    try {
      await revokeShareCard(share.id);
      logProduct("share_revoked", { type, source, locale: lang, card_id: share.id });
      setShare(null); setManualLink(false); setNote({ text: c.revoked });
    } catch { setNote({ text: c.failed, warn: true }); }
    finally { stopAction(); }
  }

  if (!open) return null;
  const btn = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-paper px-3 py-2 text-sm font-semibold text-ink disabled:opacity-45";
  return (
    <Sheet open={open} onClose={() => { if (!busy) onClose(); }} testId="share-sheet" labelledBy="share-sheet-title" tone="canvas" layer={145}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="share-sheet-title" className="font-serif text-xl font-semibold text-ink">{c.preview}</h2>
        <button className="min-h-11 px-2 text-sm font-semibold text-gold-text" disabled={busy} onClick={onClose}>{c.close}</button>
      </div>
      <p className="t-muted">{share ? c.public : c.private}</p>
      <div className="mt-3 grid grid-cols-3 rounded-xl border border-line bg-paper p-1 text-xs font-semibold">
        {(["feed", "story", "og"] as const).map((s) => <button key={s} type="button" disabled={busy} onClick={() => setSize(s)}
          className={`min-h-10 rounded-lg px-1 ${size === s ? "bg-gold-wash text-gold-text" : "text-ink-secondary"}`}
          aria-pressed={size === s}>{s === "feed" ? c.post : s === "story" ? c.status : c.link}</button>)}
      </div>
      <div className={`relative mx-auto mt-3 max-w-full overflow-hidden rounded-2xl border border-line bg-paper shadow-card ${size === "story" ? "aspect-[9/16] w-[54%]" : size === "og" ? "aspect-[1200/630] w-full" : "aspect-[4/5] w-[72%]"}`}>
        {image && ready ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image.url} alt={t("shareCard.cardAlt")} className="h-full w-full object-contain" onError={() => setPreviewError(true)} />
        ) : <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-3 text-center text-sm text-ink-secondary">
          {previewError ? <button className={btn} onClick={() => setRetry(v => v + 1)}>{c.retry}</button> : <><Glyph name="chandra" size={30} className="animate-pulse text-gold-accent" /><span>{c.preparing}</span></>}
        </div>}
      </div>
      {name && !share ? <label className="mt-3 flex min-h-11 items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" checked={includeName} disabled={busy} onChange={e => { setIncludeName(e.target.checked); setReviewed(false); }} /> {c.include}</label> : null}
      {!share ? <label className="mt-2 flex min-h-11 items-start gap-2 rounded-xl bg-sunken/60 p-3 text-xs text-ink">
        <input type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)} className="mt-0.5 shrink-0" data-testid="share-consent" />
        <span>{c.review} {source === "chart" ? c.chart : source === "ask" ? c.ask : c.confirm}</span>
      </label> : null}
      {!share ? <button type="button" disabled={!allowed} onClick={() => void publish()} className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-gold-button px-4 text-sm font-semibold text-white disabled:opacity-50" data-testid="publish-share">
        {busy ? c.publishing : c.publish}
      </button> : <a href={whatsappHref(share.caption)} target="_blank" rel="noopener noreferrer" onClick={() => logAction("whatsapp_link")}
        className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-wa-green px-3 text-sm font-semibold text-white" data-testid="share-whatsapp"><Glyph name="whatsapp" size={20} />{c.wa}</a>}
      <div className="mt-2 grid grid-cols-2 gap-2">
        {share ? <button type="button" className={btn} disabled={busy} onClick={() => void copyLink()}><Glyph name="link" size={18}/>{c.copy}</button> : null}
        {share ? <button type="button" className={btn} disabled={!allowed} onClick={() => void shareImage()}><Glyph name="share" size={18}/>{(image && canShareFiles(image.file)) ? c.share : c.save}</button> : null}
        {!share ? <button type="button" className={`${btn} col-span-2`} disabled={!allowed} onClick={() => { if (image) { downloadFile(image.file); logAction("private_download"); setNote({ text: t("shareCard.saved") }); } }}><Glyph name="download" size={18}/>{c.save}</button> : null}
        {share && image && canShareFiles(image.file) ? <button className={`${btn} col-span-2`} disabled={!allowed} onClick={() => { downloadFile(image.file); logAction("download"); setNote({ text: t("shareCard.saved") }); }}><Glyph name="download" size={18}/>{c.save}</button> : null}
      </div>
      {manualLink && share ? <input aria-label={c.copy} readOnly value={link} onFocus={e => e.currentTarget.select()} className="mt-2 w-full rounded-lg border border-line p-2 text-sm" /> : null}
      {note ? <p role="status" className={`mt-3 text-sm ${note.warn ? "text-warning-ink" : "text-success-ink"}`}>{note.text}</p> : null}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs">
        <Link href="/share" onClick={onClose} className="min-h-11 inline-flex items-center font-medium text-gold-text">{c.manage}</Link>
        {share ? <button type="button" onClick={() => void revoke()} disabled={busy} className="min-h-11 text-ink-secondary underline">{c.revoke}</button> : null}
      </div>
    </Sheet>
  );
}
