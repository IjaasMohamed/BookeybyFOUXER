-- No direct browser grants. An Auth deletion cannot release a claimed booking.
create schema bookey_customer;
revoke all on schema bookey_customer from public,anon,authenticated;
grant usage on schema bookey_customer to bookey_portal;
create table bookey_customer.profiles(
 actor uuid primary key, enabled boolean not null default true,
 display_name text not null default '' check(length(display_name)<=70),
 phone text check(phone ~ '^[+]94[0-9]{9}$'),
 language text not null default 'en' check(language in ('en','si','ta')),
 updates boolean not null default false
);
create table bookey_customer.sessions(
 sid uuid primary key, actor uuid not null references bookey_customer.profiles,
 revoked boolean not null default false
);
create index customer_session_actor on bookey_customer.sessions(actor);
create table bookey_customer.favourites(
 actor uuid references bookey_customer.profiles,venue uuid,primary key(actor,venue)
);
-- The append-only ownership event is also the idempotency receipt.
create table bookey_customer.claims(
 booking uuid primary key, actor uuid not null references bookey_customer.profiles,
 operation uuid not null unique, recorded_at timestamptz not null default clock_timestamp(),
 event text not null default 'booking claimed' check(event='booking claimed')
);
create index customer_history on bookey_customer.claims(actor,booking);
create trigger immutable_claim before update or delete on bookey_customer.claims
 for each row execute function bookey_private.immutable_payment();
alter table bookey_customer.profiles enable row level security;
alter table bookey_customer.sessions enable row level security;
alter table bookey_customer.favourites enable row level security;
alter table bookey_customer.claims enable row level security;
revoke all on all tables in schema bookey_customer from public,anon,authenticated,bookey_gateway,bookey_portal,bookey_writer;

-- Snapshot before a later move changes the base. Do not invent historical quotes.
create table bookey_customer.original_quotes(booking uuid primary key,quote jsonb not null);
alter table bookey_customer.original_quotes enable row level security;
revoke all on bookey_customer.original_quotes from public,anon,authenticated,bookey_gateway,bookey_portal,bookey_writer;
create trigger immutable_quote before update or delete on bookey_customer.original_quotes
 for each row execute function bookey_private.immutable_payment();
create function bookey_customer.capture_quote() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.manage_hash is null and new.manage_hash is not null then
  insert into bookey_customer.original_quotes values(new.id,bookey_private.receipt(new)->'quote');
 end if;
 return new;
end $$;
create trigger customer_quote after update of manage_hash on bookey_private.reservations
 for each row execute function bookey_customer.capture_quote();

create function bookey_customer.eligible(uid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from auth.users where id=uid and email_confirmed_at is not null)
 and not exists(select from public.business_members where user_id=uid)
 and not exists(select from public.platform_admins where user_id=uid)
 and not exists(select from bookey_ops.platform_roles where user_id=uid)
 and not exists(select from bookey_ops.accounts where user_id=uid)
 and not exists(select from bookey_ops.staff_accounts where user_id=uid)
$$;

-- A profile row serializes all account operations with blocking and sign-out.
-- Never recreate a revoked session from an access token.
create function bookey_customer.request(d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); jwt jsonb:=nullif(current_setting('request.jwt.claims',true),'')::jsonb;
 session_key uuid:=(jwt->>'session_id')::uuid;
 cmd text:=d->>'action'; bid uuid:=(d->>'id')::uuid; op uuid:=(d->>'operation')::uuid;
 p bookey_customer.profiles; r bookey_private.reservations; c bookey_customer.claims;
 result jsonb; moment timestamptz; start_time timestamptz; vid uuid:=(d->>'venue')::uuid;
begin
 if session_key is null or not bookey_private.assured() or not bookey_customer.eligible(uid)
 then raise exception using errcode='BK403'; end if;
 -- A provider may have consumed the signup code before its response reached Bookey.
 -- Recovery can initialize an eligible profile, but never admits a session.
 if cmd in ('enter','recover') then
  insert into bookey_customer.profiles(actor) values(uid) on conflict do nothing;
 end if;
 select * into p from bookey_customer.profiles where actor=uid for update;
 if not found or not p.enabled then raise exception using errcode='BK403'; end if;
 select created_at into start_time from auth.sessions where id=session_key and user_id=uid for share;
 if not found or not bookey_private.assured() or not bookey_customer.eligible(uid)
  or (jwt->>'exp')::numeric<=extract(epoch from clock_timestamp()) then raise exception using errcode='BK403'; end if;
 if cmd='enter' then
  insert into bookey_customer.sessions(sid,actor) values(session_key,uid) on conflict do nothing;
 end if;
 if cmd='recover' then
  update bookey_customer.sessions set revoked=true where actor=uid;
  return '{}'::jsonb;
 end if;
 if not exists(select from bookey_customer.sessions where actor=uid and sid=session_key and not revoked)
 then raise exception using errcode='BK403'; end if;
 if cmd in ('logout','logoutAll') then
  update bookey_customer.sessions set revoked=true where actor=uid and (sid=session_key or cmd='logoutAll');
  return '{}'::jsonb;
 end if;
 if cmd='profile' then
  update bookey_customer.profiles set display_name=trim(d->>'name'),language=d->>'language',
   phone=nullif(d->>'phone',''),updates=(d->>'updates')::boolean where actor=uid returning * into p;
 end if;
 if cmd in ('enter','session','profile') then
  return jsonb_build_object('name',p.display_name,'phone',p.phone,'phoneVerified',false,
   'language',p.language,'updates',p.updates,'started',start_time,'expires',to_timestamp((jwt->>'exp')::double precision));
 end if;
 if cmd='save' then
  if not bookey_private.public_venue(vid) or not exists(select from public.resources u
    where u.venue_id=vid and bookey_private.public_resource(u.id)) then raise exception using errcode='BK404'; end if;
  insert into bookey_customer.favourites values(uid,vid) on conflict do nothing;
 elsif cmd='remove' then
  delete from bookey_customer.favourites where actor=uid and venue=vid;
 end if;
 if cmd in ('save','remove','favourites') then
  return (select coalesce(jsonb_agg(jsonb_build_object('venue',f.venue,'name',v.name,'city',v.city,
   'resource',unit.id,'demo',v.is_demo) order by f.venue),'[]')
   from bookey_customer.favourites f
   left join lateral (select u.id from public.resources u where u.venue_id=f.venue
     and bookey_private.public_venue(f.venue) and bookey_private.public_resource(u.id) order by u.id limit 1) unit on true
   left join public.venues v on v.id=f.venue and unit.id is not null where f.actor=uid);
 end if;
 if cmd='history' then
  moment:=bookey_private.booking_now();
  if (d->>'page')::integer not between 0 and 10000 or d->>'filter' not in ('upcoming','past','cancelled') then
   raise exception using errcode='BK400'; end if;
  return (select coalesce(jsonb_agg(item),'[]') from (
   select jsonb_build_object('id',b.id,'start',lower(b.span),'state',b.state,'desk',b.desk_status,
    'name',v.name,'unit',u.name,'demo',b.is_demo,'resource',case when bookey_private.public_resource(u.id)
      and bookey_private.public_venue(v.id) then u.id end) item
   from bookey_customer.claims a join bookey_private.reservations b on b.id=a.booking
    join public.venues v on v.id=b.venue_id join public.resources u on u.id=b.resource_id
   where a.actor=uid and case when b.state='cancelled' then 'cancelled'
    when b.desk_status in ('completed','no_show') or upper(b.span)<=moment then 'past' else 'upcoming' end=d->>'filter'
   order by case when d->>'filter'='upcoming' then lower(b.span) end,lower(b.span) desc,b.id
   limit 6 offset 5*(d->>'page')::integer) page_rows);
 end if;
 if cmd in ('claim','confirmSave') then
  if op is null then raise exception using errcode='BK400'; end if;
  -- Reuse the private ticket lookup. No contact, reference or owner hint can replace the digest.
  perform bookey_private.read_ticket(bid,d->>'digest');
  if cmd='confirmSave' then
   perform bookey_private.manage_booking(bid,d->>'digest',op,'confirm',null,null,null,null);
  end if;
  select * into r from bookey_private.reservations where id=bid and manage_hash=d->>'digest' for update;
  if not found or r.state not in ('confirmed','cancelled') or (r.customer_id is not null and r.customer_id<>uid)
   or not bookey_private.assured() or not bookey_customer.eligible(uid)
   or (jwt->>'exp')::numeric<=extract(epoch from clock_timestamp()) then raise exception using errcode='BK403'; end if;
  insert into bookey_customer.claims(booking,actor,operation) values(bid,uid,op) on conflict do nothing;
  select * into c from bookey_customer.claims where booking=bid and actor=uid;
  if not found then raise exception using errcode='BK403'; end if;
  if cmd='confirmSave' then return bookey_private.read_ticket(bid,r.manage_hash); end if;
  return jsonb_build_object('saved',true,'recorded',c.recorded_at);
 end if;
 select b.* into r from bookey_private.reservations b join bookey_customer.claims a on b.id=a.booking
  where a.actor=uid and b.id=bid;
 if not found then raise exception using errcode='BK404'; end if;
 if cmd='ticket' then
  result:=bookey_private.read_ticket(bid,r.manage_hash);
  return result||jsonb_build_object('original',(select q.quote from bookey_customer.original_quotes q where q.booking=bid),'entries',(
   select coalesce(jsonb_agg(jsonb_build_object('kind',e.kind,'amount',e.amount_minor,'at',e.recorded_at)
    order by e.recorded_at,e.id),'[]') from bookey_private.payment_entries e where e.booking_id=bid));
 elsif cmd='moveOptions' then return bookey_private.move_options(bid,r.manage_hash,(d->>'date')::date);
 elsif cmd='moveQuote' then return bookey_private.move_quote(bid,r.manage_hash,(d->>'resource')::uuid,(d->>'start')::timestamptz);
 elsif cmd in ('move','cancel') and op is not null then
  perform bookey_private.manage_booking(bid,r.manage_hash,op,cmd,(d->>'resource')::uuid,(d->>'start')::timestamptz,null,d->>'quoteRevision');
  return bookey_customer.request(jsonb_build_object('action','ticket','id',bid));
 end if;
 raise exception using errcode='BK400';
end $$;
revoke all on all functions in schema bookey_customer from public,anon,authenticated,bookey_gateway,bookey_writer,bookey_portal;
grant execute on function bookey_customer.request(jsonb) to bookey_portal;

-- The existing bearer hold must pass the same current-session gate.
revoke execute on function bookey_private.customer_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer,integer,jsonb,integer) from bookey_gateway;
create function bookey_private.session_hold(k uuid,token text,phone text,ip text,customer uuid,unit uuid,starts timestamptz,
 slots integer,players integer,selections jsonb,requested_duration integer,claims jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 perform set_config('request.jwt.claim.sub',customer::text,true),set_config('request.jwt.claims',claims::text,true);
 perform bookey_customer.request('{"action":"session"}');
 return bookey_private.customer_hold(k,token,phone,ip,customer,unit,starts,slots,players,selections,requested_duration);
end $$;
revoke all on function bookey_private.session_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer,integer,jsonb,integer,jsonb) from public,anon,authenticated;
grant execute on function bookey_private.session_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer,integer,jsonb,integer,jsonb) to bookey_gateway;

create function bookey_customer.attach_registered() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into bookey_customer.claims(booking,actor,operation)
 select new.id,p.actor,gen_random_uuid() from bookey_customer.profiles p where p.actor=new.customer_id
 on conflict(booking) do nothing;
 return null;
end $$;
revoke all on function bookey_customer.attach_registered() from public,anon,authenticated;
create trigger attach_registered after update of state on bookey_private.reservations
 for each row when (new.state='confirmed' and new.customer_id is not null and old.state='held')
 execute function bookey_customer.attach_registered();

-- Preserve pre-account history for legacy subjects. Enrolled customers need a current session.
create function bookey_private.customer_history_allowed() returns boolean
language sql stable security definer set search_path='' as $$
 select not exists(select from bookey_customer.profiles where actor=auth.uid())
 or (bookey_private.assured() and bookey_customer.eligible(auth.uid()) and exists(
  select from bookey_customer.sessions s join bookey_customer.profiles p using(actor)
  where p.actor=auth.uid() and p.enabled and not s.revoked
  and s.sid::text=nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id'))
$$;
revoke all on function bookey_private.customer_history_allowed() from public,anon;
grant execute on function bookey_private.customer_history_allowed() to authenticated;
alter policy scoped_history on bookey_private.reservations using(
 (select bookey_private.is_admin()) or (customer_id=(select auth.uid()) and (select bookey_private.customer_history_allowed())) or
 (bookey_private.active_business(business_id) and bookey_private.staff_or_manager(business_id,venue_id))
);
