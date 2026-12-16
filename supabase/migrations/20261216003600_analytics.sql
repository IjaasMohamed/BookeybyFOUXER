-- WO-08A. Private helpers run under the scoped caller below. No new client table grants.
create index analytics_payments on bookey_private.payment_entries(recorded_at,booking_id);
create index analytics_visits on bookey_private.reservations(venue_id,lower(span));
create index analytics_issues on bookey_ops.subscription_invoices(issued_at,business_id);
create index analytics_events on bookey_ops.audit(business_id,recorded_at desc,id desc);

create function bookey_private.venue_figures(vid uuid,unit uuid,sport text,first_day date,until_day date)
returns jsonb language sql stable set search_path='' as $$
 with days as (
  select first_day+n as day,tstzrange((first_day+n)::timestamp at time zone 'Asia/Colombo',
    (first_day+n+1)::timestamp at time zone 'Asia/Colombo','[)') span
  from generate_series(0,until_day-first_day-1) n
 ), units as materialized (
  select u.id,coalesce(s.label,'Unknown') label from public.resources u
  left join bookey_catalog.sports s on s.id=u.sport_id
  where u.venue_id=vid and (unit is null or u.id=unit) and (sport is null or u.sport_id=sport)
 ), visits as materialized (
  select r.id,r.resource_id,r.span,r.state,r.desk_status,u.label,c.actor,
   (lower(r.span) at time zone 'Asia/Colombo')::date started,
   r.state in ('confirmed','walk_in') active,
   r.state='held' and r.expires_at>bookey_private.booking_now() live_hold,
   case when r.state='walk_in' or d.booking_id is not null or r.create_payload->>0='manual' then 'Desk'
     when r.manage_hash is not null then 'Online' else 'Unknown' end channel,
   coalesce(r.venue_minor,0)::numeric+coalesce(r.fee_minor,0) amount,
   case when r.state in ('confirmed','walk_in','cancelled') then bookey_private.payment_summary(r) end payment
  from units u join bookey_private.reservations r on r.resource_id=u.id
   left join bookey_private.booking_details d on d.booking_id=r.id
   left join bookey_customer.claims c on c.booking=r.id
  where r.span && tstzrange(first_day::timestamp at time zone 'Asia/Colombo',until_day::timestamp at time zone 'Asia/Colombo','[)')
 ), windows as materialized (
  select d.day,d.span,w.*,
   coalesce((select range_agg(v.span*d.span) from visits v where v.active and v.resource_id=w.resource and v.span && d.span),'{}') booked,
   coalesce((select range_agg(v.span*d.span) from visits v where v.live_hold and v.resource_id=w.resource and v.span && d.span),'{}') held
  from days d cross join lateral bookey_private.resource_windows(vid,d.day) w join units u on u.id=w.resource
 ), hourly as (
  select w.day,n,
   sum(bookey_private.range_minutes(booked*h)) used,
   sum(bookey_private.range_minutes(open_ranges*h)) capacity,
   sum(bookey_private.range_minutes((booked-open_ranges)*h)) outside,
   sum(bookey_private.range_minutes(held*h)) held_minutes,
   sum(bookey_private.range_minutes(blocked_ranges*h)) blocked,
   sum(bookey_private.range_minutes(closed_ranges*open_ranges*h)) closed
  from windows w cross join generate_series(0,23) n
   cross join lateral (select tstzmultirange(tstzrange(lower(w.span)+n*interval '1 hour',lower(w.span)+(n+1)*interval '1 hour','[)')) h) x
  group by w.day,n
 ), cash as (
  select (p.recorded_at at time zone 'Asia/Colombo')::date as day,
    sum(p.amount_minor) filter(where p.kind='collection') collected,sum(p.amount_minor) filter(where p.kind='refund') refunded
  from bookey_private.payment_entries p join bookey_private.reservations r on r.id=p.booking_id join units u on u.id=r.resource_id
  where p.recorded_at>=first_day::timestamp at time zone 'Asia/Colombo' and p.recorded_at<until_day::timestamp at time zone 'Asia/Colombo'
  group by 1
 ), daily as (
  select d.day,coalesce(c.collected,0) collected,coalesce(c.refunded,0) refunded,
   count(*) filter(where v.active) bookings,coalesce(sum(v.amount) filter(where v.active and started=d.day),0) amount,
   coalesce(sum((payment->>'balanceMinor')::numeric) filter(where started=d.day),0) unpaid,
   coalesce(sum((payment->>'refundDueMinor')::numeric) filter(where started=d.day),0) pending
  from days d left join cash c using(day) left join visits v on v.span && d.span group by d.day,c.collected,c.refunded
 ), completed as (
  select * from visits v where active and started>=first_day and desk_status='completed'
   and not exists(select from bookey_community.corrections where booking=v.id)
 ), customers as (
  select actor,count(*) visits,exists(
   select from bookey_customer.claims c join bookey_private.reservations b on b.id=c.booking
   where c.actor=v.actor and b.venue_id=vid and lower(b.span)<first_day::timestamp at time zone 'Asia/Colombo'
    and b.state in ('confirmed','walk_in') and b.desk_status='completed'
    and not exists(select from bookey_community.corrections where booking=b.id)
  ) returning_customer from completed v where actor is not null group by actor
 )
 select jsonb_build_object(
  'bookings',count(*) filter(where active),'holds',count(*) filter(where live_hold),
  'starts',count(*) filter(where active and started>=first_day),
  'cancelled',count(*) filter(where state='cancelled' and started>=first_day),
  'noShows',count(*) filter(where active and started>=first_day and desk_status='no_show'),
  'completed',(select count(*) from completed),'unclaimed',(select count(*) from completed where actor is null),
  'newCustomers',(select count(*) from customers where not returning_customer),
  'returning',(select count(*) from customers where returning_customer),
  'top',coalesce((select jsonb_agg(jsonb_build_array(tag,visits) order by visits desc,tag) from
    (select left(md5(vid::text||actor::text),10) tag,visits from customers order by visits desc,tag limit 5) t),'[]'),
  'sports',coalesce((select jsonb_object_agg(label,n) from (select label,count(*) n from visits where active group by label) s),'{}'),
  'channels',coalesce((select jsonb_object_agg(channel,n) from (select channel,count(*) n from visits where active group by channel) s),'{}'),
  'days',(select jsonb_agg(jsonb_build_object('date',day,'bookings',bookings,'booked',amount::text,'collected',collected::text,
    'refunded',refunded::text,'net',(collected-refunded)::text,'unpaid',unpaid::text,'pending',pending::text) order by day) from daily),
  'hours',coalesce((select jsonb_agg(jsonb_build_array(day,n,used,capacity,outside,held_minutes,blocked,closed) order by day,n) from hourly),'[]')
 ) from visits
$$;
revoke all on function bookey_private.venue_figures(uuid,uuid,text,date,date) from public,anon,authenticated,bookey_portal,bookey_gateway;

create function bookey_private.platform_figures(bid uuid,first_day date,until_day date,admin_access boolean)
returns jsonb language plpgsql stable set search_path='' as $$
declare result jsonb; starts timestamptz:=first_day::timestamp at time zone 'Asia/Colombo';
 ends timestamptz:=until_day::timestamp at time zone 'Asia/Colombo';
begin
 with invoices as (
  select i.total_minor,coalesce(sum(case e.kind when 'payment' then e.amount_minor else -e.amount_minor end),0) net,
   coalesce(bool_or(e.kind='void'),false) voided
  from bookey_ops.subscription_invoices i left join bookey_ops.subscription_entries e on e.invoice_id=i.id
  where (bid is null or i.business_id=bid) and i.issued_at>=starts and i.issued_at<ends group by i.id
 )
 select jsonb_build_object('issued',count(*) filter(where not voided),'voids',count(*) filter(where voided),
  'paid',count(*) filter(where not voided and net=total_minor and total_minor>0),
  'amount',coalesce(sum(total_minor) filter(where not voided),0)::text,
  'received',coalesce(sum(net) filter(where not voided),0)::text,
  'balance',coalesce(sum(total_minor-net) filter(where not voided),0)::text)
 into result from invoices;
 if not admin_access then return result; end if;

 with cohort as (
  select b.id,prior.status,exists(select from bookey_ops.audit a where a.business_id=b.id and
   a.recorded_at>=starts and a.recorded_at<ends and a.event in ('active -> revoked','past_due -> revoked','suspended -> revoked')) lost
  from public.businesses b
  left join lateral (select split_part(a.event,' -> ',2) status from bookey_ops.audit a
   where a.business_id=b.id and a.recorded_at<starts and a.event ~ '^(active|past_due|suspended|revoked) -> (active|past_due|suspended|revoked)$'
   order by recorded_at desc,id desc limit 1) prior on true
  where (bid is null or b.id=bid) and exists(select from bookey_ops.subscription_assignments a where a.business_id=b.id
   and a.first_month<=first_day and a.created_at<starts)
 ), activity as (
  select count(*) bookings,coalesce(sum(coalesce(r.venue_minor,0)::numeric+coalesce(r.fee_minor,0))
    filter(where lower(r.span)>=starts),0) gmv
  from bookey_private.reservations r where (bid is null or r.business_id=bid)
    and r.state in ('confirmed','walk_in') and r.span && tstzrange(starts,ends,'[)')
 )
 select result||jsonb_build_object('bookings',bookings,'gmv',gmv::text,
  'cohort',(select count(*) from cohort where status<>'revoked'),
  'unknown',(select count(*) from cohort where status is null),
  'revocations',(select count(*) from cohort where status<>'revoked' and lost))
 into result from activity;
 return result;
end $$;
revoke all on function bookey_private.platform_figures(uuid,date,date,boolean) from public,anon,authenticated,bookey_portal,bookey_gateway;

create function bookey_private.platform_now(bid uuid,offset_rows integer) returns jsonb
language sql stable set search_path='' as $$
 with current_terms as (
  select b.status,v.monthly_minor from public.businesses b
   left join lateral (select a.plan_id from bookey_ops.subscription_assignments a
    where a.business_id=b.id and a.first_month<=bookey_private.billing_month(bookey_private.billing_today())
    order by a.first_month desc,a.effective_on desc,a.revision desc limit 1) a on true
   left join lateral (select p.monthly_minor from bookey_ops.subscription_plan_versions p where p.plan_id=a.plan_id
    and p.effective_month<=bookey_private.billing_month(bookey_private.billing_today())
    order by p.effective_month desc,p.revision desc limit 1) v on true
  where bid is null or b.id=bid
 )
 select jsonb_build_object('active',count(*) filter(where status='active'),
  'plans',count(monthly_minor) filter(where status in ('active','past_due')),
  'month',bookey_private.billing_month(bookey_private.billing_today()),
  'mrr',coalesce(sum(monthly_minor) filter(where status in ('active','past_due')),0)::text,
  'places',coalesce((select jsonb_agg(x order by name,city) from
    (select name,city,latitude,longitude from public.venues where bid is null or business_id=bid
     order by name,city,id limit 21 offset offset_rows) x),'[]'))
 from current_terms
$$;
revoke all on function bookey_private.platform_now(uuid,integer) from public,anon,authenticated,bookey_portal,bookey_gateway;

create function bookey_ops.analytics(d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare role_name text:=bookey_ops.session_state(); vid uuid:=(d->>'venue')::uuid; unit uuid:=(d->>'resource')::uuid;
 sport text:=d->>'sport'; bid uuid:=(d->>'business')::uuid; first_day date:=(d->>'from')::date;
 last_day date:=(d->>'to')::date; n integer; place_page integer:=coalesce((d->>'page')::integer,0);
 scope_name text; current_data jsonb; previous_data jsonb; snapshot jsonb; demo boolean;
begin
 if first_day is null or last_day is null or not isfinite(first_day) or not isfinite(last_day) or
  first_day<date '2000-01-01' or last_day>date '2100-12-31' or last_day-first_day not between 0 and 30 or
  place_page not between 0 and 10000 then raise exception using errcode='BK400'; end if;
 n:=last_day-first_day+1;
 if vid is not null and role_name='business' and bid is null and place_page=0 then
  select business_id,name,is_demo into bid,scope_name,demo from public.venues where id=vid;
  perform 1 from public.businesses where id=bid for share;
  perform 1 from public.business_members where user_id=auth.uid() and business_id=bid for share;
  if not coalesce(bookey_private.owns(bid),false) then raise exception using errcode='BK403'; end if;
  if unit is not null or sport is not null then
   select scope_name||' · '||coalesce(s.label,'Unknown')||case when unit is null then '' else ' · '||u.name end
    into scope_name from public.resources u left join bookey_catalog.sports s on s.id=u.sport_id
    where u.venue_id=vid and (unit is null or u.id=unit) and (sport is null or sport=u.sport_id) limit 1;
   if not found then raise exception using errcode='BK403'; end if;
  end if;
  snapshot:=jsonb_build_object('commission',(select commission from bookey_ops.accounts where business_id=bid));
  select bookey_private.venue_figures(vid,unit,sport,first_day,last_day+1),
         bookey_private.venue_figures(vid,unit,sport,first_day-n,first_day) into current_data,previous_data;
 elsif role_name in ('admin','finance') and vid is null and unit is null and sport is null then
  perform bookey_private.require_invoice_access();
  if role_name='finance' and place_page<>0 then raise exception using errcode='BK403'; end if;
  if bid is null then
   scope_name:='All businesses';select exists(select from public.businesses where is_demo) into demo;
  else
   select name,is_demo into scope_name,demo from public.businesses where id=bid
     and (role_name='admin' or exists(select from bookey_ops.accounts where business_id=bid));
   if not found then raise exception using errcode='BK403'; end if;
  end if;
  select bookey_private.platform_figures(bid,first_day,last_day+1,role_name='admin'),
         bookey_private.platform_figures(bid,first_day-n,first_day,role_name='admin'),
         case when role_name='admin' then bookey_private.platform_now(bid,20*place_page) end
   into current_data,previous_data,snapshot;
 else raise exception using errcode='BK403'; end if;
 return jsonb_build_object('scope',scope_name,'role',role_name,'demo',demo,'asOf',statement_timestamp(),
   'from',first_day,'to',last_day,'before',first_day-n,'through',first_day-1,'current',current_data,'previous',previous_data,'snapshot',snapshot);
end $$;
revoke all on function bookey_ops.analytics(jsonb) from public,anon,authenticated,bookey_gateway,bookey_writer;
grant execute on function bookey_ops.analytics(jsonb) to bookey_portal;

-- Return no count, text, visit dates or individual scores below the distinct reviewer threshold.
create function bookey_private.sport_insight(unit uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select case when count(distinct l.actor)>=3 then jsonb_build_object('sport',s.label,'reviews',count(*),
   'people',count(distinct l.actor),'rating',round(avg((l.scores[1]+l.scores[2]+l.scores[3]+l.scores[4]+l.scores[5])/5.0),1))
  else null end
 from public.resources u join bookey_catalog.sports s on s.id=u.sport_id
 join public.resources r on r.venue_id=u.venue_id and r.sport_id=u.sport_id
 join bookey_private.reservations b on b.resource_id=r.id
 join bookey_community.latest l on l.booking=b.id
 where u.id=unit and bookey_private.public_venue(u.venue_id) and bookey_private.public_resource(unit)
  and bookey_private.public_resource(r.id) and l.status='approved' and bookey_community.valid_visit(b.id)
 group by s.label
$$;
revoke all on function bookey_private.sport_insight(uuid) from public,anon,authenticated,bookey_portal;
grant execute on function bookey_private.sport_insight(uuid) to bookey_gateway;
