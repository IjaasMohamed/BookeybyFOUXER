create or replace function bookey_ops.participate(key_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare i bookey_extra.invites; p bookey_extra.plans; uid uuid:=auth.uid(); current_plan jsonb;
begin
 perform bookey_customer.request('{"action":"session"}');
 select a.* into p from bookey_extra.plans a join bookey_extra.invites b on b.plan=a.id where b.digest=key_hash;
 if not found then raise exception using errcode='BK403'; end if;
 perform bookey_private.lock_venue(p.venue);
 select * into i from bookey_extra.invites where digest=key_hash for update;
 if not found or i.revoked or i.expires<=bookey_private.booking_now() or (i.participant is not null and i.participant<>uid)
 or not exists(select from auth.users where id=uid and email_confirmed_at is not null and bookey_extra.hash(lower(email))=i.recipient)
 or not exists(select from public.venues v join public.businesses b on b.id=v.business_id where v.id=p.venue and b.status='active') then raise exception using errcode='BK403'; end if;
 -- Summary orders live receipts by occurrence and ordinal. The quote stays as issued.
 current_plan:=bookey_extra.summary(p.id);
 if current_plan->>'state' is distinct from 'confirmed' or current_plan#>>'{items,0,start}' is null then raise exception using errcode='BK403'; end if;
 update bookey_extra.invites set participant=uid where digest=key_hash;
 return jsonb_build_object('venue',p.snapshot->'name','start',current_plan#>'{items,0,start}',
  'share',current_plan->'shares'->(i.seat-1));
end $$;
