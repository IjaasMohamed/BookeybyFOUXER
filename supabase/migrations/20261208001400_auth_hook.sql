-- Supabase Auth calls this hook before minting or refreshing a token. Enable the hook on the existing project.
alter table bookey_ops.accounts add column valid_since timestamptz not null default clock_timestamp();
create function bookey_ops.rotate_session_boundary() returns trigger language plpgsql set search_path='' as $$
begin
 if old.epoch is distinct from new.epoch then new.valid_since:=clock_timestamp(); end if;
 return new;
end $$;
create trigger account_session_boundary before update of epoch on bookey_ops.accounts for each row execute function bookey_ops.rotate_session_boundary();

create function public.bookey_access_token_hook(event jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=(event->>'user_id')::uuid; a bookey_ops.accounts; problem text;
begin
 select * into a from bookey_ops.accounts where user_id=uid;
 if found then
   if a.phase='issued' and a.expires_at<=statement_timestamp() then problem:='Issued credentials expired';
   elsif a.phase='pending' then problem:='Credentials pending';
   elsif not exists(select from public.business_members m where m.user_id=uid and bookey_ops.member_ok(m.business_id,uid)) then problem:='Account inactive';
   elsif event->>'authentication_method'='token_refresh' and not exists(select from auth.sessions s
     where s.id=(event #>> '{claims,session_id}')::uuid and s.user_id=uid and s.created_at>=a.valid_since) then
     problem:='Sign in again';
   end if;
 end if;
 if problem is not null then return jsonb_build_object('error',jsonb_build_object('http_code',403,'message',problem)); end if;
 return jsonb_build_object('claims',event->'claims');
end $$;
revoke all on function public.bookey_access_token_hook(jsonb),bookey_ops.rotate_session_boundary() from public,anon,authenticated;
do $$ begin
 if exists(select from pg_roles where rolname='supabase_auth_admin') then
   grant usage on schema public to supabase_auth_admin;
   grant execute on function public.bookey_access_token_hook(jsonb) to supabase_auth_admin;
 end if;
end $$;

-- A suspended business owner may also staff another active venue. Evaluate the remaining tenant grants.
create or replace function bookey_ops.session_state() returns text language plpgsql stable security definer set search_path='' as $$
declare access text:=bookey_ops.credential_state(); usable boolean;
begin
 if access not in ('business','inactive') then return access; end if;
 select exists(select from public.business_members m where m.user_id=(select auth.uid())
   and bookey_ops.member_ok(m.business_id,m.user_id)) into usable;
 if usable and bookey_ops.credential_ok((select auth.uid())) then return 'business'; end if;
 return 'inactive';
end $$;
