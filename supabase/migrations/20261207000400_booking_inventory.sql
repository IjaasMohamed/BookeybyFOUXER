-- One row occupies all consecutive slots. The exclusion index arbitrates every writer.
create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

alter table public.businesses add column status text not null default 'active'
  check (status in ('active','past_due','suspended','revoked'));
alter table public.venues
  add column slot_minutes integer not null default 30 check (slot_minutes between 5 and 240),
  add column max_booking_slots integer not null default 8 check (max_booking_slots between 1 and 48);

create or replace function bookey_private.public_venue(vid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.venues v join public.businesses b on b.id=v.business_id
    where v.id=vid and v.is_published and b.approval='approved' and b.status='active')
$$;
create or replace function bookey_private.public_business(bid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.venues v where v.business_id=bid and bookey_private.public_venue(v.id))
$$;

create table bookey_private.reservations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  venue_id uuid not null,
  resource_id uuid not null,
  span tstzrange not null check (not isempty(span) and not lower_inf(span) and not upper_inf(span)
    and lower_inc(span) and not upper_inc(span) and isfinite(lower(span)) and isfinite(upper(span))),
  state text not null check (state in ('held','confirmed','walk_in','closure','expired','cancelled')),
  is_demo boolean not null,
  foreign key (business_id,venue_id,resource_id) references public.resources (business_id,venue_id,id),
  exclude using gist (resource_id with =, span with &&)
    where (state in ('held','confirmed','walk_in','closure'))
);
alter table bookey_private.reservations enable row level security;
revoke all on bookey_private.reservations from public, anon, authenticated;

-- Resolve ownership, duration and operational status under a lock also held by
-- the lifecycle writer. Updates to approval/publication wait for in-flight claims.
create function bookey_private.inventory_span(p_resource uuid,p_start timestamptz,p_slots integer)
returns tstzrange language plpgsql set search_path='' as $$
declare minutes integer; max_slots integer;
begin
  select v.slot_minutes,v.max_booking_slots into minutes,max_slots
    from public.resources r join public.venues v on v.id=r.venue_id
    join public.businesses b on b.id=r.business_id
    where r.id=p_resource and b.status='active' and b.approval='approved' and r.is_listed and v.is_published
    for share of r,v,b;
  if not found then raise exception using errcode='BK404',message='unavailable'; end if;
  if p_start is null or not isfinite(p_start) or p_slots is null or p_slots not between 1 and max_slots then
    raise exception using errcode='BK400',message='invalid_interval';
  end if;
  return tstzrange(p_start,p_start+make_interval(mins=>minutes*p_slots),'[)');
end $$;

create function bookey_private.claim_inventory(p_resource uuid,p_start timestamptz,p_slots integer,p_state text)
returns uuid language plpgsql set search_path='' as $$
declare occupied tstzrange; reservation uuid;
begin
  if p_state not in ('held','confirmed','walk_in','closure') or p_state is null then
    raise exception using errcode='BK400',message='invalid_state';
  end if;
  occupied := bookey_private.inventory_span(p_resource,p_start,p_slots);
  insert into bookey_private.reservations(business_id,venue_id,resource_id,span,state,is_demo)
    select r.business_id,r.venue_id,r.id,occupied,p_state,r.is_demo from public.resources r where id=p_resource
    returning id into reservation;
  return reservation;
end $$;
revoke all on function bookey_private.inventory_span(uuid,timestamptz,integer),
  bookey_private.claim_inventory(uuid,timestamptz,integer,text) from public,anon,authenticated;
