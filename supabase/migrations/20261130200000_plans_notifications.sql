-- Purpose calendar follows + lighter notification defaults (additive; existing rows untouched).
create table if not exists public.purpose_watches (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  purpose text not null check (purpose in ('marriage','housewarming','vehicle_property','business_start','travel','education')),
  updated_at timestamptz not null default now(),
  primary key (profile_id, purpose)
);
alter table public.purpose_watches enable row level security;
revoke all on public.purpose_watches from anon;
grant select, delete on public.purpose_watches to authenticated;
grant all on public.purpose_watches to service_role;
drop policy if exists purpose_watches_owner on public.purpose_watches;
create policy purpose_watches_owner on public.purpose_watches for select to authenticated
  using (profile_id in (select p.id from public.profiles p where p.user_id = (select auth.uid())));
drop policy if exists purpose_watches_owner_delete on public.purpose_watches;
create policy purpose_watches_owner_delete on public.purpose_watches for delete to authenticated
  using (profile_id in (select p.id from public.profiles p where p.user_id = (select auth.uid())));

-- New subscriptions: the morning brief stays on; separate good-window and Rahu alerts are opt-in.
-- New low-frequency kinds (monthly outlook, purpose opportunity, caution note) default on.
alter table public.push_subscriptions
  alter column prefs set default '{"daily": true, "good": false, "rahu": false, "chapter": true, "child": true, "friends": false, "weekly": false, "bond": true, "events": true, "monthly": true, "purpose": true, "caution": true}'::jsonb;
