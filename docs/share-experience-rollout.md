# Muhūrta share experience rollout

## Purpose
Share one useful, consented snapshot; show the correct public result to the recipient;
let them explore their corresponding own reading. No forced installation or ordinary-profile
data disclosure. Chart export requires reliable exact inputs and explicit review; selections from
other saved charts are suppressed. Ask excerpts start empty. Treat privacy checks as conservative
guards, not a guarantee of full anonymity. Public links are bearer capabilities, not private messages.

## Release ordering
1. Validate additive share migration in disposable PostgreSQL/staging. Verify owner-only RLS,
   projection, one-way revocation, active snapshot deduplication, expired/revoked legacy links,
   and removal of owner/profile metadata.
2. Deploy shared edge API/legacy preview alongside the PWA. Test current and old links; keep
   both compatible. Never run this migration against production from the PR.
3. Validate signed-out and signed-in routes, OAuth, onboarding, WhatsApp preview/copy, native
   sheet, mobile download, link management and revoke. Use synthetic accounts. No real readings,
   names, questions or birth dates in publicly shared test fixtures.
4. Configure Android App Links with verified Play App Signing SHA-256; verify on physical
   cold and warm Android app, browser-only Android, iOS Safari/standalone and desktop.
5. Test English, Telugu and Hindi, 320/360/390/768 px, approximate birth inputs and Bond,
   event city/timezone, date-only cards, revoked links and service failures.

## Funnel, not vanity shares
Instrument share_opened → share_published → share_action → share_landing_view →
teaser_result / onboarding_submit → reading_ready. Use only structured type/source,
locale, channel and anonymous/card identifiers; never the content or birth fields.
An OS share-sheet success is a handoff, not proof of message delivery. A public image
may be saved/forwarded separately; link revocation cannot recall existing screenshots or
social-network caches. Deduplicate counts by card and anonymous visitor. Report by type
and locale, completed referred reading as north-star metric. Establish baseline first.

## Verification
- Private preview does not create database rows; only explicit publishing invokes POST /api/share.
- Copy and WhatsApp share the exact canonical link; native image share uses prepared image.
- Failed revocation keeps the current valid state; successful revocation removes public access.
- Old URLs resolve through the same access policy.
- No production database changes or push delivery performed by this PR.
