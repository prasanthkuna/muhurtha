"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { bondPost, PENDING_INVITE_KEY } from "@/lib/bond";
import { fill } from "@/lib/messages-bond";

/** After sign-in / onboarding, finish a partner invite opened from /join/<token>. */
export function PendingInviteAccept() {
  const { userId } = useAppData();
  const { t } = useLocale();
  const router = useRouter();
  const [note, setNote] = useState<string | null>(null);
  const inFlight = useRef(false);
  useEffect(() => {
    if (!userId || inFlight.current) return;
    let token: string | null = null;
    try {
      token = sessionStorage.getItem(PENDING_INVITE_KEY);
      // Retire old persistent bearer tokens. Only newly consented same-tab invites are accepted.
      localStorage.removeItem(PENDING_INVITE_KEY);
    } catch {
      return;
    }
    if (!token) return;
    inFlight.current = true;
    void (async () => {
      try {
        const r = await bondPost<{ partner_name: string }>("partner_invite_accept", { token });
        sessionStorage.removeItem(PENDING_INVITE_KEY);
        setNote(fill(t("join.accepted"), { name: r.partner_name }));
        router.push("/bond?src=invite");
      } catch (e) {
        const code = (e as { code?: string }).code ?? "";
        if (["invite_invalid", "invite_expired", "invite_own", "already_linked"].includes(code)) {
          sessionStorage.removeItem(PENDING_INVITE_KEY);
          setNote(t(code === "invite_own" ? "join.own" : code === "already_linked" ? "join.already" : code === "invite_expired" ? "join.expired" : "join.invalid"));
        } else { setNote(t("bond.failed")); }
      } finally { inFlight.current = false; }
    })();
  }, [userId, router, t]);
  if (!note) return null;
  return (
    <div className="mb-3 rounded-2xl border border-gold-accent/30 bg-gold-wash/50 px-4 py-3 text-sm text-ink" role="status" onClick={() => setNote(null)}>
      {note}
    </div>
  );
}
