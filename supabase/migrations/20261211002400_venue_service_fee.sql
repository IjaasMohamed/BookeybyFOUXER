-- FOUXER configures customer fees separately from venue rates, commissions and payment activation.
create table bookey_ops.venue_fee_changes (
  operation uuid primary key,
  business_id uuid not null,
  venue_id uuid not null,
  actor uuid not null,
  previous_minor integer check (previous_minor >= 0),
  fee_minor integer not null check (fee_minor >= 0),
  recorded_at timestamptz not null default clock_timestamp(),
  foreign key (business_id, venue_id) references public.venues(business_id, id)
);
alter table bookey_ops.venue_fee_changes enable row level security;
revoke all on bookey_ops.venue_fee_changes from public, anon, authenticated, bookey_portal, bookey_gateway, bookey_writer;
create function bookey_ops.immutable_venue_fee_change() returns trigger language plpgsql set search_path = '' as $$
begin raise exception using errcode='BK403', message='Venue fee history is append-only'; end $$;
revoke all on function bookey_ops.immutable_venue_fee_change() from public, anon, authenticated, bookey_portal, bookey_gateway;
create trigger venue_fee_changes_immutable before update or delete on bookey_ops.venue_fee_changes
for each row execute function bookey_ops.immutable_venue_fee_change();
create index venue_fee_changes_venue on bookey_ops.venue_fee_changes(business_id, venue_id);

-- Direct operator maintenance takes the same gate as other booking configuration.
create trigger venue_fee_configuration_gate before insert or update or delete on bookey_private.venue_fees
for each statement execute function bookey_private.configuration_gate();

create or replace function bookey_ops.review_venues() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform bookey_ops.require_admin();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', v.id, 'name', v.name, 'business', b.name, 'businessId', b.id,
      'serviceFeeMinor', f.fee_minor
    ) order by b.name, v.name, v.id), '[]'::jsonb)
    from public.venues v join public.businesses b on b.id = v.business_id
    left join bookey_private.venue_fees f on f.venue_id = v.id
  );
end $$;

create function bookey_ops.set_venue_fee(bid uuid, vid uuid, amount integer, expected_fee integer, op uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  receipt bookey_ops.venue_fee_changes;
  previous integer;
begin
  perform bookey_ops.require_admin();
  if bid is null or vid is null or amount is null or amount < 0 or expected_fee < 0 or op is null then
    raise exception using errcode='BK400', message='invalid_service_fee';
  end if;
  -- Acquire the strongest required configuration mode before any venue or row locks.
  perform pg_advisory_xact_lock(hashtextextended('bookey:configuration', 0));
  perform bookey_ops.require_admin();
  select * into receipt from bookey_ops.venue_fee_changes c where c.operation = op;
  if found then
    if receipt.actor <> auth.uid() or receipt.business_id <> bid
       or receipt.venue_id <> vid or receipt.fee_minor <> amount
       or receipt.previous_minor is distinct from expected_fee then
      raise exception using errcode='BK409', message='key_reused';
    end if;
  else
    perform bookey_private.lock_venue(vid);
    if not exists(select from public.venues v where v.business_id = bid and v.id = vid) then
      raise exception using errcode='BK403', message='Access denied';
    end if;
    select f.fee_minor into previous from bookey_private.venue_fees f where f.venue_id = vid for update;
    if previous is distinct from expected_fee then
      raise exception using errcode='BK409', message='venue_fee_changed';
    end if;
    if previous is distinct from amount then
      insert into bookey_private.venue_fees(venue_id, fee_minor) values(vid, amount)
      on conflict(venue_id) do update set fee_minor = excluded.fee_minor;
      insert into bookey_ops.audit(business_id, actor, event, reason)
      values(bid, auth.uid(), 'venue_service_fee_changed',
        'Venue ' || vid::text || ', LKR minor units ' || coalesce(previous::text, 'unconfigured') || ' to ' || amount::text);
    end if;
    insert into bookey_ops.venue_fee_changes(operation, business_id, venue_id, actor, previous_minor, fee_minor)
    values(op, bid, vid, auth.uid(), previous, amount) returning * into receipt;
  end if;
  return jsonb_build_object('operation', receipt.operation, 'business', receipt.business_id,
    'venue', receipt.venue_id, 'previousFeeMinor', receipt.previous_minor, 'serviceFeeMinor', receipt.fee_minor,
    'changed', receipt.previous_minor is distinct from receipt.fee_minor, 'recordedAt', receipt.recorded_at);
end $$;
revoke all on function bookey_ops.set_venue_fee(uuid,uuid,integer,integer,uuid) from public, anon, authenticated, bookey_gateway;
grant execute on function bookey_ops.set_venue_fee(uuid,uuid,integer,integer,uuid) to bookey_portal;
