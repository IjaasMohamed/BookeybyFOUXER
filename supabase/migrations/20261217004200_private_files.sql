-- Files exist only in the authorized response. No file URL or reusable storage key.
create table bookey_privacy.requests(
 id uuid primary key default gen_random_uuid(), actor uuid not null, sid uuid not null,
 purpose text not null check(purpose in ('export','deletion')),revision int not null,
 created timestamptz not null default clock_timestamp(), expires timestamptz not null,
 state text not null check(state in ('confirm','ready','issued','pending','blocked','failed','completed','revoked')),
 reason text, assigned uuid, completed timestamptz, retained_until timestamptz
);
create index privacy_actor on bookey_privacy.requests(actor,created desc);
create unique index single_deletion on bookey_privacy.requests(actor) where purpose='deletion' and state in ('pending','blocked','failed','completed');
create table bookey_privacy.history(
 seq bigint generated always as identity primary key,request uuid not null,by_actor uuid,
 event text not null,reason text,recorded timestamptz not null default clock_timestamp()
);
create trigger immutable before update or delete on bookey_privacy.history
 for each row execute function bookey_private.immutable_payment();
create function bookey_privacy.audit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into bookey_privacy.history(request,by_actor,event,reason)
 values(new.id,auth.uid(),case when new.assigned is distinct from old.assigned then 'assigned' else new.state end,new.reason);
 return new;
end $$;
create trigger audit after insert or update on bookey_privacy.requests for each row execute function bookey_privacy.audit();

create function bookey_privacy.file_data(uid uuid,bid uuid) returns jsonb language sql set search_path='' as $$
 select jsonb_build_object('format',1,'limitPerCategory',100,'bookings',coalesce((select jsonb_agg(x) from (
  select r.id,lower(span) as starts,upper(span) as ends,r.state,r.desk_status,bookey_private.payment_summary(r) as payment,
   (select version from bookey_privacy.agreements where booking=r.id) as terms_version
  from bookey_private.reservations r where r.id=bid or exists(select from bookey_customer.claims where actor=uid and booking=r.id)
  order by lower(span) desc,r.id limit 100)x),'[]'))
 ||case when uid is null then '{}'::jsonb else jsonb_build_object(
  'profile',(select jsonb_build_object('name',display_name,'phone',phone,'language',language,'revision',revision)
    from bookey_customer.profiles where actor=uid),
  'reviews',coalesce((select jsonb_agg(x) from (select booking,body,scores,status from bookey_community.latest
    where actor=uid order by at_time desc limit 100)x),'[]'),
  'notifications',coalesce((select jsonb_agg(x) from (select kind,happened,read_at from bookey_mail.jobs j
   join bookey_mail.events e on e.seq=j.event where recipient=uid and audience='customer' and channel='inbox'
    and j.state='available' and not superseded order by e.seq desc limit 100)x),'[]'),
  'choices',coalesce((select jsonb_agg(x) from (select purpose,version,agreed,recorded from bookey_privacy.choices
    where actor=uid order by seq desc limit 100)x),'[]')) end
$$;
create function bookey_ops.customer_privacy(d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); sid_value uuid:=(current_setting('request.jwt.claims')::jsonb->>'session_id')::uuid;
 cmd text:=d->>'cmd'; purpose_value text:=d->>'purpose'; item bookey_privacy.requests; profile jsonb; moment timestamptz;
begin
 profile:=bookey_customer.request('{"action":"session"}');
 moment:=clock_timestamp();
 if cmd='status' then
  return coalesce((select jsonb_agg(x) from (select id,purpose,created,expires,completed,reason,
   case when state in ('confirm','ready') and expires<=moment then 'expired'
   when state in ('confirm','ready') and (sid<>sid_value or revision<>(profile->>'revision')::int) then 'unavailable'
   else state end as state from bookey_privacy.requests where actor=uid order by created desc limit 10)x),'[]');
 end if;
 if cmd='start' then
  if (profile->>'started')::timestamptz<=moment-interval '5 minutes' then raise exception using errcode='BK401'; end if;
  if purpose_value='deletion' then
   select * into item from bookey_privacy.requests where actor=uid and purpose='deletion' and state in ('pending','blocked','failed');
   if found then return jsonb_build_object('id',item.id,'state',item.state); end if;
  end if;
  if (select count(*) from bookey_privacy.requests where actor=uid and created>moment-interval '10 minutes')>=6
   then raise exception using errcode='BK429'; end if;
  insert into bookey_privacy.requests(actor,sid,purpose,revision,expires,state)
   values(uid,sid_value,purpose_value,(profile->>'revision')::int,least(moment+interval '2 minutes',(profile->>'started')::timestamptz+interval '5 minutes'),'confirm')
   returning * into item;
 else
  select * into item from bookey_privacy.requests where actor=uid and sid=sid_value and id=(d->>'id')::uuid
   and revision=(profile->>'revision')::int and expires>moment for update;
  if not found then raise exception using errcode='BK403'; end if;
  if cmd='download' and item.state='ready' and item.purpose='export' then
   update bookey_privacy.requests set state='issued',completed=moment where id=item.id;
   return bookey_privacy.file_data(uid,null);
  elsif cmd='confirm' and item.state='confirm' and item.purpose=purpose_value then
   if item.purpose='deletion' then
    update bookey_privacy.requests set state='revoked' where actor=uid and purpose='deletion' and state='confirm' and id<>item.id;
   end if;
   update bookey_privacy.requests set state=case when purpose='export' then 'ready' else 'pending' end
    where id=item.id returning * into item;
  else raise exception using errcode='BK409';
  end if;
 end if;
 return jsonb_build_object('id',item.id,'state',item.state,'expires',item.expires);
end $$;
revoke all on function bookey_ops.customer_privacy(jsonb) from public,anon,authenticated;
grant execute on function bookey_ops.customer_privacy(jsonb) to bookey_portal;

-- Keep the verified email digest separate from the short-lived verification challenge.
create table bookey_privacy.guest_contacts(booking uuid primary key,email_hash text not null);
create function bookey_privacy.bind_guest() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into bookey_privacy.guest_contacts select new.id,email_hash from bookey_private.guest_challenges
 where hold_key=new.create_key and phone_hash=new.phone_hash on conflict do nothing;
 return new;
end $$;
create trigger guest_contact after update of create_key on bookey_private.reservations
 for each row when(new.customer_id is null and new.create_key is not null) execute function bookey_privacy.bind_guest();
create function bookey_private.guest_file(bid uuid,digest text,cid uuid,sess text,proof text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare challenge bookey_private.guest_challenges; r bookey_private.reservations;
begin
 select * into r from bookey_private.reservations where id=bid and manage_hash=digest and customer_id is null
  and state in ('confirmed','cancelled') for update;
 if not found or exists(select from bookey_customer.claims where booking=bid) then return null; end if;
 select * into challenge from bookey_private.guest_challenges where id=cid and session_hash=sess and phone_hash=r.phone_hash
  and hold_key is null and email_hash=(select email_hash from bookey_privacy.guest_contacts where booking=bid)
  and issued_at>bookey_private.booking_now()-interval '5 minutes' and attempts<5 for update;
 if not found then return null; end if;
 if challenge.code_hash is distinct from proof then
  update bookey_private.guest_challenges set attempts=attempts+1 where id=cid;
  return null;
 end if;
 delete from bookey_private.guest_challenges where id=cid;
 insert into bookey_privacy.history(request,event) values(bid,'guest issued');
 return bookey_privacy.file_data(null,bid);
end $$;
revoke all on function bookey_private.guest_file(uuid,text,uuid,text,text) from public,anon,authenticated;
grant execute on function bookey_private.guest_file(uuid,text,uuid,text,text) to bookey_gateway;
alter table bookey_privacy.guest_contacts enable row level security;
alter table bookey_privacy.requests enable row level security;
alter table bookey_privacy.history enable row level security;
revoke all on all functions in schema bookey_privacy from public,anon,authenticated;
