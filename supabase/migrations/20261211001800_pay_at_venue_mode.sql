-- Trusted pay-at-venue opt-in. No business is enabled by this migration.
-- Only the database operator may change this private setting after the hosted approval gate.
create table bookey_private.pay_at_venue_settings (
 business_id uuid primary key references public.businesses on delete cascade,
 enabled boolean not null default false,
 authorization_ref text not null check(length(trim(authorization_ref)) between 1 and 200)
);
alter table bookey_private.pay_at_venue_settings enable row level security;
revoke all on bookey_private.pay_at_venue_settings from public,anon,authenticated,bookey_gateway,bookey_portal,bookey_writer;
grant select on bookey_private.pay_at_venue_settings to bookey_writer;
create policy payment_mode_read on bookey_private.pay_at_venue_settings for select to bookey_writer using(true);

create table bookey_private.pay_at_venue_audit (
 sequence bigint generated always as identity primary key,
 business_id uuid not null,
 enabled boolean not null,
 authorization_ref text not null,
 operator_role text not null,
 changed_at timestamptz not null default clock_timestamp()
);
alter table bookey_private.pay_at_venue_audit enable row level security;
revoke all on bookey_private.pay_at_venue_audit from public,anon,authenticated,bookey_gateway,bookey_portal,bookey_writer;
create function bookey_private.audit_payment_mode() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='UPDATE' and new.business_id<>old.business_id then
  raise exception using errcode='BK400',message='Payment mode business is immutable'; end if;
 if TG_OP='DELETE' then
  insert into bookey_private.pay_at_venue_audit(business_id,enabled,authorization_ref,operator_role)
  values(old.business_id,false,old.authorization_ref,session_user);
  return old;
 end if;
 insert into bookey_private.pay_at_venue_audit(business_id,enabled,authorization_ref,operator_role)
 values(new.business_id,new.enabled,new.authorization_ref,session_user);
 return new;
end $$;
create trigger payment_mode_audit after insert or update or delete on bookey_private.pay_at_venue_settings
 for each row execute function bookey_private.audit_payment_mode();
create function bookey_private.immutable_payment_mode_audit() returns trigger language plpgsql set search_path='' as $$
begin raise exception using errcode='BK403',message='Payment mode audit is append-only'; end $$;
create trigger payment_mode_audit_immutable before update or delete on bookey_private.pay_at_venue_audit
 for each row execute function bookey_private.immutable_payment_mode_audit();
revoke all on function bookey_private.audit_payment_mode(),bookey_private.immutable_payment_mode_audit()
 from public,anon,authenticated,bookey_gateway,bookey_portal,bookey_writer;

create function bookey_private.pay_at_venue_enabled(bid uuid,demo boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((select (demo and b.is_demo) or coalesce(s.enabled,false)
  from public.businesses b left join bookey_private.pay_at_venue_settings s on s.business_id=b.id
  where b.id=bid),false)
$$;
grant create on schema bookey_private to bookey_writer;
alter function bookey_private.pay_at_venue_enabled(uuid,boolean) owner to bookey_writer;
revoke create on schema bookey_private from bookey_writer;
revoke all on function bookey_private.pay_at_venue_enabled(uuid,boolean) from public,anon,authenticated,bookey_gateway,bookey_portal;

-- Guard every insertion of a non-demo hold/confirmation, including internal inventory paths.
-- Existing same-state bookings remain serviceable after disablement; a held->confirmed transition does not.
create or replace function bookey_private.check_paid_confirmation() returns trigger language plpgsql set search_path='' as $$
begin
 if TG_OP='UPDATE' then
  if old.state=new.state and not old.is_demo and old.business_id=new.business_id then return new; end if;
 end if;
 if not bookey_private.pay_at_venue_enabled(new.business_id,new.is_demo) then
  raise exception using errcode='BK422',message='pay_at_venue_disabled'; end if;
 return new;
end $$;
drop trigger require_payment_adapter on bookey_private.reservations;
create trigger require_payment_adapter before insert or update of state,fee_minor,is_demo,business_id on bookey_private.reservations
 for each row when (new.state in ('held','confirmed') and not new.is_demo)
 execute function bookey_private.check_paid_confirmation();

create or replace function bookey_private.preserve_booking_terms() returns trigger language plpgsql set search_path='' as $$
begin
 if old.state in ('held','confirmed','walk_in') and (new.span is distinct from old.span or new.resource_id is distinct from old.resource_id) then
  new.fee_minor:=old.fee_minor;
  new.notice_minutes:=old.notice_minutes;
 end if;
 return new;
end $$;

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
 return receipt || jsonb_build_object('serverTime',t,'quote',jsonb_build_object(
  'currency','LKR','demo',receipt->'demo','base',receipt->'venueMinor','tax',0,'serviceFee',receipt->'feeMinor',
  'total',(receipt->>'venueMinor')::bigint+(receipt->>'feeMinor')::bigint,
  'dueNow',0,'dueAtVenue',(receipt->>'venueMinor')::bigint+(receipt->>'feeMinor')::bigint));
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

create or replace function bookey_ops.record_payment(vid uuid,bid uuid,op uuid,kind text,amount bigint,method text,reference text)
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
  'canRecordPayment',bookey_private.owns(v.business_id),
  'canRecordCollection',bookey_private.owns(v.business_id) and bookey_private.pay_at_venue_enabled(r.business_id,r.is_demo)
    and r.state in ('confirmed','walk_in') and (bookey_private.payment_summary(r)->>'balanceMinor')::bigint>0,
  'canRecordRefund',bookey_private.owns(v.business_id) and (bookey_private.payment_summary(r)->>'refundDueMinor')::bigint>0,
  'demo',r.is_demo)
  order by lower(r.span),r.id) from bookey_private.reservations r join public.resources res on res.id=r.resource_id
  where r.venue_id=vid and r.span && tstzrange(first_slot,last_slot,'[)') and r.state<>'expired'),'[]'),
  'cursor',coalesce((select max(sequence)::text from bookey_ops.arrivals where venue_id=vid),'0'),
  'count',(select count(*) from bookey_ops.arrivals where venue_id=vid and after_event is not null and sequence>after_event));
end $$;
