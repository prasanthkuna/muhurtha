"use client";

import { ShareUnit } from "@/components/share/share-unit";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useLocale } from "@/context/locale-context";
import { bondPost, shortDate, type Band } from "@/lib/bond";
import { nakLabel } from "@/lib/messages-bond";
import { cn } from "@/components/ui/cn";
import { useAppData } from "@/context/app-data-context";
import { v7User } from "@/lib/v7";
import { Dot } from "@/components/celestial/marks";

export const STAGES = ["single", "considering", "dating", "planning_marriage", "married"] as const;
export type Stage = (typeof STAGES)[number];

export type StageInsight = {
  stage: Stage;
  total: number;
  band: Band;
  approximate: boolean;
  emotional: string;
  communication: string;
  strengths: string[];
  friction: { id: string; softened: boolean }[];
  timing: { kind: string; dates: string[] };
  b_name?: string;
};

/** Stage picker: saved on the server; the first value is a guess from the relationship kind. */
export function useStage() {
  const [stage, setStageState] = useState<Stage | null>(null);
  useEffect(() => {
    bondPost<{ stage: Stage }>("bond_stage_get").then((r) => setStageState(r.stage)).catch(() => setStageState("dating"));
  }, []);
  const setStage = useCallback((s: Stage) => {
    setStageState(s);
    void bondPost("bond_stage_set", { stage: s }).catch(() => {});
  }, []);
  return { stage, setStage };
}

export function StagePicker({ stage, onChange }: { stage: Stage | null; onChange: (s: Stage) => void }) {
  const { t } = useLocale();
  return (
    <section data-testid="bond-stage">
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-tertiary">{t("bstage.title")}</p>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="radiogroup">
        {STAGES.map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={stage === s}
            onClick={() => onChange(s)}
            className={cn("min-h-10 shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold", stage === s ? "border-ink bg-ink text-paper" : "border-line bg-paper text-ink-secondary")}
            data-testid={`bond-stage-${s}`}
          >
            {t(`bstage.${s}`)}
          </button>
        ))}
      </div>
    </section>
  );
}

/** Loads and shows the stage insight for the linked partner, a saved person, or a quick-match input. */
export function StageInsightCard({ stage, source }: { stage: Stage | null; source: { b?: Record<string, unknown> | null; partner_id?: string } | "linked" }) {
  const { t, locale } = useLocale();
  const [ins, setIns] = useState<StageInsight | null>(null);
  const [err, setErr] = useState(false);
  const key = JSON.stringify(source);
  useEffect(() => {
    if (!stage) return;
    let alive = true;
    setErr(false);
    const extra = source === "linked" ? {} : source.partner_id ? { partner_id: source.partner_id } : { b: source.b };
    bondPost<StageInsight>("bond_insight", { stage, ...extra })
      .then((r) => alive && setIns(r))
      .catch(() => alive && setErr(true));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, key]);
  if (err) return null;
  if (!ins || !stage) return <div className="h-40 animate-pulse rounded-3xl bg-line/30" data-testid="stage-insight-loading" />;
  return (
    <ShareUnit source="bond" title={t(`bstage.head.${ins.stage}`)} line={t(`bstage.emo.${ins.emotional}`)}>
    <section className="space-y-3 rounded-3xl border border-gold-accent/25 bg-paper px-5 py-5" data-testid="stage-insight">
      <h2 className="pr-9 font-serif text-xl leading-snug text-ink">{t(`bstage.head.${ins.stage}`)}</h2>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-gold-text">{t("bstage.sec.emotional")}</p>
        <p className="mt-0.5 text-sm leading-relaxed text-ink-secondary">{t(`bstage.emo.${ins.emotional}`)}</p>
      </div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-gold-text">{t("bstage.sec.communication")}</p>
        <p className="mt-0.5 text-sm leading-relaxed text-ink-secondary">{t(`bstage.com.${ins.communication}`)}</p>
      </div>
      {ins.strengths.length ? (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-success-ink">{t("bstage.sec.strengths")}</p>
          <ul className="mt-1 space-y-1">
            {ins.strengths.map((s) => <li key={s} className="border-l-2 border-success-ink/40 pl-3 text-sm text-ink-secondary">{t(`bstage.s.${s}`)}</li>)}
          </ul>
        </div>
      ) : null}
      {ins.friction.length ? (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-warning-ink">{t("bstage.sec.friction")}</p>
          <ul className="mt-1 space-y-1">
            {ins.friction.map((f) => (
              <li key={f.id} className="border-l-2 border-warning-ink/30 pl-3 text-sm text-ink-secondary">
                {t(`bstage.f.${f.id}`)}
                {f.softened ? <span className="flex items-center gap-1.5 text-xs text-success-ink"><Dot tone="good" />{t("bstage.softened")}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-gold-text">{t("bstage.sec.timing")}</p>
        <p className="mt-0.5 text-sm text-ink">{t(`bstage.t.${ins.timing.kind}`)}</p>
        <p className="mt-0.5 text-sm text-ink-secondary" data-testid="stage-timing">
          {ins.timing.dates.length ? ins.timing.dates.map((d) => shortDate(d, locale)).join(" · ") : t("bstage.t.none")}
        </p>
      </div>
      {ins.stage === "married" || ins.stage === "planning_marriage" ? (
        <Link href="/family" className="inline-block text-sm font-semibold text-gold-text underline-offset-4 hover:underline" data-testid="bond-family-link">{t("fam.open")} →</Link>
      ) : null}
      <p className="text-xs text-ink-tertiary">{t("bstage.noTime")}{ins.approximate ? ` ${t("bond.approx")}` : ""}</p>
    </section>
    </ShareUnit>
  );
}

type SavedPerson = { id: string; name: string; nakshatra: string; approximate: boolean; total: number | null; band: Band | null };

/** Several saved people, each compared against you; only their star is stored. */
export function SavedPeople({ stage, refreshKey = 0 }: { stage: Stage | null; refreshKey?: number }) {
  const { t, locale } = useLocale();
  const plainV7 = v7User(useAppData().userId);
  const [items, setItems] = useState<SavedPerson[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => {
    bondPost<{ items: SavedPerson[] }>("bond_partners_list").then((r) => setItems(r.items)).catch(() => setItems([]));
  }, []);
  useEffect(() => load(), [load, refreshKey]);
  if (!items?.length) return null;
  return (
    <section className="space-y-2" data-testid="bond-saved-people">
      <h3 className="text-sm font-semibold text-gold-text">{t("bstage.saved")}</h3>
      {items.map((p) => (
        <div key={p.id} className="rounded-[1.25rem] border border-line bg-paper shadow-card px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <button type="button" className="flex-1 text-left" onClick={() => setOpen(open === p.id ? null : p.id)} data-testid={`saved-person-${p.id}`}>
              <p className="text-sm font-semibold text-ink">{p.name}</p>
              <p className="text-xs text-ink-tertiary">{nakLabel(p.nakshatra, locale)}{p.total != null && !plainV7 ? ` · ${p.total} / 36` : ""}</p>
            </button>
            <button
              type="button"
              onClick={async () => {
                await bondPost("bond_partner_delete", { id: p.id }).catch(() => {});
                load();
              }}
              className="text-xs font-semibold text-warning-ink"
            >
              {t("bstage.remove")}
            </button>
          </div>
          {open === p.id ? <div className="mt-3"><StageInsightCard stage={stage} source={{ partner_id: p.id }} /></div> : null}
        </div>
      ))}
      <p className="text-xs text-ink-tertiary">{t("bstage.savedNote")}</p>
    </section>
  );
}

export function SavePersonButton({ name, b, onSaved }: { name: string; b: Record<string, unknown> | null; onSaved: () => void }) {
  const { t } = useLocale();
  const [state, setState] = useState<"idle" | "saved" | "full">("idle");
  if (!b) return null;
  if (state !== "idle") return <p className="text-center text-xs font-semibold text-success-ink">{state === "saved" ? t("bstage.savedOk") : t("bstage.full")}</p>;
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await bondPost("bond_partner_save", { name, b });
          setState("saved");
          onSaved();
        } catch (e) {
          setState((e as { code?: string }).code === "partners_full" ? "full" : "idle");
        }
      }}
      className="min-h-10 rounded-full border border-gold-accent/40 px-3 text-xs font-semibold text-gold-text"
      data-testid="bond-save-person"
    >
      {t("bstage.save")}
    </button>
  );
}
