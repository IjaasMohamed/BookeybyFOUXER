-- Runtime roles cannot enable the disposable review environment.
create schema bookey_privacy;
revoke all on schema bookey_privacy from public,anon,authenticated;
create table bookey_privacy.rehearsal(enabled boolean primary key check(enabled));
create table bookey_privacy.documents(
 kind text check(kind in ('privacy','booking','merchant','cookies','retention')),
 version int check(version>0), primary key(kind,version),
 body text not null check(length(trim(body)) between 10 and 4000),
 material boolean not null, days int check(days between 0 and 36500),
 author uuid, created timestamptz not null default clock_timestamp()
);
create table bookey_privacy.decisions(
 kind text,version int,stage text check(stage in ('approved','published')),
 primary key(kind,version,stage),foreign key(kind,version) references bookey_privacy.documents,
 actor uuid not null, recorded timestamptz not null default clock_timestamp()
);
insert into bookey_privacy.documents(kind,version,body,material) values
 ('privacy',1,'We use account details, verification proofs and booking history to protect access and manage visits. Venues see their own bookings. Assigned support staff handle cases. Optional updates and analytics have separate choices. Tracking is off. Use Privacy & updates in your account or contact support for access, correction or deletion. Payment and audit history are kept separately. Retention periods, provider and backup handling await review.',true),
 ('booking',1,'Check the venue, time, recorded change deadline and LKR breakdown before confirmation. A hold expires unless confirmed. Pay at the venue. Check your ticket for the available changes and payment history. An outstanding refund needs review and is not proof of payment.',true),
 ('merchant',1,'Authorized staff manage their own venues and bookings. Owners control staff access. Recorded collections, refunds, invoice terms and dispute history remain available for reconciliation. Contact support about account access or disputed entries.',true),
 ('cookies',1,'Session cookies protect account, portal and guest verification. Your language choice can persist. This tab keeps private booking access for recovery. The offline cache holds public assets only. Optional analytics is off and no tracking provider loads.',true),
 ('retention',1,'Profile and online contact references after final settlement for account closure. No duration approved. Accounting and restricted audit history are separate.',true);
create view bookey_privacy.live as
 select distinct on (kind) d.* from bookey_privacy.documents d join bookey_privacy.decisions s using(kind,version)
 where stage='published' order by kind,version desc;
create function bookey_private.notices() returns jsonb language sql security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(kind,jsonb_build_object('version',version,'body',body)),'{}')
 from bookey_privacy.live where kind<>'retention'
$$;
create table bookey_privacy.agreements(
 booking uuid primary key,
 kind text not null default 'booking' check(kind='booking'),version int not null,
 foreign key(kind,version) references bookey_privacy.documents, agreed timestamptz not null default clock_timestamp()
);
create function bookey_privacy.agree() returns trigger language plpgsql security definer set search_path='' as $$
declare v int;
begin
 perform pg_advisory_xact_lock_shared(hashtext('legal:booking'));
 select version into v from bookey_privacy.live where kind='booking';
 if v is not null then
  if nullif(current_setting('bookey.agreement',true),'')::int is distinct from v then raise exception using errcode='BK409',message='terms_changed'; end if;
  insert into bookey_privacy.agreements(booking,version) values(new.id,v);
 end if;
 return new;
end $$;
create trigger accept_terms after update of state on bookey_private.reservations for each row
 when(old.state='held' and new.state='confirmed') execute function bookey_privacy.agree();

create function bookey_privacy.terms(bid uuid) returns jsonb language sql set search_path='' as $$
 select coalesce((select jsonb_build_object('termsVersion',a.version,'termsText',d.body)
 from bookey_privacy.agreements a join bookey_privacy.documents d using(kind,version) where booking=bid),'{}')
$$;
create function bookey_private.confirm_terms(bid uuid,digest text,op uuid,v int) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 perform set_config('bookey.agreement',coalesce(v::text,''),true);
 result:=bookey_private.manage_booking(bid,digest,op,'confirm',null,null,null,null);
 return result||bookey_privacy.terms(bid);
end $$;
create function bookey_private.agreed_ticket(bid uuid,digest text) returns jsonb
language sql security definer set search_path='' as $$
 select bookey_private.read_ticket(bid,digest)||bookey_privacy.terms(bid)
$$;
revoke all on function bookey_private.agreed_ticket(uuid,text),bookey_private.confirm_terms(uuid,text,uuid,int),bookey_private.notices() from public,anon,authenticated;
grant execute on function bookey_private.agreed_ticket(uuid,text),bookey_private.confirm_terms(uuid,text,uuid,int),bookey_private.notices() to bookey_gateway;

alter table bookey_customer.profiles add column revision int not null default 0,
 add column analytics boolean not null default false;
create table bookey_privacy.choices(
 seq bigint generated always as identity primary key,actor uuid not null,purpose text not null check(purpose in ('marketing','analytics')),
 version int not null, agreed boolean not null, recorded timestamptz not null default clock_timestamp()
);
create index choices_actor on bookey_privacy.choices(actor,seq);
-- Version zero records the existing service before a reviewed policy is published.
alter function bookey_customer.request(jsonb) rename to account_request;
revoke all on function bookey_customer.account_request(jsonb) from public,anon,authenticated,bookey_portal;
create function bookey_customer.request(d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); cmd text:=d->>'action'; result jsonb; p bookey_customer.profiles; v int; a boolean; m boolean;
begin
 if cmd='confirmSave' then perform set_config('bookey.agreement',coalesce(d->>'termsVersion',''),true); end if;
 if cmd in ('profile','preferences') then
  perform bookey_customer.account_request('{"action":"session"}');
  select * into strict p from bookey_customer.profiles where actor=uid;
  perform pg_advisory_xact_lock_shared(hashtext('legal:privacy'));
  v:=coalesce((select version from bookey_privacy.live where kind='privacy'),0);
  if p.revision is distinct from (d->>'revision')::int or v is distinct from (d->>'policy')::int then raise exception using errcode='BK409'; end if;
  m:=(d->>'updates')::boolean; a:=coalesce((d->>'analytics')::boolean,p.analytics);
  if cmd='profile' then
   result:=bookey_customer.account_request(d);
  end if;
  update bookey_customer.profiles set revision=revision+1,analytics=a,updates=m where actor=uid;
  if m<>p.updates or cmd='preferences' then insert into bookey_privacy.choices(actor,purpose,version,agreed) values(uid,'marketing',v,m); end if;
  if cmd='preferences' then insert into bookey_privacy.choices(actor,purpose,version,agreed) values(uid,'analytics',v,a); end if;
  cmd:='session'; d:='{"action":"session"}';
 end if;
 result:=bookey_customer.account_request(d);
 if cmd in ('enter','session') then
  select * into strict p from bookey_customer.profiles where actor=uid;
  return result||jsonb_build_object('revision',p.revision,'analytics',p.analytics,
   'policy',coalesce((select version from bookey_privacy.live where kind='privacy'),0),
   'renew',exists(select from bookey_privacy.documents d1 join bookey_privacy.decisions s using(kind,version)
    where kind='privacy' and stage='published' and material and version>coalesce((select max(version) from bookey_privacy.choices where actor=uid),0)));
 elsif cmd in ('ticket','confirmSave') then return result||bookey_privacy.terms((d->>'id')::uuid);
 end if;
 return result;
end $$;
revoke all on function bookey_customer.request(jsonb) from public,anon,authenticated;
grant execute on function bookey_customer.request(jsonb) to bookey_portal;

create function bookey_privacy.policy(d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare topic text:=d->>'kind'; cmd text:=d->>'cmd'; doc bookey_privacy.documents;
begin
 perform bookey_ops.require_admin();
 if cmd<>'policies' then
  perform pg_advisory_xact_lock(hashtext('legal:'||topic));
  select * into doc from bookey_privacy.documents where kind=topic order by version desc limit 1;
  if not found or doc.version is distinct from (d->>'version')::int then raise exception using errcode='BK409'; end if;
  if cmd='draft' then
   insert into bookey_privacy.documents(kind,version,body,material,days,author)
    values(topic,doc.version+1,trim(d->>'body'),(d->>'material')::boolean,(d->>'days')::int,auth.uid());
  else
   if not exists(select from bookey_privacy.rehearsal) or (topic='retention' and doc.days is null)
    or (cmd='published' and not exists(select from bookey_privacy.decisions where kind=topic and version=doc.version and stage='approved'))
    then raise exception using errcode='BK403'; end if;
   insert into bookey_privacy.decisions values(topic,doc.version,cmd,auth.uid(),clock_timestamp());
   if cmd='published' and topic='privacy' and doc.material then
    update bookey_customer.profiles set analytics=false,updates=false,revision=revision+1 where enabled;
   end if;
  end if;
 end if;
 return jsonb_build_object('demo',exists(select from bookey_privacy.rehearsal),'documents',
 (select jsonb_agg(to_jsonb(x)||jsonb_build_object('history',coalesce((select jsonb_agg(s order by recorded)
   from bookey_privacy.decisions s where s.kind=x.kind and s.version=x.version),'[]')) order by x.kind)
   from (select distinct on(kind) * from bookey_privacy.documents order by kind,version desc)x));
end $$;
create function bookey_ops.privacy(d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 return bookey_privacy.policy(d);
end $$;
revoke all on function bookey_ops.privacy(jsonb) from public,anon,authenticated;
grant execute on function bookey_ops.privacy(jsonb) to bookey_portal;
do $$ declare t text;
begin
 foreach t in array array['rehearsal','documents','decisions','agreements','choices'] loop
  execute format('alter table bookey_privacy.%I enable row level security',t);
  if t<>'rehearsal' then
   execute format('create trigger immutable before update or delete on bookey_privacy.%I for each row execute function bookey_private.immutable_payment()',t);
  end if;
 end loop;
end $$;
revoke all on all functions in schema bookey_privacy from public,anon,authenticated;
