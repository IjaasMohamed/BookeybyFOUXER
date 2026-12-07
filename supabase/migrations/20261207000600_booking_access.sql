-- The gateway can execute narrowly scoped functions. Only their NOLOGIN owner writes tables under RLS.
-- Serialize same-resource index probes before inserting. GiST remains the final guard
-- for every row, including multi-slot updates and non-cooperating database writers.
alter function bookey_private.claim_inventory(uuid,timestamptz,integer,text) rename to insert_inventory;
create function bookey_private.claim_inventory(p_resource uuid,p_start timestamptz,p_slots integer,p_state text)
returns uuid language plpgsql set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('resource:'||p_resource,0));
  return bookey_private.insert_inventory(p_resource,p_start,p_slots,p_state);
end $$;
revoke all on function bookey_private.claim_inventory(uuid,timestamptz,integer,text) from public,anon,authenticated;

do $roles$
begin
  if not exists(select from pg_roles where rolname='bookey_writer') then create role bookey_writer nologin nobypassrls; end if;
  if not exists(select from pg_roles where rolname='bookey_gateway') then create role bookey_gateway nologin nobypassrls; end if;
  if exists(select from pg_roles where rolname in ('bookey_writer','bookey_gateway')
    and (rolcanlogin or rolbypassrls or rolsuper or rolcreaterole)) then raise exception 'Unsafe booking role'; end if;
end $roles$;
grant bookey_writer to current_user;
grant usage on schema public,bookey_private,auth to bookey_writer;
grant usage on schema bookey_private to bookey_gateway;
grant execute on function auth.uid() to bookey_writer;
grant select on public.businesses,public.venues,public.resources,public.opening_hours,public.price_rules to bookey_writer;
-- PostgreSQL requires an UPDATE column privilege for SELECT FOR SHARE.
grant update (id) on public.businesses,public.venues,public.resources to bookey_writer;
do $foundation$
declare tbl text;
begin
  foreach tbl in array array['businesses','venues','resources','opening_hours','price_rules'] loop
    execute format('create policy booking_read on public.%I for select to bookey_writer using(true)',tbl);
  end loop;
  foreach tbl in array array['businesses','venues','resources'] loop
    execute format('create policy booking_lock on public.%I for update to bookey_writer using(true) with check(false)',tbl);
  end loop;
end $foundation$;
create function bookey_private.active_business(bid uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from public.businesses where id=bid and status='active' and approval='approved')
$$;
grant select,insert,update on bookey_private.reservations to bookey_writer;
grant select,insert on bookey_private.booking_operations to bookey_writer;
create policy writer_reads on bookey_private.reservations for select to bookey_writer using(true);
create policy writer_claims on bookey_private.reservations for insert to bookey_writer
  with check(bookey_private.active_business(business_id) and bookey_private.public_resource(resource_id));
create policy writer_changes on bookey_private.reservations for update to bookey_writer using(true)
  with check(state in ('expired','cancelled') or bookey_private.active_business(business_id));
create policy writer_retries on bookey_private.booking_operations for select to bookey_writer using(true);
create policy writer_records on bookey_private.booking_operations for insert to bookey_writer with check(true);

-- No credential hashes, guest identifiers or unpublished pricing inputs in the client projection.
grant select(id,resource_id,business_id,venue_id,span,state,venue_minor,fee_minor) on bookey_private.reservations to authenticated;
create policy scoped_history on bookey_private.reservations for select to authenticated using(
  (select bookey_private.is_admin()) or customer_id=(select auth.uid()) or
  (bookey_private.active_business(business_id) and bookey_private.staff_or_manager(business_id,venue_id))
);
create function public.bookey_my_bookings() returns table(id uuid,resource_id uuid,span tstzrange,state text,venue_minor bigint,fee_minor integer)
language sql stable security invoker set search_path='' as $$
  select r.id,r.resource_id,r.span,r.state,r.venue_minor,r.fee_minor from bookey_private.reservations r
$$;

create function public.bookey_occupancy(p_resource uuid,p_day date)
returns table(slot_start timestamptz,slot_end timestamptz,occupancy text)
language sql volatile security definer set search_path='' as $$
  with slots as (
    select distinct start_at,make_interval(mins=>v.slot_minutes) as length
    from public.resources r join public.venues v on v.id=r.venue_id
    join public.opening_hours h on h.resource_id=r.id
    cross join lateral generate_series((p_day+h.opens_at) at time zone 'Asia/Colombo',
      ((p_day+h.closes_at) at time zone 'Asia/Colombo')-make_interval(mins=>v.slot_minutes),
      make_interval(mins=>v.slot_minutes)) start_at
    where r.id=p_resource and h.iso_weekday=extract(isodow from p_day)
      and bookey_private.public_resource(r.id)
  )
  select s.start_at,s.start_at+s.length,coalesce((
    select case r.state when 'held' then 'held' when 'closure' then 'blocked' else 'booked' end
    from bookey_private.reservations r where r.resource_id=p_resource and r.span && tstzrange(s.start_at,s.start_at+s.length,'[)')
      and (r.state in ('confirmed','walk_in','closure') or (r.state='held' and r.expires_at>bookey_private.booking_now()))
    order by lower(r.span) limit 1
  ),'free') from slots s order by s.start_at
$$;

create function public.bookey_manual(p_key uuid,p_resource uuid,p_start timestamptz,p_slots integer,p_kind text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare resource public.resources; r bookey_private.reservations; payload jsonb; new_id uuid; q record;
begin
  if p_key is null or p_kind is null or p_kind not in ('walk_in','closure') then
    raise exception using errcode='BK400',message='invalid_manual'; end if;
  select * into resource from public.resources where id=p_resource;
  if not found or not (bookey_private.manages(resource.business_id) or
    bookey_private.assigned(resource.business_id,resource.venue_id,true)) then
    raise exception using errcode='BK403',message='forbidden'; end if;
  payload:=jsonb_build_array('manual',auth.uid(),p_kind,p_resource,extract(epoch from p_start),p_slots);
  perform pg_advisory_xact_lock(hashtextextended('create:'||p_key,0));
  select * into r from bookey_private.reservations where create_key=p_key;
  if found then
    if r.create_payload is distinct from payload then raise exception using errcode='BK409',message='key_reused'; end if;
    return bookey_private.receipt(r);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('resource:'||p_resource,0));
  select * into strict q from bookey_private.quote(p_resource,p_start,p_slots);
  perform bookey_private.release_stale(p_resource);
  new_id:=bookey_private.claim_inventory(p_resource,p_start,p_slots,p_kind);
  update bookey_private.reservations set create_key=p_key,create_payload=payload,
    venue_minor=case when p_kind='walk_in' then q.amount end,fee_minor=case when p_kind='walk_in' then q.fee end
    where id=new_id returning * into r;
  return bookey_private.receipt(r);
end $$;

grant create on schema bookey_private,public to bookey_writer;
alter function bookey_private.create_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer) owner to bookey_writer;
alter function bookey_private.manage_booking(uuid,text,uuid,text,uuid,timestamptz,integer) owner to bookey_writer;
alter function bookey_private.expire_holds() owner to bookey_writer;
alter function public.bookey_occupancy(uuid,date) owner to bookey_writer;
alter function public.bookey_manual(uuid,uuid,timestamptz,integer,text) owner to bookey_writer;
revoke create on schema bookey_private,public from bookey_writer;
grant execute on all functions in schema bookey_private to bookey_writer;
revoke all on function bookey_private.active_business(uuid),public.bookey_my_bookings(),public.bookey_occupancy(uuid,date),
  public.bookey_manual(uuid,uuid,timestamptz,integer,text) from public,anon,authenticated;
grant execute on function bookey_private.active_business(uuid),public.bookey_my_bookings(),
  public.bookey_manual(uuid,uuid,timestamptz,integer,text) to authenticated;
grant execute on function public.bookey_occupancy(uuid,date) to anon,authenticated,bookey_gateway;
grant execute on function bookey_private.create_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer),
  bookey_private.manage_booking(uuid,text,uuid,text,uuid,timestamptz,integer) to bookey_gateway;

-- Supabase private Broadcast is optional on plain PostgreSQL. Guests poll the occupancy RPC.
create function bookey_private.can_receive(topic text) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select from public.venues v where topic='bookey:venue:'||v.id
    and bookey_private.active_business(v.business_id) and bookey_private.staff_or_manager(v.business_id,v.id))
$$;
revoke all on function bookey_private.can_receive(text) from public,anon,authenticated;
grant execute on function bookey_private.can_receive(text) to authenticated;
create function bookey_private.notify_inventory() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    perform realtime.send(jsonb_build_object('resource',new.resource_id),'occupancy','bookey:venue:'||new.venue_id,true);
    if tg_op='UPDATE' and old.resource_id<>new.resource_id then
      perform realtime.send(jsonb_build_object('resource',old.resource_id),'occupancy','bookey:venue:'||old.venue_id,true);
    end if;
  end if;
  return null;
end $$;
revoke all on function bookey_private.notify_inventory() from public,anon,authenticated;
create trigger booking_changes after insert or update of state,span,resource_id on bookey_private.reservations
  for each row execute function bookey_private.notify_inventory();
do $realtime$
begin
  if to_regclass('realtime.messages') is not null then
    create policy bookey_receive on realtime.messages for select to authenticated using (
      extension='broadcast' and bookey_private.can_receive((select realtime.topic())));
    create policy bookey_receive_guard on realtime.messages as restrictive for select to authenticated using (
      (select realtime.topic()) not like 'bookey:venue:%' or bookey_private.can_receive((select realtime.topic())));
    create policy bookey_guest_guard on realtime.messages as restrictive for select to anon using (
      (select realtime.topic()) not like 'bookey:venue:%');
    create policy bookey_send_guard on realtime.messages as restrictive for insert to anon,authenticated with check (
      (select realtime.topic()) not like 'bookey:venue:%');
  end if;
end $realtime$;
