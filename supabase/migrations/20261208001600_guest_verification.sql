create table bookey_private.guest_challenges (
  id uuid primary key, session_hash text not null, email_hash text not null, phone_hash text not null,
  code_hash text not null, issued_at timestamptz not null, attempts integer not null default 0,
  hold_key uuid unique
);
create index guest_email_time on bookey_private.guest_challenges(email_hash,issued_at);
alter table bookey_private.guest_challenges enable row level security;
revoke all on bookey_private.guest_challenges from public, anon, authenticated, bookey_gateway;
grant select,insert,update,delete on bookey_private.guest_challenges to bookey_writer;
create policy verify_guests on bookey_private.guest_challenges for all to bookey_writer using(true) with check(true);

create function bookey_private.issue_code(cid uuid,sess text,email text,phone text,code text)
returns boolean language plpgsql security definer set search_path='' as $$
declare t timestamptz := bookey_private.booking_now();
begin
  perform pg_advisory_xact_lock(hashtextextended('otp:'||email,0));
  if exists(select from bookey_private.guest_challenges where email_hash=email and issued_at>t-interval '1 minute') then return false; end if;
  delete from bookey_private.guest_challenges where issued_at<t-interval '1 day'
    or (email_hash=email and session_hash=sess and hold_key is null);
  insert into bookey_private.guest_challenges(id,session_hash,email_hash,phone_hash,code_hash,issued_at)
    values(cid,sess,email,phone,code,t);
  return true;
end $$;

create function bookey_private.guest_hold(k uuid,token text,phone text,ip text,unit uuid,starts timestamptz,
  slots integer,cid uuid,sess text,code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare challenge bookey_private.guest_challenges; receipt jsonb; t timestamptz := bookey_private.booking_now();
begin
  select * into challenge from bookey_private.guest_challenges where id=cid and session_hash=sess and phone_hash=phone for update;
  if not found then return null; end if;
  if challenge.hold_key is null then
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
  if not exists(select from bookey_private.reservations where id=(receipt->>'id')::uuid and is_demo) then
    raise exception using errcode='BK403',message='unavailable';
  end if;
  return receipt || jsonb_build_object('serverTime',t,'quote',jsonb_build_object(
    'currency','LKR','demo',true,'base',receipt->'venueMinor','tax',0,'serviceFee',receipt->'feeMinor',
    'total',(receipt->>'venueMinor')::bigint+(receipt->>'feeMinor')::bigint,
    'dueNow',receipt->'feeMinor','dueAtVenue',receipt->'venueMinor'));
end $$;

grant create on schema bookey_private to bookey_writer;
alter function bookey_private.issue_code(uuid,text,text,text,text) owner to bookey_writer;
alter function bookey_private.guest_hold(uuid,text,text,text,uuid,timestamptz,integer,uuid,text,text) owner to bookey_writer;
revoke create on schema bookey_private from bookey_writer;
revoke all on function bookey_private.issue_code(uuid,text,text,text,text),
 bookey_private.guest_hold(uuid,text,text,text,uuid,timestamptz,integer,uuid,text,text) from public,anon,authenticated;
grant execute on function bookey_private.issue_code(uuid,text,text,text,text),
 bookey_private.guest_hold(uuid,text,text,text,uuid,timestamptz,integer,uuid,text,text) to bookey_gateway;

-- Only the trusted gateway can pass a customer identity already verified by Auth.
create function bookey_private.customer_hold(k uuid,token text,phone text,ip text,customer uuid,unit uuid,starts timestamptz,slots integer)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if customer is null then raise exception using errcode='BK403',message='verification_required'; end if;
  return bookey_private.create_hold(k,token,phone,ip,customer,unit,starts,slots);
end $$;
grant create on schema bookey_private to bookey_writer;
alter function bookey_private.customer_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer) owner to bookey_writer;
revoke create on schema bookey_private from bookey_writer;
revoke execute on function bookey_private.create_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer) from bookey_gateway;
revoke all on function bookey_private.customer_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer) from public,anon,authenticated;
grant execute on function bookey_private.customer_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer) to bookey_gateway;
