import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {actors,id} from './policy-matrix.mjs';
import {withTestDatabase,migrateAndSeed} from './fixture.mjs';
import {installClock,hold,holdArgs,manage,baseline} from './booking-helpers.mjs';
import {portalAs,result} from './portal-helpers.mjs';
import {refundFixture} from './refund-review.mjs';
import {business,unit,venue} from './community-helpers.mjs';
import {claim,processClaim,tick,MockTransport} from '../../scripts/notification-worker.mjs';

test('WO08B on disposable PostgreSQL',async t=>withTestDatabase(async f=>{
 const db=f.admin;
 await migrateAndSeed(db);await installClock(db);
 await db.query('grant bookey_portal,bookey_notification_job to '+f.login);
 const [a,b,one,two,finance]=Array.from({length:5},()=>randomUUID());
 await db.query('insert into auth.users(id,email_confirmed_at) select unnest($1::uuid[]),now()',[[a,b,one,two,finance]]);
 await db.query("insert into bookey_ops.platform_roles values($1,'support',1),($2,'support',1),($3,'finance',1)",[one,two,finance]);
 const jwt={};
 for(const sub of [a,b]){
  const session_id=randomUUID();
  await db.query("insert into auth.sessions(id,user_id,aal) values($1,$2,'aal1')",[session_id,sub]);
  jwt[sub]={sub,session_id,exp:Math.floor(Date.now()/1000)+900,aal:'aal1'};
 }
 const run=(who,sql,args=[])=>portalAs(f,who,async c=>{
  if(jwt[who])await c.query("select set_config('request.jwt.claims',$1,true)",[jwt[who]]);
  return result(c,'select '+sql+' as value',args);
 });
 const account=(who,d)=>run(who,'bookey_customer.request($1)',[d]);
 for(const who of [a,b])await account(who,{action:'enter'});
 const call=(who,d)=>run(who,'bookey_ops.messages($1,$2)',[d,!!jwt[who]]);
 const inbox=(who,vid)=>call(who,{cmd:'inbox',venue:vid});
 const admin=d=>call(actors.admin,d);
 const denied={code:'BK403'},conflict={code:'BK409'};
 const count=async table=>Number((await db.query('select count(*) from bookey_mail.'+table)).rows[0].count);
 const time=at=>db.query('update bookey_test_meta.clock set at=$1',[at]);
 const advance=()=>db.query("update bookey_test_meta.clock set at=at+interval '65 seconds'");
 const params=holdArgs(),reservation=await hold(db,params),booking=reservation.id;
 const op=randomUUID(),confirm=()=>manage(db,reservation,params,'confirm',op);
 await t.test('rollback, replay, claim, private read state and denied roles',async()=>{
  await db.query("insert into bookey_mail.mock_routes values('email','MockOnce')");
  await db.query('begin');await confirm();await db.query('rollback');
  assert.equal(await count('events'),0);await confirm();await confirm();
  const save={action:'claim',id:booking,digest:params.token,operation:randomUUID()};
  await account(a,save);await account(a,save);
  assert.equal(await count('events'),2);assert.equal(await count('jobs'),16);
  const first=await inbox(a);
  assert.equal(first.unread,1);assert.equal(first.items[0].channels.sms,'disabled');
  const read={cmd:'read',id:first.items[0].id};
  await assert.rejects(call(b,read),denied);await call(a,read);await call(a,read);
  assert.equal((await inbox(a)).unread,0);assert.equal((await inbox(actors.owner,venue)).unread,1);
  assert.equal((await inbox(actors.owner,id(2,3))).unread,0);
  const tableGrants=await db.query("select relname from pg_class where relnamespace='bookey_mail'::regnamespace and relkind='r' and (not relrowsecurity or has_table_privilege('bookey_portal',oid,'select,insert,update,delete') or has_table_privilege('authenticated',oid,'select') or has_table_privilege('anon',oid,'select'))");
  assert.deepEqual(tableGrants.rows,[]);
  for(const who of [actors.staff,actors.foreignOwner,finance,one,actors.admin])await assert.rejects(inbox(who,venue),denied);
  for(const who of [actors.guest,actors.staff])await f.as(who,c=>assert.rejects(c.query('select * from bookey_mail.jobs'),{code:'42501'}));
  await assert.rejects(run(actors.admin,'bookey_mail.claim()'),{code:'42501'});
  const mock=new MockTransport('MockOnce');
  assert.deepEqual(await tick(db,{MockOnce:mock}),['accepted','accepted']);
  assert.deepEqual(mock.effects.map(e=>e.kind),['Booking confirmed','Booking confirmed']);
  await db.query('delete from bookey_mail.mock_routes');
  t.diagnostic('Roll back 0 events. Replay 2 events including reminder, 16 unique copies, 2 recipients.');
 });
 const first=await f.connect(),second=await f.connect();
 try{
  for(const c of [first,second])await c.query('set role bookey_notification_job');
  const MockKeyed=new MockTransport('MockKeyed','crash'),MockOnce=new MockTransport('MockOnce','crash');
  const adapters={MockKeyed,MockOnce};
  const opt=async(who,updates)=>account(who,{action:'profile',revision:(await account(who,{action:'session'})).revision,policy:0,name:'DEMO',language:'en',phone:'',updates});
  await t.test('concurrent claim, durable crash, same key, unsafe ambiguity and consent withdrawal',async()=>{
   await db.query("insert into bookey_mail.mock_routes values('email','MockKeyed')");
   await opt(a,true);
   const race=(await Promise.all([claim(first),claim(second)])).filter(Boolean);
   assert.equal(race.length,1);
   const job=race[0];
   await assert.rejects(processClaim(first,job,adapters),/lost acknowledgement/);
   await advance();MockKeyed.mode='accept';
   assert.deepEqual(await tick(second,adapters),['accepted']);
   assert.deepEqual(MockKeyed.effects,[{key:job.key,version:1,kind:'Optional updates',channel:'email'}]);
   assert.equal(await processClaim(first,job,adapters),'expired');
   await db.query("update bookey_mail.mock_routes set adapter='MockOnce'");
   await opt(b,true);
   await assert.rejects(tick(first,adapters),/lost acknowledgement/);
   await advance();assert.deepEqual(await tick(second,adapters),['unknown']);
   assert.deepEqual(await tick(first,adapters),[]);assert.equal(MockOnce.effects.length,1);
   const health=await admin({cmd:'health'});
   assert.equal(health.issues[0].state,'unknown');
   await assert.rejects(admin({cmd:'retry',id:health.issues[0].id}),conflict);
   assert.equal((await inbox(b)).unread,1);
   await opt(a,false);await opt(a,true);
   const pending=await claim(first);await opt(a,false);
   assert.equal(await processClaim(first,pending,adapters),'suppressed');assert.equal(MockOnce.effects.length,1);
   t.diagnostic('Two workers 1 winner. Keyed 2 attempts / 1 effect. Once 1 attempt / 1 effect / unknown. Withdrawn 0 effects.');
  });
  await t.test('backoff, dead letter, audited retry and observed timeout',async()=>{
   await opt(b,false);await opt(b,true);MockOnce.mode='reject';
   for(const expected of ['failed','failed','dead']){
    assert.deepEqual(await tick(first,adapters),[expected]);assert.deepEqual(await tick(second,adapters),[]);await advance();
   }
   const dead=(await admin({cmd:'health'})).issues.find(j=>j.state==='dead');
   await assert.rejects(call(finance,{cmd:'retry',id:dead.id}),denied);
   await admin({cmd:'retry',id:dead.id});MockOnce.mode='accept';assert.deepEqual(await tick(first,adapters),['accepted']);
   assert.equal((await db.query("select from bookey_mail.attempts where actor=$1 and outcome='retry'",[actors.admin])).rowCount,1);
   await advance();await advance();assert.equal((await admin({cmd:'health'})).health,'stale');
  });
  await t.test('disabled customer between claim and effect, necessary inbox independent of provider',async()=>{
   await opt(a,true);const leased=await claim(first);
   await db.query('update bookey_customer.profiles set enabled=false where actor=$1',[a]);
   await assert.rejects(inbox(a),denied);
   assert.equal(await processClaim(second,leased,adapters),'suppressed');
   await db.query('update bookey_customer.profiles set enabled=true where actor=$1',[a]);await opt(a,false);
   assert.equal((await inbox(a)).items[0].booking,booking);
  });
  await t.test('venue scope, closure keeps only affected inventory, expired lease then move and cancel',async()=>{
   await db.query("update public.staff_venues set is_manager=true,can_schedule=true where user_id=$1 and venue_id=$2",[actors.staff,id(2,3)]);
   const other=holdArgs({resource:id(3,3),start:'2030-01-07T05:30Z'}),r=await hold(db,other);await manage(db,r,other,'confirm');
   assert.equal((await inbox(actors.staff,id(2,3))).items[0].booking,r.id);
   const preclaimed=await claim(second);
   await db.query('delete from public.staff_venues where venue_id=$1 and user_id=$2',[id(2,3),actors.staff]);
   await assert.rejects(inbox(actors.staff,id(2,3)),denied);
   assert.deepEqual([await processClaim(second,preclaimed,adapters),...await tick(first,adapters)].sort(),['accepted','suppressed']);
   await db.query("insert into bookey_private.closure_groups(business_id,venue_id,span,resource_snapshot,created_by) select business_id,venue_id,span,array[resource_id],$1 from bookey_private.reservations where id=$2",[actors.owner,booking]);
   assert.equal((await inbox(a)).items[0].kind,'Closure · booking kept');
   assert.equal((await inbox(actors.owner,id(2,3))).items.length,1);
   await tick(first,adapters);
   await time('2030-01-07T03:35Z');const leased=await claim(first);assert.ok(leased);
   const pending=await db.query("select e.booking from bookey_mail.jobs j join bookey_mail.events e on j.event=e.seq where j.id=$1 and e.kind='Booking reminder'",[leased.key]);
   assert.equal(pending.rows[0].booking,booking);
   await time(baseline);
   await manage(db,reservation,params,'move',randomUUID(),{resource:unit,start:'2030-01-07T09:00Z',slots:2});
   const stale=await claim(second);await manage(db,reservation,params,'cancel');
   assert.equal(await processClaim(second,stale,adapters),'suppressed');
   await time('2030-01-07T03:36Z');await tick(second,adapters);
   assert.equal((await db.query('select state from bookey_mail.jobs where id=$1',[leased.key])).rows[0].state,'suppressed');
   await time('2030-01-07T08:05Z');await tick(second,adapters);
   assert.equal(await processClaim(first,leased,adapters),'expired');
   assert.equal((await inbox(a)).items.some(j=>j.kind==='Booking reminder'),false);
   assert.equal(MockOnce.effects.some(e=>['Booking reminder','Booking moved'].includes(e.kind)),false);
  });
  await t.test('lifecycle owner notification survives reinstatement without stale suspension effects',async()=>{
   const change=target=>run(actors.admin,'bookey_ops.lifecycle($1,$2,$3)',[business,target,'DEMO restoration']);
   await change('suspended');const locked=await claim(first);
   await assert.rejects(inbox(actors.owner,venue),denied);
   await change('active');
   assert.equal(await processClaim(second,locked,adapters),'suppressed');
   assert.deepEqual(await tick(second,adapters),['accepted']);
   assert.equal((await inbox(actors.owner,venue)).items[0].kind,'Business active');
   assert.equal(MockOnce.effects.at(-1).kind,'Business active');
  });
  await t.test('claimed offline refund review survives partial return, settlement fences already leased copies',async()=>{
   await db.query("delete from bookey_mail.mock_routes");
   await db.query("insert into public.staff_venues(business_id,venue_id,user_id,can_schedule) values($1,$2,$3,false)",[business,venue,actors.staff]);
   const paid=await refundFixture(f);await account(a,paid.claim);
   const pending=async(who,vid)=>(await inbox(who,vid)).items.filter(j=>j.kind==='Refund review pending');
   const both=async amount=>{
    for(const [who,vid] of [[a,undefined],[actors.owner,venue]]){
     const list=await pending(who,vid);
     assert.deepEqual(list.map(item=>item.refundDueMinor),amount?[amount]:[]);
    }
    assert.deepEqual(await pending(b),[]);
    assert.deepEqual(await pending(actors.staff,venue),[]);
    assert.deepEqual(await pending(actors.foreignOwner,id(2,2)),[]);
   };
   await paid.pay(455000,'collection');await both(0);
   await db.query("insert into bookey_mail.mock_routes values('email','MockKeyed')");
   await db.query('begin');await paid.move();await db.query('rollback');await both(0);
   await paid.move();await paid.move();await both(225000);
   const staleId=(await pending(a))[0].id;
   await assert.rejects(call(b,{cmd:'read',id:staleId}),denied);
   const leased=[];
   for(let j=await claim(first);j;j=await claim(first))leased.push(j);
   const keys=(await db.query("select j.id from bookey_mail.jobs j join bookey_mail.events e on j.event=e.seq where e.booking=$1 and e.kind='Refund review pending' and j.channel='email'",[paid.booking])).rows;
   assert.equal(keys.length,2);
   const mock=new MockTransport('MockKeyed');
   await paid.pay(225000);await both(0);
   for(const j of leased){
    const isReview=keys.some(row=>row.id===j.key);
    assert.equal(await processClaim(first,j,{MockKeyed:mock}),isReview?'suppressed':'accepted');
   }
   assert.equal(mock.effects.some(m=>m.kind==='Refund review pending'),false);
   assert.ok(mock.effects.some(m=>m.kind==='Booking moved'));
   await assert.rejects(call(a,{cmd:'read',id:staleId}),denied);
   await paid.cancel();await paid.cancel();await both(230000);
   const key=randomUUID();await paid.pay(100000,'refund',key);await paid.pay(100000,'refund',key);await both(130000);
   await tick(first,{MockKeyed:mock});
   const reviews=mock.effects.filter(e=>e.kind==='Refund review pending');
   assert.equal(reviews.length,2);
   for(const e of reviews)assert.deepEqual(Object.keys(e).sort(),['channel','key','kind','version']);
   await paid.pay(130000);await both(0);
   assert.ok((await inbox(a)).items.some(i=>i.kind==='Booking cancelled'&&i.booking===paid.booking));
   const counts=await db.query("select count(distinct e.seq) events,count(*) jobs from bookey_mail.events e join bookey_mail.jobs j on e.seq=j.event where e.booking=$1 and e.kind='Refund review pending'",[paid.booking]);
   assert.deepEqual(counts.rows[0],{events:'2',jobs:'16'});
   t.diagnostic('Review LKR 0 / 2250 / 0 / 2300 / 1300 / 0. Two obligations, 16 jobs. Settled leases 2 suppressed, 0 effects.');
  });
 }finally{await first.end();await second.end();}
 await t.test('assigned support, private notes and immediate reassignment fence',async()=>{
  await call(a,{cmd:'request',booking,body:'DEMO question'});
  const requests={cmd:'requests',booking};
  const [row]=await call(a,requests);
  await assert.rejects(call(b,requests),denied);
  const assign=(rev,user)=>run(actors.admin,'bookey_ops.case_change($1,$2,$3,$4,$5)',[row.id,rev,user,'DEMO',randomUUID()]);
  const detail=who=>run(who,'bookey_ops.case_detail($1)',[row.id]);
  await assign(0,one);assert.equal((await detail(one)).revision,1);
  const note={cmd:'comment',kind:'note',revision:1,id:row.id,body:'DEMO internal'};
  await call(one,note);await call(one,{...note,kind:'reply',body:'DEMO response'});
  assert.equal((await detail(one)).messages.length,2);
  assert.deepEqual((await call(a,requests))[0].messages.map(m=>m.kind),['reply']);
  await assign(1,two);await assert.rejects(detail(one),denied);await assert.rejects(call(one,note),denied);
  assert.equal((await detail(two)).revision,2);
 });
 await t.test('editor rehearsal gate, stale write, hidden venue and archive',async()=>{
  const draft={cmd:'draft',revision:0,surface:'home',venue,body:'DEMO welcome',image:'/images/floodlight-five.webp',alt:'Lit pitch'};
  for(const who of [actors.owner,actors.staff,one,finance])await assert.rejects(call(who,draft),denied);
  await admin(draft);await assert.rejects(admin(draft),conflict);
  const publish={...draft,cmd:'publish',revision:1};
  await assert.rejects(admin(publish),denied);await db.query('insert into bookey_mail.rehearsal values(true)');
  const read=()=>result(db,'select bookey_private.editorial(null) as value');
  assert.equal(await read(),null);await admin(publish);assert.equal((await read()).body,draft.body);
  await db.query('update public.venues set is_published=false where id=$1',[venue]);assert.equal(await read(),null);
  await admin({...publish,cmd:'archive',revision:2});assert.equal(await read(),null);
 });
 t.diagnostic('UTC 2030-01-01 to 2030-01-07. Events '+await count('events')+', jobs '+await count('jobs')+', claims '+(await db.query("select from bookey_mail.attempts where outcome='processing'")).rowCount+', network sends 0.');
}));

test('037 upgrade recovers unresolved review in-app only and preserves booking and payment history',async()=>withTestDatabase(async f=>{
 const db=f.admin;
 await migrateAndSeed(db,{through:'20261217003700'});await installClock(db);
 const paid=await refundFixture(f);await paid.pay(455000,'collection');await paid.move();
 const history=async()=>(await db.query("select to_jsonb(r) as reservation,to_jsonb(p) as payment from bookey_private.reservations r join bookey_private.payment_entries p on p.booking_id=r.id where r.id=$1",[paid.booking])).rows;
 const before=await history();
 await db.query("insert into bookey_mail.mock_routes values('sms','MockOnce')");
 assert.deepEqual(await migrateAndSeed(db,{seedDemo:false}),['20261217003800_refund_review.sql','20261217003900_resource_sport.sql','20261217004000_public_index.sql','20261217004100_privacy.sql','20261217004200_private_files.sql','20261217004300_reviewed_deletion.sql','20261217004400_discovery.sql','20261217004500_booking_extras.sql','20261219004600_invitation_start.sql']);
 assert.deepEqual(await history(),before);
 const owner=()=>portalAs(f,actors.owner,c=>result(c,'select bookey_ops.messages($1,false) as value',[{cmd:'inbox',venue}]));
 const prompt=(await owner()).items.find(j=>j.kind==='Refund review pending');
 assert.equal(prompt.refundDueMinor,225000);assert.equal(prompt.channels,null);
 await paid.pay(225000);
 assert.equal((await owner()).items.some(j=>j.kind==='Refund review pending'),false);
}));
