import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {migrateAndSeed,withTestDatabase} from './fixture.mjs';
import {actors,id} from './policy-matrix.mjs';
import {hold,holdArgs,installClock,manage} from './booking-helpers.mjs';
import {ownerCall,createOwner,actorTransaction,waitForBlocked} from './owner-fixture.mjs';

const bid=id(1,1),foreign=id(1,2),venue=id(2,1),unit=id(3,1),second=id(2,3);
const deny={code:'BK403'},stale={code:'BK409'},invalid={code:'BK422'};
const update='select bookey_ops.control_change($1,$2,$3,$4,$5,$6,$7,$8) value';
const list='select bookey_ops.control_room($1) value',news='select bookey_ops.business_updates($1) value';
const audit='select bookey_ops.scoped_audit($1,$2,$3) value';
const decision=(target,kind,choice,rev,body=null)=>[bid,target,kind,choice,rev,'DEMO review',randomUUID(),body];
const moderate=(vid,choice,rev)=>decision(vid,'listing',choice,rev);
test('WO06B-3 controls on a populated database',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin,{through:'20261212003000'});await installClock(f.admin);
 const args=holdArgs(),original=await hold(f.admin,args);
 await manage(f.admin,original,args,'confirm');
 const prior=await f.admin.query("insert into bookey_ops.audit(business_id,actor,event,reason) values($1,$2,'credentials issued','DEMO handoff excluded') returning *",[bid,actors.admin]);
 const search=async who=>f.as(who,async db=>(await db.query("select resource_id from public.bookey_search_units('','') order by resource_id")).rows.map(r=>r.resource_id));
 const before=await search(actors.guest);
 assert.equal((await migrateAndSeed(f.admin,{seedDemo:false})).length,15);
 assert.deepEqual(await search(actors.guest),before);
 const call=(who,sql,values)=>ownerCall(f,sql,values,who);
 const root=(sql,values)=>call(actors.admin,sql,values);
 const save=command=>root(update,command);
 const room=()=>root(list,[bid]);
 const updates=(who=actors.owner,business=bid)=>call(who,news,[business]);
 const finance=randomUUID(),support=randomUUID();
 for(const [uid,role] of [[finance,'finance'],[support,'support']]){
  const email=uid+'@example.invalid';
  await f.admin.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[uid,email]);
  await root('select bookey_ops.assign_platform($1,$2,0,$3,$4,$5) value',[uid,email,role,'DEMO',randomUUID()]);
 }
 const first=moderate(venue,'hold',0);
 await t.test('ordinary principals, scoped functions and a live read-only session',async()=>{
  const entry=randomUUID();
  await root('select bookey_ops.open_view($1,$2,$3) value',[bid,'DEMO',entry]);
  for(const who of [actors.admin,actors.owner,actors.staff,actors.foreignOwner,finance,support]){
   for(const [sql,values] of [[list,[bid]],[audit,[bid,7,10]],[update,first],[update,decision(bid,'notice','draft',0,'DEMO')],
    [update,decision(bid,'calendar_link','enable',0)]])await assert.rejects(call(who,sql,values),deny);
  }
  for(const who of [actors.admin,actors.foreignOwner,finance,support])await assert.rejects(updates(who),deny);
  await root('select bookey_ops.exit_view($1,$2) value',[entry,randomUUID()]);
  await assert.rejects(save(moderate(id(2,2),'hold',0)),deny);
  await assert.rejects(save(decision(bid,'payments','enable',0)),invalid);
  for(const role of ['anon','authenticated','bookey_gateway','bookey_portal','bookey_writer']){
   assert.equal((await f.admin.query("select has_table_privilege($1,'bookey_ops.control_events','select,insert,update,delete') ok",[role])).rows[0].ok,false);
   assert.equal((await f.admin.query("select has_function_privilege($1,'bookey_private.desk_slots(uuid,date)','execute') ok",[role])).rows[0].ok,false);
  }
 });
 await t.test('two moderators contend for revision zero and one commits',async()=>{
  const a=await actorTransaction(f,actors.admin),b=await actorTransaction(f,actors.admin);
  try{
   const start=performance.now();
   await a.query(update,first);
   const other=moderate(venue,'hold',0);other[5]='DEMO competitor';
   const loser=assert.rejects(b.query(update,other),stale);
   await waitForBlocked(f,b.processID);
   await a.query('commit');const won=Math.round(performance.now()-start);
   await loser;
   t.diagnostic('Winner commit / waiting conflict in ms '+won+' / '+Math.round(performance.now()-start));
  }finally{await a.end();await b.end();}
  assert.deepEqual(await save(first),{revision:1,replayed:true});
  const changed=[...first];changed[5]='DEMO edited';
  await assert.rejects(save(changed),stale);
  const history=(await room()).venues.find(v=>v.id===venue).history;
  assert.equal(history.length,1);assert.equal(history[0].reason,first[5]);assert.equal(history[0].actor,actors.admin);
 });
 await t.test('all guest projections close while confirmed inventory and private scheduling survive',async()=>{
  for(const who of [actors.guest,actors.owner,actors.admin])assert.deepEqual(await search(who),before.filter(x=>x!==unit));
  await f.as(actors.guest,async db=>{
   assert.equal((await db.query('select * from public.venues where id=$1',[venue])).rowCount,0);
   assert.equal((await db.query('select public.bookey_resource_profile($1) p',[unit])).rows[0].p,null);
   assert.equal((await db.query("select * from public.bookey_occupancy($1,'2030-01-07')",[unit])).rowCount,0);
  });
  await assert.rejects(hold(f.admin,holdArgs({start:'2030-01-07T06:00Z'})),{code:'BK404'});
  assert.equal((await hold(f.admin,args)).state,'confirmed');
  const options=await call(actors.owner,"select bookey_ops.owner_options($1,$2,'2030-01-07',null,null,1,1,'[]') value",[venue,unit]);
  assert.ok(options.starts.length);
  const walk=await createOwner(f,{players:1,start:'2030-01-07T06:00Z'});
  assert.ok(walk.booking);
  await save(moderate(second,'hold',0));await save(moderate(venue,'release',1));
  assert.deepEqual(await save(first),{revision:1,replayed:true});
  assert.deepEqual(await search(actors.guest),before.filter(x=>x!==id(3,3)));
  const hidden=id(2,6);
  await save(moderate(hidden,'hold',0));await save(moderate(hidden,'release',1));
  assert.ok(!(await search(actors.guest)).includes(id(3,6)));
  const lifecycle=status=>root('select bookey_ops.lifecycle($1,$2,$3) value',[bid,status,'DEMO lifecycle']);
  await lifecycle('suspended');await save(moderate(second,'release',1));
  assert.equal((await room()).venues.some(v=>v.visible),false);
  await assert.rejects(updates(),deny);
  await lifecycle('active');assert.deepEqual(await search(actors.guest),before);
 });
 await t.test('publication uses the reviewed draft and selected business only',async()=>{
  const notice=(choice,rev,text)=>decision(bid,'notice',choice,rev,text);
  assert.deepEqual(await updates(),{notice:null,calendarLink:false});
  await save(notice('draft',0,'DEMO notice'));
  assert.equal((await updates()).notice,null);
  await assert.rejects(save(notice('publish',1,'substitute')),invalid);
  const publish=notice('publish',1);await save(publish);
  await save(notice('draft',2,'DEMO private draft'));
  await assert.rejects(save(notice('publish',1)),stale);
  await save(decision(bid,'calendar_link','enable',0));
  for(const who of [actors.owner,actors.staff])assert.deepEqual(await updates(who),{notice:'DEMO notice',calendarLink:true});
  assert.deepEqual(await updates(actors.foreignOwner,foreign),{notice:null,calendarLink:false});
  await assert.rejects(updates(actors.owner,foreign),deny);
  await save(notice('archive',3));await save(publish);
  await save(decision(bid,'calendar_link','disable',1));
  assert.deepEqual(await updates(),{notice:null,calendarLink:false});
 });
 await t.test('bounded, ordered business audit omits unrelated and private values',async()=>{
  for(const pair of [[0,1],[31,1],[1,0],[1,101],[null,5]])await assert.rejects(root(audit,[bid,...pair]),invalid);
  await f.admin.query("insert into bookey_ops.audit(business_id,actor,event,reason,recorded_at) values($1,$2,'DEMO private','DEMO file',now()-interval '40 days'),($3,$2,'DEMO foreign','DEMO private',now())",[bid,actors.foreignOwner,foreign]);
  const all=await root(audit,[bid,30,100]),page=await root(audit,[bid,30,3]);
  assert.equal(page.truncated,true);assert.equal(all.truncated,false);
  assert.deepEqual(page.rows,all.rows.slice(0,3));
  assert.ok(all.rows.every(r=>[actors.admin,actors.owner].includes(r.actor)));
  assert.ok(all.rows.some(r=>r.actor===actors.owner&&r.action==='owner booking created'));
  assert.ok(!JSON.stringify(all).includes('DEMO'));
  assert.equal(all.rows.filter(r=>r.operation===first[6]).length,1);
  assert.deepEqual((await f.admin.query('select * from bookey_ops.audit where id=$1',[prior.rows[0].id])).rows,prior.rows);
 });
}));
