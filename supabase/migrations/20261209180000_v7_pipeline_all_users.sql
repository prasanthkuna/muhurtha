-- MUH-19 (t199u): new-user v7 pipeline queue. Additive only: new tables, functions, trigger and a cron tick.
create table if not exists public.app_feature_flags (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
alter table public.app_feature_flags enable row level security;
revoke all on public.app_feature_flags from anon, authenticated;
-- Profiles created from this moment on get the full new content generated; existing users are never queued.
insert into public.app_feature_flags (key, value) values ('v7_pipeline_since', now()::text) on conflict (key) do nothing;

create table if not exists public.v7_jobs (
  reading_id uuid primary key references public.readings(id) on delete cascade,
  profile_id uuid not null,
  locale text,
  status text not null default 'queued', -- queued | running | done | failed | skipped
  steps text[],
  step int not null default 0,
  attempts int not null default 0,
  cost_usd numeric not null default 0,
  ms bigint not null default 0,
  log jsonb not null default '[]'::jsonb,
  last_error text,
  not_before timestamptz not null default now() + interval '3 minutes',
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists v7_jobs_status_idx on public.v7_jobs (status, not_before, created_at);
alter table public.v7_jobs enable row level security;
revoke all on public.v7_jobs from anon, authenticated;

-- One job at a time across the whole project (advisory lock + running check): respects the edge worker limit.
create or replace function public.v7_job_claim() returns setof public.v7_jobs
language plpgsql security definer set search_path = public as $$
begin
  if not pg_try_advisory_xact_lock(770719) then return; end if;
  if exists (select 1 from public.v7_jobs where status = 'running' and locked_until > now()) then return; end if;
  return query
    update public.v7_jobs j set status = 'running', locked_until = now() + interval '6 minutes', attempts = j.attempts + 1, updated_at = now()
    where j.reading_id = (
      select reading_id from public.v7_jobs
      where (status = 'queued' or (status = 'running' and locked_until <= now())) and not_before <= now()
      order by created_at limit 1 for update skip locked)
    returning j.*;
end $$;
revoke all on function public.v7_job_claim() from public, anon, authenticated;

-- Queue a reading when it first becomes ready, only for new profiles and only for their own chart
-- (never a kid's, partner's or friend's chart: those birth inputs belong to chart_profiles).
create or replace function public.v7_job_enqueue() returns trigger
language plpgsql security definer set search_path = public as $$
declare since timestamptz;
begin
  if new.status is distinct from 'ready' then return new; end if;
  if tg_op = 'UPDATE' and old.status is not distinct from 'ready' then return new; end if;
  select value::timestamptz into since from public.app_feature_flags where key = 'v7_pipeline_since';
  if since is null then return new; end if;
  if coalesce((new.facts->>'is_child')::boolean, false) then return new; end if;
  if new.birth_input_id is null or exists (select 1 from public.chart_profiles cp where cp.birth_input_id = new.birth_input_id) then return new; end if;
  if not exists (select 1 from public.profiles p where p.id = new.profile_id and p.created_at >= since) then return new; end if;
  insert into public.v7_jobs (reading_id, profile_id, locale) values (new.id, new.profile_id, new.locale) on conflict (reading_id) do nothing;
  return new;
exception when others then
  return new; -- never block a reading write
end $$;
revoke all on function public.v7_job_enqueue() from public, anon, authenticated;
drop trigger if exists readings_v7_job_enqueue on public.readings;
create trigger readings_v7_job_enqueue after insert or update of status on public.readings
  for each row execute function public.v7_job_enqueue();

-- Tick every 30 seconds, but only call the edge when a job is due.
select cron.schedule('muhurta-v7-queue-tick', '30 seconds', $cron$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'push_dispatch_url'),
    headers := jsonb_build_object('Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'push_dispatch_anon_key'),
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'push_dispatch_anon_key'),
      'x-push-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret')),
    body := '{"action":"v7_queue_tick"}'::jsonb,
    timeout_milliseconds := 300000)
  where exists (select 1 from public.v7_jobs where (status = 'queued' or (status = 'running' and locked_until <= now())) and not_before <= now())
    and not exists (select 1 from public.v7_jobs where status = 'running' and locked_until > now());
$cron$);
