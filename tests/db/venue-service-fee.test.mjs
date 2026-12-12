import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {withTestDatabase,migrateAndSeed} from './fixture.mjs';
import {actors,id} from './policy-matrix.mjs';
import {portalAs,result} from './portal-helpers.mjs';
import {hold,holdArgs,manage,installClock,resetBookings} from './booking-helpers.mjs';
import {actorTransaction,waitForBlocked} from './owner-fixture.mjs';

const business=id(1,1),seededVenue=id(2,1);
const statement='select bookey_ops.set_venue_fee($1,$2,$3,$4,$5) as value';
const setFee=(f,venue,amount,expected,op=randomUUID(),actor=actors.admin,bid=business)=>
 portalAs(f,actor,db=>result(db,statement,[bid,venue,amount,expected,op]));
const review=(f,actor=actors.admin)=>portalAs(f,actor,db=>result(db,'select bookey_ops.review_venues() as value'));
const setup=(f,kind,venue,resource,fields)=>portalAs(f,actors.owner,db=>
 result(db,'select bookey_ops.setup($1,$2,$3,$4,$5) as value',[kind,business,venue,resource,fields]));

test('pilot 024 replays the original fee receipt across a later edit',async t=>withTestDatabase(async f=>{
 const applied=await migrateAndSeed(f.admin,{through:'20261211002400'});
 assert.equal(applied.at(-1),'20261211002400_venue_service_fee.sql');
 const venue=await setup(f,'venue',null,null,{name:'DEMO pilot',slug:'demo-pilot',city:'Kandy',kind:'gaming',
  rules:'Synthetic venue',published:true,approval:false,slot:30,min:1,max:4,buffer:0});
 const op=randomUUID(),save=()=>setFee(f,venue,3750,null,op);
 const state=async(fee,count)=>{
  const row=(await f.admin.query(`select
   (select fee_minor from bookey_private.venue_fees where venue_id=$1) fee,
   (select count(*)::int from bookey_ops.venue_fee_changes where venue_id=$1) receipts,
   (select count(*)::int from bookey_ops.audit where business_id=$2 and event='venue_service_fee_changed') audits`,
   [venue,business])).rows[0];
  assert.deepEqual(row,{fee,receipts:count,audits:count});
 };
 await state(null,0);
 const first=await save();
 assert.ok(first.operation===op && first.previousFeeMinor===null && first.serviceFeeMinor===3750);
 await state(3750,1);
 assert.ok(JSON.stringify(await save())===JSON.stringify(first),'identical receipt on retry');
 await state(3750,1);
 await assert.rejects(setFee(f,venue,3750,3750,op),{code:'BK409',message:'key_reused'});
 await setFee(f,venue,5500,3750);
 assert.ok(JSON.stringify(await save())===JSON.stringify(first),'original receipt after a later change');
 await state(5500,2);
 assert.equal((await f.admin.query('select from bookey_private.payment_entries')).rowCount,0);
 t.diagnostic('024 direct replay: 3750 minor, 1 receipt / 1 audit. After later edit: 5500 minor, 2 receipts / 2 audits.');
}));

test('new venue fee, migration continuity, scoped authority and durable replay',async()=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin,{through:'20261211002300'});await installClock(f.admin);
 const seededArgs=holdArgs(),old=await hold(f.admin,seededArgs);await manage(f.admin,old,seededArgs,'confirm');
 await portalAs(f,actors.owner,db=>result(db,'select bookey_ops.record_payment($1,$2,$3,$4,$5,$6,$7) as value',
  [seededVenue,old.id,randomUUID(),'collection',10000,'cash','DEMO earlier cash record']));
 const readFees=async()=>(await f.admin.query('select * from bookey_private.venue_fees order by venue_id')).rows;
 const readOld=async()=>(await f.admin.query('select to_jsonb(r) as reservation,to_jsonb(p) as payment from bookey_private.reservations r join bookey_private.payment_entries p on p.booking_id=r.id where r.id=$1',[old.id])).rows;
 const initialFees=await readFees(),initialBooking=await readOld();
 assert.equal(initialBooking.length,1);
 assert.deepEqual(await migrateAndSeed(f.admin,{seedDemo:false,through:'20261211002400'}),['20261211002400_venue_service_fee.sql']);
 await migrateAndSeed(f.admin,{seedDemo:false});
 assert.deepEqual(await readFees(),initialFees);assert.deepEqual(await readOld(),initialBooking);

 const venue=await setup(f,'venue',null,null,{name:'DEMO fee fixture',slug:'demo-fee-fixture',city:'Kandy',kind:'gaming',
  rules:'Synthetic venue',published:true,approval:false,slot:30,min:1,max:4,buffer:0});
 const resource=await setup(f,'resource',venue,null,{name:'DEMO fee table',kind:'table',capacity:4,listed:true,sportId:'snooker'});
 await setup(f,'hours',venue,resource,{day:1,opens:'08:00',closes:'18:00',closed:false});
 await setup(f,'price',venue,resource,{hourly:60000,basis:'unit_hour',category:'base',start:'2029-01-01',end:'',from:'00:00',until:'24:00',holiday:''});
 const target=async()=>(await review(f)).find(v=>v.id===venue);
 assert.equal((await target()).businessId,business);assert.equal((await target()).serviceFeeMinor,null);
 await assert.rejects(hold(f.admin,holdArgs({resource,slots:1})),{code:'BK422',message:'not_bookable'});
 for(const actor of [actors.owner,actors.staff,actors.foreignOwner,actors.foreignStaff,actors.customer]){
  await assert.rejects(setFee(f,venue,0,null,randomUUID(),actor),{code:'BK403'});
  await assert.rejects(review(f,actor),{code:'BK403'});
 }
 for(const assignedVenue of [id(2,3),id(2,6)]){
  const assigned=(await review(f)).find(v=>v.id===assignedVenue);
  await assert.rejects(setFee(f,assignedVenue,0,assigned.serviceFeeMinor,randomUUID(),actors.staff),{code:'BK403'});
 }
 await f.as('guest',db=>assert.rejects(db.query(statement,[business,venue,0,null,randomUUID()]),{code:'42501'}));
 await assert.rejects(setFee(f,venue,0,null,randomUUID(),actors.admin,id(1,2)),{code:'BK403'});
 await assert.rejects(setFee(f,venue,-1,null),{code:'BK400'});
 await assert.rejects(setFee(f,venue,null,null),{code:'BK400'});
 await assert.rejects(setFee(f,venue,'2147483648',null),{code:'22003'});
 await assert.rejects(setFee(f,venue,'1.001',null),{code:'22P02'});
 const zeroKey=randomUUID(),zero=await setFee(f,venue,0,null,zeroKey);
 assert.equal(zero.changed,true);assert.equal(zero.previousFeeMinor,null);assert.equal(zero.serviceFeeMinor,0);
 assert.equal((await target()).serviceFeeMinor,0);
 const zeroArgs=holdArgs({resource,slots:1}),zeroHold=await hold(f.admin,zeroArgs);
 assert.equal(zeroHold.feeMinor,0);assert.equal(zeroHold.venueMinor,30000);
 const positiveKey=randomUUID(),positive=await setFee(f,venue,3750,0,positiveKey);
 assert.equal(positive.changed,true);assert.equal(positive.previousFeeMinor,0);
 assert.deepEqual(await setFee(f,venue,0,null,zeroKey),zero);
 assert.deepEqual(await setFee(f,venue,3750,0,positiveKey),positive);
 assert.equal((await target()).serviceFeeMinor,3750);
 for(const values of [[venue,3800,0],[seededVenue,3750,0],[venue,3750,null]]){
  await assert.rejects(setFee(f,...values,positiveKey),{code:'BK409',message:'key_reused'});
 }
 await assert.rejects(setFee(f,venue,5000,0),{code:'BK409',message:'venue_fee_changed'});
 const same=await setFee(f,venue,3750,3750);assert.equal(same.changed,false);
 const audit=(await f.admin.query("select actor from bookey_ops.audit where business_id=$1 and event='venue_service_fee_changed'",[business])).rows;
 assert.deepEqual(audit,[{actor:actors.admin},{actor:actors.admin}]);
 const history=(await f.admin.query('select actor,previous_minor,fee_minor from bookey_ops.venue_fee_changes where venue_id=$1 order by recorded_at,operation',[venue])).rows;
 assert.deepEqual(history,[{actor:actors.admin,previous_minor:null,fee_minor:0},{actor:actors.admin,previous_minor:0,fee_minor:3750},{actor:actors.admin,previous_minor:3750,fee_minor:3750}]);
 await assert.rejects(f.admin.query('update bookey_ops.venue_fee_changes set fee_minor=1 where operation=$1',[positiveKey]),{code:'BK403'});
 assert.equal((await manage(f.admin,zeroHold,zeroArgs,'confirm')).feeMinor,0);
 const next=await hold(f.admin,holdArgs({resource,slots:1,start:'2030-01-07T06:00Z'}));assert.equal(next.feeMinor,3750);
 assert.equal((await f.admin.query('select from bookey_private.pay_at_venue_settings')).rowCount,0);
 assert.deepEqual(await readOld(),initialBooking);
 await f.admin.query('update public.businesses set is_demo=false where id=$1',[business]);
 await setFee(f,venue,4000,3750);
 await assert.rejects(hold(f.admin,holdArgs({resource,slots:1,start:'2030-01-07T08:00Z'})),{code:'BK422',message:'pay_at_venue_disabled'});
 assert.equal((await f.admin.query('select from bookey_private.pay_at_venue_settings')).rowCount,0);
 assert.equal((await f.admin.query('select from bookey_private.pay_at_venue_audit')).rowCount,0);
}));

test('fee edits and booking claims snapshot one committed version in both lock orders',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);
 for(const winner of ['claim','fee'])await t.test(winner+' commits first',async()=>{
  await resetBookings(f.admin);
  const before=(await review(f)).find(v=>v.id===seededVenue).serviceFeeMinor;
  const after=before+137,change=await actorTransaction(f,actors.admin),booking=await f.connect();
  const args=holdArgs();
  try{
   await booking.query('begin');await booking.query("set local lock_timeout='2s'");await booking.query("set local statement_timeout='5s'");
   const edit=()=>result(change,statement,[business,seededVenue,after,before,randomUUID()]);
   const first=winner==='claim'?booking:change,second=winner==='claim'?change:booking;
   const created=winner==='claim'?await hold(booking,args):await edit();
   const pid=(await second.query('select pg_backend_pid() pid')).rows[0].pid;
   const waiting=(winner==='claim'?edit():hold(booking,args)).then(value=>({value}),error=>({error}));
   await waitForBlocked(f,pid);await first.query('commit');
   const outcome=await waiting;assert.equal(outcome.error,undefined);await second.query('commit');
   const booked=winner==='claim'?created:outcome.value;
   assert.equal(booked.feeMinor,winner==='claim'?before:after);
   const row=(await f.admin.query('select fee_minor from bookey_private.reservations where id=$1',[booked.id])).rows[0];
   assert.equal(row.fee_minor,booked.feeMinor);assert.equal((await review(f)).find(v=>v.id===seededVenue).serviceFeeMinor,after);
  }finally{await change.query('rollback').catch(()=>{});await booking.query('rollback').catch(()=>{});await change.end();await booking.end();}
 });
}));
