alter table public.business_members add column enabled boolean not null default true,
  add column lifecycle_blocked boolean not null default false;

create function bookey_ops.member_ok(bid uuid,uid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.business_members m join public.businesses b on b.id=m.business_id
   where m.business_id=bid and m.user_id=uid and m.enabled and not m.lifecycle_blocked and b.status in ('active','past_due'))
$$;
create or replace function bookey_private.owns(bid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select bookey_ops.credential_ok((select auth.uid())) and bookey_ops.member_ok(bid,(select auth.uid()))
   and exists(select from public.business_members where business_id=bid and user_id=(select auth.uid()) and role='owner')
$$;
create or replace function bookey_private.assigned(bid uuid,vid uuid,needs_schedule boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select bookey_ops.credential_ok((select auth.uid())) and bookey_ops.member_ok(bid,(select auth.uid()))
   and exists(select from public.staff_venues where business_id=bid and venue_id=vid and user_id=(select auth.uid())
     and (not needs_schedule or can_schedule))
$$;
alter function bookey_ops.session_state() rename to credential_state;
create function bookey_ops.session_state() returns text language plpgsql stable security definer set search_path='' as $$
declare access text:=bookey_ops.credential_state();
begin
 if access='business' and not exists(select from public.business_members m where m.user_id=(select auth.uid())
   and bookey_ops.member_ok(m.business_id,m.user_id)) then return 'inactive'; end if;
 return access;
end $$;
create table bookey_ops.auth_sync(user_id uuid primary key, phase text not null check(phase in ('pending','failed','synced')),
  updated_at timestamptz not null default clock_timestamp());
create table bookey_ops.disputes(id uuid primary key default gen_random_uuid(),booking_id uuid not null references bookey_private.reservations,
  opened_by uuid not null,reason text not null, resolution text, opened_at timestamptz not null default clock_timestamp());
alter table bookey_ops.auth_sync enable row level security;
alter table bookey_ops.disputes enable row level security;

create function bookey_ops.lifecycle(bid uuid,target text,why text) returns void language plpgsql security definer set search_path='' as $$
declare previous text; blocked boolean:=target in ('suspended','revoked');
begin
 perform bookey_ops.require_admin();
 if target is null or target not in ('active','past_due','suspended','revoked') or coalesce(length(trim(why)),0) not between 1 and 500 then
   raise exception using errcode='BK400',message='Status and reason required'; end if;
 select status into strict previous from public.businesses where id=bid for update;
 if previous=target then return; end if;
 if previous in ('suspended','revoked') and target='past_due' then raise exception using errcode='BK409',message='Reinstate first'; end if;
 update public.businesses set status=target where id=bid;
 update public.business_members set lifecycle_blocked=blocked where business_id=bid and enabled;
 insert into bookey_ops.audit(business_id,actor,event,reason) values(bid,auth.uid(),previous||' -> '||target,trim(why));
 if blocked or previous in ('suspended','revoked') then
   insert into bookey_ops.auth_sync(user_id,phase) select user_id,'pending' from public.business_members
     where business_id=bid and enabled order by user_id on conflict(user_id) do update set phase='pending',updated_at=clock_timestamp();
 end if;
end $$;

create function bookey_ops.unsynced(bid uuid) returns table(uid uuid) language plpgsql security definer set search_path='' as $$
begin
 perform bookey_ops.require_admin();
 return query select s.user_id from bookey_ops.auth_sync s join public.business_members m using(user_id)
   where m.business_id=bid and s.phase<>'synced' order by s.user_id;
end $$;
create function bookey_ops.sync_target(uid uuid) returns text language plpgsql security definer set search_path='' as $$
begin
 perform bookey_ops.require_admin();
 perform 1 from bookey_ops.auth_sync where user_id=uid and phase<>'synced' for update;
 if not found then return null; end if;
 if exists(select from public.platform_admins where user_id=uid) or exists(select from public.business_members m
    where m.user_id=uid and bookey_ops.member_ok(m.business_id,uid)) then return 'none'; end if;
 return '876000h';
end $$;
create function bookey_ops.sync_result(uid uuid,ok boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 perform bookey_ops.require_admin();
 update bookey_ops.auth_sync set phase=case when ok then 'synced' else 'failed' end,updated_at=clock_timestamp() where user_id=uid;
end $$;

create function bookey_ops.dispute(booking uuid,why text,case_id uuid default null) returns void language plpgsql security definer set search_path='' as $$
declare r bookey_private.reservations;
begin
 if coalesce(length(trim(why)),0) not between 1 and 500 then raise exception using errcode='BK400',message='Reason required'; end if;
 select * into strict r from bookey_private.reservations where id=booking;
 if case_id is null then
   if not bookey_private.staff_or_manager(r.business_id,r.venue_id) then raise exception using errcode='BK403',message='Access denied'; end if;
   insert into bookey_ops.disputes(booking_id,opened_by,reason) values(booking,auth.uid(),why);
 else
   perform bookey_ops.require_admin();
   update bookey_ops.disputes set resolution=why where id=case_id and booking_id=booking and resolution is null;
   if not found then raise exception using errcode='BK409',message='Dispute already resolved'; end if;
 end if;
 insert into bookey_ops.audit(business_id,actor,event,reason) values(r.business_id,auth.uid(),
   case when case_id is null then 'dispute opened' else 'dispute resolved' end,why);
end $$;
create function bookey_ops.oversight() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform bookey_ops.require_admin();
 return jsonb_build_object(
 'audit',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from (select b.name business,x.actor,x.event,x.reason,x.recorded_at from bookey_ops.audit x
   join public.businesses b on b.id=x.business_id order by x.id desc limit 100) a),
 'bookings',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from (select r.id,b.name business,r.state,lower(r.span) starts from bookey_private.reservations r
   join public.businesses b on b.id=r.business_id order by lower(r.span) desc limit 100) a),
 'disputes',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from (select id,booking_id,reason,resolution from bookey_ops.disputes order by opened_at desc limit 100) a),
 'sync',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from (select distinct m.business_id,s.phase from bookey_ops.auth_sync s
   join public.business_members m using(user_id) where s.phase<>'synced') a));
end $$;
revoke all on all tables in schema bookey_ops from public,anon,authenticated,bookey_portal;
revoke all on all functions in schema bookey_ops from public,anon,authenticated;
grant execute on function bookey_ops.session_state(),bookey_ops.lifecycle(uuid,text,text),bookey_ops.unsynced(uuid),
 bookey_ops.sync_target(uuid),bookey_ops.sync_result(uuid,boolean),bookey_ops.dispute(uuid,text,uuid),bookey_ops.oversight() to bookey_portal;
