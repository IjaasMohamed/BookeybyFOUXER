alter table bookey_private.reservations
 add column desk_status text check(desk_status in ('pending','approved','declined','checked_in','no_show')),
 add column staff_note text,add column cancellation_reason text;
create table bookey_ops.desk_requests(actor uuid not null,request_id uuid not null,payload jsonb not null,response jsonb not null,primary key(actor,request_id));
create table bookey_ops.arrivals(sequence bigint generated always as identity primary key,venue_id uuid not null,
 booking_id uuid not null unique,recorded_at timestamptz not null default clock_timestamp());
create index on bookey_ops.arrivals(venue_id,sequence);
alter table bookey_ops.arrivals enable row level security;
alter table bookey_ops.desk_requests enable row level security;
revoke all on bookey_ops.arrivals,bookey_ops.desk_requests from public,anon,authenticated,bookey_portal;
create function bookey_ops.confirmation_status() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.state='confirmed' and (tg_op='INSERT' or old.state is distinct from new.state) and
   exists(select from public.venues where id=new.venue_id and approval_mode) then new.desk_status:='pending'; end if;
 return new;
end $$;
create trigger desk_approval before insert or update of state on bookey_private.reservations for each row execute function bookey_ops.confirmation_status();
create function bookey_ops.new_arrival() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.state in ('confirmed','walk_in') and (tg_op='INSERT' or old.state is distinct from new.state) then
   perform pg_advisory_xact_lock(hashtextextended('arrival:'||new.venue_id,0));
   insert into bookey_ops.arrivals(venue_id,booking_id) values(new.venue_id,new.id) on conflict(booking_id) do nothing;
 end if;
 return null;
end $$;
create trigger desk_arrival after insert or update of state on bookey_private.reservations for each row execute function bookey_ops.new_arrival();

create function bookey_ops.calendar(vid uuid,day date,days integer,after_event bigint) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v public.venues; first_slot timestamptz; last_slot timestamptz;
begin
 select * into strict v from public.venues where id=vid;
 if not (bookey_private.owns(v.business_id) or bookey_private.assigned(v.business_id,vid)) then
   raise exception using errcode='BK403',message='Access denied'; end if;
 if days not in (1,7) or day is null then raise exception using errcode='BK400',message='Invalid window'; end if;
 first_slot:=day::timestamp at time zone 'Asia/Colombo';last_slot:=(day+days)::timestamp at time zone 'Asia/Colombo';
 return jsonb_build_object('rows',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'resource',r.resource_id,
  'name',res.name,'start',lower(r.span),'end',upper(r.span),'state',r.state,'desk',r.desk_status,'note',r.staff_note,'reason',r.cancellation_reason)
  order by lower(r.span),r.id) from bookey_private.reservations r join public.resources res on res.id=r.resource_id
  where r.venue_id=vid and r.span && tstzrange(first_slot,last_slot,'[)') and r.state<>'expired'),'[]'),
  'cursor',coalesce((select max(sequence)::text from bookey_ops.arrivals where venue_id=vid),'0'),
  'count',(select count(*) from bookey_ops.arrivals where venue_id=vid and after_event is not null and sequence>after_event));
end $$;

create function bookey_ops.desk(vid uuid,op uuid,action text,d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v public.venues; r bookey_private.reservations; q record; record_id uuid; resource uuid; start_at timestamptz;
 prior bookey_ops.desk_requests; payload jsonb:=jsonb_build_array(vid,action,d); why text:=nullif(trim(d->>'reason'),'');
 response jsonb; at_time timestamptz:=bookey_private.booking_now(); target uuid; amount integer:=0;
begin
 select * into strict v from public.venues where id=vid;
 perform 1 from public.businesses where id=v.business_id for share;
 if not (bookey_private.owns(v.business_id) or bookey_private.assigned(v.business_id,vid,true)) then
   raise exception using errcode='BK403',message='Access denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended('desk:'||op,0));
 select * into prior from bookey_ops.desk_requests where actor=(select auth.uid()) and request_id=op;
 if found then
   if prior.payload<>payload then raise exception using errcode='BK409',message='Key reused'; end if;
   return prior.response;
 end if;
 if action in ('walk_in','block','move') then
   resource:=(d->>'resource')::uuid;start_at:=(d->>'start')::timestamp at time zone 'Asia/Colombo';
   if not exists(select from public.resources where id=resource and venue_id=vid) then raise exception using errcode='BK403',message='Access denied'; end if;
 end if;
 if action in ('walk_in','block') then
   response:=public.bookey_manual(op,resource,start_at,(d->>'slots')::int,case when action='block' then 'closure' else action end);
   record_id:=(response->>'id')::uuid;
 elsif action='bulk_close' then
   if jsonb_array_length(d->'resources') not between 1 and 100 or (d->>'end')::timestamp<=(d->>'start')::timestamp then
     raise exception using errcode='BK400',message='Invalid closure'; end if;
   for target in select distinct value::uuid from jsonb_array_elements_text(d->'resources') order by 1 loop
     perform bookey_ops.setup('blackout',v.business_id,vid,target,d);
     amount:=amount+1;
   end loop;
 else
   select * into r from bookey_private.reservations where id=(d->>'booking')::uuid and venue_id=vid for update;
   if not found then raise exception using errcode='BK403',message='Access denied'; end if;
   record_id:=r.id;
   if action='note' then
     update bookey_private.reservations set staff_note=left(d->>'note',1000) where id=r.id;
   elsif action='unblock' and r.state='closure' then
     update bookey_private.reservations set state='cancelled',cancellation_reason=why where id=r.id;
   elsif action='approve' and r.state='confirmed' and r.desk_status='pending' then
     update bookey_private.reservations set desk_status='approved' where id=r.id;
   elsif action in ('cancel','decline') and r.state in ('held','confirmed','walk_in') and why is not null
     and coalesce(r.desk_status,'') not in ('checked_in','no_show') and (action='cancel' or r.desk_status='pending') then
     update bookey_private.reservations set state='cancelled',cancellation_reason=why,
       desk_status=case when action='decline' then 'declined' else desk_status end where id=r.id;
   elsif action='move' and r.state in ('confirmed','walk_in') and coalesce(r.desk_status,'') not in ('checked_in','no_show') then
     perform pg_advisory_xact_lock(hashtextextended('resource:'||resource,0));
     select * into strict q from bookey_private.quote(resource,start_at,(d->>'slots')::int);
     perform bookey_private.release_stale(resource);
     update bookey_private.reservations set resource_id=resource,span=q.occupied,venue_minor=q.amount,fee_minor=q.fee,notice_minutes=q.notice where id=r.id;
   elsif action in ('check_in','no_show') and r.state in ('walk_in','confirmed') and coalesce(r.desk_status,'') in ('','approved')
    and ((action='no_show' and at_time>=lower(r.span)) or (action='check_in' and
       (at_time at time zone 'Asia/Colombo')::date=(lower(r.span) at time zone 'Asia/Colombo')::date)) then
     update bookey_private.reservations set desk_status=case action when 'check_in' then 'checked_in' else 'no_show' end where id=r.id;
   else raise exception using errcode='BK409',message='Action unavailable for reservation'; end if;
 end if;
 response:=jsonb_build_object('id',record_id,'updated',greatest(amount,1));
 insert into bookey_ops.desk_requests values(auth.uid(),op,payload,response);
 insert into bookey_ops.audit(business_id,actor,event,reason) values(v.business_id,auth.uid(),action,why);
 return response;
end $$;
revoke all on function bookey_ops.confirmation_status(),bookey_ops.new_arrival(),bookey_ops.calendar(uuid,date,integer,bigint),
 bookey_ops.desk(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function bookey_ops.calendar(uuid,date,integer,bigint),bookey_ops.desk(uuid,uuid,text,jsonb) to bookey_portal;
