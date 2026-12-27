"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { Button } from "@/components/ui/button";
import { MuhField, MuhInput } from "@/components/ui/form-fields";
import { resolveInitialAppPath } from "@/lib/auth/routing";
import { safeAppNext } from "@/lib/auth/next-path";
import { createClient } from "@/lib/supabase/client";
import { useLocale } from "@/context/locale-context";
import { signInWithGoogle as startGoogle } from "@/lib/auth/google";
import { logProduct } from "@/lib/product-events";

type Lang = "en" | "te" | "hi";

const AUTH_COPY: Record<
  Lang,
  {
    eyebrow: string;
    title: string;
    sub: string;
    emailLabel: string;
    passLabel: string;
    submit: string;
    signingIn: string;
    useEmail: string;
    back: string;
  }
> = {
  en: {
    eyebrow: "Welcome back",
    title: "Cross-check your past. Know your pattern.",
    sub: "Sign in to open your personal calendar, chart, and past cross-check.",
    emailLabel: "Email address",
    passLabel: "Password",
    submit: "Sign in",
    signingIn: "Signing in…",
    useEmail: "Sign in with email",
    back: "Back to Welcome",
  },
  te: {
    eyebrow: "మళ్ళీ స్వాగతం",
    title: "మీ గతాన్ని సరిచూసుకోండి. మీ స్వభావాన్ని తెలుసుకోండి.",
    sub: "మీ వ్యక్తిగత క్యాలెండర్, జాతకం మరియు గత మలుపులను చూడటానికి సైన్ ఇన్ చేయండి.",
    emailLabel: "ఇమెయిల్",
    passLabel: "పాస్‌వర్డ్",
    submit: "సైన్ ఇన్ చేయండి",
    signingIn: "సైన్ ఇన్ అవుతోంది…",
    useEmail: "ఇమెయిల్‌తో సైన్ ఇన్ చేయండి",
    back: "వెల్‌కమ్ పేజీకి వెళ్ళండి",
  },
  hi: {
    eyebrow: "वापसी पर स्वागत है",
    title: "अपने अतीत को जाँचिए। अपने पैटर्न को समझिए।",
    sub: "अपना व्यक्तिगत कैलेंडर, कुंडली और अतीत का क्रॉस-चेक खोलने के लिए साइन इन कीजिए।",
    emailLabel: "ईमेल पता",
    passLabel: "पासवर्ड",
    submit: "साइन इन करें",
    signingIn: "साइन इन हो रहा है…",
    useEmail: "ईमेल से साइन इन करें",
    back: "स्वागत पृष्ठ पर लौटें",
  },
};

export default function AuthPage() {
  const { locale } = useLocale();
  const lang: Lang = locale === "te" || locale === "hi" ? locale : "en";
  const c = AUTH_COPY[lang];
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = safeAppNext(params.get("next"));
  const urlError = params.get("error");
  const urlErrorDesc = params.get("error_description");

  const [busy, setBusy] = useState(false);
  const [showEmail, setShowEmail] = useState(() => params.get("method") === "email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(() => {
    if (urlErrorDesc) return decodeURIComponent(urlErrorDesc);
    if (urlError === "provider_not_enabled") {
      return "Google sign-in is not configured yet.";
    }
    return urlError ? decodeURIComponent(urlError) : null;
  });

  useEffect(() => {
    void (async () => {
      const supabase = createClient();
      if (!supabase) return;

      if (typeof window !== "undefined" && window.location.hash.includes("access_token")) {
        router.replace(`/auth/finish?next=${encodeURIComponent(nextPath)}${window.location.hash}`);
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        if (params.get("method") !== "email" && !urlError && !urlErrorDesc) {
          router.replace(`/welcome?next=${encodeURIComponent(nextPath)}`);
        }
        return;
      }
      const dest = await resolveInitialAppPath(supabase, nextPath);
      router.replace(dest);
    })();
  }, [router, nextPath, params, urlError, urlErrorDesc]);

  async function signInWithGoogle() {
    setBusy(true);
    setError(null);
    logProduct("signin_click", { surface: "auth", from: "google" });
    const err = await startGoogle(nextPath);
    if (err) {
      setError(err);
      setBusy(false);
    }
  }

  async function signInWithEmail(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setBusy(true);
    setError(null);
    const supabase = createClient();
    if (!supabase) {
      setError("Supabase not configured.");
      setBusy(false);
      return;
    }
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (err) {
      setError(err.message);
      setBusy(false);
      return;
    }
    const dest = await resolveInitialAppPath(supabase, nextPath);
    router.replace(dest);
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center bg-canvas px-4 py-8 text-ink">
      <div className="rounded-hero border border-line bg-paper p-6 shadow-hero">
        <p className="t-eyebrow">{c.eyebrow}</p>
        <h1 className="t-h1 mt-1.5">{c.title}</h1>
        <p className="t-muted mt-2">{c.sub}</p>

        {error ? (
          <p className="mt-4 rounded-xl bg-danger-wash px-3.5 py-2.5 text-xs font-medium text-danger-ink" role="alert">
            {error}
          </p>
        ) : null}

        <div className="mt-5">
          <OAuthButtons busy={busy} onGoogle={() => void signInWithGoogle()} />
        </div>

        {showEmail ? (
          <form onSubmit={signInWithEmail} className="mt-5 space-y-3.5 border-t border-line pt-5">
            <MuhField label={c.emailLabel} htmlFor="auth-email">
              <MuhInput
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </MuhField>
            <MuhField label={c.passLabel} htmlFor="auth-password">
              <MuhInput
                id="auth-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </MuhField>
            <Button type="submit" variant="primary" disabled={busy} className="w-full min-h-12">
              {busy ? c.signingIn : c.submit}
            </Button>
          </form>
        ) : (
          <div className="mt-4 text-center">
            <Button variant="ghost" onClick={() => setShowEmail(true)}>
              {c.useEmail}
            </Button>
          </div>
        )}

        <div className="mt-4 text-center">
          <Link href={`/welcome?next=${encodeURIComponent(nextPath)}`} className="inline-flex min-h-11 items-center text-xs font-medium text-ink-tertiary hover:text-gold-text">
            ← {c.back}
          </Link>
        </div>
      </div>
    </div>
  );
}
