-- The migration owner is trusted. API sessions use anon or authenticated.
create schema bookey_private;
revoke all on schema bookey_private from public;
revoke create on schema public from public, anon, authenticated;

create table public.platform_admins (
  user_id uuid primary key,
  granted_at timestamptz not null default now()
);
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  approval text not null default 'pending' check (approval in ('pending', 'approved', 'suspended')),
  created_at timestamptz not null default now()
);
create table public.business_members (
  business_id uuid not null references public.businesses on delete cascade,
  user_id uuid not null,
  role text not null check (role in ('owner','staff')),
  primary key (business_id, user_id),
  unique (business_id, user_id, role)
);
create table public.venues (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (length(trim(name)) > 0),
  city text not null check (length(trim(city)) > 0),
  kind text not null check (kind in ('gaming','futsal')),
  is_published boolean not null default false,
  unique (business_id, id)
);
create table public.staff_venues (
  business_id uuid not null,
  venue_id uuid not null,
  user_id uuid not null,
  member_role text not null default 'staff' check (member_role = 'staff'),
  can_schedule boolean not null default false,
  primary key (venue_id, user_id),
  foreign key (business_id, venue_id) references public.venues (business_id, id) on delete cascade,
  foreign key (business_id, user_id, member_role) references public.business_members (business_id, user_id, role) on delete cascade
);
create table public.resources (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  venue_id uuid not null,
  name text not null check (length(trim(name)) > 0),
  kind text not null check (kind in ('court','console','pc','room')),
  is_listed boolean not null default false,
  foreign key (business_id, venue_id) references public.venues (business_id, id) on delete cascade,
  unique (business_id, venue_id, id)
);
create table public.opening_hours (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  venue_id uuid not null,
  resource_id uuid not null,
  iso_weekday smallint not null check (iso_weekday between 1 and 7),
  opens_at time not null,
  closes_at time not null check (closes_at > opens_at),
  foreign key (business_id, venue_id, resource_id) references public.resources (business_id, venue_id, id) on delete cascade,
  unique (resource_id, iso_weekday, opens_at)
);
create table public.price_rules (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  venue_id uuid not null,
  resource_id uuid not null,
  hourly_minor integer not null check (hourly_minor > 0),
  currency text not null default 'LKR' check (currency = 'LKR'),
  valid_from timestamptz not null,
  valid_until timestamptz check (valid_until > valid_from),
  is_published boolean not null default false,
  foreign key (business_id, venue_id, resource_id) references public.resources (business_id, venue_id, id) on delete cascade
);
create index on public.business_members (user_id, business_id);
create index on public.staff_venues (user_id, business_id, venue_id);
create index on public.price_rules (resource_id, valid_from);

alter table public.platform_admins enable row level security;
alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.venues enable row level security;
alter table public.staff_venues enable row level security;
alter table public.resources enable row level security;
alter table public.opening_hours enable row level security;
alter table public.price_rules enable row level security;

-- Each predicate returns a visibility/permission bit. Identity comes from Auth.
-- Definer rights avoid recursive membership and child/parent RLS evaluation.
create function bookey_private.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from public.platform_admins where user_id = (select auth.uid()))
$$;
create function bookey_private.owns(bid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from public.business_members where business_id = bid and user_id = (select auth.uid()) and role = 'owner')
$$;
create function bookey_private.assigned(bid uuid, vid uuid, needs_schedule boolean default false)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from public.staff_venues where business_id = bid and venue_id = vid
    and user_id = (select auth.uid()) and (not needs_schedule or can_schedule))
$$;
create function bookey_private.public_venue(vid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from public.venues v join public.businesses b on b.id = v.business_id
    where v.id = vid and v.is_published and b.approval = 'approved')
$$;
create function bookey_private.public_resource(rid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from public.resources r where r.id = rid and r.is_listed and bookey_private.public_venue(r.venue_id))
$$;
create function bookey_private.public_business(bid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from public.businesses b join public.venues v on v.business_id = b.id
    where b.id = bid and b.approval = 'approved' and v.is_published)
$$;
create function bookey_private.manages(bid uuid) returns boolean language sql stable set search_path = '' as $$
  select bookey_private.is_admin() or bookey_private.owns(bid)
$$;
create function bookey_private.staff_or_manager(bid uuid, vid uuid) returns boolean language sql stable set search_path = '' as $$
  select bookey_private.manages(bid) or bookey_private.assigned(bid, vid)
$$;
revoke all on all functions in schema bookey_private from public, anon, authenticated;
grant usage on schema bookey_private to anon, authenticated;
grant execute on function bookey_private.public_business(uuid), bookey_private.public_venue(uuid),
  bookey_private.public_resource(uuid) to anon, authenticated;
grant execute on function bookey_private.is_admin(), bookey_private.owns(uuid),
  bookey_private.assigned(uuid,uuid,boolean), bookey_private.manages(uuid),
  bookey_private.staff_or_manager(uuid,uuid) to authenticated;

-- Explicit ACLs also replace any Supabase default grants on these new objects.
revoke all on public.platform_admins, public.businesses, public.business_members, public.venues,
  public.staff_venues, public.resources, public.opening_hours, public.price_rules from public, anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on public.businesses, public.venues, public.resources, public.opening_hours, public.price_rules to anon, authenticated;
grant select on public.platform_admins, public.business_members, public.staff_venues to authenticated;
grant insert, delete on public.businesses, public.business_members, public.venues, public.staff_venues,
  public.resources, public.opening_hours, public.price_rules to authenticated;
grant update (name, approval) on public.businesses to authenticated;
grant update (role) on public.business_members to authenticated;
grant update (name, slug, city, kind, is_published) on public.venues to authenticated;
grant update (can_schedule) on public.staff_venues to authenticated;
grant update (name, kind, is_listed) on public.resources to authenticated;
grant update (iso_weekday, opens_at, closes_at) on public.opening_hours to authenticated;
grant update (hourly_minor, valid_from, valid_until, is_published) on public.price_rules to authenticated;

create policy admin_registry on public.platform_admins for select to authenticated using ((select bookey_private.is_admin()));
create policy published_businesses on public.businesses for select to anon, authenticated using (bookey_private.public_business(id));
create policy member_businesses on public.businesses for select to authenticated using (
  bookey_private.manages(id) or exists (select from public.business_members m where m.business_id = id and m.user_id = (select auth.uid()))
);
create policy approve_businesses on public.businesses for all to authenticated
  using ((select bookey_private.is_admin())) with check ((select bookey_private.is_admin()));

create policy read_members on public.business_members for select to authenticated using (user_id = (select auth.uid()) or bookey_private.manages(business_id));
create policy manage_members on public.business_members for all to authenticated
  using ((select bookey_private.is_admin())) with check ((select bookey_private.is_admin()));
create policy read_assignments on public.staff_venues for select to authenticated using (user_id = (select auth.uid()) or bookey_private.manages(business_id));
create policy manage_assignments on public.staff_venues for all to authenticated
  using ((select bookey_private.is_admin())) with check ((select bookey_private.is_admin()));

create policy public_venues on public.venues for select to anon, authenticated using (bookey_private.public_venue(id));
create policy assigned_venues on public.venues for select to authenticated using (bookey_private.assigned(business_id, id));
create policy manage_venues on public.venues for all to authenticated using (bookey_private.manages(business_id)) with check (bookey_private.manages(business_id));

create policy public_resources on public.resources for select to anon, authenticated using (bookey_private.public_resource(id));
create policy assigned_resources on public.resources for select to authenticated using (bookey_private.assigned(business_id, venue_id));
create policy manage_resources on public.resources for all to authenticated using (bookey_private.manages(business_id)) with check (bookey_private.manages(business_id));

create policy public_hours on public.opening_hours for select to anon, authenticated using (bookey_private.public_resource(resource_id));
create policy assigned_hours on public.opening_hours for select to authenticated using (bookey_private.staff_or_manager(business_id, venue_id));
create policy manage_hours on public.opening_hours for all to authenticated
  using (bookey_private.manages(business_id) or bookey_private.assigned(business_id, venue_id, true))
  with check (bookey_private.manages(business_id) or bookey_private.assigned(business_id, venue_id, true));

create policy public_prices on public.price_rules for select to anon, authenticated using (is_published and bookey_private.public_resource(resource_id));
create policy assigned_prices on public.price_rules for select to authenticated using (bookey_private.assigned(business_id, venue_id));
create policy manage_prices on public.price_rules for all to authenticated using (bookey_private.manages(business_id)) with check (bookey_private.manages(business_id));
