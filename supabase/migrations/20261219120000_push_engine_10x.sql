-- 10x Notification Engine: Inbox persistence, Smart Silence, Presets, Quiet Hours, Pause/Snooze & Retry Queue
ALTER TABLE public.push_deliveries
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS body text,
  ADD COLUMN IF NOT EXISTS url text,
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'sent',
  ADD COLUMN IF NOT EXISTS retry_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS next_retry_at timestamptz,
  ADD COLUMN IF NOT EXISTS read_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_push_deliveries_profile_inbox
  ON public.push_deliveries (profile_id, sent_at DESC)
  WHERE ok = true;

CREATE INDEX IF NOT EXISTS idx_push_deliveries_retry
  ON public.push_deliveries (next_retry_at)
  WHERE status = 'retrying' AND next_retry_at IS NOT NULL;

ALTER TABLE public.push_subscriptions
  ADD COLUMN IF NOT EXISTS preset text NOT NULL DEFAULT 'balanced',
  ADD COLUMN IF NOT EXISTS brief_local_time text NOT NULL DEFAULT '06:45',
  ADD COLUMN IF NOT EXISTS quiet_start text NOT NULL DEFAULT '21:30',
  ADD COLUMN IF NOT EXISTS quiet_end text NOT NULL DEFAULT '06:30',
  ADD COLUMN IF NOT EXISTS paused_until timestamptz,
  ADD COLUMN IF NOT EXISTS last_opened_today_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'push_subscriptions_preset_check'
  ) THEN
    ALTER TABLE public.push_subscriptions
      ADD CONSTRAINT push_subscriptions_preset_check
      CHECK (preset IN ('essential', 'balanced', 'full'));
  END IF;
END $$;

-- Migrate legacy pre-2026-12-01 subscribers stuck on noisy good=true/rahu=true defaults to Balanced
UPDATE public.push_subscriptions
SET prefs = jsonb_set(
      jsonb_set(COALESCE(prefs, '{}'::jsonb), '{good}', 'false'::jsonb, true),
      '{rahu}', 'false'::jsonb, true
    ),
    preset = 'balanced',
    updated_at = now()
WHERE created_at < '2026-12-01T00:00:00Z'
  AND COALESCE((prefs->>'good')::boolean, false) = true
  AND COALESCE((prefs->>'rahu')::boolean, false) = true;

-- Prune orphaned legacy Flutter notification_schedule rows
DELETE FROM public.notification_schedule WHERE status = 'scheduled';
