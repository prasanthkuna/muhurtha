-- MUH-18 AI Ask: per-user, per-question (normalized), per-day answer cache. Additive only.
create table if not exists public.ask_ai_cache (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  cache_key text not null,
  day date not null,
  locale text not null,
  version text not null default 'askai1',
  answer jsonb not null,
  meta jsonb not null default '{}'::jsonb,
  hits integer not null default 0,
  created_at timestamptz not null default now(),
  last_hit_at timestamptz,
  unique (profile_id, cache_key)
);
create index if not exists ask_ai_cache_day_idx on public.ask_ai_cache (day);
alter table public.ask_ai_cache enable row level security;
-- Service role only (no policies for anon/authenticated).
create or replace function public.ask_ai_cache_hit(p_profile_id uuid, p_cache_key text)
returns void language sql security definer set search_path = public as $$
  update public.ask_ai_cache set hits = hits + 1, last_hit_at = now()
  where profile_id = p_profile_id and cache_key = p_cache_key;
$$;
revoke all on function public.ask_ai_cache_hit(uuid, text) from public, anon, authenticated;
