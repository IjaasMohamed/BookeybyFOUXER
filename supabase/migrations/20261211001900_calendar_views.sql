-- WO-04: explicit attendance completion and private, append-only booking history.
alter table bookey_private.reservations
 drop constraint reservations_desk_status_check,
 add constraint reservations_desk_status_check check(desk_status in ('pending','approved','declined','checked_in','no_show','completed')),
 add column created_at timestamptz,
 add column completed_at timestamptz,
 add column completed_by uuid references auth.users(id),
 add constraint completion_record check((desk_status is distinct from 'completed' and completed_at is null and completed_by is null)
   or (desk_status is not distinct from 'completed' and completed_at is not null and completed_by is not null));
-- Do not invent creation dates for existing bookings.
alter table bookey_private.reservations alter column created_at set default clock_timestamp();

create table bookey_private.reservation_history (
 sequence bigint generated always as identity primary key,
 booking_id uuid not null references bookey_private.reservations,
 actor uuid, recorded_at timestamptz not null default clock_timestamp(),
 event text not null, changes jsonb not null
);
alter table bookey_private.reservation_history enable row level security;
revoke all on bookey_private.reservation_history from public,anon,authenticated,bookey_gateway,bookey_portal,bookey_writer;

create function bookey_private.record_reservation_history() returns trigger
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
  'resource',new.resource_id,'start',lower(new.span),'end',upper(new.span)));
 return null;
end $$;
create trigger reservation_history after insert or update on bookey_private.reservations
 for each row execute function bookey_private.record_reservation_history();
create trigger reservation_history_immutable before update or delete on bookey_private.reservation_history
 for each row execute function bookey_private.immutable_payment_mode_audit();

-- Defence in depth: no forgotten transition guard may reopen a completed visit.
create function bookey_private.preserve_completion() returns trigger language plpgsql set search_path='' as $$
begin
 if old.desk_status='completed' and row(new.desk_status,new.state,new.resource_id,new.span,new.completed_at,new.completed_by)
   is distinct from row(old.desk_status,old.state,old.resource_id,old.span,old.completed_at,old.completed_by) then
  raise exception using errcode='BK409',message='Completed visit is final'; end if;
 return new;
end $$;
create trigger preserve_completion before update on bookey_private.reservations
 for each row execute function bookey_private.preserve_completion();
revoke all on function bookey_private.record_reservation_history(),bookey_private.preserve_completion()
 from public,anon,authenticated,bookey_gateway,bookey_portal;

create or replace function bookey_ops.desk(vid uuid,op uuid,action text,d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v public.venues; r bookey_private.reservations; q record; record_id uuid; resource uuid; start_at timestamptz;
 prior bookey_ops.desk_requests; payload jsonb:=jsonb_build_array(vid,action,d); why text:=nullif(trim(d->>'reason'),'');
 response jsonb; at_time timestamptz:=bookey_private.booking_now(); target uuid; amount integer:=0;
begin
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

create or replace function bookey_private.manage_booking(p_id uuid,p_hash text,p_key uuid,p_action text,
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



-- Normalise overlapping configured hours before measuring capacity. Listing status is authoritative.
create function bookey_private.range_minutes(ranges tstzmultirange) returns numeric
language sql immutable set search_path='' as $$
 select coalesce(sum(extract(epoch from (upper(r)-lower(r)))/60),0) from unnest(ranges) r
$$;
create function bookey_private.resource_windows(vid uuid,day date)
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
 select id,name,opened,(tstzmultirange(span)-opened)+closed,blocked,opened-busy,
  bookey_private.range_minutes(booked),bookey_private.range_minutes(booked-opened)
 from resources order by name,id
$$;

create function bookey_private.day_metrics(vid uuid,day date) returns jsonb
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
  'recordedClosedMinutes',(select coalesce(sum(extract(epoch from (upper(r.span*b.span)-lower(r.span*b.span)))/60),0)
    from bookey_private.reservations r cross join bounds b where r.venue_id=vid and r.state='closure'
    and r.create_payload->>0 is distinct from 'manual' and r.span && b.span),'occupancy',case when c.opened>0 then round(c.booked*100/c.opened,2) end,
  'bookedMinor',b.value::text,'collectedMinor',p.collected::text,'refundedMinor',p.refunded::text,
  'netMinor',(p.collected-p.refunded)::text)
 from capacity c cross join bookings b cross join cash p
$$;

create function bookey_private.calendar_row(r bookey_private.reservations) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',r.id,'resource',r.resource_id,'name',res.name,
  'start',lower(r.span),'end',upper(r.span),'busyEnd',upper(r.busy_span),
  'state',case when r.state='held' and r.expires_at<=bookey_private.booking_now() then 'expired' else r.state end,
  'desk',r.desk_status,'note',r.staff_note,'reason',r.cancellation_reason,'createdAt',r.created_at,
  'completedAt',r.completed_at,'demo',r.is_demo,
  'display',case
   when r.state='cancelled' then 'Cancelled'
   when r.state='expired' or (r.state='held' and r.expires_at<=bookey_private.booking_now()) then 'Expired'
   when r.state='closure' then case when r.create_payload->>0='manual' then 'Blocked' else 'Closed' end
   when r.desk_status='no_show' then 'No-show'
   when r.desk_status='completed' then 'Completed'
   when r.desk_status='checked_in' then 'In progress'
   when r.state='held' then 'Held' else 'Booked' end,
  'payment',bookey_private.payment_summary(r),
  'canRecordPayment',bookey_private.owns(r.business_id),
  'canRecordCollection',bookey_private.owns(r.business_id) and bookey_private.pay_at_venue_enabled(r.business_id,r.is_demo)
    and r.state in ('confirmed','walk_in') and (bookey_private.payment_summary(r)->>'balanceMinor')::bigint>0,
  'canRecordRefund',bookey_private.owns(r.business_id) and (bookey_private.payment_summary(r)->>'refundDueMinor')::bigint>0)
 from public.resources res where res.id=r.resource_id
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
  'metrics',bookey_private.day_metrics(vid,day),'serverTime',bookey_private.booking_now(),
  'cursor',coalesce((select max(sequence)::text from bookey_ops.arrivals where venue_id=vid),'0'),
  'count',(select count(*) from bookey_ops.arrivals where venue_id=vid and after_event is not null and sequence>after_event));
end $$;

create function bookey_ops.calendar_month(vid uuid,month date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v public.venues; first_day date; next_month date; days_data jsonb; totals jsonb;
begin
 select * into strict v from public.venues where id=vid;
 if not (bookey_private.owns(v.business_id) or bookey_private.assigned(v.business_id,vid)) then
  raise exception using errcode='BK403',message='Access denied'; end if;
 if month is null or not isfinite(month) then raise exception using errcode='BK400',message='Invalid month'; end if;
 first_day:=date_trunc('month',month)::date;next_month:=(first_day+interval '1 month')::date;
 select jsonb_agg(bookey_private.day_metrics(vid,first_day+n) order by n) into days_data
  from generate_series(0,next_month-first_day-1) n;
 select jsonb_build_object(
  'bookingCount',(select count(distinct r.id) from bookey_private.reservations r where r.venue_id=vid
   and r.state in ('confirmed','walk_in') and r.span && tstzrange(first_day::timestamp at time zone 'Asia/Colombo',next_month::timestamp at time zone 'Asia/Colombo','[)')),
  'openMinutes',sum((d->>'openMinutes')::numeric),'bookedMinutes',sum((d->>'bookedMinutes')::numeric),
  'closedMinutes',sum((d->>'closedMinutes')::numeric),'blockedMinutes',sum((d->>'blockedMinutes')::numeric),
  'outsideOpenMinutes',sum((d->>'outsideOpenMinutes')::numeric),
  'occupancy',case when sum((d->>'openMinutes')::numeric)>0 then round(sum((d->>'bookedMinutes')::numeric)*100/sum((d->>'openMinutes')::numeric),2) end,
  'bookedMinor',sum((d->>'bookedMinor')::numeric)::text,'collectedMinor',sum((d->>'collectedMinor')::numeric)::text,
  'refundedMinor',sum((d->>'refundedMinor')::numeric)::text,'netMinor',sum((d->>'netMinor')::numeric)::text)
 into totals from jsonb_array_elements(days_data) d;
 return jsonb_build_object('month',first_day,'days',days_data,'totals',totals);
end $$;

create function bookey_ops.booking_detail(vid uuid,bid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r bookey_private.reservations; can_work boolean; owner_ok boolean; at_time timestamptz:=bookey_private.booking_now();
begin
 select * into r from bookey_private.reservations where id=bid and venue_id=vid;
 if not found or not (bookey_private.owns(r.business_id) or bookey_private.assigned(r.business_id,vid)) then
  raise exception using errcode='BK403',message='Access denied'; end if;
 owner_ok:=bookey_private.owns(r.business_id);
 can_work:=owner_ok or bookey_private.assigned(r.business_id,vid,true);
 return bookey_private.calendar_row(r)||jsonb_build_object(
  'customer',case when can_work then jsonb_build_object('kind',case when r.customer_id is not null then 'Registered customer'
    when r.phone_hash is not null then 'Guest; verification not recorded' else 'Not recorded' end,'name',null,'contact',null,'league',null) else null end,
  'channel',case when r.create_payload->>0='manual' then 'Venue desk' when r.manage_hash is not null then 'Online' else 'Not recorded' end,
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
revoke all on function bookey_private.range_minutes(tstzmultirange),bookey_private.resource_windows(uuid,date),
 bookey_private.day_metrics(uuid,date),bookey_private.calendar_row(bookey_private.reservations),
 bookey_ops.calendar_month(uuid,date),bookey_ops.booking_detail(uuid,uuid)
 from public,anon,authenticated,bookey_gateway,bookey_portal,bookey_writer;
grant execute on function bookey_ops.calendar_month(uuid,date),bookey_ops.booking_detail(uuid,uuid) to bookey_portal;

create or replace function bookey_private.quote(p_resource uuid,p_start timestamptz,p_slots integer)
returns table (occupied tstzrange, amount bigint, fee integer, notice integer)
language plpgsql set search_path='' as $$
declare v public.venues; slot_start timestamptz; slot_end timestamptz;
  local_start timestamp; local_end timestamp; end_clock time; price integer;
begin
  occupied := bookey_private.inventory_span(p_resource,p_start,p_slots);
  select venues.* into strict v from public.venues venues
    join public.resources r on r.venue_id=venues.id where r.id=p_resource;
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


