-- Versioned monthly subscriptions. No plan, commercial price or invoice is installed by this migration.
create table bookey_ops.subscription_plans (
  id uuid primary key,
  created_by uuid not null,
  created_at timestamptz not null default clock_timestamp()
);

create table bookey_ops.subscription_plan_versions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references bookey_ops.subscription_plans,
  revision integer not null check (revision > 0),
  effective_month date not null check (extract(day from effective_month) = 1),
  name text not null check (length(btrim(name)) between 1 and 100),
  monthly_minor integer not null check (monthly_minor >= 0),
  due_days smallint not null check (due_days between 0 and 365),
  grace_days smallint not null check (grace_days between 0 and 365),
  created_by uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  unique (plan_id, revision)
);
create index subscription_versions_effective on bookey_ops.subscription_plan_versions (plan_id, effective_month desc, revision desc);

create table bookey_ops.subscription_assignments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses,
  plan_id uuid not null references bookey_ops.subscription_plans,
  revision integer not null check (revision > 0),
  effective_on date not null,
  first_month date not null check (extract(day from first_month) = 1),
  partial_month text not null check (partial_month in ('full_month','next_month')),
  created_by uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  unique (business_id, revision)
);
create index subscription_assignment_effective on bookey_ops.subscription_assignments (business_id, first_month desc, effective_on desc, revision desc);
create index subscription_assignment_plan on bookey_ops.subscription_assignments (plan_id);

create table bookey_ops.subscription_invoices (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  business_id uuid not null references public.businesses,
  period_start date not null check (extract(day from period_start) = 1),
  period_end date not null check (period_end = (period_start + interval '1 month')::date),
  issued_at timestamptz not null,
  due_on date not null,
  grace_through date not null check (grace_through >= due_on),
  currency text not null check (currency = 'LKR'),
  lines jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) > 0),
  total_minor integer not null check (total_minor >= 0),
  terms jsonb not null check (jsonb_typeof(terms) = 'object'),
  customer jsonb not null check (jsonb_typeof(customer) = 'object'),
  issuer jsonb not null check (jsonb_typeof(issuer) = 'object'),
  draft_revision text not null check (length(draft_revision) = 64),
  issued_by uuid not null,
  unique (business_id, period_start)
);

create table bookey_ops.subscription_requests (
  operation uuid primary key,
  actor uuid not null,
  command text not null check (command in ('plan','assign','issue')),
  intent jsonb not null,
  result jsonb not null,
  created_at timestamptz not null default clock_timestamp()
);

create function bookey_private.immutable_subscription() returns trigger
language plpgsql set search_path = '' as $billing$
begin
  raise exception using errcode = 'BK409', message = 'issued_billing_history_is_immutable';
end
$billing$;
revoke all on function bookey_private.immutable_subscription() from public, anon, authenticated, bookey_portal, bookey_gateway;

do $billing$
declare table_name text;
begin
  foreach table_name in array array['subscription_plans','subscription_plan_versions','subscription_assignments','subscription_invoices','subscription_requests'] loop
    execute format('alter table bookey_ops.%I enable row level security', table_name);
    execute format('revoke all on table bookey_ops.%I from public, anon, authenticated, bookey_portal, bookey_gateway, bookey_writer', table_name);
    execute format('create trigger immutable_subscription before update or delete on bookey_ops.%I for each row execute function bookey_private.immutable_subscription()', table_name);
  end loop;
end
$billing$;

create function bookey_private.billing_hash(value jsonb) returns text
language sql immutable strict set search_path = '' as $billing$
  select encode(sha256(convert_to(value::text, 'UTF8')), 'hex')
$billing$;

create function bookey_private.billing_today() returns date
language sql stable set search_path = '' as $billing$
  select (statement_timestamp() at time zone 'Asia/Colombo')::date
$billing$;

create function bookey_private.billing_month(value date) returns date
language sql immutable strict set search_path = '' as $billing$
  select date_trunc('month', value::timestamp)::date
$billing$;

-- All term writers take the exclusive billing gate. Issue takes shared, then the
-- operation key and business gate. These locks never enter the booking or payment lock order.
create function bookey_private.lock_billing_admin() returns void
language plpgsql volatile set search_path = '' as $billing$
begin
  perform 1 from public.platform_admins where user_id = (select auth.uid()) for share;
  if not found then raise exception using errcode='BK403', message='Access denied'; end if;
end
$billing$;

create function bookey_private.billing_replay(cmd text, op uuid, payload jsonb) returns jsonb
language plpgsql volatile set search_path = '' as $billing$
declare previous bookey_ops.subscription_requests;
begin
  if op is null then raise exception using errcode='BK422', message='billing_operation_required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('subscription-operation:' || op::text, 0));
  select * into previous from bookey_ops.subscription_requests where operation = op;
  if not found then return null; end if;
  if previous.actor is distinct from (select auth.uid()) or previous.command <> cmd or previous.intent is distinct from payload then
    raise exception using errcode='BK409', message='billing_operation_conflict';
  end if;
  return previous.result;
end
$billing$;

create function bookey_private.billing_record(cmd text, op uuid, payload jsonb, response jsonb) returns jsonb
language sql volatile set search_path = '' as $billing$
  insert into bookey_ops.subscription_requests(operation, actor, command, intent, result)
  values (op, (select auth.uid()), cmd, payload, response) returning result
$billing$;

create function bookey_private.billing_version_data(v bookey_ops.subscription_plan_versions) returns jsonb
language sql immutable set search_path = '' as $billing$
  select jsonb_build_object('id', v.id, 'planId', v.plan_id, 'revision', v.revision,
    'effectiveMonth', v.effective_month, 'name', v.name, 'monthlyMinor', v.monthly_minor,
    'dueDays', v.due_days, 'graceDays', v.grace_days)
$billing$;

create function bookey_ops.save_subscription_plan(pid uuid, expected integer, effective date,
  label text, amount integer, due integer, grace integer, op uuid) returns jsonb
language plpgsql security definer set search_path = '' as $billing$
declare
  payload jsonb := jsonb_build_array(pid, expected, effective, btrim(label), amount, due, grace);
  response jsonb;
  current_revision integer;
  v bookey_ops.subscription_plan_versions;
begin
  perform bookey_ops.require_admin();
  perform pg_advisory_xact_lock(hashtextextended('subscription-terms', 0));
  perform bookey_private.lock_billing_admin();
  response := bookey_private.billing_replay('plan', op, payload);
  if response is not null then return response; end if;
  if pid is null or expected is null or expected < 0 or effective is null or
     effective <> bookey_private.billing_month(effective) or effective < bookey_private.billing_month(bookey_private.billing_today())
     or label is null or length(btrim(label)) not between 1 and 100 or amount is null or amount < 0
     or due is null or due not between 0 and 365 or grace is null or grace not between 0 and 365 then
    raise exception using errcode='BK422', message='invalid_subscription_terms';
  end if;
  select coalesce(max(revision), 0) into current_revision from bookey_ops.subscription_plan_versions where plan_id = pid;
  if expected <> current_revision then raise exception using errcode='BK409', message='billing_terms_changed'; end if;
  if current_revision = 0 then insert into bookey_ops.subscription_plans(id,created_by) values (pid, (select auth.uid())); end if;
  insert into bookey_ops.subscription_plan_versions(plan_id, revision, effective_month, name, monthly_minor, due_days, grace_days, created_by)
  values (pid, current_revision + 1, effective, btrim(label), amount, due, grace, (select auth.uid())) returning * into v;
  return bookey_private.billing_record('plan', op, payload, bookey_private.billing_version_data(v));
end
$billing$;

create function bookey_ops.subscription_catalog() returns jsonb
language plpgsql stable security definer set search_path = '' as $billing$
begin
  perform bookey_ops.require_admin();
  return coalesce((select jsonb_agg(bookey_private.billing_version_data(v) order by v.name, v.plan_id, v.revision desc)
    from bookey_ops.subscription_plan_versions v), '[]'::jsonb);
end
$billing$;

create function bookey_private.assignment_review(bid uuid, pid uuid, effective date, treatment text) returns jsonb
language plpgsql stable set search_path = '' as $billing$
declare
  first_period date;
  start_month date;
  v bookey_ops.subscription_plan_versions;
  current_revision integer;
  continuing_minor integer := 0;
  result jsonb;
begin
  if bid is null or pid is null or effective is null or effective < bookey_private.billing_today()
     or treatment is null or treatment not in ('full_month','next_month') then
    raise exception using errcode='BK422', message='invalid_subscription_assignment';
  end if;
  if not exists(select from bookey_ops.accounts where business_id = bid) then
    raise exception using errcode='BK422', message='registered_business_required';
  end if;
  start_month := bookey_private.billing_month(effective);
  first_period := case when effective > start_month and treatment = 'next_month'
    then (start_month + interval '1 month')::date else start_month end;
  select * into v from bookey_ops.subscription_plan_versions
    where plan_id = pid and effective_month <= first_period order by effective_month desc, revision desc limit 1;
  if not found then raise exception using errcode='BK422', message='no_effective_subscription_plan'; end if;
  if exists(select from bookey_ops.subscription_invoices where business_id = bid and period_start >= first_period) then
    raise exception using errcode='BK409', message='subscription_period_issued';
  end if;
  -- Match the draft's first_month/effective_on/revision precedence. An earlier
  -- effective date cannot replace a later assignment for the same billing month.
  if exists(select from bookey_ops.subscription_assignments a where a.business_id = bid
      and a.first_month = first_period and a.effective_on > effective) then
    raise exception using errcode='BK409', message='subscription_assignment_superseded';
  end if;
  select coalesce(max(revision), 0) into current_revision from bookey_ops.subscription_assignments where business_id = bid;
  if first_period > start_month then
    select coalesce((select i.total_minor from bookey_ops.subscription_invoices i where i.business_id = bid and i.period_start = start_month),
      (select pv.monthly_minor from (
        select a.plan_id from bookey_ops.subscription_assignments a where a.business_id = bid and a.first_month <= start_month
        order by a.first_month desc, a.effective_on desc, a.revision desc limit 1
       ) existing join lateral (
        select v2.monthly_minor from bookey_ops.subscription_plan_versions v2 where v2.plan_id = existing.plan_id and v2.effective_month <= start_month
        order by v2.effective_month desc, v2.revision desc limit 1
       ) pv on true), 0) into continuing_minor;
  end if;
  result := jsonb_build_object('businessId', bid, 'effectiveOn', effective, 'firstMonth', first_period,
    'partialMonth', treatment, 'startingMonthMinor', case when first_period = start_month then v.monthly_minor else continuing_minor end,
    'newPlanStartingMonthMinor', case when first_period = start_month then v.monthly_minor else 0 end,
    'currentRevision', current_revision, 'plan', bookey_private.billing_version_data(v));
  return result || jsonb_build_object('review', bookey_private.billing_hash(result));
end
$billing$;

create function bookey_ops.review_subscription_assignment(bid uuid, pid uuid, effective date, treatment text) returns jsonb
language plpgsql stable security definer set search_path = '' as $billing$
begin
  perform bookey_ops.require_admin();
  return bookey_private.assignment_review(bid, pid, effective, treatment);
end
$billing$;

create function bookey_ops.assign_subscription(bid uuid, pid uuid, effective date, treatment text, reviewed text, op uuid) returns jsonb
language plpgsql security definer set search_path = '' as $billing$
declare
  payload jsonb := jsonb_build_array(bid, pid, effective, treatment, reviewed);
  response jsonb;
  preview jsonb;
  row_id uuid;
begin
  perform bookey_ops.require_admin();
  perform pg_advisory_xact_lock(hashtextextended('subscription-terms', 0));
  perform bookey_private.lock_billing_admin();
  response := bookey_private.billing_replay('assign', op, payload);
  if response is not null then return response; end if;
  perform pg_advisory_xact_lock(hashtextextended('subscription-business:' || bid::text, 0));
  preview := bookey_private.assignment_review(bid, pid, effective, treatment);
  if reviewed is distinct from preview->>'review' then raise exception using errcode='BK409', message='billing_terms_changed'; end if;
  insert into bookey_ops.subscription_assignments(business_id, plan_id, revision, effective_on, first_month, partial_month, created_by)
  values (bid, pid, (preview->>'currentRevision')::integer + 1, effective, (preview->>'firstMonth')::date, treatment, (select auth.uid()))
  returning id into row_id;
  insert into bookey_ops.audit(business_id, actor, event, reason)
  values (bid, (select auth.uid()), 'subscription_assigned', row_id::text);
  return bookey_private.billing_record('assign', op, payload, preview || jsonb_build_object('id', row_id));
end
$billing$;

-- An assignment starts one whole monthly price. A deferred partial month does not
-- displace an earlier paid plan until the displayed first invoice month.
create function bookey_private.billing_draft_data(bid uuid, period date, issued_on date) returns jsonb
language plpgsql stable set search_path = '' as $billing$
declare
  assignment bookey_ops.subscription_assignments;
  version_row bookey_ops.subscription_plan_versions;
  customer jsonb;
  month_end date;
  terms jsonb;
  draft jsonb;
begin
  if period is null or period <> bookey_private.billing_month(period) then
    raise exception using errcode='BK422', message='invalid_billing_month';
  end if;
  select jsonb_build_object('name', b.name, 'contact', a.contact, 'email', a.email, 'city', a.city, 'district', a.district)
    into customer from public.businesses b join bookey_ops.accounts a on a.business_id = b.id where b.id = bid;
  if customer is null then raise exception using errcode='BK422', message='registered_business_required'; end if;
  month_end := (period + interval '1 month')::date;
  select * into assignment from bookey_ops.subscription_assignments where business_id = bid and first_month <= period
    order by first_month desc, effective_on desc, revision desc limit 1;
  if not found then
    return jsonb_build_object('state', 'unconfigured', 'businessId', bid, 'periodStart', period, 'periodEnd', month_end);
  end if;
  select * into version_row from bookey_ops.subscription_plan_versions where plan_id = assignment.plan_id and effective_month <= period
    order by effective_month desc, revision desc limit 1;
  if not found then raise exception using errcode='BK422', message='no_effective_subscription_plan'; end if;
  terms := jsonb_build_object('assignmentId', assignment.id, 'assignmentRevision', assignment.revision,
    'effectiveOn', assignment.effective_on, 'firstMonth', assignment.first_month, 'partialMonth', assignment.partial_month,
    'plan', bookey_private.billing_version_data(version_row));
  draft := jsonb_build_object('state','draft','businessId',bid,'customer',customer,'terms',terms,'periodStart',period,
    'periodEnd',month_end,'periodStartAt',to_char(period::timestamp at time zone 'Asia/Colombo' at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'periodEndAt',to_char(month_end::timestamp at time zone 'Asia/Colombo' at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'issueOn',issued_on,'dueOn',issued_on + version_row.due_days,'graceThrough',issued_on + version_row.due_days + version_row.grace_days,
    'currency','LKR','lines',jsonb_build_array(jsonb_build_object('description', version_row.name, 'quantity', 1,
      'unitMinor', version_row.monthly_minor, 'amountMinor', version_row.monthly_minor)), 'totalMinor', version_row.monthly_minor,
    'recordedMinor', 0, 'balanceMinor', version_row.monthly_minor);
  return draft || jsonb_build_object('review',bookey_private.billing_hash(draft));
end
$billing$;

create function bookey_private.billing_status(amount integer, due date, as_of date) returns text
language sql immutable strict set search_path = '' as $billing$
  select case when amount = 0 then 'zero_balance' when as_of > due then 'overdue' else 'unpaid' end
$billing$;

create function bookey_private.billing_invoice_data(i bookey_ops.subscription_invoices, as_of date) returns jsonb
language sql immutable set search_path = '' as $billing$
  select jsonb_build_object('state','issued','id',i.id,'number','BK-INV-' || i.number::text,'businessId',i.business_id,
    'customer',i.customer,'issuer',i.issuer,'terms',i.terms,'periodStart',i.period_start,'periodEnd',i.period_end,
    'issuedAt',to_char(i.issued_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'issueOn',(i.issued_at at time zone 'Asia/Colombo')::date,'dueOn',i.due_on,'graceThrough',i.grace_through,
    'currency',i.currency,'lines',i.lines,'totalMinor',i.total_minor,'recordedMinor',0,'balanceMinor',i.total_minor,
    'status',bookey_private.billing_status(i.total_minor, i.due_on, as_of))
$billing$;

create function bookey_ops.review_subscription_invoice(bid uuid, period date) returns jsonb
language plpgsql stable security definer set search_path = '' as $billing$
declare existing bookey_ops.subscription_invoices;
begin
  perform bookey_ops.require_admin();
  select * into existing from bookey_ops.subscription_invoices where business_id = bid and period_start = period;
  if found then return bookey_private.billing_invoice_data(existing, bookey_private.billing_today()); end if;
  return bookey_private.billing_draft_data(bid, period, bookey_private.billing_today());
end
$billing$;

-- Only these four published, versioned company fields may be frozen. The
-- deployment's src/config/company.ts supplies their values; the browser never does.
create function bookey_private.approved_invoice_issuer(identity_data jsonb) returns boolean
language sql immutable set search_path = '' as $billing$
  select coalesce(jsonb_typeof(identity_data) = 'object'
    and identity_data ?& array['name','phone','email','website']
    and identity_data - array['name','phone','email','website'] = '{}'::jsonb
    and jsonb_typeof(identity_data->'name') = 'string' and jsonb_typeof(identity_data->'phone') = 'string'
    and jsonb_typeof(identity_data->'email') = 'string' and jsonb_typeof(identity_data->'website') = 'string'
    and encode(sha256(convert_to(concat_ws(chr(31),identity_data->>'name',identity_data->>'phone',
      identity_data->>'email',identity_data->>'website'), 'UTF8')), 'hex')
      = 'eb07797415193096dceb00d1d45034f93f1a7031f2eb7218bfd63e49f42ba3b3', false)
$billing$;

create function bookey_ops.issue_subscription_invoice(bid uuid, period date, reviewed text, issuer_info jsonb, op uuid) returns jsonb
language plpgsql security definer set search_path = '' as $billing$
declare
  payload jsonb := jsonb_build_array(bid, period, reviewed, issuer_info);
  response jsonb;
  draft jsonb;
  invoice bookey_ops.subscription_invoices;
  stamp timestamptz;
  issue_day date;
begin
  perform bookey_ops.require_admin();
  perform pg_advisory_xact_lock_shared(hashtextextended('subscription-terms', 0));
  perform bookey_private.lock_billing_admin();
  response := bookey_private.billing_replay('issue', op, payload);
  if response is not null then
    select * into strict invoice from bookey_ops.subscription_invoices where id = (response->>'id')::uuid;
    return bookey_private.billing_invoice_data(invoice, bookey_private.billing_today());
  end if;
  if not bookey_private.approved_invoice_issuer(issuer_info) then
    raise exception using errcode='BK422', message='unapproved_invoice_identity';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('subscription-business:' || bid::text, 0));
  stamp := clock_timestamp();
  issue_day := (stamp at time zone 'Asia/Colombo')::date;
  select * into invoice from bookey_ops.subscription_invoices where business_id = bid and period_start = period;
  if found then
    if reviewed is distinct from invoice.draft_revision then raise exception using errcode='BK409', message='subscription_period_issued'; end if;
    response := bookey_private.billing_invoice_data(invoice, issue_day);
    return bookey_private.billing_record('issue', op, payload, response);
  end if;
  perform 1 from public.businesses b join bookey_ops.accounts a on a.business_id = b.id
    where b.id = bid for share of b, a;
  draft := bookey_private.billing_draft_data(bid, period, issue_day);
  if draft->>'state' <> 'draft' then raise exception using errcode='BK422', message='no_effective_subscription_plan'; end if;
  if reviewed is distinct from draft->>'review' then raise exception using errcode='BK409', message='billing_draft_changed'; end if;
  insert into bookey_ops.subscription_invoices(business_id, period_start, period_end, issued_at, due_on, grace_through,
    currency, lines, total_minor, terms, customer, issuer, draft_revision, issued_by)
  values (bid, period, (draft->>'periodEnd')::date, stamp, (draft->>'dueOn')::date, (draft->>'graceThrough')::date,
    'LKR', draft->'lines', (draft->>'totalMinor')::integer, draft->'terms', draft->'customer', issuer_info, reviewed, (select auth.uid()))
  returning * into invoice;
  insert into bookey_ops.audit(business_id, actor, event, reason)
    values (bid, (select auth.uid()), 'subscription_invoice_issued', invoice.id::text);
  response := bookey_private.billing_invoice_data(invoice, issue_day);
  return bookey_private.billing_record('issue', op, payload, response);
end
$billing$;

create function bookey_ops.subscription_statement(bid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $billing$
declare
  business_name text;
  entries jsonb;
  balance numeric;
  assignments jsonb;
  period_plan jsonb;
  as_of date := bookey_private.billing_today();
begin
  if not (bookey_private.is_admin() or bookey_private.owns(bid)) then
    raise exception using errcode='BK403', message='Access denied';
  end if;
  select name into business_name from public.businesses where id = bid;
  if business_name is null then raise exception using errcode='BK403', message='Access denied'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'number','BK-INV-' || i.number::text,
    'periodStart',i.period_start,'periodEnd',i.period_end,'dueOn',i.due_on,'totalMinor',i.total_minor,
    'recordedMinor',0,'balanceMinor',i.total_minor,'status',bookey_private.billing_status(i.total_minor, i.due_on, as_of))
    order by i.period_start desc), '[]'::jsonb), coalesce(sum(i.total_minor),0)
    into entries, balance from bookey_ops.subscription_invoices i where i.business_id = bid;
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
    'asOf',as_of,'periodPlan',period_plan,'assignments',assignments,'invoices',entries,'recordedMinor','0','balanceMinor',balance::text);
end
$billing$;

create function bookey_ops.subscription_invoice(invoice_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $billing$
declare row_data bookey_ops.subscription_invoices;
begin
  select * into row_data from bookey_ops.subscription_invoices where id = invoice_id;
  if not found or not (bookey_private.is_admin() or bookey_private.owns(row_data.business_id)) then
    raise exception using errcode='BK403', message='Access denied';
  end if;
  return bookey_private.billing_invoice_data(row_data, bookey_private.billing_today());
end
$billing$;

revoke all on function bookey_private.lock_billing_admin(), bookey_private.billing_hash(jsonb), bookey_private.billing_today(),
  bookey_private.billing_month(date), bookey_private.billing_replay(text,uuid,jsonb),
  bookey_private.billing_record(text,uuid,jsonb,jsonb), bookey_private.billing_version_data(bookey_ops.subscription_plan_versions),
  bookey_private.assignment_review(uuid,uuid,date,text), bookey_private.billing_draft_data(uuid,date,date),
  bookey_private.billing_status(integer,date,date), bookey_private.billing_invoice_data(bookey_ops.subscription_invoices,date),
  bookey_private.approved_invoice_issuer(jsonb) from public, anon, authenticated, bookey_portal, bookey_gateway, bookey_writer;

revoke all on function bookey_ops.save_subscription_plan(uuid,integer,date,text,integer,integer,integer,uuid),
  bookey_ops.subscription_catalog(), bookey_ops.review_subscription_assignment(uuid,uuid,date,text),
  bookey_ops.assign_subscription(uuid,uuid,date,text,text,uuid), bookey_ops.review_subscription_invoice(uuid,date),
  bookey_ops.issue_subscription_invoice(uuid,date,text,jsonb,uuid), bookey_ops.subscription_statement(uuid),
  bookey_ops.subscription_invoice(uuid) from public, anon, authenticated, bookey_gateway, bookey_writer;

grant execute on function bookey_ops.save_subscription_plan(uuid,integer,date,text,integer,integer,integer,uuid),
  bookey_ops.subscription_catalog(), bookey_ops.review_subscription_assignment(uuid,uuid,date,text),
  bookey_ops.assign_subscription(uuid,uuid,date,text,text,uuid), bookey_ops.review_subscription_invoice(uuid,date),
  bookey_ops.issue_subscription_invoice(uuid,date,text,jsonb,uuid), bookey_ops.subscription_statement(uuid),
  bookey_ops.subscription_invoice(uuid) to bookey_portal;
