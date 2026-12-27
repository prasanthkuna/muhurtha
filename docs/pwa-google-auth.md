# PWA Google sign-in (production)

## 1. Google Cloud OAuth client (Web)

1. [Google Cloud Console](https://console.cloud.google.com/) → your project → **APIs & Services**.
2. **OAuth consent screen** — configure (Testing + add `you@example.com` as test user until published).
3. **Credentials → Create OAuth client ID → Web application**
   - **Authorized JavaScript origins**
     - `https://muhurtha-app.vercel.app`
     - `https://pwa-lyart-phi.vercel.app` (old address)
     - `http://localhost:3000`
   - **Authorized redirect URIs** (Supabase — not Vercel):
     - `https://kdngizqrybkrckvphyin.supabase.co/auth/v1/callback`
4. Copy **Client ID** and **Client secret**, or **Download JSON** (keep under `pwa/` — `client_secret_*.json` is gitignored).

## 2. Supabase → Authentication → Providers → Google

- Enable **Sign in with Google**.
- Paste **Client ID** into **Client IDs**.
- Paste **Client secret**.
- Save.

## 3. Supabase → Authentication → URL configuration

- **Site URL:** `https://muhurtha-app.vercel.app`
- **Redirect URLs:** `https://muhurtha-app.vercel.app/**`, `https://pwa-lyart-phi.vercel.app/**` (old installed app), `http://localhost:3000/**`

## 4. Map Gmail to an existing phone user

Find the existing user under **Authentication → Users**.

The account email is set to **`you@example.com`** on that auth user so Google can link to the same row.

In **Authentication → Providers → Google**, enable **Automatic linking** (same verified email merges into one user) if available in your dashboard.

First Google sign-in with `you@example.com` should attach a `google` identity to the existing user — not create a duplicate. Confirm under **Authentication → Users** (one user, providers: phone + google).

## 5. Push config (after Google Cloud credentials exist)

```powershell
# From downloaded JSON (recommended — no secrets on the command line)
.\scripts\setup-pwa-google-auth.ps1 `
  -GoogleClientJsonPath "pwa\client_secret_YOUR_CLIENT_ID.apps.googleusercontent.com.json"

# Or paste ID + secret manually
.\scripts\setup-pwa-google-auth.ps1 `
  -GoogleClientId "YOUR_CLIENT_ID.apps.googleusercontent.com" `
  -GoogleClientSecret "YOUR_CLIENT_SECRET"
```

This runs `supabase config push` with `GOOGLE_OAUTH_*` env vars (see `supabase/config.toml`).

## 6. Verify (Chrome DevTools)

1. Open https://muhurtha-app.vercel.app/welcome
2. **Continue with Google** → Google account picker → allow.
3. Land on **Today** (existing birth input) with the existing display name.
4. **Decode** — no duplicate identity paragraph; **Your natal luck** strip visible.
5. **Network:** `POST /api/engine` with `birth_pack_get` → 200, `natal_luck` in JSON.
6. **Application → Local Storage** — `muhurtha_birth_pack_v1` after first load.

If authorize URL returns **400**, Google client ID/secret are still empty in Supabase.

### Console noise (usually not the PWA)

| Message | Source |
|---------|--------|
| `inject.js` / `contentscript.js`, `ObjectMultiplex`, `MaxListenersExceededWarning` | Browser extensions (e.g. wallet, password managers) |
| `message channel closed before a response was received` | Extension content scripts on OAuth redirect pages |
| **`PKCE code verifier not found in storage`** | Real auth bug — fixed by server `auth/callback/route.ts` (deploy latest PWA) |

Sign in again from `/welcome` after deploy; do not bookmark `/auth/callback` without a `?code=`.
