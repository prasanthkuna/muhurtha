"use client";
import { useState } from "react";
import { ShareCardButton } from "@/components/share/share-button";
import { Copy } from "lucide-react";
import { useLocale } from "@/context/locale-context";

const COPY = {
  en: { copy: "Copy answer", copied: "Copied", failed: "Could not copy", edit: "Share an excerpt", hint: "Write only the part you want others to read. Your question and answer stay private by default. Remove names, contact information, health, family or money details.", title: "From a Muhūrta answer", placeholder: "A short, non-private insight…", preview: "Preview excerpt", close: "Cancel" },
  te: { copy: "సమాధానం కాపీ", copied: "కాపీ అయింది", failed: "కాపీ కాలేదు", edit: "కొంత భాగం షేర్", hint: "ఇతరులు చదవాలనుకున్న భాగం మాత్రమే రాయండి. మీ ప్రశ్న, సమాధానం ప్రైవేట్‌గా ఉంటాయి. పేర్లు, ఫోన్ నంబర్లు, ఆరోగ్యం, కుటుంబం, డబ్బు వివరాలు తీసేయండి.", title: "ముహూర్త సమాధానం నుంచి", placeholder: "వ్యక్తిగత వివరాలు లేని చిన్న విషయం…", preview: "కార్డ్ చూడండి", close: "వద్దు" },
  hi: { copy: "उत्तर कॉपी करें", copied: "कॉपी हुआ", failed: "कॉपी नहीं हुआ", edit: "अंश शेयर करें", hint: "सिर्फ वह हिस्सा लिखें जिसे दूसरों को दिखाना चाहते हैं। सवाल और उत्तर निजी रहते हैं। नाम, संपर्क, स्वास्थ्य, परिवार और धन की जानकारी हटा दें।", title: "मुहूर्त के उत्तर से", placeholder: "छोटी, गैर-निजी बात…", preview: "कार्ड देखें", close: "रद्द करें" },
} as const;

export function AskShareExcerpt({ answer }: { answer: string }) {
  const { locale } = useLocale();
  const c = COPY[locale === "te" || locale === "hi" ? locale : "en"];
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  async function copyAnswer() {
    try { await navigator.clipboard.writeText(answer); setNote(c.copied); }
    catch { setNote(c.failed); }
  }
  return <div className="mt-3 space-y-2">
    <div className="flex flex-wrap gap-2">
      {answer.trim() ? <button className="btn-share min-h-11" type="button" onClick={() => void copyAnswer()}><Copy size={15} aria-hidden/>{c.copy}</button> : null}
      <button type="button" className="min-h-11 px-2 text-sm font-medium text-gold-text underline" onClick={() => { setEditing(v => !v); setText(""); }} aria-expanded={editing}>{editing ? c.close : c.edit}</button>
    </div>
    {note ? <p className="text-xs text-ink-secondary" role="status">{note}</p> : null}
    {editing ? <div className="rounded-xl border border-line bg-paper p-3 space-y-2">
      <p className="text-xs text-ink-secondary">{c.hint}</p>
      <textarea value={text} onChange={e => setText(e.target.value)} maxLength={240} rows={3} placeholder={c.placeholder} aria-label={c.placeholder} className="w-full rounded-lg border border-line bg-canvas p-2 text-sm" />
      {text.trim() ? <ShareCardButton type="ask" source="ask" label={c.preview} build={() => ({ title: c.title, body: text.trim(), glyph:"ask" })} /> : null}
    </div> : null}
  </div>;
}
