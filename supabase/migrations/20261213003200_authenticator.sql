-- Session claims come from the validated access token. Recheck the current Auth
-- session and factor in the same snapshot as each protected SQL operation.
create function bookey_private.assured() returns boolean
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); c jsonb:=nullif(current_setting('request.jwt.claims',true),'')::jsonb;
 enrolled boolean; s record;
begin
 if uid is null then return false; end if;
 select exists(select from auth.mfa_factors f where f.user_id=uid and f.status='verified') into enrolled;
 if c ? 'exp' and (c->>'exp')::numeric<=extract(epoch from statement_timestamp()) then return false; end if;
 if c->>'session_id' is null then return not enrolled and c->>'aal' is null; end if;
 select aal,factor_id into s from auth.sessions
 where id=(c->>'session_id')::uuid and user_id=uid and (not_after is null or not_after>statement_timestamp());
 if not found or c->>'sub' is distinct from uid::text or c->>'exp' is null then return false; end if;
 if not enrolled then return coalesce(c->>'aal'='aal1',false); end if;
 return coalesce(c->>'aal'='aal2' and s.aal='aal2' and exists(
  select from auth.mfa_factors f where f.id=s.factor_id and f.user_id=uid and f.status='verified' and f.factor_type='totp'),false);
end $$;
revoke all on function bookey_private.assured() from public,anon,authenticated;
grant execute on function bookey_private.assured() to authenticated;

alter function bookey_ops.session_state() rename to role_state;
revoke all on function bookey_ops.role_state() from public,anon,authenticated,bookey_portal;
create function bookey_ops.session_state() returns text
language sql stable security definer set search_path='' as $$
 select case when bookey_private.assured() then bookey_ops.role_state() else 'challenge' end
$$;
revoke all on function bookey_ops.session_state() from public,anon,authenticated;
grant execute on function bookey_ops.session_state() to bookey_portal;

-- Preserve existing function identities, grants and role predicates.
do $guards$
declare p record; src text;
begin
 for p in select * from (values
  ('bookey_private.is_admin()', 'select exists(', 'select bookey_private.assured() and exists('),
  ('bookey_private.has_platform_role(text)', 'select exists(', 'select bookey_private.assured() and exists('),
  ('bookey_ops.credential_ok(uuid)', 'select not exists(select from bookey_ops.platform_views',
    'select bookey_private.assured() and not exists(select from bookey_ops.platform_views'),
  ('bookey_ops.view_scope()', 'where v.actor=', 'where bookey_private.assured() and v.actor='),
  ('bookey_ops.business_view(date)', 'where pv.actor=', 'where bookey_private.assured() and pv.actor='),
  ('bookey_ops.exit_view(uuid,uuid)', 'where actor=auth.uid()', 'where bookey_private.assured() and actor=auth.uid()'),
  -- Previously joined channels must not continue receiving publications after enrollment.
  ('bookey_private.inventory_topics(uuid)', '||m.broadcast_key||',
    '||m.broadcast_key||coalesce((select '':''||md5(string_agg(f.id::text,'','' order by f.id))
       from auth.mfa_factors f where f.user_id=m.user_id and f.status=''verified''),'''')||')
 ) as changes(sig,before_text,after_text) loop
  src:=pg_get_functiondef(p.sig::regprocedure);
  if array_length(string_to_array(src,p.before_text),1)<>2 then raise exception 'Unexpected predecessor %',p.sig; end if;
  execute replace(src,p.before_text,p.after_text);
 end loop;
end $guards$;

alter policy member_businesses on public.businesses using (bookey_private.assured() and
 (bookey_private.manages(id) or exists(select from public.business_members m where m.business_id=id and m.user_id=(select auth.uid()))));
create policy member_assurance on public.business_members as restrictive for select to authenticated using ((select bookey_private.assured()));
create policy assignment_assurance on public.staff_venues as restrictive for select to authenticated using ((select bookey_private.assured()));
