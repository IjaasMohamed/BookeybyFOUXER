-- All reads are projections. No customer directory, moderation notes or booking proofs in public data.
create schema bookey_community;
revoke all on schema bookey_community from public,anon,authenticated;
create table bookey_community.operations(
 op uuid primary key, actor uuid not null, payload jsonb not null, at_time timestamptz not null default clock_timestamp()
);
create table bookey_community.reviews(
 booking uuid primary key references bookey_customer.claims(booking), id uuid unique not null default gen_random_uuid()
);
-- Each edit, reply, withdrawal and decision is a new immutable snapshot.
create table bookey_community.versions(
 review uuid references bookey_community.reviews(id), revision integer check(revision>0),
 primary key(review,revision), op uuid unique not null references bookey_community.operations,
 status text not null check(status in ('pending','approved','rejected','hidden','withdrawn')),
 scores integer[] not null check(cardinality(scores)=5 and 1<=all(scores) and 5>=all(scores) and array_position(scores,null) is null),
 body text not null check(length(trim(body)) between 1 and 600), reply text check(length(trim(reply)) between 1 and 400)
);
create table bookey_community.corrections(
 booking uuid primary key references bookey_customer.claims(booking),
 op uuid not null unique references bookey_community.operations,
 cause text not null check(cause in ('cancelled','no_show','invalid_completion'))
);
-- A disposable fixture sets this flag directly. No runtime role can opt a database into a real programme.
create table bookey_community.sandbox(enabled boolean primary key check(enabled));
create table bookey_community.policies(
 revision integer primary key, op uuid unique not null references bookey_community.operations,
 enabled boolean not null, award integer not null check(award between 1 and 10000),
 levels integer[] not null check(cardinality(levels)=5 and array_position(levels,null) is null
  and levels[1]=0 and levels[2]>0 and levels[3]>levels[2] and levels[4]>levels[3] and levels[5]>levels[4]),
 perks jsonb not null check(jsonb_typeof(perks)='array' and jsonb_array_length(perks)=5)
);
create table bookey_community.points(
 seq bigint generated always as identity primary key, booking uuid not null, actor uuid not null,
 policy integer not null references bookey_community.policies, venue_minor bigint not null check(venue_minor>0),
 fee_minor bigint not null, delta integer not null check(delta<>0), reason text not null,
 at_time timestamptz not null default clock_timestamp()
);
create unique index one_award_and_reversal on bookey_community.points(booking,(delta>0));
create index customer_points on bookey_community.points(actor,seq);
create table bookey_community.announced(actor uuid,seq bigint references bookey_community.points, primary key(actor,seq));

do $$
declare t text;
begin
 foreach t in array array['operations','reviews','versions','corrections','sandbox','policies','points','announced'] loop
  execute format('alter table bookey_community.%I enable row level security',t);
  execute format('create trigger immutable before update or delete on bookey_community.%I for each row execute function bookey_private.immutable_payment()',t);
 end loop;
end $$;
revoke all on all tables in schema bookey_community from public,anon,authenticated,bookey_gateway,bookey_writer,bookey_portal;

create function bookey_community.valid_visit(bid uuid) returns boolean
language sql stable set search_path='' as $$
 select exists(select from bookey_private.reservations b join bookey_customer.claims c on c.booking=b.id
   join bookey_customer.profiles p on p.actor=c.actor
   where b.id=bid and b.state='confirmed' and b.desk_status='completed' and b.completed_at is not null
   and p.enabled and bookey_customer.eligible(c.actor)
   and not exists(select from bookey_community.corrections where booking=b.id))
$$;

create function bookey_community.reconcile(bid uuid) returns void
language plpgsql security definer set search_path='' as $$
declare b bookey_private.reservations; uid uuid; policy_row bookey_community.policies; earned bookey_community.points;
 payment jsonb; cause text;
begin
 select * into b from bookey_private.reservations where id=bid for update;
 select actor into uid from bookey_customer.claims where booking=bid;
 if uid is null then return; end if;
 select * into earned from bookey_community.points where booking=bid and delta>0;
 if exists(select from bookey_community.points where booking=bid and delta<0) then return; end if;
 payment:=bookey_private.payment_summary(b);
 -- The fixture allocates cumulative returns to the fee first. No fractional points.
 if not bookey_community.valid_visit(bid) then
  cause:=coalesce((select c.cause from bookey_community.corrections c where c.booking=bid),'Visit no longer eligible');
 elsif b.is_demo or coalesce(b.venue_minor,0)<=0 or exists(
  select from public.business_members where business_id=b.business_id and user_id=uid) then cause:='Excluded visit';
 elsif (payment->>'collectedMinor')::bigint=0 and
   (payment->>'refundedMinor')::bigint>=coalesce(earned.venue_minor,b.venue_minor)+coalesce(earned.fee_minor,b.fee_minor,0) then cause:='Full venue return';
 end if;
 if earned.seq is not null then
  if cause is not null then
   insert into bookey_community.points(booking,actor,policy,venue_minor,fee_minor,delta,reason)
   values(bid,uid,earned.policy,earned.venue_minor,earned.fee_minor,-earned.delta,cause) on conflict do nothing;
  end if;
 elsif cause is null then
  select * into policy_row from bookey_community.policies order by revision desc limit 1;
  if policy_row.enabled and exists(select from bookey_community.sandbox) then
   insert into bookey_community.points(booking,actor,policy,venue_minor,fee_minor,delta,reason)
   values(bid,uid,policy_row.revision,b.venue_minor,coalesce(b.fee_minor,0),policy_row.award,'Completed visit') on conflict do nothing;
  end if;
 end if;
end $$;

create function bookey_community.changed() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='reservations' then perform bookey_community.reconcile(new.id);
 elsif tg_table_name='payment_entries' then perform bookey_community.reconcile(new.booking_id);
 else perform bookey_community.reconcile(new.booking); end if;
 return null;
end $$;
create trigger visit_change after update of state,desk_status on bookey_private.reservations
 for each row when (new.desk_status='completed' or old.desk_status='completed') execute function bookey_community.changed();
create trigger claimed_visit after insert on bookey_customer.claims for each row execute function bookey_community.changed();
create trigger corrected_visit after insert on bookey_community.corrections for each row execute function bookey_community.changed();
create trigger venue_return after insert on bookey_private.payment_entries for each row when (new.kind='refund') execute function bookey_community.changed();

create view bookey_community.latest as
 select distinct on (r.id) r.booking,r.id,v.revision,v.status,v.scores,v.body,v.reply,o.at_time,
 b.venue_id,b.business_id,c.actor,b.is_demo
 from bookey_community.reviews r join bookey_community.versions v on v.review=r.id
 join bookey_community.operations o on o.op=v.op
 join bookey_private.reservations b on b.id=r.booking join bookey_customer.claims c on c.booking=r.booking
 order by r.id,v.revision desc;
revoke all on bookey_community.latest from public,anon,authenticated,bookey_gateway,bookey_portal;

create function bookey_private.public_reviews(unit uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 with visible as materialized (
  select l.* from bookey_community.latest l join public.resources u on u.venue_id=l.venue_id
  where u.id=unit and bookey_private.public_resource(unit) and bookey_private.public_venue(l.venue_id)
    and l.status='approved' and bookey_community.valid_visit(l.booking)
 )
 select jsonb_build_object('count',count(*),'overall',round(avg((scores[1]+scores[2]+scores[3]+scores[4]+scores[5])/5.0),1),
  'scores',jsonb_build_array(round(avg(scores[1]),1),round(avg(scores[2]),1),round(avg(scores[3]),1),round(avg(scores[4]),1),round(avg(scores[5]),1)),
  'items',coalesce((select jsonb_agg(x.item order by x.at_time desc,x.id) from (
   select id,at_time,jsonb_build_object('alias','Verified player','body',body,'scores',scores,'reply',reply,'demo',is_demo) item
   from visible order by at_time desc,id limit 20) x),'[]')) from visible
$$;
revoke all on function bookey_private.public_reviews(uuid) from public,anon,authenticated;
grant execute on function bookey_private.public_reviews(uuid) to bookey_gateway;

-- One verified account per venue group. Each unclaimed visit has a separate grouping key.
create function bookey_community.customers(vid uuid,offset_in integer,financial boolean) returns jsonb
language sql volatile set search_path='' as $$
 with visits as (
 select b.id,b.state,b.desk_status,lower(b.span) starts,upper(b.span) ends,c.actor,d.supplied_name,d.supplied_phone,
  b.is_demo,b.venue_minor,bookey_private.booking_now() moment
 from bookey_private.reservations b left join bookey_customer.claims c on c.booking=b.id
 left join bookey_private.booking_details d on d.booking_id=b.id
 where b.venue_id=vid and b.state in ('confirmed','walk_in','cancelled')
 ), grouped as (
 select actor,case when actor is null then id end unclaimed,max(starts) latest,
 count(*) filter(where state<>'cancelled' and ends>moment and coalesce(desk_status,'') not in ('completed','no_show')) upcoming,
 count(*) filter(where state<>'cancelled' and (ends<=moment or desk_status in ('completed','no_show'))) past,
 sum(venue_minor) filter(where state<>'cancelled') total
 from visits group by actor,case when actor is null then id end
 order by latest desc,actor,unclaimed limit 11 offset offset_in)
 select coalesce(jsonb_agg(jsonb_build_object('claimed',g.actor is not null,'upcoming',g.upcoming,'past',g.past,
  'venueMinor',case when financial then g.total::text end,'visits',(
   select jsonb_agg(x.item order by x.starts desc,x.id) from (
    select v.id,v.starts,jsonb_build_object('start',v.starts,'demo',v.is_demo,'name',v.supplied_name,'phone',v.supplied_phone,
     'status',case when v.state='cancelled' then v.state else coalesce(v.desk_status,v.state) end) item
    from visits v where v.actor=g.actor or v.id=g.unclaimed order by v.starts desc,v.id limit 5) x))
    order by latest desc,g.actor,g.unclaimed),'[]') from grouped g
$$;

create function bookey_community.league(uid uuid) returns jsonb
language plpgsql set search_path='' as $$
declare p bookey_community.policies; total bigint; last_event bookey_community.points; notice boolean:=false;
begin
 select * into p from bookey_community.policies order by revision desc limit 1;
 select coalesce(sum(delta),0) into total from bookey_community.points where actor=uid;
 select * into last_event from bookey_community.points where actor=uid order by seq desc limit 1;
 if p.enabled and last_event.delta>0 and exists(select from unnest(p.levels) n where total>=n and total-last_event.delta<n) then
  insert into bookey_community.announced values(uid,last_event.seq) on conflict do nothing;
  notice:=found;
 end if;
 return jsonb_build_object('enabled',coalesce(p.enabled,false),'levels',p.levels,'perks',p.perks,
  'notice',notice,'points',total,'award',p.award,'events',coalesce((select jsonb_agg(item order by seq desc)
  from (select e.seq,jsonb_build_object('change',e.delta,'reason',e.reason,'at',e.at_time,'policy',e.policy,'venue',v.name) item
   from bookey_community.points e join bookey_private.reservations b on b.id=e.booking join public.venues v on v.id=b.venue_id
   where e.actor=uid order by e.seq desc limit 50) x),'[]'));
end $$;

create function bookey_ops.community(d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); cmd text:=d->>'cmd'; op_id uuid:=(d->>'operation')::uuid;
 vid uuid:=(d->>'venue')::uuid; bid uuid:=(d->>'booking')::uuid; rid uuid:=(d->>'review')::uuid;
 expected integer:=(d->>'revision')::integer; reason text:=trim(d->>'reason'); content text:=trim(d->>'body');
 customer boolean:=cmd in ('mine','league','review','withdraw'); business boolean:=cmd in ('customers','deskReviews','reply');
 tenant uuid; owner_role boolean; old bookey_community.latest; policy_row bookey_community.policies;
 next_status text; marks integer[]; answer text; prior bookey_community.operations; start_row integer:=10*coalesce((d->>'page')::integer,0);
begin
 if uid is null or cmd is null or start_row not between 0 and 100000 then raise exception using errcode='BK403'; end if;
 if customer then
  perform bookey_customer.request('{"action":"session"}');
 elsif business then
  select business_id into tenant from public.venues where id=vid;
  perform 1 from public.businesses where id=tenant for share;
  perform 1 from public.business_members where business_id=tenant and user_id=uid for share;
  perform 1 from public.staff_venues where venue_id=vid and user_id=uid for share;
  owner_role:=bookey_private.owns(tenant);
  if not coalesce(owner_role or bookey_private.manager(tenant,vid) or
    (cmd='customers' and bookey_private.assigned(tenant,vid,true)),false) then raise exception using errcode='BK403'; end if;
 elsif cmd in ('settings','configure','moderation','moderate','correct') then
  perform bookey_ops.require_admin();
 else raise exception using errcode='BK400'; end if;

 if cmd='league' then return bookey_community.league(uid); end if;
 if cmd='customers' then return bookey_community.customers(vid,start_row,owner_role); end if;
 if cmd='settings' then
  select * into policy_row from bookey_community.policies order by revision desc limit 1;
  return jsonb_build_object('revision',coalesce(policy_row.revision,0),'enabled',coalesce(policy_row.enabled,false),
   'sandbox',exists(select from bookey_community.sandbox),'levels',policy_row.levels,'award',policy_row.award,'perks',policy_row.perks);
 end if;
 if cmd='mine' then
  return (select coalesce(jsonb_agg(item order by completed_at desc,id),'[]') from (
   select b.completed_at,b.id,jsonb_build_object('booking',b.id,'venueName',v.name,'start',lower(b.span),'demo',b.is_demo,
     'revision',coalesce(l.revision,0),'status',coalesce(l.status,'unreviewed'),'eligible',bookey_community.valid_visit(b.id),
     'scores',l.scores,'body',l.body,'reply',l.reply) item
   from bookey_customer.claims c join bookey_private.reservations b on b.id=c.booking join public.venues v on v.id=b.venue_id
    left join bookey_community.latest l on l.booking=b.id where c.actor=uid and b.desk_status='completed'
    order by b.completed_at desc,b.id limit 11 offset start_row) x);
 end if;
 if cmd in ('deskReviews','moderation') then
  return (select coalesce(jsonb_agg(item order by at_time desc,id),'[]') from (
   select l.at_time,l.id,jsonb_build_object('review',l.id,'venueName',v.name,'revision',l.revision,'status',l.status,
    'start',lower(b.span),'resource',u.name,
    'scores',l.scores,'body',l.body,'reply',l.reply,'demo',l.is_demo,'eligible',bookey_community.valid_visit(l.booking)) item
   from bookey_community.latest l join public.venues v on v.id=l.venue_id
    join bookey_private.reservations b on b.id=l.booking join public.resources u on u.id=b.resource_id
   where (cmd='moderation' and l.status<>'withdrawn') or (l.venue_id=vid and l.status='approved' and bookey_community.valid_visit(l.booking))
   union all
   -- A visit can earn points without a review. Never restore withdrawn text to this queue.
   select e.at_time,b.id,jsonb_build_object('booking',b.id,'venueName',v.name,'resource',u.name,'start',lower(b.span),
    'revision',coalesce(l.revision,0),'status','Award without a public review','eligible',true,'demo',true)
   from bookey_community.points e join bookey_private.reservations b on b.id=e.booking
    join public.venues v on v.id=b.venue_id join public.resources u on u.id=b.resource_id
    left join bookey_community.latest l on l.booking=e.booking
   where cmd='moderation' and e.delta>0 and (l.status is null or l.status='withdrawn')
    and bookey_community.valid_visit(b.id) and not exists(select from bookey_community.points where booking=e.booking and delta<0)
   order by at_time desc,id limit 11 offset start_row) x);
 end if;

 if op_id is null or expected is null then raise exception using errcode='BK400'; end if;
 perform pg_advisory_xact_lock(hashtextextended('community:'||op_id,0));
 select * into prior from bookey_community.operations where op=op_id;
 if found then
  if prior.actor<>uid or prior.payload<>d then raise exception using errcode='BK409'; end if;
  return '{"saved":true}';
 end if;
 if not (customer or business) and coalesce(length(reason),0) not between 3 and 240 then raise exception using errcode='BK422'; end if;
 insert into bookey_community.operations(op,actor,payload) values(op_id,uid,d);
 if cmd='configure' then
  perform pg_advisory_xact_lock(hashtextextended('community:policy',0));
  if expected<>(select coalesce(max(revision),0) from bookey_community.policies) then raise exception using errcode='BK409'; end if;
  if (d->>'enabled')::boolean and not exists(select from bookey_community.sandbox) then raise exception using errcode='BK403'; end if;
  if exists(select from jsonb_array_elements(d->'perks') p where jsonb_typeof(p->'enabled') is distinct from 'boolean'
    or coalesce(length(trim(p->>'label')),0) not between 1 and 80) then raise exception using errcode='BK422'; end if;
  insert into bookey_community.policies values(expected+1,op_id,(d->>'enabled')::boolean,(d->>'award')::integer,
    array(select jsonb_array_elements_text(d->'levels')::integer),d->'perks');
  return '{"saved":true}';
 end if;

 if cmd='correct' and rid is null then
  if not exists(select from bookey_community.points where booking=bid and delta>0)
    or exists(select from bookey_community.points where booking=bid and delta<0) then raise exception using errcode='BK403'; end if;
 elsif not customer then
  select booking into bid from bookey_community.reviews where id=rid;
 end if;
 if customer and not exists(select from bookey_customer.claims where booking=bid and actor=uid) then
  raise exception using errcode='BK403';
 end if;
 perform 1 from bookey_private.reservations where id=bid and (not business or venue_id=vid) for update;
 if not found then raise exception using errcode='BK403'; end if;
 select * into old from bookey_community.latest where booking=bid;
 if expected<>coalesce(old.revision,0) then raise exception using errcode='BK409'; end if;
 if cmd<>'withdraw' and not bookey_community.valid_visit(bid) then raise exception using errcode='BK403'; end if;
 if customer then perform bookey_customer.request('{"action":"session"}'); end if;
 if cmd='correct' then
  insert into bookey_community.corrections values(bid,op_id,d->>'cause');
  return '{"saved":true}';
 end if;
 if cmd in ('review','reply') and (content is null or content ~* '(@|https?:|www[.]|[0-9]{4}|[a-z0-9_-]{24}|([0-9][ .()+-]*){7})') then
  raise exception using errcode='BK422';
 end if;
 rid:=old.id; marks:=old.scores; answer:=old.reply;
 if cmd='review' then
  if rid is null then
   insert into bookey_community.reviews(booking) values(bid) returning id into rid;
  end if;
  marks:=array(select jsonb_array_elements_text(d->'scores')::integer);
  next_status:='pending'; answer:=null;
 else
  if rid is null or old.status='withdrawn' then raise exception using errcode='BK409'; end if;
  if cmd='withdraw' then next_status:='withdrawn'; answer:=null;
  elsif cmd='reply' then
   if old.status<>'approved' then raise exception using errcode='BK409'; end if;
   next_status:='approved'; answer:=content;
  elsif cmd='moderate' then
   next_status:=d->>'status';
   if next_status not in ('approved','rejected','hidden') or next_status=old.status then raise exception using errcode='BK409'; end if;
  end if;
  content:=old.body;
 end if;
 if next_status='approved' then
  perform 1 from public.venues where id=old.venue_id for share;
  perform 1 from public.businesses where id=old.business_id for share;
  if not bookey_private.public_venue(old.venue_id) then raise exception using errcode='BK403'; end if;
 end if;
 insert into bookey_community.versions values(rid,expected+1,op_id,next_status,marks,content,answer);
 return '{"saved":true}';
end $$;
revoke all on all functions in schema bookey_community from public,anon,authenticated,bookey_gateway,bookey_portal,bookey_writer;
revoke all on function bookey_ops.community(jsonb) from public,anon,authenticated,bookey_gateway,bookey_writer;
grant execute on function bookey_ops.community(jsonb) to bookey_portal;
