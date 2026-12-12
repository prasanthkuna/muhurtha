-- Audit B1 (v7 queue robustness). Additive only: a new error log table, a repair-scan function and a trigger
-- function body that records enqueue failures instead of swallowing them silently. No column dropped or changed.
create table if not exists public.v7_enqueue_errors (
  id bigint generated always as identity primary key,
  reading_id uuid,
  error text,
  created_at timestamptz not null default now()
);
alter table public.v7_enqueue_errors enable row level security;
revoke all on public.v7_enqueue_errors from anon, authenticated;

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
  -- never block a reading write, but never lose the failure either: it is logged and the repair scan re-queues it.
  begin insert into public.v7_enqueue_errors (reading_id, error) values (new.id, left(sqlerrm, 300)); exception when others then null; end;
  raise warning 'v7_job_enqueue failed for %: %', new.id, sqlerrm;
  return new;
end $$;
revoke all on function public.v7_job_enqueue() from public, anon, authenticated;

-- Eligible ready own-chart readings (same rules as the trigger) that have no job at all.
create or replace function public.v7_missing_jobs(lim int default 20)
returns table (reading_id uuid, profile_id uuid, locale text)
language sql security definer set search_path = public as $$
  select r.id, r.profile_id, r.locale
  from public.readings r
  join public.profiles p on p.id = r.profile_id
  where r.status = 'ready'
    and p.created_at >= (select value::timestamptz from public.app_feature_flags where key = 'v7_pipeline_since')
    and not coalesce((r.facts->>'is_child')::boolean, false)
    and r.birth_input_id is not null
    and not exists (select 1 from public.chart_profiles cp where cp.birth_input_id = r.birth_input_id)
    and not exists (select 1 from public.v7_jobs j where j.reading_id = r.id)
  order by r.created_at
  limit greatest(1, least(lim, 100));
$$;
revoke all on function public.v7_missing_jobs(int) from public, anon, authenticated;
