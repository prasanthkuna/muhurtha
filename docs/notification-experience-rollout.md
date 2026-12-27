# Muhūrta notifications: safety, trust and useful tap destinations

## Product contract
Notifications are invitations to a useful, existing screen, not predictions of guaranteed life events. A user has two distinct controls: OS permission on this device and account/application consent for the type of alert. No automatic category opt-in because a user asked for one saved reminder or one reading-ready alert.
The recommended first prompt is a daily brief at 07:00 local time, after an actual useful result, with explicit Enable and Not now. Everything else needs an explicit choice. A saved event and a completed reading are independent opt-ins, never blanket consent. Quiet hours default to 21:30–06:30; use the selected event's timezone for event timing and the device/account preference for delivery quiet hours. Private lock-screen copy is the default; names, birth details, questions, intimate subjects, money, or health details never appear by default.

## Engineering requirements and test plan
- Read the actual birth/location schema. Validate latitude/longitude/timezone and the reliable chart facts required by a topic. Unknown birth time must not silently become noon/exact, and missing current location must not silently become Hyderabad. A traditional theme is not certainty about an event.
- Use deterministic logical event identity, provider delivery attempt identity, and a durable claim before sending. Timed opportunities expire at the actual window; delayed retries are only valid within the event TTL. A successful provider response is acceptance, not display or read.
- Concurrent workers, repeated ticks, multiple devices, and stale deliveries should not duplicate a logical inbox item or consume the wrong account's consent/cap. Provider/network outcome unknown is a different state from explicit failure. Prefer avoiding duplicate or late notifications to retrying uncertain opportunities.
- Use protected read/open handling and validate the user owns the delivery and linked resource. Retain date/period/chart/event selection through auth; expired or deleted item receives a friendly fallback. A tap must never switch to another person's profile without ownership.
- Keep notification history grouped by logical event, explicit read timestamps, unread count consistent on every screen; no fabricated success on unavailable API. Record suppression reason counts and delivery outcomes without logging sensitive content, subscription keys or click tokens.

### Verification matrix (synthetic only)
| Flow | Assertions |
|---|---|
| First permission | Not now makes no OS request; explicit Enable requests permission; denied stays disabled; existing OS grant doesn't enable other categories |
| Reading ready | One explicit request, one actual ready event, correct chart/reading, no generic routine subscription |
| Saved event | Save without reminder works; 20 minutes and evening-before independently selected; actual server confirmation; timezone/date unchanged through sign-in |
| Dispatch policy | Valid current location and birth facts; missing details fail closed; quiet hours, pause, local midnight, DST and event validity respected |
| Idempotency | Replayed cron, concurrent claims, account cap, two devices, network timeout / provider rejection, expired retry, gone subscription |
| Inbox | Device-independent logical identity, read vs click, empty vs unavailable, owner-only lookup, invalid click token cannot mutate prefs |
| Recipient | No auth / expired session→auth→same valid item; stale, revoked or wrong-account alert→friendly fallback; Android warm/cold, installed PWA and current/legacy host |
| Content | EN/TE/HI semantic equivalence, short title/two readable lines, no arbitrary free text or private detail in lock-screen copy, no false precision |
| Frontend | 320, 390, 768 px, screen-reader label and touch targets, state/error/permission status truthful |

## Rollout gates
1. Run typecheck, build, unit tests, isolated DB regression and Flutter analysis/tests. Do not apply migration or merge before review.
2. Restore a disposable staging database from schema migrations, verify API role grants and RLS; seed synthetic profiles only. Confirm service auth and protected click capabilities.
3. Run dispatcher in no-send shadow mode over 7 days of simulated clocks and then actual staging timing. Validate category counts, suppression, retry/expiry, account caps and timezones; monitor provider acceptance vs actual device receipt. Never send to real production subscriptions for testing.
4. Use explicit staging opt-in and synthetic notifications on Android/iOS/desktop; verify exact tap route in signed-in, signed-out, offline, warm/cold and installed PWA contexts. Android native delivery is a separate transport gate until supported by a verified schedule or FCM integration; do not imply PWA pushes work inside the native app.
5. Release with a small consented canary and ability to stop sending. Existing unconfirmed legacy opt-ins must not imply consent to newly enabled categories. No delivery from expired/stale backlog.

## Operations dashboard query (run against the verified staging schema first)

The following aggregate excludes message content, recipient identifiers and delivery secrets. Provider acceptance is not a display receipt. User opens are deduplicated separately.

```sql
select
  date_trunc('day', scheduled_at at time zone 'UTC') as utc_day,
  kind,
  count(distinct (profile_id, notification_key)) as logical_events,
  count(*) filter (where status = 'sending') as in_flight,
  count(*) filter (where status = 'retrying') as awaiting_retry,
  count(*) filter (where status = 'unknown') as uncertain_outcome,
  count(*) filter (where status = 'expired') as expired,
  count(*) filter (where status = 'failed') as failed,
  count(distinct (profile_id, notification_key))
    filter (where accepted_at is not null) as provider_accepted,
  count(distinct (profile_id, notification_key))
    filter (where clicked_at is not null) as tapped,
  count(distinct (profile_id, notification_key))
    filter (where read_at is not null) as acknowledged_in_app
from public.push_deliveries
where scheduled_at >= now() - interval '7 days'
group by 1, 2
order by 1 desc, 2;
```

Review the dispatch dry-run's suppression reason counters alongside this query. Investigate stale leases, duplicate suppression spikes, incorrect location/uncertainty coverage, timeouts and rejected subscriptions; never optimize click-through at the expense of consent or correctness. Compare a new version only with consented cohorts and the same local-day/category boundaries.

### Deliberate rollout limitations
- Existing subscriptions lack proof of which implicit categories came from actual user choice. The migration does not interpret them as consent; users must explicitly enable alerts again. Existing valid saved-event 20-minute choices can be preserved without inferring an evening-before choice; unverifiable event timezone is not guessed.
- Exact natal transit alerts remain disabled until a true crossing calculation, reliable birth data and deduplication policy are implemented and independently validated. Disabling false precision is intentional, not a replacement prediction.
- Android's previous local scheduling source was retired. Until native transport/scheduling is verified against current authoritative data, native notification setup must not claim alerts work. Offer PWA notification settings and keep native verification a separate release gate.
- Alert permission, provider acceptance, displayed notification, and user tap are four different states. A successful HTTP dispatch or attempted installation is not evidence of any later state.
