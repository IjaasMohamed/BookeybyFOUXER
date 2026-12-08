-- Reference data only. Operational inventory remains owner-controlled.
create schema bookey_catalog;
revoke all on schema bookey_catalog from public;
create table bookey_catalog.sports (
  id text primary key,
  label text not null unique
);
alter table bookey_catalog.sports enable row level security;
grant usage on schema bookey_catalog to anon, authenticated;
grant select on bookey_catalog.sports to anon, authenticated;
create policy read_sports on bookey_catalog.sports for select to anon, authenticated using (true);
insert into bookey_catalog.sports (id,label) values
  ('futsal','Futsal'),
  ('snooker','Snooker'),
  ('8-ball','8-Ball'),
  ('swimming-pool','Swimming Pool'),
  ('indoor-games','Indoor games'),
  ('indoor-tennis','Indoor tennis'),
  ('indoor-badminton','Indoor badminton'),
  ('indoor-table-tennis','Indoor table tennis'),
  ('ps5-gaming','PS5 gaming'),
  ('gaming-pcs','Gaming PCs');

alter table public.resources add column sport_id text references bookey_catalog.sports(id);
update public.resources r set sport_id='futsal' from public.venues v
 where v.id=r.venue_id and v.kind='futsal' and r.kind='court';

-- Preserve the scoped setup operation and its locks. An omitted sport retains its value.
alter function bookey_ops.setup(text,uuid,uuid,uuid,jsonb) rename to setup_inventory;
revoke execute on function bookey_ops.setup_inventory(text,uuid,uuid,uuid,jsonb) from public,bookey_portal;
create function bookey_ops.setup(action text,bid uuid,vid uuid,rid uuid,d jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare saved uuid;
begin
  saved := bookey_ops.setup_inventory(action,bid,vid,rid,d);
  if action='resource' and d ? 'sportId' then
    update public.resources set sport_id=nullif(d->>'sportId','') where id=saved and venue_id=vid and business_id=bid;
  end if;
  return saved;
end $$;
revoke all on function bookey_ops.setup(text,uuid,uuid,uuid,jsonb) from public;
grant execute on function bookey_ops.setup(text,uuid,uuid,uuid,jsonb) to bookey_portal;

create or replace function bookey_ops.workspace() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'role',m.role,'status',b.status,'demo',b.is_demo,
  'staff',case when m.role='owner' then (select coalesce(jsonb_agg(s.user_id order by s.user_id),'[]') from public.business_members s where s.business_id=b.id and s.role='staff' and s.enabled) else '[]'::jsonb end,
  'venues',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,'slug',v.slug,'city',v.city,'kind',v.kind,
     'rules',v.rules,'published',v.is_published,'approval',v.approval_mode,'slot',v.slot_minutes,'min',v.min_booking_slots,'max',v.max_booking_slots,
     'buffer',v.buffer_minutes,'canSchedule',bookey_private.owns(b.id) or bookey_private.assigned(b.id,v.id,true),
     'resources',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'kind',r.kind,'listed',r.is_listed,'sportId',r.sport_id,
       'capacity',r.capacity,'hours',coalesce((select jsonb_agg(jsonb_build_object('day',h.iso_weekday,'opens',h.opens_at,'closes',h.closes_at)
        order by h.iso_weekday,h.opens_at) from public.opening_hours h where h.resource_id=r.id),'[]'),
       'prices',coalesce((select jsonb_agg(jsonb_build_object('category',p.category,'hourly',p.hourly_minor,'start',p.valid_from,'end',p.valid_until))
        from public.price_rules p where p.resource_id=r.id and p.is_published),'[]')) order by r.name)
        from public.resources r where r.venue_id=v.id),'[]')) order by v.name)
    from public.venues v where v.business_id=b.id and (m.role='owner' or bookey_private.assigned(b.id,v.id))),'[]')) order by b.name),'[]')
 from public.business_members m join public.businesses b on b.id=m.business_id
 where m.user_id=(select auth.uid()) and bookey_ops.member_ok(b.id,m.user_id) and bookey_ops.credential_ok(m.user_id)
$$;

-- The same public projection applies even to identities allowed to read private inventory.
create function public.bookey_search_units(destination text, sport text)
returns table (resource_id uuid, unit text, venue text, city text, sport_id text, sport_label text, is_demo boolean)
language sql stable security invoker set search_path='' as $$
  select r.id,r.name,v.name,v.city,r.sport_id,s.label,(r.is_demo or v.is_demo or b.is_demo)
  from public.resources r
  join public.venues v on v.id=r.venue_id
  join public.businesses b on b.id=v.business_id
  left join bookey_catalog.sports s on s.id=r.sport_id
  where r.is_listed and v.is_published and b.approval='approved' and b.status='active'
    and (destination='' or lower(v.city)=lower(btrim(destination)))
    and (sport='' or r.sport_id=sport)
  order by v.city,v.name,r.name,r.id
$$;
revoke all on function public.bookey_search_units(text,text) from public;
grant execute on function public.bookey_search_units(text,text) to anon,authenticated;

-- The existing restricted server login gets just the guest projection.
create function bookey_private.search_units(destination text,sport text) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(u order by u.city,u.venue,u.unit,u.resource_id),'[]')
    from public.bookey_search_units(destination,sport) u
$$;
revoke all on function bookey_private.search_units(text,text) from public;
grant execute on function bookey_private.search_units(text,text) to bookey_gateway;
