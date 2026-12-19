"use client";

import { useState } from "react";
import { Check, ChevronDown, ChevronUp, Clock, Copy, Share2, Sparkles } from "lucide-react";
import type { AskBlocks as AskBlocksType, AskSlotBlock } from "@/lib/ask-stream";
import { savePlan } from "@/lib/saved-plans";

type CopyPack = {
  bestSlots: string;
  lockRemind: string;
  locked: string;
  activeDasha: string;
  proofTitle: string;
  copy: string;
  copied: string;
  share: string;
  shared: string;
  lagna: string;
  moon: string;
  star: string;
  dasha: string;
  date: string;
  tools: string;
};

const COPY: Record<"en" | "te" | "hi", CopyPack> = {
  en: {
    bestSlots: "Bookable Muhurta Slots",
    lockRemind: "Lock & Remind",
    locked: "Locked",
    activeDasha: "Active Dasha",
    proofTitle: "Chart & calculation proof",
    copy: "Copy",
    copied: "Copied",
    share: "Share",
    shared: "Shared",
    lagna: "Lagna",
    moon: "Moon",
    star: "Birth star",
    dasha: "Dasha",
    date: "Date",
    tools: "Engine checks",
  },
  te: {
    bestSlots: "శుభ ముహూర్త సమయాలు",
    lockRemind: "లాక్ & రిమైండ్",
    locked: "లాక్ అయింది",
    activeDasha: "ప్రస్తుత దశ",
    proofTitle: "జాతక & గణన ఆధారాలు",
    copy: "కాపీ",
    copied: "కాపీ అయింది",
    share: "షేర్",
    shared: "షేర్ అయింది",
    lagna: "లగ్నం",
    moon: "చంద్ర రాశి",
    star: "జన్మ నక్షత్రం",
    dasha: "దశ",
    date: "తేదీ",
    tools: "ఇంజిన్ తనిఖీలు",
  },
  hi: {
    bestSlots: "शुभ मुहूर्त समय",
    lockRemind: "लॉक और रिमाइंड",
    locked: "लॉक हो गया",
    activeDasha: "वर्तमान दशा",
    proofTitle: "कुंडली और गणना प्रमाण",
    copy: "कॉपी",
    copied: "कॉपी हुआ",
    share: "शेयर",
    shared: "शेयर हुआ",
    lagna: "लग्न",
    moon: "चंद्र राशि",
    star: "जन्म नक्षत्र",
    dasha: "दशा",
    date: "तारीख",
    tools: "इंजन जांच",
  },
};

export function AskBlocksView({
  blocks,
  answerText,
  locale,
  cityLabel,
  onFollowup,
}: {
  blocks: AskBlocksType;
  answerText: string;
  locale: "en" | "te" | "hi";
  cityLabel: string;
  onFollowup: (q: string) => void;
}) {
  const c = COPY[locale] ?? COPY.en;
  const [lockedKeys, setLockedKeys] = useState<Record<string, boolean>>({});
  const [proofOpen, setProofOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);

  const handleLockSlot = (slot: AskSlotBlock) => {
    const key = `${slot.date}-${slot.start}-${slot.end}`;
    savePlan({
      purposeType: slot.code,
      purposeLabel: slot.label,
      eventDate: slot.date,
      cityLabel: cityLabel || "Local",
      windowStart: slot.start,
      windowEnd: slot.end,
      method: "ask_pro_slot",
    });
    setLockedKeys((prev) => ({ ...prev, [key]: true }));
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(answerText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* ignore */ }
  };

  const handleShare = async () => {
    const clean = answerText.replace(/[#*_\`]+/g, "").slice(0, 1200);
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: "Muhūrta", text: `${clean}\n\n— Muhūrta` });
        setShared(true);
        setTimeout(() => setShared(false), 1800);
        return;
      }
      await navigator.clipboard.writeText(`${clean}\n\n— Muhūrta`);
      setShared(true);
      setTimeout(() => setShared(false), 1800);
    } catch { /* user cancelled */ }
  };

  return (
    <div className="mt-3 space-y-3">
      {blocks.slots.length > 0 ? (
        <div className="rounded-2xl border border-line bg-paper p-3">
          <p className="t-eyebrow mb-2 flex items-center gap-1.5 text-gold-text">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {c.bestSlots}
          </p>
          <div className="space-y-2">
            {blocks.slots.map((slot) => {
              const key = `${slot.date}-${slot.start}-${slot.end}`;
              const isLocked = Boolean(lockedKeys[key]);
              return (
                <div
                  key={key}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-ink">
                        {slot.start} – {slot.end}
                      </span>
                      <span
                        className={
                          slot.kind === "peak"
                            ? "rounded-full border border-cal-gold-border bg-cal-gold-bg px-2 py-0.5 text-xs font-medium text-cal-gold-ink"
                            : "rounded-full border border-cal-good-border bg-cal-good-bg px-2 py-0.5 text-xs font-medium text-cal-good-ink"
                        }
                      >
                        {slot.score}/100
                      </span>
                    </div>
                    <p className="text-xs text-muted">
                      {slot.label} · {slot.date}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLockSlot(slot)}
                    disabled={isLocked}
                    className={
                      isLocked
                        ? "inline-flex items-center gap-1 rounded-full border border-cal-good-border bg-cal-good-bg px-3 py-1.5 text-xs font-semibold text-cal-good-ink"
                        : "inline-flex items-center gap-1 rounded-full border border-gold bg-gold-wash px-3 py-1.5 text-xs font-semibold text-gold-text transition hover:opacity-90"
                    }
                  >
                    {isLocked ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                    {isLocked ? c.locked : c.lockRemind}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {blocks.dasha ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-sunken/70 px-3 py-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1 font-semibold text-ink">
            <Sparkles className="h-3.5 w-3.5 text-gold-text" aria-hidden="true" />
            {c.activeDasha}:
          </span>
          <span className="font-medium text-ink">
            {blocks.dasha.md} MD → {blocks.dasha.ad} AD
            {blocks.dasha.pd ? ` → ${blocks.dasha.pd} PD` : ""}
          </span>
          <span className="text-muted">({blocks.dasha.adTo})</span>
          {blocks.dasha.transitCue ? (
            <span className="truncate text-gold-text">· {blocks.dasha.transitCue}</span>
          ) : null}
        </div>
      ) : null}

      {blocks.proof ? (
        <div>
          <button
            type="button"
            onClick={() => setProofOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1 text-xs font-medium text-muted transition hover:border-line-strong hover:text-ink"
          >
            <span>{c.proofTitle}</span>
            {proofOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
          {proofOpen ? (
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-xl border border-line bg-paper p-3 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-muted">{c.lagna}</dt>
                <dd className="font-medium text-ink">{blocks.proof.lagna}</dd>
              </div>
              <div>
                <dt className="text-muted">{c.moon}</dt>
                <dd className="font-medium text-ink">{blocks.proof.moonSign}</dd>
              </div>
              <div>
                <dt className="text-muted">{c.star}</dt>
                <dd className="font-medium text-ink">{blocks.proof.nakshatra}</dd>
              </div>
              <div>
                <dt className="text-muted">{c.dasha}</dt>
                <dd className="font-medium text-ink">{blocks.proof.activeDasha}</dd>
              </div>
              <div>
                <dt className="text-muted">{c.date}</dt>
                <dd className="font-medium text-ink">{blocks.proof.targetDate}</dd>
              </div>
              {blocks.proof.toolsCalled.length > 0 ? (
                <div className="col-span-2 sm:col-span-3">
                  <dt className="text-muted">{c.tools}</dt>
                  <dd className="font-mono text-xs text-ink">{blocks.proof.toolsCalled.join(", ")}</dd>
                </div>
              ) : null}
            </dl>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1 text-xs font-medium text-muted transition hover:border-line-strong hover:text-ink"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-cal-good-ink" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? c.copied : c.copy}
        </button>
        <button
          type="button"
          onClick={handleShare}
          className="btn-share inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1 text-xs font-medium text-muted transition hover:border-line-strong hover:text-ink"
        >
          {shared ? <Check className="h-3.5 w-3.5 text-cal-good-ink" /> : <Share2 className="h-3.5 w-3.5" />}
          {shared ? c.shared : c.share}
        </button>
      </div>

      {blocks.followups.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {blocks.followups.slice(0, 3).map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onFollowup(q)}
              className="rounded-xl border border-line bg-paper px-3 py-1.5 text-left text-xs text-ink transition hover:border-gold hover:bg-gold-wash/40"
            >
              {q}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
