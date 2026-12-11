-- WO05B: additive configuration and immutable booking components.
alter table public.venues drop constraint venues_kind_check;
alter table public.venues add constraint venues_kind_check check(kind in ('gaming','futsal','sports','mixed')),
 add column description text not null default '' check(length(description)<=3000),
 add column address text not null default '' check(length(address)<=400),
 add column area text not null default '' check(length(area)<=160),
 add column latitude numeric(9,6) check(latitude between -90 and 90),
 add column longitude numeric(9,6) check(longitude between -180 and 180),
 add column facilities text[] not null default '{}' check(cardinality(facilities)<=30),
 add column cancellation_disclosure text not null default '' check(length(cancellation_disclosure)<=3000),
 add column deposit_kind text not null default 'none' check(deposit_kind in ('none','fixed','percent')),
 add column deposit_value integer not null default 0 check(deposit_value>=0),
 add constraint venue_coordinate_pair check((latitude is null)=(longitude is null)),
 add constraint venue_deposit_bounds check((deposit_kind='none' and deposit_value=0) or
  (deposit_kind='fixed' and deposit_value<=2147483647) or (deposit_kind='percent' and deposit_value<=10000));
alter table public.resources drop constraint resources_kind_check;
alter table public.resources add constraint resources_kind_check check(kind in ('court','table','pool','lane','console','pc','room','area'));
alter table public.price_rules add column basis text not null default 'unit_hour'
 check(basis in ('unit_hour','player_hour'));
alter table public.opening_hours add column source_day smallint check(source_day between 1 and 7);

create table public.venue_addons(
 id uuid primary key default gen_random_uuid(), business_id uuid not null,venue_id uuid not null,
 name text not null check(length(trim(name)) between 1 and 120),
 description text not null default '' check(length(description)<=1000),
 unit_minor integer not null check(unit_minor>=0),
 basis text not null check(basis in ('booking','player')),
 max_quantity integer not null default 1 check(max_quantity between 1 and 99),
 enabled boolean not null default true,is_demo boolean not null default false,
 foreign key(business_id,venue_id) references public.venues(business_id,id),
 unique(business_id,venue_id,id)
);
alter table public.venue_addons enable row level security;
revoke all on public.venue_addons from public,anon,authenticated,bookey_gateway,bookey_portal;
grant select on public.venue_addons to anon,authenticated;
grant select,insert,update,delete on public.venue_addons to bookey_writer;
create policy addons_public on public.venue_addons for select to anon,authenticated
 using(enabled and bookey_private.public_venue(venue_id));
create policy addons_member on public.venue_addons for select to authenticated
 using(bookey_private.owns(business_id) or bookey_private.assigned(business_id,venue_id) or bookey_private.is_admin());
create policy addons_writer on public.venue_addons to bookey_writer using(true) with check(true);
create trigger addons_configuration_gate before insert or update or delete on public.venue_addons
 for each statement execute function bookey_private.configuration_gate();

create table bookey_private.gallery_assets(
 id uuid primary key, business_id uuid not null,venue_id uuid not null,
 mime text not null check(mime in ('image/jpeg','image/png','image/webp')),
 alt text not null default '' check(length(alt)<=240),
 position integer not null default 0 check(position between 0 and 100),
 cover boolean not null default false, enabled boolean not null default false,
 created_by uuid not null references auth.users,created_at timestamptz not null default now(),
 foreign key(business_id,venue_id) references public.venues(business_id,id),
 check(not enabled or length(trim(alt))>0)
);
alter table bookey_private.gallery_assets enable row level security;
revoke all on bookey_private.gallery_assets from public,anon,authenticated,bookey_gateway,bookey_portal;
grant select,insert,update,delete on bookey_private.gallery_assets to bookey_writer;
create policy gallery_writer on bookey_private.gallery_assets to bookey_writer using(true) with check(true);
create unique index gallery_one_cover on bookey_private.gallery_assets(venue_id) where cover and enabled;
create trigger gallery_configuration_gate before insert or update or delete on bookey_private.gallery_assets
 for each statement execute function bookey_private.configuration_gate();

-- Null historical slot policy means unknown. The stored span remains authoritative.
alter table bookey_private.reservations add column slot_minutes_snapshot integer check(slot_minutes_snapshot between 5 and 240),
 add column buffer_minutes_snapshot integer check(buffer_minutes_snapshot between 0 and 180),
 add column party_size integer check(party_size between 1 and 10000),
 add column addon_lines jsonb not null default '[]' check(jsonb_typeof(addon_lines)='array'),
 add column price_components jsonb not null default '[]' check(jsonb_typeof(price_components)='array'),
 add column policy_snapshot jsonb;
-- Historical owner-created bookings have a recorded party in the private details contract.
-- Copy only that known value; historical guest party and slot size remain unknown.
update bookey_private.reservations r set party_size=d.players
 from bookey_private.booking_details d where d.booking_id=r.id and r.party_size is null;

create function bookey_private.snapshot_inventory_policy() returns trigger language plpgsql set search_path='' as $$
declare v public.venues;
begin
 if tg_op='INSERT' then
  select * into strict v from public.venues where id=new.venue_id;
  new.slot_minutes_snapshot:=v.slot_minutes;
  new.buffer_minutes_snapshot:=case when new.state='closure' then 0 else v.buffer_minutes end;
  new.policy_snapshot:=jsonb_build_object('slotMinutes',v.slot_minutes,'minSlots',v.min_booking_slots,
   'maxSlots',v.max_booking_slots,'bufferMinutes',new.buffer_minutes_snapshot,
   'deposit',jsonb_build_object('kind',v.deposit_kind,'value',v.deposit_value,'onlineCollection',false));
 elsif old.create_key is not null then
  if new.slot_minutes_snapshot is distinct from old.slot_minutes_snapshot or
   new.buffer_minutes_snapshot is distinct from old.buffer_minutes_snapshot or
   new.party_size is distinct from old.party_size or new.addon_lines is distinct from old.addon_lines or
   new.policy_snapshot is distinct from old.policy_snapshot then
   raise exception using errcode='BK409',message='immutable_booking_components';
  end if;
 end if;
 return new;
end $$;
create trigger a_booking_snapshot before insert or update on bookey_private.reservations
 for each row execute function bookey_private.snapshot_inventory_policy();
create or replace function bookey_ops.buffer_span() returns trigger language plpgsql security definer set search_path='' as $$
declare mins integer;
begin
 if tg_op='UPDATE' and new.span=old.span and new.resource_id=old.resource_id then return new; end if;
 if new.state='closure' then mins:=0;
 elsif tg_op='UPDATE' then
  mins:=coalesce(old.buffer_minutes_snapshot,round(extract(epoch from(upper(old.busy_span)-upper(old.span)))/60)::integer);
 else mins:=new.buffer_minutes_snapshot;
 end if;
 new.busy_span:=tstzrange(lower(new.span),upper(new.span)+make_interval(mins=>coalesce(mins,0)),'[)');
 return new;
end $$;

create function bookey_private.quote_duration(rid uuid,starts timestamptz,minutes integer,players integer,
 selections jsonb default '[]',saved_lines jsonb default null,saved_fee integer default null,saved_buffer integer default null)
returns jsonb language plpgsql set search_path='' as $$
declare v public.venues; cap integer; cursor_at timestamptz; ends timestamptz; segment_end timestamptz;
 local_start timestamp; local_end timestamp; end_clock time; rate public.price_rules;
 weighted numeric:=0; base numeric; extras numeric:=0; fee integer; buffer integer; multiplier integer;
 parts jsonb:='[]'; lines jsonb:='[]'; choice jsonb; item public.venue_addons; qty integer;
 line_total numeric; quoted jsonb; seen uuid[]:='{}'; aid uuid; first_part boolean:=true;
begin
 perform bookey_private.lock_booking_resource(rid);
 -- Retain the existing public/active resource and finite start validation.
 perform bookey_private.inventory_span(rid,starts,1);
 select x.* into strict v from public.venues x join public.resources r on r.venue_id=x.id where r.id=rid;
 select r.capacity into cap from public.resources r where r.id=rid;
 if minutes is null or minutes<1 or minutes>v.max_booking_slots*v.slot_minutes or
  minutes<v.min_booking_slots*v.slot_minutes then raise exception using errcode='BK422',message='minimum_duration'; end if;
 if players is not null and (players<1 or players>cap) then raise exception using errcode='BK422',message='capacity_exceeded'; end if;
 select coalesce(saved_fee,f.fee_minor) into fee from bookey_private.venue_fees f where f.venue_id=v.id;
 if starts<=bookey_private.booking_now() or fee is null then raise exception using errcode='BK422',message='not_bookable'; end if;
 buffer:=coalesce(saved_buffer,v.buffer_minutes);ends:=starts+make_interval(mins=>minutes);
 perform bookey_private.assert_open(rid,tstzrange(starts,ends+make_interval(mins=>buffer),'[)'));
 cursor_at:=starts;
 while cursor_at<ends loop
  local_start:=cursor_at at time zone 'Asia/Colombo';
  segment_end:=least(ends,cursor_at+make_interval(mins=>v.slot_minutes),
   (local_start::date+1)::timestamp at time zone 'Asia/Colombo');
  -- Split at every applicable rule boundary; old saved durations need not match today's slot length.
  select least(segment_end,min(boundary)) into segment_end
   from public.price_rules p cross join lateral (values
    (p.valid_from),(p.valid_until),
    ((local_start::date+p.local_from) at time zone 'Asia/Colombo'),
    ((local_start::date+p.local_until) at time zone 'Asia/Colombo')) cuts(boundary)
   where p.resource_id=rid and p.is_published and boundary>cursor_at and boundary<segment_end;
  local_end:=segment_end at time zone 'Asia/Colombo';
  end_clock:=case when local_end::date=local_start::date+1 and local_end::time=time '00:00'
   then time '24:00' else local_end::time end;
  if not exists(select from public.opening_hours h where h.resource_id=rid
   and h.iso_weekday=extract(isodow from local_start) and local_start::time>=h.opens_at and end_clock<=h.closes_at
   and (not first_part or mod(extract(epoch from(local_start::time-h.opens_at)),v.slot_minutes*60)=0))
  then raise exception using errcode='BK422',message='outside_hours'; end if;
  select * into rate from public.price_rules r where r.resource_id=rid and r.is_published
   and r.valid_from<=cursor_at and (r.valid_until is null or r.valid_until>=segment_end)
   and r.local_from<=local_start::time and r.local_until>=end_clock
   and (r.category<>'holiday' or r.holiday_date=local_start::date)
   and (r.category<>'weekend' or extract(isodow from local_start) in (6,7))
   order by case r.category when 'holiday' then 5 when 'weekend' then 4 when 'peak' then 3 when 'off_peak' then 2 else 1 end desc,
    r.valid_from desc,r.id limit 1;
  if not found then raise exception using errcode='BK422',message='missing_price'; end if;
  if rate.basis='player_hour' and players is null then raise exception using errcode='BK422',message='party_required'; end if;
  multiplier:=case when rate.basis='player_hour' then players else 1 end;
  weighted:=weighted+rate.hourly_minor::numeric*(extract(epoch from(segment_end-cursor_at))/60)*multiplier;
  parts:=parts||jsonb_build_array(jsonb_build_object('start',cursor_at,'end',segment_end,
   'rateMinor',rate.hourly_minor,'basis',rate.basis,'players',multiplier,
   'minutes',extract(epoch from(segment_end-cursor_at))/60));
  cursor_at:=segment_end;first_part:=false;
 end loop;
 base:=round(weighted/60);
 if saved_lines is not null then
  -- Only trusted move callers supply the already stored immutable lines.
  if jsonb_typeof(saved_lines)<>'array' then raise exception using errcode='BK400',message='invalid_addons'; end if;
  lines:=saved_lines;
  select coalesce(sum((x->>'totalMinor')::numeric),0) into extras from jsonb_array_elements(lines) x;
 else
  if selections is null or jsonb_typeof(selections)<>'array' or jsonb_array_length(selections)>16 then
   raise exception using errcode='BK400',message='invalid_addons'; end if;
  for choice in select value from jsonb_array_elements(selections) loop
   if jsonb_typeof(choice)<>'object' or choice-'id'-'quantity'<>'{}'::jsonb or
    choice->'quantity' is null or jsonb_typeof(choice->'quantity')<>'number' or (choice->>'quantity')!~'^[0-9]{1,2}$' then
    raise exception using errcode='BK400',message='invalid_addons'; end if;
   begin aid:=(choice->>'id')::uuid;qty:=(choice->>'quantity')::integer;
   exception when invalid_text_representation or numeric_value_out_of_range then
    raise exception using errcode='BK400',message='invalid_addons'; end;
   if aid is null or aid=any(seen) then raise exception using errcode='BK400',message='invalid_addons'; end if;
   seen:=array_append(seen,aid);
   select * into item from public.venue_addons a where a.id=aid and a.venue_id=v.id and a.business_id=v.business_id and a.enabled;
   if not found or qty<1 or qty>item.max_quantity then raise exception using errcode='BK422',message='addon_unavailable'; end if;
   if item.basis='player' and players is null then raise exception using errcode='BK422',message='party_required'; end if;
   multiplier:=case when item.basis='player' then players else 1 end;
   line_total:=item.unit_minor::numeric*qty*multiplier;extras:=extras+line_total;
   lines:=lines||jsonb_build_array(jsonb_build_object('id',item.id,'name',item.name,'quantity',qty,
    'basis',item.basis,'players',multiplier,'unitMinor',item.unit_minor,'totalMinor',line_total::bigint::text));
  end loop;
 end if;
 if base<0 or extras<0 or base+extras+fee>9007199254740991 then
  raise exception using errcode='BK422',message='quote_overflow'; end if;
 quoted:=jsonb_build_object('resource',rid,'start',starts,'end',ends,'durationMinutes',minutes,
  'slotMinutes',v.slot_minutes,'players',players,'capacity',cap,
  'baseMinor',base::bigint::text,'addonsMinor',extras::bigint::text,'venueMinor',(base+extras)::bigint::text,
  'feeMinor',fee::text,'totalMinor',(base+extras+fee)::bigint::text,'dueNowMinor','0','currency','LKR',
  'addons',lines,'components',parts,'addonsSupported',true,
  'policy',jsonb_build_object('slotMinutes',v.slot_minutes,'minSlots',v.min_booking_slots,'maxSlots',v.max_booking_slots,
   'bufferMinutes',buffer,'deposit',jsonb_build_object('kind',v.deposit_kind,'value',v.deposit_value,'onlineCollection',false)));
 return quoted||jsonb_build_object('revision',md5(quoted::text));
end $$;

create function bookey_private.quote_configured(rid uuid,starts timestamptz,slots integer,players integer,selections jsonb default '[]')
returns jsonb language plpgsql set search_path='' as $$
declare occupied tstzrange;
begin
 perform bookey_private.lock_booking_resource(rid);
 occupied:=bookey_private.inventory_span(rid,starts,slots);
 return bookey_private.quote_duration(rid,starts,round(extract(epoch from(upper(occupied)-lower(occupied)))/60)::integer,players,selections)
  ||jsonb_build_object('slots',slots);
end $$;

create function bookey_ops.configure(kind text,vid uuid,rid uuid,d jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare bid uuid; saved uuid; range_item jsonb; opens time; closes time; day integer; next_day integer;
begin
 perform pg_advisory_xact_lock(hashtextextended('bookey:configuration',0));
 bid:=bookey_private.schedule_access(vid);
 if kind<>'hours' and not bookey_private.owns(bid) then raise exception using errcode='BK403',message='Access denied'; end if;
 if kind in ('hours','price') then
  if not exists(select from public.resources where id=rid and venue_id=vid and business_id=bid) then
   raise exception using errcode='BK403',message='Access denied'; end if;
  perform bookey_private.lock_booking_resource(rid);
 end if;
 if kind='profile' then
  if ((nullif(d->>'latitude','') is null)<>(nullif(d->>'longitude','') is null)) or
   nullif(d->>'latitude','')::numeric not between -90 and 90 or nullif(d->>'longitude','')::numeric not between -180 and 180 then
   raise exception using errcode='BK422',message='invalid_coordinates'; end if;
  if d->'facilities' is null or jsonb_typeof(d->'facilities')<>'array' or jsonb_array_length(d->'facilities')>30 or
   exists(select from jsonb_array_elements_text(d->'facilities') f where length(trim(f)) not between 1 and 80) then
   raise exception using errcode='BK422',message='invalid_profile'; end if;
  update public.venues set description=d->>'description',address=d->>'address',area=d->>'area',
   latitude=nullif(d->>'latitude','')::numeric,longitude=nullif(d->>'longitude','')::numeric,
   facilities=array(select distinct trim(value) from jsonb_array_elements_text(d->'facilities')),
   cancellation_disclosure=d->>'cancellationDisclosure' where id=vid;
  saved:=vid;
 elsif kind='deposit' then
  update public.venues set deposit_kind=d->>'kind',deposit_value=(d->>'value')::integer where id=vid;
  saved:=vid;
 elsif kind='addon' then
  saved:=nullif(d->>'id','')::uuid;
  if saved is null then
   if (select count(*) from public.venue_addons where venue_id=vid)>=50 then
    raise exception using errcode='BK422',message='catalog_full'; end if;
   insert into public.venue_addons(business_id,venue_id,name,description,unit_minor,basis,max_quantity,enabled,is_demo)
    values(bid,vid,trim(d->>'name'),d->>'description',(d->>'unitMinor')::integer,d->>'basis',(d->>'maxQuantity')::integer,(d->>'enabled')::boolean,(select is_demo from public.businesses where id=bid))
    returning id into saved;
  else
   update public.venue_addons set name=trim(d->>'name'),description=d->>'description',unit_minor=(d->>'unitMinor')::integer,
    basis=d->>'basis',max_quantity=(d->>'maxQuantity')::integer,enabled=(d->>'enabled')::boolean
    where id=saved and venue_id=vid and business_id=bid;
   if not found then raise exception using errcode='BK403',message='Access denied'; end if;
  end if;
 elsif kind='price' then
  -- A repeated publication of the same scoped window edits that rule. It must
  -- not leave two equally ranked rates for a quote to choose by random UUID.
  select r.id into saved from public.price_rules r where r.resource_id=rid
   and r.category=d->>'category'
   and r.valid_from=(d->>'start')::date::timestamp at time zone 'Asia/Colombo'
   and r.valid_until is not distinct from ((nullif(d->>'end','')::date+1)::timestamp at time zone 'Asia/Colombo')
   and r.local_from=(d->>'from')::time and r.local_until=(d->>'until')::time
   and r.holiday_date is not distinct from nullif(d->>'holiday','')::date
   order by r.id limit 1;
  if exists(select from public.price_rules r where r.resource_id=rid and r.is_published
   and r.category=d->>'category'
   and r.valid_from=(d->>'start')::date::timestamp at time zone 'Asia/Colombo'
   and r.local_from<(d->>'until')::time and r.local_until>(d->>'from')::time
   and (r.category<>'holiday' or r.holiday_date is not distinct from nullif(d->>'holiday','')::date)
   and not (r.valid_until is not distinct from ((nullif(d->>'end','')::date+1)::timestamp at time zone 'Asia/Colombo')
    and r.local_from=(d->>'from')::time and r.local_until=(d->>'until')::time
    and r.holiday_date is not distinct from nullif(d->>'holiday','')::date)) then
   raise exception using errcode='BK409',message='ambiguous_price_window';
  end if;
  if saved is null then
   insert into public.price_rules(business_id,venue_id,resource_id,hourly_minor,basis,valid_from,valid_until,is_published,is_demo,category,local_from,local_until,holiday_date)
    select bid,vid,rid,(d->>'hourly')::integer,d->>'basis',(d->>'start')::date::timestamp at time zone 'Asia/Colombo',
     (nullif(d->>'end','')::date+1)::timestamp at time zone 'Asia/Colombo',true,b.is_demo,d->>'category',
     (d->>'from')::time,(d->>'until')::time,nullif(d->>'holiday','')::date
    from public.businesses b where b.id=bid returning id into saved;
  else
   update public.price_rules set hourly_minor=(d->>'hourly')::integer,basis=d->>'basis',is_published=true
    where id=saved and resource_id=rid and venue_id=vid and business_id=bid;
   -- Repair exact legacy duplicates without touching historical booking values.
   update public.price_rules r set is_published=false where r.resource_id=rid and r.id<>saved
    and r.category=d->>'category'
    and r.valid_from=(d->>'start')::date::timestamp at time zone 'Asia/Colombo'
    and r.valid_until is not distinct from ((nullif(d->>'end','')::date+1)::timestamp at time zone 'Asia/Colombo')
    and r.local_from=(d->>'from')::time and r.local_until=(d->>'until')::time
    and r.holiday_date is not distinct from nullif(d->>'holiday','')::date;
  end if;
 elsif kind='hours' then
  day:=(d->>'day')::integer;next_day:=case when day=7 then 1 else day+1 end;
  if day is null or day not between 1 and 7 or d->'ranges' is null or jsonb_typeof(d->'ranges')<>'array' or jsonb_array_length(d->'ranges')>8 then
   raise exception using errcode='BK422',message='invalid_hours'; end if;
  delete from public.opening_hours where resource_id=rid and (source_day=day or (source_day is null and iso_weekday=day));
  for range_item in select value from jsonb_array_elements(d->'ranges') loop
   opens:=(range_item->>'opens')::time;closes:=(range_item->>'closes')::time;
   if opens is null or closes is null or opens=time '24:00' or opens=closes then
    raise exception using errcode='BK422',message='invalid_hours'; end if;
   if closes<opens then
    if closes<>time '00:00' then
    if exists(select from public.opening_hours where resource_id=rid and iso_weekday=next_day and opens_at<closes and closes_at>time '00:00') then
     raise exception using errcode='BK422',message='overlapping_hours'; end if;
    insert into public.opening_hours(business_id,venue_id,resource_id,iso_weekday,opens_at,closes_at,is_demo,source_day)
     select bid,vid,rid,next_day,time '00:00',closes,is_demo,day from public.businesses where id=bid;
    end if;
    closes:=time '24:00';
   end if;
   if exists(select from public.opening_hours where resource_id=rid and iso_weekday=day and opens_at<closes and closes_at>opens) then
    raise exception using errcode='BK422',message='overlapping_hours'; end if;
   insert into public.opening_hours(business_id,venue_id,resource_id,iso_weekday,opens_at,closes_at,is_demo,source_day)
    select bid,vid,rid,day,opens,closes,is_demo,day from public.businesses where id=bid;
  end loop;
  saved:=rid;
 elsif kind='gallery' then
  saved:=(d->>'id')::uuid;
  if not exists(select from bookey_private.gallery_assets where id=saved and venue_id=vid and business_id=bid) then
   raise exception using errcode='BK403',message='Access denied'; end if;
  if (d->>'cover')::boolean then update bookey_private.gallery_assets set cover=false where venue_id=vid and id<>saved; end if;
  update bookey_private.gallery_assets set alt=trim(d->>'alt'),position=(d->>'position')::integer,
   cover=(d->>'cover')::boolean,enabled=(d->>'enabled')::boolean where id=saved;
 else raise exception using errcode='BK400',message='Unknown setting'; end if;
 insert into bookey_ops.audit(business_id,actor,event,reason) values(bid,auth.uid(),'configuration updated',kind);
 return saved;
end $$;

create function bookey_ops.configuration(vid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v public.venues;
begin
 select * into v from public.venues where id=vid;
 if not found or not(bookey_private.owns(v.business_id) or bookey_private.assigned(v.business_id,vid)) then
  raise exception using errcode='BK403',message='Access denied'; end if;
 return jsonb_build_object('description',v.description,'address',v.address,'area',v.area,'latitude',v.latitude,'longitude',v.longitude,
  'facilities',v.facilities,'cancellationDisclosure',v.cancellation_disclosure,'depositKind',v.deposit_kind,'depositValue',v.deposit_value,
  'profileComplete',length(trim(v.description))>0 and length(trim(v.address))>0,
  'addons',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'description',a.description,
   'unitMinor',a.unit_minor,'basis',a.basis,'maxQuantity',a.max_quantity,'enabled',a.enabled) order by a.name,a.id) from public.venue_addons a where a.venue_id=vid),'[]'),
  'gallery',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'alt',a.alt,'position',a.position,'cover',a.cover,'enabled',a.enabled)
   order by a.position,a.id) from bookey_private.gallery_assets a where a.venue_id=vid),'[]'));
end $$;

create function bookey_ops.register_gallery(vid uuid,asset uuid,content_type text) returns uuid
language plpgsql security definer set search_path='' as $$
declare bid uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended('bookey:configuration',0));
 bid:=bookey_private.schedule_access(vid);
 if not bookey_private.owns(bid) then raise exception using errcode='BK403',message='Access denied'; end if;
 if (select count(*) from bookey_private.gallery_assets where venue_id=vid)>=100 then
  raise exception using errcode='BK422',message='gallery_full'; end if;
 insert into bookey_private.gallery_assets(id,business_id,venue_id,mime,created_by) values(asset,bid,vid,content_type,auth.uid());
 return asset;
end $$;

create function bookey_private.gallery_file(asset uuid,private_view boolean default false) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare a bookey_private.gallery_assets;
begin
 select * into a from bookey_private.gallery_assets where id=asset;
 if not found then return null; end if;
 if private_view then
  if not(bookey_private.owns(a.business_id) or bookey_private.assigned(a.business_id,a.venue_id)) then return null; end if;
 elsif not a.enabled or not bookey_private.public_venue(a.venue_id) then return null;
 end if;
 -- No caller supplies a bucket, path or URL. Registration documents cannot enter this relation.
 return jsonb_build_object('mime',a.mime,'path',a.venue_id::text||'/'||a.id::text||'.'||
  case a.mime when 'image/jpeg' then 'jpeg' when 'image/png' then 'png' when 'image/webp' then 'webp' end);
end $$;

create function public.bookey_venue_profile(vid uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',v.id,'name',v.name,'city',v.city,'description',v.description,'address',v.address,'area',v.area,
 'latitude',v.latitude,'longitude',v.longitude,'facilities',v.facilities,'rules',v.rules,'cancellationDisclosure',v.cancellation_disclosure,
 'profileComplete',length(trim(v.description))>0 and length(trim(v.address))>0,'demo',v.is_demo,
 'deposit',jsonb_build_object('kind',v.deposit_kind,'value',v.deposit_value,'onlineCollection',false),
 'gallery',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'alt',a.alt,'cover',a.cover) order by a.cover desc,a.position,a.id)
  from bookey_private.gallery_assets a where a.venue_id=v.id and a.enabled),'[]'))
 from public.venues v where v.id=vid and bookey_private.public_venue(v.id)
$$;

-- Narrow RPC grants; tenant roles cannot author component totals, storage paths or ownership keys.
revoke all on function bookey_private.snapshot_inventory_policy(),
 bookey_private.quote_duration(uuid,timestamptz,integer,integer,jsonb,jsonb,integer,integer),
 bookey_private.quote_configured(uuid,timestamptz,integer,integer,jsonb),
 bookey_ops.configure(text,uuid,uuid,jsonb),bookey_ops.configuration(uuid),
 bookey_ops.register_gallery(uuid,uuid,text),bookey_private.gallery_file(uuid,boolean),
 public.bookey_venue_profile(uuid)
 from public,anon,authenticated,bookey_gateway,bookey_portal,bookey_writer;
grant execute on function bookey_private.quote_duration(uuid,timestamptz,integer,integer,jsonb,jsonb,integer,integer),
 bookey_private.quote_configured(uuid,timestamptz,integer,integer,jsonb) to bookey_writer;
grant execute on function bookey_ops.configure(text,uuid,uuid,jsonb),bookey_ops.configuration(uuid),
 bookey_ops.register_gallery(uuid,uuid,text) to bookey_portal;
grant execute on function bookey_private.gallery_file(uuid,boolean) to bookey_gateway;
grant execute on function public.bookey_venue_profile(uuid) to anon,authenticated,bookey_gateway;

create function bookey_ops.gallery_file(asset uuid,private_view boolean) returns jsonb
language sql stable security definer set search_path='' as $$
 select bookey_private.gallery_file(asset,private_view)
$$;
revoke all on function bookey_ops.gallery_file(uuid,boolean) from public,anon,authenticated,bookey_gateway;
grant execute on function bookey_ops.gallery_file(uuid,boolean) to bookey_portal;

-- Existing callers share the same authored-day semantics as the multi-range editor.
create or replace function bookey_ops.setup(action text,bid uuid,vid uuid,rid uuid,d jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare saved uuid;
begin
 if action in ('venue','resource','hours','price') then
  perform pg_advisory_xact_lock(hashtextextended('bookey:configuration',0));
 end if;
 if vid is not null then perform bookey_private.lock_venue(vid); end if;
 if action='hours' then
  if not exists(select from public.venues where id=vid and business_id=bid) then
   raise exception using errcode='BK403',message='Access denied'; end if;
  return bookey_ops.configure('hours',vid,rid,jsonb_build_object('day',d->'day','ranges',
   case when (d->>'closed')::boolean then '[]'::jsonb else
    jsonb_build_array(jsonb_build_object('opens',d->'opens','closes',d->'closes')) end));
 end if;
 saved:=bookey_ops.setup_inventory(action,bid,vid,rid,d);
 if action='resource' and d ? 'sportId' then
  update public.resources set sport_id=nullif(d->>'sportId','') where id=saved and venue_id=vid and business_id=bid;
 end if;
 return saved;
end $$;

-- Venue-scoped catalog reads, gallery ordering and referenced-venue checks use these prefixes.
create index venue_addons_by_venue on public.venue_addons(venue_id,id);
create index gallery_assets_by_venue on bookey_private.gallery_assets(venue_id,position,id);
