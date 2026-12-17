-- One stable public route per venue. A hidden or DEMO sibling cannot borrow another unit's visibility.
create function bookey_private.index_units(requested uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(x.canonical order by x.canonical),'[]'::jsonb) from (
   select min(r.id::text) canonical
   from public.resources r join public.venues v on v.id=r.venue_id
   join public.businesses b on b.id=v.business_id
   where not (r.is_demo or v.is_demo or b.is_demo)
     and bookey_private.public_resource(r.id)
     and (requested is null or v.id=(select venue_id from public.resources where id=requested))
   group by v.id having requested is null or bool_or(r.id=requested)
 ) x
$$;
revoke all on function bookey_private.index_units(uuid) from public,anon,authenticated,bookey_portal;
grant execute on function bookey_private.index_units(uuid) to bookey_gateway;
