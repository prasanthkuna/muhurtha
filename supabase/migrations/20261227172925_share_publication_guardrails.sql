-- Additive publication and revocation guardrails. Existing card IDs stay valid until
-- their shared lifetime ends; no existing contents are overwritten.
alter table public.share_cards add column if not exists snapshot_hash text;
alter table public.share_cards
  add constraint share_cards_snapshot_hash_format
  check (snapshot_hash is null or snapshot_hash ~ '^[0-9a-f]{64}$');
create unique index if not exists share_cards_active_snapshot_key
  on public.share_cards(profile_id, snapshot_hash)
  where snapshot_hash is not null and revoked_at is null;

-- A snapshot is immutable. Owners can revoke their own links but cannot rewrite a
-- public URL's payload or change its owner. The original insert policy handles legacy native.
revoke all on public.share_cards from anon;
revoke update on public.share_cards from authenticated;
grant select, insert on public.share_cards to authenticated;
grant update (revoked_at) on public.share_cards to authenticated;

-- Revocation is one-way, including direct PostgREST calls and concurrent retries.
create or replace function public.prevent_share_reactivation()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if old.revoked_at is not null then
    new.revoked_at := old.revoked_at;
  elsif new.revoked_at is not null then
    new.revoked_at := now();
  end if;
  return new;
end;
$$;
revoke all on function public.prevent_share_reactivation() from public, anon, authenticated;
drop trigger if exists share_cards_revocation_is_final on public.share_cards;
create trigger share_cards_revocation_is_final before update of revoked_at
on public.share_cards for each row execute function public.prevent_share_reactivation();
grant select (label, owner_profile_id) on public.chart_profiles to authenticated;
grant select (partner_name, owner_profile_id) on public.partner_links to authenticated;

create schema if not exists muhurtha_private;
revoke all on schema muhurtha_private from public, anon, authenticated;

create or replace function muhurtha_private.card_string(p jsonb, n integer)
returns text language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p) = 'string'
    then nullif(left(btrim(p #>> '{}'), n), '') else null end
$$;

-- Best-effort leak guard, not semantic PII detection. Apply at the public read boundary
-- even for old native writes and users bypassing the application route.
create or replace function muhurtha_private.share_text_safe(p text)
returns boolean language sql immutable set search_path = '' as $$
  select not (
    t ~* '[[:alnum:]_.%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}'
    or t ~* '(https?://|www\.)'
    or t ~* '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
    or t ~ '(?:^|[^0-9])(?:[0-9][ .()+-]?){9,}[0-9](?:$|[^0-9])'
    or t ~* '\m(date of birth|birth date|birth time|birthplace|birth place|exact birth|dob|born on|born at|aadhaar|aadhar|pan number|bank account|card number|passport number|home address|street address|phone number|email address)\M'
    or t ~ 'పుట్టిన[[:space:]]*(తేదీ|తేది|సమయం|ఊరు|స్థలం)|జన్మ[[:space:]]*(తేదీ|సమయం|స్థలం)|ఆధార్|ఫోన్[[:space:]]*నంబర్|ఇంటి[[:space:]]*చిరునామా'
    or t ~ 'जन्म[[:space:]]*(तिथि|तारीख|समय|स्थान)|आधार[[:space:]]*(नंबर|संख्या)|फ़ोन[[:space:]]*नंबर|घर[[:space:]]*का[[:space:]]*पता'
    or t ~* '\m(latitude|longitude)\M[[:space:]:=]*-?[0-9]'
  ) from (select translate(coalesce(p, ''), '०१२३४५६७८९౦౧౨౩౪౫౬౭౮౯' || chr(8203) || chr(8204) || chr(8205) || chr(65279), '01234567890123456789') t) x
$$;

-- Compare with known owner/family/partner names without returning those names.
-- Escape every regex metacharacter in the stored label; arbitrary labels must not
-- become regex programs. Boundaries avoid "Ram" matching inside "programme".
create or replace function muhurtha_private.share_mentions_known_name(p_text text, p_owner uuid)
returns boolean language plpgsql stable set search_path = '' as $$
declare
  raw_name text;
  n text;
  escaped text;
  special text;
begin
  for raw_name in
    select display_name from public.profiles where id = p_owner
    union select label from public.chart_profiles where owner_profile_id = p_owner
    union select partner_name from public.partner_links where owner_profile_id = p_owner
    union select p.display_name from public.partner_links l join public.profiles p on p.id = l.owner_profile_id
      where l.partner_profile_id = p_owner and l.status = 'linked'
    union select name from public.bond_saved_partners where profile_id = p_owner
  loop
    if raw_name is null then continue; end if;
    raw_name := lower(btrim(raw_name));
    foreach n in array array[raw_name, split_part(raw_name,' ',1)] loop
      if length(n) < 3 or length(n) > 80 or n = any(array['self','me','you','mom','dad','mother','father','partner','wife','husband','child','baby','friend','family','brother','sister','guest','myself']) then continue; end if;
      escaped := n;
      foreach special in array array[chr(92),'.','^','$','*','+','?','(',')','[',']','{','}','|'] loop
        escaped := replace(escaped,special,chr(92) || special);
      end loop;
      if lower(coalesce(p_text,'')) ~ ('(^|[^[:alnum:]])' || escaped || '($|[^[:alnum:]])') then return true; end if;
    end loop;
  end loop;
  return false;
end;
$$;

-- Project only display fields from typed cards. Legacy native rows have no card_type
-- and may have contained an entire reading in raw_payload; never expose that JSON.
-- Explicit chart export keeps only the 12-sign indexes and nine allowed planet names.
create or replace function muhurtha_private.share_payload(sc public.share_cards)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  d jsonb;
  data_out jsonb;
  src text;
  typ text;
  lang text;
  title text;
  body text;
  name_value text;
  chips jsonb;
  trans jsonb;
  event_value jsonb;
  chart_value jsonb;
  planets jsonb := '[]'::jsonb;
  names text[] := array[]::text[];
  item jsonb;
  pname text;
  psign text;
  first_name text;
  free_text text;
begin
  lang := case when sc.language_code in ('en', 'te', 'hi') then sc.language_code else 'en' end;
  if sc.card_type is null then
    typ := 'quote';
    src := case sc.source_type
      when 'quick_proof' then 'past'
      when 'journey_phase' then 'forecast'
      when 'purpose_result' then 'calendar'
      when 'today_one_line' then 'today'
      when 'remedy' then 'today'
      when 'ask_answer' then 'ask'
      else 'you' end;
    title := nullif(left(btrim(sc.share_title), 110), '');
    body := nullif(left(btrim(sc.share_body), 360), '');
    -- Old ask_answer.share_context could be the private question. It is deliberately
    -- excluded, not carried into the new link by fallback.
    free_text := concat_ws(' ', sc.share_title, sc.share_body);
    if title is null or not muhurtha_private.share_text_safe(free_text) then return null; end if;
    data_out := jsonb_strip_nulls(jsonb_build_object('title', title, 'body', body));
  else
    typ := sc.card_type;
    if typ not in ('today','window','chapter','decode','timing','finddate','ask','milestone','match','bond','calendar','quote') then return null; end if;
    if jsonb_typeof(sc.raw_payload->'data') is distinct from 'object' then return null; end if;
    d := sc.raw_payload->'data';
    src := sc.raw_payload->>'source';
    if src is not null and src not in ('you','past','forecast','bond','calendar','today','ask','yoga','chart') then src := null; end if;
    title := muhurtha_private.card_string(d->'title', case when typ = 'quote' and src is null then 240 else 110 end);
    if title is null then return null; end if;
    body := muhurtha_private.card_string(d->'body', 360);
    if jsonb_typeof(d->'chips') = 'array' then
      select jsonb_agg(s) into chips from (
        select muhurtha_private.card_string(v, 40) s
        from jsonb_array_elements(d->'chips') v
        where jsonb_typeof(v) = 'string'
        limit 3
      ) x where s is not null;
    end if;
    if src = 'forecast' and jsonb_typeof(d->'transition') = 'object' then
      trans := jsonb_strip_nulls(jsonb_build_object(
        'title', muhurtha_private.card_string(d#>'{transition,title}',110),
        'body', muhurtha_private.card_string(d#>'{transition,body}',240),
        'period', muhurtha_private.card_string(d#>'{transition,period}',65)));
      if trans->>'title' is null then trans := null; end if;
    end if;
    if src in ('calendar','today') and jsonb_typeof(d->'event') = 'object' then
      if (d#>>'{event,date}') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
        event_value := jsonb_strip_nulls(jsonb_build_object(
          'date', d#>>'{event,date}',
          'start', case when (d#>>'{event,start}') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then d#>>'{event,start}' end,
          'end', case when (d#>>'{event,end}') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then d#>>'{event,end}' end,
          'timezone', case when exists (select 1 from pg_timezone_names where name = d#>>'{event,timezone}') then d#>>'{event,timezone}' end,
          'city', muhurtha_private.card_string(d#>'{event,city}',70),
          'intent', case when (d#>>'{event,intent}') ~ '^[a-z][a-z0-9_-]{0,39}$' then d#>>'{event,intent}' end));
      end if;
    end if;
    if src = 'chart' then
      if d->'approximate' = 'true'::jsonb or jsonb_typeof(d#>'{chart,lagna}') is distinct from 'number' or (d#>>'{chart,lagna}') !~ '^(0|[1-9]|1[01])$' or jsonb_typeof(d#>'{chart,planets}') is distinct from 'array' then return null; end if;
      if jsonb_array_length(d#>'{chart,planets}') <> 9 then return null; end if;
      for item in select v from jsonb_array_elements(d#>'{chart,planets}') v loop
        pname := item->>'name'; psign := item->>'sign';
        if pname is null or pname not in ('Sun','Moon','Mars','Mercury','Jupiter','Venus','Saturn','Rahu','Ketu') or pname = any(names)
          or jsonb_typeof(item->'sign') is distinct from 'number' or psign !~ '^(0|[1-9]|1[01])$' then return null; end if;
        names := array_append(names, pname);
        planets := planets || jsonb_build_array(jsonb_build_object('name',pname,'sign',psign::integer));
      end loop;
      chart_value := jsonb_build_object('lagna',(d#>>'{chart,lagna}')::integer,'planets',planets);
    end if;
    -- Legacy web code auto-filled first names before consent existed. Do not expose
    -- those fields anymore. New snapshots may only show the owner's own first name,
    -- never names on chart, Bond, Ask, Calendar or child milestone cards.
    if sc.snapshot_hash is not null and typ not in ('quote','match','bond','ask','milestone','calendar','timing','finddate') and coalesce(src,'you') not in ('bond','chart','ask','calendar') then
      select split_part(btrim(display_name),' ',1) into first_name from public.profiles where id = sc.profile_id;
      name_value := muhurtha_private.card_string(d->'name',24);
      if name_value is distinct from first_name or not muhurtha_private.share_text_safe(name_value) then name_value := null; end if;
    end if;
    free_text := concat_ws(' ',d->>'title',d->>'value',d->>'subtitle',d->>'body',d->>'chips',
      d#>>'{transition,title}',d#>>'{transition,body}',d#>>'{transition,period}',d#>>'{event,city}',d#>>'{event,intent}');
    if not muhurtha_private.share_text_safe(free_text) then return null; end if;
    data_out := jsonb_strip_nulls(jsonb_build_object(
      'title',title,'body',body,
      'value',muhurtha_private.card_string(d->'value',case when typ = 'quote' and src is null then 110 else 85 end),
      'subtitle',muhurtha_private.card_string(d->'subtitle',100),
      'chips',chips,'transition',trans,'chart',chart_value,'event',event_value,
      'glyph',case when (d->>'glyph') ~ '^[a-zA-Z][a-zA-Z0-9_]{0,39}$' then d->>'glyph' end,
      'verdict',case when (d->>'verdict') in ('good','mixed','avoid') then d->>'verdict' end,
      'approximate',case when d->'approximate' = 'true'::jsonb then true end,
      'name',name_value));
  end if;
  if muhurtha_private.share_mentions_known_name(free_text,sc.profile_id) then return null; end if;
  -- No profile_id, source_id, raw legacy payload or private metadata leaves this function.
  return jsonb_strip_nulls(jsonb_build_object('v',1,'type',typ,'source',src,'locale',lang,'data',data_out));
end;
$$;

-- The API should never return a newly published URL that public lookup rejects.
-- Legacy native clients are still accepted, but their public read is equally guarded.
create or replace function muhurtha_private.validate_share_publication()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.snapshot_hash is not null and muhurtha_private.share_payload(new) is null then
    raise exception 'Invalid public share payload' using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists share_cards_publication_guard on public.share_cards;
create trigger share_cards_publication_guard before insert on public.share_cards
for each row execute function muhurtha_private.validate_share_publication();

revoke all on all functions in schema muhurtha_private from public, anon, authenticated;

-- The one UUID-capability public read, shared by /s, public images and old /c links.
create or replace function public.get_share_card(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', sc.id,
    'type', projected.payload->>'type',
    'locale', projected.payload->>'locale',
    'payload', projected.payload,
    'created_at', sc.created_at)
  from public.share_cards sc
  cross join lateral (select muhurtha_private.share_payload(sc) payload) projected
  where sc.id = p_id
    and sc.revoked_at is null
    and sc.created_at > now() - interval '365 days'
    and projected.payload is not null
$$;
revoke all on function public.get_share_card(uuid) from public;
grant execute on function public.get_share_card(uuid) to anon, authenticated;

-- Referral attribution must also reject invalid, revoked and expired share IDs.
create or replace function public.claim_share_referral(p_share_id uuid, p_src text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid;
  v_me_created timestamptz;
  v_owner uuid;
begin
  if auth.uid() is null then return false; end if;
  select id, created_at into v_me, v_me_created from public.profiles where user_id = auth.uid() limit 1;
  if v_me is null then return false; end if;
  if p_share_id is not null then
    select profile_id into v_owner from public.share_cards
      where id = p_share_id and revoked_at is null and created_at > now() - interval '365 days'
        and muhurtha_private.share_payload(share_cards) is not null;
  end if;
  update public.profiles
    set referred_by_profile_id = case
          when referred_by_profile_id is null and v_owner is not null and v_owner <> v_me
           and v_me_created > now() - interval '7 days' then v_owner
          else referred_by_profile_id end,
        acquisition_source = coalesce(acquisition_source,left(nullif(p_src,''),64))
    where id = v_me;
  return v_owner is not null and v_owner <> v_me;
end;
$$;
revoke all on function public.claim_share_referral(uuid,text) from public;
grant execute on function public.claim_share_referral(uuid,text) to authenticated;
