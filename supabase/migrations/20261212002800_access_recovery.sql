-- A cached private-channel authorization cannot be withdrawn by changing RLS.
-- Retire the publisher's destination for each revoked grant instead.
alter table public.business_members add column broadcast_key uuid not null default gen_random_uuid();
alter table public.staff_venues add column assignment_key uuid not null default gen_random_uuid();

create function bookey_private.rotate_member_topic() returns trigger
language plpgsql set search_path='' as $$
begin
 if (old.enabled,old.lifecycle_blocked,old.role) is distinct from (new.enabled,new.lifecycle_blocked,new.role) then
  new.broadcast_key:=gen_random_uuid();
 end if;
 return new;
end $$;
create trigger rotate_member_topic before update of enabled,lifecycle_blocked,role on public.business_members
 for each row execute function bookey_private.rotate_member_topic();

create function bookey_private.rotate_issued_topic() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update public.business_members set broadcast_key=gen_random_uuid()
  where business_id=new.business_id and user_id=new.user_id;
 return null;
end $$;
create trigger rotate_staff_topic after update of epoch on bookey_ops.staff_accounts
 for each row execute function bookey_private.rotate_issued_topic();
create trigger rotate_owner_topic after update of epoch on bookey_ops.accounts
 for each row execute function bookey_private.rotate_issued_topic();

-- Keep a retained assignment live. A removed and later restored grant gets a new key.
create or replace function bookey_private.assign_staff(bid uuid,uid uuid,items jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform bookey_private.validate_assignments(bid,items);
 delete from public.staff_venues where business_id=bid and user_id=uid and
  venue_id not in (select (x->>'venue')::uuid from jsonb_array_elements(items) x);
 insert into public.staff_venues(business_id,user_id,venue_id,can_schedule,is_manager,is_demo)
 select bid,uid,v.id,x->>'role'<>'restricted',x->>'role'='manager',v.is_demo
 from jsonb_array_elements(items) x join public.venues v on v.id=(x->>'venue')::uuid and v.business_id=bid
 on conflict(venue_id,user_id) do update set can_schedule=excluded.can_schedule,is_manager=excluded.is_manager;
end $$;

create function bookey_private.inventory_topics(vid uuid) returns table(recipient uuid,topic text)
language sql stable security definer set search_path='' as $$
 select m.user_id,'bookey:venue:'||v.id||':'||m.broadcast_key||coalesce(':'||s.assignment_key,'')
 from public.venues v join public.business_members m using(business_id)
 left join public.staff_venues s on s.business_id=m.business_id and s.user_id=m.user_id and s.venue_id=v.id
 left join bookey_ops.accounts a on a.user_id=m.user_id
 left join bookey_ops.staff_accounts x on x.user_id=m.user_id
 where v.id=vid and bookey_private.active_business(v.business_id) and m.enabled and not m.lifecycle_blocked
  and (m.role='owner' or s.venue_id is not null) and coalesce(a.phase,x.phase,'ready')='ready'
$$;

create function bookey_private.current_topic(vid uuid) returns text
language sql stable security definer set search_path='' as $$
 select topic from bookey_private.inventory_topics(vid) where recipient=(select auth.uid())
  and bookey_ops.credential_ok((select auth.uid()))
$$;
create or replace function bookey_private.can_receive(topic text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from public.venues v cross join lateral bookey_private.inventory_topics(v.id) t
   where v.id::text=split_part($1,':',3) and t.topic=$1
   and (bookey_private.is_admin() or (t.recipient=(select auth.uid()) and bookey_ops.credential_ok((select auth.uid())))))
$$;

create function bookey_private.publish_inventory(vid uuid,rid uuid) returns void
language plpgsql security definer set search_path='' as $$
declare destination text;
begin
 if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null then return; end if;
 for destination in select topic from bookey_private.inventory_topics(vid) loop
  perform realtime.send(jsonb_build_object('resource',rid),'occupancy',destination,true);
 end loop;
end $$;
create or replace function bookey_private.notify_inventory() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform bookey_private.publish_inventory(new.venue_id,new.resource_id);
 if tg_op='UPDATE' and old.resource_id<>new.resource_id then
  perform bookey_private.publish_inventory(old.venue_id,old.resource_id);
 end if;
 return null;
end $$;
revoke all on function bookey_private.publish_inventory(uuid,uuid),bookey_private.inventory_topics(uuid),
 bookey_private.current_topic(uuid),bookey_private.rotate_member_topic(),bookey_private.rotate_issued_topic()
 from public,anon,authenticated,bookey_portal;
grant execute on function bookey_private.current_topic(uuid) to authenticated;

-- A permanent Auth conflict retires only the unissued reservation. No provider
-- account is changed. Keep the original request for audit and safe replay.
alter table bookey_ops.staff_requests add column conflict boolean not null default false;
create function bookey_ops.reject_invitation(bid uuid,op uuid) returns void
language plpgsql security definer set search_path='' as $$
declare target_account jsonb:=bookey_ops.staff_target(bid,op);
begin
 if target_account is null or (target_account->>'exists')::boolean then raise exception using errcode='BK409';end if;
 update bookey_ops.staff_requests set conflict=true,completed_at=clock_timestamp()
  where operation=op and command->>'kind'='invite' and completed_at is null;
 if not found then raise exception using errcode='BK409';end if;
 delete from bookey_ops.staff_accounts where operation=op and phase='pending';
 insert into bookey_ops.audit(business_id,actor,event,reason)
 values(bid,auth.uid(),'staff invitation withdrawn '||(target_account->>'user')||' request '||op,'Invitation unavailable');
end $$;
create function bookey_ops.invitation_conflict(bid uuid,op uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from bookey_ops.staff_requests where business_id=bid and operation=op
  and actor=(select auth.uid()) and conflict)
$$;
revoke all on function bookey_ops.reject_invitation(uuid,uuid),bookey_ops.invitation_conflict(uuid,uuid)
 from public,anon,authenticated;
grant execute on function bookey_ops.reject_invitation(uuid,uuid),bookey_ops.invitation_conflict(uuid,uuid)
 to bookey_portal;
