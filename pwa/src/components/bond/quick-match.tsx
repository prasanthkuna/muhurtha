"use client";

import { useState, type ReactNode } from "react";
import { MuhField, MuhInput } from "@/components/ui/form-fields";
import { ShareCardButton } from "@/components/share/share-button";
import { useLocale } from "@/context/locale-context";
import { useAppData } from "@/context/app-data-context";
import { v7User } from "@/lib/v7";
import type { ChartProfileSummary } from "@/lib/chart-profiles";
import { bondPost, type Band } from "@/lib/bond";
import { fill } from "@/lib/messages-bond";
import { ScoreRing } from "./score-ring";
import { emptyPerson, PersonPicker, personPayload, type PersonInput } from "./person-picker";

export type QuickResult = { total: number; band: Band; approximate: boolean; partnerName: string; input: PersonInput };

/** Free hook (in app): your chart vs. their star or date → guna total + band + share card. */
export function QuickMatch({ myName, onSave, renderExtra, hideSave = false }: { myName: string; onSave: (r: QuickResult) => void; renderExtra?: (r: QuickResult) => ReactNode; hideSave?: boolean }) {
  const { t, locale } = useLocale();
  const [name, setName] = useState("");
  const [person, setPerson] = useState<PersonInput>(emptyPerson);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [result, setResult] = useState<QuickResult | null>(null);
  const { chartProfiles, userId } = useAppData();
  const plainV7 = v7User(userId);
  // Saved family / partner charts as one-tap picks (fills the name and birth details).
  const picks = (chartProfiles ?? []).filter((c) => c.label && (c.dateOfBirth || c.nakshatra)).slice(0, 6);
  const [pickedId, setPickedId] = useState<string | null>(null);

  function applyPick(c: ChartProfileSummary) {
    setPickedId(c.id);
    setName(c.label);
    setMsg(null);
    const time = /^\d{1,2}:\d{2}/.test(c.exactBirthTime ?? "") ? (c.exactBirthTime ?? "").slice(0, 5) : "";
    setPerson(
      c.dateOfBirth
        ? { ...emptyPerson, mode: "date", dob: c.dateOfBirth.slice(0, 10), time }
        : { ...emptyPerson, mode: "star", nakshatra: c.nakshatra ?? "" },
    );
  }

  async function run() {
    const b = personPayload(person);
    if (!b) {
      setMsg(t("bond.quick.needInput"));
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const r = await bondPost<{ total: number; band: Band; approximate: boolean }>("match_quick", { b });
      setResult({ total: r.total, band: r.band, approximate: r.approximate, partnerName: name.trim().split(/\s+/)[0] || t("match.partner"), input: person });
    } catch (e) {
      const code = (e as { code?: string }).code;
      setMsg(code === "birth_required" ? t("bond.needBirth") : t("bond.failed"));
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <section className="rounded-3xl border border-gold-accent/30 bg-paper px-5 py-6 shadow-[0_12px_36px_rgba(119,84,31,0.08)]" data-testid="quick-result">
        <ScoreRing total={result.total} band={result.band} names={[myName, result.partnerName]} />
        {plainV7 ? null : <p className="mx-auto mt-3 max-w-xs text-center text-sm leading-relaxed text-ink-secondary">{t(`bond.bandLine.${result.band}`)}</p>}
        {result.approximate ? <p className="mt-2 text-center text-xs text-ink-tertiary">{t("bond.approx")}</p> : null}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <ShareCardButton
            type="match"
            source="bond"
            label={t("bond.shareMatch")}
            build={() => ({
              title: t(`bond.band.${result.band}`),
              value: plainV7 || result.approximate ? undefined : `${result.total} / 36`,
              approximate: result.approximate,
              body: t(`bond.bandLine.${result.band}`),
              glyph: "bond",
            })}
          />
          <button type="button" onClick={() => setResult(null)} className="min-h-10 rounded-full px-3 text-xs font-semibold text-ink-secondary">
            {t("bond.quick.again")}
          </button>
        </div>
        {hideSave ? null : <button
          type="button"
          onClick={() => onSave(result)}
          className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-gold-button px-6 text-sm font-semibold text-white shadow-sm"
          data-testid="quick-save"
        >
          {fill(t("bond.save.cta"), { name: result.partnerName })}
        </button>}
        <p className="mt-3 text-center text-xs leading-relaxed text-ink-tertiary">{t("bond.myth")}</p>
        {renderExtra ? <div className="mt-5 space-y-3">{renderExtra(result)}</div> : null}
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-[1.5rem] border border-line bg-paper shadow-card px-5 py-5" data-testid="quick-match" lang={locale}>
      <div>
        <h2 className="font-serif text-xl text-ink">{t("bond.quick.title")}</h2>
        <p className="mt-1 text-sm text-ink-secondary">{t("bond.quick.sub")}</p>
      </div>
      {picks.length ? (
        <div data-testid="quick-picks">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-tertiary">{t("bond.quickPicks")}</p>
          <div className="flex flex-wrap gap-2">
            {picks.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => applyPick(c)}
                className={
                  "min-h-10 rounded-full border px-3 text-sm " +
                  (pickedId === c.id ? "border-gold-accent bg-gold-wash text-ink" : "border-line bg-paper text-ink-secondary hover:border-gold-accent/50")
                }
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <MuhField label={t("bond.quick.partnerName")} htmlFor="qm-name">
        <MuhInput id="qm-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" maxLength={40} />
      </MuhField>
      <PersonPicker value={person} onChange={setPerson} idPrefix="qm" />
      {msg ? <p className="text-sm text-warning-ink" role="status">{msg}</p> : null}
      <button
        type="button"
        disabled={busy}
        onClick={() => void run()}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-gold-button px-6 text-sm font-semibold text-white shadow-sm disabled:opacity-60"
        data-testid="quick-cta"
      >
        {busy ? t("bond.quick.busy") : t("bond.quick.cta")}
      </button>
    </section>
  );
}
