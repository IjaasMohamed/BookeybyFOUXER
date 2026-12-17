-- One reviewed case per transaction. Do not disable the ledger, claim or history guards.
alter table bookey_privacy.requests add column retention_version int;
create index customer_reservations on bookey_private.reservations(customer_id) where customer_id is not null;
create function bookey_privacy.resolve(case_id uuid) returns void language plpgsql set search_path='' as $$
declare person uuid; item bookey_privacy.requests; ids uuid[]; why text; rule bookey_privacy.documents; until_time timestamptz;
begin
 perform bookey_ops.require_admin();
 select actor into person from bookey_privacy.requests where id=case_id and purpose='deletion';
 perform 1 from bookey_customer.profiles where actor=person for update;
 select * into item from bookey_privacy.requests where id=case_id and actor=person for update;
 if not found then raise exception using errcode='BK403'; end if;
 if item.state='completed' then return; end if;
 if item.state not in ('pending','blocked','failed') then raise exception using errcode='BK409'; end if;
 perform pg_advisory_xact_lock_shared(hashtext('legal:retention'));
 select * into rule from bookey_privacy.live where kind='retention';
 select array(select r.id from bookey_private.reservations r where r.id in
   (select booking from bookey_customer.claims where actor=person) or r.customer_id=person
   order by r.id limit 101 for update) into ids;
 why:=case
  when not exists(select from bookey_privacy.rehearsal) or not bookey_customer.eligible(person)
    or exists(select from bookey_private.reservations where id=any(ids) and not is_demo) then 'Production disabled'
  when cardinality(ids)>100 then 'Manual review'
  when exists(select from bookey_ops.disputes where booking_id=any(ids) and resolution is null) then 'Open dispute'
  when exists(select from bookey_private.reservations r where id=any(ids) and
    (bookey_private.payment_summary(r)->>'refundDueMinor')::bigint>0) then 'Refund due'
  when exists(select from bookey_private.reservations where id=any(ids) and
    ((state='held' and expires_at>bookey_private.booking_now()) or
     (state='confirmed' and coalesce(desk_status,'') not in ('completed','no_show')))) then 'Active booking'
  when exists(select from bookey_private.reservations r where id=any(ids) and state='confirmed'
   and (bookey_private.payment_summary(r)->>'balanceMinor')::bigint>0) then 'Balance due'
  when exists(select from bookey_mail.jobs where recipient=person and audience='customer' and state='processing' and started)
   then 'Delivery in progress'
  when rule.days is null then 'Retention unset'
 end;
 if why is null then
  until_time:=case when item.retention_version=rule.version then item.retained_until end;
  until_time:=coalesce(until_time,clock_timestamp()+make_interval(days=>rule.days));
  if until_time>clock_timestamp() then why:='Accounting retention'; end if;
 end if;
 if why is not null then
  update bookey_privacy.requests set state='blocked',reason=why,retained_until=until_time,retention_version=rule.version
   where id=case_id and (state,reason,retention_version,retained_until) is distinct from ('blocked'::text,why,rule.version,until_time);
  return;
 end if;
 begin
  update bookey_customer.profiles set display_name='',phone=null,language='en',enabled=false,
   updates=false,analytics=false,revision=revision+1 where actor=person;
  update bookey_customer.sessions set revoked=true where actor=person;
  delete from bookey_customer.favourites where actor=person;
  delete from bookey_private.guest_challenges where hold_key in
   (select create_key from bookey_private.reservations where id=any(ids));
  delete from bookey_privacy.guest_contacts where booking=any(ids);
  update bookey_private.reservations set phone_hash=null,ip_hash=null,customer_id=null,
   manage_hash=null,create_payload=null where id=any(ids);
  update bookey_privacy.requests set state='revoked' where actor=person and state in ('confirm','ready');
  update bookey_mail.jobs set state='suppressed',lease=null,expires=null where recipient=person
   and audience='customer' and state in ('available','queued','processing','failed');
  update bookey_privacy.requests set state='completed',reason=null,completed=clock_timestamp(),
   retention_version=rule.version,retained_until=until_time where id=case_id;
 exception when others then
  -- The subtransaction rolls every personal change back before we expose retry.
  update bookey_privacy.requests set state='failed',reason='Retry required' where id=case_id;
 end;
end $$;
create or replace function bookey_ops.privacy(d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare cmd text:=d->>'cmd'; supervisor boolean:=bookey_private.is_admin(); target uuid:=(d->>'id')::uuid; officer uuid:=(d->>'officer')::uuid;
begin
 if cmd not in ('queue','assign','process') then return bookey_privacy.policy(d); end if;
 if supervisor then perform bookey_ops.require_admin();
 else
  perform bookey_private.lock_platform_role('support');
  if cmd<>'queue' then raise exception using errcode='BK403'; end if;
 end if;
 if cmd='assign' then
  perform 1 from bookey_ops.platform_roles where user_id=officer and authority='support' for share;
  if not found then raise exception using errcode='BK403'; end if;
  update bookey_privacy.requests set assigned=officer where id=target and purpose='deletion' and state in ('pending','blocked','failed');
  if not found then raise exception using errcode='BK409'; end if;
 elsif cmd='process' then perform bookey_privacy.resolve(target);
 end if;
 return coalesce((select jsonb_agg(x) from (select id,state,created,completed,reason,retained_until,
   case when supervisor then assigned end as assigned,case when supervisor then
    (select jsonb_agg(e order by seq) from (select seq,event,recorded,reason from bookey_privacy.history
      where request=q.id order by seq desc limit 20)e) end as history
   from bookey_privacy.requests q where purpose='deletion' and state in ('pending','blocked','failed','completed')
   and (supervisor or assigned=auth.uid()) order by (state='completed'),created desc limit 100)x),'[]');
end $$;
revoke all on function bookey_privacy.resolve(uuid) from public,anon,authenticated;
