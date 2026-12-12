-- One serialized stream per immutable obligation. Operation receipts survive later corrections.
alter table bookey_ops.subscription_requests drop constraint subscription_requests_command_check,
  add constraint subscription_requests_command_check check(command in ('plan','assign','issue','settle','policy'));

create table bookey_ops.subscription_entries (
  id uuid primary key default gen_random_uuid(),
  sequence bigint generated always as identity unique,
  invoice_id uuid not null references bookey_ops.subscription_invoices,
  actor uuid not null,
  kind text not null check(kind in ('payment','reversal','void')),
  amount_minor integer not null check(case when kind='void' then amount_minor=0 else amount_minor>0 end),
  occurred_on date not null,
  method text check(method in ('cash','bank_transfer','cheque','other')),
  reference text not null check(length(trim(reference)) between 1 and 100),
  note text check(length(note)<=500),
  original uuid references bookey_ops.subscription_entries,
  recorded_at timestamptz not null default clock_timestamp(),
  check((kind='reversal')=(original is not null)),
  check((kind='void')=(method is null))
);
create index subscription_entry_invoice on bookey_ops.subscription_entries(invoice_id,sequence);
create unique index subscription_one_void on bookey_ops.subscription_entries(invoice_id) where kind='void';
alter table bookey_ops.subscription_entries enable row level security;
revoke all on bookey_ops.subscription_entries from public,anon,authenticated,bookey_gateway,bookey_portal;
create trigger immutable_entry before update or delete on bookey_ops.subscription_entries
  for each row execute function bookey_private.immutable_subscription();

create function bookey_private.settlement(i bookey_ops.subscription_invoices, as_of date) returns jsonb
language sql stable set search_path='' as $$
  with ledger as (
    select coalesce(sum(case when kind='payment' then amount_minor else -amount_minor end),0) net,
      bool_or(kind='void') voided,
      coalesce(jsonb_agg(jsonb_build_object('id',id,'kind',kind,'amountMinor',amount_minor,'occurredOn',occurred_on,
        'method',method,'reference',reference,'original',original) order by sequence),'[]') history
    from bookey_ops.subscription_entries where invoice_id=i.id
  )
  select jsonb_build_object('recordedMinor',net,'balanceMinor',case when voided then 0 else i.total_minor-net end,
    'history',history,'status',case when voided then 'void' when i.total_minor=0 then 'zero_balance'
      when net=i.total_minor then 'paid' when as_of>i.due_on then 'overdue'
      when net>0 then 'partial' else 'unpaid' end) from ledger
$$;
revoke all on function bookey_private.settlement(bookey_ops.subscription_invoices,date) from public,anon,authenticated,bookey_portal,bookey_gateway;

create or replace function bookey_private.billing_invoice_data(i bookey_ops.subscription_invoices, as_of date) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('state','issued','id',i.id,'number','BK-INV-' || i.number::text,'businessId',i.business_id,
    'customer',i.customer,'issuer',i.issuer,'terms',i.terms,'periodStart',i.period_start,'periodEnd',i.period_end,
    'issuedAt',to_char(i.issued_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'issueOn',(i.issued_at at time zone 'Asia/Colombo')::date,'dueOn',i.due_on,'graceThrough',i.grace_through,
    'currency',i.currency,'lines',i.lines,'totalMinor',i.total_minor) || bookey_private.settlement(i,as_of)
$$;

create function bookey_ops.settle_subscription(iid uuid, kind_in text, amount integer, occurred date,
  method_in text, ref text, memo text, source_id uuid, op uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  payload jsonb := jsonb_build_array(iid,kind_in,amount,occurred,method_in,ref,memo,source_id);
  receipt jsonb;
  invoice bookey_ops.subscription_invoices;
  source bookey_ops.subscription_entries;
  totals jsonb;
  entry_id uuid;
  today date := bookey_private.billing_today();
begin
  perform bookey_private.lock_billing_admin();
  receipt := bookey_private.billing_replay('settle',op,payload);
  if receipt is not null then return receipt; end if;
  -- Audit insertion references the business. Acquire that lock before the invoice,
  -- matching the evaluator even when both transactions reach the rows simultaneously.
  perform 1 from public.businesses b join bookey_ops.subscription_invoices i on i.business_id=b.id
    where i.id=iid for share of b;
  select * into strict invoice from bookey_ops.subscription_invoices where id=iid for update;
  totals := bookey_private.settlement(invoice,today);
  if totals->>'status'='void' then raise exception using errcode='BK409',message='invoice_void'; end if;
  if kind_in is null or kind_in not in ('payment','reversal','void') or amount is null or
     occurred is null or occurred < (invoice.issued_at at time zone 'Asia/Colombo')::date or occurred>today or
     coalesce(length(trim(ref)),0) not between 1 and 100 or length(memo)>500 or
     (kind_in='reversal')<>(source_id is not null) or
     (kind_in='void' and (amount<>0 or method_in is not null)) or
     (kind_in<>'void' and (amount<=0 or method_in is null or method_in not in ('cash','bank_transfer','cheque','other'))) then
    raise exception using errcode='BK422',message='invalid_settlement';
  end if;
  if kind_in='payment' and amount>(totals->>'balanceMinor')::integer then
    raise exception using errcode='BK409',message='subscription_overpayment';
  elsif kind_in='reversal' then
    select * into source from bookey_ops.subscription_entries where invoice_id=iid and id=source_id and kind='payment';
    if not found or occurred<source.occurred_on or method_in<>source.method or
      amount>source.amount_minor-(select coalesce(sum(amount_minor),0) from bookey_ops.subscription_entries where original=source_id) then
      raise exception using errcode='BK409',message='invalid_reversal';
    end if;
  elsif kind_in='void' and ((totals->>'recordedMinor')::integer<>0 or
    exists(select from bookey_ops.subscription_entries where invoice_id=iid and occurred_on>occurred)) then
    raise exception using errcode='BK409',message='reverse_before_void';
  end if;
  insert into bookey_ops.subscription_entries(invoice_id,actor,kind,amount_minor,occurred_on,method,reference,note,original)
    values(iid,auth.uid(),kind_in,amount,occurred,method_in,trim(ref),memo,source_id) returning id into entry_id;
  insert into bookey_ops.audit(business_id,actor,event,reason)
    values(invoice.business_id,auth.uid(),'subscription_'||kind_in,entry_id::text);
  receipt := bookey_private.billing_invoice_data(invoice,today);
  return bookey_private.billing_record('settle',op,payload,receipt);
end $$;
revoke all on function bookey_ops.settle_subscription(uuid,text,integer,date,text,text,text,uuid,uuid) from public,anon,authenticated,bookey_gateway;
grant execute on function bookey_ops.settle_subscription(uuid,text,integer,date,text,text,text,uuid,uuid) to bookey_portal;

create table bookey_ops.subscription_policy (
  business_id uuid primary key references public.businesses,
  enabled boolean not null default false,
  auto_suspend boolean not null default false,
  authorized_by uuid not null,
  automatic_block boolean not null default false,
  check(enabled or not auto_suspend)
);
create table bookey_ops.subscription_reminders (
  invoice_id uuid references bookey_ops.subscription_invoices,
  stage text check(stage in ('due','grace','expired')),
  queued_at timestamptz not null default clock_timestamp(),
  queued_by text not null default 'bookey_billing_job' check(queued_by='bookey_billing_job'),
  phase text not null default 'pending' check(phase in ('pending','delivered')),
  delivered_at timestamptz,
  check((phase='delivered')=(delivered_at is not null)),
  primary key(invoice_id,stage)
);
alter table bookey_ops.subscription_policy enable row level security;
alter table bookey_ops.subscription_reminders enable row level security;
revoke all on bookey_ops.subscription_policy,bookey_ops.subscription_reminders from public,anon,authenticated,bookey_portal,bookey_gateway;

create function bookey_ops.subscription_policy_state(bid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform bookey_ops.require_admin();
  return (select jsonb_build_object('enabled',coalesce(p.enabled,false),'autoSuspend',coalesce(p.auto_suspend,false),
    'status',b.status,'sync',coalesce((select case when bool_or(s.phase='failed') then 'failed'
      when bool_or(s.phase='pending') then 'pending' else 'synced' end from bookey_ops.auth_sync s
      join public.business_members m using(user_id) where m.business_id=bid group by m.business_id),'none'),'reminders',coalesce((select jsonb_agg(jsonb_build_object('number','BK-INV-'||i.number,
      'stage',r.stage,'phase',r.phase) order by r.queued_at) from bookey_ops.subscription_reminders r
      join bookey_ops.subscription_invoices i on i.id=r.invoice_id where i.business_id=bid),'[]'))
    from public.businesses b left join bookey_ops.subscription_policy p on p.business_id=b.id where b.id=bid);
end $$;

create function bookey_ops.set_subscription_policy(bid uuid, enabled_in boolean, suspend_in boolean, why text, op uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  payload jsonb := jsonb_build_array(bid,enabled_in,suspend_in,why);
  receipt jsonb;
begin
  perform bookey_private.lock_billing_admin();
  receipt := bookey_private.billing_replay('policy',op,payload);
  if receipt is not null then return receipt; end if;
  if coalesce(length(trim(why)),0) not between 1 and 500 or (suspend_in and not enabled_in) then
    raise exception using errcode='BK422',message='invalid_policy';
  end if;
  perform 1 from public.businesses where id=bid and is_demo for update;
  if not found then raise exception using errcode='BK403',message='Access denied'; end if;
  insert into bookey_ops.subscription_policy(business_id,enabled,auto_suspend,authorized_by)
    values(bid,enabled_in,suspend_in,auth.uid()) on conflict(business_id) do update
      set enabled=excluded.enabled,auto_suspend=excluded.auto_suspend,authorized_by=excluded.authorized_by;
  insert into bookey_ops.audit(business_id,actor,event,reason)
    values(bid,auth.uid(),case when suspend_in then 'automatic suspension enabled' when enabled_in then 'reminders only'
      else 'subscription scheduling off' end,trim(why));
  return bookey_private.billing_record('policy',op,payload,bookey_ops.subscription_policy_state(bid));
end $$;

-- Both paths share the lifecycle transition and provider queue. Only the private function
-- can accept an audit actor. A manual decision disarms automatic enforcement even on a no-op.

alter table bookey_ops.audit add column principal text not null default 'portal';
create function bookey_private.transition_business(bid uuid,target text,why text,actor_id uuid,principal_in text) returns void language plpgsql security definer set search_path='' as $$
declare previous text; blocked boolean:=target in ('suspended','revoked');
begin

 if target is null or target not in ('active','past_due','suspended','revoked') or coalesce(length(trim(why)),0) not between 1 and 500 then
   raise exception using errcode='BK400',message='Status and reason required'; end if;
 select status into strict previous from public.businesses where id=bid for update;
 if previous=target then return; end if;
 if previous in ('suspended','revoked') and target='past_due' then raise exception using errcode='BK409',message='Reinstate first'; end if;
 update public.businesses set status=target where id=bid;
 update public.business_members set lifecycle_blocked=blocked where business_id=bid and enabled;
 insert into bookey_ops.audit(business_id,actor,principal,event,reason) values(bid,actor_id,principal_in,previous||' -> '||target,trim(why));
 if blocked or previous in ('suspended','revoked') then
   insert into bookey_ops.auth_sync(user_id,phase) select user_id,'pending' from public.business_members
     where business_id=bid and enabled order by user_id on conflict(user_id) do update set phase='pending',updated_at=clock_timestamp();
 end if;
end $$;

create or replace function bookey_ops.subscription_statement(bid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $billing$
declare
  business_name text;
  entries jsonb;
  balance numeric;
  recorded numeric;
  assignments jsonb;
  period_plan jsonb;
  as_of date := bookey_private.billing_today();
begin
  if not (bookey_private.is_admin() or bookey_private.owns(bid)) then
    raise exception using errcode='BK403', message='Access denied';
  end if;
  select name into business_name from public.businesses where id = bid;
  if business_name is null then raise exception using errcode='BK403', message='Access denied'; end if;
  with amounts as materialized (
    select i.*,bookey_private.settlement(i,as_of) as summary
    from bookey_ops.subscription_invoices i where i.business_id=bid
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'number','BK-INV-'||number,'periodStart',period_start,
    'periodEnd',period_end,'dueOn',due_on,'totalMinor',total_minor) || summary order by period_start desc),'[]'),
    coalesce(sum((summary->>'balanceMinor')::numeric),0),coalesce(sum((summary->>'recordedMinor')::numeric),0)
    into entries,balance,recorded from amounts;
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'revision', a.revision, 'effectiveOn',a.effective_on,
    'firstMonth', a.first_month, 'partialMonth',a.partial_month, 'plan',bookey_private.billing_version_data(v))
    order by a.effective_on desc, a.revision desc), '[]'::jsonb) into assignments
    from bookey_ops.subscription_assignments a join lateral (
      select pv.* from bookey_ops.subscription_plan_versions pv where pv.plan_id = a.plan_id
        and pv.effective_month <= greatest(a.first_month, bookey_private.billing_month(as_of))
      order by pv.effective_month desc, pv.revision desc limit 1
    ) v on true where a.business_id = bid;
  select jsonb_build_object('effectiveOn', a.effective_on, 'firstMonth', a.first_month, 'plan', bookey_private.billing_version_data(v)) into period_plan
    from (select sa.* from bookey_ops.subscription_assignments sa where sa.business_id = bid and sa.first_month <= bookey_private.billing_month(as_of)
      order by sa.first_month desc, sa.effective_on desc, sa.revision desc limit 1) a
    join lateral (select pv.* from bookey_ops.subscription_plan_versions pv where pv.plan_id = a.plan_id
      and pv.effective_month <= bookey_private.billing_month(as_of) order by pv.effective_month desc, pv.revision desc limit 1) v on true;
  return jsonb_build_object('businessId',bid,'businessName',business_name,'currency','LKR',
    'asOf',as_of,'periodPlan',period_plan,'assignments',assignments,'invoices',entries,'recordedMinor',recorded::text,'balanceMinor',balance::text);
end
$billing$;

revoke all on function bookey_private.transition_business(uuid,text,text,uuid,text) from public,anon,authenticated,bookey_portal,bookey_gateway;
create or replace function bookey_ops.lifecycle(bid uuid,target text,why text) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform bookey_private.lock_billing_admin();
  perform bookey_private.transition_business(bid,target,why,auth.uid(),'portal');
  update bookey_ops.subscription_policy set auto_suspend=false,automatic_block=false where business_id=bid;
  if found then
    insert into bookey_ops.audit(business_id,actor,event,reason)
      values(bid,auth.uid(),'manual '||target||' · automatic suspension off',trim(why));
  end if;
end $$;

do $$ begin
  if not exists(select from pg_roles where rolname='bookey_billing_job') then
    create role bookey_billing_job nologin nobypassrls;
  end if;
end $$;
grant usage on schema bookey_ops to bookey_billing_job;

create function bookey_ops.scheduled_businesses() returns setof uuid
language sql stable security definer set search_path='' as $$
  select business_id from bookey_ops.subscription_policy p join public.businesses b on b.id=p.business_id
    where b.is_demo and (p.enabled or p.automatic_block) order by business_id
$$;

create function bookey_ops.evaluate_subscription(bid uuid) returns table(uid uuid)
language plpgsql security definer set search_path='' as $$
declare
  rule bookey_ops.subscription_policy;
  current_status text;
  invoice bookey_ops.subscription_invoices;
  today date := bookey_private.billing_today();
  stage_in text;
begin
  -- Business before invoice, so a manual decision always serializes with enforcement.
  select status into current_status from public.businesses where id=bid and is_demo for update;
  if not found then return; end if;
  select * into rule from bookey_ops.subscription_policy where business_id=bid;
  if not found then return; end if;
  if rule.enabled and exists(select from public.platform_admins where user_id=rule.authorized_by for share) then
    for invoice in select * from bookey_ops.subscription_invoices
      where business_id=bid and due_on<=today order by id for update loop
      if (bookey_private.settlement(invoice,today)->>'balanceMinor')::integer=0 then continue; end if;
      stage_in := case when today=invoice.due_on then 'due' when today<=invoice.grace_through then 'grace' else 'expired' end;
      insert into bookey_ops.subscription_reminders(invoice_id,stage) values(invoice.id,stage_in) on conflict do nothing;
      if stage_in='expired' and rule.auto_suspend and current_status in ('active','past_due') then
        perform bookey_private.transition_business(bid,'suspended','Scheduled after grace · BK-INV-'||invoice.number,rule.authorized_by,'bookey_billing_job');
        current_status := 'suspended';
        update bookey_ops.subscription_policy set automatic_block=true where business_id=bid;
        rule.automatic_block := true;
      end if;
    end loop;
  end if;
  if rule.automatic_block then
    return query select s.user_id from bookey_ops.auth_sync s join public.business_members m using(user_id)
      where m.business_id=bid and s.phase<>'synced' order by s.user_id;
  end if;
end $$;

-- Recheck the scheduled scope before locking the provider queue. A stale retry after
-- reinstatement must never send the original ban.
create function bookey_ops.scheduled_sync_target(bid uuid, uid uuid) returns text
language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.businesses b join bookey_ops.subscription_policy p on p.business_id=b.id
    join public.business_members m on m.business_id=b.id
    where b.is_demo and b.id=bid and b.status='suspended' and p.automatic_block and m.user_id=uid for share of b;
  if not found then return null; end if;
  perform 1 from bookey_ops.auth_sync where user_id=uid and phase<>'synced' for update;
  if not found then return null; end if;
  if exists(select from public.platform_admins where user_id=uid) or exists(select from public.business_members m
    where m.user_id=uid and bookey_ops.member_ok(m.business_id,uid)) then return 'none'; end if;
  return '876000h';
end $$;

create function bookey_ops.scheduled_sync_result(bid uuid,uid uuid,ok boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  if bookey_ops.scheduled_sync_target(bid,uid) is not null then
    update bookey_ops.auth_sync set phase=case when ok then 'synced' else 'failed' end,updated_at=clock_timestamp() where user_id=uid;
  end if;
end $$;

revoke all on function bookey_ops.subscription_policy_state(uuid),bookey_ops.set_subscription_policy(uuid,boolean,boolean,text,uuid)
  from public,anon,authenticated,bookey_gateway,bookey_billing_job;
grant execute on function bookey_ops.subscription_policy_state(uuid),bookey_ops.set_subscription_policy(uuid,boolean,boolean,text,uuid) to bookey_portal;
revoke all on function bookey_ops.scheduled_businesses(),bookey_ops.evaluate_subscription(uuid),
  bookey_ops.scheduled_sync_target(uuid,uuid),bookey_ops.scheduled_sync_result(uuid,uuid,boolean)
  from public,anon,authenticated,bookey_gateway,bookey_portal;
grant execute on function bookey_ops.scheduled_businesses(),bookey_ops.evaluate_subscription(uuid),
  bookey_ops.scheduled_sync_target(uuid,uuid),bookey_ops.scheduled_sync_result(uuid,uuid,boolean) to bookey_billing_job;
