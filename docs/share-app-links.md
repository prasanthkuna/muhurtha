# Shared card launch / release checklist

All new sender links are canonical HTTPS `https://muhurtha-app.vercel.app/s/<card-id>`.
The browser displays the selected public card, and after explicit recipient action
routes to their own You, Past, Forecast, Bond, Calendar or Ask screen. A signed-out
recipient can inspect the public card; date/time/event metadata survives sign-in
and onboarding. Calendar recommendations are recalculated using the recipient's
own city, never the sender's location. The shared event includes its selected city,
time zone and period, and exact permitted event intervals can export a UTC .ics.

Android now handles the exact canonical `/s/` URI and legacy valid `/c/` cards
through app_links. It shows the public card directly, then opens the full web
recipient experience in an Android Custom Tab. If the app is absent, an HTTPS
link opens the same public browser page. No forced Play Store redirects. Legacy
Android sender binaries receive local-only preview content and a generic welcome
link rather than a pre-consent public card. Updated Android uses the same
authenticated preview/upload renderer as the PWA. Saved private charts do not
share from native until explicit consent controls exist.

## Required before verified native App Link rollout

1. In Google Play Console, use **App integrity → App signing key certificate → SHA-256** for package `app.muhurta`. Do not use the upload certificate.
2. Set `MUHURTA_PLAY_APP_SIGNING_SHA256` on the canonical Vercel project to that exact fingerprint (comma-separated if verified multiple release key fingerprints are needed). The `/.well-known/assetlinks.json` route intentionally returns 404 if not configured. It must be publicly accessible without auth or redirect, HTTP 200 with JSON and the correct certificate.
3. Release the Android build; validate on an actual device with the Play-signed build:
   `adb shell pm verify-app-links --re-verify app.muhurta`
   and `adb shell pm get-app-links app.muhurta`.
4. Test opening a real consented share from WhatsApp, both cold launch and warm launch, installed/signed-out/signed-in/uninstalled, and verify selected card not generic home. Confirm bad ID/revoked link never reveals sender contents. Test copy, preview, cancel, image share and revocation from a test account.
5. If legacy host remains under Vercel deployment protection, old browser `/c` links cannot redirect publicly until this specific route is exposed safely. The edge handler enforces expiry/revocation before redirecting. Do not disable protection on unrelated deployments.

No release-signing fingerprint is committed or guessed in this PR; the actual
fingerprint and Android device verification are deployment gates. The browser
path is available independently.
