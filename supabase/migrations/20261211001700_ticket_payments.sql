-- WO-03: pay-at-venue receipts, owner-recorded money and recoverable guest tickets.
create table bookey_private.payment_entries (
 id uuid primary key default gen_random_uuid(),
 booking_id uuid not null references bookey_private.reservations(id),
 actor uuid not null references auth.users(id),
 request_key uuid not null,
 kind text not null check(kind in ('collection','refund')),
 amount_minor bigint not null check(amount_minor between 1 and 100000000000),
 method text not null check(method in ('cash','bank_transfer','other')),
 reference text not null check(length(reference) between 1 and 120),
 recorded_at timestamptz not null default clock_timestamp(),
 unique(actor,request_key)
);
alter table bookey_private.payment_entries enable row level security;
revoke all on bookey_private.payment_entries from public,anon,authenticated,bookey_gateway,bookey_portal;
grant select on bookey_private.payment_entries to bookey_writer;
create policy payment_receipts on bookey_private.payment_entries for select to bookey_writer using(true);
create function bookey_private.immutable_payment() returns trigger language plpgsql set search_path='' as $$
begin raise exception using errcode='BK403',message='Payment entries are append-only'; end $$;
create trigger immutable_payment before update or delete on bookey_private.payment_entries
 for each row execute function bookey_private.immutable_payment();

create function bookey_private.payment_summary(r bookey_private.reservations) returns jsonb
language sql stable set search_path='' as $$
 with sums as (
  select coalesce(sum(case kind when 'collection' then amount_minor else -amount_minor end),0)::bigint collected,
    coalesce(sum(amount_minor) filter(where kind='refund'),0)::bigint refunded
  from bookey_private.payment_entries where booking_id=r.id
 ), amount as (
  select *,case when r.state in ('cancelled','expired','closure') then 0
   else coalesce(r.venue_minor,0)::bigint+coalesce(r.fee_minor,0)::bigint end total from sums
 )
 select jsonb_build_object('currency','LKR','collectionMode','pay_at_venue',
  'totalMinor',total,'collectedMinor',collected,'refundedMinor',refunded,
  'balanceMinor',greatest(total-collected,0),'refundDueMinor',greatest(collected-total,0),
  'status',case when collected>total then 'refund_pending' when refunded>0 and collected=0 then 'refunded'
    when collected=0 then 'unpaid' when collected<total then 'partially_paid' else 'paid' end) from amount
$$;

create or replace function bookey_private.receipt(r bookey_private.reservations) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('id',r.id,'state',r.state,'desk',r.desk_status,'resource',r.resource_id,
  'venue',r.venue_id,'venueName',v.name,'resourceName',u.name,'demo',r.is_demo,
  'start',lower(r.span),'end',upper(r.span),'expiresAt',r.expires_at,
  'changeBefore',lower(r.span)-make_interval(mins=>r.notice_minutes),'slotCount',round(extract(epoch from (upper(r.span)-lower(r.span)))/(v.slot_minutes*60)),'venueMinor',r.venue_minor,'feeMinor',r.fee_minor,
  'noticeMinutes',r.notice_minutes,'currency','LKR','payment',bookey_private.payment_summary(r),
  'qrPayload',case when r.state in ('confirmed','walk_in') then 'bookey:booking:'||r.id end)
 from public.venues v join public.resources u on u.venue_id=v.id
 where v.id=r.venue_id and u.id=r.resource_id
$$;

-- Neither a passive reload nor a lost-response retry consumes a verification guess.
create or replace function bookey_private.guest_hold(k uuid,token text,phone text,ip text,unit uuid,starts timestamptz,
 slots integer,cid uuid,sess text,code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare challenge bookey_private.guest_challenges; receipt jsonb; t timestamptz := bookey_private.booking_now();
begin
 select * into challenge from bookey_private.guest_challenges where id=cid and session_hash=sess and phone_hash=phone for update;
 if not found then return null; end if;
 if challenge.hold_key is null then
  if code is null then return null; end if;
  if challenge.attempts>=5 or t>=challenge.issued_at+interval '5 minutes' then return null; end if;
  if code is distinct from challenge.code_hash then
   update bookey_private.guest_challenges set attempts=attempts+1 where id=cid;
   return null;
  end if;
  if starts<t+interval '10 minutes' then raise exception using errcode='BK422',message='not_bookable'; end if;
  update bookey_private.guest_challenges set hold_key=k where id=cid;
 elsif challenge.hold_key<>k then return null;
 end if;
 receipt:=bookey_private.create_hold(k,token,phone,ip,null,unit,starts,slots);
 if not exists(select from bookey_private.reservations where id=(receipt->>'id')::uuid and is_demo) then
  raise exception using errcode='BK403',message='unavailable'; end if;
 return receipt || jsonb_build_object('serverTime',t,'quote',jsonb_build_object(
  'currency','LKR','demo',true,'base',receipt->'venueMinor','tax',0,'serviceFee',receipt->'feeMinor',
  'total',(receipt->>'venueMinor')::bigint+(receipt->>'feeMinor')::bigint,
  'dueNow',0,'dueAtVenue',(receipt->>'venueMinor')::bigint+(receipt->>'feeMinor')::bigint));
end $$;

create function bookey_private.read_ticket(bid uuid,token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r bookey_private.reservations;
begin
 select * into r from bookey_private.reservations where id=bid and manage_hash=token;
 if not found then raise exception using errcode='BK404',message='unknown_booking'; end if;
 -- Read-only expiry projection does not extend or resurrect the allocation.
 if r.state='held' and r.expires_at<=bookey_private.booking_now() then r.state:='expired'; end if;
 return bookey_private.receipt(r)||jsonb_build_object('serverTime',bookey_private.booking_now());
end $$;

-- Every move, including the business desk route, keeps the original fee and change policy.
create function bookey_private.preserve_booking_terms() returns trigger language plpgsql set search_path='' as $$
begin
 if old.state in ('held','confirmed','walk_in') and (new.span is distinct from old.span or new.resource_id is distinct from old.resource_id) then
  if not old.is_demo and old.state='confirmed' and new.fee_minor>0 then
   raise exception using errcode='BK422',message='payment_required'; end if;
  new.fee_minor:=old.fee_minor;
  new.notice_minutes:=old.notice_minutes;
 end if;
 return new;
end $$;
create trigger preserve_booking_terms before update on bookey_private.reservations
 for each row execute function bookey_private.preserve_booking_terms();

create function bookey_ops.record_payment(vid uuid,bid uuid,op uuid,kind text,amount bigint,method text,reference text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r bookey_private.reservations; prior bookey_private.payment_entries; summary jsonb;
begin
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
 -- Record-only synthetic implementation; no provider is invoked and live money remains disabled.
 if not r.is_demo then raise exception using errcode='BK403',message='Live collection is not enabled'; end if;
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

create or replace function bookey_ops.calendar(vid uuid,day date,days integer,after_event bigint) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v public.venues; first_slot timestamptz; last_slot timestamptz;
begin
 select * into strict v from public.venues where id=vid;
 if not (bookey_private.owns(v.business_id) or bookey_private.assigned(v.business_id,vid)) then
  raise exception using errcode='BK403',message='Access denied'; end if;
 if days not in (1,7) or day is null then raise exception using errcode='BK400',message='Invalid window'; end if;
 first_slot:=day::timestamp at time zone 'Asia/Colombo';last_slot:=(day+days)::timestamp at time zone 'Asia/Colombo';
 return jsonb_build_object('rows',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'resource',r.resource_id,
  'name',res.name,'start',lower(r.span),'end',upper(r.span),'state',r.state,'desk',r.desk_status,
  'note',r.staff_note,'reason',r.cancellation_reason,'payment',bookey_private.payment_summary(r),
  'canRecordPayment',bookey_private.owns(v.business_id),'demo',r.is_demo)
  order by lower(r.span),r.id) from bookey_private.reservations r join public.resources res on res.id=r.resource_id
  where r.venue_id=vid and r.span && tstzrange(first_slot,last_slot,'[)') and r.state<>'expired'),'[]'),
  'cursor',coalesce((select max(sequence)::text from bookey_ops.arrivals where venue_id=vid),'0'),
  'count',(select count(*) from bookey_ops.arrivals where venue_id=vid and after_event is not null and sequence>after_event));
end $$;
grant create on schema bookey_private to bookey_writer;
alter function bookey_private.read_ticket(uuid,text) owner to bookey_writer;
revoke create on schema bookey_private from bookey_writer;
revoke all on function bookey_private.read_ticket(uuid,text),bookey_private.payment_summary(bookey_private.reservations),
 bookey_private.immutable_payment(),bookey_private.preserve_booking_terms() from public,anon,authenticated,bookey_gateway,bookey_portal;
grant execute on function bookey_private.payment_summary(bookey_private.reservations) to bookey_writer;
grant execute on function bookey_private.read_ticket(uuid,text) to bookey_gateway;
revoke all on function bookey_ops.record_payment(uuid,uuid,uuid,text,bigint,text,text) from public,anon,authenticated;
grant execute on function bookey_ops.record_payment(uuid,uuid,uuid,text,bigint,text,text) to bookey_portal;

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
    -- Paid production confirmations require the S-05 verified payment adapter.
    if not r.is_demo and r.fee_minor>0 then raise exception using errcode='BK422',message='payment_required'; end if;
    update bookey_private.reservations set state='confirmed' where id=p_id returning * into r;
  else
    if r.state not in ('held','confirmed') or coalesce(r.desk_status,'') in ('checked_in','no_show') then raise exception using errcode='BK409',message='invalid_transition'; end if;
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


-- Use the same resource-before-row ordering as guest lifecycle operations.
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
     and coalesce(r.desk_status,'') not in ('checked_in','no_show') and (action='cancel' or r.desk_status='pending') then
     update bookey_private.reservations set state='cancelled',cancellation_reason=why,
       desk_status=case when action='decline' then 'declined' else desk_status end where id=r.id;
   elsif action='move' and r.state in ('confirmed','walk_in') and coalesce(r.desk_status,'') not in ('checked_in','no_show') then
     perform pg_advisory_xact_lock(hashtextextended('resource:'||resource,0));
     select * into strict q from bookey_private.quote(resource,start_at,(d->>'slots')::int);
     perform bookey_private.release_stale(resource);
     update bookey_private.reservations set resource_id=resource,span=q.occupied,venue_minor=q.amount,fee_minor=q.fee,notice_minutes=q.notice where id=r.id;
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
