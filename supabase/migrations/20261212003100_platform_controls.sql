-- One immutable event is the decision, history and replay receipt.
create table bookey_ops.control_events(
 operation uuid primary key, actor uuid not null, business_id uuid not null references public.businesses,
 kind text not null, target uuid not null, revision integer not null check(revision>0),
 decision text not null, reason text not null check(length(trim(reason)) between 1 and 500),
 body text check(length(trim(body)) between 1 and 800),
 recorded_at timestamptz not null default clock_timestamp(),
 unique(kind,target,revision),
 check ((kind='listing' and decision in ('hold','release')) or
        (kind='calendar_link' and decision in ('enable','disable') and target=business_id) or
        (kind='notice' and decision in ('draft','publish','archive') and target=business_id)),
 check ((body is not null)=(decision in ('draft','publish')))
);
alter table bookey_ops.control_events enable row level security;
revoke all on bookey_ops.control_events from public,anon,authenticated,bookey_portal,bookey_gateway,bookey_writer;
create index control_scope on bookey_ops.control_events(business_id,recorded_at desc,operation);
create index platform_scope on bookey_ops.platform_events(business_id,recorded_at desc,operation);
create index audit_scope on bookey_ops.audit(business_id,recorded_at desc,id);

create function bookey_ops.control_change(bid uuid,subject uuid,category text,choice text,
 expected integer,why text,op uuid,content text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare previous bookey_ops.control_events; saved bookey_ops.control_events;
begin
 perform bookey_ops.require_admin();
 if op is null or expected is null or expected<0 or coalesce(length(trim(why)),0) not between 1 and 500
  or coalesce(choice,'') not in ('hold','release','draft','publish','archive','enable','disable')
  or (choice='draft' and coalesce(length(trim(content)),0) not between 1 and 800)
  or (choice<>'draft' and content is not null) then raise exception using errcode='BK422'; end if;
 if not exists(select from public.businesses where id=bid) or subject is null then raise exception using errcode='BK403'; end if;
 if category='listing' and choice in ('hold','release') then
  perform bookey_private.lock_venue(subject);
  if not exists(select from public.venues where id=subject and business_id=bid) then raise exception using errcode='BK403'; end if;
 elsif subject=bid and ((category='notice' and choice in ('draft','publish','archive'))
    or (category='calendar_link' and choice in ('enable','disable'))) then
  perform pg_advisory_xact_lock(hashtextextended(category||':'||bid,0));
 else raise exception using errcode='BK422'; end if;

 perform pg_advisory_xact_lock(hashtextextended('control:'||op,0));
 select * into saved from bookey_ops.control_events where operation=op;
 if found then
  if (saved.actor,saved.business_id,saved.kind,saved.target,saved.decision,saved.revision-1,saved.reason,
       case when saved.decision='draft' then saved.body end)
     is distinct from (auth.uid(),bid,category,subject,choice,expected,why,content)
   then raise exception using errcode='BK409'; end if;
  return jsonb_build_object('revision',saved.revision,'replayed',true);
 end if;
 select * into previous from bookey_ops.control_events where kind=category and target=subject order by revision desc limit 1;
 if expected<>coalesce(previous.revision,0)
   or (choice='publish' and previous.decision is distinct from 'draft')
   or (choice='archive' and coalesce(previous.decision,'archive')='archive')
   or (choice in ('hold','release','enable','disable') and choice=coalesce(previous.decision,
        case when category='listing' then 'release' else 'disable' end))
 then raise exception using errcode='BK409'; end if;
 insert into bookey_ops.control_events(operation,actor,business_id,kind,target,revision,decision,reason,body)
 values(op,auth.uid(),bid,category,subject,expected+1,choice,why,
   case when choice='publish' then previous.body else content end);
 return jsonb_build_object('revision',expected+1,'replayed',false);
end $$;

-- Preserve the old publication and lifecycle rules for the private scheduling desk.
create function bookey_private.listed_resource(rid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from public.resources r join public.venues v on v.id=r.venue_id
  join public.businesses b on b.id=v.business_id where r.id=rid and r.is_listed
   and v.is_published and b.approval='approved' and b.status='active')
$$;
create or replace function bookey_private.public_venue(vid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from public.venues v join public.businesses b on b.id=v.business_id
  where v.id=vid and v.is_published and b.approval='approved' and b.status='active')
 and (select decision from bookey_ops.control_events where kind='listing' and target=vid
      order by revision desc limit 1) is distinct from 'hold'
$$;
alter policy writer_claims on bookey_private.reservations with check(
 bookey_private.active_business(business_id) and
 (bookey_private.public_resource(resource_id) or
   (state in ('walk_in','closure') and bookey_private.listed_resource(resource_id)
    and (bookey_private.manages(business_id) or bookey_private.assigned(business_id,venue_id,true)))));
grant execute on function bookey_private.listed_resource(uuid) to bookey_writer;
revoke all on function bookey_private.listed_resource(uuid) from public,anon,authenticated,bookey_gateway,bookey_portal;

-- Reuse the accepted slot arithmetic privately. No guest can call the desk copies.
do $visibility$
declare src text; patch record;
begin
 src:=pg_get_functiondef('public.bookey_occupancy(uuid,date)'::regprocedure);
 execute replace(replace(src,'public.bookey_occupancy(','bookey_private.desk_slots('),
    'bookey_private.public_resource(r.id)','bookey_private.listed_resource(r.id)');
 src:=pg_get_functiondef('bookey_private.configured_availability(uuid,date,integer,integer,jsonb)'::regprocedure);
 execute replace(replace(replace(src,'bookey_private.configured_availability(','bookey_private.desk_availability('),
    'bookey_private.public_resource(rid)','bookey_private.listed_resource(rid)'),
    'public.bookey_occupancy(rid,day)','bookey_private.desk_slots(rid,day)');
 for patch in select * from (values
  ('bookey_ops.owner_options(uuid,uuid,date,timestamptz,timestamptz,integer,integer,jsonb)',
    'bookey_private.configured_availability(', 'bookey_private.desk_availability('),
  ('public.bookey_search_units(text,text)','r.is_listed and v.is_published','r.is_listed and bookey_private.public_venue(v.id)'),
  ('bookey_private.create_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer,integer,jsonb,integer)',
    'if p_duration is null and', 'if not bookey_private.public_resource(p_resource) then
     raise exception using errcode=''BK404'',message=''unavailable''; end if;
    if p_duration is null and')
 ) as changes(sig,before_text,after_text) loop
  src:=pg_get_functiondef(patch.sig::regprocedure);
  if array_length(string_to_array(src,patch.before_text),1)<>2 then raise exception 'Unexpected predecessor %',patch.sig; end if;
  execute replace(src,patch.before_text,patch.after_text);
 end loop;
end $visibility$;
revoke all on function bookey_private.desk_slots(uuid,date),bookey_private.desk_availability(uuid,date,integer,integer,jsonb)
 from public,anon,authenticated,bookey_gateway,bookey_portal,bookey_writer;

create function bookey_ops.control_room(bid uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 perform bookey_ops.require_admin();
 return jsonb_build_object(
 'venues',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,'published',v.is_published,
  'visible',bookey_private.public_venue(v.id),'history',coalesce((
    select jsonb_agg(to_jsonb(h) order by revision desc) from (
     select decision,revision,reason,actor,recorded_at from bookey_ops.control_events
      where kind='listing' and target=v.id and business_id=bid order by revision desc limit 20
    ) h),'[]')) order by v.name,v.id) from public.venues v where v.business_id=bid),'[]'),
 'notice',(select to_jsonb(e) from bookey_ops.control_events e where business_id=bid and kind='notice' order by revision desc limit 1),
 'live',(select decision='publish' from bookey_ops.control_events where business_id=bid and kind='notice' and decision<>'draft' order by revision desc limit 1),
 'flag',(select to_jsonb(e) from bookey_ops.control_events e where business_id=bid and kind='calendar_link' order by revision desc limit 1));
end $$;

create function bookey_ops.business_updates(bid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not bookey_ops.member_ok(bid,auth.uid()) or not bookey_ops.credential_ok(auth.uid())
    or bookey_ops.session_state()<>'business' then raise exception using errcode='BK403'; end if;
 return jsonb_build_object('notice',(select case when decision='publish' then body end
   from bookey_ops.control_events where target=bid and kind='notice' and decision<>'draft' order by revision desc limit 1),
   'calendarLink',coalesce((select decision='enable' from bookey_ops.control_events
    where kind='calendar_link' and target=bid order by revision desc limit 1),false));
end $$;

-- Export a fixed projection. Legacy reasons, arbitrary payloads and message bodies
-- never enter the projection. Keep historical rows unmodified.
create function bookey_ops.scoped_audit(bid uuid,days integer,max_rows integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare until_at timestamptz:=statement_timestamp(); since_at timestamptz;
begin
 perform bookey_ops.require_admin();
 if bid is null or coalesce(days,0) not between 1 and 30 or coalesce(max_rows,0) not between 1 and 100
  then raise exception using errcode='BK422'; end if;
 since_at:=until_at-make_interval(hours=>days*24);
 return (with events as (
  select 'control' source,operation::text ref,actor,recorded_at,kind||' '||decision action,target,operation,revision
  from bookey_ops.control_events where business_id=bid and recorded_at between since_at and until_at
  union all
  select 'platform',operation::text,actor,recorded_at,action,target,operation,revision
  from bookey_ops.platform_events where business_id=bid and recorded_at between since_at and until_at
  union all
  select 'legacy',id::text,actor,recorded_at,
   case when event ~ '^(active|past_due|suspended|revoked) -> (active|past_due|suspended|revoked)$'
      or event in ('credentials issued','password changed','venue_service_fee_changed','subscription_payment',
       'subscription_reversal','subscription_void','subscription_invoice_issued','subscription_assigned',
       'owner booking created','configuration updated','payment recorded','venue closed','venue reopened',
       'block','walk_in','bulk_close','check_in','note','approve','move','cancel','decline','complete','no_show','unblock',
       'dispute opened','dispute resolved','dispute assigned','automatic suspension enabled','reminders only',
       'subscription scheduling off') then event
    when event like 'staff %' then coalesce(substring(event from
      '^(staff (invite|edit|disable|enable|reissue|credentials issued|invitation withdrawn|password changed)) '),'staff operation')
    when event like 'view entered %' then 'view entered'
    when event like 'view exited %' then 'view exited'
    else 'business event' end,
   coalesce(case when event in ('subscription_invoice_issued','subscription_assigned','subscription_payment',
     'subscription_reversal','subscription_void') then
       substring(reason from '^([0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$')::uuid
    when event='venue_service_fee_changed' then
       substring(reason from '^Venue ([0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}),')::uuid end,
    substring(event from '^staff [a-z ]+ ([0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}) request ')::uuid,bid),
   substring(event from '(?:request |view entered |view exited )([0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$')::uuid,null
  from bookey_ops.audit where business_id=bid and recorded_at between since_at and until_at
 ), limited as (
  select * from events order by recorded_at desc,source,ref limit max_rows+1
 ), page as (
  select * from limited order by recorded_at desc,source,ref limit max_rows
 )
 select jsonb_build_object('truncated',(select count(*)>max_rows from limited),'business',bid,
  'from',since_at,'through',until_at,
  'rows',coalesce((select jsonb_agg(to_jsonb(p) order by recorded_at desc,source,ref) from page p),'[]')));
end $$;

revoke all on function bookey_ops.control_change(uuid,uuid,text,text,integer,text,uuid,text),
 bookey_ops.control_room(uuid),bookey_ops.business_updates(uuid),bookey_ops.scoped_audit(uuid,integer,integer)
 from public,anon,authenticated,bookey_gateway,bookey_writer;
grant execute on function bookey_ops.control_change(uuid,uuid,text,text,integer,text,uuid,text),
 bookey_ops.control_room(uuid),bookey_ops.business_updates(uuid),bookey_ops.scoped_audit(uuid,integer,integer)
 to bookey_portal;
