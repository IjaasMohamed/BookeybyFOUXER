-- WO05B: explicit party/add-on intent and stable saved duration.
-- Existing signatures remain as legacy unit-priced adapters; committed replay precedes current configuration.
create or replace function bookey_private.quote(p_resource uuid,p_start timestamptz,p_slots integer)
returns table(occupied tstzrange,amount bigint,fee integer,notice integer)
language plpgsql set search_path='' as $$
declare q jsonb;
begin
 q:=bookey_private.quote_configured(p_resource,p_start,p_slots,null,'[]');
 occupied:=tstzrange((q->>'start')::timestamptz,(q->>'end')::timestamptz,'[)');
 amount:=(q->>'venueMinor')::bigint;fee:=(q->>'feeMinor')::integer;
 select v.change_notice_minutes into notice from public.venues v join public.resources r on r.venue_id=v.id where r.id=p_resource;
 return next;
end $$;

create or replace function bookey_private.create_hold(p_key uuid,p_hash text,p_phone text,p_ip text,p_customer uuid,
  p_resource uuid,p_start timestamptz,p_slots integer,p_players integer,p_addons jsonb,p_duration integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r bookey_private.reservations; q jsonb; payload jsonb; new_id uuid; at_time timestamptz;
begin
  perform bookey_private.lock_booking_resource(p_resource);
  if p_key is null or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_phone is null
    or p_phone !~ '^[0-9a-f]{64}$' or p_ip is null or p_ip !~ '^[0-9a-f]{64}$' then
    raise exception using errcode='BK400',message='invalid_identity';
  end if;
  payload:=jsonb_build_array(p_resource,extract(epoch from p_start),p_slots,p_phone,p_customer);
  if p_players is not null or p_addons<>'[]'::jsonb or p_duration is not null then payload:=payload||jsonb_build_array(p_players,p_addons,p_duration); end if;
  perform pg_advisory_xact_lock(hashtextextended('create:'||p_key,0));
  select * into r from bookey_private.reservations where create_key=p_key for update;
  if found then
    if r.create_payload<>payload or r.manage_hash<>p_hash then
      raise exception using errcode='BK409',message='key_reused'; end if;
    if r.state='held' and r.expires_at<=bookey_private.booking_now() then
      update bookey_private.reservations set state='expired' where id=r.id returning * into r; end if;
    return bookey_private.receipt(r);
  end if;
  if p_duration is null and (p_players is not null or p_addons<>'[]'::jsonb) then
    raise exception using errcode='BK422',message='duration_required'; end if;
  if p_duration is not null and (p_duration<1 or p_duration<>(select v.slot_minutes*p_slots from public.venues v join public.resources u on u.venue_id=v.id where u.id=p_resource)) then
    raise exception using errcode='BK409',message='configuration_changed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('phone:'||p_phone,0));
  perform pg_advisory_xact_lock(hashtextextended('ip:'||p_ip,0));
  perform pg_advisory_xact_lock(hashtextextended('resource:'||p_resource,0));
  q:=bookey_private.quote_configured(p_resource,p_start,p_slots,p_players,p_addons);
  perform bookey_private.release_stale(p_resource);
  at_time:=bookey_private.booking_now();
  if (select count(*) from bookey_private.reservations where state='held' and expires_at>at_time and phone_hash=p_phone)>=2
    or (select count(*) from bookey_private.reservations where state='held' and expires_at>at_time and ip_hash=p_ip)>=5 then
    raise exception using errcode='BK429',message='hold_limit';
  end if;
  new_id:=bookey_private.claim_inventory(p_resource,p_start,p_slots,'held');
  update bookey_private.reservations set create_key=p_key,create_payload=payload,manage_hash=p_hash,
    customer_id=p_customer,phone_hash=p_phone,ip_hash=p_ip,venue_minor=(q->>'venueMinor')::bigint,fee_minor=(q->>'feeMinor')::integer,
    party_size=p_players,addon_lines=q->'addons',price_components=q->'components',
    notice_minutes=(select v.change_notice_minutes from public.venues v join public.resources u on u.venue_id=v.id where u.id=p_resource),expires_at=least(at_time+interval '10 minutes',p_start)
    where id=new_id returning * into r;
  return bookey_private.receipt(r);
end $$;

create or replace function bookey_private.create_hold(p_key uuid,p_hash text,p_phone text,p_ip text,p_customer uuid,
 p_resource uuid,p_start timestamptz,p_slots integer) returns jsonb
language sql volatile security definer set search_path='' as $$
 select bookey_private.create_hold(p_key,p_hash,p_phone,p_ip,p_customer,p_resource,p_start,p_slots,null,'[]',null)
$$;
create function bookey_private.customer_hold(k uuid,token text,phone text,ip text,customer uuid,unit uuid,starts timestamptz,
 slots integer,players integer,selections jsonb,requested_duration integer) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if customer is null then raise exception using errcode='BK403',message='verification_required'; end if;
 perform bookey_private.lock_booking_resource(unit);
 perform pg_advisory_xact_lock(hashtextextended('create:'||k,0));
 if requested_duration is null and not exists(select from bookey_private.reservations where create_key=k and manage_hash=token) then
  raise exception using errcode='BK422',message='duration_required'; end if;
 return bookey_private.create_hold(k,token,phone,ip,customer,unit,starts,slots,players,selections,requested_duration);
end $$;
create or replace function bookey_private.guest_hold(k uuid,token text,phone text,ip text,unit uuid,starts timestamptz,
 slots integer,cid uuid,sess text,code text,players integer,selections jsonb,requested_duration integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare challenge bookey_private.guest_challenges; receipt jsonb; t timestamptz := bookey_private.booking_now();
begin
 perform bookey_private.lock_booking_resource(unit);
 select * into challenge from bookey_private.guest_challenges where id=cid and session_hash=sess and phone_hash=phone for update;
 if not found then return null; end if;
 if challenge.hold_key is null then
  if code is null then return null; end if;
  if challenge.attempts>=5 or t>=challenge.issued_at+interval '5 minutes' then return null; end if;
  if code is distinct from challenge.code_hash then
   update bookey_private.guest_challenges set attempts=attempts+1 where id=cid;
   return null;
  end if;
  if starts<t+interval '10 minutes' then raise exception using errcode='BK422',message='not_bookable'; end if;
  update bookey_private.guest_challenges set hold_key=k where id=cid;
 elsif challenge.hold_key<>k then return null;
 end if;
 if requested_duration is null and not exists(select from bookey_private.reservations where create_key=k and manage_hash=token) then
  raise exception using errcode='BK422',message='duration_required'; end if;
 receipt:=bookey_private.create_hold(k,token,phone,ip,null,unit,starts,slots,players,selections,requested_duration);
 return receipt||jsonb_build_object('serverTime',t);
end $$;

create or replace function bookey_private.guest_hold(k uuid,token text,phone text,ip text,unit uuid,starts timestamptz,
 slots integer,cid uuid,sess text,code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare challenge bookey_private.guest_challenges; receipt jsonb; t timestamptz := bookey_private.booking_now();
begin
 select * into challenge from bookey_private.guest_challenges where id=cid and session_hash=sess and phone_hash=phone for update;
 if not found then return null; end if;
 if challenge.hold_key is null then
  if code is null then return null; end if;
  if challenge.attempts>=5 or t>=challenge.issued_at+interval '5 minutes' then return null; end if;
  if code is distinct from challenge.code_hash then
   update bookey_private.guest_challenges set attempts=attempts+1 where id=cid;
   return null;
  end if;
  if starts<t+interval '10 minutes' then raise exception using errcode='BK422',message='not_bookable'; end if;
  update bookey_private.guest_challenges set hold_key=k where id=cid;
 elsif challenge.hold_key<>k then return null;
 end if;
 receipt:=bookey_private.create_hold(k,token,phone,ip,null,unit,starts,slots);
 return receipt||jsonb_build_object('serverTime',t);
end $$;
create or replace function bookey_private.receipt(r bookey_private.reservations) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('id',r.id,'state',r.state,'desk',r.desk_status,'resource',r.resource_id,
  'endReason',case when r.cancellation_reason='Venue closed by owner' then 'venue_closed' end,
  'venue',r.venue_id,'venueName',v.name,'resourceName',u.name,'demo',r.is_demo,
  'start',lower(r.span),'end',upper(r.span),'expiresAt',r.expires_at,
  'changeBefore',lower(r.span)-make_interval(mins=>r.notice_minutes),'slotCount',case when r.slot_minutes_snapshot is not null then extract(epoch from(upper(r.span)-lower(r.span)))/(r.slot_minutes_snapshot*60) end,
  'durationMinutes',extract(epoch from(upper(r.span)-lower(r.span)))/60,'slotMinutes',r.slot_minutes_snapshot,
  'players',r.party_size,'addons',r.addon_lines,'components',r.price_components,'policy',r.policy_snapshot,
  'baseMinor',coalesce(r.venue_minor,0)-(select coalesce(sum((x->>'totalMinor')::bigint),0) from jsonb_array_elements(r.addon_lines) x),
  'addonsMinor',(select coalesce(sum((x->>'totalMinor')::bigint),0) from jsonb_array_elements(r.addon_lines) x),
  'quote',jsonb_build_object('currency','LKR','demo',r.is_demo,
   'base',coalesce(r.venue_minor,0)-(select coalesce(sum((x->>'totalMinor')::bigint),0) from jsonb_array_elements(r.addon_lines) x),
   'addons',(select coalesce(sum((x->>'totalMinor')::bigint),0) from jsonb_array_elements(r.addon_lines) x),
   'tax',0,'serviceFee',coalesce(r.fee_minor,0),'total',coalesce(r.venue_minor,0)+coalesce(r.fee_minor,0),
   'dueNow',0,'dueAtVenue',coalesce(r.venue_minor,0)+coalesce(r.fee_minor,0)),'venueMinor',r.venue_minor,'feeMinor',r.fee_minor,
  'noticeMinutes',r.notice_minutes,'currency','LKR','payment',bookey_private.payment_summary(r),
  'qrPayload',case when r.state in ('confirmed','walk_in') then 'bookey:booking:'||r.id end)
 from public.venues v join public.resources u on u.venue_id=v.id
 where v.id=r.venue_id and u.id=r.resource_id
$$;
create or replace function public.bookey_manual(p_key uuid,p_resource uuid,p_start timestamptz,p_slots integer,p_kind text,p_players integer,p_addons jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare resource public.resources; r bookey_private.reservations; payload jsonb; new_id uuid; q jsonb;
begin
  if p_key is null or p_kind is null or p_kind not in ('walk_in','closure') then
    raise exception using errcode='BK400',message='invalid_manual'; end if;
  perform bookey_private.lock_booking_resource(p_resource);
  select * into resource from public.resources where id=p_resource;
  if not found or not (bookey_private.manages(resource.business_id) or
    bookey_private.assigned(resource.business_id,resource.venue_id,true)) then
    raise exception using errcode='BK403',message='forbidden'; end if;
  perform 1 from public.businesses where id=resource.business_id and status='active' and approval='approved' for share;
  if not found then raise exception using errcode='BK404',message='unavailable'; end if;
  payload:=jsonb_build_array('manual',auth.uid(),p_kind,p_resource,extract(epoch from p_start),p_slots);
  if p_players is not null or p_addons<>'[]'::jsonb then payload:=payload||jsonb_build_array(p_players,p_addons); end if;
  perform pg_advisory_xact_lock(hashtextextended('create:'||p_key,0));
  select * into r from bookey_private.reservations where create_key=p_key;
  if found then
    if r.create_payload is distinct from payload then raise exception using errcode='BK409',message='key_reused'; end if;
    return bookey_private.receipt(r);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('resource:'||p_resource,0));
  if p_kind='walk_in' then
    q:=bookey_private.quote_configured(p_resource,p_start,p_slots,p_players,p_addons);
  else
    if p_start<=bookey_private.booking_now() then raise exception using errcode='BK422',message='not_bookable'; end if;
    if p_players is not null or p_addons<>'[]'::jsonb then raise exception using errcode='BK400',message='invalid_manual'; end if;
    q:='{}';
  end if;
  perform bookey_private.release_stale(p_resource);
  new_id:=bookey_private.claim_inventory(p_resource,p_start,p_slots,p_kind);
  update bookey_private.reservations set create_key=p_key,create_payload=payload,
    venue_minor=(q->>'venueMinor')::bigint,fee_minor=(q->>'feeMinor')::integer,
    party_size=p_players,addon_lines=coalesce(q->'addons','[]'),price_components=coalesce(q->'components','[]')
    where id=new_id returning * into r;
  return bookey_private.receipt(r);
end $$;

create function bookey_private.owner_quote(vid uuid,rid uuid,starts timestamptz,slots integer,players integer,selections jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare q jsonb; occupied tstzrange;
begin
 perform bookey_private.schedule_access(vid);
 if not exists(select from public.resources where id=rid and venue_id=vid) then
  raise exception using errcode='BK403',message='Access denied'; end if;
 if players is null then raise exception using errcode='BK422',message='capacity_exceeded'; end if;
 q:=bookey_private.quote_configured(rid,starts,slots,players,selections);
 occupied:=tstzrange((q->>'start')::timestamptz,(q->>'end')::timestamptz+
  make_interval(mins=>(q->'policy'->>'bufferMinutes')::integer),'[)');
 perform bookey_private.release_stale(rid);
 if exists(select from bookey_private.reservations r where r.resource_id=rid
  and (r.state in ('confirmed','walk_in','closure') or (r.state='held' and r.expires_at>bookey_private.booking_now()))
  and r.busy_span && occupied) then raise exception using errcode='BK409',message='slot_conflict'; end if;
 q:=q||jsonb_build_object('pricing','configured_hourly');
 return (q-'revision')||jsonb_build_object('revision',md5((q-'revision')::text));
end $$;
create or replace function bookey_private.owner_quote(vid uuid,rid uuid,starts timestamptz,slots integer,players integer)
returns jsonb language sql volatile security definer set search_path='' as $$
 select bookey_private.owner_quote(vid,rid,starts,slots,players,'[]')
$$;
create function bookey_ops.owner_quote(vid uuid,rid uuid,starts timestamptz,slots integer,players integer,selections jsonb)
returns jsonb language sql volatile security definer set search_path='' as $$
 select bookey_private.owner_quote(vid,rid,starts,slots,players,selections)
$$;

create function bookey_ops.owner_booking(vid uuid,op uuid,rid uuid,starts timestamptz,slots integer,
 customer_name text,phone text,players integer,requests text,channel text,quote_revision text,selections jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare prior bookey_private.owner_requests; payload text; quote jsonb; receipt jsonb; bid uuid;
begin
 perform bookey_private.schedule_access(vid);
 perform bookey_private.lock_venue(vid);
 if op is null or quote_revision is null or quote_revision !~ '^[0-9a-f]{32}$' or customer_name is null or length(trim(customer_name)) not between 1 and 120
  or phone is null or phone !~ '^\+94[0-9]{9}$' or requests is null or length(requests)>1000
  or channel is null or channel not in ('walk_in','phone') then
  raise exception using errcode='BK400',message='invalid_customer_details'; end if;
 payload:=md5(jsonb_build_array('owner_booking',vid,rid,extract(epoch from starts),slots,trim(customer_name),phone,players,requests,channel,quote_revision)::text);
 if selections<>'[]'::jsonb then payload:=md5(jsonb_build_array(payload,selections)::text); end if;
 perform pg_advisory_xact_lock(hashtextextended('owner-op:'||auth.uid()||':'||op,0));
 select * into prior from bookey_private.owner_requests where actor=auth.uid() and operation=op;
 if found then
  if prior.response->>'abandoned'='true' then raise exception using errcode='BK409',message='operation_abandoned'; end if;
  if prior.venue_id<>vid or prior.payload_hash<>payload then raise exception using errcode='BK409',message='key_reused'; end if;
  return prior.response;
 end if;
 quote:=bookey_private.owner_quote(vid,rid,starts,slots,players,selections);
 if quote->>'revision'<>quote_revision then raise exception using errcode='BK409',message='quote_changed'; end if;
 -- Both channels are manual reserved inventory, not a record of arrival.
 receipt:=public.bookey_manual(op,rid,starts,slots,'walk_in',players,selections);
 bid:=(receipt->>'id')::uuid;
 insert into bookey_private.booking_details(booking_id,supplied_name,supplied_phone,players,requests,channel,created_by)
 values(bid,trim(customer_name),phone,players,requests,channel,auth.uid());
 insert into bookey_ops.audit(business_id,actor,event,reason)
 select business_id,auth.uid(),'owner booking created',channel from public.venues where id=vid;
 receipt:=jsonb_build_object('booking',bid,'resource',rid,'day',(starts at time zone 'Asia/Colombo')::date,'quote',quote);
 insert into bookey_private.owner_requests values(auth.uid(),op,vid,payload,receipt);
 return receipt;
end $$;
create or replace function bookey_ops.owner_booking(vid uuid,op uuid,rid uuid,starts timestamptz,slots integer,
 customer_name text,phone text,players integer,requests text,channel text,quote_revision text) returns jsonb
language sql volatile security definer set search_path='' as $$
 select bookey_ops.owner_booking(vid,op,rid,starts,slots,customer_name,phone,players,requests,channel,quote_revision,'[]')
$$;

create function bookey_private.configured_availability(rid uuid,day date,slots integer,players integer,selections jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v public.venues; cap integer; item record; q jsonb; status text; listed jsonb:='[]'; wanted integer; party_required boolean;
begin
 if day is null or not isfinite(day) then raise exception using errcode='BK400',message='invalid_interval'; end if;
 if not bookey_private.public_resource(rid) then
  return jsonb_build_object('slots','[]'::jsonb,'policy',null,'addons','[]'::jsonb); end if;
 perform bookey_private.lock_booking_resource(rid);
 select x.* into strict v from public.venues x join public.resources r on r.venue_id=x.id where r.id=rid;
 select capacity into cap from public.resources where id=rid;
 wanted:=coalesce(slots,v.min_booking_slots);
 party_required:=exists(select from public.price_rules r where r.resource_id=rid and r.is_published and r.basis='player_hour'
  and r.valid_from<(day+1)::timestamp at time zone 'Asia/Colombo'
  and (r.valid_until is null or r.valid_until>day::timestamp at time zone 'Asia/Colombo'))
  or exists(select from public.venue_addons a where a.venue_id=v.id and a.enabled and a.basis='player'
   and exists(select from jsonb_array_elements(selections) x where x->>'id'=a.id::text));
 for item in select * from public.bookey_occupancy(rid,day) loop
  status:=item.occupancy;
  if status='free' then
   begin
    q:=bookey_private.quote_configured(rid,item.slot_start,wanted,players,selections);
    if exists(select from bookey_private.reservations r where r.resource_id=rid
     and (r.state in ('confirmed','walk_in','closure') or (r.state='held' and r.expires_at>bookey_private.booking_now()))
     and r.busy_span && tstzrange(item.slot_start,(q->>'end')::timestamptz+make_interval(mins=>v.buffer_minutes),'[)'))
    then status:='unavailable'; end if;
   exception when sqlstate 'BK400' or sqlstate 'BK409' or sqlstate 'BK422' or sqlstate 'BK404' then status:='unavailable';
   end;
  end if;
  listed:=listed||jsonb_build_array(jsonb_build_object('slot_start',item.slot_start,'slot_end',item.slot_start+make_interval(mins=>wanted*v.slot_minutes),'occupancy',status));
 end loop;
 return jsonb_build_object('slots',listed,'requestedSlots',wanted,'requiresPlayers',party_required,
  'policy',jsonb_build_object('slotMinutes',v.slot_minutes,'minSlots',v.min_booking_slots,'maxSlots',v.max_booking_slots,'bufferMinutes',v.buffer_minutes,'capacity',cap),
  'addons',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'description',a.description,'unitMinor',a.unit_minor,
   'basis',a.basis,'maxQuantity',a.max_quantity) order by a.name,a.id) from public.venue_addons a where a.venue_id=v.id and a.enabled),'[]'));
end $$;
create function bookey_ops.owner_options(vid uuid,rid uuid,day date,from_at timestamptz,to_at timestamptz,slots integer,players integer,selections jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v public.venues; available jsonb; choices jsonb; low timestamptz; high timestamptz;
begin
 perform bookey_private.schedule_access(vid);
 if not exists(select from public.resources where id=rid and venue_id=vid) then
  raise exception using errcode='BK403',message='Access denied'; end if;
 select * into strict v from public.venues where id=vid;
 low:=coalesce(from_at,day::timestamp at time zone 'Asia/Colombo');
 high:=coalesce(to_at,(day+1)::timestamp at time zone 'Asia/Colombo');
 if day is null or not isfinite(day) or low>=high or high-low>interval '1 day' then
  raise exception using errcode='BK400',message='invalid_interval'; end if;
 available:=bookey_private.configured_availability(rid,day,slots,players,selections);
 select coalesce(jsonb_agg(jsonb_build_object('start',x->'slot_start','end',x->'slot_end') order by x->>'slot_start'),'[]') into choices
  from jsonb_array_elements(available->'slots') x where x->>'occupancy'='free' and (x->>'slot_start')::timestamptz>=low
   and (x->>'slot_end')::timestamptz+make_interval(mins=>v.buffer_minutes)<=high;
 return available||jsonb_build_object('resource',rid,'day',day,'starts',choices,'minSlots',v.min_booking_slots,
  'maxSlots',v.max_booking_slots,'slotMinutes',v.slot_minutes,'capacity',available->'policy'->'capacity','addonsSupported',true,'pricing','configured_hourly');
end $$;
create or replace function bookey_ops.owner_options(vid uuid,rid uuid,day date,from_at timestamptz,to_at timestamptz)
returns jsonb language sql volatile security definer set search_path='' as $$
 select bookey_ops.owner_options(vid,rid,day,from_at,to_at,null,1,'[]')
$$;

create function bookey_private.quote_move(r bookey_private.reservations,rid uuid,starts timestamptz) returns jsonb
language plpgsql set search_path='' as $$
declare q jsonb; duration integer; buffer integer; players integer;
begin
 if not exists(select from public.resources where id=rid and venue_id=r.venue_id) then
  raise exception using errcode='BK422',message='different_venue'; end if;
 duration:=round(extract(epoch from(upper(r.span)-lower(r.span)))/60)::integer;
 buffer:=coalesce(r.buffer_minutes_snapshot,round(extract(epoch from(upper(r.busy_span)-upper(r.span)))/60)::integer);
 players:=r.party_size;
 q:=bookey_private.quote_duration(rid,starts,duration,players,'[]',r.addon_lines,r.fee_minor,buffer);
 q:=q||jsonb_build_object('savedDurationMinutes',duration,'collectedMinor',bookey_private.payment_summary(r)->'collectedMinor',
  'refundDueMinor',greatest((bookey_private.payment_summary(r)->>'collectedMinor')::numeric-(q->>'totalMinor')::numeric,0)::bigint::text);
 return (q-'revision')||jsonb_build_object('revision',md5((q-'revision')::text));
end $$;
create function bookey_private.move_quote(bid uuid,capability text,rid uuid,starts timestamptz) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r bookey_private.reservations; q jsonb; locked uuid;
begin
 select * into r from bookey_private.reservations where id=bid and manage_hash=capability;
 if not found then raise exception using errcode='BK404',message='unknown_booking'; end if;
 perform bookey_private.lock_venue(r.venue_id);
 perform pg_advisory_xact_lock(hashtextextended('manage:'||bid,0));
 for locked in select distinct x from unnest(array[r.resource_id,rid]) x where x is not null order by x loop
  perform pg_advisory_xact_lock(hashtextextended('resource:'||locked,0));
 end loop;
 select * into strict r from bookey_private.reservations where id=bid for update;
 if r.state not in ('held','confirmed') or coalesce(r.desk_status,'') in ('checked_in','no_show','completed') then
  raise exception using errcode='BK409',message='invalid_transition'; end if;
 if r.state='held' and r.expires_at<=bookey_private.booking_now() then raise exception using errcode='BK409',message='invalid_transition'; end if;
 if r.state='confirmed' and lower(r.span)-make_interval(mins=>r.notice_minutes)<bookey_private.booking_now() then
  raise exception using errcode='BK403',message='policy_window'; end if;
 q:=bookey_private.quote_move(r,rid,starts);
 if exists(select from bookey_private.reservations x where x.resource_id=rid and x.id<>bid
  and (x.state in ('confirmed','walk_in','closure') or (x.state='held' and x.expires_at>bookey_private.booking_now()))
  and x.busy_span&&tstzrange(starts,(q->>'end')::timestamptz+make_interval(mins=>(q->'policy'->>'bufferMinutes')::integer),'[)')) then
  raise exception using errcode='BK409',message='slot_conflict'; end if;
 return q;
end $$;
create or replace function bookey_private.manage_booking(p_id uuid,p_hash text,p_key uuid,p_action text,
  p_resource uuid,p_start timestamptz,p_slots integer,p_revision text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r bookey_private.reservations; q jsonb; prior jsonb; payload jsonb; at_time timestamptz; rid uuid;
begin
  if p_key is null or p_action is null or p_action not in ('confirm','cancel','move') then
    raise exception using errcode='BK400',message='invalid_action'; end if;
  select * into r from bookey_private.reservations where id=p_id and manage_hash=p_hash;
  if not found then raise exception using errcode='BK404',message='unknown_booking'; end if;
  perform bookey_private.lock_venue(r.venue_id);
  if p_action='move' and not exists(select from public.resources where id=p_resource and venue_id=r.venue_id) then
   raise exception using errcode='BK422',message='different_venue'; end if;
  perform pg_advisory_xact_lock(hashtextextended('manage:'||p_id,0));
  select * into r from bookey_private.reservations where id=p_id and manage_hash=p_hash;
  if not found then raise exception using errcode='BK404',message='unknown_booking'; end if;
  -- Take resource locks in a single order before locking any reservation row.
  for rid in select distinct x from unnest(array[r.resource_id,p_resource]) x where x is not null order by x loop
    perform pg_advisory_xact_lock(hashtextextended('resource:'||rid,0));
  end loop;
  select * into strict r from bookey_private.reservations where id=p_id for update;
  at_time:=bookey_private.booking_now();
  if r.state='held' and r.expires_at<=at_time then
    update bookey_private.reservations set state='expired' where id=p_id returning * into r;
  end if;
  if r.state='expired' then return bookey_private.receipt(r); end if;
  payload:=jsonb_build_array(p_action,p_resource,extract(epoch from p_start),p_slots);
  if p_revision is not null then payload:=payload||jsonb_build_array(p_revision); end if;
  select o.payload into prior from bookey_private.booking_operations o where o.booking_id=p_id and o.request_key=p_key;
  if found then
    if prior<>payload then raise exception using errcode='BK409',message='key_reused'; end if;
    return bookey_private.receipt(r);
  end if;
  if p_action='confirm' and r.state='cancelled' and r.cancellation_reason='Venue closed by owner' then
   raise exception using errcode='BK409',message='venue_closed'; end if;
  if p_action='confirm' then
    if r.state not in ('held','confirmed') then raise exception using errcode='BK409',message='invalid_transition'; end if;
    perform 1 from public.businesses where id=r.business_id and status='active' and approval='approved' for share;
    if not found then raise exception using errcode='BK403',message='inactive'; end if;
    if r.state='held' and not bookey_private.pay_at_venue_enabled(r.business_id,r.is_demo) then
      raise exception using errcode='BK422',message='pay_at_venue_disabled'; end if;
    update bookey_private.reservations set state='confirmed' where id=p_id returning * into r;
  else
    if r.state not in ('held','confirmed') or coalesce(r.desk_status,'') in ('checked_in','no_show','completed') then raise exception using errcode='BK409',message='invalid_transition'; end if;
    if r.state='confirmed' and lower(r.span)-make_interval(mins=>r.notice_minutes)<at_time then
      raise exception using errcode='BK403',message='policy_window'; end if;
    if p_action='cancel' then
      update bookey_private.reservations set state='cancelled' where id=p_id returning * into r;
    else
      if not exists (select from public.resources where id=p_resource and venue_id=r.venue_id) then
        raise exception using errcode='BK422',message='different_venue'; end if;
      q:=bookey_private.quote_move(r,p_resource,p_start);
      if p_revision is not null and p_revision<>q->>'revision' then raise exception using errcode='BK409',message='quote_changed'; end if;
      perform bookey_private.release_stale(p_resource);
      update bookey_private.reservations set resource_id=p_resource,span=tstzrange(p_start,(q->>'end')::timestamptz,'[)'),
        venue_minor=(q->>'venueMinor')::bigint,price_components=q->'components',
        expires_at=least(expires_at,p_start) where id=p_id returning * into r;
    end if;
  end if;
  insert into bookey_private.booking_operations values(p_id,p_key,payload);
  return bookey_private.receipt(r);
end $$;
create or replace function bookey_private.manage_booking(p_id uuid,p_hash text,p_key uuid,p_action text,
 p_resource uuid default null,p_start timestamptz default null,p_slots integer default null) returns jsonb
language sql volatile security definer set search_path='' as $$
 select bookey_private.manage_booking(p_id,p_hash,p_key,p_action,p_resource,p_start,p_slots,null)
$$;
create or replace function bookey_ops.desk(vid uuid,op uuid,action text,d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v public.venues; r bookey_private.reservations; q jsonb; record_id uuid; resource uuid; start_at timestamptz;
 prior bookey_ops.desk_requests; payload jsonb:=jsonb_build_array(vid,action,d); why text:=nullif(trim(d->>'reason'),'');
 response jsonb; at_time timestamptz:=bookey_private.booking_now(); target uuid; amount integer:=0;
begin
 perform bookey_private.lock_venue(vid);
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
   perform pg_advisory_xact_lock(hashtextextended('manage:'||((d->>'booking')::uuid)::text,0));
   select * into r from bookey_private.reservations where id=(d->>'booking')::uuid and venue_id=vid;
   if not found then raise exception using errcode='BK403',message='Access denied'; end if;
   for target in select distinct x from unnest(array[r.resource_id,resource]) x where x is not null order by x loop
    perform pg_advisory_xact_lock(hashtextextended('resource:'||target,0));
   end loop;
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
     and coalesce(r.desk_status,'') not in ('checked_in','no_show','completed') and (action='cancel' or r.desk_status='pending') then
     update bookey_private.reservations set state='cancelled',cancellation_reason=why,
       desk_status=case when action='decline' then 'declined' else desk_status end where id=r.id;
   elsif action='move' and r.state in ('confirmed','walk_in') and coalesce(r.desk_status,'') not in ('checked_in','no_show','completed') then
     perform pg_advisory_xact_lock(hashtextextended('resource:'||resource,0));
     q:=bookey_private.quote_move(r,resource,start_at);
     if d ? 'quoteRevision' and d->>'quoteRevision'<>q->>'revision' then raise exception using errcode='BK409',message='quote_changed'; end if;
     perform bookey_private.release_stale(resource);
     update bookey_private.reservations set resource_id=resource,span=tstzrange(start_at,(q->>'end')::timestamptz,'[)'),venue_minor=(q->>'venueMinor')::bigint,price_components=q->'components' where id=r.id;
   elsif action='complete' and r.state in ('walk_in','confirmed') and r.desk_status in ('checked_in','completed')
     and at_time>=lower(r.span) then
     if r.desk_status<>'completed' then
       update bookey_private.reservations set desk_status='completed',completed_at=at_time,completed_by=auth.uid() where id=r.id;
     end if;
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
create or replace function bookey_ops.booking_detail(vid uuid,bid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r bookey_private.reservations; supplied bookey_private.booking_details; can_work boolean; owner_ok boolean; at_time timestamptz:=bookey_private.booking_now();
begin
 select * into r from bookey_private.reservations where id=bid and venue_id=vid;
 if not found or not (bookey_private.owns(r.business_id) or bookey_private.assigned(r.business_id,vid)) then
  raise exception using errcode='BK403',message='Access denied'; end if;
 owner_ok:=bookey_private.owns(r.business_id);
 can_work:=owner_ok or bookey_private.assigned(r.business_id,vid,true);
 select * into supplied from bookey_private.booking_details where booking_id=bid;
 return bookey_private.calendar_row(r)||jsonb_build_object(
  'customer',case when can_work then jsonb_build_object('kind',case when supplied.booking_id is not null then 'Supplied by venue; not verified' when r.customer_id is not null then 'Registered customer'
    when r.phone_hash is not null then 'Guest; verification not recorded' else 'Not recorded' end,'name',supplied.supplied_name,'contact',supplied.supplied_phone,'league',null,'provenance',supplied.contact_provenance) else null end,
  'createdBy',case when can_work then supplied.created_by end,'players',case when can_work then coalesce(r.party_size,supplied.players) end,
  'requests',case when can_work then supplied.requests end,
  'channel',case when supplied.booking_id is not null then supplied.channel when r.create_payload->>0='manual' then 'Venue desk' when r.manage_hash is not null then 'Online' else 'Not recorded' end,
  'addons',case when can_work then r.addon_lines end,'components',case when can_work then r.price_components end,'policy',r.policy_snapshot,
  'durationMinutes',extract(epoch from(upper(r.span)-lower(r.span)))/60,'slotMinutes',r.slot_minutes_snapshot,
  'venueMinor',r.venue_minor::text,'feeMinor',r.fee_minor::text,
  'baseMinor',(coalesce(r.venue_minor,0)-(select coalesce(sum((x->>'totalMinor')::bigint),0) from jsonb_array_elements(r.addon_lines) x))::text,'completedBy',case when can_work then r.completed_by end,
  'delivery',jsonb_build_object('message','not_configured','receipt','not_configured'),
  'actions',jsonb_build_object(
   'note',can_work,
   'approve',can_work and r.state='confirmed' and r.desk_status='pending',
   'complete',can_work and r.state in ('confirmed','walk_in') and r.desk_status='checked_in' and at_time>=lower(r.span),
   'check_in',can_work and r.state in ('confirmed','walk_in') and coalesce(r.desk_status,'') in ('','approved')
     and (at_time at time zone 'Asia/Colombo')::date=(lower(r.span) at time zone 'Asia/Colombo')::date,
   'no_show',can_work and r.state in ('confirmed','walk_in') and coalesce(r.desk_status,'') in ('','approved') and at_time>=lower(r.span),
   'move',can_work and r.state in ('confirmed','walk_in') and coalesce(r.desk_status,'') not in ('checked_in','no_show','completed'),
   'cancel',can_work and r.state in ('held','confirmed','walk_in') and coalesce(r.desk_status,'') not in ('checked_in','no_show','completed'),
   'unblock',can_work and r.state='closure'),
  'payments',case when owner_ok then coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'kind',p.kind,
    'amountMinor',p.amount_minor::text,'method',p.method,'reference',p.reference,'recordedAt',p.recorded_at) order by p.recorded_at,p.id)
    from bookey_private.payment_entries p where p.booking_id=bid),'[]') else null end,
  'history',coalesce((select jsonb_agg(jsonb_build_object('event',h.event,'at',h.recorded_at,
    'actor',case when can_work then h.actor end,'changes',h.changes) order by h.sequence)
    from bookey_private.reservation_history h where h.booking_id=bid),'[]'));
end $$;

create function bookey_ops.desk_move_quote(vid uuid,bid uuid,rid uuid,starts timestamptz) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r bookey_private.reservations; locked uuid;
begin
 perform bookey_private.schedule_access(vid);
 perform pg_advisory_xact_lock(hashtextextended('manage:'||bid,0));
 select * into r from bookey_private.reservations where id=bid and venue_id=vid;
 if not found then raise exception using errcode='BK403',message='Access denied'; end if;
 for locked in select distinct x from unnest(array[r.resource_id,rid]) x where x is not null order by x loop
  perform pg_advisory_xact_lock(hashtextextended('resource:'||locked,0));
 end loop;
 select * into strict r from bookey_private.reservations where id=bid for update;
 if r.state not in ('confirmed','walk_in') or coalesce(r.desk_status,'') in ('checked_in','no_show','completed') then
  raise exception using errcode='BK409',message='invalid_transition'; end if;
 return bookey_private.quote_move(r,rid,starts);
end $$;
create function bookey_private.move_options(bid uuid,capability text,day date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r bookey_private.reservations; item record; q jsonb; choices jsonb:='[]';
begin
 if day is null or not isfinite(day) then raise exception using errcode='BK400',message='invalid_interval'; end if;
 select * into r from bookey_private.reservations where id=bid and manage_hash=capability;
 if not found then raise exception using errcode='BK404',message='unknown_booking'; end if;
 perform bookey_private.lock_venue(r.venue_id);
 for item in select * from public.bookey_occupancy(r.resource_id,day) where occupancy='free' loop
  begin
   q:=bookey_private.move_quote(bid,capability,r.resource_id,item.slot_start);
   choices:=choices||jsonb_build_array(jsonb_build_object('slot_start',item.slot_start,'slot_end',q->'end','occupancy','free'));
  exception when sqlstate 'BK400' or sqlstate 'BK403' or sqlstate 'BK404' or sqlstate 'BK409' or sqlstate 'BK422' then null;
  end;
 end loop;
 return choices;
end $$;

revoke all on function
 bookey_private.create_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer,integer,jsonb,integer),
 bookey_private.customer_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer,integer,jsonb,integer),
 bookey_private.guest_hold(uuid,text,text,text,uuid,timestamptz,integer,uuid,text,text,integer,jsonb,integer),
 public.bookey_manual(uuid,uuid,timestamptz,integer,text,integer,jsonb),
 bookey_private.owner_quote(uuid,uuid,timestamptz,integer,integer,jsonb),
 bookey_ops.owner_quote(uuid,uuid,timestamptz,integer,integer,jsonb),
 bookey_ops.owner_booking(uuid,uuid,uuid,timestamptz,integer,text,text,integer,text,text,text,jsonb),
 bookey_private.configured_availability(uuid,date,integer,integer,jsonb),
 bookey_ops.owner_options(uuid,uuid,date,timestamptz,timestamptz,integer,integer,jsonb),
 bookey_private.quote_move(bookey_private.reservations,uuid,timestamptz),
 bookey_private.move_quote(uuid,text,uuid,timestamptz),
 bookey_private.manage_booking(uuid,text,uuid,text,uuid,timestamptz,integer,text),
 bookey_ops.desk_move_quote(uuid,uuid,uuid,timestamptz),bookey_private.move_options(uuid,text,date)
 from public,anon,authenticated,bookey_gateway,bookey_portal,bookey_writer;
grant execute on function
 bookey_private.create_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer,integer,jsonb,integer),
 bookey_private.guest_hold(uuid,text,text,text,uuid,timestamptz,integer,uuid,text,text,integer,jsonb,integer),
 bookey_private.quote_move(bookey_private.reservations,uuid,timestamptz),
 bookey_private.manage_booking(uuid,text,uuid,text,uuid,timestamptz,integer,text) to bookey_writer;
grant execute on function
 bookey_private.customer_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer,integer,jsonb,integer),
 bookey_private.guest_hold(uuid,text,text,text,uuid,timestamptz,integer,uuid,text,text,integer,jsonb,integer),
 bookey_private.configured_availability(uuid,date,integer,integer,jsonb),
 bookey_private.move_quote(uuid,text,uuid,timestamptz),
 bookey_private.manage_booking(uuid,text,uuid,text,uuid,timestamptz,integer,text),
 bookey_private.move_options(uuid,text,date) to bookey_gateway;
grant execute on function
 bookey_ops.owner_quote(uuid,uuid,timestamptz,integer,integer,jsonb),
 bookey_ops.owner_booking(uuid,uuid,uuid,timestamptz,integer,text,text,integer,text,text,text,jsonb),
 bookey_ops.owner_options(uuid,uuid,date,timestamptz,timestamptz,integer,integer,jsonb),
 bookey_ops.desk_move_quote(uuid,uuid,uuid,timestamptz) to bookey_portal;

-- Keep both legacy and configured inventory mutations inside the established NOLOGIN writer role.
grant create on schema bookey_private,public to bookey_writer;
alter function bookey_private.create_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer,integer,jsonb,integer) owner to bookey_writer;
alter function bookey_private.manage_booking(uuid,text,uuid,text,uuid,timestamptz,integer,text) owner to bookey_writer;
alter function public.bookey_manual(uuid,uuid,timestamptz,integer,text,integer,jsonb) owner to bookey_writer;
revoke create on schema bookey_private,public from bookey_writer;

-- Legacy signatures are internal adapters. Public first claims must carry an explicit duration.
revoke execute on function bookey_private.customer_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer),
 bookey_private.guest_hold(uuid,text,text,text,uuid,timestamptz,integer,uuid,text,text) from bookey_gateway;
grant create on schema bookey_private to bookey_writer;
alter function bookey_private.customer_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer,integer,jsonb,integer) owner to bookey_writer;
alter function bookey_private.guest_hold(uuid,text,text,text,uuid,timestamptz,integer,uuid,text,text,integer,jsonb,integer) owner to bookey_writer;
revoke create on schema bookey_private from bookey_writer;
