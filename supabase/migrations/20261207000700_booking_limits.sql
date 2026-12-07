-- Keep platform fee configuration outside the public venue catalogue and its tenant INSERT grant.
grant usage on schema public to bookey_gateway;
-- A tenant-created resource flag cannot mark bookings on a real business as demo.
create or replace function bookey_private.insert_inventory(p_resource uuid,p_start timestamptz,p_slots integer,p_state text)
returns uuid language plpgsql set search_path='' as $$
declare occupied tstzrange; reservation uuid;
begin
  if p_state is null or p_state not in ('held','confirmed','walk_in','closure') then
    raise exception using errcode='BK400',message='invalid_state'; end if;
  occupied:=bookey_private.inventory_span(p_resource,p_start,p_slots);
  insert into bookey_private.reservations(business_id,venue_id,resource_id,span,state,is_demo)
    select r.business_id,r.venue_id,r.id,occupied,p_state,r.is_demo and v.is_demo and b.is_demo
    from public.resources r join public.venues v on v.id=r.venue_id join public.businesses b on b.id=r.business_id
    where r.id=p_resource returning id into reservation;
  return reservation;
end $$;

create table bookey_private.venue_fees (
  venue_id uuid primary key references public.venues on delete cascade,
  fee_minor integer not null check(fee_minor>=0)
);
alter table bookey_private.venue_fees enable row level security;
revoke all on bookey_private.venue_fees from public,anon,authenticated,bookey_gateway;
grant select on bookey_private.venue_fees to bookey_writer;
create policy quote_settings on bookey_private.venue_fees for select to bookey_writer using(true);
insert into bookey_private.venue_fees select id,booking_fee_minor from public.venues where booking_fee_minor is not null;
create or replace function bookey_private.quote(p_resource uuid,p_start timestamptz,p_slots integer)
returns table (occupied tstzrange, amount bigint, fee integer, notice integer)
language plpgsql set search_path='' as $$
declare v public.venues; slot_start timestamptz; slot_end timestamptz;
  local_start timestamp; local_end timestamp; price integer;
begin
  occupied := bookey_private.inventory_span(p_resource,p_start,p_slots);
  select venues.* into strict v from public.venues venues
    join public.resources r on r.venue_id=venues.id where r.id=p_resource;
  select f.fee_minor into fee from bookey_private.venue_fees f where f.venue_id=v.id;
  if p_start <= bookey_private.booking_now() or fee is null then
    raise exception using errcode='BK422',message='not_bookable';
  end if;
  amount := 0; notice := v.change_notice_minutes;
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

alter table public.venues drop column booking_fee_minor;

create or replace function bookey_private.receipt(r bookey_private.reservations) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('id',r.id,'state',r.state,'resource',r.resource_id,'start',lower(r.span),
    'end',upper(r.span),'expiresAt',r.expires_at,'changeBefore',lower(r.span)-make_interval(mins=>r.notice_minutes),
    'venueMinor',r.venue_minor,'feeMinor',r.fee_minor,'currency','LKR')
$$;

-- Counters are shared across all app processes. Each call commits before the booking transaction.
create table bookey_private.request_limits (
  bucket text not null check (bucket in ('phone','ip')), subject text not null,
  minute timestamptz not null, attempts integer not null check (attempts>0), primary key(bucket,subject)
);
alter table bookey_private.request_limits enable row level security;
revoke all on bookey_private.request_limits from public,anon,authenticated,bookey_gateway;
grant select,insert,update,delete on bookey_private.request_limits to bookey_writer;
create policy rate_counters on bookey_private.request_limits for all to bookey_writer using(true) with check(true);

create function bookey_private.consume_limit(p_bucket text,p_subject text) returns integer
language plpgsql security definer set search_path='' as $$
declare at_time timestamptz:=bookey_private.booking_now(); window_start timestamptz:=date_trunc('minute',at_time);
  ceiling integer; used integer;
begin
  if p_bucket is null or p_bucket not in ('phone','ip') or p_subject is null or p_subject !~ '^[0-9a-f]{64}$' then
    raise exception using errcode='BK400',message='invalid_limit'; end if;
  ceiling:=case p_bucket when 'phone' then 6 else 30 end;
  insert into bookey_private.request_limits as l values(p_bucket,p_subject,window_start,1)
    on conflict(bucket,subject) do update set minute=greatest(excluded.minute,l.minute),
      attempts=case when excluded.minute>l.minute then 1 else least(ceiling+1,l.attempts+1) end
    returning attempts,minute into used,window_start;
  if used<=ceiling then return 0; end if;
  return greatest(1,ceil(extract(epoch from (window_start+interval '1 minute'-at_time)))::integer);
end $$;
grant create on schema bookey_private to bookey_writer;
alter function bookey_private.consume_limit(text,text) owner to bookey_writer;
revoke create on schema bookey_private from bookey_writer;
revoke all on function bookey_private.consume_limit(text,text) from public,anon,authenticated;
grant execute on function bookey_private.consume_limit(text,text) to bookey_gateway;

create function bookey_private.booking_maintenance() returns integer language plpgsql security definer set search_path='' as $$
begin
  delete from bookey_private.request_limits where (bucket,subject) in
    (select bucket,subject from bookey_private.request_limits where minute<bookey_private.booking_now()-interval '1 day'
      order by minute limit 2000 for update skip locked);
  return bookey_private.expire_holds();
end $$;
revoke all on function bookey_private.booking_maintenance() from public,anon,authenticated;
do $schedule$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null or to_regprocedure('cron.schedule(name,text,text)') is not null then
    perform cron.schedule('bookey-expire-holds','* * * * *','select bookey_private.booking_maintenance()');
  end if;
end $schedule$;

-- Also guard the stored topic when a project has other permissive Realtime policies.
do $topics$
begin
  if to_regclass('realtime.messages') is not null then
    alter policy bookey_receive_guard on realtime.messages using (
      topic not like 'bookey:venue:%' or (topic=(select realtime.topic()) and bookey_private.can_receive(topic)));
    alter policy bookey_guest_guard on realtime.messages using (topic not like 'bookey:venue:%');
    alter policy bookey_send_guard on realtime.messages with check (
      topic not like 'bookey:venue:%' and coalesce((select realtime.topic()),'') not like 'bookey:venue:%');
  end if;
end $topics$;

-- A move of an already-confirmed booking may encounter a newly configured fee.
create function bookey_private.check_paid_confirmation() returns trigger language plpgsql set search_path='' as $$
begin
  raise exception using errcode='BK422',message='payment_required';
end $$;
revoke all on function bookey_private.check_paid_confirmation() from public,anon,authenticated;
create trigger require_payment_adapter before insert or update of state,fee_minor,is_demo on bookey_private.reservations
  for each row when (new.state='confirmed' and not new.is_demo and new.fee_minor>0)
  execute function bookey_private.check_paid_confirmation();

-- Check current business status even when replaying a staff request. Closures need no price.
create or replace function public.bookey_manual(p_key uuid,p_resource uuid,p_start timestamptz,p_slots integer,p_kind text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare resource public.resources; r bookey_private.reservations; payload jsonb; new_id uuid; q record;
begin
  if p_key is null or p_kind is null or p_kind not in ('walk_in','closure') then
    raise exception using errcode='BK400',message='invalid_manual'; end if;
  select * into resource from public.resources where id=p_resource;
  if not found or not (bookey_private.manages(resource.business_id) or
    bookey_private.assigned(resource.business_id,resource.venue_id,true)) then
    raise exception using errcode='BK403',message='forbidden'; end if;
  perform 1 from public.businesses where id=resource.business_id and status='active' and approval='approved' for share;
  if not found then raise exception using errcode='BK404',message='unavailable'; end if;
  payload:=jsonb_build_array('manual',auth.uid(),p_kind,p_resource,extract(epoch from p_start),p_slots);
  perform pg_advisory_xact_lock(hashtextextended('create:'||p_key,0));
  select * into r from bookey_private.reservations where create_key=p_key;
  if found then
    if r.create_payload is distinct from payload then raise exception using errcode='BK409',message='key_reused'; end if;
    return bookey_private.receipt(r);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('resource:'||p_resource,0));
  if p_kind='walk_in' then
    select * into strict q from bookey_private.quote(p_resource,p_start,p_slots);
  else
    if p_start<=bookey_private.booking_now() then raise exception using errcode='BK422',message='not_bookable'; end if;
    select null::bigint as amount,null::integer as fee into q;
  end if;
  perform bookey_private.release_stale(p_resource);
  new_id:=bookey_private.claim_inventory(p_resource,p_start,p_slots,p_kind);
  update bookey_private.reservations set create_key=p_key,create_payload=payload,
    venue_minor=case when p_kind='walk_in' then q.amount end,fee_minor=case when p_kind='walk_in' then q.fee end
    where id=new_id returning * into r;
  return bookey_private.receipt(r);
end $$;
