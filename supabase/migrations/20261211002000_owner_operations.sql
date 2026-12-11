-- WO05A: private supplied details and venue-wide closure authority.
-- Reservation exclusion is unchanged. A closure preserves confirmed inventory.
create table bookey_private.booking_details (
 booking_id uuid primary key references bookey_private.reservations,
 supplied_name text not null check(length(supplied_name) between 1 and 120),
 supplied_phone text not null check(supplied_phone ~ '^\+94[0-9]{9}$'),
 players integer not null check(players between 1 and 10000),
 requests text not null default '' check(length(requests)<=1000),
 channel text not null check(channel in ('walk_in','phone')),
 created_by uuid not null references auth.users,
 created_at timestamptz not null default clock_timestamp(),
 contact_provenance text not null default 'supplied_unverified' check(contact_provenance='supplied_unverified')
);
create table bookey_private.closure_groups (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null, venue_id uuid not null,
 span tstzrange not null check(not isempty(span) and not lower_inf(span) and not upper_inf(span)
  and lower_inc(span) and not upper_inc(span) and isfinite(lower(span)) and isfinite(upper(span))),
 resource_snapshot uuid[] not null,
 reason text not null default '' check(length(reason)<=500),
 created_by uuid not null references auth.users,
 created_at timestamptz not null default clock_timestamp(),
 reopened_by uuid references auth.users, reopened_at timestamptz,
 foreign key(business_id,venue_id) references public.venues(business_id,id),
 check((reopened_at is null)=(reopened_by is null))
);
create index active_venue_closures on bookey_private.closure_groups(venue_id) where reopened_at is null;
create table bookey_private.closure_events (
 sequence bigint generated always as identity primary key,
 closure_id uuid not null references bookey_private.closure_groups,
 actor uuid not null references auth.users,
 recorded_at timestamptz not null default clock_timestamp(),
 event text not null check(event in ('closed','reopened')),
 invalidated_holds integer not null default 0 check(invalidated_holds>=0)
);
create table bookey_private.owner_requests (
 actor uuid not null references auth.users, operation uuid not null,
 venue_id uuid not null references public.venues,
 payload_hash text not null, response jsonb not null,
 primary key(actor,operation)
);
alter table bookey_private.booking_details enable row level security;
alter table bookey_private.closure_groups enable row level security;
alter table bookey_private.closure_events enable row level security;
alter table bookey_private.owner_requests enable row level security;
revoke all on bookey_private.booking_details,bookey_private.closure_groups,bookey_private.closure_events,bookey_private.owner_requests
 from public,anon,authenticated,bookey_gateway,bookey_portal,bookey_writer;
create trigger closure_events_immutable before update or delete on bookey_private.closure_events
 for each row execute function bookey_private.immutable_payment_mode_audit();

-- All application writers take this gate before resource and reservation-row locks.
-- Exclusive per-venue serialization also covers resources added after a closure's audit snapshot.
create function bookey_private.lock_venue(vid uuid) returns void language plpgsql set search_path='' as $$
begin
 if vid is null then raise exception using errcode='BK400',message='invalid_venue'; end if;
 perform pg_advisory_xact_lock_shared(hashtextextended('bookey:configuration',0));
 perform pg_advisory_xact_lock(hashtextextended('venue:'||vid::text,0));
end $$;
create function bookey_private.lock_booking_resource(rid uuid) returns void
language plpgsql security definer set search_path='' as $$
declare vid uuid;
begin
 select venue_id into vid from public.resources where id=rid;
 if vid is null then raise exception using errcode='BK404',message='unavailable'; end if;
 perform bookey_private.lock_venue(vid);
 perform pg_advisory_xact_lock(hashtextextended('resource:'||rid::text,0));
end $$;
create function bookey_private.owner_closed(vid uuid,period tstzrange) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from bookey_private.closure_groups g
  where g.venue_id=vid and g.reopened_at is null and g.span && period)
$$;
create function bookey_private.owner_closed_ranges(vid uuid,period tstzrange) returns tstzmultirange
language sql stable security definer set search_path='' as $$
 select coalesce(range_agg(g.span*period),'{}'::tstzmultirange)
 from bookey_private.closure_groups g where g.venue_id=vid and g.reopened_at is null and g.span && period
$$;
create function bookey_private.assert_open(rid uuid,period tstzrange) returns void
language plpgsql security definer set search_path='' as $$
declare vid uuid;
begin
 perform bookey_private.lock_booking_resource(rid);
 select venue_id into strict vid from public.resources where id=rid;
 if bookey_private.owner_closed(vid,period) then raise exception using errcode='BK409',message='venue_closed'; end if;
end $$;
create function bookey_private.closure_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.state not in ('held','confirmed','walk_in') then return new; end if;
 if TG_OP='UPDATE' then
  if old.state in ('confirmed','walk_in') and new.state=old.state
   and row(new.resource_id,new.span) is not distinct from row(old.resource_id,old.span) then return new; end if;
 end if;
 perform bookey_private.assert_open(new.resource_id,new.busy_span);
 return new;
end $$;
create trigger booking_closure_guard before insert or update of state,span,resource_id on bookey_private.reservations
 for each row execute function bookey_private.closure_guard();

-- Direct configuration DML is serialized as well as the portal setup RPC.
create function bookey_private.configuration_gate() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 -- Statement trigger runs before UPDATE/DELETE obtain any target row lock.
 perform pg_advisory_xact_lock(hashtextextended('bookey:configuration',0));
 return null;
end $$;
create trigger venue_closure_gate before insert or update or delete on public.venues for each statement execute function bookey_private.configuration_gate();
create trigger resource_closure_gate before insert or update or delete on public.resources for each statement execute function bookey_private.configuration_gate();
create trigger hours_closure_gate before insert or update or delete on public.opening_hours for each statement execute function bookey_private.configuration_gate();
create trigger prices_closure_gate before insert or update or delete on public.price_rules for each statement execute function bookey_private.configuration_gate();

revoke all on function bookey_private.lock_venue(uuid),bookey_private.lock_booking_resource(uuid),
 bookey_private.owner_closed(uuid,tstzrange),bookey_private.owner_closed_ranges(uuid,tstzrange),
 bookey_private.assert_open(uuid,tstzrange),bookey_private.closure_guard(),bookey_private.configuration_gate()
 from public,anon,authenticated,bookey_gateway,bookey_portal;
grant execute on function bookey_private.lock_venue(uuid),bookey_private.lock_booking_resource(uuid),
 bookey_private.assert_open(uuid,tstzrange),bookey_private.owner_closed(uuid,tstzrange),
 bookey_private.owner_closed_ranges(uuid,tstzrange) to bookey_writer;


-- Gate existing application writers before their resource/row locks.
create or replace function bookey_private.insert_inventory(p_resource uuid,p_start timestamptz,p_slots integer,p_state text)
returns uuid language plpgsql set search_path='' as $$
declare occupied tstzrange; reservation uuid;
begin
  if p_state is null or p_state not in ('held','confirmed','walk_in','closure') then
    raise exception using errcode='BK400',message='invalid_state'; end if;
  perform bookey_private.lock_booking_resource(p_resource);
  occupied:=bookey_private.inventory_span(p_resource,p_start,p_slots);
  insert into bookey_private.reservations(business_id,venue_id,resource_id,span,state,is_demo)
    select r.business_id,r.venue_id,r.id,occupied,p_state,r.is_demo and v.is_demo and b.is_demo
    from public.resources r join public.venues v on v.id=r.venue_id join public.businesses b on b.id=r.business_id
    where r.id=p_resource returning id into reservation;
  return reservation;
end $$;

create or replace function bookey_private.claim_inventory(p_resource uuid,p_start timestamptz,p_slots integer,p_state text)
returns uuid language plpgsql set search_path='' as $$
begin
  perform bookey_private.lock_booking_resource(p_resource);
  return bookey_private.insert_inventory(p_resource,p_start,p_slots,p_state);
end $$;

create or replace function bookey_private.quote(p_resource uuid,p_start timestamptz,p_slots integer)
returns table (occupied tstzrange, amount bigint, fee integer, notice integer)
language plpgsql set search_path='' as $$
declare v public.venues; slot_start timestamptz; slot_end timestamptz;
  local_start timestamp; local_end timestamp; end_clock time; price integer;
begin
  perform bookey_private.lock_booking_resource(p_resource);
  occupied := bookey_private.inventory_span(p_resource,p_start,p_slots);
  select venues.* into strict v from public.venues venues
    join public.resources r on r.venue_id=venues.id where r.id=p_resource;
  perform bookey_private.assert_open(p_resource,tstzrange(lower(occupied),upper(occupied)+make_interval(mins=>v.buffer_minutes),'[)'));
  select f.fee_minor into fee from bookey_private.venue_fees f where f.venue_id=v.id;
  if p_slots<v.min_booking_slots then raise exception using errcode='BK422',message='minimum_duration'; end if;
  if p_start <= bookey_private.booking_now() or fee is null then
    raise exception using errcode='BK422',message='not_bookable';
  end if;
  amount := 0; notice := v.change_notice_minutes;
  for i in 0..p_slots-1 loop
    slot_start := p_start+make_interval(mins=>i*v.slot_minutes);
    slot_end := slot_start+make_interval(mins=>v.slot_minutes);
    local_start := slot_start at time zone 'Asia/Colombo';
    local_end := slot_end at time zone 'Asia/Colombo';
    -- A slot ending exactly at midnight belongs to the preceding civil day's 24:00 boundary.
    -- Slots crossing a day without ending at that boundary remain invalid.
    end_clock:=case when local_end::date=local_start::date+1 and local_end::time=time '00:00'
      then time '24:00' else local_end::time end;
    if not (local_end::date=local_start::date or
      (local_end::date=local_start::date+1 and local_end::time=time '00:00')) or not exists (
      select from public.opening_hours h where h.resource_id=p_resource
        and h.iso_weekday=extract(isodow from local_start) and local_start::time>=h.opens_at
        and end_clock<=h.closes_at
        and mod(extract(epoch from (local_start::time-h.opens_at)),v.slot_minutes*60)=0
    ) then raise exception using errcode='BK422',message='outside_hours'; end if;
    select p.hourly_minor into price from public.price_rules p where p.resource_id=p_resource and p.is_published
      and p.valid_from<=slot_start and (p.valid_until is null or p.valid_until>=slot_end)
      and p.local_from<=local_start::time and p.local_until>=end_clock
        and (p.category<>'holiday' or p.holiday_date=local_start::date)
        and (p.category<>'weekend' or extract(isodow from local_start) in (6,7))
      order by case p.category when 'holiday' then 5 when 'weekend' then 4 when 'peak' then 3 when 'off_peak' then 2 else 1 end desc,
        p.valid_from desc,p.id limit 1;
    if not found then raise exception using errcode='BK422',message='missing_price'; end if;
    amount := amount + price::bigint*v.slot_minutes;
  end loop;
  amount := round(amount::numeric/60)::bigint;
  return next;
end $$;

create or replace function bookey_private.create_hold(p_key uuid,p_hash text,p_phone text,p_ip text,p_customer uuid,
  p_resource uuid,p_start timestamptz,p_slots integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r bookey_private.reservations; q record; payload jsonb; new_id uuid; at_time timestamptz;
begin
  perform bookey_private.lock_booking_resource(p_resource);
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

create or replace function public.bookey_manual(p_key uuid,p_resource uuid,p_start timestamptz,p_slots integer,p_kind text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare resource public.resources; r bookey_private.reservations; payload jsonb; new_id uuid; q record;
begin
  if p_key is null or p_kind is null or p_kind not in ('walk_in','closure') then
    raise exception using errcode='BK400',message='invalid_manual'; end if;
  perform bookey_private.lock_booking_resource(p_resource);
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

create or replace function bookey_private.manage_booking(p_id uuid,p_hash text,p_key uuid,p_action text,
  p_resource uuid default null,p_start timestamptz default null,p_slots integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r bookey_private.reservations; q record; prior jsonb; payload jsonb; at_time timestamptz; rid uuid;
begin
  if p_key is null or p_action is null or p_action not in ('confirm','cancel','move') then
    raise exception using errcode='BK400',message='invalid_action'; end if;
  select * into r from bookey_private.reservations where id=p_id and manage_hash=p_hash;
  if not found then raise exception using errcode='BK404',message='unknown_booking'; end if;
  perform bookey_private.lock_venue(r.venue_id);
  if p_action='move' and not exists(select from public.resources where id=p_resource and venue_id=r.venue_id) then
   raise exception using errcode='BK422',message='different_venue'; end if;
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
  if p_action='confirm' and r.state='cancelled' and r.cancellation_reason='Venue closed by owner' then
   raise exception using errcode='BK409',message='venue_closed'; end if;
  if p_action='confirm' then
    if r.state not in ('held','confirmed') then raise exception using errcode='BK409',message='invalid_transition'; end if;
    perform 1 from public.businesses where id=r.business_id and status='active' and approval='approved' for share;
    if not found then raise exception using errcode='BK403',message='inactive'; end if;
    if r.state='held' and not bookey_private.pay_at_venue_enabled(r.business_id,r.is_demo) then
      raise exception using errcode='BK422',message='pay_at_venue_disabled'; end if;
    update bookey_private.reservations set state='confirmed' where id=p_id returning * into r;
  else
    if r.state not in ('held','confirmed') or coalesce(r.desk_status,'') in ('checked_in','no_show','completed') then raise exception using errcode='BK409',message='invalid_transition'; end if;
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

create or replace function bookey_ops.desk(vid uuid,op uuid,action text,d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v public.venues; r bookey_private.reservations; q record; record_id uuid; resource uuid; start_at timestamptz;
 prior bookey_ops.desk_requests; payload jsonb:=jsonb_build_array(vid,action,d); why text:=nullif(trim(d->>'reason'),'');
 response jsonb; at_time timestamptz:=bookey_private.booking_now(); target uuid; amount integer:=0;
begin
 perform bookey_private.lock_venue(vid);
 select * into strict v from public.venues where id=vid;
 perform 1 from public.businesses where id=v.business_id for share;
 if not (bookey_private.owns(v.business_id) or bookey_private.assigned(v.business_id,vid,true)) then
   raise exception using errcode='BK403',message='Access denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended('desk:'||op,0));
 select * into prior from bookey_ops.desk_requests where actor=(select auth.uid()) and request_id=op;
 if found then
   if prior.payload<>payload then raise exception using errcode='BK409',message='Key reused'; end if;
   return prior.response;
 end if;
 if action in ('walk_in','block','move') then
   resource:=(d->>'resource')::uuid;start_at:=(d->>'start')::timestamp at time zone 'Asia/Colombo';
   if not exists(select from public.resources where id=resource and venue_id=vid) then raise exception using errcode='BK403',message='Access denied'; end if;
 end if;
 if action in ('walk_in','block') then
   response:=public.bookey_manual(op,resource,start_at,(d->>'slots')::int,case when action='block' then 'closure' else action end);
   record_id:=(response->>'id')::uuid;
 elsif action='bulk_close' then
   if jsonb_array_length(d->'resources') not between 1 and 100 or (d->>'end')::timestamp<=(d->>'start')::timestamp then
     raise exception using errcode='BK400',message='Invalid closure'; end if;
   for target in select distinct value::uuid from jsonb_array_elements_text(d->'resources') order by 1 loop
     perform bookey_ops.setup('blackout',v.business_id,vid,target,d);
     amount:=amount+1;
   end loop;
 else
   perform pg_advisory_xact_lock(hashtextextended('manage:'||((d->>'booking')::uuid)::text,0));
   select * into r from bookey_private.reservations where id=(d->>'booking')::uuid and venue_id=vid;
   if not found then raise exception using errcode='BK403',message='Access denied'; end if;
   for target in select distinct x from unnest(array[r.resource_id,resource]) x where x is not null order by x loop
    perform pg_advisory_xact_lock(hashtextextended('resource:'||target,0));
   end loop;
   select * into r from bookey_private.reservations where id=(d->>'booking')::uuid and venue_id=vid for update;
   if not found then raise exception using errcode='BK403',message='Access denied'; end if;
   record_id:=r.id;
   if action='note' then
     update bookey_private.reservations set staff_note=left(d->>'note',1000) where id=r.id;
   elsif action='unblock' and r.state='closure' then
     update bookey_private.reservations set state='cancelled',cancellation_reason=why where id=r.id;
   elsif action='approve' and r.state='confirmed' and r.desk_status='pending' then
     update bookey_private.reservations set desk_status='approved' where id=r.id;
   elsif action in ('cancel','decline') and r.state in ('held','confirmed','walk_in') and why is not null
     and coalesce(r.desk_status,'') not in ('checked_in','no_show','completed') and (action='cancel' or r.desk_status='pending') then
     update bookey_private.reservations set state='cancelled',cancellation_reason=why,
       desk_status=case when action='decline' then 'declined' else desk_status end where id=r.id;
   elsif action='move' and r.state in ('confirmed','walk_in') and coalesce(r.desk_status,'') not in ('checked_in','no_show','completed') then
     perform pg_advisory_xact_lock(hashtextextended('resource:'||resource,0));
     select * into strict q from bookey_private.quote(resource,start_at,(d->>'slots')::int);
     perform bookey_private.release_stale(resource);
     update bookey_private.reservations set resource_id=resource,span=q.occupied,venue_minor=q.amount,fee_minor=q.fee,notice_minutes=q.notice where id=r.id;
   elsif action='complete' and r.state in ('walk_in','confirmed') and r.desk_status in ('checked_in','completed')
     and at_time>=lower(r.span) then
     if r.desk_status<>'completed' then
       update bookey_private.reservations set desk_status='completed',completed_at=at_time,completed_by=auth.uid() where id=r.id;
     end if;
   elsif action in ('check_in','no_show') and r.state in ('walk_in','confirmed') and coalesce(r.desk_status,'') in ('','approved')
    and ((action='no_show' and at_time>=lower(r.span)) or (action='check_in' and
       (at_time at time zone 'Asia/Colombo')::date=(lower(r.span) at time zone 'Asia/Colombo')::date)) then
     update bookey_private.reservations set desk_status=case action when 'check_in' then 'checked_in' else 'no_show' end where id=r.id;
   else raise exception using errcode='BK409',message='Action unavailable for reservation'; end if;
 end if;
 response:=jsonb_build_object('id',record_id,'updated',greatest(amount,1));
 insert into bookey_ops.desk_requests values(auth.uid(),op,payload,response);
 insert into bookey_ops.audit(business_id,actor,event,reason) values(v.business_id,auth.uid(),action,why);
 return response;
end $$;

create or replace function bookey_ops.record_payment(vid uuid,bid uuid,op uuid,kind text,amount bigint,method text,reference text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r bookey_private.reservations; prior bookey_private.payment_entries; summary jsonb;
begin
 perform bookey_private.lock_venue(vid);
 select * into r from bookey_private.reservations where id=bid and venue_id=vid for update;
 if not found or not bookey_private.owns(r.business_id) then raise exception using errcode='BK403',message='Access denied'; end if;
 if op is null or kind is null or kind not in ('collection','refund') or amount is null or amount<=0
   or method is null or method not in ('cash','bank_transfer','other') or reference is null or length(trim(reference)) not between 1 and 120 then
  raise exception using errcode='BK400',message='Invalid payment record'; end if;
 perform pg_advisory_xact_lock(hashtextextended('payment:'||auth.uid()||':'||op,0));
 select * into prior from bookey_private.payment_entries where actor=auth.uid() and request_key=op;
 if found then
  if prior.booking_id<>bid or prior.kind<>kind or prior.amount_minor<>amount or prior.method<>method or prior.reference<>trim(reference) then
   raise exception using errcode='BK409',message='Key reused'; end if;
  return bookey_private.payment_summary(r);
 end if;
 -- Exact retries above and bounded refund records below remain available after disablement.
 if kind='collection' and not bookey_private.pay_at_venue_enabled(r.business_id,r.is_demo) then
  raise exception using errcode='BK403',message='Pay-at-venue collection is disabled'; end if;
 summary:=bookey_private.payment_summary(r);
 if kind='collection' then
  if r.state not in ('confirmed','walk_in') or amount>(summary->>'balanceMinor')::bigint then
   raise exception using errcode='BK422',message='Invalid collection amount'; end if;
 else
  if amount>(summary->>'refundDueMinor')::bigint then raise exception using errcode='BK422',message='Invalid refund amount'; end if;
 end if;
 insert into bookey_private.payment_entries(booking_id,actor,request_key,kind,amount_minor,method,reference)
 values(bid,auth.uid(),op,kind,amount,method,trim(reference));
 insert into bookey_ops.audit(business_id,actor,event,reason)
 values(r.business_id,auth.uid(),'payment recorded',kind||':'||method);
 return bookey_private.payment_summary(r);
end $$;

create or replace function bookey_ops.setup(action text,bid uuid,vid uuid,rid uuid,d jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare saved uuid;
begin
 if action in ('venue','resource','hours','price') then
  perform pg_advisory_xact_lock(hashtextextended('bookey:configuration',0));
 end if;
 if vid is not null then perform bookey_private.lock_venue(vid); end if;
  saved := bookey_ops.setup_inventory(action,bid,vid,rid,d);
  if action='resource' and d ? 'sportId' then
    update public.resources set sport_id=nullif(d->>'sportId','') where id=saved and venue_id=vid and business_id=bid;
  end if;
  return saved;
end $$;

create or replace function bookey_private.release_stale(p_resource uuid) returns void language plpgsql set search_path='' as $$
begin
 perform bookey_private.lock_booking_resource(p_resource);
 update bookey_private.reservations set state='expired' where resource_id=p_resource and state='held' and expires_at<=bookey_private.booking_now();
end $$;
create or replace function bookey_private.expire_holds() returns integer language plpgsql security definer set search_path='' as $$
declare vid uuid; changed integer; total integer:=0;
begin
 for vid in select distinct venue_id from bookey_private.reservations where state='held' and expires_at<=bookey_private.booking_now() order by venue_id loop
  perform bookey_private.lock_venue(vid);
  with due as (select id from bookey_private.reservations where venue_id=vid and state='held'
   and expires_at<=bookey_private.booking_now() order by expires_at,id limit (500-total) for update skip locked)
  update bookey_private.reservations r set state='expired' from due where r.id=due.id;
  get diagnostics changed=row_count;total:=total+changed;
  if total>=500 then exit; end if;
 end loop;
 return total;
end $$;

-- Owner/scheduling-staff entry points, with no direct grants on supplied contacts.
create function bookey_private.schedule_access(vid uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare bid uuid;
begin
 perform bookey_private.lock_venue(vid);
 select business_id into bid from public.venues where id=vid;
 perform 1 from public.businesses where id=bid for share;
 if bid is null or not(bookey_private.owns(bid) or bookey_private.assigned(bid,vid,true)) then
  raise exception using errcode='BK403',message='Access denied'; end if;
 return bid;
end $$;
create function bookey_private.owner_quote(vid uuid,rid uuid,starts timestamptz,slots integer,players integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare quoted jsonb; q record; capacity integer; buffer integer;
begin
 perform bookey_private.schedule_access(vid);
 perform bookey_private.lock_venue(vid);
 select r.capacity,v.buffer_minutes into capacity,buffer from public.resources r join public.venues v on v.id=r.venue_id
  where r.id=rid and r.venue_id=vid;
 if capacity is null then raise exception using errcode='BK403',message='Access denied'; end if;
 if players is null or players<1 or players>capacity then raise exception using errcode='BK422',message='capacity_exceeded'; end if;
 perform bookey_private.lock_booking_resource(rid);
 select * into strict q from bookey_private.quote(rid,starts,slots);
 perform bookey_private.release_stale(rid);
 if exists(select from bookey_private.reservations r where r.resource_id=rid
  and (r.state in ('confirmed','walk_in','closure') or (r.state='held' and r.expires_at>bookey_private.booking_now()))
  and r.busy_span && tstzrange(lower(q.occupied),upper(q.occupied)+make_interval(mins=>buffer),'[)')) then
  raise exception using errcode='BK409',message='slot_conflict'; end if;
 quoted:=jsonb_build_object('resource',rid,'start',lower(q.occupied),'end',upper(q.occupied),'slots',slots,'players',players,
  'capacity',capacity,'venueMinor',q.amount::text,'feeMinor',q.fee::text,'totalMinor',(q.amount::numeric+q.fee)::text,
  'currency','LKR','pricing','per_hour','addonsSupported',false,'dueNowMinor','0');
 return quoted||jsonb_build_object('revision',md5(quoted::text));
end $$;
create function bookey_ops.owner_quote(vid uuid,rid uuid,starts timestamptz,slots integer,players integer)
returns jsonb language sql volatile security definer set search_path='' as $$
 select bookey_private.owner_quote(vid,rid,starts,slots,players)
$$;
create function bookey_ops.owner_options(vid uuid,rid uuid,day date,from_at timestamptz,to_at timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v public.venues; item record; quoted jsonb; options jsonb:='[]'; low timestamptz; high timestamptz; cap integer;
begin
 perform bookey_private.schedule_access(vid);
 perform bookey_private.lock_venue(vid);
 select * into strict v from public.venues where id=vid;
 select capacity into cap from public.resources where id=rid and venue_id=vid;
 if cap is null then raise exception using errcode='BK403',message='Access denied'; end if;
 low:=coalesce(from_at,day::timestamp at time zone 'Asia/Colombo');
 high:=coalesce(to_at,(day+1)::timestamp at time zone 'Asia/Colombo');
 if day is null or low>=high or high-low>interval '1 day' then
  raise exception using errcode='BK400',message='invalid_interval'; end if;
 perform bookey_private.lock_booking_resource(rid);
 for item in select * from public.bookey_occupancy(rid,day) where occupancy='free' and slot_start>=low and slot_start<high loop
  begin
   quoted:=bookey_private.owner_quote(vid,rid,item.slot_start,v.min_booking_slots,1);
   if (quoted->>'end')::timestamptz+make_interval(mins=>v.buffer_minutes)<=high then
    options:=options||jsonb_build_array(jsonb_build_object('start',item.slot_start,'end',quoted->'end'));
   end if;
  exception when sqlstate 'BK400' or sqlstate 'BK409' or sqlstate 'BK422' or sqlstate 'BK404' then null;
  end;
 end loop;
 return jsonb_build_object('resource',rid,'day',day,'starts',options,'minSlots',v.min_booking_slots,
  'maxSlots',v.max_booking_slots,'slotMinutes',v.slot_minutes,'capacity',cap,'addonsSupported',false,'pricing','per_hour');
end $$;

create function bookey_ops.owner_booking(vid uuid,op uuid,rid uuid,starts timestamptz,slots integer,
 customer_name text,phone text,players integer,requests text,channel text,quote_revision text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare prior bookey_private.owner_requests; payload text; quote jsonb; receipt jsonb; bid uuid;
begin
 perform bookey_private.schedule_access(vid);
 perform bookey_private.lock_venue(vid);
 if quote_revision is null or quote_revision !~ '^[0-9a-f]{32}$' or customer_name is null or length(trim(customer_name)) not between 1 and 120
  or phone is null or phone !~ '^\+94[0-9]{9}$' or requests is null or length(requests)>1000
  or channel is null or channel not in ('walk_in','phone') then
  raise exception using errcode='BK400',message='invalid_customer_details'; end if;
 payload:=md5(jsonb_build_array('owner_booking',vid,rid,extract(epoch from starts),slots,trim(customer_name),phone,players,requests,channel,quote_revision)::text);
 perform pg_advisory_xact_lock(hashtextextended('owner-op:'||auth.uid()||':'||op,0));
 select * into prior from bookey_private.owner_requests where actor=auth.uid() and operation=op;
 if found then
  if prior.venue_id<>vid or prior.payload_hash<>payload then raise exception using errcode='BK409',message='key_reused'; end if;
  return prior.response;
 end if;
 quote:=bookey_private.owner_quote(vid,rid,starts,slots,players);
 if quote->>'revision'<>quote_revision then raise exception using errcode='BK409',message='quote_changed'; end if;
 -- Both channels are manual reserved inventory, not a record of arrival.
 receipt:=public.bookey_manual(op,rid,starts,slots,'walk_in');
 bid:=(receipt->>'id')::uuid;
 insert into bookey_private.booking_details(booking_id,supplied_name,supplied_phone,players,requests,channel,created_by)
 values(bid,trim(customer_name),phone,players,requests,channel,auth.uid());
 insert into bookey_ops.audit(business_id,actor,event,reason)
 select business_id,auth.uid(),'owner booking created',channel from public.venues where id=vid;
 receipt:=jsonb_build_object('booking',bid,'resource',rid,'day',(starts at time zone 'Asia/Colombo')::date,'quote',quote);
 insert into bookey_private.owner_requests values(auth.uid(),op,vid,payload,receipt);
 return receipt;
end $$; then raise exception using errcode='BK400',message='invalid_quote'; end if;
 if op is null or customer_name is null or length(trim(customer_name)) not between 1 and 120
  or phone is null or phone !~ '^\+94[0-9]{9}$' or requests is null or length(requests)>1000
  or channel is null or channel not in ('walk_in','phone') then
  raise exception using errcode='BK400',message='invalid_customer_details'; end if;
 payload:=md5(jsonb_build_array('owner_booking',vid,rid,extract(epoch from starts),slots,trim(customer_name),phone,players,requests,channel)::text);
 perform pg_advisory_xact_lock(hashtextextended('owner-op:'||auth.uid()||':'||op,0));
 select * into prior from bookey_private.owner_requests where actor=auth.uid() and operation=op;
 if found then
  if prior.venue_id<>vid or prior.payload_hash<>payload then raise exception using errcode='BK409',message='key_reused'; end if;
  return prior.response;
 end if;
 quote:=bookey_private.owner_quote(vid,rid,starts,slots,players);
 -- Both channels are manual reserved inventory, not a record of arrival.
 receipt:=public.bookey_manual(op,rid,starts,slots,'walk_in');
 bid:=(receipt->>'id')::uuid;
 insert into bookey_private.booking_details(booking_id,supplied_name,supplied_phone,players,requests,channel,created_by)
 values(bid,trim(customer_name),phone,players,requests,channel,auth.uid());
 update bookey_private.reservations set staff_note=requests where id=bid;
 insert into bookey_ops.audit(business_id,actor,event,reason)
 select business_id,auth.uid(),'owner booking created',channel from public.venues where id=vid;
 receipt:=jsonb_build_object('booking',bid,'resource',rid,'day',(starts at time zone 'Asia/Colombo')::date,'quote',quote);
 insert into bookey_private.owner_requests values(auth.uid(),op,vid,payload,receipt);
 return receipt;
end $$;
create function bookey_ops.owner_operation(vid uuid,op uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare response jsonb;
begin
 perform bookey_private.schedule_access(vid);
 perform bookey_private.lock_venue(vid);
 perform pg_advisory_xact_lock(hashtextextended('owner-op:'||auth.uid()||':'||op,0));
 select r.response into response from bookey_private.owner_requests r where r.actor=auth.uid() and r.operation=op and r.venue_id=vid;
 return jsonb_build_object('recorded',found,'result',response);
end $$;

create function bookey_private.lock_venue_resources(vid uuid) returns void language plpgsql set search_path='' as $$
declare rid uuid;
begin
 perform bookey_private.lock_venue(vid);
 for rid in select id from public.resources where venue_id=vid order by id loop
  perform pg_advisory_xact_lock(hashtextextended('resource:'||rid::text,0));
  perform bookey_private.release_stale(rid);
 end loop;
end $$;
create function bookey_private.closure_period(starts timestamptz) returns tstzrange language plpgsql set search_path='' as $$
declare day date:=(bookey_private.booking_now() at time zone 'Asia/Colombo')::date; first_at timestamptz; last_at timestamptz;
begin
 first_at:=coalesce(starts,day::timestamp at time zone 'Asia/Colombo');
 last_at:=(day+1)::timestamp at time zone 'Asia/Colombo';
 if not isfinite(first_at) or first_at<day::timestamp at time zone 'Asia/Colombo' or first_at>=last_at then
  raise exception using errcode='BK422',message='invalid_closure_day'; end if;
 return tstzrange(first_at,last_at,'[)');
end $$;
create function bookey_private.closure_snapshot(vid uuid,period tstzrange) returns jsonb
language sql stable security definer set search_path='' as $$
 with affected as (
  select r.id,r.resource_id,u.name,lower(r.span) starts,upper(r.span) ends,r.state,r.desk_status,
   bookey_private.payment_summary(r) payment
  from bookey_private.reservations r join public.resources u on u.id=r.resource_id
  where r.venue_id=vid and r.busy_span && period and
   (r.state in ('confirmed','walk_in') or (r.state='held' and r.expires_at>bookey_private.booking_now()))
 ), data as (
  select jsonb_build_object('span',period,'venue',(select to_jsonb(v) from public.venues v where id=vid),
   'resources',(select jsonb_agg(to_jsonb(r) order by r.id) from public.resources r where venue_id=vid),
   'hours',(select jsonb_agg(to_jsonb(h) order by h.id) from public.opening_hours h where venue_id=vid),
   'prices',(select jsonb_agg(to_jsonb(p) order by p.id) from public.price_rules p where venue_id=vid),
   'closures',(select jsonb_agg(jsonb_build_array(g.id,g.span,g.reopened_at) order by g.id)
     from bookey_private.closure_groups g where g.venue_id=vid and g.reopened_at is null),
   'affected',coalesce((select jsonb_agg(to_jsonb(a) order by a.id) from affected a),'[]')) payload
 )
 select jsonb_build_object('revision',md5(payload::text),'start',lower(period),'end',upper(period),
  'day',(lower(period) at time zone 'Asia/Colombo')::date,'serverTime',bookey_private.booking_now(),
  'affected',payload->'affected','resourceCount',(select count(*) from public.resources where venue_id=vid),
  'closures',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'start',lower(g.span),'end',upper(g.span),'reason',g.reason,'reopenedAt',g.reopened_at) order by g.created_at,g.id)
   from bookey_private.closure_groups g where g.venue_id=vid and g.span && bookey_private.closure_period(null)),'[]'),
  'keepsBookings',true,'delivery','not_configured') from data
$$;
create function bookey_ops.closure_preview(vid uuid,starts timestamptz,from_now boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 perform bookey_private.schedule_access(vid);
 perform bookey_private.lock_venue_resources(vid);
 return bookey_private.closure_snapshot(vid,bookey_private.closure_period(case when from_now then bookey_private.booking_now() else starts end));
end $$;
create function bookey_ops.close_today(vid uuid,op uuid,starts timestamptz,revision text,reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare bid uuid; period tstzrange; current_preview jsonb; payload text; prior bookey_private.owner_requests;
 group_id uuid; invalidated integer; response jsonb; resources uuid[];
begin
 bid:=bookey_private.schedule_access(vid);
 perform bookey_private.lock_venue(vid);
 if op is null or revision is null or revision !~ '^[0-9a-f]{32}$' or reason is null or length(reason)>500 then
  raise exception using errcode='BK400',message='invalid_closure'; end if;
 payload:=md5(jsonb_build_array('close_today',vid,extract(epoch from starts),revision,reason)::text);
 perform pg_advisory_xact_lock(hashtextextended('owner-op:'||auth.uid()||':'||op,0));
 select * into prior from bookey_private.owner_requests where actor=auth.uid() and operation=op;
 if found then
  if prior.venue_id<>vid or prior.payload_hash<>payload then raise exception using errcode='BK409',message='key_reused'; end if;
  return prior.response;
 end if;
 perform bookey_private.lock_venue_resources(vid);
 period:=bookey_private.closure_period(starts);
 current_preview:=bookey_private.closure_snapshot(vid,period);
 if current_preview->>'revision'<>revision then raise exception using errcode='BK409',message='preview_changed'; end if;
 select coalesce(array_agg(id order by id),'{}') into resources from public.resources where venue_id=vid;
 insert into bookey_private.closure_groups(business_id,venue_id,span,resource_snapshot,reason,created_by)
 values(bid,vid,period,resources,reason,auth.uid()) returning id into group_id;
 update bookey_private.reservations set state='cancelled',cancellation_reason='Venue closed by owner'
 where venue_id=vid and state='held' and busy_span && period;
 get diagnostics invalidated=row_count;
 insert into bookey_private.closure_events(closure_id,actor,event,invalidated_holds) values(group_id,auth.uid(),'closed',invalidated);
 insert into bookey_ops.audit(business_id,actor,event,reason) values(bid,auth.uid(),'venue closed','Keep existing confirmed bookings');
 response:=jsonb_build_object('closure',group_id,'day',(lower(period) at time zone 'Asia/Colombo')::date,
  'invalidatedHolds',invalidated,'keptBookings',(select count(*) from bookey_private.reservations where venue_id=vid
   and state in ('confirmed','walk_in') and busy_span && period),'delivery','not_configured');
 insert into bookey_private.owner_requests values(auth.uid(),op,vid,payload,response);
 return response;
end $$;
create function bookey_ops.reopen_closure(vid uuid,op uuid,gid uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare bid uuid; g bookey_private.closure_groups; prior bookey_private.owner_requests; payload text; response jsonb;
begin
 bid:=bookey_private.schedule_access(vid);
 perform bookey_private.lock_venue(vid);
 if op is null or gid is null then raise exception using errcode='BK400',message='invalid_closure'; end if;
 payload:=md5(jsonb_build_array('reopen_closure',vid,gid)::text);
 perform pg_advisory_xact_lock(hashtextextended('owner-op:'||auth.uid()||':'||op,0));
 select * into prior from bookey_private.owner_requests where actor=auth.uid() and operation=op;
 if found then
  if prior.venue_id<>vid or prior.payload_hash<>payload then raise exception using errcode='BK409',message='key_reused'; end if;
  return prior.response;
 end if;
 perform bookey_private.lock_venue_resources(vid);
 select * into g from bookey_private.closure_groups where id=gid and venue_id=vid for update;
 if not found then raise exception using errcode='BK403',message='Access denied'; end if;
 if g.reopened_at is null then
  update bookey_private.closure_groups set reopened_at=bookey_private.booking_now(),reopened_by=auth.uid() where id=gid;
  insert into bookey_private.closure_events(closure_id,actor,event) values(gid,auth.uid(),'reopened');
  insert into bookey_ops.audit(business_id,actor,event,reason) values(bid,auth.uid(),'venue reopened','Targeted closure group');
 end if;
 response:=jsonb_build_object('closure',gid,'reopened',true,'day',(lower(g.span) at time zone 'Asia/Colombo')::date);
 insert into bookey_private.owner_requests values(auth.uid(),op,vid,payload,response);
 return response;
end $$;

create or replace function bookey_private.resource_windows(vid uuid,day date)
returns table(resource uuid,name text,open_ranges tstzmultirange,closed_ranges tstzmultirange,
 blocked_ranges tstzmultirange,available_ranges tstzmultirange,booked_minutes numeric,outside_open_minutes numeric)
language sql stable security definer set search_path='' as $$
 with bounds as (select tstzrange(day::timestamp at time zone 'Asia/Colombo',(day+1)::timestamp at time zone 'Asia/Colombo','[)') span),
 resources as (
  select res.id,res.name,b.span,
   coalesce((select range_agg(tstzrange((day+h.opens_at) at time zone 'Asia/Colombo',(day+h.closes_at) at time zone 'Asia/Colombo','[)'))
    from public.opening_hours h where h.resource_id=res.id and h.iso_weekday=extract(isodow from day) and res.is_listed),'{}'::tstzmultirange) opened,
   coalesce((select range_agg(r.span*b.span) from bookey_private.reservations r where r.resource_id=res.id
    and r.state='closure' and r.create_payload->>0='manual' and r.span && b.span),'{}'::tstzmultirange) blocked,
   coalesce((select range_agg(r.span*b.span) from bookey_private.reservations r where r.resource_id=res.id
    and r.state='closure' and r.create_payload->>0 is distinct from 'manual' and r.span && b.span),'{}'::tstzmultirange) closed,
   coalesce((select range_agg(r.busy_span*b.span) from bookey_private.reservations r where r.resource_id=res.id
    and (r.state in ('confirmed','walk_in','closure') or (r.state='held' and r.expires_at>bookey_private.booking_now()))
    and r.busy_span && b.span),'{}'::tstzmultirange) busy,
   coalesce((select range_agg(r.span*b.span) from bookey_private.reservations r where r.resource_id=res.id
    and r.state in ('confirmed','walk_in') and r.span && b.span),'{}'::tstzmultirange) booked
  from public.resources res cross join bounds b where res.venue_id=vid
 )
 select id,name,opened,(tstzmultirange(span)-opened)+closed+bookey_private.owner_closed_ranges(vid,span),blocked,
  opened-busy-bookey_private.owner_closed_ranges(vid,span),
  bookey_private.range_minutes(booked),bookey_private.range_minutes(booked-opened)
 from resources order by name,id
$$;

create or replace function bookey_private.day_metrics(vid uuid,day date) returns jsonb
language sql stable security definer set search_path='' as $$
 with bounds as (select tstzrange(day::timestamp at time zone 'Asia/Colombo',(day+1)::timestamp at time zone 'Asia/Colombo','[)') span),
 capacity as (select coalesce(sum(bookey_private.range_minutes(open_ranges)),0) opened,
  coalesce(sum(booked_minutes),0) booked,coalesce(sum(bookey_private.range_minutes(closed_ranges)),0) closed,
  coalesce(sum(bookey_private.range_minutes(blocked_ranges)),0) blocked,coalesce(sum(outside_open_minutes),0) outside,
  coalesce(sum(bookey_private.range_minutes(closed_ranges*open_ranges)),0) closed_open,
  count(*) filter(where isempty(open_ranges) or isempty(open_ranges-closed_ranges)) closed_resources
  from bookey_private.resource_windows(vid,day)),
 bookings as (select count(*) filter(where state in ('confirmed','walk_in')) count,
  count(*) filter(where state='held' and expires_at>bookey_private.booking_now()) holds,
  count(*) filter(where state='cancelled' or state='expired' or (state='held' and expires_at<=bookey_private.booking_now())) history,
  coalesce(sum(coalesce(venue_minor,0)::numeric+coalesce(fee_minor,0)::numeric)
    filter(where state in ('confirmed','walk_in') and (lower(r.span) at time zone 'Asia/Colombo')::date=day),0) value
  from bookey_private.reservations r cross join bounds b where r.venue_id=vid and r.span && b.span),
 cash as (select coalesce(sum(p.amount_minor) filter(where p.kind='collection'),0) collected,
  coalesce(sum(p.amount_minor) filter(where p.kind='refund'),0) refunded
  from bookey_private.payment_entries p join bookey_private.reservations r on r.id=p.booking_id
  cross join bounds b where r.venue_id=vid and p.recorded_at <@ b.span)
 select jsonb_build_object('day',day,'bookingCount',b.count,'holdCount',b.holds,'historyCount',b.history,
  'openMinutes',c.opened,'bookedMinutes',c.booked,'closedMinutes',c.closed,'blockedMinutes',c.blocked,
  'outsideOpenMinutes',c.outside,'closedOpenMinutes',c.closed_open,'closedResourceCount',c.closed_resources,
  'recordedClosedMinutes',(select coalesce(sum(bookey_private.range_minutes(
   coalesce((select range_agg(r.span*b.span) from bookey_private.reservations r where r.resource_id=u.id
    and r.state='closure' and r.create_payload->>0 is distinct from 'manual' and r.span && b.span),'{}'::tstzmultirange)
   +bookey_private.owner_closed_ranges(vid,b.span))),0)
   from public.resources u cross join bounds b where u.venue_id=vid),'occupancy',case when c.opened>0 then round(c.booked*100/c.opened,2) end,
  'bookedMinor',b.value::text,'collectedMinor',p.collected::text,'refundedMinor',p.refunded::text,
  'netMinor',(p.collected-p.refunded)::text)
 from capacity c cross join bookings b cross join cash p
$$;

create or replace function bookey_ops.calendar(vid uuid,day date,days integer,after_event bigint) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v public.venues; first_slot timestamptz; last_slot timestamptz;
begin
 select * into strict v from public.venues where id=vid;
 if not (bookey_private.owns(v.business_id) or bookey_private.assigned(v.business_id,vid)) then
  raise exception using errcode='BK403',message='Access denied'; end if;
 if days not in (1,7) or day is null or not isfinite(day) then raise exception using errcode='BK400',message='Invalid window'; end if;
 first_slot:=day::timestamp at time zone 'Asia/Colombo';last_slot:=(day+days)::timestamp at time zone 'Asia/Colombo';
 return jsonb_build_object(
  'rows',coalesce((select jsonb_agg(bookey_private.calendar_row(r) order by lower(r.span),r.id)
    from bookey_private.reservations r where r.venue_id=vid and r.span && tstzrange(first_slot,last_slot,'[)')),'[]'),
  'resources',coalesce((select jsonb_agg(jsonb_build_object('id',w.resource,'name',w.name,
    'available',coalesce((select jsonb_agg(jsonb_build_object('start',lower(s),'end',upper(s))) from unnest(w.available_ranges) s),'[]'),
    'closed',coalesce((select jsonb_agg(jsonb_build_object('start',lower(s),'end',upper(s))) from unnest(w.closed_ranges) s),'[]')))
   from bookey_private.resource_windows(vid,day) w),'[]'),
  'closures',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'start',lower(g.span),'end',upper(g.span),
   'reason',g.reason,'reopenedAt',g.reopened_at) order by g.created_at,g.id) from bookey_private.closure_groups g
   where g.venue_id=vid and g.span && tstzrange(first_slot,last_slot,'[)')),'[]'),
  'metrics',bookey_private.day_metrics(vid,day),'serverTime',bookey_private.booking_now(),
  'cursor',coalesce((select max(sequence)::text from bookey_ops.arrivals where venue_id=vid),'0'),
  'count',(select count(*) from bookey_ops.arrivals where venue_id=vid and after_event is not null and sequence>after_event));
end $$;

create or replace function bookey_ops.booking_detail(vid uuid,bid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r bookey_private.reservations; supplied bookey_private.booking_details; can_work boolean; owner_ok boolean; at_time timestamptz:=bookey_private.booking_now();
begin
 select * into r from bookey_private.reservations where id=bid and venue_id=vid;
 if not found or not (bookey_private.owns(r.business_id) or bookey_private.assigned(r.business_id,vid)) then
  raise exception using errcode='BK403',message='Access denied'; end if;
 owner_ok:=bookey_private.owns(r.business_id);
 can_work:=owner_ok or bookey_private.assigned(r.business_id,vid,true);
 select * into supplied from bookey_private.booking_details where booking_id=bid;
 return bookey_private.calendar_row(r)||jsonb_build_object(
  'customer',case when can_work then jsonb_build_object('kind',case when supplied.booking_id is not null then 'Supplied by venue; not verified' when r.customer_id is not null then 'Registered customer'
    when r.phone_hash is not null then 'Guest; verification not recorded' else 'Not recorded' end,'name',supplied.supplied_name,'contact',supplied.supplied_phone,'league',null,'provenance',supplied.contact_provenance) else null end,
  'createdBy',case when can_work then supplied.created_by end,'players',case when can_work then supplied.players end,
  'requests',case when can_work then supplied.requests end,
  'channel',case when supplied.booking_id is not null then supplied.channel when r.create_payload->>0='manual' then 'Venue desk' when r.manage_hash is not null then 'Online' else 'Not recorded' end,
  'addons',null,'completedBy',case when can_work then r.completed_by end,
  'delivery',jsonb_build_object('message','not_configured','receipt','not_configured'),
  'actions',jsonb_build_object(
   'note',can_work,
   'approve',can_work and r.state='confirmed' and r.desk_status='pending',
   'complete',can_work and r.state in ('confirmed','walk_in') and r.desk_status='checked_in' and at_time>=lower(r.span),
   'check_in',can_work and r.state in ('confirmed','walk_in') and coalesce(r.desk_status,'') in ('','approved')
     and (at_time at time zone 'Asia/Colombo')::date=(lower(r.span) at time zone 'Asia/Colombo')::date,
   'no_show',can_work and r.state in ('confirmed','walk_in') and coalesce(r.desk_status,'') in ('','approved') and at_time>=lower(r.span),
   'move',can_work and r.state in ('confirmed','walk_in') and coalesce(r.desk_status,'') not in ('checked_in','no_show','completed'),
   'cancel',can_work and r.state in ('held','confirmed','walk_in') and coalesce(r.desk_status,'') not in ('checked_in','no_show','completed'),
   'unblock',can_work and r.state='closure'),
  'payments',case when owner_ok then coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'kind',p.kind,
    'amountMinor',p.amount_minor::text,'method',p.method,'reference',p.reference,'recordedAt',p.recorded_at) order by p.recorded_at,p.id)
    from bookey_private.payment_entries p where p.booking_id=bid),'[]') else null end,
  'history',coalesce((select jsonb_agg(jsonb_build_object('event',h.event,'at',h.recorded_at,
    'actor',case when can_work then h.actor end,'changes',h.changes) order by h.sequence)
    from bookey_private.reservation_history h where h.booking_id=bid),'[]'));
end $$;

create or replace function public.bookey_occupancy(p_resource uuid,p_day date)
returns table(slot_start timestamptz,slot_end timestamptz,occupancy text)
language sql volatile security definer set search_path='' as $$
  with slots as (
    select distinct start_at,make_interval(mins=>v.slot_minutes) as length, make_interval(mins=>v.buffer_minutes) as buffer
    from public.resources r join public.venues v on v.id=r.venue_id
    join public.opening_hours h on h.resource_id=r.id
    cross join lateral generate_series((p_day+h.opens_at) at time zone 'Asia/Colombo',
      ((p_day+h.closes_at) at time zone 'Asia/Colombo')-make_interval(mins=>v.slot_minutes),
      make_interval(mins=>v.slot_minutes)) start_at
    where r.id=p_resource and h.iso_weekday=extract(isodow from p_day)
      and bookey_private.public_resource(r.id)
  )
  select s.start_at,s.start_at+s.length,case when bookey_private.owner_closed(
    (select venue_id from public.resources where id=p_resource),tstzrange(s.start_at,s.start_at+s.length+s.buffer,'[)')) then 'closed' else coalesce((
    select case r.state when 'held' then 'held' when 'closure' then 'blocked' else 'booked' end
    from bookey_private.reservations r where r.resource_id=p_resource and r.busy_span && tstzrange(s.start_at,s.start_at+s.length+s.buffer,'[)')
      and (r.state in ('confirmed','walk_in','closure') or (r.state='held' and r.expires_at>bookey_private.booking_now()))
    order by lower(r.span) limit 1
  ),'free') end from slots s order by s.start_at
$$;

create or replace function bookey_private.receipt(r bookey_private.reservations) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('id',r.id,'state',r.state,'desk',r.desk_status,'resource',r.resource_id,
  'endReason',case when r.cancellation_reason='Venue closed by owner' then 'venue_closed' end,
  'venue',r.venue_id,'venueName',v.name,'resourceName',u.name,'demo',r.is_demo,
  'start',lower(r.span),'end',upper(r.span),'expiresAt',r.expires_at,
  'changeBefore',lower(r.span)-make_interval(mins=>r.notice_minutes),'slotCount',round(extract(epoch from (upper(r.span)-lower(r.span)))/(v.slot_minutes*60)),'venueMinor',r.venue_minor,'feeMinor',r.fee_minor,
  'noticeMinutes',r.notice_minutes,'currency','LKR','payment',bookey_private.payment_summary(r),
  'qrPayload',case when r.state in ('confirmed','walk_in') then 'bookey:booking:'||r.id end)
 from public.venues v join public.resources u on u.venue_id=v.id
 where v.id=r.venue_id and u.id=r.resource_id
$$;

-- Sanitized public closure projection: no group IDs, reasons, actors or customer fields.
create function public.bookey_closures(units uuid[],day date default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare selected_day date:=coalesce(day,(bookey_private.booking_now() at time zone 'Asia/Colombo')::date);
 period tstzrange; response jsonb;
begin
 if units is null or cardinality(units) not between 1 and 50 or not isfinite(selected_day) then
  raise exception using errcode='BK400',message='invalid_query'; end if;
 period:=tstzrange(selected_day::timestamp at time zone 'Asia/Colombo',(selected_day+1)::timestamp at time zone 'Asia/Colombo','[)');
 select coalesce(jsonb_agg(jsonb_build_object('resource',r.id,'unit',r.name,'venue',v.name,'date',selected_day,
  'serverTime',bookey_private.booking_now(),'closedNow',exists(select from unnest(bookey_private.owner_closed_ranges(v.id,period)) x where bookey_private.booking_now()<@x),
  'intervals',coalesce((select jsonb_agg(jsonb_build_object('start',lower(x),'end',upper(x))) from unnest(bookey_private.owner_closed_ranges(v.id,period)) x),'[]')) order by r.id),'[]')
 into response from public.resources r join public.venues v on v.id=r.venue_id where r.id=any(units) and bookey_private.public_resource(r.id);
 return response;
end $$;

revoke all on function bookey_private.schedule_access(uuid),
 bookey_private.owner_quote(uuid,uuid,timestamptz,integer,integer),bookey_private.lock_venue_resources(uuid),
 bookey_private.closure_period(timestamptz),bookey_private.closure_snapshot(uuid,tstzrange),
 bookey_ops.owner_quote(uuid,uuid,timestamptz,integer,integer),bookey_ops.owner_options(uuid,uuid,date,timestamptz,timestamptz),
 bookey_ops.owner_booking(uuid,uuid,uuid,timestamptz,integer,text,text,integer,text,text,text),
 bookey_ops.owner_operation(uuid,uuid),bookey_ops.closure_preview(uuid,timestamptz,boolean),
 bookey_ops.close_today(uuid,uuid,timestamptz,text,text),bookey_ops.reopen_closure(uuid,uuid,uuid),
 public.bookey_closures(uuid[],date) from public,anon,authenticated,bookey_gateway,bookey_portal,bookey_writer;
grant execute on function bookey_ops.owner_quote(uuid,uuid,timestamptz,integer,integer),
 bookey_ops.owner_options(uuid,uuid,date,timestamptz,timestamptz),
 bookey_ops.owner_booking(uuid,uuid,uuid,timestamptz,integer,text,text,integer,text,text,text),
 bookey_ops.owner_operation(uuid,uuid),bookey_ops.closure_preview(uuid,timestamptz,boolean),
 bookey_ops.close_today(uuid,uuid,timestamptz,text,text),bookey_ops.reopen_closure(uuid,uuid,uuid) to bookey_portal;
grant execute on function public.bookey_closures(uuid[],date) to anon,authenticated,bookey_gateway;

create or replace function bookey_private.record_reservation_history() returns trigger
language plpgsql security definer set search_path='' as $$
declare event_name text;
begin
 if TG_OP='UPDATE' and row(new.state,new.desk_status,new.span,new.resource_id,new.staff_note,new.cancellation_reason)
   is not distinct from row(old.state,old.desk_status,old.span,old.resource_id,old.staff_note,old.cancellation_reason) then return null; end if;
 event_name:=case when TG_OP='INSERT' then 'created'
   when new.desk_status is distinct from old.desk_status then coalesce(new.desk_status,'attendance updated')
   when new.state is distinct from old.state then new.state
   when new.span is distinct from old.span or new.resource_id is distinct from old.resource_id then 'moved'
   else 'note updated' end;
 insert into bookey_private.reservation_history(booking_id,actor,event,changes)
 values(new.id,auth.uid(),event_name,jsonb_build_object('inventory',new.state,'attendance',new.desk_status,
  'reason',new.cancellation_reason,'resource',new.resource_id,'start',lower(new.span),'end',upper(new.span)));
 return null;
end $$;
