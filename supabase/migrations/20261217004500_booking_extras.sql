-- A plan owns one verified claim. Each item is an ordinary inventory row.
create schema bookey_extra;
revoke all on schema bookey_extra from public,anon,authenticated,bookey_gateway,bookey_portal;
create table bookey_extra.plans(
 id uuid primary key default gen_random_uuid(), venue uuid not null references public.venues,
 operation uuid unique not null, intent text not null, secret text unique not null,
 people int not null check(people between 1 and 32), snapshot jsonb not null, deadline timestamptz not null
);
create table bookey_extra.items(
 plan uuid references bookey_extra.plans, occurrence int not null, ordinal int not null,
 booking uuid unique not null references bookey_private.reservations,
 primary key(plan,occurrence,ordinal)
);
create table bookey_extra.actions(
 scope uuid, operation uuid, payload jsonb not null, result jsonb not null, primary key(scope,operation)
);
create table bookey_extra.invites(
 plan uuid references bookey_extra.plans, seat int, digest text unique not null,
 expires timestamptz not null, revoked boolean default false not null, participant uuid, recipient text not null,
 primary key(plan,seat),unique(plan,participant)
);
create table bookey_extra.allocations(
 entry uuid primary key references bookey_private.payment_entries,plan uuid references bookey_extra.plans,
 seat int not null, reversal uuid unique references bookey_extra.allocations
);
create function bookey_extra.hash(s text) returns text language sql immutable strict set search_path='' as $$
 select encode(sha256(convert_to(s,'UTF8')),'hex')
$$;

-- A resource order chosen by the caller never changes lock order.
create function bookey_extra.lock_units(units uuid[]) returns public.venues language plpgsql set search_path='' as $$
declare v public.venues; u uuid;
begin
 select a.* into v from public.venues a join public.resources r on r.venue_id=a.id where r.id=units[1];
 if v.id is null or cardinality(units) not between 1 and 2 or
   (select count(*) from public.resources where id=any(units) and venue_id=v.id and business_id=v.business_id)<>cardinality(units)
 then raise exception using errcode='BK422',message='different_venue'; end if;
 perform bookey_private.lock_venue(v.id);
 for u in select unnest(units) order by 1 loop
  perform bookey_private.lock_booking_resource(u);
 end loop;
 select * into strict v from public.venues where id=v.id;
 return v;
end $$;

create function bookey_extra.available(rid uuid,starts timestamptz,ends timestamptz,buffer int,excluded uuid default null)
returns boolean language sql set search_path='' as $$
 select starts>=bookey_private.booking_now()+interval '10 minutes' and not exists(
  select from bookey_private.reservations r where r.resource_id=rid and r.id is distinct from excluded
   and (r.state in ('confirmed','walk_in','closure') or (r.state='held' and r.expires_at>bookey_private.booking_now()))
   and r.busy_span && tstzrange(starts,ends+make_interval(mins=>buffer),'[)'))
$$;

create function bookey_extra.preview(d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare units uuid[]:=array(select jsonb_array_elements_text(d->'units')::uuid);
 v public.venues; rid uuid; q jsonb; lines jsonb:='[]'; total numeric:=0; eligible bigint:=0;
 starts timestamptz; weeks int:=(d->>'weeks')::int; slots int:=(d->>'slots')::int;
 players int:=(d->>'players')::int; conflict boolean:=false; fee int; offer jsonb; subtotal bigint;
begin
 v:=bookey_extra.lock_units(units);
 if not coalesce(weeks between 1 and 4 and slots between 1 and 48 and players between 1 and 10000
   and (d->>'people')::int between 1 and 32 and slots*weeks*cardinality(units)<=96
   and (d->>'minutes')::int=slots*v.slot_minutes and isfinite((d->>'start')::timestamptz),false)
 then raise exception using errcode='BK422',message='invalid_interval'; end if;
 for w in 1..weeks loop
  starts:=(((d->>'start')::timestamptz at time zone 'Asia/Colombo')+make_interval(weeks=>w-1)) at time zone 'Asia/Colombo';
  foreach rid in array units loop
   if not bookey_private.public_resource(rid) then raise exception using errcode='BK404',message='unavailable'; end if;
   begin
    q:=bookey_private.quote_configured(rid,starts,slots,players,case when rid=units[1] then d->'addons' else '[]' end);
    -- One fee and one set of add-ons per occurrence, on the first selected unit.
    fee:=case when rid=units[1] then (q->>'feeMinor')::int else 0 end;
    subtotal:=(q->>'venueMinor')::bigint+fee;
    q:=q||jsonb_build_object('feeMinor',fee,'totalMinor',subtotal,'notice',v.change_notice_minutes,
     'free',bookey_extra.available(rid,starts,(q->>'end')::timestamptz,v.buffer_minutes));
    total:=total+subtotal;eligible:=eligible+(q->>'baseMinor')::bigint;
   exception when sqlstate 'BK422' or sqlstate 'BK409' or sqlstate 'BK400' then
    q:=jsonb_build_object('resource',rid,'start',starts,'free',false);
   end;
   conflict:=conflict or not (q->>'free')::boolean;
   lines:=lines||jsonb_build_array(q||jsonb_build_object('week',w,'unit',(select name from public.resources where id=rid)));
  end loop;
 end loop;
 if total>9007199254740991 then raise exception using errcode='BK422',message='quote_overflow'; end if;
 if d->>'voucher' is not null then
  offer:=bookey_extra.offer(v.id,d,eligible);
  lines:=jsonb_set(lines,'{0,venueMinor}',to_jsonb((lines#>>'{0,venueMinor}')::bigint-(offer->>'discount')::bigint));
  lines:=jsonb_set(lines,'{0,totalMinor}',to_jsonb((lines#>>'{0,totalMinor}')::bigint-(offer->>'discount')::bigint));
  total:=total-(offer->>'discount')::bigint;
 end if;
 q:=jsonb_build_object('venue',v.id,'name',v.name,'lines',lines,'total',total,'conflict',conflict,'offer',offer,
  'people',d->'people','pay',bookey_private.pay_at_venue_enabled(v.business_id,v.is_demo));
 return q||jsonb_build_object('revision',bookey_extra.hash(q::text));
end $$;

create function bookey_extra.shares(pid uuid) returns jsonb language sql set search_path='' as $$
 with amounts as (
  select p.people,sum(case when r.state in ('cancelled','expired') then 0 else r.venue_minor+r.fee_minor end)::bigint total
  from bookey_extra.plans p join bookey_extra.items i on i.plan=p.id join bookey_private.reservations r on r.id=i.booking
  where p.id=pid group by p.people
 ), totals as (
  select a.seat,sum(case e.kind when 'collection' then e.amount_minor else -e.amount_minor end) net
  from bookey_extra.allocations a join bookey_private.payment_entries e on e.id=a.entry where a.plan=pid group by a.seat
 )
 select jsonb_agg(jsonb_build_object('seat',n,'requested',total/people+case when n<=total%people then 1 else 0 end,
  'received',coalesce(net,0),'invited',i.digest is not null and not i.revoked and i.expires>bookey_private.booking_now())
  order by n) from amounts cross join lateral generate_series(1,people) n
  left join totals t on t.seat=n left join bookey_extra.invites i on i.plan=pid and i.seat=n
$$;
create function bookey_extra.summary(pid uuid) returns jsonb language plpgsql set search_path='' as $$
declare p bookey_extra.plans; lines jsonb; status text;
begin
 select * into strict p from bookey_extra.plans where id=pid;
 select jsonb_agg(bookey_private.receipt(r)||bookey_privacy.terms(r.id)||jsonb_build_object('week',i.occurrence) order by i.occurrence,i.ordinal),
  case when bool_and(r.state='confirmed') then 'confirmed'
   when bool_and(r.state='held') and p.deadline>bookey_private.booking_now() then 'held'
   when bool_or(r.state='confirmed') then 'changed'
   when bool_or(r.state in ('held','expired')) then 'expired' else 'cancelled' end
 into lines,status from bookey_extra.items i join bookey_private.reservations r on i.booking=r.id where i.plan=pid;
 return jsonb_build_object('id',pid,'state',status,'snapshot',p.snapshot,'items',lines,
  'expires',p.deadline,'now',bookey_private.booking_now(),'shares',bookey_extra.shares(pid));
end $$;
create function bookey_extra.hold(d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare plan_input jsonb:=d->'selection'; q jsonb; line jsonb; p bookey_extra.plans; bid uuid; rid uuid;
 k uuid:=(d->>'op')::uuid; request_hash text:=bookey_extra.hash((d-'code'-'ip')::text);
 starts timestamptz; slots int:=(plan_input->>'slots')::int; players int:=(plan_input->>'players')::int;
 first_item jsonb; pos int:=0; proof uuid:=(d->>'proof')::uuid; details jsonb:=d->'details';
begin
 if k is null or d->>'secret' is null or d->>'session' is null or proof is null then raise exception using errcode='BK403'; end if;
 perform pg_advisory_xact_lock(hashtextextended('plan:'||k,0));
 select * into p from bookey_extra.plans where operation=k;
 if found then
  if p.intent<>request_hash or p.secret<>d->>'secret' then raise exception using errcode='BK409',message='key_reused'; end if;
  perform bookey_private.lock_venue(p.venue);
  return bookey_extra.summary(p.id);
 end if;
 q:=bookey_extra.preview(plan_input);
 if (q->>'conflict')::boolean or q->>'revision' is distinct from d->>'revision' then
  raise exception using errcode='BK409',message='quote_changed'; end if;
 if not (q->>'pay')::boolean then raise exception using errcode='BK422',message='pay_at_venue_disabled'; end if;
 if d->>'alert' is not null then perform bookey_extra.consume_alert(d); end if;
 for line in select value from jsonb_array_elements(q->'lines') loop
  pos:=pos+1;rid:=(line->>'resource')::uuid;starts:=(line->>'start')::timestamptz;
  if pos=1 then
   first_item:=bookey_private.guest_hold(k,bookey_extra.hash(d->>'secret'),d->>'phone',d->>'ip',rid,starts,slots,
    proof,d->>'session',d->>'code',players,plan_input->'addons',(plan_input->>'minutes')::int);
   if first_item is null then return null; end if;
   bid:=(first_item->>'id')::uuid;
   insert into bookey_extra.plans(venue,operation,intent,secret,people,snapshot,deadline)
    values((q->>'venue')::uuid,k,request_hash,d->>'secret',(plan_input->>'people')::int,q,(first_item->>'expiresAt')::timestamptz)
    returning * into p;
   if q->'offer' <> 'null' then perform bookey_extra.reserve_offer(p); end if;
   update bookey_private.reservations set venue_minor=(line->>'venueMinor')::bigint where id=bid;
  else
   perform bookey_private.release_stale(rid);
   bid:=bookey_private.claim_inventory(rid,starts,slots,'held');
   update bookey_private.reservations set create_key=gen_random_uuid(),create_payload=jsonb_build_array(p.id,pos),
    manage_hash=bookey_extra.hash(p.secret||pos::text),expires_at=p.deadline,venue_minor=(line->>'venueMinor')::bigint,
    fee_minor=(line->>'feeMinor')::int,party_size=players,addon_lines=line->'addons',price_components=line->'components',
    notice_minutes=(line->>'notice')::int where id=bid;
  end if;
  insert into bookey_extra.items values(p.id,(line->>'week')::int,pos,bid);
  insert into bookey_private.booking_details(booking_id,supplied_name,supplied_phone,players,requests,teams,channel)
   values(bid,nullif(trim(details->>'name'),''),details->>'phone',players,coalesce(details->>'requests',''),(details->>'teams')::int,'online');
 end loop;
 if d->>'alert' is not null then update bookey_extra.waits set state='claimed' where link=d->>'alert'; end if;
 return bookey_extra.summary(p.id);
end $$;

-- Exact retries return current facts without reapplying an older operation.
create function bookey_extra.manage(d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare p bookey_extra.plans; op uuid:=(d->>'op')::uuid; cmd text:=d->>'cmd'; previous jsonb;
 w int:=(d->>'week')::int; mode text:=d->>'range'; selected jsonb:='[]'; change jsonb; item record;
 target timestamptz; anchor timestamptz; snap jsonb; rev text; rid uuid; move boolean:=d->>'start' is not null;
begin
 select * into p from bookey_extra.plans where id=(d->>'id')::uuid and secret=d->>'secret';
 if not found then raise exception using errcode='BK404',message='unknown_booking'; end if;
 perform bookey_private.lock_venue(p.venue);
 for rid in select distinct r.resource_id from bookey_extra.items i join bookey_private.reservations r on i.booking=r.id
  where i.plan=p.id order by 1 loop
  perform bookey_private.lock_booking_resource(rid);
  perform bookey_private.release_stale(rid);
 end loop;
 snap:=bookey_extra.summary(p.id);
 if cmd='read' then return snap; end if;
 select payload into previous from bookey_extra.actions where scope=p.id and operation=op;
 if found then
  if previous<>(d-'secret') then raise exception using errcode='BK409',message='key_reused'; end if;
  return snap;
 end if;
 if cmd='confirm' then
  if snap->>'state'<>'held' then raise exception using errcode='BK409',message='invalid_transition'; end if;
  for item in select r.* from bookey_extra.items i join bookey_private.reservations r on i.booking=r.id where i.plan=p.id order by i.ordinal loop
   if not bookey_private.public_resource(item.resource_id) then raise exception using errcode='BK403'; end if;
   change:=bookey_private.confirm_terms(item.id,item.manage_hash,op,(d->>'terms')::int);
   if change->>'state'<>'confirmed' then raise exception using errcode='BK409',message='invalid_transition'; end if;
  end loop;
 elsif cmd in ('previewChange','change') then
  if mode not in ('one','remaining','all') or w not between 1 and 4 or (move and p.snapshot->'offer'<>'null') then
   raise exception using errcode='BK422',message='invalid_action'; end if;
  for item in select r as reservation,r.*,i.occurrence from bookey_extra.items i join bookey_private.reservations r on i.booking=r.id
    where i.plan=p.id and (mode='all' or (mode='remaining' and i.occurrence>=w) or i.occurrence=w)
    and r.state='confirmed' and lower(r.span)>bookey_private.booking_now() order by i.ordinal loop
   if item.desk_status in ('checked_in','no_show','completed') or lower(item.span)-make_interval(mins=>item.notice_minutes)<bookey_private.booking_now()
    then raise exception using errcode='BK403',message='policy_window'; end if;
   anchor:=coalesce(anchor,lower(item.span));
   target:=(d->>'start')::timestamptz+(lower(item.span)-anchor);
   change:=jsonb_build_object('booking',item.id,'week',item.occurrence,'unit',item.resource_id,'from',lower(item.span),
    'before',bookey_private.payment_summary(item.reservation),'to',target);
   if move then
    change:=change||jsonb_build_object('quote',bookey_private.quote_move(item.reservation,item.resource_id,target));
   end if;
   selected:=selected||jsonb_build_array(change);
  end loop;
  if selected='[]' then raise exception using errcode='BK409',message='invalid_transition'; end if;
  rev:=bookey_extra.hash(selected::text);
  if cmd='previewChange' then return jsonb_build_object('changes',selected,'revision',rev); end if;
  if rev is distinct from d->>'revision' then raise exception using errcode='BK409',message='quote_changed'; end if;
  for change in select value from jsonb_array_elements(selected) loop
   perform bookey_private.manage_booking(r.id,r.manage_hash,op,case when move then 'move' else 'cancel' end,
    case when move then r.resource_id end,(change->>'to')::timestamptz,null,change#>>'{quote,revision}')
    from bookey_private.reservations r where r.id=(change->>'booking')::uuid;
  end loop;
 elsif cmd in ('invite','revoke') then
  if snap->>'state'<>'confirmed' or (d->>'seat')::int not between 2 and p.people then raise exception using errcode='BK403'; end if;
  if cmd='invite' then
   insert into bookey_extra.invites(plan,seat,digest,recipient,expires)
    values(p.id,(d->>'seat')::int,d->>'digest',d->>'recipient',bookey_private.booking_now()+interval '24 hours')
    on conflict(plan,seat) do update set digest=excluded.digest,recipient=excluded.recipient,expires=excluded.expires,revoked=false,participant=null;
  else update bookey_extra.invites set revoked=true where plan=p.id and seat=(d->>'seat')::int; end if;
 else raise exception using errcode='BK400',message='invalid_action'; end if;
 insert into bookey_extra.actions values(p.id,op,d-'secret','{}');
 return bookey_extra.summary(p.id);
end $$;
-- The invitation only discloses the bound participant's split. No booking identifiers.
create function bookey_ops.participate(key_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare i bookey_extra.invites; p bookey_extra.plans; uid uuid:=auth.uid();
begin
 perform bookey_customer.request('{"action":"session"}');
 select a.* into p from bookey_extra.plans a join bookey_extra.invites b on b.plan=a.id where b.digest=key_hash;
 if not found then raise exception using errcode='BK403'; end if;
 perform bookey_private.lock_venue(p.venue);
 select * into i from bookey_extra.invites where digest=key_hash for update;
 if not found or i.revoked or i.expires<=bookey_private.booking_now() or (i.participant is not null and i.participant<>uid)
 or not exists(select from auth.users where id=uid and email_confirmed_at is not null and bookey_extra.hash(lower(email))=i.recipient)
 or not exists(select from public.venues v join public.businesses b on b.id=v.business_id where v.id=p.venue and b.status='active')
 or bookey_extra.summary(p.id)->>'state'<>'confirmed' then raise exception using errcode='BK403'; end if;
 update bookey_extra.invites set participant=uid where digest=key_hash;
 return jsonb_build_object('venue',p.snapshot->'name','start',p.snapshot#>'{lines,0,start}',
  'share',bookey_extra.shares(p.id)->(i.seat-1));
end $$;

-- Keep the accepted ledger as the single writer, requiring attribution on plan items.
alter function bookey_ops.record_payment(uuid,uuid,uuid,text,bigint,text,text) set schema bookey_extra;
create function bookey_ops.record_payment(vid uuid,bid uuid,op uuid,kind text,amount bigint,method text,reference text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if exists(select from bookey_extra.items i join bookey_private.reservations r on i.booking=r.id
  where i.booking=bid and r.venue_id=vid and bookey_private.owns(r.business_id))
 then raise exception using errcode='BK422',message='Select a contribution share'; end if;
 return bookey_extra.record_payment(vid,bid,op,kind,amount,method,reference);
end $$;
revoke all on function bookey_ops.record_payment(uuid,uuid,uuid,text,bigint,text,text) from public,anon,authenticated;
grant execute on function bookey_ops.record_payment(uuid,uuid,uuid,text,bigint,text,text) to bookey_portal;

alter function bookey_ops.booking_detail(uuid,uuid) set schema bookey_extra;
create function bookey_ops.booking_detail(vid uuid,bid uuid) returns jsonb language sql security definer set search_path='' as $$
 select bookey_extra.booking_detail(vid,bid)||jsonb_build_object('planItem',exists(select from bookey_extra.items where booking=bid))
$$;
revoke all on function bookey_ops.booking_detail(uuid,uuid) from public,anon,authenticated;
grant execute on function bookey_ops.booking_detail(uuid,uuid) to bookey_portal;

create function bookey_extra.balance(bid uuid,n int) returns bigint language sql set search_path='' as $$
 select coalesce(sum(case when e.kind='collection' then e.amount_minor else -e.amount_minor end),0)::bigint
 from bookey_private.payment_entries e join bookey_extra.allocations a on a.entry=e.id
 where e.booking_id=bid and a.seat=n
$$;
-- Record only money actually collected, under existing owner collection limits.
create function bookey_extra.pay(d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare bid uuid:=(d->>'booking')::uuid; vid uuid:=(d->>'venue')::uuid; op uuid:=(d->>'op')::uuid;
 pid uuid; seat_no int:=(d->>'seat')::int; cents bigint:=(d->>'amount')::bigint;
 entry_id uuid; prior bookey_private.payment_entries; share jsonb; response jsonb;
begin
 select plan into pid from bookey_extra.items where booking=bid;
 if d->>'cmd'='reverse' then
  select * into strict prior from bookey_private.payment_entries where id=(d->>'entry')::uuid and booking_id=bid and kind='collection' for update;
  select seat into strict seat_no from bookey_extra.allocations where entry=prior.id;
  if (pid is not null and prior.amount_minor>bookey_extra.balance(bid,seat_no)) or
   exists(select from bookey_extra.allocations where reversal=prior.id) or
   prior.amount_minor>(select (bookey_private.payment_summary(r)->>'collectedMinor')::bigint from bookey_private.reservations r where r.id=bid and r.venue_id=vid)
  then raise exception using errcode='BK409'; end if;
  insert into bookey_private.payment_entries(booking_id,actor,request_key,kind,amount_minor,method,reference)
   values(bid,auth.uid(),op,'refund',prior.amount_minor,prior.method,d->>'reference') returning id into entry_id;
  insert into bookey_extra.allocations values(entry_id,pid,seat_no,prior.id);
  insert into bookey_ops.audit(business_id,actor,event,reason)
   select business_id,auth.uid(),'offline record reversed',prior.id::text from public.venues where id=vid;
 else
  if pid is not null then
   share:=bookey_extra.shares(pid)->(seat_no-1);
   if share is null or seat_no<1 or (case when d->>'cmd'='refund'
    then cents>bookey_extra.balance(bid,seat_no)
    else cents>(share->>'requested')::bigint-(share->>'received')::bigint end)
    then raise exception using errcode='BK422'; end if;
  end if;
  if d->>'cmd'='refund' and pid is null then raise exception using errcode='BK422'; end if;
  perform bookey_extra.record_payment(vid,bid,op,case when d->>'cmd'='refund' then 'refund' else 'collection' end,cents,d->>'method',d->>'reference');
  select id into strict entry_id from bookey_private.payment_entries where actor=auth.uid() and request_key=op;
  insert into bookey_extra.allocations values(entry_id,pid,coalesce(seat_no,1),null);
 end if;
 select bookey_private.payment_summary(r) into response from bookey_private.reservations r where r.id=bid;
 return jsonb_build_object('entry',entry_id,'payment',response,'shares',bookey_extra.shares(pid));
end $$;
create function bookey_private.extra(d jsonb) returns jsonb language plpgsql security definer set search_path='' set timezone='Asia/Colombo' as $$
begin
 case d->>'cmd'
  when 'recover' then return (select bookey_extra.summary(id) from bookey_extra.plans where operation=(d->>'op')::uuid and secret=d->>'secret');
  when 'preview' then return bookey_extra.preview(d->'selection');
  when 'hold' then return bookey_extra.hold(d);
  when 'wait','cancelWait','poll','follow','pause' then return bookey_extra.waitlist(d);
  when 'check','submit','file','files' then return bookey_extra.receipt(d,false);
  else return bookey_extra.manage(d);
 end case;
end $$;
create function bookey_ops.extras(d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare vid uuid:=(d->>'venue')::uuid; bid uuid; target_booking uuid:=(d->>'booking')::uuid; cmd text:=d->>'cmd';
 op uuid:=(d->>'op')::uuid; previous bookey_extra.actions; result jsonb; pid uuid; owner_ok boolean;
begin
 perform bookey_private.lock_venue(vid);
 select business_id into strict bid from public.venues where id=vid;
 owner_ok:=bookey_private.owns(bid) and bookey_ops.session_state()='business';
 if cmd='configure' then
  if (owner_ok or (bookey_private.is_admin() and bookey_ops.session_state()='admin')) is not true then raise exception using errcode='BK403'; end if;
 else
  if (owner_ok or (cmd in ('desk','file') and bookey_private.assigned(bid,vid,true) and bookey_ops.session_state()='business')) is not true
   or not exists(select from bookey_private.reservations r where r.id=target_booking and r.venue_id=vid)
   then raise exception using errcode='BK403'; end if;
  if cmd='file' then return bookey_extra.receipt(d,true); end if;
  if cmd='desk' then
   select plan into pid from bookey_extra.items where booking=target_booking;
   return jsonb_build_object('shares',bookey_extra.shares(pid),'files',bookey_extra.receipt(d||'{"cmd":"files"}'::jsonb,true),
    'entries',(select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'amount',e.amount_minor,'seat',a.seat)),'[]')
      from bookey_extra.allocations a join bookey_private.payment_entries e on e.id=a.entry where e.booking_id=target_booking
      and e.kind='collection' and not exists(select from bookey_extra.allocations x where x.reversal=e.id)));
  end if;
 end if;
 if op is null then raise exception using errcode='BK400'; end if;
 select * into previous from bookey_extra.actions where scope=auth.uid() and operation=op;
 if found then
  if previous.payload<>d then raise exception using errcode='BK409'; end if;
  return previous.result;
 end if;
 case cmd
 when 'configure' then result:=bookey_extra.configure(d);
 when 'accept','reject','review' then result:=bookey_extra.receipt(d,true);
 when 'pay','refund','reverse' then result:=bookey_extra.pay(d);
 else raise exception using errcode='BK400';
 end case;
 insert into bookey_extra.actions values(auth.uid(),op,d,result);
 return result;
end $$;
revoke all on function bookey_ops.extras(jsonb),bookey_ops.participate(text),bookey_private.extra(jsonb) from public,anon,authenticated;
grant execute on function bookey_ops.extras(jsonb),bookey_ops.participate(text) to bookey_portal;
grant execute on function bookey_private.extra(jsonb) to bookey_gateway;
-- A verified guest subscribes to one interval. A mock inbox is read only by that browser.
create table bookey_extra.waits(
 id uuid primary key default gen_random_uuid(), operation uuid unique not null, secret text unique not null,
 link text unique not null, session_hash text not null, phone_hash text not null,email_hash text not null,
 resource uuid not null, selection jsonb not null, last_checked timestamptz, created timestamptz not null, expires timestamptz not null,
 state text not null check(state in ('waiting','notified','cancelled','paused','expired','claimed')), until_at timestamptz
);
create index wait_order on bookey_extra.waits(resource,created,id) where state='waiting';
create table bookey_extra.alerts(
 registration uuid primary key references bookey_extra.waits, opened timestamptz not null, delivered timestamptz
);
create function bookey_extra.opened() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.state in ('held','confirmed','closure','walk_in') and (new.state in ('expired','cancelled') or
  old.resource_id<>new.resource_id or new.busy_span<>old.busy_span) then
  insert into bookey_extra.alerts(registration,opened)
   select id,bookey_private.booking_now() from bookey_extra.waits where resource=old.resource_id
    and state='waiting' and expires>bookey_private.booking_now() order by created,id limit 50 on conflict do nothing;
 end if;
 return new;
end $$;
create trigger extra_openings after update of state,span,resource_id on bookey_private.reservations
 for each row execute function bookey_extra.opened();

create function bookey_extra.waitlist(d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare w bookey_extra.waits; s jsonb:=d->'selection'; t timestamptz; challenge bookey_private.guest_challenges;
 cmd text:=d->>'cmd'; rid uuid; q jsonb; candidate record;
begin
 if cmd='wait' then
  if jsonb_array_length(s->'units')<>1 or s->>'weeks'<>'1' or s->>'voucher' is not null then raise exception using errcode='BK422'; end if;
  rid:=(s#>>'{units,0}')::uuid;
 else
  select * into w from bookey_extra.waits where (cmd='follow' and link=d->>'secret')
   or (cmd<>'follow' and id=(d->>'id')::uuid and secret=d->>'secret');
  if not found then raise exception using errcode='BK403'; end if;
  rid:=w.resource;
 end if;
 perform bookey_private.lock_booking_resource(rid);
 t:=bookey_private.booking_now();
 if cmd='wait' then
  select * into w from bookey_extra.waits where operation=(d->>'op')::uuid;
  if found then
   if w.secret<>d->>'secret' or w.selection<>s then raise exception using errcode='BK409'; end if;
  else
   select * into challenge from bookey_private.guest_challenges where id=(d->>'proof')::uuid
    and phone_hash=d->>'phone' and session_hash=d->>'session' and hold_key is null and attempts<5
    and issued_at+interval '5 minutes'>t for update;
   if not found then return null; end if;
   if challenge.code_hash is distinct from d->>'code' then
    update bookey_private.guest_challenges set attempts=attempts+1 where id=challenge.id;return null;end if;
   q:=bookey_extra.preview(s);
   if not (q->>'conflict')::boolean or (s->>'start')::timestamptz<=t+interval '10 minutes' then raise exception using errcode='BK409',message='quote_changed'; end if;
   if exists(select from bookey_extra.waits where email_hash=challenge.email_hash and state in ('waiting','notified')
     and expires>t and resource=rid and (selection->>'start')::timestamptz=(s->>'start')::timestamptz and selection->>'minutes'=s->>'minutes')
    then raise exception using errcode='BK409',message='key_reused'; end if;
   update bookey_private.guest_challenges set hold_key=gen_random_uuid() where id=challenge.id;
   insert into bookey_extra.waits(operation,secret,link,session_hash,phone_hash,email_hash,resource,selection,created,expires,state)
   values((d->>'op')::uuid,d->>'secret',d->>'link',challenge.session_hash,challenge.phone_hash,challenge.email_hash,rid,s,t,
    least(t+interval '30 days',(s->>'start')::timestamptz-interval '10 minutes'),'waiting') returning * into w;
  end if;
 else
  select * into strict w from bookey_extra.waits where id=w.id for update;
  if w.state in ('notified','waiting') and least(w.expires,w.until_at)<=t then
   update bookey_extra.waits set state='expired' where id=w.id returning * into w;
  end if;
  if cmd in ('pause','cancelWait') then
   if w.state in ('waiting','notified','paused') then
    update bookey_extra.waits set state=case when cmd='pause' then 'paused' else 'cancelled' end where id=w.id returning * into w;
   end if;
  else
   if w.session_hash is distinct from d->>'session' then raise exception using errcode='BK403'; end if;
   if cmd='poll' and w.state='waiting' then
    perform bookey_private.release_stale(rid);
    -- FIFO per resource, including slots reopened by configuration changes.
    for candidate in select * from bookey_extra.waits where resource=rid and state='waiting' and expires>t order by last_checked nulls first,created,id limit 20 loop
     update bookey_extra.waits set last_checked=clock_timestamp() where id=candidate.id;
     begin
      q:=bookey_extra.preview(candidate.selection);
      if not (q->>'conflict')::boolean and (q->>'pay')::boolean then
       insert into bookey_extra.alerts values(candidate.id,t,t) on conflict(registration) do update set delivered=t;
       update bookey_extra.waits set state='notified',until_at=least(t+interval '10 minutes',expires) where id=candidate.id;
      end if;
     exception when sqlstate 'BK404' or sqlstate 'BK422' or sqlstate 'BK403' then null;
     end;
    end loop;
    select * into strict w from bookey_extra.waits where id=w.id;
   end if;
   if cmd='follow' and w.state<>'notified' then raise exception using errcode='BK403'; end if;
   if w.state='notified' then
    q:=bookey_extra.preview(w.selection);
    if (q->>'conflict')::boolean or not (q->>'pay')::boolean then raise exception using errcode='BK409',message='unavailable'; end if;
   end if;
  end if;
 end if;
 return jsonb_build_object('id',w.id,'expires',least(w.until_at,w.expires),'selection',w.selection,
   'state',w.state,'event',case when w.state='notified' then w.operation end);
end $$;
create function bookey_extra.consume_alert(d jsonb) returns void language plpgsql set search_path='' as $$
begin
 perform 1 from bookey_extra.waits w join bookey_private.guest_challenges c on c.id=(d->>'proof')::uuid
  where w.link=d->>'alert' and w.session_hash=d->>'session' and w.phone_hash=c.phone_hash and w.email_hash=c.email_hash
   and w.selection=d->'selection' and w.state='notified' and w.until_at>bookey_private.booking_now() for update of w;
 if not found then raise exception using errcode='BK403'; end if;
end $$;

create table bookey_extra.offers(
 id uuid primary key default gen_random_uuid(), venue uuid not null references public.venues,
 code text not null, version int not null default 1, starts timestamptz not null, ends timestamptz not null,
 basis text not null check(basis in ('fixed','percent')), amount bigint not null check(amount>0),
 cap bigint not null check(cap>0), minimum bigint not null check(minimum>=0),
 uses int not null check(uses between 1 and 100000), enabled boolean not null, unique(venue,code),
 check(starts<ends and (basis='fixed' or amount<=10000))
);
create table bookey_extra.redemptions(
 offer uuid references bookey_extra.offers,plan uuid primary key references bookey_extra.plans,
 state text not null check(state in ('reserved','consumed','released'))
);
create function bookey_extra.configure(d jsonb) returns jsonb language plpgsql set search_path='' set timezone='Asia/Colombo' as $$
declare item bookey_extra.offers;
begin
 insert into bookey_extra.offers(venue,code,starts,ends,basis,amount,cap,minimum,uses,enabled)
 values((d->>'venue')::uuid,d->>'code',(d->>'from')::timestamptz,(d->>'until')::timestamptz,d->>'basis',
  (d->>'amount')::bigint,(d->>'cap')::bigint,(d->>'minimum')::bigint,(d->>'uses')::int,(d->>'enabled')::boolean)
 on conflict(venue,code) do update set version=bookey_extra.offers.version+1,starts=excluded.starts,ends=excluded.ends,
 basis=excluded.basis,amount=excluded.amount,cap=excluded.cap,minimum=excluded.minimum,uses=excluded.uses,enabled=excluded.enabled
 returning * into item;
 insert into bookey_ops.audit(business_id,actor,event,reason)
 select business_id,auth.uid(),'venue offer configured',item.id::text||' version '||item.version from public.venues where id=item.venue;
 return jsonb_build_object('version',item.version,'enabled',item.enabled);
end $$;
create function bookey_extra.offer(vid uuid,d jsonb,base bigint) returns jsonb language plpgsql set search_path='' as $$
declare item bookey_extra.offers; off_minor bigint; t timestamptz:=bookey_private.booking_now();
begin
 select * into item from bookey_extra.offers where venue=vid and code=d->>'voucher' and enabled
  and minimum<=base and starts<=t and t<ends for update;
 if not found or jsonb_array_length(d->'units')<>1 or d->>'weeks'<>'1' or base<=0 or
  (select count(*) from bookey_extra.redemptions x join bookey_extra.plans p on x.plan=p.id
   where x.offer=item.id and (x.state='consumed' or (x.state='reserved' and p.deadline>t)))>=item.uses
 then raise exception using errcode='BK422',message='unavailable'; end if;
 off_minor:=least(item.cap,base,case when item.basis='fixed' then item.amount else round(base::numeric*item.amount/10000)::bigint end);
 return jsonb_build_object('id',item.id,'version',item.version,'basis',item.basis,'discount',off_minor);
end $$;
create function bookey_extra.reserve_offer(p bookey_extra.plans) returns void language sql set search_path='' as $$
 insert into bookey_extra.redemptions values((p.snapshot#>>'{offer,id}')::uuid,p.id,'reserved')
$$;
create function bookey_extra.redeem() returns trigger language plpgsql security definer set search_path='' as $$
begin
 -- A desk closure can intersect just one week. Release its unconfirmed siblings as one plan.
 if old.state='held' and new.state='cancelled' and pg_trigger_depth()=1 then
  update bookey_private.reservations r set state='cancelled',cancellation_reason=new.cancellation_reason
   from bookey_extra.items i where i.booking=r.id and r.state='held'
   and i.plan=(select plan from bookey_extra.items where booking=new.id);
 end if;
 if new.state in ('expired','cancelled','confirmed') and old.state<>new.state then
  update bookey_extra.redemptions set state=case when new.state='confirmed' then 'consumed' else 'released' end
   where plan=(select plan from bookey_extra.items where booking=new.id) and state<>'released';
 end if;
 if (new.span<>old.span or new.resource_id<>old.resource_id) and exists(
  select from bookey_extra.items i join bookey_extra.redemptions x on x.plan=i.plan where i.booking=new.id)
 then raise exception using errcode='BK409',message='invalid_transition'; end if;
 return new;
end $$;
create trigger extra_redemption after update of state,span,resource_id on bookey_private.reservations
 for each row execute function bookey_extra.redeem();

-- Service-only bucket. Never return keys, signed URLs or original filenames to a browser.
do $storage$
begin
 if to_regclass('storage.buckets') is not null then
  insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
   values('bookey-transfers','bookey-transfers',false,2097152,array['image/png'])
   on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
  create policy bookey_transfer_private on storage.objects as restrictive for all to anon,authenticated
   using(bucket_id<>'bookey-transfers') with check(bucket_id<>'bookey-transfers');
 end if;
end $storage$;
create table bookey_extra.receipts(
 id uuid primary key default gen_random_uuid(), booking uuid not null references bookey_private.reservations,
 operation uuid not null, object_key text unique not null, fingerprint text not null, at_time timestamptz not null,
 status text not null check(status in ('submitted','pending','accepted','rejected','superseded','revoked')),
 reviewer uuid, entry uuid unique references bookey_private.payment_entries, unique(booking,operation)
);
create unique index one_transfer on bookey_extra.receipts(booking,fingerprint);
create function bookey_extra.receipt(d jsonb,staff boolean) returns jsonb language plpgsql set search_path='' as $$
declare bid uuid:=(d->>'booking')::uuid; r bookey_private.reservations; file bookey_extra.receipts;
 cmd text:=d->>'cmd'; op uuid:=(d->>'op')::uuid; answer jsonb; t timestamptz:=bookey_private.booking_now();
begin
 perform bookey_private.lock_venue((select venue_id from bookey_private.reservations where id=bid));
 select * into r from bookey_private.reservations where id=bid for update;
 if not found or not exists(select from public.businesses where id=r.business_id and status='active')
  or (not staff and r.manage_hash is distinct from d->>'secret' and not exists(
   select from bookey_extra.items i join bookey_extra.plans p on p.id=i.plan where i.booking=bid and p.secret=d->>'secret'))
  or (not staff and (r.manage_hash is null or d->>'secret' is null)) then raise exception using errcode='BK403'; end if;
 if cmd='files' then
  return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'status',status,'at',at_time) order by at_time desc),'[]')
    from bookey_extra.receipts where booking=bid and status<>'revoked');
 end if;
 if r.state<>'confirmed' then raise exception using errcode='BK403'; end if;
 if cmd in ('submit','check') and not staff then
  select * into file from bookey_extra.receipts where booking=bid and operation=op;
  if found then
   if file.fingerprint<>d->>'fingerprint' then raise exception using errcode='BK409'; end if;
   return jsonb_build_object('id',file.id,'status',file.status,'path',file.object_key);
  end if;
  if not bookey_private.pay_at_venue_enabled(r.business_id,r.is_demo) or
   (bookey_private.payment_summary(r)->>'balanceMinor')::bigint<=0 or
   (select count(*) from bookey_extra.receipts where booking=bid)>=3 or exists(
    select from bookey_extra.receipts where booking=bid and fingerprint=d->>'fingerprint')
  then raise exception using errcode='BK409'; end if;
  if cmd='check' then return '{}'::jsonb; end if;
  update bookey_extra.receipts set status='superseded' where booking=bid and status in ('submitted','pending');
  insert into bookey_extra.receipts(booking,operation,object_key,fingerprint,at_time,status)
   values(bid,op,d->>'path',d->>'fingerprint',t,'submitted') returning * into file;
  return jsonb_build_object('id',file.id,'status',file.status,'path',file.object_key);
 end if;
 select * into file from bookey_extra.receipts where booking=bid and id=(d->>'file')::uuid for update;
 if not found or file.status in ('revoked','superseded','rejected') then raise exception using errcode='BK403'; end if;
 if cmd='file' then return jsonb_build_object('path',file.object_key,'fingerprint',file.fingerprint); end if;
 if not staff or file.status='accepted' then raise exception using errcode='BK409'; end if;
 if cmd='review' and file.status='submitted' then
  update bookey_extra.receipts set status='pending',reviewer=auth.uid() where id=file.id;
 elsif cmd='reject' then
  update bookey_extra.receipts set status='rejected',reviewer=auth.uid() where id=file.id;
 elsif cmd='accept' and file.status='pending' then
  answer:=bookey_extra.pay(d||'{"method":"bank_transfer"}');
  update bookey_extra.receipts set status='accepted',reviewer=auth.uid(),entry=(answer->>'entry')::uuid where id=file.id;
 else raise exception using errcode='BK409'; end if;
 insert into bookey_ops.audit(business_id,actor,event,reason)
 values(r.business_id,auth.uid(),'transfer '||cmd,file.id::text);
 return coalesce(answer,'{}'::jsonb)||jsonb_build_object('status',(select status from bookey_extra.receipts where id=file.id));
end $$;
-- Revocation precedes private bucket cleanup. Retention decisions remain in the reviewed workflow.
create function bookey_extra.retire() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update bookey_extra.receipts set status='revoked' where booking in
  (select booking from bookey_customer.claims where actor=new.actor);
 update bookey_extra.invites set participant=null,revoked=true where participant=new.actor;
 return new;
end $$;
create trigger retire_transfer_access after update of state on bookey_privacy.requests
 for each row when(new.purpose='deletion' and new.state='completed' and old.state<>'completed') execute function bookey_extra.retire();

create function bookey_ops.customer_receipt(d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare secret text;
begin
 perform bookey_customer.request('{"action":"session"}');
 select r.manage_hash into secret from bookey_customer.claims c join bookey_private.reservations r on r.id=c.booking
  where c.actor=auth.uid() and c.booking=(d->>'booking')::uuid;
 if secret is null then raise exception using errcode='BK403'; end if;
 return bookey_extra.receipt(d||jsonb_build_object('secret',secret),false);
end $$;
revoke all on function bookey_ops.customer_receipt(jsonb) from public,anon,authenticated;
grant execute on function bookey_ops.customer_receipt(jsonb) to bookey_portal;

revoke all on all functions in schema bookey_extra from public,anon,authenticated,bookey_gateway,bookey_portal;
revoke all on all tables in schema bookey_extra from public,anon,authenticated,bookey_gateway,bookey_portal;
do $secure$
declare t record;
begin
 for t in select tablename from pg_tables where schemaname='bookey_extra' loop
  execute format('alter table bookey_extra.%I enable row level security',t.tablename);
 end loop;
end $secure$;
