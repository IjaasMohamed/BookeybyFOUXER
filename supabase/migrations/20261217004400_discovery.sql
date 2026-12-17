-- The public unit projection is the only entry point. No customer rows cross this boundary.
create function bookey_private.discover(d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u record; p jsonb; v public.venues; avail jsonb; times jsonb; q jsonb; item record;
 result jsonb:='[]'; moment timestamptz:=bookey_private.booking_now();
 local_now timestamp:=moment at time zone 'Asia/Colombo';
 wanted date:=nullif(d->>'day','')::date; mins int; closed boolean; period_start timestamptz;
begin
 for u in select * from public.bookey_search_units('',coalesce(d->>'sport','')) order by resource_id loop
  p:=public.bookey_resource_profile(u.resource_id);
  if p is null or (coalesce(d->>'destination','')<>'' and lower(d->>'destination') not in
    (lower(u.city),lower(coalesce(p->>'area','')))) then continue; end if;
  select * into strict v from public.venues where id=(p->>'id')::uuid;
  mins:=coalesce(nullif(d->>'minutes','')::int,v.min_booking_slots*v.slot_minutes);
  times:='[]'; closed:=false;
  if wanted is not null and bookey_private.pay_at_venue_enabled(v.business_id,u.is_demo) then
   period_start:=(wanted+coalesce(nullif(d->>'at','')::time,time '00:00')) at time zone 'Asia/Colombo';
   closed:=exists(select from bookey_private.reservations b where b.resource_id=u.resource_id and b.state='closure'
    and b.span && tstzrange(period_start,period_start+make_interval(mins=>case when coalesce(d->>'at','')='' then 1440 else mins end),'[)'));
   if mins%v.slot_minutes=0 and mins/v.slot_minutes between v.min_booking_slots and v.max_booking_slots then
    avail:=bookey_private.configured_availability(u.resource_id,wanted,mins/v.slot_minutes,(d->>'players')::int,'[]');
    for item in select (x->>'slot_start')::timestamptz t from jsonb_array_elements(avail->'slots') x
      where x->>'occupancy'='free' order by 1 loop
     if item.t<moment+interval '10 minutes' then continue; end if;
     q:=bookey_private.quote_configured(u.resource_id,item.t,mins/v.slot_minutes,(d->>'players')::int,'[]');
     times:=times||jsonb_build_array(jsonb_build_object('at',to_char(item.t at time zone 'Asia/Colombo','HH24:MI'),
      'base',q->>'baseMinor','fee',q->>'feeMinor','price',q->>'totalMinor','revision',q->>'revision',
      'changeable',item.t-make_interval(mins=>v.change_notice_minutes)>moment));
    end loop;
   end if;
  end if;
  result:=result||jsonb_build_array(to_jsonb(u)||jsonb_build_object(
   'profile',jsonb_build_object('id',v.id,'area',p->'area','latitude',p->'latitude','longitude',p->'longitude',
    'facilities',p->'facilities','gallery',p->'gallery','policy',p->'cancellationDisclosure'),
   'reviews',bookey_private.public_reviews(u.resource_id)-'items',
   'pay',bookey_private.pay_at_venue_enabled(v.business_id,u.is_demo),'visits',(select count(*) from bookey_private.reservations b where b.venue_id=v.id
     and b.completed_at between moment-interval '30 days' and moment and bookey_community.valid_visit(b.id)),
   'open',exists(select from public.opening_hours h where h.resource_id=u.resource_id
     and h.iso_weekday=extract(isodow from local_now) and local_now::time>=h.opens_at and local_now::time<h.closes_at)
     and not exists(select from bookey_private.reservations b where b.resource_id=u.resource_id and b.state='closure' and b.span @> moment),
   'rates',(select coalesce(jsonb_agg(distinct jsonb_build_object('price',r.hourly_minor,'basis',r.basis,'category',r.category)),'[]')
     from public.price_rules r where r.resource_id=u.resource_id and r.is_published and r.valid_from<=moment and (r.valid_until is null or moment<r.valid_until)),
   'capacity',(select capacity from public.resources where id=u.resource_id),'hours',v.change_notice_minutes,
   'step',v.slot_minutes,'min',v.min_booking_slots,'max',v.max_booking_slots,'minutes',mins,'closed',closed,'times',times));
 end loop;
 return result;
end $$;
revoke all on function bookey_private.discover(jsonb) from public,anon,authenticated;
grant execute on function bookey_private.discover(jsonb) to bookey_gateway;

-- Immutable revisions. Only the latest approved pair is public.
create table bookey_community.questions(
 id uuid not null,revision int not null,venue uuid not null references public.venues,
 author uuid not null,editor uuid not null,question text not null check(length(question) between 1 and 240),
 answer text check(length(answer) between 1 and 400),status text not null check(status in ('asked','pending','approved','hidden')),
 reason text,at_time timestamptz not null default clock_timestamp(),primary key(id,revision)
);
alter table bookey_community.questions enable row level security;
revoke all on bookey_community.questions from public,anon,authenticated,bookey_gateway,bookey_portal,bookey_writer;
create view bookey_community.current_questions as select distinct on(id) * from bookey_community.questions order by id,revision desc;
revoke all on bookey_community.current_questions from public,anon,authenticated,bookey_gateway,bookey_portal,bookey_writer;

create function bookey_private.questions(vid uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('question',q.question,'answer',q.answer)),'[]') from
 (select * from bookey_community.current_questions where venue=vid and status='approved'
   and bookey_private.public_venue(vid) and bookey_customer.eligible(author) order by at_time desc limit 30) q
$$;
revoke all on function bookey_private.questions(uuid) from public,anon,authenticated;
grant execute on function bookey_private.questions(uuid) to bookey_gateway;

create function bookey_ops.questions(d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare cmd text:=d->>'cmd'; vid uuid:=(d->>'venue')::uuid; uid uuid:=auth.uid(); q bookey_community.questions;
 body text:=trim(d->>'body'); decision text:=d->>'decision'; why text:=trim(d->>'reason'); tenant uuid;
begin
 if uid is null then raise exception using errcode='BK403'; end if;
 if cmd in ('ask','answer') and (coalesce(body,'')='' or body ~* '(@|https?:|www\.|[0-9]{4}|([0-9][ .()+-]*){7}|[[:cntrl:]])')
 then raise exception using errcode='BK422'; end if;
 if cmd='ask' then
  perform bookey_customer.request('{"action":"session"}');
  if not coalesce(bookey_private.public_venue(vid),false) then raise exception using errcode='BK403'; end if;
  insert into bookey_community.questions(id,revision,venue,author,editor,question,status)
   values(gen_random_uuid(),1,vid,uid,uid,body,'asked');
  return '{"submitted":true}';
 elsif cmd in ('inbox','answer') then
  select business_id into tenant from public.venues where id=vid for share;
  perform 1 from public.business_members where business_id=tenant and user_id=uid for share;
  if not coalesce(bookey_private.owns(tenant),false) then raise exception using errcode='BK403'; end if;
 elsif cmd in ('queue','decide') then
  perform bookey_ops.require_admin();
 else raise exception using errcode='BK400'; end if;
 if cmd in ('queue','inbox') then
  return (select coalesce(jsonb_agg(x),'[]') from (
    select id,revision,question,answer,status,venue from bookey_community.current_questions
    where (cmd='queue' or venue=vid) order by at_time desc,id limit 50 offset 50*coalesce((d->>'page')::int,0))x);
 end if;
 select * into q from bookey_community.current_questions where id=(d->>'id')::uuid and (cmd='decide' or venue=vid);
 if not found then raise exception using errcode='BK403'; end if;
 if q.revision is distinct from (d->>'revision')::int then raise exception using errcode='BK409'; end if;
 if cmd='answer' then
  decision:='pending';q.answer:=body;
 else
  if decision not in ('approved','hidden') or (decision='approved' and q.answer is null) or length(coalesce(why,'')) not between 3 and 240
  then raise exception using errcode='BK422'; end if;
  insert into bookey_ops.audit(business_id,actor,event,reason)
   select business_id,uid,'question_'||decision,why from public.venues where id=q.venue;
 end if;
 insert into bookey_community.questions(id,revision,venue,author,editor,question,answer,status,reason)
 values(q.id,q.revision+1,q.venue,q.author,uid,q.question,q.answer,decision,why);
 return '{"submitted":true}';
end $$;
revoke all on function bookey_ops.questions(jsonb) from public,anon,authenticated,bookey_gateway;
grant execute on function bookey_ops.questions(jsonb) to bookey_portal;

-- Reuse the computed quote for each free choice, without exposing components or booking rows.
do $migration$
declare source text; changed text;
begin
 source:=pg_get_functiondef('bookey_private.configured_availability(uuid,date,int,int,jsonb)'::regprocedure);
 changed:=replace(source,'''occupancy'',status)', $patch$'occupancy',status,'estimate',case when status='free' then
   jsonb_build_object('base',q->>'baseMinor','extras',q->>'addonsMinor','fee',q->>'feeMinor','total',q->>'totalMinor','revision',q->>'revision') end)$patch$);
 if source=changed then raise exception 'Unexpected availability function'; end if;
 execute changed;
end $migration$;

alter table bookey_private.booking_details
 drop constraint booking_details_channel_check,
 alter column created_by drop not null, alter column supplied_name drop not null,
 add column teams integer check(teams between 1 and players),
 add constraint supplied_source check((channel='online' and created_by is null) or
  (channel in ('walk_in','phone') and created_by is not null and supplied_name is not null));

create function bookey_private.detailed_hold(k uuid,token text,phone text,ip text,unit uuid,starts timestamptz,
 slots integer,cid uuid,sess text,code text,players integer,selections jsonb,minutes int,details jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare receipt jsonb; replay boolean; fresh jsonb;
begin
 -- Serialize original and lost-response retries before deciding whether details can be written.
 perform 1 from bookey_private.guest_challenges where id=cid and session_hash=sess and phone_hash=phone for update;
 if not found then return null; end if;
 replay:=exists(select from bookey_private.reservations where create_key=k);
 receipt:=bookey_private.guest_hold(k,token,phone,ip,unit,starts,slots,cid,sess,code,players,selections,minutes);
 if receipt is null or replay then return receipt; end if;
 if details->>'revision' is not null then
  fresh:=bookey_private.quote_configured(unit,starts,slots,players,selections);
  if fresh->>'revision' is distinct from details->>'revision' then
   raise exception using errcode='BK409',message='quote_changed';
  end if;
 end if;
 if details is not null then
  insert into bookey_private.booking_details(booking_id,supplied_name,supplied_phone,players,requests,teams,channel)
  values((receipt->>'id')::uuid,nullif(trim(details->>'name'),''),details->>'phone',coalesce(players,1),
   coalesce(details->>'requests',''),(details->>'teams')::int,'online');
 end if;
 return receipt;
end $$;
revoke all on function bookey_private.detailed_hold(uuid,text,text,text,uuid,timestamptz,int,uuid,text,text,int,jsonb,int,jsonb) from public,anon,authenticated;
grant execute on function bookey_private.detailed_hold(uuid,text,text,text,uuid,timestamptz,int,uuid,text,text,int,jsonb,int,jsonb) to bookey_gateway;

do $migration$
declare source text; changed text;
begin
 source:=pg_get_functiondef('bookey_ops.booking_detail(uuid,uuid)'::regprocedure);
 changed:=replace(source,'when supplied.booking_id is not null then ''Supplied by venue; not verified''',
  'when supplied.channel=''online'' then ''Guest email verified by code. Name and phone supplied, unverified'' when supplied.booking_id is not null then ''Supplied by venue; not verified''');
 if source=changed then raise exception 'Unexpected detail function'; end if;
 execute replace(changed,'''requests'',case when can_work','''teams'',case when can_work then supplied.teams end,''requests'',case when can_work');
end $migration$;

alter function bookey_privacy.file_data(uuid,uuid) rename to file_before_discovery;
create function bookey_privacy.file_data(uid uuid,bid uuid) returns jsonb language sql set search_path='' as $$
 select bookey_privacy.file_before_discovery(uid,bid)||jsonb_build_object(
 'supplied',coalesce((select jsonb_agg(x) from (
 select booking_id,supplied_name,supplied_phone,contact_provenance,players,teams,requests
 from bookey_private.booking_details d where channel='online' and
 (booking_id=bid or exists(select from bookey_customer.claims where actor=uid and booking=d.booking_id))
 order by created_at desc limit 100)x),'[]'),
 'questions',coalesce((select jsonb_agg(x) from (select question,status from bookey_community.current_questions
 where author=uid order by at_time desc limit 100)x),'[]'))
$$;
revoke all on function bookey_privacy.file_data(uuid,uuid) from public,anon,authenticated,bookey_gateway,bookey_portal;
create function bookey_privacy.clear_online() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from bookey_private.booking_details d where channel='online' and exists(
  select from bookey_customer.claims c where c.actor=new.actor and c.booking=d.booking_id);
 delete from bookey_community.questions where author=new.actor;
 return new;
end $$;
create trigger remove_guest_details after update of state on bookey_privacy.requests
 for each row when (new.purpose='deletion' and new.state='completed' and old.state<>'completed') execute function bookey_privacy.clear_online();
revoke all on function bookey_privacy.clear_online() from public,anon,authenticated;
