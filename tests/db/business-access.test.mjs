import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {migrateAndSeed,withTestDatabase} from './fixture.mjs';
import {installClock} from './booking-helpers.mjs';
import {actors,id} from './policy-matrix.mjs';
import {portalAs,result} from './portal-helpers.mjs';
import {ownerFixture,ownerVenue as venue,ownerCall,createOwner,scheduler,actorTransaction,waitForBlocked} from './owner-fixture.mjs';

const business=id(1,1),foreign=id(2,2),other=id(2,6);
const reason='DEMO duty change',denied={code:'BK403'};
const command='select bookey_ops.staff_command($1,$2,$3) value';
const note="select bookey_ops.desk($1,$2,'note',$3) value";
const change=(kind,revision,role)=>({kind,user:scheduler,revision,reason,...(role?{assignments:[{venue,role}]}:{})});

test('WO06B-1 staff access on populated schema',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin,{through:'20261212002600'});await installClock(f.admin);await ownerFixture(f);
 const {booking}=await createOwner(f,{},scheduler);
 assert.equal((await migrateAndSeed(f.admin,{seedDemo:false})).length,18);
 const run=(d,op=randomUUID(),actor)=>ownerCall(f,command,[business,op,d],actor);
 const roster=()=>ownerCall(f,'select bookey_ops.staff_list($1) value',[business]);
 const read=(actor,vid=venue)=>ownerCall(f,'select bookey_ops.booking_detail($1,$2) value',[vid,booking],actor);
 const args=()=>[venue,randomUUID(),{booking,note:'DEMO private note'}];
 const write=()=>ownerCall(f,note,args(),scheduler);
 await t.test('legacy grants and booking survive, no owner replacement or self promotion',async()=>{
  const staff=(await roster()).find(m=>m.user===actors.staff);
  assert.equal(staff.assignments.find(a=>a.venue===venue).role,'restricted');
  assert.equal(staff.assignments.find(a=>a.venue===other).role,'scheduling');
  assert.ok((await read(scheduler)).customer.contact);assert.equal((await read(actors.staff)).customer,null);
  for(const user of [actors.owner,actors.foreignStaff])await assert.rejects(run({...change('disable',0),user}),denied);
  for(const actor of [scheduler,actors.staff,actors.foreignOwner])await assert.rejects(run(change('edit',0,'manager'),randomUUID(),actor),denied);
  for(const assignments of [[],[{venue,role:'owner'}],[{venue:foreign,role:'manager'}],Array(2).fill({venue,role:'manager'})])
   await assert.rejects(run({...change('edit',0),assignments}),{code:'BK422'});
  await assert.rejects(ownerCall(f,"select bookey_ops.setup('staff',$1,$2,null,$3) value",[business,venue,{user:scheduler}]),denied);
 });
 await t.test('committed write precedes disable, blocked change resumes, same actor loses reads and writes',async t=>{
  const worker=await actorTransaction(f,scheduler),owner=await actorTransaction(f);
  const op=randomUUID(),d=change('disable',0),start=performance.now();
  try{
   await worker.query(note,args());
   const pending=owner.query(command,[business,op,d]);
   await waitForBlocked(f,owner.processID);
   await worker.query('commit');const written=performance.now();
   await pending;await owner.query('commit');const disabled=performance.now();
   assert.equal((await read(actors.owner)).note,'DEMO private note');
   await assert.rejects(read(scheduler),denied);await assert.rejects(write(),denied);
   t.diagnostic('Elapsed ms to write commit / disable commit / read and write denied = '+[written,disabled,performance.now()].map(v=>Math.round(v-start)).join(' / '));
  }finally{await worker.end();await owner.end();}
  assert.equal(await run(d,op),false);
  await assert.rejects(run({...d,reason:'Changed'},op),{code:'BK409'});
  await assert.rejects(run(change('enable',0)),{code:'BK409'});
  const audit=await f.admin.query("select actor,reason from bookey_ops.audit where event=$1",['staff disable '+scheduler+' request '+op]);
  assert.deepEqual(audit.rows,[{actor:actors.owner,reason}]);
  await run(change('enable',1));
 });
 await t.test('downgrade first denies an already waiting mutation and redacts the very next read',async t=>{
  const owner=await actorTransaction(f),worker=await actorTransaction(f,scheduler);
  try{
   const start=performance.now();
   await owner.query(command,[business,randomUUID(),change('edit',2,'restricted')]);
   const pending=assert.rejects(worker.query(note,args()),denied);
   await waitForBlocked(f,worker.processID);
   await owner.query('commit');const changed=performance.now();
   await pending;const rejected=performance.now();
   const detail=await read(scheduler);
   for(const key of ['note','customer','requests','createdBy','payments'])assert.equal(detail[key],null);
   await assert.rejects(write(),denied);
   t.diagnostic('Elapsed ms to downgrade commit / waiting write denied / limited read and second denial = '+[changed,rejected,performance.now()].map(v=>Math.round(v-start)).join(' / '));
  }finally{await owner.end();await worker.end();}
 });
 await t.test('operational configuration and gallery are assigned, documents and money stay owner-only',async()=>{
  const configure=(actor,vid)=>ownerCall(f,"select bookey_ops.configure('addon',$1,null,$2) value",[vid,
    {name:'DEMO kit',description:'Synthetic',unitMinor:1000,basis:'player',maxQuantity:2,enabled:true}],actor);
  const media=(vid,doc,writing)=>ownerCall(f,'select bookey_ops.media_scope($1,$2,$3) value',[vid,doc,writing],scheduler);
  for(const [rev,role] of ['restricted','scheduling','manager'].entries()){
   if(rev)await run(change('edit',3+rev-1,role));
   if(role==='manager'){await configure(scheduler,venue);assert.equal(await media(venue,false,true),business);}
   else {await assert.rejects(configure(scheduler,venue),denied);await assert.rejects(media(venue,false,true),denied);}
   for(const vid of [other,foreign]){
    await assert.rejects(configure(scheduler,vid),denied);
    await assert.rejects(media(vid,false,false),denied);
    await assert.rejects(ownerCall(f,"select bookey_ops.calendar($1,'2030-01-07',1,0) value",[vid],scheduler),denied);
   }
   await assert.rejects(media(venue,true,false),denied);
   await assert.rejects(ownerCall(f,'select bookey_ops.subscription_statement($1) value',[business],scheduler),denied);
   for(const kind of ['collection','refund'])await assert.rejects(ownerCall(f,"select bookey_ops.record_payment($1,$2,$3,$4,100,'cash','DEMO') value",[venue,booking,randomUUID(),kind],scheduler),denied);
  }
  assert.ok((await read(scheduler)).customer.contact);
  await write();
 });
 await t.test('current private channel and Storage rights, cancellation history has no free text after reassignment',async()=>{
  const privateScope=vid=>f.as(scheduler,async db=>(await db.query(
   "select bookey_private.can_receive(bookey_private.current_topic($1::uuid)) as subscription,bookey_ops.read_object('bookey-venue-media',$1::text||'/photo') as media,bookey_ops.read_object('bookey-registration',$1::text||'/file') as registration",[vid])).rows[0]);
  const allowed={subscription:true,media:true,registration:false},blocked={subscription:false,media:false,registration:false};
  assert.deepEqual(await privateScope(venue),allowed);
  assert.deepEqual(await privateScope(foreign),blocked);
  await ownerCall(f,"select bookey_ops.desk($1,$2,'cancel',$3) value",[venue,randomUUID(),{booking,reason:'DEMO sensitive reason'}],scheduler);
  assert.ok(JSON.stringify(await read(actors.owner)).includes('DEMO sensitive reason'));
  assert.ok(!JSON.stringify(await read(actors.staff)).includes('DEMO sensitive reason'));
  await run({...change('edit',5),assignments:[{venue:other,role:'restricted'}]});
  assert.deepEqual(await privateScope(venue),blocked);
  assert.deepEqual(await privateScope(other),allowed);
  await assert.rejects(read(scheduler),denied);
  await run(change('disable',6));
  assert.deepEqual(await privateScope(other),blocked);
 });
 await t.test('pending invite fails closed, temporary credential expires and rotation invalidates the old epoch',async()=>{
  const op=randomUUID(),invite={kind:'invite',email:'fixture@example.invalid',assignments:[{venue,role:'manager'}],reason};
  assert.equal(await run(invite,op),true);
  const target=await ownerCall(f,'select bookey_ops.staff_target($1,$2) value',[business,op]);
  const state=epoch=>portalAs(f,target.user,db=>result(db,'select bookey_ops.session_state() value'),epoch);
  await f.admin.query('insert into auth.users(id) values($1)',[target.user]);
  assert.equal(await state(target.epoch),'denied');
  await ownerCall(f,'select bookey_ops.finish_staff($1,$2) value',[business,op]);
  assert.equal(await state(target.epoch),'change');
  assert.equal(await run(invite,op),false);
  await f.admin.query("update bookey_ops.staff_accounts set expires_at=now()-interval '1 second' where user_id=$1",[target.user]);
  assert.equal(await state(target.epoch),'expired');
  const op2=randomUUID();
  await run({kind:'reissue',revision:1,user:target.user,reason},op2);
  const next=await ownerCall(f,'select bookey_ops.staff_target($1,$2) value',[business,op2]);
  await ownerCall(f,'select bookey_ops.finish_staff($1,$2) value',[business,op2]);
  assert.equal(await state(target.epoch),'denied');assert.equal(await state(next.epoch),'change');
 });
}));
