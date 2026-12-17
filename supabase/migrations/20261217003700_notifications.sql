-- Source rows and receipts commit together. No address, free text or access token in the outbox.
create schema bookey_mail;
revoke all on schema bookey_mail from public,anon,authenticated,bookey_portal,bookey_gateway,bookey_writer;
create table bookey_mail.events(
 seq bigint generated always as identity primary key,
 kind text not null check(length(kind) between 1 and 40), version smallint not null default 1 check(version=1),
 business uuid, venue uuid, booking uuid, invoice uuid, notice uuid,
 happened timestamptz not null default bookey_private.booking_now(),
 relevant timestamptz, superseded boolean not null default false
);
create index current_lifecycle_event on bookey_mail.events(business) where kind like 'Business %' and not superseded;
create index notification_booking on bookey_mail.events(booking,seq desc);
create table bookey_mail.mock_routes(
 channel text primary key check(channel in ('sms','email','whatsapp')),
 adapter text not null check(adapter in ('MockKeyed','MockOnce'))
);
create table bookey_mail.jobs(
 id uuid primary key default gen_random_uuid(), event bigint not null references bookey_mail.events,
 recipient uuid not null, audience text not null check(audience in ('customer','member','owner')),
 channel text not null check(channel in ('inbox','email','sms','whatsapp')), adapter text,
 state text not null check(state in ('available','queued','processing','accepted','failed','disabled','suppressed','unknown','dead')),
 due timestamptz not null, read_at timestamptz, attempts int not null default 0,
 lease uuid, expires timestamptz, started boolean not null default false,
 unique(event,recipient,channel)
);
create index inbox_lookup on bookey_mail.jobs(recipient,event desc) where channel='inbox';
create index dispatch_lookup on bookey_mail.jobs(due) where state in ('queued','failed','processing');
create table bookey_mail.attempts(
 id bigint generated always as identity primary key, job uuid not null references bookey_mail.jobs,
 at_time timestamptz not null default bookey_private.booking_now(),
 outcome text not null check(outcome in ('processing','dispatch','accepted','failed','dead','suppressed','disabled','expired','unknown','retry')),
 actor uuid
);
create table bookey_mail.preferences(
 actor uuid not null, opted_in boolean not null, recorded_at timestamptz not null default bookey_private.booking_now()
);

create function bookey_mail.enqueue(e bookey_mail.events, who uuid, scope text) returns void
language sql set search_path='' as $$
 insert into bookey_mail.jobs(event,recipient,audience,channel,adapter,state,due)
 select e.seq,who,scope,c.channel,m.adapter,
   case when c.channel='inbox' then 'available' when m.adapter is null then 'disabled' else 'queued' end,
   case when e.kind='Booking reminder' then greatest(e.happened,e.relevant-interval '1 hour') else e.happened end
 from unnest(array['inbox','email','sms','whatsapp']) c(channel)
 left join bookey_mail.mock_routes m using(channel)
 where e.notice is null or c.channel='inbox'
 on conflict do nothing
$$;

create function bookey_mail.emit(label text,bid uuid,vid uuid default null,rid uuid default null,
 moment timestamptz default null,iid uuid default null,announcement uuid default null,customer uuid default null)
returns void language plpgsql set search_path='' as $$
declare e bookey_mail.events; uid uuid;
begin
 insert into bookey_mail.events(kind,business,venue,booking,invoice,relevant,notice)
 values(label,bid,vid,rid,iid,moment,announcement) returning * into e;
 if rid is not null then
  select actor into customer from bookey_customer.claims where booking=rid;
 end if;
 if customer is not null then perform bookey_mail.enqueue(e,customer,'customer'); end if;
 for uid in select user_id from public.business_members m where business_id=bid and enabled
  and (not lifecycle_blocked or label like 'Business %')
  and (role='owner' or announcement is not null or exists(select from public.staff_venues s
   where s.business_id=bid and s.venue_id=vid and s.user_id=m.user_id))
 loop
  perform bookey_mail.enqueue(e,uid,case when vid is null and announcement is null then 'owner' else 'member' end);
 end loop;
end $$;

create function bookey_mail.reserve_event() returns trigger language plpgsql security definer set search_path='' as $$
declare label text;
begin
 if new.state in ('confirmed','walk_in') then
  if old.state in ('confirmed','walk_in') then
   if (old.span,old.resource_id) is distinct from (new.span,new.resource_id) then label:='Booking moved';
   elsif old.desk_status='pending' and new.desk_status='approved' then label:='Booking approved';
   else return new; end if;
  else label:=case when new.desk_status='pending' then 'Booking awaiting approval' else 'Booking confirmed' end;
  end if;
 elsif new.state='cancelled' and old.state in ('confirmed','walk_in') then label:='Booking cancelled';
 else return new; end if;
 update bookey_mail.events set superseded=true where booking=new.id and not superseded;
 perform bookey_mail.emit(label,new.business_id,new.venue_id,new.id,lower(new.span));
 if new.state='confirmed' and new.desk_status is distinct from 'pending' then
  perform bookey_mail.emit('Booking reminder',new.business_id,new.venue_id,new.id,lower(new.span));
 end if;
 return new;
end $$;
create trigger a_booking_event after insert or update of state,span,resource_id,desk_status on bookey_private.reservations
 for each row execute function bookey_mail.reserve_event();

create function bookey_mail.claim_event() returns trigger language plpgsql security definer set search_path='' as $$
declare e bookey_mail.events; r bookey_private.reservations;
begin
 select * into strict r from bookey_private.reservations where id=new.booking for share;
 for e in select * from bookey_mail.events where booking=r.id and not superseded loop
  perform bookey_mail.enqueue(e,new.actor,'customer');
 end loop;
 if not found then
  insert into bookey_mail.events(kind,business,venue,booking,relevant)
   values('Booking saved',r.business_id,r.venue_id,r.id,lower(r.span)) returning * into e;
  perform bookey_mail.enqueue(e,new.actor,'customer');
  if r.state='confirmed' and r.desk_status is distinct from 'pending' and lower(r.span)>bookey_private.booking_now() then
   insert into bookey_mail.events(kind,business,venue,booking,relevant)
    values('Booking reminder',r.business_id,r.venue_id,r.id,lower(r.span)) returning * into e;
   perform bookey_mail.enqueue(e,new.actor,'customer');
  end if;
 end if;
 return new;
end $$;
create trigger claim_event after insert on bookey_customer.claims for each row execute function bookey_mail.claim_event();

create function bookey_mail.business_event() returns trigger language plpgsql security definer set search_path='' as $$
declare r record; i bookey_ops.subscription_invoices; label text; moment timestamptz;
begin
 if tg_table_name='closure_groups' then
  for r in select * from bookey_private.reservations where venue_id=new.venue_id and state in ('confirmed','walk_in')
   and resource_id=any(new.resource_snapshot) and span && new.span loop
   perform bookey_mail.emit('Closure · booking kept',r.business_id,r.venue_id,r.id,lower(r.span));
  end loop;
 elsif tg_table_name='businesses' then
  if old.status is distinct from new.status then
   -- Membership lifecycle_blocked changes just after this row. Check access on read and dispatch.
   update bookey_mail.events set superseded=true where business=new.id and kind like 'Business %' and not superseded;
   perform bookey_mail.emit('Business '||new.status,new.id);
  end if;
 elsif tg_table_name='profiles' then
  if old.updates is distinct from new.updates then
   insert into bookey_mail.preferences(actor,opted_in) values(new.actor,new.updates);
   update bookey_mail.events e set superseded=true where kind='Optional updates' and not superseded
    and exists(select from bookey_mail.jobs where event=e.seq and recipient=new.actor);
   if new.updates then perform bookey_mail.emit('Optional updates',null,customer=>new.actor); end if;
  end if;
 else
  if tg_table_name='subscription_invoices' then i:=new; label:='Invoice issued'; moment:=i.issued_at;
  else
   select * into strict i from bookey_ops.subscription_invoices where id=new.invoice_id;
   if tg_table_name='subscription_entries' then
    label:='Invoice '||new.kind; moment:=new.occurred_on::timestamp at time zone 'Asia/Colombo';
   else
    label:=case new.stage when 'grace' then 'Invoice in grace' when 'expired' then 'Invoice grace ended' else 'Invoice due' end;
    moment:=(case new.stage when 'due' then i.due_on when 'grace' then i.due_on+1 else i.grace_through+1 end)::timestamp at time zone 'Asia/Colombo';
   end if;
  end if;
  perform bookey_mail.emit(label,i.business_id,moment=>moment,iid=>i.id);
 end if;
 return new;
end $$;
create trigger closure_event after insert on bookey_private.closure_groups for each row execute function bookey_mail.business_event();
create trigger lifecycle_event after update of status on public.businesses for each row execute function bookey_mail.business_event();
create trigger preference_event after update of updates on bookey_customer.profiles for each row execute function bookey_mail.business_event();
create trigger issued_event after insert on bookey_ops.subscription_invoices for each row execute function bookey_mail.business_event();
create trigger entry_event after insert on bookey_ops.subscription_entries for each row execute function bookey_mail.business_event();
create trigger reminder_event after insert on bookey_ops.subscription_reminders for each row execute function bookey_mail.business_event();

-- Announcements share the existing immutable revision chain. Only a draft defines a window.
alter table bookey_ops.control_events add column visible_from timestamptz, add column visible_until timestamptz;
create function bookey_mail.schedule_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.kind<>'notice' then return new; end if;
 if new.decision='draft' then
  if new.body ~* '[<>]|https?:|javascript:|www[.]|//|data:' then raise exception using errcode='BK422'; end if;
  new.visible_from:=coalesce(nullif(current_setting('bookey.starts',true),'')::timestamptz,bookey_private.booking_now());
  new.visible_until:=coalesce(nullif(current_setting('bookey.ends',true),'')::timestamptz,new.visible_from+interval '7 days');
  if not isfinite(new.visible_from) or not isfinite(new.visible_until) or new.visible_until<=new.visible_from
    or new.visible_until>new.visible_from+interval '90 days' then raise exception using errcode='BK422'; end if;
 elsif new.decision='publish' then
  select visible_from,visible_until into new.visible_from,new.visible_until from bookey_ops.control_events
   where target=new.target and kind='notice' and revision=new.revision-1;
  if new.visible_until is null or new.visible_until<=bookey_private.booking_now() then raise exception using errcode='BK422'; end if;
  perform bookey_mail.emit('Announcement',new.business_id,announcement=>new.operation);
 end if;
 return new;
end $$;
create trigger schedule_notice before insert on bookey_ops.control_events for each row execute function bookey_mail.schedule_notice();

create function bookey_mail.live_notice(bid uuid) returns uuid language sql set search_path='' as $$
 select case when decision='publish' and bookey_private.booking_now()>=coalesce(visible_from,recorded_at)
   and bookey_private.booking_now()<coalesce(visible_until,recorded_at+interval '7 days') then operation end
 from bookey_ops.control_events where target=bid and kind='notice' and decision<>'draft' order by revision desc limit 1
$$;

-- Dispatch locks mutable authorization and source rows through the Mock effect.
create function bookey_mail.allowed(j bookey_mail.jobs,e bookey_mail.events,sending boolean)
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

create table bookey_mail.pulse(singleton boolean primary key check(singleton), checked timestamptz not null);
create function bookey_mail.log_result(jid uuid,outcome_in text) returns void language sql set search_path='' as $$
 insert into bookey_mail.attempts(job,outcome) values(jid,outcome_in)
$$;

-- Claim one job per transaction. The durable dispatch marker must commit BEFORE an effect.
create function bookey_mail.claim() returns jsonb language plpgsql security definer set search_path='' as $$
declare j bookey_mail.jobs; t timestamptz:=bookey_private.booking_now(); terminal text;
begin
 select * into j from bookey_mail.jobs where
  (state in ('queued','failed') and due<=t) or (state='processing' and expires<=t)
  order by due,id limit 1 for update skip locked;
 if not found then return null; end if;
 if j.state='processing' then
  if j.started and (j.adapter='MockOnce' or j.attempts>=3) then terminal:='unknown';
  elsif j.attempts>=3 then terminal:='dead';
  end if;
  perform bookey_mail.log_result(j.id,coalesce(terminal,'expired'));
  if terminal is not null then
   update bookey_mail.jobs set state=terminal,lease=null where id=j.id;
   return jsonb_build_object('state',terminal);
  end if;
 end if;
 update bookey_mail.jobs set lease=gen_random_uuid(),expires=t+interval '30 seconds',state='processing',
  attempts=attempts+1,started=false where id=j.id returning * into j;
 perform bookey_mail.log_result(j.id,'processing');
 return jsonb_build_object('key',j.id,'lease',j.lease);
end $$;

create function bookey_mail.arm(k uuid,l uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 update bookey_mail.jobs set started=true where id=k and lease=l and state='processing' and not started and expires>bookey_private.booking_now();
 if not found then return false; end if;
 perform bookey_mail.log_result(k,'dispatch');
 return true;
end $$;

create function bookey_mail.dispatch(k uuid,l uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare j bookey_mail.jobs; e bookey_mail.events; outcome text;
begin
 select * into j from bookey_mail.jobs where id=k and lease=l and state='processing' and started for update;
 if not found then return null; end if;
 select * into strict e from bookey_mail.events where seq=j.event;
 perform 1 from bookey_mail.mock_routes where channel=j.channel and adapter=j.adapter for share;
 if not found then outcome:='disabled';
 elsif bookey_mail.allowed(j,e,true) is not true then outcome:='suppressed';
 end if;
 if j.expires<=bookey_private.booking_now() then return null; end if;
 if outcome is not null then
  update bookey_mail.jobs set state=outcome,lease=null where id=k;
  perform bookey_mail.log_result(k,outcome);
  return jsonb_build_object('state',outcome);
 end if;
 return jsonb_build_object('adapter',j.adapter,'payload',jsonb_build_object('key',k,'kind',e.kind,'channel',j.channel,'version',e.version));
end $$;

create function bookey_mail.finish(k uuid,l uuid,result text) returns text language plpgsql security definer set search_path='' as $$
declare j bookey_mail.jobs;
begin
 select * into strict j from bookey_mail.jobs where id=k and lease=l and state='processing' and started for update;
 if result='unknown' and j.adapter='MockKeyed' and j.attempts<3 then result:='failed'; end if;
 if result='failed' and j.attempts>=3 then result:='dead'; end if;
 if result not in ('unknown','failed','dead','accepted') then raise exception using errcode='BK422'; end if;
 update bookey_mail.jobs set state=result,lease=null,due=bookey_private.booking_now()+make_interval(secs=>30*j.attempts) where id=k;
 perform bookey_mail.log_result(k,result);
 return result;
end $$;

do $$ begin
 if not exists(select from pg_roles where rolname='bookey_notification_job') then
  create role bookey_notification_job nologin nobypassrls;
 end if;
end $$;
create function bookey_mail.heartbeat() returns void language sql security definer set search_path='' as $$
 insert into bookey_mail.pulse values(true,bookey_private.booking_now()) on conflict(singleton) do update set checked=excluded.checked
$$;

create function bookey_mail.inbox(d jsonb,customer boolean) returns jsonb language plpgsql set search_path='' as $$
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
   order by v.due desc,v.seq desc),'[]')) from page_rows v);
end $$;

create table bookey_mail.messages(
 seq bigint generated always as identity primary key, ticket uuid not null, actor uuid not null,
 revision integer not null, visibility text not null check(visibility in ('requester','reply','note')),
 body text not null check(length(trim(body)) between 1 and 500), created timestamptz not null default clock_timestamp()
);
create index ticket_messages on bookey_mail.messages(ticket,seq);
create function bookey_mail.thread(cid uuid,staff boolean) returns jsonb language sql set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('kind',visibility,'body',body,'at',created) order by seq),'[]')
 from bookey_mail.messages where ticket=cid and (staff or visibility<>'note')
$$;

create function bookey_mail.support(d jsonb,area text) returns jsonb language plpgsql set search_path='' as $$
declare uid uuid:=auth.uid(); cid uuid:=(d->>'id')::uuid; rid uuid:=(d->>'booking')::uuid;
 cmd text:=d->>'cmd'; msg text:=trim(d->>'body'); r bookey_private.reservations; c bookey_ops.disputes;
 mode text:=case when area='support' then d->>'kind' else 'requester' end;
begin
 if area='support' then
  perform bookey_private.lock_platform_role('support');
  select * into c from bookey_ops.disputes where id=cid and assignee=uid and resolution is null for update;
  if not found or cmd<>'comment' or mode not in ('note','reply') then raise exception using errcode='BK403'; end if;
  if c.revision is distinct from (d->>'revision')::int then raise exception using errcode='BK409'; end if;
  rid:=c.booking_id;
 end if;
 select * into r from bookey_private.reservations where id=rid and state in ('confirmed','walk_in','cancelled') for share;
 if not found or (area='customer' and not exists(select from bookey_customer.claims where actor=uid and booking=rid))
   or (area='business' and not (bookey_private.owns(r.business_id) or bookey_private.assigned(r.business_id,r.venue_id,true)))
 then raise exception using errcode='BK403'; end if;
 if cmd='requests' then
  return (select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'subject',x.reason,
    'status',case when x.resolution is not null then 'Resolved' when x.assignee is null then 'Open' else 'Assigned' end,
    'messages',bookey_mail.thread(x.id,false)) order by x.opened_at desc),'[]')
   from (select * from bookey_ops.disputes where booking_id=rid and opened_by=uid order by opened_at desc limit 10) x);
 end if;
 if coalesce(length(msg),0) not between 1 and 500 then raise exception using errcode='BK422'; end if;
 if cmd='request' then
  if area='business' then perform bookey_ops.dispute(rid,msg);
  else
   insert into bookey_ops.disputes(booking_id,opened_by,reason) values(rid,uid,msg) returning id into cid;
   insert into bookey_ops.platform_events(operation,actor,action,target,business_id,case_id,revision,reason)
   values(gen_random_uuid(),uid,'case opened',cid,r.business_id,cid,0,'Customer request');
  end if;
 elsif cmd='comment' then
  if area<>'support' then
   select * into c from bookey_ops.disputes where id=cid and opened_by=uid and booking_id=rid and resolution is null for update;
   if not found then raise exception using errcode='BK403'; end if;
  end if;
  if (select count(*) from bookey_mail.messages where ticket=cid)>=40 then raise exception using errcode='BK409'; end if;
  insert into bookey_mail.messages(ticket,actor,revision,visibility,body) values(cid,uid,c.revision,mode,msg);
  insert into bookey_ops.platform_events(operation,actor,action,target,business_id,case_id,revision,reason)
   values(gen_random_uuid(),uid,'case '||mode,cid,r.business_id,cid,c.revision,'Case message saved');
 else raise exception using errcode='BK403'; end if;
 return '{"saved":true}';
end $$;

alter function bookey_ops.case_detail(uuid) rename to assigned_details;
revoke all on function bookey_ops.assigned_details(uuid) from public,anon,authenticated,bookey_portal;
create function bookey_ops.case_detail(cid uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare details jsonb:=bookey_ops.assigned_details(cid);
begin
 return details||jsonb_build_object('messages',bookey_mail.thread(cid,true));
end $$;

create function bookey_mail.health(d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare k uuid:=(d->>'id')::uuid; t timestamptz:=bookey_private.booking_now(); last_tick timestamptz;
begin
 perform bookey_ops.require_admin();
 if d->>'cmd'='retry' then
  update bookey_mail.jobs set state='queued',due=t,attempts=0,started=false,expires=null where id=k and state='dead';
  if not found then raise exception using errcode='BK409'; end if;
  insert into bookey_mail.attempts(job,outcome,actor) values(k,'retry',auth.uid());
 end if;
 select checked into last_tick from bookey_mail.pulse;
 return jsonb_build_object('checked',t,'worker',last_tick,'health',case when last_tick is null then 'unknown'
   when last_tick<t-interval '2 minutes' then 'stale' else 'observed' end,
  'routes',coalesce((select jsonb_object_agg(channel,adapter) from bookey_mail.mock_routes),'{}'),
  'issues',coalesce((select jsonb_agg(to_jsonb(row) order by row.at desc) from (
   select j.id,j.channel,j.state,j.attempts,a.at_time as at,a.outcome from bookey_mail.jobs j
    join lateral (select * from bookey_mail.attempts where job=j.id order by id desc limit 1) a on true
    where j.state in ('unknown','dead','failed','processing') order by a.at_time desc limit 25
   ) row),'[]'));
end $$;
create index job_attempts on bookey_mail.attempts(job,id desc);

-- Explicit disposable fixture switch. No client or application role can turn it on.
create table bookey_mail.rehearsal(enabled boolean primary key check(enabled));
create table bookey_mail.editions(
 surface text not null check(surface in ('home','destination')), venue uuid not null, revision int not null,
 actor uuid not null, recorded_at timestamptz not null default clock_timestamp(),
 decision text not null check(decision in ('draft','publish','archive')),
 body text not null check(length(trim(body)) between 1 and 350),
 image text not null check(image='/images/floodlight-five.webp'), alt text not null check(length(trim(alt)) between 1 and 120),
 primary key(surface,venue,revision)
);
create function bookey_mail.editor(d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare vid uuid:=(d->>'venue')::uuid; slot text:=d->>'surface'; prev bookey_mail.editions; choice text:=d->>'cmd';
begin
 perform bookey_ops.require_admin();
 perform 1 from public.venues where id=vid for update;
 if not found then raise exception using errcode='BK403'; end if;
 if choice<>'editions' then
  select * into prev from bookey_mail.editions where venue=vid and surface=slot order by revision desc limit 1;
  if coalesce(prev.revision,0) is distinct from (d->>'revision')::int or
    (choice='publish' and prev.decision is distinct from 'draft') or
    (choice='archive' and coalesce(prev.decision,'archive')='archive') then raise exception using errcode='BK409'; end if;
  if choice='draft' then
   prev.body:=trim(d->>'body'); prev.alt:=trim(d->>'alt'); prev.image:=d->>'image';
   if (prev.body||' '||prev.alt) ~* '[<>]|https?:|javascript:|data:|www[.]|//|@|[[:cntrl:]]' then raise exception using errcode='BK422'; end if;
  elsif choice='publish' and (not exists(select from bookey_mail.rehearsal) or not bookey_private.public_venue(vid))
    then raise exception using errcode='BK403'; end if;
  insert into bookey_mail.editions values(slot,vid,coalesce(prev.revision,0)+1,auth.uid(),default,choice,prev.body,prev.image,prev.alt);
 end if;
 return jsonb_build_object('sandbox',exists(select from bookey_mail.rehearsal),
  'history',coalesce((select jsonb_agg(to_jsonb(h) order by revision desc) from
   (select * from bookey_mail.editions where venue=vid and surface=slot order by revision desc limit 20) h),'[]'));
end $$;
create function bookey_private.editorial(rid uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('body',x.body,'image',x.image,'alt',x.alt,'link','/venue/'||r.id,'venue',v.name)
 from (select distinct on (venue) * from bookey_mail.editions where decision<>'draft'
   and surface=case when rid is null then 'home' else 'destination' end order by venue,revision desc) x
 join public.venues v on v.id=x.venue join public.resources r on r.venue_id=v.id
 where exists(select from bookey_mail.rehearsal) and x.decision='publish' and (rid is null or rid=r.id)
   and bookey_private.public_resource(r.id)
 order by x.recorded_at desc,r.id limit 1
$$;

-- Preserve the assigned-case, scoped flag and control-room projections.
alter function bookey_ops.control_room(uuid) rename to control_history;
revoke all on function bookey_ops.control_history(uuid) from public,anon,authenticated,bookey_portal;
create function bookey_ops.control_room(bid uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare room jsonb:=bookey_ops.control_history(bid);
begin
 return room||jsonb_build_object('live',bookey_mail.live_notice(bid) is not null,
  'history',coalesce((select jsonb_agg(to_jsonb(n) order by revision desc) from
   (select * from bookey_ops.control_events where target=bid and kind='notice' order by revision desc limit 20)n),'[]'));
end $$;
create or replace function bookey_ops.business_updates(bid uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not bookey_ops.member_ok(bid,auth.uid()) or not bookey_ops.credential_ok(auth.uid())
   or bookey_ops.session_state()<>'business' then raise exception using errcode='BK403'; end if;
 return jsonb_build_object('notice',(select body from bookey_ops.control_events where operation=bookey_mail.live_notice(bid)),
  'calendarLink',coalesce((select decision='enable' from bookey_ops.control_events
    where kind='calendar_link' and target=bid order by revision desc limit 1),false));
end $$;

create function bookey_ops.messages(d jsonb,customer boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare area text; cmd text:=d->>'cmd';
begin
 if customer is null then raise exception using errcode='BK403'; end if;
 if customer then
  perform bookey_customer.request('{"action":"session"}');
  area:='customer';
 else area:=bookey_ops.session_state(); end if;
 if area in ('customer','business') and cmd in ('inbox','read','readAll') then return bookey_mail.inbox(d,customer);
 elsif (area in ('customer','business') and cmd in ('requests','request','comment')) or (area='support' and cmd='comment')
 then return bookey_mail.support(d,area);
 elsif area='admin' and cmd in ('health','retry') then return bookey_mail.health(d);
 elsif area='admin' and cmd in ('editions','draft','publish','archive') then return bookey_mail.editor(d);
 end if;
 raise exception using errcode='BK403';
end $$;
do $$ declare t record;
begin
 for t in select tablename from pg_tables where schemaname='bookey_mail' loop
  execute format('alter table bookey_mail.%I enable row level security',t.tablename);
 end loop;
end $$;
revoke all on all tables in schema bookey_mail from public,anon,authenticated,bookey_portal,bookey_gateway,bookey_writer;
revoke all on all functions in schema bookey_mail from public,anon,authenticated,bookey_portal,bookey_gateway,bookey_writer;
grant usage on schema bookey_mail to bookey_notification_job;
grant execute on function bookey_mail.claim(),bookey_mail.arm(uuid,uuid),bookey_mail.dispatch(uuid,uuid),
 bookey_mail.finish(uuid,uuid,text),bookey_mail.heartbeat() to bookey_notification_job;
revoke all on function bookey_ops.messages(jsonb,boolean),bookey_ops.case_detail(uuid),bookey_ops.control_room(uuid),
 bookey_private.editorial(uuid) from public,anon,authenticated;
grant execute on function bookey_ops.messages(jsonb,boolean),bookey_ops.case_detail(uuid),bookey_ops.control_room(uuid) to bookey_portal;
grant execute on function bookey_private.editorial(uuid) to bookey_gateway;
