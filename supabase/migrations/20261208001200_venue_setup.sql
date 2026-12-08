alter table public.venues add column min_booking_slots integer not null default 1 check(min_booking_slots between 1 and max_booking_slots),
 add column buffer_minutes integer not null default 0 check(buffer_minutes between 0 and 180),
 add column rules text not null default '', add column approval_mode boolean not null default false;
alter table public.resources add column capacity integer not null default 1 check(capacity between 1 and 10000);
alter table public.price_rules add column category text not null default 'base' check(category in ('base','off_peak','peak','weekend','holiday')),
 add column local_from time not null default '00:00', add column local_until time not null default '24:00' check(local_until>local_from),
 add column holiday_date date,add constraint holiday_has_date check(category<>'holiday' or holiday_date is not null);

alter table bookey_private.reservations add column busy_span tstzrange;
update bookey_private.reservations set busy_span=span;
create function bookey_ops.buffer_span() returns trigger language plpgsql security definer set search_path='' as $$
declare mins integer;
begin
 if tg_op='UPDATE' and new.span=old.span and new.resource_id=old.resource_id then return new; end if;
 select case when new.state='closure' then 0 else buffer_minutes end into strict mins from public.venues where id=new.venue_id;
 new.busy_span:=tstzrange(lower(new.span),upper(new.span)+make_interval(mins=>mins),'[)');
 return new;
end $$;
create trigger booking_buffer before insert or update of span,resource_id on bookey_private.reservations
 for each row execute function bookey_ops.buffer_span();
alter table bookey_private.reservations alter column busy_span set not null,
 add constraint reservation_buffer_overlap exclude using gist (resource_id with =,busy_span with &&)
 where(state in ('held','confirmed','walk_in','closure'));

create function bookey_ops.workspace() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'role',m.role,'status',b.status,'demo',b.is_demo,
  'staff',case when m.role='owner' then (select coalesce(jsonb_agg(s.user_id order by s.user_id),'[]') from public.business_members s where s.business_id=b.id and s.role='staff' and s.enabled) else '[]'::jsonb end,
  'venues',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,'slug',v.slug,'city',v.city,'kind',v.kind,
     'rules',v.rules,'published',v.is_published,'approval',v.approval_mode,'slot',v.slot_minutes,'min',v.min_booking_slots,'max',v.max_booking_slots,
     'buffer',v.buffer_minutes,'canSchedule',bookey_private.owns(b.id) or bookey_private.assigned(b.id,v.id,true),
     'resources',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'kind',r.kind,'listed',r.is_listed,
       'capacity',r.capacity,'hours',coalesce((select jsonb_agg(jsonb_build_object('day',h.iso_weekday,'opens',h.opens_at,'closes',h.closes_at)
        order by h.iso_weekday,h.opens_at) from public.opening_hours h where h.resource_id=r.id),'[]'),
       'prices',coalesce((select jsonb_agg(jsonb_build_object('category',p.category,'hourly',p.hourly_minor,'start',p.valid_from,'end',p.valid_until))
        from public.price_rules p where p.resource_id=r.id and p.is_published),'[]')) order by r.name)
        from public.resources r where r.venue_id=v.id),'[]')) order by v.name)
    from public.venues v where v.business_id=b.id and (m.role='owner' or bookey_private.assigned(b.id,v.id))),'[]')) order by b.name),'[]')
 from public.business_members m join public.businesses b on b.id=m.business_id
 where m.user_id=(select auth.uid()) and bookey_ops.member_ok(b.id,m.user_id) and bookey_ops.credential_ok(m.user_id)
$$;

create function bookey_ops.setup(action text,bid uuid,vid uuid,rid uuid,d jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare b public.businesses; v public.venues; r public.resources; owner_ok boolean; target uuid;
begin
 select * into strict b from public.businesses where id=bid for share;
 owner_ok:=bookey_private.owns(bid);
 if not owner_ok and (action not in ('hours','blackout') or not bookey_private.assigned(bid,vid,true)) then
   raise exception using errcode='BK403',message='Access denied'; end if;
 if action='venue' and vid is null then
   insert into public.venues(business_id,name,slug,city,kind,is_demo) values(bid,d->>'name',d->>'slug',d->>'city',d->>'kind',b.is_demo) returning id into vid;
 end if;
 select * into strict v from public.venues where id=vid and business_id=bid for update;
 if action='venue' then
   update public.venues set name=d->>'name',slug=d->>'slug',city=d->>'city',kind=d->>'kind',rules=coalesce(d->>'rules',''),
     is_published=(d->>'published')::boolean,approval_mode=(d->>'approval')::boolean,slot_minutes=(d->>'slot')::int,
     min_booking_slots=(d->>'min')::int,max_booking_slots=(d->>'max')::int,buffer_minutes=(d->>'buffer')::int where id=vid;
   return vid;
 elsif action='staff' then
   insert into public.staff_venues(business_id,venue_id,user_id,can_schedule,is_demo)
    values(bid,vid,(d->>'user')::uuid,(d->>'schedule')::boolean,b.is_demo)
    on conflict(venue_id,user_id) do update set can_schedule=excluded.can_schedule;
   return vid;
 elsif action='resource' and rid is null then
   insert into public.resources(business_id,venue_id,name,kind,is_listed,capacity,is_demo) values(bid,vid,d->>'name',d->>'kind',
      (d->>'listed')::boolean,(d->>'capacity')::int,b.is_demo) returning id into rid;
   return rid;
 end if;
 select * into strict r from public.resources where id=rid and venue_id=vid and business_id=bid for update;
 if action='resource' then
   update public.resources set name=d->>'name',kind=d->>'kind',capacity=(d->>'capacity')::int,is_listed=(d->>'listed')::boolean where id=rid;
 elsif action='hours' then
   delete from public.opening_hours where resource_id=rid and iso_weekday=(d->>'day')::int;
   if not (d->>'closed')::boolean then
    insert into public.opening_hours(business_id,venue_id,resource_id,iso_weekday,opens_at,closes_at,is_demo)
      values(bid,vid,rid,(d->>'day')::int,(d->>'opens')::time,(d->>'closes')::time,b.is_demo);
   end if;
 elsif action='price' then
   insert into public.price_rules(business_id,venue_id,resource_id,hourly_minor,valid_from,valid_until,is_published,is_demo,category,local_from,local_until,holiday_date)
     values(bid,vid,rid,(d->>'hourly')::int,(d->>'start')::date::timestamp at time zone 'Asia/Colombo',
      (nullif(d->>'end','')::date+1)::timestamp at time zone 'Asia/Colombo',true,b.is_demo,d->>'category',
      (d->>'from')::time,(d->>'until')::time,nullif(d->>'holiday','')::date);
 elsif action='blackout' then
   perform pg_advisory_xact_lock(hashtextextended('resource:'||rid,0));
   perform bookey_private.release_stale(rid);
   insert into bookey_private.reservations(business_id,venue_id,resource_id,span,state,is_demo)
   values(bid,vid,rid,tstzrange((d->>'start')::timestamp at time zone 'Asia/Colombo',
      (d->>'end')::timestamp at time zone 'Asia/Colombo','[)'),'closure',b.is_demo) returning id into target;
   return target;
 else raise exception using errcode='BK400',message='Unknown setting'; end if;
 return rid;
end $$;

create function bookey_ops.media_scope(vid uuid,doc boolean,writing boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare bid uuid;
begin
 select business_id into strict bid from public.venues where id=vid;
 perform 1 from public.businesses where id=bid for share;
 if not (bookey_private.is_admin() or bookey_private.owns(bid) or
    (not doc and not writing and bookey_private.assigned(bid,vid))) then raise exception using errcode='BK403',message='Access denied'; end if;
 return bid;
end $$;
create function bookey_ops.read_object(bucket text,path text) returns boolean language plpgsql stable security definer set search_path='' as $$
declare vid uuid; bid uuid;
begin
 if split_part(path,'/',1) !~ '^[0-9a-f-]{36}$' then return false; end if;
 begin vid:=split_part(path,'/',1)::uuid; exception when invalid_text_representation then return false; end;
 select business_id into bid from public.venues where id=vid;
 return bid is not null and (bookey_private.is_admin() or bookey_private.owns(bid) or
   (bucket='bookey-venue-media' and bookey_private.assigned(bid,vid)));
end $$;
do $storage$
begin
 if to_regclass('storage.buckets') is not null then
   insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
   ('bookey-venue-media','bookey-venue-media',false,5242880,array['image/jpeg','image/png','image/webp']),
   ('bookey-registration','bookey-registration',false,5242880,array['application/pdf'])
   on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
   create policy bookey_media_read on storage.objects for select to authenticated using
     (bucket_id in ('bookey-venue-media','bookey-registration') and bookey_ops.read_object(bucket_id,name));
   create policy bookey_media_read_guard on storage.objects as restrictive for select to authenticated using
     (bucket_id not in ('bookey-venue-media','bookey-registration') or bookey_ops.read_object(bucket_id,name));
   create policy bookey_media_guest_guard on storage.objects as restrictive for select to anon using
     (bucket_id not in ('bookey-venue-media','bookey-registration'));
   create policy bookey_media_insert_guard on storage.objects as restrictive for insert to anon,authenticated with check
     (bucket_id not in ('bookey-venue-media','bookey-registration'));
   create policy bookey_media_update_guard on storage.objects as restrictive for update to anon,authenticated using
     (bucket_id not in ('bookey-venue-media','bookey-registration')) with check(bucket_id not in ('bookey-venue-media','bookey-registration'));
   create policy bookey_media_delete_guard on storage.objects as restrictive for delete to anon,authenticated using
     (bucket_id not in ('bookey-venue-media','bookey-registration'));
 end if;
end $storage$;
revoke all on all functions in schema bookey_ops from public,anon,authenticated;
grant execute on function bookey_ops.workspace(),bookey_ops.setup(text,uuid,uuid,uuid,jsonb),bookey_ops.media_scope(uuid,boolean,boolean) to bookey_portal;
grant usage on schema bookey_ops to authenticated;
grant execute on function bookey_ops.read_object(text,text) to authenticated;

create or replace function bookey_private.quote(p_resource uuid,p_start timestamptz,p_slots integer)
returns table (occupied tstzrange, amount bigint, fee integer, notice integer)
language plpgsql set search_path='' as $$
declare v public.venues; slot_start timestamptz; slot_end timestamptz;
  local_start timestamp; local_end timestamp; price integer;
begin
  occupied := bookey_private.inventory_span(p_resource,p_start,p_slots);
  select venues.* into strict v from public.venues venues
    join public.resources r on r.venue_id=venues.id where r.id=p_resource;
  select f.fee_minor into fee from bookey_private.venue_fees f where f.venue_id=v.id;
  if p_slots<v.min_booking_slots then raise exception using errcode='BK422',message='minimum_duration'; end if;
  if p_start <= bookey_private.booking_now() or fee is null then
    raise exception using errcode='BK422',message='not_bookable';
  end if;
  amount := 0; notice := v.change_notice_minutes;
  for i in 0..p_slots-1 loop
    slot_start := p_start+make_interval(mins=>i*v.slot_minutes);
    slot_end := slot_start+make_interval(mins=>v.slot_minutes);
    local_start := slot_start at time zone 'Asia/Colombo';
    local_end := slot_end at time zone 'Asia/Colombo';
    if local_start::date <> local_end::date or not exists (
      select from public.opening_hours h where h.resource_id=p_resource
        and h.iso_weekday=extract(isodow from local_start) and local_start::time>=h.opens_at
        and local_end::time<=h.closes_at
        and mod(extract(epoch from (local_start::time-h.opens_at)),v.slot_minutes*60)=0
    ) then raise exception using errcode='BK422',message='outside_hours'; end if;
    select p.hourly_minor into price from public.price_rules p where p.resource_id=p_resource and p.is_published
      and p.valid_from<=slot_start and (p.valid_until is null or p.valid_until>=slot_end)
      and p.local_from<=local_start::time and p.local_until>=local_end::time
        and (p.category<>'holiday' or p.holiday_date=local_start::date)
        and (p.category<>'weekend' or extract(isodow from local_start) in (6,7))
      order by case p.category when 'holiday' then 5 when 'weekend' then 4 when 'peak' then 3 when 'off_peak' then 2 else 1 end desc,
        p.valid_from desc,p.id limit 1;
    if not found then raise exception using errcode='BK422',message='missing_price'; end if;
    amount := amount + price::bigint*v.slot_minutes;
  end loop;
  amount := round(amount::numeric/60)::bigint;
  return next;
end $$;


create or replace function public.bookey_occupancy(p_resource uuid,p_day date)
returns table(slot_start timestamptz,slot_end timestamptz,occupancy text)
language sql volatile security definer set search_path='' as $$
  with slots as (
    select distinct start_at,make_interval(mins=>v.slot_minutes) as length, make_interval(mins=>v.buffer_minutes) as buffer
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
    from bookey_private.reservations r where r.resource_id=p_resource and r.busy_span && tstzrange(s.start_at,s.start_at+s.length+s.buffer,'[)')
      and (r.state in ('confirmed','walk_in','closure') or (r.state='held' and r.expires_at>bookey_private.booking_now()))
    order by lower(r.span) limit 1
  ),'free') from slots s order by s.start_at
$$;


create function bookey_ops.review_venues() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform bookey_ops.require_admin();
 return (select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,'business',b.name) order by b.name,v.name),'[]')
   from public.venues v join public.businesses b on b.id=v.business_id);
end $$;
revoke all on function bookey_ops.review_venues() from public,anon,authenticated;
grant execute on function bookey_ops.review_venues() to bookey_portal;
