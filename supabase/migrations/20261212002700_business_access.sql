-- Existing staff keep can_schedule independently at each venue.
alter table public.business_members add column access_revision integer not null default 0;
alter table public.staff_venues add column is_manager boolean not null default false,
 add constraint manager_schedules check(not is_manager or can_schedule);
-- Membership changes now require the audited command. Service-owned provisioning uses definer functions.
revoke insert,delete,update(role) on public.business_members from authenticated;
revoke insert,delete,update(can_schedule) on public.staff_venues from authenticated;

create table bookey_ops.staff_accounts(
 user_id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses,
 email text not null unique check(email=lower(trim(email)) and length(email) between 3 and 254),
 phase text not null default 'pending' check(phase in ('pending','issued','ready')),
 epoch uuid not null default gen_random_uuid(), expires_at timestamptz,
 valid_since timestamptz not null default clock_timestamp(), operation uuid not null unique
);
create table bookey_ops.staff_requests(
 operation uuid primary key, actor uuid not null, business_id uuid not null references public.businesses,
 target uuid not null, command jsonb not null, requested_at timestamptz not null default clock_timestamp(),
 completed_at timestamptz
);
alter table bookey_ops.staff_accounts enable row level security;
alter table bookey_ops.staff_requests enable row level security;
revoke all on bookey_ops.staff_accounts,bookey_ops.staff_requests from public,anon,authenticated,bookey_portal;

create function bookey_private.manager(bid uuid,vid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select bookey_private.assigned(bid,vid,true) and exists(select from public.staff_venues
  where business_id=bid and venue_id=vid and user_id=(select auth.uid()) and is_manager)
$$;

create function bookey_ops.staff_list(bid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not bookey_private.owns(bid) then raise exception using errcode='BK403'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object(
   'user',coalesce(m.user_id,a.user_id),'email',a.email,'revision',coalesce(m.access_revision,0),
   'enabled',coalesce(m.enabled,false),'pending',case when a.phase='pending' then a.operation end,
   'phase',case when a.phase='issued' and a.expires_at<=statement_timestamp() then 'expired' else coalesce(a.phase,'legacy') end,
   'assignments',coalesce((select jsonb_agg(jsonb_build_object('venue',s.venue_id,'role',
    case when s.is_manager then 'manager' when s.can_schedule then 'scheduling' else 'restricted' end) order by s.venue_id)
    from public.staff_venues s where s.business_id=bid and s.user_id=m.user_id),r.command->'assignments','[]'))
   order by a.email,m.user_id),'[]')
   from public.business_members m full join bookey_ops.staff_accounts a using(business_id,user_id)
   left join bookey_ops.staff_requests r on r.operation=a.operation and a.phase='pending'
   where coalesce(m.business_id,a.business_id)=bid and coalesce(m.role,'staff')='staff');
end $$;

-- A business update lock serializes membership edits with the existing shared
-- business locks in schedule_access, desk, media and lifecycle operations.
create function bookey_private.check_staff_owner(bid uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not bookey_private.owns(bid) then raise exception using errcode='BK403'; end if;
 perform 1 from public.businesses where id=bid for update;
 if not bookey_private.owns(bid) then raise exception using errcode='BK403'; end if;
end $$;

create function bookey_private.validate_assignments(bid uuid,items jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items)=0 or
   exists(select from jsonb_array_elements(items) x where coalesce(x->>'role','') not in ('manager','scheduling','restricted')
     or (x-'role'-'venue')<>'{}'::jsonb or not exists(select from public.venues v where v.id=(x->>'venue')::uuid and v.business_id=bid))
   or (select count(distinct (x->>'venue')::uuid) from jsonb_array_elements(items) x)<>jsonb_array_length(items)
 then raise exception using errcode='BK422'; end if;
end $$;

create function bookey_private.assign_staff(bid uuid,uid uuid,items jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform bookey_private.validate_assignments(bid,items);
 delete from public.staff_venues where business_id=bid and user_id=uid;
 insert into public.staff_venues(business_id,user_id,venue_id,can_schedule,is_manager,is_demo)
 select bid,uid,v.id,x->>'role'<>'restricted',x->>'role'='manager',v.is_demo
 from jsonb_array_elements(items) x join public.venues v on v.id=(x->>'venue')::uuid and v.business_id=bid;
end $$;

create function bookey_ops.staff_command(bid uuid,op uuid,d jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
declare
 previous bookey_ops.staff_requests; member public.business_members;
 uid uuid; kind text:=d->>'kind'; why text:=trim(d->>'reason'); email_in text:=lower(trim(d->>'email'));
 pending boolean:=kind in ('invite','reissue');
begin
 perform bookey_private.check_staff_owner(bid);
 select * into previous from bookey_ops.staff_requests where operation=op;
 if found then
  if previous.actor<>auth.uid() or previous.business_id<>bid or previous.command is distinct from d then
   raise exception using errcode='BK409',message='key_reused'; end if;
  return previous.completed_at is null;
 end if;
 if op is null or coalesce(length(why),0) not between 1 and 500 or coalesce(kind,'') not in ('invite','edit','disable','enable','reissue')
  or d-array['kind','reason','user','revision','assignments','email']<>'{}'::jsonb
 then raise exception using errcode='BK422'; end if;
 if kind='invite' then
  if d ?| array['user','revision'] or email_in is null or email_in !~ '^[^@ ]+@[^@ ]+$' then raise exception using errcode='BK422'; end if;
  insert into bookey_ops.staff_accounts(business_id,email,operation) values(bid,email_in,op) returning user_id into uid;
  -- Validate the full venue set before making any Auth call.
  perform bookey_private.validate_assignments(bid,d->'assignments');
 else
  uid:=(d->>'user')::uuid;
  select * into member from public.business_members where business_id=bid and user_id=uid and role='staff' for update;
  if not found or uid=auth.uid() or d?'email' or (kind<>'edit' and d?'assignments') then raise exception using errcode='BK403'; end if;
  if member.access_revision is distinct from (d->>'revision')::int or
   exists(select from bookey_ops.staff_accounts where user_id=uid and phase='pending') then raise exception using errcode='BK409'; end if;
  if kind='edit' then perform bookey_private.assign_staff(bid,uid,d->'assignments');
  elsif kind='reissue' then
   update bookey_ops.staff_accounts set phase='pending',epoch=gen_random_uuid(),operation=op,expires_at=null,valid_since=clock_timestamp()
    where business_id=bid and user_id=uid and member.enabled;
   if not found then raise exception using errcode='BK403'; end if;
  elsif member.enabled=(kind='enable') then raise exception using errcode='BK409';
  end if;
  update public.business_members set access_revision=access_revision+1,
   enabled=case when kind in ('disable','enable') then kind='enable' else enabled end,
   lifecycle_blocked=false where business_id=bid and user_id=uid;
 end if;
 insert into bookey_ops.staff_requests(operation,actor,business_id,target,command,completed_at)
 values(op,auth.uid(),bid,uid,d,case when not pending then clock_timestamp() end);
 insert into bookey_ops.audit(business_id,actor,event,reason)
 values(bid,auth.uid(),'staff '||kind||' '||uid||' request '||op,why);
 return pending;
end $$;

create function bookey_ops.staff_target(bid uuid,op uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a bookey_ops.staff_accounts;
begin
 perform bookey_private.check_staff_owner(bid);
 if not exists(select from bookey_ops.staff_requests where business_id=bid and actor=auth.uid() and operation=op
  and command->>'kind' in ('invite','reissue')) then raise exception using errcode='BK403';end if;
 select * into a from bookey_ops.staff_accounts where business_id=bid and operation=op and phase='pending' for update;
 if not found then return null; end if;
 return jsonb_build_object('user',a.user_id,'email',a.email,'epoch',a.epoch,
   'exists',exists(select from auth.users where id=a.user_id));
end $$;

create function bookey_ops.finish_staff(bid uuid,op uuid) returns void
language plpgsql security definer set search_path='' as $$
declare r bookey_ops.staff_requests;
begin
 if bookey_ops.staff_target(bid,op) is null then raise exception using errcode='BK409';end if;
 select * into strict r from bookey_ops.staff_requests where operation=op;
 if not exists(select from auth.users where id=r.target) then raise exception using errcode='BK409';end if;
 if r.command->>'kind'='invite' then
  insert into public.business_members(business_id,user_id,role,is_demo,access_revision)
    select bid,r.target,'staff',is_demo,1 from public.businesses where id=bid;
  perform bookey_private.assign_staff(bid,r.target,r.command->'assignments');
 end if;
 update bookey_ops.staff_accounts set phase='issued',expires_at=clock_timestamp()+interval '7 days' where operation=op;
 update bookey_ops.staff_requests set completed_at=clock_timestamp() where operation=op;
 insert into bookey_ops.audit(business_id,actor,event,reason)
  values(bid,auth.uid(),'staff credentials issued '||r.target||' request '||op,r.command->>'reason');
end $$;

create or replace function bookey_ops.credential_ok(uid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select not exists(select from (
  select phase,epoch from bookey_ops.accounts where user_id=uid
  union all select phase,epoch from bookey_ops.staff_accounts where user_id=uid
 ) a where a.phase<>'ready' or a.epoch::text is distinct from
 (nullif(current_setting('request.jwt.claims',true),'')::jsonb #>> '{app_metadata,bookey_epoch}'))
$$;

create or replace function public.bookey_access_token_hook(event jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=(event->>'user_id')::uuid; a record; problem text;
begin
 select phase,expires_at,valid_since into a from bookey_ops.accounts where user_id=uid
 union all select phase,expires_at,valid_since from bookey_ops.staff_accounts where user_id=uid;
 if found then
   if a.phase='issued' and a.expires_at<=statement_timestamp() then problem:='Issued credentials expired';
   elsif a.phase='pending' then problem:='Credentials pending';
   elsif not exists(select from public.business_members m where m.user_id=uid and bookey_ops.member_ok(m.business_id,uid)) then problem:='Account inactive';
   elsif event->>'authentication_method'='token_refresh' and not exists(select from auth.sessions s
     where s.id=(event #>> '{claims,session_id}')::uuid and s.user_id=uid and s.created_at>=a.valid_since) then
     problem:='Sign in again';
   end if;
 end if;
 if problem is not null then return jsonb_build_object('error',jsonb_build_object('http_code',403,'message',problem)); end if;
 return jsonb_build_object('claims',event->'claims');
end $$;
create or replace function bookey_ops.session_state() returns text language plpgsql stable security definer set search_path='' as $$
declare access text:=bookey_ops.credential_state(); usable boolean; staff bookey_ops.staff_accounts;
begin
 select * into staff from bookey_ops.staff_accounts where user_id=auth.uid();
 if found then
  if staff.phase='pending' or staff.epoch::text is distinct from
    (nullif(current_setting('request.jwt.claims',true),'')::jsonb #>> '{app_metadata,bookey_epoch}') then return 'denied'; end if;
  if not bookey_ops.member_ok(staff.business_id,staff.user_id) then return 'inactive'; end if;
  if staff.phase='issued' then return case when staff.expires_at>statement_timestamp() then 'change' else 'expired' end; end if;
  return 'business';
 end if;
 if access not in ('business','inactive') then return access; end if;
 select exists(select from public.business_members m where m.user_id=(select auth.uid())
   and bookey_ops.member_ok(m.business_id,m.user_id)) into usable;
 if usable and bookey_ops.credential_ok((select auth.uid())) then return 'business'; end if;
 return 'inactive';
end $$;
create or replace function bookey_ops.change_target() returns uuid language plpgsql security definer set search_path='' as $$
begin
  perform 1 from bookey_ops.accounts where user_id=(select auth.uid()) for update;
  perform 1 from bookey_ops.staff_accounts where user_id=auth.uid() for update;
  if bookey_ops.session_state()<>'change' then raise exception using errcode='BK403',message='Change unavailable'; end if;
  return gen_random_uuid();
end $$;
create or replace function bookey_ops.finish_change(new_epoch uuid) returns void language plpgsql security definer set search_path='' as $$
begin
  if bookey_ops.session_state()<>'change' then raise exception using errcode='BK403',message='Change unavailable'; end if;
  update bookey_ops.staff_accounts set phase='ready',epoch=new_epoch,expires_at=null,valid_since=clock_timestamp() where user_id=auth.uid();
  if found then
    insert into bookey_ops.audit(business_id,actor,event,reason) select business_id,user_id,'staff password changed '||user_id||' request '||operation,'First sign-in'
      from bookey_ops.staff_accounts where user_id=auth.uid();
    return;
  end if;
  update bookey_ops.accounts set phase='ready',epoch=new_epoch,expires_at=null where user_id=(select auth.uid());
  insert into bookey_ops.audit(business_id,actor,event) select business_id,user_id,'password changed'
    from bookey_ops.accounts where user_id=(select auth.uid());
end $$;
create or replace function bookey_ops.media_scope(vid uuid,doc boolean,writing boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare bid uuid;
begin
 select business_id into strict bid from public.venues where id=vid;
 perform 1 from public.businesses where id=bid for share;
 if not (bookey_private.is_admin() or bookey_private.owns(bid) or
    (not doc and bookey_private.assigned(bid,vid) and (not writing or bookey_private.manager(bid,vid)))) then raise exception using errcode='BK403',message='Access denied'; end if;
 return bid;
end $$;
create or replace function bookey_ops.register_gallery(vid uuid,asset uuid,content_type text) returns uuid
language plpgsql security definer set search_path='' as $$
declare bid uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended('bookey:configuration',0));
 bid:=bookey_private.schedule_access(vid);
 if not (bookey_private.owns(bid) or bookey_private.manager(bid,vid)) then raise exception using errcode='BK403',message='Access denied'; end if;
 if (select count(*) from bookey_private.gallery_assets where venue_id=vid)>=100 then
  raise exception using errcode='BK422',message='gallery_full'; end if;
 insert into bookey_private.gallery_assets(id,business_id,venue_id,mime,created_by) values(asset,bid,vid,content_type,auth.uid());
 return asset;
end $$;

-- Patch only the authorization predicates of the installed long routines.
-- Abort the migration if a reviewed predecessor has drifted.
do $access$
declare patch record; source text;
begin
 for patch in select * from (values
  ('bookey_ops.configure(text,uuid,uuid,jsonb)', 'kind<>''hours'' and not bookey_private.owns(bid)',
   'kind<>''hours'' and not (bookey_private.owns(bid) or (kind in (''profile'',''price'',''addon'',''gallery'') and bookey_private.manager(bid,vid)))'),
  ('bookey_ops.setup_inventory(text,uuid,uuid,uuid,jsonb)', 'owner_ok:=bookey_private.owns(bid);',
   'if action=''staff'' then raise exception using errcode=''BK403''; end if;
    owner_ok:=bookey_private.owns(bid) or (action in (''venue'',''resource'',''price'') and vid is not null and bookey_private.manager(bid,vid));'),
  ('bookey_ops.workspace()', '''buffer'',v.buffer_minutes,',
   '''buffer'',v.buffer_minutes,''revision'',m.access_revision,''manager'',bookey_private.manager(b.id,v.id),'),
  ('bookey_private.calendar_row(bookey_private.reservations)', '''note'',r.staff_note,''reason'',r.cancellation_reason',
   '''note'',case when bookey_private.owns(r.business_id) or bookey_private.assigned(r.business_id,r.venue_id,true) then r.staff_note end,
    ''reason'',case when bookey_private.owns(r.business_id) or bookey_private.assigned(r.business_id,r.venue_id,true) then r.cancellation_reason end'),
  ('bookey_ops.calendar(uuid,date,integer,bigint)', '''reason'',g.reason,',
   '''reason'',case when bookey_private.owns(v.business_id) or bookey_private.assigned(v.business_id,vid,true) then g.reason end,'),
  ('bookey_ops.booking_detail(uuid,uuid)', '''changes'',h.changes',
   '''changes'',case when can_work then h.changes else h.changes-''reason'' end'),
  ('bookey_ops.dispute(uuid,text,uuid)', 'not bookey_private.staff_or_manager(r.business_id,r.venue_id)',
   'not (bookey_private.owns(r.business_id) or bookey_private.assigned(r.business_id,r.venue_id,true))')
 ) as edits(signature,before_text,after_text) loop
  source:=pg_get_functiondef(patch.signature::regprocedure);
  if array_length(string_to_array(source,patch.before_text),1)<>2 then
   raise exception 'Unexpected predecessor for %',patch.signature;
  end if;
  execute replace(source,patch.before_text,patch.after_text);
 end loop;
end $access$;

create function bookey_ops.venue_revision(vid uuid) returns integer
language sql stable security definer set search_path='' as $$
 select m.access_revision from public.venues v join public.business_members m on m.business_id=v.business_id
 where v.id=vid and m.user_id=(select auth.uid()) and (bookey_private.owns(v.business_id) or bookey_private.assigned(v.business_id,v.id))
$$;
revoke all on function bookey_private.manager(uuid,uuid),bookey_private.validate_assignments(uuid,jsonb),
 bookey_private.assign_staff(uuid,uuid,jsonb),bookey_private.check_staff_owner(uuid) from public,anon,authenticated,bookey_portal;
revoke all on function bookey_ops.staff_list(uuid),bookey_ops.staff_command(uuid,uuid,jsonb),
 bookey_ops.staff_target(uuid,uuid),bookey_ops.finish_staff(uuid,uuid),bookey_ops.venue_revision(uuid) from public,anon,authenticated;
grant execute on function bookey_ops.staff_list(uuid),bookey_ops.staff_command(uuid,uuid,jsonb),
 bookey_ops.staff_target(uuid,uuid),bookey_ops.finish_staff(uuid,uuid),bookey_ops.venue_revision(uuid) to bookey_portal;
