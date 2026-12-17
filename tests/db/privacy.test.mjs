import {randomUUID} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {visit,entry,unit} from './community-helpers.mjs';
import {refundFixture} from './refund-review.mjs';
import {actors,id} from './policy-matrix.mjs';
import {withTestDatabase,migrateAndSeed} from './fixture.mjs';
import {holdArgs,manage,hold,installClock} from './booking-helpers.mjs';
import {portalAs,result} from './portal-helpers.mjs';

const denied={code:'BK403'},conflict={code:'BK409'};
test('WO09B isolated privacy controls',async t=>withTestDatabase(async f=>{
 const db=f.admin;
 await migrateAndSeed(db);await installClock(db);
 await db.query('grant bookey_portal to '+f.login);
 const [a,b,support,other,finance]=Array.from({length:5},()=>randomUUID());
 await db.query('insert into auth.users(id,email_confirmed_at) select unnest($1::uuid[]),now()',[[a,b,support,other,finance]]);
 await db.query("insert into bookey_ops.platform_roles values($1,'support',1),($2,'support',1),($3,'finance',1)",[support,other,finance]);
 async function login(sub){
  const session_id=randomUUID();
  await db.query("insert into auth.sessions(id,user_id,aal) values($1,$2,'aal1')",[session_id,sub]);
  const jwt={sub,session_id,exp:Math.floor(Date.now()/1000)+900,aal:'aal1'};
  const send=(d,fn='bookey_customer.request')=>portalAs(f,sub,async c=>{
   await c.query("select set_config('request.jwt.claims',$1,true)",[jwt]);
   return result(c,'select '+fn+'($1) as value',[d]);
  });
  await send({action:'enter'});
  return send;
 }
 const A=await login(a),B=await login(b);
 const desk=(d,actor=actors.admin)=>portalAs(f,actor,c=>result(c,'select bookey_ops.privacy($1) as value',[d]));
 async function publish(kind,version){
  for(const cmd of ['approved','published'])await desk({cmd,kind,version});
 }
 await t.test('private tables, gate, scoped roles and approval history',async()=>{
  assert.equal((await db.query("select from pg_class where relnamespace='bookey_privacy'::regnamespace and relkind='r' and not relrowsecurity")).rowCount,0);
  for(const role of ['guest',a,b,actors.admin,actors.owner,actors.staff,support,finance]){
   await f.as(role,c=>assert.rejects(c.query('select * from bookey_privacy.choices'),{code:'42501'}));
   if(role!==actors.admin&&role!=='guest')await assert.rejects(desk({cmd:'policies'},role),denied);
  }
  assert.deepEqual(await result(db,'select bookey_private.notices() as value'),{});
  await assert.rejects(publish('booking',1),denied);
  await db.query('insert into bookey_privacy.rehearsal values(true)');
  await assert.rejects(desk({cmd:'published',kind:'booking',version:1}),denied);
 });
 await t.test('independent choices, stale correction and material renewal',async()=>{
  await publish('privacy',1);
  const prefs={action:'preferences',updates:true,analytics:false,revision:1,policy:1};
  assert.equal((await A(prefs)).updates,true);
  assert.equal((await A({...prefs,revision:2,updates:false,analytics:true})).updates,false);
  await assert.rejects(A(prefs),conflict);
  await desk({cmd:'draft',kind:'privacy',body:'DEMO wording change',version:1,material:false});await publish('privacy',2);
  const session=()=>A({action:'session'});
  assert.equal((await session()).renew,false);assert.equal((await session()).analytics,true);
  await desk({cmd:'draft',kind:'privacy',body:'DEMO purpose change',version:2,material:true});await publish('privacy',3);
  assert.equal((await session()).renew,true);assert.equal((await session()).analytics,false);
  assert.equal((await B({action:'session'})).updates,false);
 });
 const A2=await login(a);
 const privacy=(who,d)=>who(d,'bookey_ops.customer_privacy');
 const start=async(who,purpose)=>(await privacy(who,{cmd:'start',purpose})).id;
 const request=async who=>{
  const id=await start(who,'deletion');
  await privacy(who,{cmd:'confirm',id,purpose:'deletion'});
  return id;
 };
 const assignment=(id,officer)=>desk({cmd:'assign',id,officer});
 const queue=who=>desk({cmd:'queue'},who);
 const processCase=async id=>(await desk({cmd:'process',id})).find(r=>r.id===id);
 const confirm=async(who,purpose,id)=>privacy(who,{cmd:'confirm',purpose,id});
 await t.test('fresh session, bounded attempts, concurrent confirmation and retry',async()=>{
  const id=await start(A,'export');
  await assert.rejects(confirm(B,'export',id),denied);
  await assert.rejects(confirm(A2,'export',id),denied);
  const results=await Promise.allSettled([confirm(A,'export',id),confirm(A,'export',id)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  for(let i=0;i<6;i++)await start(B,'export');
  await assert.rejects(start(B,'export'),{code:'BK429'});
  await db.query("update auth.sessions set created_at=now()-interval '6 minutes' where user_id=$1",[b]);
  await assert.rejects(start(B,'export'),{code:'BK401'});
 });
 await t.test('reviewed closure preserves original obligation, ledger and other tenant through rollback',async()=>{
  const done=await visit(f);await A(done.claim);
  const review=randomUUID(),opId=randomUUID();
  await db.query("insert into bookey_community.operations(op,actor,payload) values($1,$2,'{}')",[opId,a]);
  await db.query("insert into bookey_community.reviews values($1,$2)",[done.booking,review]);
  await db.query("insert into bookey_community.versions values($1,1,$2,'approved','{4,4,4,4,4}','DEMO review',null)",[review,opId]);
  const publicReviews=()=>result(db,'select bookey_private.public_reviews($1) as value',[unit]);
  assert.equal((await publicReviews()).count,1);
  const paid=await refundFixture(f);
  await A(paid.claim);
  const document={booking:paid.booking,path:randomUUID(),op:randomUUID(),fingerprint:randomUUID()};
  const access=(who,data)=>who({...document,...data},'bookey_ops.customer_receipt');
  const {id:file}=await access(A,{cmd:'submit'});
  assert.equal((await access(A,{cmd:'file',file})).path,document.path);
  await assert.rejects(access(B,{cmd:'file',file}),denied);
  const fileState=()=>result(db,'select status as value from bookey_extra.receipts where id=$1',[file]);
  await db.query("insert into bookey_private.booking_details(booking_id,supplied_name,supplied_phone,players,channel) values($1,'DEMO player','+94700000009',2,'online')",[paid.booking]);
  await db.query("insert into bookey_community.questions(id,revision,venue,author,editor,question,status) values($1,1,(select venue_id from public.resources where id=$2),$3,$3,'DEMO question','asked')",[randomUUID(),unit,a]);
  const privateFile=async who=>(await db.query('select bookey_privacy.file_data($1,null) data',[who])).rows[0].data;
  assert.equal((await privateFile(a)).supplied.length,1);
  assert.equal((await privateFile(b)).supplied.length,0);
  await paid.pay(455000,'collection');
  const ref=await request(A);
  assert.equal((await start(A2,'deletion')),ref);
  assert.equal((await processCase(ref)).reason,'Active booking');
  for(const actor of [actors.owner,actors.staff,actors.foreignOwner,support,finance,b])
   await assert.rejects(desk({cmd:'process',id:ref},actor),denied);
  await assignment(ref,support);
  assert.equal((await queue(support)).length,1);assert.deepEqual(await queue(other),[]);
  assert.equal((await queue(support))[0].history,null);
  await assignment(ref,other);assert.deepEqual(await queue(support),[]);
  await db.query("insert into bookey_ops.disputes(booking_id,opened_by,reason) values($1,$2,'DEMO')",[paid.booking,actors.owner]);
  assert.equal((await processCase(ref)).reason,'Open dispute');
  await db.query("update bookey_ops.disputes set resolution='DEMO resolved'");
  await db.query("insert into bookey_mail.mock_routes values('email','MockKeyed')");
  await paid.cancel();
  const snapshot=async()=> (await db.query(`select
    (select sum(amount_minor)::int from bookey_private.payment_entries where booking_id=r.id and kind='collection') original,
    (bookey_private.payment_summary(r)->>'refundDueMinor')::int remaining,
    (select count(*)::int from bookey_private.payment_entries where booking_id=r.id) entries,
    (select count(*)::int from bookey_mail.events where booking=r.id and kind='Refund review pending' and not superseded) notices
    from bookey_private.reservations r where id=$1`,[paid.booking])).rows[0];
  const check=async(remaining,entries,notices)=>{
   const actual=await snapshot();
   assert.deepEqual(actual,{original:455000,remaining,entries,notices});
   t.diagnostic('LKR minor '+JSON.stringify(actual));
  };
  await check(455000,1,1);
  const op=randomUUID();await paid.pay(100000,'refund',op);await check(355000,2,1);
  await paid.pay(100000,'refund',op);await check(355000,2,1);
  assert.equal((await processCase(ref)).reason,'Refund due');
  await paid.pay(355000);await check(0,3,0);
  assert.equal((await processCase(ref)).reason,'Balance due');
  const balance=await result(db,'select venue_minor+fee_minor as value from bookey_private.reservations where id=$1',[done.booking]);
  await entry(db,done.booking,balance,'collection');
  assert.equal((await processCase(ref)).reason,'Retention unset');
  for(const [version,days] of [[1,5],[2,0]]){
   await desk({cmd:'draft',kind:'retention',body:'DEMO profile after settlement',version,material:true,days});
   await publish('retention',version+1);
   if(days)assert.equal((await processCase(ref)).reason,'Accounting retention');
  }
  const unrelated=()=>result(db,`select jsonb_build_array(to_jsonb(p), (select jsonb_agg(s) from bookey_customer.sessions s where actor=p.actor),
   (select jsonb_agg(r) from bookey_private.reservations r join bookey_customer.claims c on c.booking=r.id where c.actor=p.actor))
    as value from bookey_customer.profiles p where actor=$1`,[b]);
  const x=holdArgs({resource:id(3,4)}),booking=await hold(db,x);
  await manage(db,booking,x,'confirm');await B({action:'claim',id:booking.id,operation:randomUUID(),digest:x.token});
  const before=await unrelated();
  const ready=await start(A,'export');await confirm(A,'export',ready);
  const download=()=>privacy(A,{cmd:'download',id:ready});
  const pending=()=>result(db,"select count(*)::int as value from bookey_mail.jobs where recipient=$1 and state='queued'",[a]);
  assert.ok(await pending()>0);
  const historical=()=>result(db,`select jsonb_build_array(
    (select jsonb_agg(e order by request_key) from bookey_private.payment_entries e where booking_id=$1),
    (select jsonb_agg(h order by recorded_at) from bookey_private.reservation_history h where booking_id=$1)) as value`,[paid.booking]);
  const original=await historical();
  await db.query(`create function bookey_test_meta.break_step() returns trigger language plpgsql as $$
   begin raise exception 'synthetic failure'; end $$;
   create trigger interrupted before update of manage_hash on bookey_private.reservations for each row execute function bookey_test_meta.break_step()`);
  assert.equal((await processCase(ref)).state,'failed');
  await check(0,3,0);await A2({action:'session'});assert.ok(await pending()>0);
  assert.equal((await privateFile(a)).supplied.length,1);
  assert.equal(await fileState(),'submitted');
  await db.query('drop trigger interrupted on bookey_private.reservations');
  const retried=await Promise.all([processCase(ref),processCase(ref)]);
  for(const r of retried)assert.equal(r.state,'completed');
  assert.equal(await fileState(),'revoked');
  await assert.rejects(access(A,{cmd:'file',file}),denied);
  assert.equal(retried[1].history.filter(e=>e.event==='completed').length,1);
  await check(0,3,0);
  assert.deepEqual((await privateFile(a)).questions,[]);
  assert.deepEqual((await privateFile(a)).supplied,[]);
  assert.deepEqual(await historical(),original);assert.deepEqual(await unrelated(),before);
  for(const session of [A,A2])await assert.rejects(session({action:'session'}),denied);
  await assert.rejects(download(),denied);
  await assert.rejects(db.query('select bookey_private.read_ticket($1,$2)',[paid.booking,paid.claim.digest]),{code:'BK404'});
  assert.equal(await pending(),0);assert.equal((await publicReviews()).count,0);
  await assert.rejects(db.query("delete from bookey_privacy.history"),denied);
  t.diagnostic('Support 1 → 0. Six unauthorized roles denied. Two sessions revoked. Partial write rolled back. Two retries, one completion. Original history and second tenant unchanged.');
 });
 await t.test('confirmed tickets preserve each edition across publication and replay',async()=>{
  await publish('booking',1);
  assert.equal((await desk({cmd:'policies'})).documents[0].history.length,2);
  const x=holdArgs(),y=holdArgs({start:'2030-01-07T06:30Z'});
  const first=await hold(db,x),second=await hold(db,y);
  const confirm=(row,args,v)=>result(db,'select bookey_private.confirm_terms($1,$2,$3,$4) as value',[row.id,args.token,args.key,v]);
  await assert.rejects(confirm(first,x,null),conflict);
  assert.equal((await confirm(first,x,1)).termsVersion,1);
  await desk({cmd:'draft',kind:'booking',body:'DEMO replacement terms',version:1,material:true});await publish('booking',2);
  await assert.rejects(confirm(second,y,1),conflict);
  assert.equal((await confirm(second,y,2)).termsVersion,2);
  assert.equal((await confirm(first,x,1)).termsVersion,1);
  assert.equal((await result(db,'select bookey_private.agreed_ticket($1,$2) as value',[first.id,x.token])).termsVersion,1);
 });
}));
