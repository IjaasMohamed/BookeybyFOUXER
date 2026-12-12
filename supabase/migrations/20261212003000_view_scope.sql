-- The target and exit correlation must survive a failed calendar read.
create function bookey_ops.view_scope() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('entry',v.operation,'name',b.name)
 from bookey_ops.platform_views v
 join public.businesses b on b.id=v.business_id
 where v.actor=(select auth.uid())
$$;
revoke all on function bookey_ops.view_scope() from public,anon,authenticated,bookey_gateway;
grant execute on function bookey_ops.view_scope() to bookey_portal;
