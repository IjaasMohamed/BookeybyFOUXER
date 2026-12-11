-- Add scoped configuration metadata to the existing owner/assigned workspace projection.
create or replace function bookey_ops.workspace() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'role',m.role,'status',b.status,'demo',b.is_demo,
  'staff',case when m.role='owner' then (select coalesce(jsonb_agg(s.user_id order by s.user_id),'[]') from public.business_members s where s.business_id=b.id and s.role='staff' and s.enabled) else '[]'::jsonb end,
  'venues',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,'slug',v.slug,'city',v.city,'kind',v.kind,
     'configuration',bookey_ops.configuration(v.id),'rules',v.rules,'published',v.is_published,'approval',v.approval_mode,'slot',v.slot_minutes,'min',v.min_booking_slots,'max',v.max_booking_slots,
     'buffer',v.buffer_minutes,'canSchedule',bookey_private.owns(b.id) or bookey_private.assigned(b.id,v.id,true),
     'resources',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'kind',r.kind,'listed',r.is_listed,'sportId',r.sport_id,
       'capacity',r.capacity,'hours',coalesce((select jsonb_agg(jsonb_build_object('day',h.iso_weekday,'opens',h.opens_at,'closes',h.closes_at,'sourceDay',h.source_day)
        order by h.iso_weekday,h.opens_at) from public.opening_hours h where h.resource_id=r.id),'[]'),
       'prices',coalesce((select jsonb_agg(jsonb_build_object('category',p.category,'hourly',p.hourly_minor,'basis',p.basis,'start',p.valid_from,'end',p.valid_until,
        'startDate',(p.valid_from at time zone 'Asia/Colombo')::date,'throughDate',(p.valid_until at time zone 'Asia/Colombo')::date-1,
        'from',p.local_from,'until',p.local_until,'holiday',p.holiday_date) order by p.category,p.valid_from,p.id)
        from public.price_rules p where p.resource_id=r.id and p.is_published),'[]')) order by r.name)
        from public.resources r where r.venue_id=v.id),'[]')) order by v.name)
    from public.venues v where v.business_id=b.id and (m.role='owner' or bookey_private.assigned(b.id,v.id))),'[]')) order by b.name),'[]')
 from public.business_members m join public.businesses b on b.id=m.business_id
 where m.user_id=(select auth.uid()) and bookey_ops.member_ok(b.id,m.user_id) and bookey_ops.credential_ok(m.user_id)
$$;

create function public.bookey_resource_profile(rid uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select public.bookey_venue_profile(r.venue_id) from public.resources r where r.id=rid and bookey_private.public_resource(r.id)
$$;
revoke all on function public.bookey_resource_profile(uuid) from public,anon,authenticated;
grant execute on function public.bookey_resource_profile(uuid) to anon,authenticated,bookey_gateway;

create or replace function public.bookey_venue_profile(vid uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',v.id,'name',v.name,'city',v.city,'description',v.description,'address',v.address,'area',v.area,
 'latitude',v.latitude,'longitude',v.longitude,'facilities',v.facilities,'rules',v.rules,'cancellationDisclosure',v.cancellation_disclosure,
 'profileComplete',length(trim(v.description))>0 and length(trim(v.address))>0,'demo',v.is_demo and (select b.is_demo from public.businesses b where b.id=v.business_id),
 'deposit',jsonb_build_object('kind',v.deposit_kind,'value',v.deposit_value,'onlineCollection',false),
 'gallery',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'alt',a.alt,'cover',a.cover) order by a.cover desc,a.position,a.id)
  from bookey_private.gallery_assets a where a.venue_id=v.id and a.enabled),'[]'))
 from public.venues v where v.id=vid and bookey_private.public_venue(v.id)
$$;
