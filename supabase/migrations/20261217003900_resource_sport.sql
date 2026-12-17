-- Keep the existing public visibility checks and grants. Read the same catalogue as search.
create or replace function public.bookey_resource_profile(rid uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select public.bookey_venue_profile(r.venue_id)
   || jsonb_build_object('sportId',s.id,'sportLabel',s.label)
 from public.resources r left join bookey_catalog.sports s on s.id=r.sport_id
 where r.id=rid and bookey_private.public_resource(r.id)
$$;
