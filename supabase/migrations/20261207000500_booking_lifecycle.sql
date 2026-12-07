-- Null fee means the venue has no approved quote yet. Fixtures configure their own terms.
alter table public.venues add column booking_fee_minor integer check (booking_fee_minor >= 0),
  add column change_notice_minutes integer not null default 720 check (change_notice_minutes between 0 and 43200);
alter table bookey_private.reservations
  add column create_key uuid unique, add column create_payload jsonb,
  add column manage_hash text unique, add column customer_id uuid references auth.users(id),
  add column phone_hash text, add column ip_hash text, add column expires_at timestamptz,
  add column venue_minor bigint, add column fee_minor integer, add column notice_minutes integer;
create index on bookey_private.reservations(expires_at) where state='held';
create index on bookey_private.reservations(phone_hash) where state='held';
create index on bookey_private.reservations(ip_hash) where state='held';

create table bookey_private.booking_operations (
  booking_id uuid not null references bookey_private.reservations, request_key uuid not null,
  payload jsonb not null, primary key (booking_id, request_key)
);
alter table bookey_private.booking_operations enable row level security;
revoke all on bookey_private.booking_operations from public, anon, authenticated;

-- Tests replace this function only in their disposable database. No caller-controlled clock.
create function bookey_private.booking_now() returns timestamptz language sql volatile
set search_path='' as $$ select clock_timestamp() $$;

create function bookey_private.quote(p_resource uuid,p_start timestamptz,p_slots integer)
returns table (occupied tstzrange, amount bigint, fee integer, notice integer)
language plpgsql set search_path='' as $$
declare v public.venues; slot_start timestamptz; slot_end timestamptz;
  local_start timestamp; local_end timestamp; price integer;
begin
  occupied := bookey_private.inventory_span(p_resource,p_start,p_slots);
  select venues.* into strict v from public.venues venues
    join public.resources r on r.venue_id=venues.id where r.id=p_resource;
  if p_start <= bookey_private.booking_now() or v.booking_fee_minor is null then
    raise exception using errcode='BK422',message='not_bookable';
  end if;
  amount := 0; fee := v.booking_fee_minor; notice := v.change_notice_minutes;
  for i in 0..p_slots-1 loop
    slot_start := p_start+make_interval(mins=>i*v.slot_minutes);
    slot_end := slot_start+make_interval(mins=>v.slot_minutes);
    local_start := slot_start at time zone 'Asia/Colombo';
    local_end := slot_end at time zone 'Asia/Colombo';
    if local_start::date <> local_end::date or not exists (
      select from public.opening_hours h where h.resource_id=p_resource
        and h.iso_weekday=extract(isodow from local_start) and local_start::time>=h.opens_at
        and local_end::time<=h.closes_at
        and mod(extract(epoch from (local_start::time-h.opens_at)),v.slot_minutes*60)=0
    ) then raise exception using errcode='BK422',message='outside_hours'; end if;
    select p.hourly_minor into price from public.price_rules p where p.resource_id=p_resource and p.is_published
      and p.valid_from<=slot_start and (p.valid_until is null or p.valid_until>=slot_end)
      order by p.valid_from desc,p.id limit 1;
    if not found then raise exception using errcode='BK422',message='missing_price'; end if;
    amount := amount + price::bigint*v.slot_minutes;
  end loop;
  amount := round(amount::numeric/60)::bigint;
  return next;
end $$;

create function bookey_private.receipt(r bookey_private.reservations) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('id',r.id,'state',r.state,'resource',r.resource_id,'start',lower(r.span),
    'end',upper(r.span),'expiresAt',r.expires_at,'venueMinor',r.venue_minor,'feeMinor',r.fee_minor,'currency','LKR')
$$;

create function bookey_private.release_stale(p_resource uuid) returns void language sql set search_path='' as $$
  update bookey_private.reservations set state='expired' where resource_id=p_resource
    and state='held' and expires_at<=bookey_private.booking_now()
$$;

create function bookey_private.expire_holds() returns integer language plpgsql security definer set search_path='' as $$
declare count_expired integer;
begin
  with due as (select id from bookey_private.reservations where state='held'
    and expires_at<=bookey_private.booking_now() order by expires_at,id limit 500 for update skip locked)
  update bookey_private.reservations r set state='expired' from due where r.id=due.id;
  get diagnostics count_expired=row_count;
  return count_expired;
end $$;

create function bookey_private.create_hold(p_key uuid,p_hash text,p_phone text,p_ip text,p_customer uuid,
  p_resource uuid,p_start timestamptz,p_slots integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r bookey_private.reservations; q record; payload jsonb; new_id uuid; at_time timestamptz;
begin
  if p_key is null or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_phone is null
    or p_phone !~ '^[0-9a-f]{64}$' or p_ip is null or p_ip !~ '^[0-9a-f]{64}$' then
    raise exception using errcode='BK400',message='invalid_identity';
  end if;
  payload:=jsonb_build_array(p_resource,extract(epoch from p_start),p_slots,p_phone,p_customer);
  perform pg_advisory_xact_lock(hashtextextended('create:'||p_key,0));
  select * into r from bookey_private.reservations where create_key=p_key for update;
  if found then
    if r.create_payload<>payload or r.manage_hash<>p_hash then
      raise exception using errcode='BK409',message='key_reused'; end if;
    if r.state='held' and r.expires_at<=bookey_private.booking_now() then
      update bookey_private.reservations set state='expired' where id=r.id returning * into r; end if;
    return bookey_private.receipt(r);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('phone:'||p_phone,0));
  perform pg_advisory_xact_lock(hashtextextended('ip:'||p_ip,0));
  perform pg_advisory_xact_lock(hashtextextended('resource:'||p_resource,0));
  select * into strict q from bookey_private.quote(p_resource,p_start,p_slots);
  perform bookey_private.release_stale(p_resource);
  at_time:=bookey_private.booking_now();
  if (select count(*) from bookey_private.reservations where state='held' and expires_at>at_time and phone_hash=p_phone)>=2
    or (select count(*) from bookey_private.reservations where state='held' and expires_at>at_time and ip_hash=p_ip)>=5 then
    raise exception using errcode='BK429',message='hold_limit';
  end if;
  new_id:=bookey_private.claim_inventory(p_resource,p_start,p_slots,'held');
  update bookey_private.reservations set create_key=p_key,create_payload=payload,manage_hash=p_hash,
    customer_id=p_customer,phone_hash=p_phone,ip_hash=p_ip,venue_minor=q.amount,fee_minor=q.fee,
    notice_minutes=q.notice,expires_at=least(at_time+interval '10 minutes',p_start)
    where id=new_id returning * into r;
  return bookey_private.receipt(r);
end $$;

create function bookey_private.manage_booking(p_id uuid,p_hash text,p_key uuid,p_action text,
  p_resource uuid default null,p_start timestamptz default null,p_slots integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r bookey_private.reservations; q record; prior jsonb; payload jsonb; at_time timestamptz; rid uuid;
begin
  if p_key is null or p_action is null or p_action not in ('confirm','cancel','move') then
    raise exception using errcode='BK400',message='invalid_action'; end if;
  perform pg_advisory_xact_lock(hashtextextended('manage:'||p_id,0));
  select * into r from bookey_private.reservations where id=p_id and manage_hash=p_hash;
  if not found then raise exception using errcode='BK404',message='unknown_booking'; end if;
  -- Take resource locks in a single order before locking any reservation row.
  for rid in select distinct x from unnest(array[r.resource_id,p_resource]) x where x is not null order by x loop
    perform pg_advisory_xact_lock(hashtextextended('resource:'||rid,0));
  end loop;
  select * into strict r from bookey_private.reservations where id=p_id for update;
  at_time:=bookey_private.booking_now();
  if r.state='held' and r.expires_at<=at_time then
    update bookey_private.reservations set state='expired' where id=p_id returning * into r;
  end if;
  if r.state='expired' then return bookey_private.receipt(r); end if;
  payload:=jsonb_build_array(p_action,p_resource,extract(epoch from p_start),p_slots);
  select o.payload into prior from bookey_private.booking_operations o where o.booking_id=p_id and o.request_key=p_key;
  if found then
    if prior<>payload then raise exception using errcode='BK409',message='key_reused'; end if;
    return bookey_private.receipt(r);
  end if;
  if p_action='confirm' then
    if r.state<>'held' then raise exception using errcode='BK409',message='invalid_transition'; end if;
    perform 1 from public.businesses where id=r.business_id and status='active' and approval='approved' for share;
    if not found then raise exception using errcode='BK403',message='inactive'; end if;
    -- Paid production confirmations require the S-05 verified payment adapter.
    if not r.is_demo and r.fee_minor>0 then raise exception using errcode='BK422',message='payment_required'; end if;
    update bookey_private.reservations set state='confirmed' where id=p_id returning * into r;
  else
    if r.state not in ('held','confirmed') then raise exception using errcode='BK409',message='invalid_transition'; end if;
    if r.state='confirmed' and lower(r.span)-make_interval(mins=>r.notice_minutes)<at_time then
      raise exception using errcode='BK403',message='policy_window'; end if;
    if p_action='cancel' then
      update bookey_private.reservations set state='cancelled' where id=p_id returning * into r;
    else
      if not exists (select from public.resources where id=p_resource and venue_id=r.venue_id) then
        raise exception using errcode='BK422',message='different_venue'; end if;
      select * into strict q from bookey_private.quote(p_resource,p_start,p_slots);
      perform bookey_private.release_stale(p_resource);
      update bookey_private.reservations set resource_id=p_resource,span=q.occupied,venue_minor=q.amount,
        fee_minor=q.fee,notice_minutes=q.notice,
        expires_at=least(expires_at,p_start) where id=p_id returning * into r;
    end if;
  end if;
  insert into bookey_private.booking_operations values(p_id,p_key,payload);
  return bookey_private.receipt(r);
end $$;

revoke all on all functions in schema bookey_private from public;
revoke all on function bookey_private.create_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer),
  bookey_private.manage_booking(uuid,text,uuid,text,uuid,timestamptz,integer),
  bookey_private.expire_holds(),bookey_private.release_stale(uuid),bookey_private.booking_now(),
  bookey_private.quote(uuid,timestamptz,integer),bookey_private.receipt(bookey_private.reservations)
  from anon,authenticated;

-- Supabase Cron uses pg_cron. Plain PostgreSQL still supports worker invocations and lazy expiry.
do $schedule$
begin
  if exists(select from pg_available_extensions where name='pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('bookey-expire-holds','* * * * *','select bookey_private.expire_holds()');
  end if;
end $schedule$;
