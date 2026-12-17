"use client";

import type { FormEvent, KeyboardEvent } from "react";
import { ArrowUp, Briefcase, Coins, Heart, Hourglass, FlowerLotus } from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";
import type { AppLocale } from "@/lib/locale";
import { cn } from "@/components/ui/cn";

export type IntentId = "career" | "money" | "relationships" | "timing" | "remedies";

type IntentCopy = { label: string; q: string };

/** Short chip label + the full question it asks, per language. Telugu uses the polite register. */
const INTENTS: Record<AppLocale, Record<IntentId, IntentCopy>> = {
  en: {
    career: { label: "Career", q: "How does my career look right now, and what should I focus on?" },
    money: { label: "Money", q: "How does money look for me this year, and what helps it grow?" },
    relationships: { label: "Relationships", q: "What should I know about my relationships in this period?" },
    timing: { label: "Timing", q: "Which weeks are best for me to start something important?" },
    remedies: { label: "Remedies", q: "Which simple traditional practices suit my chart right now?" },
  },
  te: {
    career: { label: "కెరీర్", q: "ఇప్పుడు నా కెరీర్ ఎలా ఉంది, దేనిపై దృష్టి పెట్టాలో చెప్పండి." },
    money: { label: "ధనం", q: "ఈ ఏడాది నాకు ధన విషయాలు ఎలా ఉంటాయి, ఏది సహాయపడుతుందో చెప్పండి." },
    relationships: { label: "బంధాలు", q: "ఈ కాలంలో నా బంధాల గురించి ఏమి తెలుసుకోవాలో చెప్పండి." },
    timing: { label: "సమయం", q: "ముఖ్యమైన పని మొదలుపెట్టడానికి ఏ వారాలు బాగుంటాయో చెప్పండి." },
    remedies: { label: "పరిహారాలు", q: "ఇప్పుడు నా జాతకానికి సరిపోయే సులభమైన సంప్రదాయ పద్ధతులు ఏవో చెప్పండి." },
  },
  hi: {
    career: { label: "करियर", q: "अभी मेरा करियर कैसा है, और मुझे किस पर ध्यान देना चाहिए?" },
    money: { label: "धन", q: "इस साल मेरे लिए धन की स्थिति कैसी है, और क्या मदद करेगा?" },
    relationships: { label: "रिश्ते", q: "इस समय मुझे अपने रिश्तों के बारे में क्या जानना चाहिए?" },
    timing: { label: "समय", q: "कोई ज़रूरी काम शुरू करने के लिए कौन से सप्ताह सबसे अच्छे हैं?" },
    remedies: { label: "उपाय", q: "अभी मेरी कुंडली के लिए कौन सी सरल पारंपरिक साधनाएँ ठीक रहेंगी?" },
  },
};

const ICONS: Record<IntentId, Icon> = { career: Briefcase, money: Coins, relationships: Heart, timing: Hourglass, remedies: FlowerLotus };
const ORDER: IntentId[] = ["career", "money", "relationships", "timing", "remedies"];

/** One-tap topic chips; each asks a ready-made question in the reader's language. */
export function IntentChips({ locale, disabled, onPick, className }: { locale: AppLocale; disabled?: boolean; onPick: (question: string) => void; className?: string }) {
  const copy = INTENTS[locale] ?? INTENTS.en;
  return (
    <div className={cn("-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]", className)} role="group" data-testid="ask-intents">
      {ORDER.map((id) => {
        const I = ICONS[id];
        return (
          <button
            key={id}
            type="button"
            disabled={disabled}
            onClick={() => onPick(copy[id].q)}
            data-testid={`ask-intent-${id}`}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-paper px-3.5 py-2 text-sm font-medium text-ink-secondary shadow-card ring-1 ring-line transition active:scale-[0.97] disabled:opacity-50"
          >
            <I size={16} weight="duotone" className="text-gold-text" aria-hidden />
            {copy[id].label}
          </button>
        );
      })}
    </div>
  );
}

/** Mobile composer: one rounded field with a round send button, sticky above the tab bar. */
export function AskComposer({
  value, onChange, onSubmit, busy, placeholder, sendLabel, intents,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  busy: boolean;
  placeholder: string;
  sendLabel: string;
  intents?: React.ReactNode;
}) {
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };
  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (!busy) event.currentTarget.form?.requestSubmit();
    }
  };
  return (
    <form
      className="sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 -mx-4 space-y-2 bg-canvas/95 px-4 pb-2 pt-3 backdrop-blur [html[data-kb=open]_&]:bottom-0"
      onSubmit={submit}
    >
      {intents}
      <div className="flex items-end gap-2 rounded-[1.75rem] bg-paper p-1.5 pl-4 shadow-card ring-1 ring-line focus-within:ring-2 focus-within:ring-gold-text/30">
        <textarea
          rows={value.length > 90 ? 4 : 1}
          id="ask-input"
          aria-label={placeholder}
          onKeyDown={onKey}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          enterKeyHint="send"
          onFocus={(e) => {
            const el = e.currentTarget;
            // Keep the composer visible above the on-screen keyboard.
            window.setTimeout(() => el.scrollIntoView({ block: "nearest", behavior: "smooth" }), 250);
          }}
          className="max-h-40 min-h-10 min-w-0 flex-1 resize-none bg-transparent py-2 text-base text-ink outline-none placeholder:text-ink-tertiary"
        />
        <button
          type="submit"
          disabled={busy || !value.trim()}
          aria-label={sendLabel}
          data-testid="ask-send"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-gold-button text-white transition active:scale-95 disabled:opacity-40"
        >
          <ArrowUp size={18} weight="bold" aria-hidden />
        </button>
      </div>
    </form>
  );
}
