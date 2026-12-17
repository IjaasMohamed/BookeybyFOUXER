-- The ledger remains authoritative. A pending review is independent of the booking change.
create unique index one_pending_review on bookey_mail.events(booking)
 where kind='Refund review pending' and not superseded;

create function bookey_mail.refund_review(r bookey_private.reservations, historical boolean)
returns void language plpgsql set search_path='' as $$
declare e bookey_mail.events; person record;
begin
 if coalesce((bookey_private.payment_summary(r)->>'refundDueMinor')::bigint,0)<=0 then return; end if;
 insert into bookey_mail.events(kind,business,venue,booking)
  values('Refund review pending',r.business_id,r.venue_id,r.id)
  on conflict do nothing returning * into e;
 if not found then return; end if;
 for person in
  select actor uid,'customer' scope from bookey_customer.claims where booking=r.id
  union all select user_id,'owner' from public.business_members where business_id=r.business_id
    and role='owner' and enabled and not lifecycle_blocked
 loop
  if historical then
   insert into bookey_mail.jobs(event,recipient,audience,channel,state,due)
    values(e.seq,person.uid,person.scope,'inbox','available',e.happened);
  else
   perform bookey_mail.enqueue(e,person.uid,person.scope);
  end if;
 end loop;
end $$;

create function bookey_mail.review_change() returns trigger language plpgsql security definer set search_path='' as $$
declare r bookey_private.reservations;
begin
 if tg_table_name='events' then
  select * into strict r from bookey_private.reservations where id=new.booking;
  perform bookey_mail.refund_review(r,false);
 else
  -- The payment command holds the same reservation lock as moves and cancellations.
  select * into strict r from bookey_private.reservations where id=new.booking_id;
  if (bookey_private.payment_summary(r)->>'refundDueMinor')::bigint=0 then
   update bookey_mail.events set superseded=true where booking=r.id and kind='Refund review pending' and not superseded;
  end if;
 end if;
 return new;
end $$;
create trigger review_change after insert on bookey_mail.events for each row
 when (new.kind in ('Booking moved','Booking cancelled','Booking approved','Booking saved'))
 execute function bookey_mail.review_change();
create trigger review_return after insert on bookey_private.payment_entries for each row
 when (new.kind='refund') execute function bookey_mail.review_change();
revoke all on function bookey_mail.refund_review(bookey_private.reservations,boolean),bookey_mail.review_change()
 from public,anon,authenticated,bookey_writer,bookey_portal,bookey_gateway,bookey_notification_job;

-- Restore unresolved obligations on upgrade in-app only, without touching historical payments.
do $$ declare r bookey_private.reservations;
begin
 for r in select * from bookey_private.reservations b where b.state in ('confirmed','walk_in','cancelled')
  and exists(select from bookey_private.payment_entries where booking_id=b.id and kind='collection')
 loop perform bookey_mail.refund_review(r,true); end loop;
end $$;

-- Keep the existing dispatch locks and audience checks. A cancellation may itself require review.
create or replace function bookey_mail.allowed(j bookey_mail.jobs,e bookey_mail.events,sending boolean)
returns boolean language plpgsql set search_path='' as $$
declare u uuid:=j.recipient; b uuid:=e.business; r bookey_private.reservations; i bookey_ops.subscription_invoices;
begin
 if sending then
  perform 1 from auth.users where id=u for share;
  if not found then return false; end if;
  if j.audience='customer' then
   perform 1 from bookey_customer.profiles where actor=u for share;
  else
   perform 1 from public.businesses where id=b for share;
   perform 1 from public.business_members where user_id=u and business_id=b for share;
   perform 1 from public.staff_venues where user_id=u and business_id=b and venue_id=e.venue for share;
   perform 1 from bookey_ops.accounts where user_id=u for share;
   perform 1 from bookey_ops.staff_accounts where user_id=u for share;
  end if;
  if e.booking is not null then perform 1 from bookey_private.reservations where id=e.booking for share; end if;
  if e.invoice is not null then
   perform 1 from bookey_ops.subscription_policy where business_id=b for share;
   perform 1 from bookey_ops.subscription_invoices where id=e.invoice for share;
  end if;
  select * into strict e from bookey_mail.events where seq=j.event for share;
 end if;
 if j.audience='customer' then
  if not bookey_customer.eligible(u) or not exists(select from bookey_customer.profiles
    where actor=u and enabled and (e.kind<>'Optional updates' or updates)) then return false; end if;
  if e.booking is not null and not exists(select from bookey_customer.claims where actor=u and booking=e.booking) then return false; end if;
 else
  if not bookey_ops.member_ok(b,u) or not exists(select from public.business_members m
   where user_id=u and business_id=b and (role='owner' or e.notice is not null or (j.audience='member'
    and exists(select from public.staff_venues where business_id=b and user_id=u and venue_id=e.venue))))
   or exists(select from bookey_ops.accounts where user_id=u and phase<>'ready')
   or exists(select from bookey_ops.staff_accounts where user_id=u and phase<>'ready') then return false; end if;
 end if;
 if sending and e.kind like 'Business %' and not exists(select from public.businesses
  where id=b and e.kind='Business '||status) then return false; end if;
 if e.notice is not null then return e.notice is not distinct from bookey_mail.live_notice(b); end if;
 if e.superseded and (sending or e.kind in ('Booking reminder','Optional updates')) then return false; end if;
 if e.booking is not null then
  select * into r from bookey_private.reservations where id=e.booking and business_id=b and venue_id=e.venue;
  if not found then return false; end if;
  if e.kind='Booking reminder' and (r.state<>'confirmed' or lower(r.span)<>e.relevant
    or lower(r.span)<=bookey_private.booking_now() or r.desk_status in ('completed','checked_in','no_show','pending')) then return false; end if;
  if e.kind='Refund review pending' then
   return not e.superseded and j.audience in ('customer','owner')
    and (bookey_private.payment_summary(r)->>'refundDueMinor')::bigint>0;
  end if;
  if sending and (r.state='cancelled')<>(e.kind='Booking cancelled') then return false; end if;
 end if;
 if e.invoice is not null then
  select * into i from bookey_ops.subscription_invoices where id=e.invoice and business_id=b;
  if not found then return false; end if;
  if e.kind in ('Invoice due','Invoice in grace','Invoice grace ended') then
   return exists(select from bookey_ops.subscription_policy where business_id=b and enabled) and (bookey_private.settlement(i,bookey_private.billing_today())->>'balanceMinor')::bigint>0 and
    e.kind=case when bookey_private.billing_today()=i.due_on then 'Invoice due'
     when bookey_private.billing_today()>i.grace_through then 'Invoice grace ended'
     when bookey_private.billing_today()>i.due_on then 'Invoice in grace' end;
  end if;
 end if;
 return true;
end $$;

-- Fetch current amounts only for authorized review rows, never for transport.
create or replace function bookey_mail.inbox(d jsonb,customer boolean) returns jsonb language plpgsql set search_path='' as $$
declare uid uuid:=auth.uid(); vid uuid:=(d->>'venue')::uuid; bid uuid; cmd text:=d->>'cmd';
 p int:=coalesce((d->>'page')::int,0); filter_in text:=coalesce(d->>'filter','all');
begin
 if customer then
  if vid is not null or d ? 'business' then raise exception using errcode='BK403'; end if;
 elsif vid is null then
  bid:=(d->>'business')::uuid;
  if not bookey_private.owns(bid) then raise exception using errcode='BK403'; end if;
 else
  select business_id into bid from public.venues where id=vid;
  if not (bookey_private.owns(bid) or bookey_private.assigned(bid,vid)) then raise exception using errcode='BK403'; end if;
 end if;
 if cmd in ('read','readAll') then
  update bookey_mail.jobs j set read_at=coalesce(j.read_at,bookey_private.booking_now())
   from bookey_mail.events e where j.event=e.seq and j.recipient=uid and j.channel='inbox'
   and ((cmd='readAll' and j.read_at is null) or j.id=(d->>'id')::uuid) and j.due<=bookey_private.booking_now()
   and (j.audience='customer')=customer and (customer or (e.business=bid and (e.venue is null or e.venue=vid)))
   and bookey_mail.allowed(j,e,false);
  if cmd='read' and not found then raise exception using errcode='BK403'; end if;
  return '{"saved":true}';
 end if;
 if p not between 0 and 10000 or filter_in not in ('all','unread','booking','invoice','announcement')
  then raise exception using errcode='BK422'; end if;
 return (with visible as materialized (
  select j.id,j.read_at,e.*,j.due from bookey_mail.jobs j join bookey_mail.events e on e.seq=j.event
   where j.recipient=uid and j.channel='inbox' and j.due<=bookey_private.booking_now()
    and (j.audience='customer')=customer and (customer or (e.business=bid and (e.venue is null or e.venue=vid)))
    and bookey_mail.allowed(j,e,false)
 ), filtered as (
  select * from visible where filter_in='all' or (filter_in='unread' and read_at is null)
    or (filter_in='booking' and booking is not null) or (filter_in='invoice' and invoice is not null)
    or (filter_in='announcement' and notice is not null)
 ), page_rows as (select * from filtered order by due desc,seq desc limit 10 offset p*10)
 select jsonb_build_object('unread',(select count(*) from visible where read_at is null),
  'more',(select count(*) from filtered)>(p+1)*10,
  'items',coalesce(jsonb_agg(jsonb_build_object('id',v.id,'kind',v.kind,'read',v.read_at is not null,
   'booking',v.booking,'invoice',v.invoice,'time',v.due,'relevant',v.relevant,'past',v.superseded,
   'notice',(select body from bookey_ops.control_events where operation=v.notice),
   'channels',(select jsonb_object_agg(channel,state) from bookey_mail.jobs where event=v.seq and recipient=uid and channel<>'inbox'))
    || case when v.kind='Refund review pending' then jsonb_build_object('refundDueMinor',
      (select bookey_private.payment_summary(r)->'refundDueMinor' from bookey_private.reservations r where r.id=v.booking))
      else '{}'::jsonb end
   order by v.due desc,v.seq desc),'[]')) from page_rows v);
end $$;
