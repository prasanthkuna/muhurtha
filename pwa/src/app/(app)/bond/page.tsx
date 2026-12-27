"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/editorial/page-header";
import { LoadingState } from "@/components/editorial/loading-state";
import { ShareUnit } from "@/components/share/share-unit";
import type { CardData } from "@/lib/share/card-types";
import { BondLoader } from "@/components/bond/bond-loader";
import { InviteCard } from "@/components/bond/invite-card";
import { LoveView, MatchView } from "@/components/bond/match-view";
import { MonthView } from "@/components/bond/month-view";
import { PartnerForm } from "@/components/bond/partner-form";
import { QuickMatch, type QuickResult } from "@/components/bond/quick-match";
import { personPayload } from "@/components/bond/person-picker";
import { SavedPeople, SavePersonButton, StageInsightCard, StagePicker, useStage } from "@/components/bond/stage-panel";
import { ScoreRing } from "@/components/bond/score-ring";
import { ScoreRange } from "@/components/bond/score-range";
import { TodayCard } from "@/components/bond/today-card";
import type { BirthDetailsValues } from "@/components/birth/birth-details-fields";
import { cn } from "@/components/ui/cn";
import { useAppData } from "@/context/app-data-context";
import { v7User } from "@/lib/v7";
import { BondV7 } from "@/components/v7/bond-v7";
import { useLocale } from "@/context/locale-context";
import { usePaywall } from "@/context/paywall-context";
import { bondPost, cachedBondStatus, clearBondStatus, fetchBondStatus, monthLabel, type BondStatus, type MatchFull, type MatchText, type MonthFactsView, type MonthText, type Progress } from "@/lib/bond";
import { fill } from "@/lib/messages-bond";
import { Dot } from "@/components/celestial/marks";

type Tab = "match" | "love" | "month";
const POLL_MS = 3500;

function useBondStatus(uid: string | null) {
  const [status, setStatus] = useState<BondStatus | null>(null);
  const [err, setErr] = useState<string | null>(null);
  // Last known status first (prefetched by the shell or from the previous visit), then fresh.
  useEffect(() => {
    const hit = cachedBondStatus(uid);
    if (hit) setStatus((s) => s ?? hit);
  }, [uid]);
  const load = useCallback(async (fresh = false) => {
    try {
      if (fresh) clearBondStatus(uid);
      setStatus(await fetchBondStatus(uid));
      setErr(null);
    } catch (e) {
      setErr((e as { code?: string }).code ?? "failed");
    }
  }, [uid]);
  return { status, err, load, setStatus };
}

/** Same outline as the loaded Bond screen, so the page does not jump when data lands. */
function BondSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" data-testid="bond-skeleton">
      <div className="flex gap-1 rounded-full bg-canvas p-1">
        {[0, 1, 2].map((i) => <div key={i} className="h-10 flex-1 animate-pulse rounded-full bg-line/40" />)}
      </div>
      <div className="flex items-center gap-4 rounded-[1.5rem] border border-line bg-paper shadow-card px-5 py-5">
        <div className="h-20 w-20 shrink-0 animate-pulse rounded-full bg-line/40" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-2/3 animate-pulse rounded bg-line/40" />
          <div className="h-3 w-full animate-pulse rounded bg-line/30" />
          <div className="h-3 w-5/6 animate-pulse rounded bg-line/30" />
        </div>
      </div>
      <div className="h-28 animate-pulse rounded-2xl bg-line/30" />
      <div className="h-20 animate-pulse rounded-2xl bg-line/30" />
    </div>
  );
}

function MatchPanel({ tab, initial }: { tab: "match" | "love"; initial: BondStatus }) {
  const { t } = useLocale();
  const [match, setMatch] = useState<MatchFull | undefined>(initial.match);
  const [text, setText] = useState<MatchText | null>(initial.match_text ?? null);
  const [prog, setProg] = useState<Progress | null>(initial.match_progress ?? null);
  const timer = useRef<number | null>(null);

  const pull = useCallback(async (retry = false) => {
    const r = await bondPost<{ match: MatchFull; text: MatchText | null; progress: Progress }>("match_get", retry ? { retry: true } : {});
    setMatch(r.match);
    setText(r.text);
    setProg(r.progress);
    return r;
  }, []);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      const r = await pull().catch(() => null);
      if (alive && r && r.progress.state === "generating") timer.current = window.setTimeout(() => void tick(), POLL_MS);
    };
    if (!text) void tick();
    return () => {
      alive = false;
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [pull, text]);

  if (!match) return null;
  const writing = !text && prog && (prog.state === "generating" || prog.state === "none");
  return (
    <div className="space-y-5">
      {writing ? <BondLoader pct={prog?.pct ?? 5} title={t("bond.writing")} /> : null}
      {!text && prog?.state === "failed" ? <BondLoader pct={0} failed title={t("bond.failed")} onRetry={() => void pull(true)} /> : null}
      {tab === "match" ? <MatchView match={match} text={text} /> : <LoveView match={match} text={text} />}
    </div>
  );
}

function MonthPanel({ today, requestedDate, requestedMonth }: { today: string; requestedDate?:string|null;requestedMonth?:string|null }) {
  const { t, locale } = useLocale();
  const thisMonth = today.slice(0, 7);
  const next = (() => {
    const [y, m] = thisMonth.split("-").map(Number);
    return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  })();
  const requested=requestedMonth||requestedDate?.slice(0,7);
  const unavailable=!!requested&&requested!==thisMonth&&requested!==next;
  const [month, setMonth] = useState(requested===next?next:thisMonth);
  const [facts, setFacts] = useState<MonthFactsView | null>(null);
  const [text, setText] = useState<MonthText | null>(null);
  const [prog, setProg] = useState<Progress | null>(null);
  const [err, setErr] = useState(false);
  useEffect(()=>{if(requested===thisMonth||requested===next) setMonth(requested);},[requested,thisMonth,next]);

  useEffect(() => {
    let alive = true;
    let tm: number | null = null;
    setFacts(null);
    setText(null);
    setProg(null);
    const tick = async (retry = false) => {
      try {
        const r = await bondPost<{ facts: MonthFactsView; text: MonthText | null; progress: Progress }>("bond_month_get", { month, ...(retry ? { retry: true } : {}) });
        if (!alive) return;
        setFacts(r.facts);
        setText(r.text);
        setProg(r.progress);
        if (r.progress.state === "generating") tm = window.setTimeout(() => void tick(), POLL_MS);
      } catch {
        if (alive) setErr(true);
      }
    };
    void tick();
    return () => {
      alive = false;
      if (tm) window.clearTimeout(tm);
    };
  }, [month]);

  return (
    <div className="space-y-4">
      <div className="flex gap-2" role="tablist">
        {[thisMonth, next].map((m, i) => (
          <button
            key={m}
            type="button"
            onClick={() => setMonth(m)}
            className={cn("rounded-full px-4 py-2 text-sm font-semibold", month === m ? "bg-ink text-paper" : "border border-line text-ink-secondary")}
            data-testid={`month-pick-${i}`}
          >
            {i === 0 ? t("bond.month.this") : t("bond.month.next")} · {monthLabel(m, locale, false)}
          </button>
        ))}
      </div>
      {err ? <p className="text-sm text-warning-ink">{t("bond.failed")}</p> : null}
      {!facts ? <LoadingState /> : null}
      {facts && !text && prog?.state === "generating" ? <BondLoader pct={prog.pct} title={t("bond.writingMonth")} /> : null}
      {unavailable&&<p className="rounded-2xl bg-sunken p-3 text-sm text-ink-secondary">{locale==="te"?"ఆ తేదీకి సంబంధించిన సమాచారం ఇప్పుడు అందుబాటులో లేదు.":locale==="hi"?"उस तारीख की जानकारी अब उपलब्ध नहीं है।":"That date is outside the available month guide."}</p>}
      {facts ? <MonthView facts={facts} text={text} today={today} requestedDate={requestedDate?.slice(0,7)===month?requestedDate:null} /> : null}
    </div>
  );
}

function LockedTeaser({ status, onUnlock }: { status: BondStatus; onUnlock: () => void }) {
  const { t } = useLocale();
  const m = status.match;
  return (
    <section className="space-y-5" data-testid="bond-locked">
      {m ? (
        <div className="rounded-3xl border border-gold-accent/30 bg-paper px-5 py-6">
          <ScoreRing total={m.total} band={m.band} names={[m.a_name, m.b_name]} />
          <ScoreRange match={m} className="mx-auto mt-4 max-w-xs" />
          <p className="mx-auto mt-3 max-w-xs text-center text-sm text-ink-secondary">{t(`bond.bandLine.${m.band}`)}</p>
        </div>
      ) : null}
      <div className="rounded-3xl border border-line bg-gradient-to-b from-paper to-gold-wash/40 px-5 py-5">
        <h2 className="font-serif text-xl text-ink">{t("bond.unlock.title")}</h2>
        <p className="mt-1 text-sm text-ink-secondary">{t("bond.unlock.sub")}</p>
        <ul className="mt-3 space-y-2 text-sm text-ink">
          {(["kootas", "kuja", "love", "month", "streak"] as const).map((k) => (
            <li key={k} className="flex items-center gap-2"><Dot tone="gold" />{t(`bond.unlock.${k}`)}</li>
          ))}
        </ul>
        <button type="button" onClick={onUnlock} className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-gold-button text-sm font-semibold text-white" data-testid="bond-unlock">
          {t("bond.unlock.cta")}
        </button>
      </div>
    </section>
  );
}

function prefillFrom(r: QuickResult | null): Partial<BirthDetailsValues> | undefined {
  if (!r) return undefined;
  const p = r.input;
  return {
    displayName: r.partnerName === "" ? "" : r.partnerName,
    ...(p.mode === "date" ? { dateOfBirth: p.dob, ...(p.time ? { timeMode: "exact" as const, exactTime: p.time } : {}) } : { janmaNakshatra: p.nakshatra }),
  };
}

function BondInner() {
  const params = useSearchParams();
  const { t, locale } = useLocale();
  const { openPaywall } = usePaywall();
  const { isPro, userId, views } = useAppData();
  const v7 = v7User(userId) ? views?.v7 ?? null : null;
  const { status, err, load, setStatus } = useBondStatus(userId);
  const [tab, setTab] = useState<Tab>(() => (params.get("tab") === "month" ? "month" : params.get("tab") === "love" ? "love" : "match"));
  const alertTab=params.get("src")?.startsWith("push_")?params.get("tab"):null;
  useEffect(()=>{if(alertTab==="month"||alertTab==="love"||alertTab==="match")setTab(alertTab);},[alertTab,params]);
  const [adding, setAdding] = useState<QuickResult | null | "blank">(null);
  const { stage, setStage } = useStage();
  const [savedKey, setSavedKey] = useState(0);

  useEffect(() => {
    void load();
  }, [load, isPro]);

  if (err === "birth_required" || err === "profile_required") {
    return <p className="rounded-2xl bg-warning-wash/50 px-4 py-3 text-sm text-warning-ink">{t("bond.needBirth")}</p>;
  }
  if (err) return <p className="text-sm text-warning-ink">{t("bond.failed")}</p>;
  if (!status) return <BondSkeleton />;

  const startAdd = (r: QuickResult | null) => {
    if (!status.isPro) {
      openPaywall("bond");
      return;
    }
    setAdding(r ?? "blank");
  };

  if (adding) {
    return (
      <PartnerForm
        initial={prefillFrom(adding === "blank" ? null : adding)}
        replace={Boolean(status.link)}
        onCancel={() => setAdding(null)}
        onProRequired={() => openPaywall("bond")}
        onSaved={() => {
          setAdding(null);
          setStatus(null);
          void load(true);
        }}
      />
    );
  }

  if (!status.link) {
    return (
      <div className="space-y-5">
        {v7?.bond && v7.locale === locale ? <BondV7 v={v7} /> : null}
        {/* One way in: the quick match (its result has the save button); no duplicate "Add your partner" link. */}
        <StagePicker stage={stage} onChange={setStage} />
        <QuickMatch
          myName={t("match.you")}
          onSave={(r) => startAdd(r)}
          renderExtra={(r) => (
            <>
              <StageInsightCard stage={stage} source={{ b: personPayload(r.input) }} />
              <div className="flex justify-center"><SavePersonButton name={r.partnerName} b={personPayload(r.input)} onSaved={() => setSavedKey((k) => k + 1)} /></div>
            </>
          )}
        />
        <SavedPeople stage={stage} refreshKey={savedKey} />
      </div>
    );
  }

  if (!status.access) return <LockedTeaser status={status} onUnlock={() => openPaywall("bond")} />;

  const m = status.match!;
  return (
    <div className="space-y-5">
      <ShareUnit source="bond" title={t(`bond.band.${m.band}`)} names={[m.a_name, m.b_name]} line={t(`bond.bandLine.${m.band}`)} sheet={{ type: "match", build: (): CardData | null => ({
              title: t(`bond.band.${m.band}`),
              value: v7 || m.approximate ? undefined : `${m.total} / 36`,
              approximate: m.approximate,
              body: t(`bond.bandLine.${m.band}`),
              glyph: "bond",
            }) }}>
      <section className="rounded-3xl border border-gold-accent/30 bg-paper px-5 pb-5 pt-6 shadow-[0_12px_36px_rgba(119,84,31,0.08)]" data-testid="bond-hero">
        <ScoreRing total={m.total} band={m.band} names={[m.a_name, m.b_name]} />
        <p className="mx-auto mt-3 max-w-xs text-center text-sm leading-relaxed text-ink-secondary">
          {status.match_text?.share_line ?? t(`bond.bandLine.${m.band}`)}
        </p>
        {status.link.status === "linked" ? <p className="mt-2 text-center text-xs font-medium text-success-ink">{fill(t("bond.linked"), { name: status.link.partner_name })}</p> : null}
      </section>
      </ShareUnit>

      <StagePicker stage={stage} onChange={setStage} />
      <StageInsightCard stage={stage} source="linked" />
      <TodayCard status={status} partnerName={m.b_name} />
      <InviteCard link={status.link} myName={m.a_name} onChanged={() => void load()} />

      <div className="sticky top-0 z-10 -mx-1 flex gap-1 rounded-full bg-canvas/90 p-1 backdrop-blur" role="tablist">
        {(["match", "love", "month"] as Tab[]).map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            type="button"
            onClick={() => setTab(k)}
            className={cn("min-h-10 flex-1 rounded-full text-sm font-semibold transition-colors", tab === k ? "bg-paper text-ink shadow-sm" : "text-ink-tertiary")}
            data-testid={`bond-tab-${k}`}
          >
            {t(`bond.tab.${k}`)}
          </button>
        ))}
      </div>

      {tab === "month" ? <MonthPanel today={status.today} requestedDate={alertTab==="month"?params.get("date"):null} requestedMonth={alertTab==="month"?params.get("month"):null} /> : <MatchPanel key={tab} tab={tab} initial={status} />}

      <details className="rounded-[1.5rem] border border-line bg-paper shadow-card px-4 py-3" data-testid="bond-compare-other">
        <summary className="cursor-pointer text-sm font-semibold text-gold-text">{t("bstage.save")}</summary>
        <div className="mt-3">
          <QuickMatch
            myName={t("match.you")}
            hideSave
            onSave={() => {}}
            renderExtra={(r) => (
              <>
                <StageInsightCard stage={stage} source={{ b: personPayload(r.input) }} />
                <div className="flex justify-center"><SavePersonButton name={r.partnerName} b={personPayload(r.input)} onSaved={() => setSavedKey((k) => k + 1)} /></div>
              </>
            )}
          />
        </div>
      </details>
      <SavedPeople stage={stage} refreshKey={savedKey} />

      <div className="flex justify-center gap-4 pt-4 text-xs text-ink-tertiary">
        {status.link.role === "owner" ? (
          <button type="button" onClick={() => startAdd(null)} className="underline-offset-4 hover:underline">{t("bond.changePartner")}</button>
        ) : null}
        <button
          type="button"
          onClick={async () => {
            if (!window.confirm(t("bond.unlinkConfirm"))) return;
            await bondPost("partner_unlink");
            setStatus(null);
            void load(true);
          }}
          className="underline-offset-4 hover:underline"
          data-testid="bond-unlink"
        >
          {t("bond.unlink")}
        </button>
      </div>
    </div>
  );
}

export default function BondPage() {
  const { t } = useLocale();
  return (
    <div className="mx-auto max-w-lg">
      <PageHeader eyebrow={t("bond.eyebrow")} title={t("bond.title")} subtitle={t("bond.subtitle")} className="mb-6" />
      <Suspense fallback={<BondSkeleton />}>
        <BondInner />
      </Suspense>
    </div>
  );
}
