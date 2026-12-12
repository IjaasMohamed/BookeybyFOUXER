-- Platform assignments never confer membership or an administrator allowlist row.
create table bookey_ops.platform_roles(
 user_id uuid primary key references auth.users,
 authority text not null check(authority in ('finance','support','revoked')),
 revision integer not null check(revision>0)
);
create table bookey_ops.platform_events(
 operation uuid primary key, actor uuid not null, action text not null,
 target uuid not null, business_id uuid, case_id uuid, revision integer,
 reason text not null check(length(trim(reason)) between 1 and 500),
 recorded_at timestamptz not null default clock_timestamp()
);
create table bookey_ops.platform_views(
 actor uuid primary key references public.platform_admins(user_id),
 business_id uuid not null references public.businesses,
 operation uuid not null unique references bookey_ops.platform_events
);
alter table bookey_ops.disputes
 add column assignee uuid references bookey_ops.platform_roles,
 add column revision integer not null default 0;
create index open_assigned_cases on bookey_ops.disputes(assignee) where resolution is null;
alter table bookey_ops.platform_roles enable row level security;
alter table bookey_ops.platform_events enable row level security;
alter table bookey_ops.platform_views enable row level security;
revoke all on bookey_ops.platform_roles,bookey_ops.platform_events,bookey_ops.platform_views
 from public,anon,authenticated,bookey_gateway,bookey_portal;

-- View mode is a server-side restriction on the actual principal across tabs.
create or replace function bookey_private.is_admin() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from public.platform_admins where user_id=(select auth.uid()))
  and not exists(select from bookey_ops.platform_views where actor=(select auth.uid()))
$$;
create or replace function bookey_private.lock_billing_admin() returns void
language plpgsql volatile set search_path='' as $$
begin
 perform 1 from public.platform_admins where user_id=(select auth.uid()) for share;
 if not found or not bookey_private.is_admin() then raise exception using errcode='BK403'; end if;
end $$;
create or replace function bookey_ops.require_admin() returns void
language plpgsql volatile security definer set search_path='' as $$
begin
 perform bookey_private.lock_billing_admin();
end $$;

create function bookey_private.has_platform_role(wanted text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from bookey_ops.platform_roles p where user_id=(select auth.uid()) and authority=wanted
   and not exists(select from public.business_members where user_id=p.user_id)
   and not exists(select from public.platform_admins where user_id=p.user_id))
$$;
create function bookey_private.lock_platform_role(wanted text) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from bookey_ops.platform_roles where user_id=(select auth.uid()) and authority=wanted for share;
 if not found or not bookey_private.has_platform_role(wanted) then raise exception using errcode='BK403'; end if;
end $$;
alter function bookey_ops.session_state() rename to prior_session_state;
revoke all on function bookey_ops.prior_session_state() from public,anon,authenticated,bookey_portal;
create function bookey_ops.session_state() returns text
language sql stable security definer set search_path='' as $$
 select case when exists(select from bookey_ops.platform_views where actor=(select auth.uid())) then 'view'
  when bookey_private.has_platform_role('finance') then 'finance'
  when bookey_private.has_platform_role('support') then 'support'
  else bookey_ops.prior_session_state() end
$$;

create function bookey_ops.platform_roster() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 perform bookey_ops.require_admin();
 return coalesce((select jsonb_agg(jsonb_build_object('user',p.user_id,'email',u.email,
  'role',p.authority,'revision',p.revision) order by u.email) from bookey_ops.platform_roles p
  join auth.users u on u.id=p.user_id),'[]');
end $$;

create function bookey_ops.assign_platform(uid uuid,confirmed_email text,expected integer,authority_in text,why text,op uuid) returns void
language plpgsql security definer set search_path='' as $$
declare prior_grant bookey_ops.platform_roles;
begin
 perform bookey_ops.require_admin();
 if uid is null or uid=auth.uid() or exists(select from public.platform_admins where user_id=uid)
  or exists(select from public.business_members where user_id=uid)
  or (authority_in<>'revoked' and not exists(select from auth.users where id=uid and email_confirmed_at is not null
    and lower(email)=lower(trim(confirmed_email))))
 then raise exception using errcode='BK403'; end if;
 if coalesce(authority_in,'') not in ('finance','support','revoked') or op is null or
    coalesce(length(trim(why)),0) not between 1 and 500 then raise exception using errcode='BK422'; end if;
 perform pg_advisory_xact_lock(hashtextextended('platform:'||uid,0));
 select * into prior_grant from bookey_ops.platform_roles where user_id=uid for update;
 -- Check current scope before acknowledging retries. An older receipt
 -- cannot reinstate a role after another revision has committed.
 if exists(select from bookey_ops.platform_events where operation=op and actor=auth.uid()
  and action='role '||authority_in and target=uid and reason=why
  and revision=expected+1 and revision=prior_grant.revision) then return; end if;
 if expected is distinct from coalesce(prior_grant.revision,0) or authority_in=coalesce(prior_grant.authority,'revoked')
 then raise exception using errcode='BK409'; end if;
 insert into bookey_ops.platform_roles values(uid,authority_in,expected+1)
 on conflict(user_id) do update set authority=excluded.authority,revision=excluded.revision;
 insert into bookey_ops.platform_events(operation,actor,action,target,revision,reason)
 values(op,auth.uid(),'role '||authority_in,uid,expected+1,why);
 -- Returning to Support does not restore a superseded assignment.
 update bookey_ops.disputes set assignee=null,revision=revision+1 where assignee=uid and resolution is null;
exception when unique_violation then raise exception using errcode='BK409';
end $$;

create function bookey_ops.finance_businesses() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 perform bookey_private.lock_platform_role('finance');
 return coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'name',b.name) order by b.name)
  from public.businesses b join bookey_ops.accounts a on a.business_id=b.id),'[]');
end $$;
create function bookey_private.require_invoice_access() returns void
language plpgsql security definer set search_path='' as $$
begin
 if bookey_private.is_admin() then perform bookey_private.lock_billing_admin();
 else perform bookey_private.lock_platform_role('finance'); end if;
end $$;

-- Keep all original terms, replay, ledger and audit code. Only the invoice
-- functions take the narrower gate. Plan, policy and lifecycle writers stay admin.
do $gates$
declare p record; src text;
begin
 for p in select * from (values
  ('bookey_ops.credential_ok(uuid)','select not exists(select from (',
   'select not exists(select from bookey_ops.platform_views where actor=uid) and not exists(select from ('),
  ('bookey_ops.review_subscription_invoice(uuid,date)','perform bookey_ops.require_admin();','perform bookey_private.require_invoice_access();'),
  ('bookey_ops.issue_subscription_invoice(uuid,date,text,jsonb,uuid)','perform bookey_ops.require_admin();','perform bookey_private.require_invoice_access();'),
  ('bookey_ops.issue_subscription_invoice(uuid,date,text,jsonb,uuid)','perform bookey_private.lock_billing_admin();','perform bookey_private.require_invoice_access();'),
  ('bookey_ops.settle_subscription(uuid,text,integer,date,text,text,text,uuid,uuid)','perform bookey_private.lock_billing_admin();','perform bookey_private.require_invoice_access();'),
  ('bookey_ops.subscription_statement(uuid)','bookey_private.is_admin() or','bookey_private.is_admin() or bookey_private.has_platform_role(''finance'') or'),
  ('bookey_ops.subscription_invoice(uuid)','bookey_private.is_admin() or','bookey_private.is_admin() or bookey_private.has_platform_role(''finance'') or')
 ) as patches(sig,prior,replacement) loop
  src:=pg_get_functiondef(p.sig::regprocedure);
  if array_length(string_to_array(src,p.prior),1)<>2 then raise exception 'Unexpected predecessor %',p.sig; end if;
  execute replace(src,p.prior,p.replacement);
 end loop;
end $gates$;

create function bookey_ops.case_queue() returns jsonb
language plpgsql security definer set search_path='' as $$
declare supervisor boolean:=bookey_private.is_admin();
begin
 if not supervisor then perform bookey_private.lock_platform_role('support'); end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'business',b.name,
   'opened',d.opened_at,'revision',d.revision,'assignee',case when supervisor then d.assignee end)
   order by d.opened_at,d.id)
  from bookey_ops.disputes d join bookey_private.reservations r on r.id=d.booking_id
   join public.businesses b on b.id=r.business_id
  where d.resolution is null and (supervisor or d.assignee=auth.uid())),'[]');
end $$;

create function bookey_ops.case_detail(cid uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare details jsonb;
begin
 perform bookey_private.lock_platform_role('support');
 select jsonb_build_object('id',d.id,'revision',d.revision,'business',b.name,'venue',v.name,
   'reason',d.reason,'state',r.state,'start',lower(r.span),'contact',supplied.supplied_phone,
   'invoiceStatus',coalesce((select bookey_private.settlement(i,bookey_private.billing_today())->>'status'
     from bookey_ops.subscription_invoices i where i.business_id=b.id order by i.period_start desc limit 1),'unissued'))
 into details from bookey_ops.disputes d join bookey_private.reservations r on r.id=d.booking_id
  join public.businesses b on b.id=r.business_id join public.venues v on v.id=r.venue_id
  left join bookey_private.booking_details supplied on supplied.booking_id=r.id
 where d.id=cid and d.assignee=auth.uid() and d.resolution is null for share of d;
 if not found then raise exception using errcode='BK403'; end if;
 return details;
end $$;

create function bookey_ops.case_change(cid uuid,expected integer,uid uuid,why text,op uuid) returns void
language plpgsql security definer set search_path='' as $$
declare d bookey_ops.disputes; bid uuid; supervisor boolean:=bookey_private.is_admin();
begin
 if supervisor then perform bookey_ops.require_admin();
 else
  perform bookey_private.lock_platform_role('support');
  if uid is not null then raise exception using errcode='BK403'; end if;
 end if;
 if uid is not null then
  perform 1 from bookey_ops.platform_roles where user_id=uid and authority='support' for share;
  if not found then raise exception using errcode='BK403'; end if;
 end if;
 select * into d from bookey_ops.disputes where id=cid for update;
 if not found or (not supervisor and d.assignee is distinct from auth.uid()) then raise exception using errcode='BK403'; end if;
 if exists(select from bookey_ops.platform_events where operation=op and actor=auth.uid()
   and action=case when uid is null then 'case closed' else 'case assigned' end
   and case_id=cid and target=coalesce(uid,d.assignee,auth.uid()) and reason=why
   and revision=expected+1 and revision=d.revision) then return; end if;
 if d.resolution is not null or d.revision is distinct from expected or d.assignee=uid then raise exception using errcode='BK409'; end if;
 if op is null or coalesce(length(trim(why)),0) not between 1 and 500 then raise exception using errcode='BK422'; end if;
 select business_id into strict bid from bookey_private.reservations where id=d.booking_id;
 update bookey_ops.disputes set revision=revision+1,
  assignee=coalesce(uid,assignee),resolution=case when uid is null then why end where id=cid;
 insert into bookey_ops.platform_events(operation,actor,action,target,business_id,case_id,revision,reason)
 values(op,auth.uid(),case when uid is null then 'case closed' else 'case assigned' end,
   coalesce(uid,d.assignee,auth.uid()),bid,cid,expected+1,why);
 insert into bookey_ops.audit(business_id,actor,event,reason)
 values(bid,auth.uid(),case when uid is null then 'dispute resolved' else 'dispute assigned' end,why);
exception when unique_violation then raise exception using errcode='BK409';
end $$;

-- Keep the original booking intake and legacy admin closure signature.
-- Both closure paths now take the same row lock and write the same history.
create or replace function bookey_ops.dispute(booking uuid,why text,case_id uuid default null) returns void
language plpgsql security definer set search_path='' as $$
declare r bookey_private.reservations; cid uuid; rev integer;
begin
 if coalesce(length(trim(why)),0) not between 1 and 500 then raise exception using errcode='BK400'; end if;
 if case_id is not null then
  perform bookey_ops.require_admin();
  select d.revision into rev from bookey_ops.disputes d where d.id=$3 and d.booking_id=booking;
  if not found then raise exception using errcode='BK409'; end if;
  perform bookey_ops.case_change(case_id,rev,null,why,gen_random_uuid());
  return;
 end if;
 select * into strict r from bookey_private.reservations where id=booking;
 if bookey_private.is_admin() then perform bookey_ops.require_admin();
 elsif not (bookey_private.owns(r.business_id) or bookey_private.assigned(r.business_id,r.venue_id,true))
 then raise exception using errcode='BK403'; end if;
 insert into bookey_ops.disputes(booking_id,opened_by,reason) values(booking,auth.uid(),why) returning id into cid;
 insert into bookey_ops.platform_events(operation,actor,action,target,business_id,case_id,revision,reason)
 values(gen_random_uuid(),auth.uid(),'case opened',cid,r.business_id,cid,0,why);
 insert into bookey_ops.audit(business_id,actor,event,reason) values(r.business_id,auth.uid(),'dispute opened',why);
end $$;

create function bookey_ops.open_view(bid uuid,why text,op uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.platform_admins where user_id=auth.uid() for update;
 if not found or not bookey_private.is_admin() or not exists(select from public.businesses where id=bid)
  then raise exception using errcode='BK403'; end if;
 if op is null or coalesce(length(trim(why)),0) not between 1 and 500 then raise exception using errcode='BK422'; end if;
 insert into bookey_ops.platform_events(operation,actor,action,target,business_id,reason)
 values(op,auth.uid(),'view entered',bid,bid,why);
 insert into bookey_ops.platform_views values(auth.uid(),bid,op);
 insert into bookey_ops.audit(business_id,actor,event,reason) values(bid,auth.uid(),'view entered '||op,why);
exception when unique_violation then raise exception using errcode='BK409';
end $$;
create function bookey_ops.exit_view(entry uuid,op uuid) returns void
language plpgsql security definer set search_path='' as $$
declare bid uuid;
begin
 perform 1 from public.platform_admins where user_id=auth.uid() for update;
 delete from bookey_ops.platform_views where actor=auth.uid() and operation=entry returning business_id into bid;
 if not found then raise exception using errcode='BK403'; end if;
 insert into bookey_ops.platform_events(operation,actor,action,target,business_id,reason)
 values(op,auth.uid(),'view exited',bid,bid,'End view '||entry);
 insert into bookey_ops.audit(business_id,actor,event,reason) values(bid,auth.uid(),'view exited '||op,'End view '||entry);
exception when unique_violation then raise exception using errcode='BK409';
end $$;
create function bookey_ops.business_view(day date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare data jsonb;
begin
 select jsonb_build_object('entry',pv.operation,'name',b.name,'status',b.status,'venues',
  coalesce((select jsonb_agg(jsonb_build_object('name',v.name,'city',v.city,'published',v.is_published,
   'bookings',coalesce((select jsonb_agg(jsonb_build_object('resource',res.name,'state',r.state,
      'start',lower(r.span),'end',upper(r.span)) order by lower(r.span))
     from bookey_private.reservations r join public.resources res on res.id=r.resource_id
     where r.venue_id=v.id and r.span && tstzrange(day::timestamp at time zone 'Asia/Colombo',
        (day+1)::timestamp at time zone 'Asia/Colombo','[)')),'[]')) order by v.name)
    from public.venues v where v.business_id=b.id),'[]')) into data
 from bookey_ops.platform_views pv join public.businesses b on b.id=pv.business_id
 where pv.actor=auth.uid();
 if not found then raise exception using errcode='BK403'; end if;
 return data;
end $$;

revoke all on function bookey_private.has_platform_role(text),bookey_private.lock_platform_role(text),
 bookey_private.require_invoice_access() from public,anon,authenticated,bookey_portal;
revoke all on function bookey_ops.session_state(),bookey_ops.platform_roster(),
 bookey_ops.assign_platform(uuid,text,integer,text,text,uuid),bookey_ops.finance_businesses(),
 bookey_ops.case_queue(),bookey_ops.case_detail(uuid),bookey_ops.case_change(uuid,integer,uuid,text,uuid),
 bookey_ops.open_view(uuid,text,uuid),bookey_ops.exit_view(uuid,uuid),bookey_ops.business_view(date)
 from public,anon,authenticated;
grant execute on function bookey_ops.session_state(),bookey_ops.platform_roster(),
 bookey_ops.assign_platform(uuid,text,integer,text,text,uuid),bookey_ops.finance_businesses(),
 bookey_ops.case_queue(),bookey_ops.case_detail(uuid),bookey_ops.case_change(uuid,integer,uuid,text,uuid),
 bookey_ops.open_view(uuid,text,uuid),bookey_ops.exit_view(uuid,uuid),bookey_ops.business_view(date)
 to bookey_portal;
