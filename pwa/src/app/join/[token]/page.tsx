"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { NavagrahaWheel } from "@/components/shell/navagraha-loader";
import { PublicShell } from "@/components/bond/public-shell";
import { useLocale } from "@/context/locale-context";
import { PENDING_INVITE_KEY } from "@/lib/bond";
import { LOCALE_STORAGE_KEY, normalizeLocale } from "@/lib/locale";
import { fill } from "@/lib/messages-bond";
import { createClient } from "@/lib/supabase/client";
import { resolveInitialAppPath } from "@/lib/auth/routing";
import { Dot } from "@/components/celestial/marks";

type Preview = { inviter: string; partner_name: string; expired: boolean; language: string };

export default function JoinPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { t, locale, previewLocale } = useLocale();
  const consent = { en: "Accepting connects the account you sign in with to this person. Continue only if this invitation was meant for you.", te: "మీరు సైన్ ఇన్ చేసే అకౌంట్ ఈ వ్యక్తితో లింక్ అవుతుంది. ఈ ఆహ్వానం మీకే అయితే కొనసాగండి.", hi: "स्वीकार करने पर आपका साइन-इन किया हुआ खाता इस व्यक्ति से जुड़ जाएगा। निमंत्रण आपके लिए हो तभी आगे बढ़ें।" }[locale];
  const [error, setError] = useState(false);
  const [p, setP] = useState<Preview | null>(null);
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 2600);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    fetch(`/api/public/invite?token=${encodeURIComponent(token)}`)
      .then(async (r) => {
        if (!r.ok) throw new Error("bad");
        const j = (await r.json()) as Preview;
        setP(j);
        try { if (!localStorage.getItem(LOCALE_STORAGE_KEY)) previewLocale(normalizeLocale(j.language)); } catch { previewLocale(normalizeLocale(j.language)); }
      })
      .catch(() => setBad(true));
  }, [token, previewLocale]);

  async function accept() {
    if (!p || p.expired) return;
    setBusy(true);
    setError(false);
    const next = "/bond?src=invite";
    try {
      // Explicit consent, same-tab continuation across sign-in/onboarding. Do not put the
      // bearer invitation token in an OAuth next query, an analytics event or shared result.
      sessionStorage.setItem(PENDING_INVITE_KEY, token);
      const supabase = createClient();
      const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
      router.push(data.session && supabase
        ? await resolveInitialAppPath(supabase, next)
        : "/welcome?next=" + encodeURIComponent(next));
    } catch {
      setBusy(false); setError(true);
    }
  }

  return (
    <PublicShell>
      <section className="rounded-3xl border border-gold-accent/30 bg-paper px-6 py-8 text-center shadow-[0_12px_36px_rgba(119,84,31,0.08)]" data-testid="join-page">
        <div className="mx-auto h-24 w-24"><NavagrahaWheel active={tick} /></div>
        <p className="mt-4 text-xs font-semibold uppercase tracking-[0.16em] text-gold-text">{t("join.eyebrow")}</p>
        {bad ? (
          <p className="mt-3 text-base text-ink">{t("join.invalid")}</p>
        ) : !p ? (
          <p className="mt-3 text-sm text-ink-tertiary">…</p>
        ) : p.expired ? (
          <p className="mt-3 text-base text-ink">{t("join.expired")}</p>
        ) : (
          <>
            <h1 className="mt-2 font-serif text-display leading-tight text-ink">{fill(t("join.title"), { name: p.inviter })}</h1>
            <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-ink-secondary">{t("join.sub")}</p>
            <ul className="mx-auto mt-5 max-w-xs space-y-2 text-left text-sm text-ink">
              {(["join.point1", "join.point2", "join.point3"] as const).map((k) => (
                <li key={k} className="flex items-center gap-2"><Dot tone="gold" />{t(k)}</li>
              ))}
            </ul>
            <p className="mt-4 rounded-xl bg-sunken p-3 text-sm text-ink">{consent}</p>
            {error && <p className="mt-2 text-sm text-danger-ink" role="alert">{t("bond.failed")}</p>}
            <button type="button" disabled={busy} onClick={() => void accept()} className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-gold-button text-sm font-semibold text-white disabled:opacity-60" data-testid="join-accept">
              {busy ? t("join.accepting") : t("join.cta")}
            </button>
          </>
        )}
      </section>
    </PublicShell>
  );
}
