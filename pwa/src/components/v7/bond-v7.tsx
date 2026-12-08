"use client";

import type { V7View } from "@/lib/v7";
import { Dot } from "@/components/celestial/marks";
import { ShareUnit } from "@/components/share/share-unit";
import { BondPro } from "./screens-pro";
import { useV7Copy, useV7Label, v7Tile, WhyChip, WhyProvider } from "./why";

/** MUH-16 v7 Bond (owner only): his love blueprint from his own chart; no scores, no other person's data. */
export function BondV7({ v }: { v: V7View }) {
  const c = useV7Copy();
  const label = useV7Label();
  const b = v.bond;
  if (!b) return null;
  return (
    <WhyProvider>
      <section className="space-y-4" data-testid="v7-bond">
        <BondPro v={v} />
        <ShareUnit source="bond" line={b.headline.text}>
        <div className="rounded-3xl border border-gold-accent/35 bg-gradient-to-br from-paper via-paper to-gold-wash/30 px-5 py-5">
          <p className={`${label} pr-9`}>{c("bondTitle")}</p>
          <h2 className="mt-1 font-serif text-[22px] leading-snug text-ink">{b.headline.text} <WhyChip why={b.headline.why} /></h2>
          <p className="mt-3 text-[13px] font-semibold text-ink-tertiary">{c("needs")}</p>
          <p className="mt-0.5 text-[15px] leading-relaxed text-ink-secondary">{b.needs.text} <WhyChip why={b.needs.why} /></p>
        </div>
        </ShareUnit>
        <div className={v7Tile}>
          <p className={label}>{c("click")}</p>
          <ul className="mt-2 space-y-2.5">
            {b.click.map((x, i) => (
              <li key={i}>
                <p className="flex items-center gap-2 text-[14px] font-semibold text-ink"><Dot tone="good" />{x.label}</p>
                <p className="text-[15px] leading-relaxed text-ink-secondary">{x.text} <WhyChip why={x.why} /></p>
              </li>
            ))}
          </ul>
        </div>
        <ShareUnit source="bond" line={`${b.rub.text} ${b.rub.fix}`}>
        <div className={v7Tile}>
          <p className={`${label} pr-9`}>{c("rub")}</p>
          <p className="mt-1 flex items-center gap-2 text-[14px] font-semibold text-ink"><Dot tone="weak" />{b.rub.label}</p>
          <p className="text-[15px] leading-relaxed text-ink-secondary">{b.rub.text} <WhyChip why={b.rub.why} /></p>
          <p className="mt-1 text-sm text-ink"><span className="font-semibold text-gold-text">{c("fix")}: </span>{b.rub.fix}</p>
        </div>
        </ShareUnit>
      </section>
    </WhyProvider>
  );
}

const BAND_PLAIN = {
  en: {
    very_easy: ["Flows easily", "A lot just clicks between you. Keep the small rituals going."],
    good: ["A good match", "A solid base. A few things need patience, and that's where couples grow."],
    needs_care: ["Needs care", "Different wiring, not a bad match. Knowing where you differ is half the work."],
  },
  te: {
    very_easy: ["చాలా సహజంగా కలుస్తారు", "మీ ఇద్దరి మధ్య చాలా విషయాలు ఇట్టే కలిసిపోతాయి. చిన్న అలవాట్లు అలాగే కొనసాగించండి."],
    good: ["మంచి పొంతన", "పునాది గట్టిగా ఉంది. కొన్ని విషయాల్లో ఓపిక కావాలి, జంట ఎదిగేది అక్కడే."],
    needs_care: ["కాస్త శ్రద్ధ కావాలి", "స్వభావాలు వేరు, అంతే; చెడ్డ జోడీ కాదు. తేడా ఎక్కడో తెలిస్తే సగం పని అయిపోయినట్టే."],
  },
} as const;

/** Owner replacement for the score ring: the plain band, tucked into a "for the elders" section. */
export function PlainBandV7({ band, names, locale }: { band: string; names?: [string, string]; locale: string }) {
  const c = useV7Copy();
  const t = (locale === "te" ? BAND_PLAIN.te : BAND_PLAIN.en) as Record<string, readonly [string, string]>;
  const [head, line] = t[band] ?? t.good;
  return (
    <div className="text-center" data-testid="v7-plain-band">
      {names ? <p className="text-sm font-semibold text-ink-secondary">{names[0]} · {names[1]}</p> : null}
      <p className="mt-1 font-serif text-[22px] text-ink">{head}</p>
      <details className="mx-auto mt-2 max-w-xs rounded-2xl border border-line px-3 py-2 text-left">
        <summary className="cursor-pointer text-[13px] font-semibold text-gold-text">{c("elders")}</summary>
        <p className="mt-1 text-[14px] leading-relaxed text-ink-secondary">{line}</p>
      </details>
    </div>
  );
}
