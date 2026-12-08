create unique index platform_admin_singleton on public.platform_admins ((true));
create schema bookey_ops;
revoke all on schema bookey_ops from public, anon, authenticated;
do $$ begin
  if not exists (select from pg_roles where rolname='bookey_portal') then
    create role bookey_portal nologin nobypassrls;
  end if;
end $$;
grant usage on schema bookey_ops to bookey_portal;
alter default privileges in schema bookey_ops revoke execute on functions from public;

create table bookey_ops.accounts (
  business_id uuid primary key references public.businesses,
  user_id uuid not null unique default gen_random_uuid(),
  kind text not null, district text not null, city text not null, contact text not null,
  phone text not null check(phone ~ '^\+94[0-9]{9}$'), email text not null unique,
  commission numeric(5,2) not null check(commission between 0 and 100), billing text not null,
  phase text not null default 'pending' check(phase in ('pending','issued','ready')),
  expires_at timestamptz, epoch uuid not null default gen_random_uuid(),
  operation uuid not null unique
);
create table bookey_ops.audit (
  id bigint generated always as identity primary key, business_id uuid not null references public.businesses,
  actor uuid not null, event text not null, reason text, recorded_at timestamptz not null default clock_timestamp()
);
alter table bookey_ops.accounts enable row level security;
alter table bookey_ops.audit enable row level security;
revoke all on all tables in schema bookey_ops from public,anon,authenticated,bookey_portal;

create function bookey_ops.require_admin() returns void language plpgsql stable security definer set search_path='' as $$
begin
  if not bookey_private.is_admin() then raise exception using errcode='BK403',message='Access denied'; end if;
end $$;

create function bookey_ops.reserve_account(bid uuid, fields jsonb, op uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform bookey_ops.require_admin();
  perform pg_advisory_xact_lock(hashtextextended('account:'||bid,0));
  if exists(select from bookey_ops.accounts where business_id=bid and operation=op) then return; end if;
  insert into public.businesses(id,name,approval,is_demo) values(bid,fields->>'name','approved',(fields->>'demo')::boolean);
  insert into bookey_ops.accounts(business_id,kind,district,city,contact,phone,email,commission,billing,operation)
    values(bid,fields->>'kind',fields->>'district',fields->>'city',fields->>'contact',fields->>'phone',
      lower(fields->>'email'),(fields->>'commission')::numeric,fields->>'billing',op);
end $$;

-- Commit the closed gate before calling Auth. Retrying an interrupted request rotates any undisclosed password.
create function bookey_ops.prepare_issue(bid uuid, op uuid, reissue boolean) returns void
language plpgsql security definer set search_path='' as $$
declare a bookey_ops.accounts;
begin
  perform bookey_ops.require_admin();
  select * into strict a from bookey_ops.accounts where business_id=bid for update;
  if a.operation=op and a.phase='pending' then return; end if;
  if a.operation=op or not reissue or a.phase='pending' then raise exception using errcode='BK409',message='Already issued or pending'; end if;
  update bookey_ops.accounts set phase='pending',operation=op,expires_at=null,epoch=gen_random_uuid() where business_id=bid;
end $$;

create function bookey_ops.issue_target(bid uuid,op uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a bookey_ops.accounts;
begin
  perform bookey_ops.require_admin();
  select * into strict a from bookey_ops.accounts where business_id=bid and operation=op and phase='pending' for update;
  if exists(select from public.businesses where id=bid and status in ('suspended','revoked')) then
    raise exception using errcode='BK403',message='Inactive account'; end if;
  return jsonb_build_object('user',a.user_id,'email',a.email,'epoch',a.epoch,
    'exists',exists(select from auth.users where id=a.user_id));
end $$;

create function bookey_ops.finish_issue(bid uuid,op uuid) returns void
language plpgsql security definer set search_path='' as $$
declare a bookey_ops.accounts;
begin
  perform bookey_ops.require_admin();
  select * into strict a from bookey_ops.accounts where business_id=bid and operation=op and phase='pending' for update;
  insert into public.business_members(business_id,user_id,role,is_demo)
    select bid,a.user_id,'owner',is_demo from public.businesses where id=bid on conflict do nothing;
  update bookey_ops.accounts set phase='issued',expires_at=clock_timestamp()+interval '7 days' where business_id=bid;
  insert into bookey_ops.audit(business_id,actor,event) values(bid,auth.uid(),'credentials issued');
end $$;

create function bookey_ops.credential_ok(uid uuid) returns boolean language sql stable security definer set search_path='' as $$
  select not exists(select from bookey_ops.accounts a where a.user_id=uid and
    (a.phase<>'ready' or a.epoch::text is distinct from
      (nullif(current_setting('request.jwt.claims',true),'')::jsonb #>> '{app_metadata,bookey_epoch}')))
$$;
create or replace function bookey_private.owns(bid uuid) returns boolean language sql stable security definer set search_path='' as $$
  select bookey_ops.credential_ok((select auth.uid())) and exists(select from public.business_members m
    join public.businesses b on b.id=m.business_id where m.business_id=bid and m.user_id=(select auth.uid())
    and m.role='owner' and b.status in ('active','past_due'))
$$;
create or replace function bookey_private.assigned(bid uuid,vid uuid,needs_schedule boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
  select bookey_ops.credential_ok((select auth.uid())) and exists(select from public.staff_venues s
    join public.businesses b on b.id=s.business_id where s.business_id=bid and s.venue_id=vid
    and s.user_id=(select auth.uid()) and (not needs_schedule or s.can_schedule) and b.status in ('active','past_due'))
$$;

create function bookey_ops.session_state() returns text language plpgsql stable security definer set search_path='' as $$
declare a bookey_ops.accounts;
begin
  if bookey_private.is_admin() then return 'admin'; end if;
  select * into a from bookey_ops.accounts where user_id=(select auth.uid());
  if found then
    if exists(select from public.businesses where id=a.business_id and status in ('suspended','revoked')) then return 'inactive'; end if;
    if a.phase='pending' or a.epoch::text is distinct from
      (nullif(current_setting('request.jwt.claims',true),'')::jsonb #>> '{app_metadata,bookey_epoch}') then return 'denied'; end if;
    if a.phase='issued' then return case when a.expires_at>clock_timestamp() then 'change' else 'expired' end; end if;
  end if;
  if exists(select from public.business_members m join public.businesses b on b.id=m.business_id
    where m.user_id=(select auth.uid()) and b.status in ('active','past_due')) then return 'business'; end if;
  return 'denied';
end $$;

create function bookey_ops.change_target() returns uuid language plpgsql security definer set search_path='' as $$
begin
  perform 1 from bookey_ops.accounts where user_id=(select auth.uid()) for update;
  if bookey_ops.session_state()<>'change' then raise exception using errcode='BK403',message='Change unavailable'; end if;
  return gen_random_uuid();
end $$;
create function bookey_ops.finish_change(new_epoch uuid) returns void language plpgsql security definer set search_path='' as $$
begin
  if bookey_ops.session_state()<>'change' then raise exception using errcode='BK403',message='Change unavailable'; end if;
  update bookey_ops.accounts set phase='ready',epoch=new_epoch,expires_at=null where user_id=(select auth.uid());
  insert into bookey_ops.audit(business_id,actor,event) select business_id,user_id,'password changed'
    from bookey_ops.accounts where user_id=(select auth.uid());
end $$;
create function bookey_ops.admin_businesses() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform bookey_ops.require_admin();
  return coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'status',b.status,
    'demo',b.is_demo,'phase',a.phase,'pending',case when a.phase='pending' then a.operation end) order by b.name)
    from public.businesses b left join bookey_ops.accounts a on a.business_id=b.id),'[]');
end $$;
revoke all on all functions in schema bookey_ops from public,anon,authenticated;
grant execute on function bookey_ops.session_state(),bookey_ops.reserve_account(uuid,jsonb,uuid),
  bookey_ops.prepare_issue(uuid,uuid,boolean),bookey_ops.issue_target(uuid,uuid),bookey_ops.finish_issue(uuid,uuid),
  bookey_ops.change_target(),bookey_ops.finish_change(uuid),bookey_ops.admin_businesses() to bookey_portal;
