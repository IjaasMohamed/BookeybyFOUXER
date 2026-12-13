-- The same finalization and audit run on a normal change and after lost confirmation.
create function bookey_private.record_change(new_epoch uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  update bookey_ops.staff_accounts set phase='ready',epoch=new_epoch,expires_at=null,valid_since=clock_timestamp() where user_id=auth.uid();
  if found then
    insert into bookey_ops.audit(business_id,actor,event,reason) select business_id,user_id,'staff password changed '||user_id||' request '||operation,'First sign-in'
      from bookey_ops.staff_accounts where user_id=auth.uid();
    return;
  end if;
  update bookey_ops.accounts set phase='ready',epoch=new_epoch,expires_at=null where user_id=(select auth.uid());
  insert into bookey_ops.audit(business_id,actor,event) select business_id,user_id,'password changed'
    from bookey_ops.accounts where user_id=(select auth.uid());
end $$;
revoke all on function bookey_private.record_change(uuid) from public,anon,authenticated,bookey_portal;

create or replace function bookey_ops.finish_change(new_epoch uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform bookey_ops.change_target();
 perform bookey_private.record_change(new_epoch);
end $$;

-- Only the provider-admin password write sets this pair. Match both the
-- authenticated new epoch and this actor's still-issued, locked predecessor.
create function bookey_ops.recover_change() returns text
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); meta jsonb; prior uuid; bid uuid;
 claims jsonb:=nullif(current_setting('request.jwt.claims',true),'')::jsonb;
begin
 if bookey_ops.session_state()<>'denied' or claims->>'session_id' is null then
  return bookey_ops.session_state();
 end if;
 select epoch,business_id into prior,bid from bookey_ops.accounts
  where user_id=uid and phase='issued' and expires_at>statement_timestamp() for update;
 if not found then
  select epoch,business_id into prior,bid from bookey_ops.staff_accounts
   where user_id=uid and phase='issued' and expires_at>statement_timestamp() for update;
 end if;
 if found and bookey_ops.member_ok(bid,uid) then
  select raw_app_meta_data into meta from auth.users where id=uid;
  if meta->>'bookey_changed_from'=prior::text and meta->>'bookey_epoch'<>prior::text
   and meta->>'bookey_epoch'=claims #>> '{app_metadata,bookey_epoch}'
   and bookey_private.assured() then
   perform bookey_private.record_change((meta->>'bookey_epoch')::uuid);
  end if;
 end if;
 return bookey_ops.session_state();
end $$;
revoke all on function bookey_ops.recover_change() from public,anon,authenticated;
grant execute on function bookey_ops.recover_change() to bookey_portal;

-- A cached Realtime join must never become a publication target again, even
-- when removal restores password-only sign-in. Pending setup changes nothing.
create function bookey_private.retire_assurance_topic() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if coalesce(old.status='verified',false) <> coalesce(new.status='verified',false) then
  update public.business_members set broadcast_key=gen_random_uuid()
   where user_id=coalesce(new.user_id,old.user_id);
 end if;
 return null;
end $$;
revoke all on function bookey_private.retire_assurance_topic() from public,anon,authenticated,bookey_portal;
create trigger retire_assurance_topic after insert or update of status or delete on auth.mfa_factors
 for each row execute function bookey_private.retire_assurance_topic();
