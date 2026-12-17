import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {actors,id} from './policy-matrix.mjs';
import {withTestDatabase,migrateAndSeed} from './fixture.mjs';
import {installClock} from './booking-helpers.mjs';
import {portalAs,result} from './portal-helpers.mjs';
import {venue,business,unit,policy,values,command,rpc,call,sandbox,visit,entry} from './community-helpers.mjs';

test('WO07B reviews, League and CRM on populated PostgreSQL',async t=>withTestDatabase(async f=>{
 const db=f.admin;
 await migrateAndSeed(db,{through:'20261213003400'});await installClock(db);
 const demo=await visit(f,{n:7});
 await migrateAndSeed(db,{seedDemo:false});await db.query('grant bookey_portal,bookey_gateway to '+f.login);
 const identities=[randomUUID(),randomUUID(),randomUUID(),randomUUID()];
 await db.query('insert into auth.users(id,email_confirmed_at) select unnest($1::uuid[]),now()',[identities]);
 const [a,b,support,finance]=identities;
 await db.query("insert into bookey_ops.platform_roles values($1,'support',1),($2,'finance',1)",[support,finance]);
 const identity=async sub=>{
  const session_id=randomUUID();
  await db.query("insert into auth.sessions(id,user_id,aal) values($1,$2,'aal1')",[session_id,sub]);
  return {sub,session_id,exp:Math.floor(Date.now()/1000)+900,aal:'aal1'};
 };
 const A=await identity(a),B=await identity(b);
 const account=(who,data)=>portalAs(f,who.sub,async c=>{
  await c.query("select set_config('request.jwt.claims',$1,true)",[who]);
  return result(c,'select bookey_customer.request($1) as value',[data]);
 });
 for(const who of [A,B])await account(who,{action:'enter'});
 const req=(who,data)=>call(f,who,data);
 const admin=d=>req(actors.admin,d);
 const denied={code:'BK403'},conflict={code:'BK409'};
 const league=(who=A)=>req(who,{cmd:'league'});
 const publicData=()=>result(db,'select bookey_private.public_reviews($1) as value',[unit]);
 const tables=['reviews','versions','operations','policies','sandbox','points','announced','corrections','questions'];
 await t.test('RLS, direct grants and portal permissions across roles',async()=>{
  assert.equal((await db.query("select from pg_class where relnamespace='bookey_community'::regnamespace and relkind='r' and relrowsecurity")).rowCount,tables.length);
  assert.equal((await db.query("select from information_schema.table_privileges where table_schema='bookey_community' and grantee in ('PUBLIC','anon','authenticated','bookey_portal','bookey_gateway','bookey_writer')")).rowCount,0);
  for(const who of ['guest',a,b,actors.owner,actors.staff,actors.foreignOwner,actors.admin,finance,support]){
   for(const table of tables){
    await f.as(who,c=>assert.rejects(c.query('select * from bookey_community.'+table),{code:'42501'}));
    await assert.rejects(portalAs(f,who==='guest'?null:who,c=>c.query('delete from bookey_community.'+table)),{code:'42501'});
   }
   await f.as(who,c=>assert.rejects(c.query(rpc,[{cmd:'moderation'}]),{code:'42501'}));
   if(who!==actors.admin)await assert.rejects((who==='guest'?portalAs(f,null,c=>c.query(rpc,[{cmd:'moderation'}])):req(who,{cmd:'moderation'})),denied);
  }
 });
 await t.test('disabled, missing programme and invalid order fail closed',async()=>{
  assert.equal((await league()).enabled,false);
  await assert.rejects(admin(command(policy)),denied);
  await sandbox(db);
  await assert.rejects(admin(command({...policy,levels:[0,10,10,30,40]})),{code:'23514'});
  const setup=command(policy);await admin(setup);await admin(setup);
  await account(A,demo.claim);assert.equal((await league()).points,0);
 });
 const first=await visit(f,{complete:false});
 const submit=()=>command({cmd:'review',booking:first.booking,...values});
 await t.test('concurrent claim and completion, late retry and one immutable award',async()=>{
  await first.desk('check_in');
  await Promise.all([account(A,first.claim),first.desk('complete')]);
  await Promise.all([first.desk('complete'),account(A,first.claim)]);
  const l=await league();assert.equal(l.points,10);assert.equal(l.notice,true);assert.equal((await league()).notice,false);
  assert.equal((await league(B)).points,0);
  assert.equal((await publicData()).count,0);
 });
 let review;
 await t.test('one submission, authorized moderation, escaping boundary, edit and withdrawal',async()=>{
  await assert.rejects(req(B,submit()),denied);
  const commands=[submit(),submit()];
  const race=await Promise.allSettled(commands.map(d=>req(A,d)));
  assert.equal(race.filter(x=>x.status==='fulfilled').length,1);
  const i=race.findIndex(x=>x.status==='fulfilled');await req(A,commands[i]);assert.equal(race[1-i].reason.code,'BK409');
  await assert.rejects(req(A,{...commands[i],body:'changed'}),conflict);
  [review]=await admin({cmd:'moderation'});assert.equal(review.status,'pending');
  assert.equal((await publicData()).count,0);
  const decide=command({cmd:'moderate',review:review.review,revision:1,status:'approved',reason:'Private check'});
  for(const role of [support,finance,actors.owner,actors.staff])await assert.rejects(req(role,decide),denied);
  await admin(decide);await admin(decide);
  assert.equal((await publicData()).overall,4.2);
  const reply=command({cmd:'reply',review:review.review,revision:2,body:'DEMO Thanks!',venue});
  for(const role of [actors.foreignOwner,actors.staff,support])await assert.rejects(req(role,reply),denied);
  await assert.rejects(req(actors.owner,{...reply,venue:id(2,3)}),denied);
  await req(actors.owner,reply);
  assert.equal((await publicData()).items[0].reply,reply.body);
  await assert.rejects(req(A,command({...submit(),revision:2})),conflict);
  await req(A,{...submit(),revision:3});assert.equal((await publicData()).count,0);
  for(const [index,status] of ['rejected','approved','hidden'].entries()){
   await admin({...decide,operation:randomUUID(),revision:4+index,status});
   assert.equal((await publicData()).count,status==='approved'?1:0);
   assert.equal((await req(A,{cmd:'mine'})).find(r=>r.booking===first.booking).status,status);
  }
  await req(A,command({cmd:'withdraw',booking:first.booking,revision:7}));
  const [withdrawn]=await admin({cmd:'moderation'});assert.ok(!withdrawn.body&&!withdrawn.reply);
  assert.equal((await publicData()).count,0);
  await assert.rejects(db.query('delete from bookey_community.versions'),denied);
 });
 await t.test('hand-calculated fee then venue returns and immutable policy basis',async()=>{
  assert.deepEqual((await db.query('select venue_minor,fee_minor from bookey_community.points where booking=$1',[first.booking])).rows,[{venue_minor:'225000',fee_minor:'5000'}]);
  await entry(db,first.booking,230000,'collection');
  const balances=[],rows=[];
  async function check(){
   const deltas=(await db.query('select delta from bookey_community.points where booking=$1 order by seq',[first.booking])).rows.map(r=>r.delta);
   rows.push(deltas);balances.push((await league()).points);
   assert.equal(balances.at(-1),deltas.reduce((a,b)=>a+b,0));
  }
  await check();
  for(const n of [5000,75000]){await entry(db,first.booking,n);await check();}
  await admin(command({...policy,revision:1,award:20,levels:[0,5,10,15,20]}));
  await entry(db,first.booking,150000);await check();
  await Promise.all([1,2].map(()=>db.query('select bookey_community.reconcile($1)',[first.booking])));
  await check();assert.deepEqual(rows,[[10],[10],[10],[10,-10],[10,-10]]);
  t.diagnostic('Append-only deltas at each step '+JSON.stringify(rows));
  assert.deepEqual(balances,[10,10,10,0,0]);
  assert.deepEqual((await league()).events.map(e=>[e.change,e.policy]),[[-10,1],[10,1]]);
  t.diagnostic('Fee 5000, partial 75000, remaining 150000, replay. Net points '+balances.join(' / '));
  await assert.rejects(db.query('delete from bookey_community.points'),denied);
 });
 await t.test('late claim, top tier, one pending version, authorized manager and current venue scope',async()=>{
  const second=await visit(f,{n:1});
  await account(B,second.claim);
  const high=await league(B);assert.equal(high.points,20);assert.equal(high.levels[4],20);assert.equal(high.notice,true);
  await req(B,{...submit(),booking:second.booking});
  const [row]=await admin({cmd:'moderation'});
  const approve=command({cmd:'moderate',review:row.review,revision:1,status:'approved',reason:'DEMO moderation'});
  await db.query('update public.venues set is_published=false where id=$1',[venue]);
  await assert.rejects(admin(approve),denied);
  await db.query('update public.venues set is_published=true where id=$1',[venue]);
  await admin(approve);
  await db.query('insert into public.staff_venues(business_id,venue_id,user_id,can_schedule,is_demo,is_manager) values($1,$2,$3,true,true,true)',[business,venue,actors.staff]);
  const respond=command({cmd:'reply',venue,review:row.review,revision:2,body:'DEMO Welcome back'});
  await req(actors.staff,respond);
  assert.equal((await publicData()).items[0].reply,respond.body);
  const crm={cmd:'customers',venue};
  const own=await req(actors.owner,crm);assert.ok(own.some(x=>x.venueMinor==='225000'));
  assert.ok((await req(actors.staff,crm)).every(x=>x.venueMinor===null));
  for(const role of [actors.foreignOwner,actors.foreignStaff,support,finance,A])await assert.rejects(req(role,crm),denied);
  await assert.rejects(req(actors.staff,{...crm,venue:id(2,3)}),denied);
  await db.query('update public.staff_venues set is_manager=false where venue_id=$1',[venue]);
  assert.ok((await req(actors.staff,crm)).every(x=>x.venueMinor===null));
  await assert.rejects(req(actors.staff,{...respond,revision:3,operation:randomUUID()}),denied);
  await db.query("update public.businesses set status='suspended' where id=$1",[business]);
  assert.equal((await publicData()).count,0);
  await db.query("update public.businesses set status='active' where id=$1",[business]);
  const correction=command({cmd:'correct',review:row.review,revision:3,cause:'cancelled',reason:'DEMO attendance error'});
  const hide=command({...approve,operation:randomUUID(),revision:3,status:'hidden'});
  const race=await Promise.allSettled([admin(correction),admin(hide)]);
  if(race[0].status==='rejected'){assert.equal(race[0].reason.code,'BK409');correction.revision=4;await admin(correction);}
  await admin(correction);assert.equal((await publicData()).count,0);assert.equal((await league(B)).points,0);
 });
 await t.test('unclaimed contacts remain separate, scheduling sees operational fields only',async()=>{
  for(const n of [2,3]){
   const v=await visit(f,{n,complete:false});
   await db.query("insert into bookey_private.booking_details(booking_id,supplied_name,supplied_phone,players,channel,created_by) values($1,'DEMO player','+94700000000',2,'phone',$2)",[v.booking,actors.owner]);
  }
  const rows=await req(actors.staff,{cmd:'customers',venue});
  assert.equal(rows.filter(x=>!x.claimed&&x.visits[0].name==='DEMO player').length,2);
  assert.equal((await req(actors.owner,{cmd:'customers',venue:id(2,3)})).length,0);
  assert.deepEqual(await req(actors.owner,{cmd:'customers',venue,page:1}),[]);
 });
 await t.test('full return before late claim, unreviewed correction and revoked customer',async()=>{
  const returned=await visit(f,{n:0.5});
  await entry(db,returned.booking,230000,'collection');await entry(db,returned.booking,230000);
  await account(B,returned.claim);assert.equal((await league(B)).points,0);
  const extra=await visit(f,{n:1.5});await account(B,extra.claim);
  const row=(await admin({cmd:'moderation'})).find(r=>r.booking===extra.booking);
  assert.equal(row.revision,0);
  const invalidate=command({cmd:'correct',booking:row.booking,cause:'invalid_completion',reason:'DEMO duplicate attendance'});
  await assert.rejects(req(support,invalidate),denied);
  await admin(invalidate);await admin(invalidate);
  assert.equal((await league(B)).points,0);
  await assert.rejects(req(B,{...submit(),booking:extra.booking}),denied);
  await db.query('update bookey_customer.profiles set enabled=false where actor=$1',[b]);
  await assert.rejects(req(B,{...submit(),booking:returned.booking}),denied);
  await assert.rejects(league(B),denied);
 });
 await t.test('elapsed, no-show, cancelled, held, expired, zero price and staff are excluded',async()=>{
  for(const [n,action] of [[4,null],[5,'no_show'],[6,'cancel']]){
   const item=await visit(f,{n,complete:false});await account(A,item.claim);
   if(action)await item.desk(action);
   await db.query("update bookey_test_meta.clock set at='2030-01-09'");
   await assert.rejects(req(A,{...submit(),booking:item.booking}),denied);
  }
  const held=await visit(f,{n:8,complete:false,confirm:false});
  await assert.rejects(req(A,{...submit(),booking:held.booking}),denied);
  await db.query('select bookey_private.expire_holds()');
  await assert.rejects(req(A,{...submit(),booking:held.booking}),denied);
  const free=await visit(f,{n:9,complete:false});
  await db.query('update bookey_private.reservations set venue_minor=0 where id=$1',[free.booking]);
  await account(A,free.claim);await free.desk('check_in');await free.desk('complete');
  const self=await visit(f,{n:10,complete:false});await account(A,self.claim);
  await db.query("insert into public.business_members(business_id,user_id,role,is_demo) values($1,$2,'staff',true)",[business,a]);
  await db.query('insert into public.staff_venues(business_id,venue_id,user_id,can_schedule,is_demo) values($1,$2,$3,true,true)',[business,venue,a]);
  await self.desk('check_in');await self.desk('complete');
  await assert.rejects(req(A,{...submit(),booking:self.booking}),denied);
  assert.equal((await db.query('select from bookey_community.points where booking=any($1)',[[free.booking,self.booking]])).rowCount,0);
 });
}));
