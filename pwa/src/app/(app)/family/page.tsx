"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/editorial/page-header";
import { cn } from "@/components/ui/cn";
import { useLocale } from "@/context/locale-context";
import { bondPost, monthLabel, type Band } from "@/lib/bond";
import { fill } from "@/lib/messages-bond";

type Phase = { slot: "now" | "next" | "later"; lord: string; theme: string };
type Member = {
  id: string;
  label: string;
  child: boolean;
  approximate: boolean;
  timing: { md: string; ad: string; next_lord: string | null; next_month: string | null } | null;
  today_tone: "supportive" | "mixed" | "rest" | null;
  match: { total: number; band: Band; emotional: string; communication: string; strengths: string[]; approximate: boolean } | null;
};
type FamilyResp = { outlook: Phase[]; members: Member[]; approximate: boolean };

const TONE_CHIP: Record<string, string> = {
  supportive: "bg-cal-good-bg text-cal-good-ink",
  mixed: "bg-cal-gold-bg text-cal-gold-ink",
  rest: "bg-cal-sacred-bg text-cal-sacred-ink",
};

export default function FamilyPage() {
  const { t, locale } = useLocale();
  const [data, setData] = useState<FamilyResp | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    bondPost<FamilyResp>("family_get").then(setData).catch((e) => setErr((e as { code?: string }).code ?? "failed"));
  }, [locale]);
  const g = (lord: string) => t(`ui.g_${lord}`);

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <PageHeader eyebrow={t("fam.eyebrow")} title={t("fam.title")} subtitle={t("fam.sub")} />
      {err ? <p className="rounded-2xl bg-warning-wash/50 px-4 py-3 text-sm text-warning-ink">{err === "birth_required" ? t("bond.needBirth") : t("bond.failed")}</p> : null}
      {!data && !err ? <div className="h-48 animate-pulse rounded-3xl bg-line/30" aria-busy="true" /> : null}
      {data ? (
        <>
          <section className="space-y-3 rounded-3xl border border-gold-accent/25 bg-paper px-5 py-5" data-testid="fam-outlook">
            <h2 className="font-serif text-xl text-ink">{t("fam.outlook")}</h2>
            {data.outlook.map((p) => (
              <div key={p.slot} className="border-l-2 border-gold-accent/50 pl-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-gold-text">{t(`fam.slot.${p.slot}`)} · {g(p.lord)}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-ink-secondary">{t(`fam.th.${p.theme}`)}</p>
              </div>
            ))}
            <p className="text-xs leading-relaxed text-ink-tertiary" data-testid="fam-note">{t("fam.outlookNote")}</p>
          </section>

          <section className="space-y-2" data-testid="fam-members">
            <h3 className="text-sm font-semibold text-gold-text">{t("fam.members")}</h3>
            {data.members.length === 0 ? (
              <div className="rounded-[1.25rem] border border-line bg-paper shadow-card px-4 py-3 text-sm text-ink-secondary">
                <p>{t("fam.noMembers")}</p>
                <Link href="/settings#charts" className="mt-1 inline-block font-semibold text-gold-text">{t("fam.addMembers")} →</Link>
              </div>
            ) : (
              data.members.map((m) => (
                <div key={m.id} className="rounded-[1.25rem] border border-line bg-paper shadow-card px-4 py-3" data-testid={`fam-member-${m.id}`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-ink">{m.label}{m.child ? <span className="ml-2 text-xs font-normal text-ink-tertiary">{t("fam.child")}</span> : null}</p>
                    {m.today_tone ? <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", TONE_CHIP[m.today_tone])}>{t("fam.today")}: {t(`cal.tone.${m.today_tone}`)}</span> : null}
                  </div>
                  {m.timing ? (
                    <>
                      <p className="mt-1 text-sm text-ink-secondary">{fill(t("fam.chapter"), { md: g(m.timing.md), ad: g(m.timing.ad) })}</p>
                      {m.timing.next_lord && m.timing.next_month ? (
                        <p className="text-xs text-ink-tertiary">{fill(t("fam.next"), { lord: g(m.timing.next_lord), month: monthLabel(m.timing.next_month, locale) })}{m.approximate ? ` · ${t("bond.approx")}` : ""}</p>
                      ) : null}
                    </>
                  ) : null}
                  {m.match ? (
                    <div className="mt-2 rounded-xl bg-gold-wash/30 px-3 py-2" data-testid="fam-pc">
                      <p className="text-xs font-semibold text-gold-text">{t("fam.pc")} · {m.match.total} / 36</p>
                      <p className="mt-0.5 text-small text-ink-secondary">{t(`bstage.emo.${m.match.emotional}`)}</p>
                      <p className="mt-0.5 text-small text-ink-secondary">{t(`bstage.com.${m.match.communication}`)}</p>
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
