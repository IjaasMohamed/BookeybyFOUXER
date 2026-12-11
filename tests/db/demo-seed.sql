-- Synthetic fixtures for local development and disposable CI databases only.
create or replace function pg_temp.fixture_id(group_id integer, item integer)
returns uuid language sql immutable as $$
  select (lpad(group_id::text,8,'0') || '-0000-4000-8000-' || lpad(item::text,12,'0'))::uuid
$$;
insert into auth.users (id,raw_app_meta_data) select pg_temp.fixture_id(9,n),jsonb_build_object('is_demo',true) from generate_series(1,6) as n on conflict do nothing;
insert into public.platform_admins (user_id,is_demo) values (pg_temp.fixture_id(9,5),true) on conflict do nothing;
insert into public.businesses (id,name,approval,is_demo)
select pg_temp.fixture_id(1,n),name,approval,true from (values
  (1,'Lantern Courts','approved'), (2,'Highland Pixel Club','approved'),
  (3,'New Wave Sports','pending'), (4,'Coastal Training','suspended')
) as b(n,name,approval) on conflict do nothing;
insert into public.business_members (business_id,user_id,role,is_demo)
select pg_temp.fixture_id(1,b),pg_temp.fixture_id(9,u),role,true from (values
  (1,1,'owner'),(2,2,'owner'),(1,3,'staff'),(2,6,'staff')
) as m(b,u,role) on conflict do nothing;

do $$
declare r record;
begin
  for r in select * from (values
    (1,1,'floodlight-five','Floodlight Five','Colombo','futsal',true,'South court','court',450000),
    (2,2,'hillline-arcade','Hillline Arcade','Kandy','gaming',true,'Console lounge','console',90000),
    (3,1,'fortside-futsal','Fortside Futsal','Galle','futsal',true,'Covered court','court',360000),
    (4,2,'lagoon-lan','Lagoon LAN','Negombo','gaming',true,'PC bay','pc',70000),
    (5,2,'palmyra-play','Palmyra Play','Jaffna','gaming',true,'Doubles room','room',120000),
    (6,1,'lantern-practice','Lantern Practice','Colombo','futsal',false,'Training court','court',250000),
    (7,3,'new-wave','New Wave','Kandy','gaming',true,'Console bay','console',80000),
    (8,4,'coastal-court','Coastal Court','Galle','futsal',true,'Training court','court',200000),
    (9,2,'pixel-lab','Pixel Lab','Jaffna','gaming',false,'Practice bay','pc',55000)
  ) as fixture(n,b,slug,name,city,kind,pub,resource,rkind,minor) loop
    insert into public.venues (id,business_id,slug,name,city,kind,is_published,is_demo)
      values (pg_temp.fixture_id(2,r.n),pg_temp.fixture_id(1,r.b),r.slug,r.name,r.city,r.kind,r.pub,true) on conflict do nothing;
    insert into public.resources (id,business_id,venue_id,name,kind,is_listed,is_demo)
      values (pg_temp.fixture_id(3,r.n),pg_temp.fixture_id(1,r.b),pg_temp.fixture_id(2,r.n),r.resource,r.rkind,true,true) on conflict do nothing;
    insert into public.opening_hours (id,business_id,venue_id,resource_id,iso_weekday,opens_at,closes_at,is_demo)
      values (pg_temp.fixture_id(4,r.n),pg_temp.fixture_id(1,r.b),pg_temp.fixture_id(2,r.n),pg_temp.fixture_id(3,r.n),1,'08:00','22:00',true) on conflict do nothing;
    insert into public.price_rules (id,business_id,venue_id,resource_id,hourly_minor,valid_from,is_published,is_demo)
      values (pg_temp.fixture_id(5,r.n),pg_temp.fixture_id(1,r.b),pg_temp.fixture_id(2,r.n),pg_temp.fixture_id(3,r.n),r.minor,'2026-01-01T00:00:00Z',true,true) on conflict do nothing;
  end loop;
end $$;
-- Synthetic O-02 fee and O-05 change window; production venues require explicit terms.
insert into bookey_private.venue_fees(venue_id,fee_minor)
select id,5000 from public.venues where is_demo on conflict(venue_id) do nothing;
insert into public.staff_venues (business_id,venue_id,user_id,can_schedule,is_demo)
select pg_temp.fixture_id(1,b),pg_temp.fixture_id(2,v),pg_temp.fixture_id(9,u),w,true from (values
  (1,6,3,true), (1,3,3,false), (2,9,6,true)
) as a(b,v,u,w) on conflict do nothing;
insert into public.resources (id,business_id,venue_id,name,kind,is_listed,is_demo)
values (pg_temp.fixture_id(3,10),pg_temp.fixture_id(1,1),pg_temp.fixture_id(2,1),'Maintenance court','court',false,true) on conflict do nothing;
insert into public.opening_hours (id,business_id,venue_id,resource_id,iso_weekday,opens_at,closes_at,is_demo)
values (pg_temp.fixture_id(4,10),pg_temp.fixture_id(1,1),pg_temp.fixture_id(2,1),pg_temp.fixture_id(3,10),1,'08:00','18:00',true) on conflict do nothing;
insert into public.price_rules (id,business_id,venue_id,resource_id,hourly_minor,valid_from,is_published,is_demo)
values (pg_temp.fixture_id(5,10),pg_temp.fixture_id(1,1),pg_temp.fixture_id(2,1),pg_temp.fixture_id(3,10),300000,'2026-01-01T00:00:00Z',true,true),
  (pg_temp.fixture_id(5,11),pg_temp.fixture_id(1,1),pg_temp.fixture_id(2,1),pg_temp.fixture_id(3,1),330000,'2026-01-01T00:00:00Z',false,true)
on conflict do nothing;

-- Synthetic add-on catalogue exercises public, private and cross-tenant reads.
do $addons$
begin
 if to_regclass('public.venue_addons') is not null then
insert into public.venue_addons(id,business_id,venue_id,name,unit_minor,basis,is_demo)
 select pg_temp.fixture_id(14,n),v.business_id,v.id,'DEMO equipment',100,'booking',true
 from generate_series(1,9) n join public.venues v on v.id=pg_temp.fixture_id(2,n)
 on conflict do nothing;
 end if;
end $addons$;
