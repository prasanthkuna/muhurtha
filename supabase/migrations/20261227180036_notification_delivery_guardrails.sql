-- Consent-first push delivery, account settings, bounded claims and exact click capabilities.
-- Adopt no old automatic device subscription as consent: users may explicitly re-enable.
alter table public.push_subscriptions
  add column if not exists consented_at timestamptz,
  add column if not exists ready_only boolean not null default false;
alter table public.push_subscriptions alter column prefs set default
  '{"daily":false,"good":false,"rahu":false,"chapter":false,"child":false,"friends":false,"weekly":false,"bond":false,"events":false,"monthly":false,"purpose":false,"caution":false,"transit":false,"ritual":false}'::jsonb;

create table if not exists public.push_account_settings (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  prefs jsonb not null default '{"daily":false,"good":false,"rahu":false,"chapter":false,"child":false,"friends":false,"weekly":false,"bond":false,"events":false,"monthly":false,"purpose":false,"caution":false,"transit":false,"ritual":false}'::jsonb
    check (jsonb_typeof(prefs) = 'object'),
  preset text not null default 'balanced' check (preset in ('essential','balanced','full')),
  brief_local_time text not null default '07:00' check (brief_local_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  quiet_start text not null default '21:30' check (quiet_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  quiet_end text not null default '06:30' check (quiet_end ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  paused_until timestamptz,
  last_opened_today_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.push_account_settings enable row level security;
revoke all on public.push_account_settings from public,anon,authenticated;
grant all on public.push_account_settings to service_role;
-- Preserve prior quiet-time choices but never infer recurring consent from old noisy defaults.
insert into public.push_account_settings(profile_id,brief_local_time,quiet_start,quiet_end,paused_until,last_opened_today_at)
select distinct on (profile_id) profile_id,
  case when brief_local_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then brief_local_time else '07:00' end,
  case when quiet_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then quiet_start else '21:30' end,
  case when quiet_end ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then quiet_end else '06:30' end,
  paused_until,last_opened_today_at
from public.push_subscriptions order by profile_id,updated_at desc
on conflict(profile_id) do nothing;

alter table public.push_deliveries
  add column if not exists payload jsonb,
  add column if not exists scheduled_at timestamptz,
  add column if not exists expires_at timestamptz,
  add column if not exists lease_until timestamptz,
  add column if not exists lease_token uuid,
  add column if not exists click_token uuid,
  add column if not exists clicked_at timestamptz,
  add column if not exists quieted_at timestamptz,
  add column if not exists accepted_at timestamptz;
update public.push_deliveries set scheduled_at=sent_at, accepted_at=case when ok then sent_at else null end where scheduled_at is null;
update public.push_deliveries set status=case when ok then 'sent' else 'expired' end,next_retry_at=null
  where payload is null and status in ('sent','retrying','sending') and not ok;
create index if not exists push_deliveries_account_key on public.push_deliveries(profile_id,notification_key,status);
create index if not exists push_deliveries_account_scheduled on public.push_deliveries(profile_id,scheduled_at);
create index if not exists push_deliveries_stale_lease on public.push_deliveries(lease_until) where status='sending';
-- All delivery/account access now passes the authenticated edge API. No browser needs
-- raw endpoints, encryption credentials, lease state or click capabilities.
revoke all on public.push_subscriptions,public.push_deliveries from anon,authenticated;
grant all on public.push_subscriptions,public.push_deliveries to service_role;

create table if not exists public.push_ready_requests (
  job_id uuid not null references public.generation_jobs(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  requested_at timestamptz not null default now(),
  notified_at timestamptz,
  cancelled_at timestamptz,
  primary key(job_id,subscription_id)
);
create index if not exists push_ready_requests_pending on public.push_ready_requests(requested_at)
  where notified_at is null and cancelled_at is null;
alter table public.push_ready_requests enable row level security;
revoke all on public.push_ready_requests from public,anon,authenticated;
grant all on public.push_ready_requests to service_role;

alter table public.saved_events
  add column if not exists timezone text,
  add column if not exists remind_20m boolean not null default false,
  add column if not exists remind_evening boolean not null default false;
update public.saved_events e set
 timezone=case when exists(select 1 from pg_timezone_names where name=p.current_timezone) then p.current_timezone else null end,
 remind_20m=e.remind and coalesce(e.window_start,'') ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9]$',
 remind_evening=false
from public.profiles p where p.id=e.profile_id and e.timezone is null;
-- Unknown legacy event zones stay NULL and are never treated as India by default.
alter table public.saved_events alter column remind set default false;
-- Any edit/unschedule cancels old queued reminder attempts. The stable event ID plus
-- new scheduled_at determines a fresh calendar occurrence on dispatcher.
create or replace function public.cancel_changed_event_pushes()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if TG_OP='DELETE' then
    update public.push_deliveries set status='expired',next_retry_at=null
    where profile_id=old.profile_id and status in ('retrying') and notification_key like '%'||old.id::text||'%';
    return old;
  end if;
  if (old.event_date,old.window_start,old.window_end,old.timezone,old.title,old.remind_20m,old.remind_evening)
     is distinct from (new.event_date,new.window_start,new.window_end,new.timezone,new.title,new.remind_20m,new.remind_evening) then
    update public.push_deliveries set status='expired',next_retry_at=null
    where profile_id=old.profile_id and status='retrying' and notification_key like '%'||old.id::text||'%';
  end if;
  return new;
end $$;
revoke all on function public.cancel_changed_event_pushes() from public,anon,authenticated;
drop trigger if exists cancel_changed_event_pushes on public.saved_events;
create trigger cancel_changed_event_pushes after update or delete on public.saved_events for each row execute function public.cancel_changed_event_pushes();

-- Serialize settings and claims per account. Recurring preferences are account-wide;
-- a temporary ready-only device never inherits unrelated routine pings.
create or replace function public.update_push_account_settings(p_profile_id uuid,p_patch jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare a public.push_account_settings%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_profile_id::text,721));
  insert into public.push_account_settings(profile_id) values(p_profile_id) on conflict(profile_id) do nothing;
  update public.push_account_settings set
    prefs=case when jsonb_typeof(p_patch->'prefs')='object' then prefs||(p_patch->'prefs') else prefs end,
    preset=coalesce(p_patch->>'preset',preset),
    brief_local_time=coalesce(p_patch->>'brief_local_time',brief_local_time),
    quiet_start=coalesce(p_patch->>'quiet_start',quiet_start),
    quiet_end=coalesce(p_patch->>'quiet_end',quiet_end),
    paused_until=case when p_patch?'paused_until' then (p_patch->>'paused_until')::timestamptz else paused_until end,
    last_opened_today_at=case when p_patch?'last_opened_today_at' then (p_patch->>'last_opened_today_at')::timestamptz else last_opened_today_at end,
    updated_at=now() where profile_id=p_profile_id returning * into a;
  update public.push_subscriptions set
    prefs=case when ready_only then '{"daily":false,"good":false,"rahu":false,"chapter":false,"child":false,"friends":false,"weekly":false,"bond":false,"events":false,"monthly":false,"purpose":false,"caution":false,"transit":false,"ritual":false}'::jsonb else a.prefs end,
    preset=a.preset,brief_local_time=a.brief_local_time,quiet_start=a.quiet_start,quiet_end=a.quiet_end,
    paused_until=a.paused_until,last_opened_today_at=a.last_opened_today_at,updated_at=now()
    where profile_id=p_profile_id and disabled_at is null and consented_at is not null;
  return to_jsonb(a);
end $$;
revoke all on function public.update_push_account_settings(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.update_push_account_settings(uuid,jsonb) to service_role;

-- Endpoint binding is atomic, cannot silently reassign or reactivate, and must prove
-- possession of the existing endpoint's crypto material when ownership changes.
create or replace function public.bind_push_device(
  p_profile_id uuid,p_endpoint text,p_p256dh text,p_auth text,p_locale text,p_timezone text,p_user_agent text,
  p_installed boolean,p_consented boolean,p_purpose text,p_prefs jsonb
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare d public.push_subscriptions%rowtype; a public.push_account_settings%rowtype; ro boolean; settings_patch jsonb; did uuid; known boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_profile_id::text,721));
  perform pg_advisory_xact_lock(hashtextextended(p_endpoint,722));
  select * into d from public.push_subscriptions where endpoint=p_endpoint for update;
  known:=found;
  if not p_consented then
    if not known or d.profile_id<>p_profile_id or d.consented_at is null or d.disabled_at is not null
       or d.p256dh<>p_p256dh or d.auth<>p_auth then return jsonb_build_object('active',false,'reason','consent_required'); end if;
    update public.push_subscriptions set locale=p_locale,timezone=p_timezone,user_agent=p_user_agent,
      installed=coalesce(p_installed,installed), updated_at=now() where id=d.id;
    return jsonb_build_object('active',true,'id',d.id,'ready_only',d.ready_only);
  end if;
  if p_purpose is null or p_purpose not in ('daily','events','ready') then return jsonb_build_object('active',false,'reason','purpose_required');end if;
  if known and d.profile_id<>p_profile_id then
    if d.disabled_at is null or d.p256dh<>p_p256dh or d.auth<>p_auth then
      return jsonb_build_object('active',false,'reason','device_bound');
    end if;
    -- Retire the old endpoint without erasing its former owner's delivery history.
    update public.push_subscriptions set endpoint='retired:'||d.id::text,updated_at=now() where id=d.id;
    known:=false;
  end if;
  insert into public.push_account_settings(profile_id) values(p_profile_id) on conflict(profile_id) do nothing;
  if p_purpose='daily' then
    settings_patch:=jsonb_build_object('prefs',coalesce(p_prefs,'{}'::jsonb)||'{"daily":true}'::jsonb);
    perform public.update_push_account_settings(p_profile_id,settings_patch);
  elsif p_purpose='events' then
    perform public.update_push_account_settings(p_profile_id,'{"prefs":{"events":true}}'::jsonb);
  end if;
  select * into a from public.push_account_settings where profile_id=p_profile_id;
  ro:=p_purpose='ready' and (not known or d.disabled_at is not null or d.consented_at is null or d.ready_only);
  if known then
    update public.push_subscriptions set p256dh=p_p256dh,auth=p_auth,locale=p_locale,timezone=p_timezone,user_agent=p_user_agent,
      installed=coalesce(p_installed,installed),consented_at=coalesce(consented_at,now()),disabled_at=null,ready_only=ro,failure_count=0,
      prefs=case when ro then '{"daily":false,"good":false,"rahu":false,"chapter":false,"child":false,"friends":false,"weekly":false,"bond":false,"events":false,"monthly":false,"purpose":false,"caution":false,"transit":false,"ritual":false}'::jsonb else a.prefs end,
      preset=a.preset,brief_local_time=a.brief_local_time,quiet_start=a.quiet_start,quiet_end=a.quiet_end,paused_until=a.paused_until,last_opened_today_at=a.last_opened_today_at,updated_at=now()
      where id=d.id returning id into did;
  else
    insert into public.push_subscriptions(profile_id,endpoint,p256dh,auth,locale,timezone,user_agent,installed,consented_at,ready_only,prefs,preset,brief_local_time,quiet_start,quiet_end,paused_until,last_opened_today_at)
      values(p_profile_id,p_endpoint,p_p256dh,p_auth,p_locale,p_timezone,p_user_agent,coalesce(p_installed,false),now(),ro,
      case when ro then '{"daily":false,"good":false,"rahu":false,"chapter":false,"child":false,"friends":false,"weekly":false,"bond":false,"events":false,"monthly":false,"purpose":false,"caution":false,"transit":false,"ritual":false}'::jsonb else a.prefs end,
      a.preset,a.brief_local_time,a.quiet_start,a.quiet_end,a.paused_until,a.last_opened_today_at) returning id into did;
  end if;
  return jsonb_build_object('active',true,'id',did,'ready_only',ro);
end $$;
revoke all on function public.bind_push_device(uuid,text,text,text,text,text,text,boolean,boolean,text,jsonb) from public,anon,authenticated;
grant execute on function public.bind_push_device(uuid,text,text,text,text,text,text,boolean,boolean,text,jsonb) to service_role;

create or replace function public.disable_push_device(p_profile_id uuid,p_endpoint text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare did uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_profile_id::text,721));
  update public.push_subscriptions set disabled_at=coalesce(disabled_at,now()),updated_at=now()
    where profile_id=p_profile_id and endpoint=p_endpoint returning id into did;
  if did is null then return false; end if;
  update public.push_deliveries set status='expired',next_retry_at=null where subscription_id=did and status='retrying';
  update public.push_ready_requests set cancelled_at=now() where subscription_id=did and notified_at is null and cancelled_at is null;
  return true;
end $$;
revoke all on function public.disable_push_device(uuid,text) from public,anon,authenticated;
grant execute on function public.disable_push_device(uuid,text) to service_role;

-- An atomic per-account lease + logical dedup + cap. A crashed sending lease is
-- UNKNOWN (provider may have accepted); never resend or fail over that key.
create or replace function public.claim_push_delivery(
 p_subscription_id uuid,p_key text,p_kind text,p_category text,p_payload jsonb,p_scheduled_at timestamptz,
 p_expires_at timestamptz,p_daily_cap integer,p_day_start timestamptz,p_now timestamptz
) returns table(id uuid,claimed boolean,retry_count integer,lease_token uuid,click_token uuid,reason text)
language plpgsql security invoker set search_path='' as $$
declare sub public.push_subscriptions%rowtype; d public.push_deliveries%rowtype; pid uuid; cap_count integer; lease uuid; tok uuid; pref text; hm text;
begin
  select a.profile_id into pid from public.push_subscriptions a where a.id=p_subscription_id;
  if pid is null then return query select null::uuid,false,0,null::uuid,null::uuid,'inactive'::text; return;end if;
  perform pg_advisory_xact_lock(hashtextextended(pid::text,721));
  select * into sub from public.push_subscriptions where public.push_subscriptions.id=p_subscription_id;
  if sub.profile_id<>pid or sub.disabled_at is not null or sub.consented_at is null then
    return query select null::uuid,false,0,null::uuid,null::uuid,'inactive'::text;return;end if;
  if sub.ready_only and p_kind not in ('reading_ready','test') then
    return query select null::uuid,false,0,null::uuid,null::uuid,'consent_required'::text;return;end if;
  pref:=case p_kind
    when 'daily_brief' then 'daily' when 'good_window' then 'good' when 'rahu_heads_up' then 'rahu'
    when 'dasha_change' then 'chapter' when 'child_milestone' then 'child' when 'friend_birthday' then 'friends'
    when 'weekly_outlook' then 'weekly' when 'bond_month_ready' then 'bond' when 'bond_heads_up' then 'bond'
    when 'saved_event' then 'events' when 'monthly_outlook' then 'monthly' when 'purpose_opportunity' then 'purpose'
    when 'caution_period' then 'caution' when 'exact_transit' then 'transit' when 'vrata_prep' then 'ritual' end;
  if pref is not null and sub.prefs->pref is distinct from 'true'::jsonb then
    return query select null::uuid,false,0,null::uuid,null::uuid,'pref_disabled'::text;return;end if;
  if p_kind='chapter_change' and not ((sub.prefs->'chapter'='true'::jsonb) is true or (sub.prefs->'child'='true'::jsonb) is true or (sub.prefs->'friends'='true'::jsonb) is true) then
    return query select null::uuid,false,0,null::uuid,null::uuid,'pref_disabled'::text;return;end if;
  if p_kind<>'test' and sub.paused_until>p_now then
    return query select null::uuid,false,0,null::uuid,null::uuid,'muted'::text;return;end if;
  if not exists(select 1 from pg_timezone_names where name=sub.timezone) then
    return query select null::uuid,false,0,null::uuid,null::uuid,'unknown_timezone'::text;return;end if;
  hm:=to_char(p_now at time zone sub.timezone,'HH24:MI');
  if p_kind<>'test' and sub.quiet_start<>sub.quiet_end and
    ((sub.quiet_start<sub.quiet_end and hm>=sub.quiet_start and hm<sub.quiet_end)
     or (sub.quiet_start>sub.quiet_end and (hm>=sub.quiet_start or hm<sub.quiet_end))) then
    return query select null::uuid,false,0,null::uuid,null::uuid,'quiet_hours'::text;return;end if;
  if p_kind in ('daily_brief','good_window','rahu_heads_up','weekly_outlook') and sub.last_opened_today_at is not null
    and (sub.last_opened_today_at>=p_now-interval '6 hours' or sub.last_opened_today_at>=((date_trunc('day',p_now at time zone sub.timezone)+interval '4 hours') at time zone sub.timezone)) then
    return query select null::uuid,false,0,null::uuid,null::uuid,'smart_silence'::text;return;end if;
  if p_kind='reading_ready' and not exists(
    select 1 from public.push_ready_requests r join public.generation_jobs j on j.id=r.job_id
    join public.readings rd on rd.id=j.reading_id
    where r.profile_id=pid and r.subscription_id=p_subscription_id and 'ready:'||r.job_id::text=p_key
      and r.cancelled_at is null and r.notified_at is null and j.status='succeeded'
      and j.finished_at>p_now-interval '6 hours' and rd.status='ready' and rd.profile_id=pid
  ) then return query select null::uuid,false,0,null::uuid,null::uuid,'ready_request_inactive'::text;return;end if;
  if p_kind='saved_event' and not exists(
    select 1 from public.saved_events e where e.profile_id=pid and e.timezone is not null and exists(select 1 from pg_timezone_names where name=e.timezone)
      and (
        (e.remind_20m and 'event20m:'||e.id::text||':'||e.event_date::text||':'||coalesce(e.window_start,'')=p_key
          and case when coalesce(e.window_start,'')~'^([01]?[0-9]|2[0-3]):[0-5][0-9]$'
            then abs(extract(epoch from (p_scheduled_at-(((e.event_date+e.window_start::time) at time zone e.timezone)-interval '20 minutes'))))<1 else false end)
        or (e.remind_evening and 'event:'||e.id::text||':'||e.event_date::text||':'||coalesce(e.window_start,'')=p_key
          and abs(extract(epoch from (p_scheduled_at-(((e.event_date-1)+time '19:00') at time zone e.timezone))))<1)
      )
  ) then return query select null::uuid,false,0,null::uuid,null::uuid,'removed_or_changed_event'::text;return;end if;
  if p_expires_at<=p_now or p_scheduled_at>p_now+interval '1 minute' or nullif(p_key,'') is null then
    return query select null::uuid,false,0,null::uuid,null::uuid,'expired'::text;return;end if;
  update public.push_deliveries x set status='unknown',lease_until=null,lease_token=null,next_retry_at=null,error='lease expired; outcome unconfirmed'
    where x.profile_id=pid and x.notification_key=p_key and x.status='sending' and x.lease_until<=p_now;
  update public.push_deliveries x set status='expired',next_retry_at=null
    where x.profile_id=pid and x.notification_key=p_key and x.status='retrying' and x.expires_at<=p_now;
  if exists(select 1 from public.push_deliveries x where x.profile_id=pid and x.notification_key=p_key and (x.ok or x.status in ('sent','sending','unknown') or (x.status='retrying' and x.subscription_id<>p_subscription_id))) then
    return query select null::uuid,false,0,null::uuid,null::uuid,'duplicate'::text;return;end if;
  if p_daily_cap>0 then
    -- Accepted sends and active attempts reserve the actual local delivery day.
    -- A retry must not double-count its own logical key, but one crossing midnight
    -- must reserve the new day's capacity before sending.
    select count(distinct x.notification_key) into cap_count from public.push_deliveries x
      where x.profile_id=pid and x.notification_key<>p_key and x.sent_at>=p_day_start and x.sent_at<=p_now
      and x.kind not in ('test','reading_ready','saved_event')
      and (x.ok or x.status in ('sent','sending','retrying','unknown'));
    if cap_count>=p_daily_cap then return query select null::uuid,false,0,null::uuid,null::uuid,'daily_cap'::text;return;end if;
  end if;
  select * into d from public.push_deliveries x where x.subscription_id=p_subscription_id and x.notification_key=p_key;
  if found then
    if d.status<>'retrying' or d.next_retry_at is null or d.next_retry_at>p_now or d.expires_at<=p_now or d.retry_count>=3 then
      return query select d.id,false,d.retry_count,null::uuid,null::uuid,'not_due'::text;return;end if;
    lease:=gen_random_uuid();
    update public.push_deliveries x set status='sending',lease_token=lease,lease_until=p_now+interval '3 minutes',retry_count=x.retry_count+1,next_retry_at=null,sent_at=p_now where x.id=d.id
      returning x.* into d;
    return query select d.id,true,d.retry_count,d.lease_token,d.click_token,'retry'::text;return;
  end if;
  lease:=gen_random_uuid();tok:=gen_random_uuid();
  insert into public.push_deliveries(subscription_id,profile_id,notification_key,kind,category,title,body,url,ok,status,payload,scheduled_at,expires_at,lease_until,lease_token,click_token,sent_at)
    values(p_subscription_id,pid,p_key,p_kind,p_category,p_payload#>>'{notification,title}',p_payload#>>'{notification,body}',p_payload#>>'{notification,url}',false,'sending',p_payload,p_scheduled_at,p_expires_at,p_now+interval '3 minutes',lease,tok,p_now)
    returning * into d;
  return query select d.id,true,d.retry_count,d.lease_token,d.click_token,'claimed'::text;
end $$;
revoke all on function public.claim_push_delivery(uuid,text,text,text,jsonb,timestamptz,timestamptz,integer,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.claim_push_delivery(uuid,text,text,text,jsonb,timestamptz,timestamptz,integer,timestamptz,timestamptz) to service_role;

create or replace function public.finish_push_delivery(p_id uuid,p_lease_token uuid,p_ok boolean,p_status_code integer,p_error text,p_next_retry_at timestamptz,p_now timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
declare d public.push_deliveries%rowtype; final_status text; due timestamptz;
begin
  select * into d from public.push_deliveries x where x.id=p_id;
  if not found then return false;end if;
  perform pg_advisory_xact_lock(hashtextextended(d.profile_id::text,721));
  select * into d from public.push_deliveries x where x.id=p_id for update;
  if d.status<>'sending' or d.lease_token is distinct from p_lease_token then return false;end if;
  if p_ok then final_status:='sent';
  elsif coalesce(p_status_code,0)=0 then final_status:='unknown';
  elsif (p_status_code=429 or p_status_code between 500 and 599) and p_next_retry_at>p_now and p_next_retry_at<d.expires_at and d.retry_count<3 then
    final_status:='retrying';due:=p_next_retry_at;
  elsif d.expires_at<=p_now then final_status:='expired';
  else final_status:='failed';end if;
  update public.push_deliveries set status=final_status,ok=p_ok,status_code=p_status_code,error=left(p_error,300),next_retry_at=due,
    lease_until=null,lease_token=null,accepted_at=case when p_ok then p_now else null end,sent_at=case when p_ok then p_now else sent_at end where id=p_id;
  -- Durable retries and direct sends share the same acceptance bookkeeping.
  if p_ok and d.kind='reading_ready' then
    update public.push_ready_requests r set notified_at=coalesce(r.notified_at,p_now)
      where r.profile_id=d.profile_id and 'ready:'||r.job_id::text=d.notification_key and r.cancelled_at is null;
    update public.generation_jobs j set notified_at=coalesce(j.notified_at,p_now)
      where j.profile_id=d.profile_id and 'ready:'||j.id::text=d.notification_key;
  elsif p_ok and d.kind='bond_month_ready' then
    update public.pair_readings pr set notified_at=coalesce(pr.notified_at,p_now)
      where 'bond_month:'||pr.id::text=d.notification_key
      and exists(select 1 from public.partner_links l where l.id=pr.link_id
        and (l.owner_profile_id=d.profile_id or l.partner_profile_id=d.profile_id));
  end if;
  return true;
end $$;
revoke all on function public.finish_push_delivery(uuid,uuid,boolean,integer,text,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.finish_push_delivery(uuid,uuid,boolean,integer,text,timestamptz,timestamptz) to service_role;

-- A click capability authenticates exactly one accepted notification, never an account or
-- subscription ID alone. Repeat tap reports cannot extend a quiet-today action.
create or replace function public.record_push_click(p_delivery_id uuid,p_click_token uuid,p_action text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare d public.push_deliveries%rowtype; s public.push_subscriptions%rowtype; until_at timestamptz; tz text;
begin
  if p_action not in ('open','quiet_today') then return false;end if;
  select * into d from public.push_deliveries x where x.id=p_delivery_id and x.click_token=p_click_token and x.ok and x.status='sent' and x.sent_at>now()-interval '14 days';
  if not found then return false;end if;
  perform pg_advisory_xact_lock(hashtextextended(d.profile_id::text,721));
  select * into d from public.push_deliveries x where x.id=p_delivery_id and x.click_token=p_click_token and x.ok and x.status='sent' for update;
  if not found then return false;end if;
  if p_action='quiet_today' and d.quieted_at is null then
    select * into s from public.push_subscriptions where id=d.subscription_id and profile_id=d.profile_id and disabled_at is null and consented_at is not null;
    if not found then return false;end if;
    if not exists(select 1 from pg_timezone_names where name=s.timezone) then return false;end if;
    tz:=s.timezone;
    until_at:=(date_trunc('day',now() at time zone tz)+interval '1 day') at time zone tz;
    perform public.update_push_account_settings(d.profile_id,jsonb_build_object('paused_until',greatest(until_at,s.paused_until)));
    update public.push_deliveries set quieted_at=now() where id=d.id;
  end if;
  update public.push_deliveries set clicked_at=coalesce(clicked_at,now()) where id=d.id;
  update public.push_deliveries set read_at=coalesce(read_at,now()) where profile_id=d.profile_id and notification_key=d.notification_key and ok;
  return true;
end $$;
revoke all on function public.record_push_click(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.record_push_click(uuid,uuid,text) to service_role;

-- Legacy notify=true was not an explicit per-job permission; all new requests
-- are represented by the job/device row above. Keep column for compatibility.
alter table public.generation_jobs alter column notify set default false;

-- Inbox is one row per account logical event, including historical devices, with
-- unread count across the full inbox window rather than just the first fetched page.
create or replace function public.get_push_inbox(p_profile_id uuid,p_limit integer)
returns jsonb language sql stable security invoker set search_path='' as $$
  with delivered as (
    select x.*,max(x.read_at) over(partition by x.notification_key) logical_read,
      max(x.clicked_at) over(partition by x.notification_key) logical_clicked
    from public.push_deliveries x
    where x.profile_id=p_profile_id and x.ok and x.sent_at>now()-interval '14 days'
  ), logical as (
    select distinct on(notification_key) * from delivered order by notification_key,sent_at desc,id
  ), items as (
    select id,notification_key,kind,category,title,body,url,sent_at,logical_read read_at,logical_clicked clicked_at,expires_at
    from logical order by sent_at desc,id limit greatest(1,least(coalesce(p_limit,30),100))
  )
  select jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(items) order by sent_at desc,id) from items),'[]'::jsonb),
    'unreadCount',(select count(*) from logical where logical_read is null))
$$;
revoke all on function public.get_push_inbox(uuid,integer) from public,anon,authenticated;
grant execute on function public.get_push_inbox(uuid,integer) to service_role;

create or replace function public.read_push_inbox(p_profile_id uuid,p_ids uuid[] default null)
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
  update public.push_deliveries x set read_at=now()
    where x.profile_id=p_profile_id and x.ok and x.read_at is null and x.sent_at>now()-interval '14 days'
    and (p_ids is null or x.notification_key in(select y.notification_key from public.push_deliveries y where y.profile_id=p_profile_id and y.id=any(p_ids) and y.ok));
  get diagnostics n=row_count;
  return n;
end $$;
revoke all on function public.read_push_inbox(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.read_push_inbox(uuid,uuid[]) to service_role;

-- Cron cleanup is explicit even if no future candidate revisits an abandoned key.
-- A provider call may already have succeeded: stale sending leases are UNKNOWN,
-- never eligible to retry. Retry rows past their original deadline are expired.
create or replace function public.expire_push_deliveries(p_now timestamptz)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare u integer; e integer;
begin
  update public.push_deliveries set status='unknown',lease_until=null,lease_token=null,next_retry_at=null,error='lease expired; outcome unconfirmed'
    where status='sending' and lease_until<=p_now;
  get diagnostics u=row_count;
  update public.push_deliveries set status='expired',next_retry_at=null
    where status='retrying' and expires_at<=p_now;
  get diagnostics e=row_count;
  return jsonb_build_object('unknown',u,'expired',e);
end $$;
revoke all on function public.expire_push_deliveries(timestamptz) from public,anon,authenticated;
grant execute on function public.expire_push_deliveries(timestamptz) to service_role;
