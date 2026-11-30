-- Bond by stage + multiple saved people (additive; existing rows untouched).
create table if not exists public.bond_profiles (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  stage text not null check (stage in ('single','considering','dating','planning_marriage','married')),
  updated_at timestamptz not null default now()
);
create table if not exists public.bond_saved_partners (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  -- Only the Moon star is stored, never the other person's birth date or time.
  nakshatra text not null,
  pada smallint not null check (pada between 1 and 4),
  approximate boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists bond_saved_partners_profile_idx on public.bond_saved_partners (profile_id, created_at desc);
alter table public.bond_profiles enable row level security;
alter table public.bond_saved_partners enable row level security;
revoke all on public.bond_profiles from anon;
revoke all on public.bond_saved_partners from anon;
grant select on public.bond_profiles to authenticated;
grant select, delete on public.bond_saved_partners to authenticated;
grant all on public.bond_profiles to service_role;
grant all on public.bond_saved_partners to service_role;
drop policy if exists bond_profiles_owner on public.bond_profiles;
create policy bond_profiles_owner on public.bond_profiles for select to authenticated
  using (profile_id in (select p.id from public.profiles p where p.user_id = (select auth.uid())));
drop policy if exists bond_saved_partners_owner on public.bond_saved_partners;
create policy bond_saved_partners_owner on public.bond_saved_partners for select to authenticated
  using (profile_id in (select p.id from public.profiles p where p.user_id = (select auth.uid())));
drop policy if exists bond_saved_partners_owner_delete on public.bond_saved_partners;
create policy bond_saved_partners_owner_delete on public.bond_saved_partners for delete to authenticated
  using (profile_id in (select p.id from public.profiles p where p.user_id = (select auth.uid())));
