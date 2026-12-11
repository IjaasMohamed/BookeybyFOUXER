import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {withTestDatabase,migrateAndSeed} from './fixture.mjs';
import {actors,id} from './policy-matrix.mjs';
import {hold,holdArgs,manage,installClock,resetBookings,monday,digest} from './booking-helpers.mjs';
import {portalAs,result} from './portal-helpers.mjs';

for(const demo of [true,false])test('WO-03 ticket, collection and refund invariants: '+(demo?'demo':'enabled synthetic non-demo'),async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);
 if(!demo){
  await f.admin.query('update public.businesses set is_demo=false where id=$1',[id(1,1)]);
  await f.admin.query('insert into bookey_private.pay_at_venue_settings values($1,true,$2)',[id(1,1),'WO03 synthetic opt-in']);
 }
 const venue=id(2,1);
 const pay=(booking,amount,{uid=actors.owner,key=randomUUID(),kind='collection',reference='Synthetic record',method='cash'}={})=>
  portalAs(f,uid,db=>result(db,'select bookey_ops.record_payment($1,$2,$3,$4,$5,$6,$7) as value',[venue,booking.id,key,kind,amount,method,reference]));
 const ticket=(booking,a)=>result(f.admin,'select bookey_private.read_ticket($1,$2) as value',[booking.id,a.token]);
 const scenario=(name,fn)=>t.test(name,async()=>{await resetBookings(f.admin);await fn();});
 await scenario('multiple confirmations recover one stable ticket and retain the original deadline',async()=>{
  const a=holdArgs(),b=await hold(f.admin,a);
  const responses=await Promise.all(Array.from({length:6},async()=>{const db=await f.connect();try{return await manage(db,b,a,'confirm');}finally{await db.end();}}));
  assert.ok(responses.every(r=>r.id===b.id&&r.state==='confirmed'&&r.expiresAt===b.expiresAt));
  const r=await ticket(b,a);assert.equal(r.qrPayload,'bookey:booking:'+b.id);assert.equal(r.slotCount,2);
  assert.equal(r.venueName,'Floodlight Five');assert.equal(r.resourceName,'South court');
  assert.equal(r.payment.balanceMinor,b.venueMinor+b.feeMinor);
  assert.ok(!JSON.stringify(r).includes(a.token));
  await assert.rejects(ticket(b,{token:digest('foreign')}),{code:'BK404'});
 });
 await scenario('owner-only collections are atomic, idempotent, append-only and cannot overcollect',async()=>{
  const a=holdArgs(),b=await hold(f.admin,a);await manage(f.admin,b,a,'confirm');
  for(const uid of [actors.customer,actors.staff,actors.foreignOwner,actors.foreignStaff,actors.admin])
   await assert.rejects(pay(b,100,{uid}),{code:'BK403'});
  await assert.rejects(pay(b,100,{reference:null}),{code:'BK400'});
  const key=randomUUID(),rows=await Promise.all(Array.from({length:8},()=>pay(b,10000,{key})));
  assert.ok(rows.every(r=>r.collectedMinor===10000&&r.status==='partially_paid'));
  assert.equal((await f.admin.query('select id from bookey_private.payment_entries')).rowCount,1);
  await assert.rejects(pay(b,10001,{key}),{code:'BK409'});
  await assert.rejects(pay(b,b.venueMinor+b.feeMinor),{code:'BK422'});
  for(const sql of ['update bookey_private.payment_entries set amount_minor=1','delete from bookey_private.payment_entries'])
   await assert.rejects(f.admin.query(sql),{code:'BK403'});
  const remaining=b.venueMinor+b.feeMinor-10000;
  const results=await Promise.allSettled([pay(b,remaining),pay(b,remaining)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal((await ticket(b,a)).payment.balanceMinor,0);
 });
 await scenario('paid moves preserve fee and notice and expose overpayment without losing records',async()=>{
  const a=holdArgs(),b=await hold(f.admin,a);await manage(f.admin,b,a,'confirm');await pay(b,b.venueMinor+b.feeMinor);
  await f.admin.query('update public.venues set change_notice_minutes=60 where id=$1',[venue]);
  await f.admin.query('update bookey_private.venue_fees set fee_minor=9000 where venue_id=$1',[venue]);
  await f.admin.query('update public.price_rules set hourly_minor=225000 where resource_id=$1 and is_published',[a.resource]);
  try{
   const moved=await manage(f.admin,b,a,'move',randomUUID(),{resource:a.resource,start:'2030-01-07T07:00Z',slots:1});
   assert.equal(moved.feeMinor,b.feeMinor);assert.equal(moved.noticeMinutes,720);
   assert.equal(Date.parse(moved.end)-Date.parse(moved.start),3600000); // requested slot count cannot shorten saved duration
   assert.equal(moved.payment.balanceMinor,0);assert.equal(moved.payment.refundDueMinor,225000);
   assert.equal((await pay(b,225000,{kind:'refund'})).status,'paid');
   const cancelled=await manage(f.admin,b,a,'cancel');
   assert.equal(cancelled.payment.balanceMinor,0);assert.equal(cancelled.payment.refundDueMinor,230000);
   assert.equal((await pay(b,230000,{kind:'refund'})).status,'refunded');
   await assert.rejects(pay(b,1,{kind:'refund'}),{code:'BK422'});
   assert.equal((await f.admin.query('select id from bookey_private.payment_entries where booking_id=$1',[b.id])).rowCount,3);
  }finally{await f.admin.query('update public.price_rules set hourly_minor=450000 where resource_id=$1 and is_published',[a.resource]);await f.admin.query('update public.venues set change_notice_minutes=720 where id=$1',[venue]);await f.admin.query('update bookey_private.venue_fees set fee_minor=5000 where venue_id=$1',[venue]);}
 });
 await scenario('conflicting and multi-slot moves leave inventory and recorded money consistent',async()=>{
  const a=holdArgs(),b=await hold(f.admin,a);await manage(f.admin,b,a,'confirm');await pay(b,10000);
  await hold(f.admin,holdArgs({start:'2030-01-07T07:00Z'}));
  await assert.rejects(manage(f.admin,b,a,'move',randomUUID(),{resource:a.resource,start:'2030-01-07T07:00Z',slots:2}),{code:'23P01'});
  assert.equal((await ticket(b,a)).start,b.start);
  const moved=await manage(f.admin,b,a,'move',randomUUID(),{resource:a.resource,start:'2030-01-07T09:00Z',slots:2});
  assert.equal(moved.slotCount,2);assert.equal(Date.parse(moved.end)-Date.parse(moved.start),3600000);
  assert.equal(moved.payment.collectedMinor,10000);
 });
 await scenario('guest and desk moves use one lock order and both preserve fee and policy',async()=>{
  const a=holdArgs(),b=await hold(f.admin,a);await manage(f.admin,b,a,'confirm');await pay(b,10000);
  const db=await f.connect();await db.query("set statement_timeout='8s'");
  try{
   const results=await Promise.allSettled([
    manage(db,b,a,'move',randomUUID(),{resource:a.resource,start:'2030-01-07T07:00Z',slots:2}),
    portalAs(f,actors.owner,d=>result(d,'select bookey_ops.desk($1,$2,$3,$4) as value',[venue,randomUUID(),'move',{booking:b.id.toUpperCase(),resource:a.resource,start:'2030-01-07T15:00',slots:2}]))
   ]);
   assert.ok(results.every(r=>r.status==='fulfilled'),results.map(r=>r.status==='rejected'?r.reason.code:'ok').join(','));
   assert.equal((await ticket(b,a)).slotCount,2);assert.equal((await ticket(b,a)).payment.collectedMinor,10000);
  }finally{await db.end();}
 });
 await scenario('collection racing cancellation either rejects or remains an explicit refund obligation',async()=>{
  const a=holdArgs(),b=await hold(f.admin,a);await manage(f.admin,b,a,'confirm');
  const db=await f.connect();
  try{
   const [collection,cancellation]=await Promise.allSettled([pay(b,10000),manage(db,b,a,'cancel')]);
   assert.equal(cancellation.status,'fulfilled');
   const r=await ticket(b,a);assert.equal(r.state,'cancelled');assert.equal(r.payment.balanceMinor,0);
   if(collection.status==='fulfilled'){assert.equal(r.payment.collectedMinor,10000);assert.equal(r.payment.refundDueMinor,10000);}
   else{assert.equal(collection.reason.code,'BK422');assert.equal(r.payment.collectedMinor,0);}
  }finally{await db.end();}
 });
 await scenario('large valid prices remain integer minor units above signed int32',async()=>{
  await f.admin.query('update public.price_rules set hourly_minor=2147483647 where resource_id=$1 and is_published',[id(3,1)]);
  const a=holdArgs({slots:3}),b=await hold(f.admin,a);
  assert.equal(b.payment.totalMinor,Math.round(2147483647*1.5)+5000);
  assert.ok(Number.isSafeInteger(b.payment.totalMinor));
 });
 await scenario('passive pending recovery consumes zero OTP guesses and recovery keeps the same ticket',async()=>{
  const cid=randomUUID(),a=holdArgs({slots:1}),session=digest('session'),code=digest('code');
  await f.admin.query('select bookey_private.issue_code($1,$2,$3,$4,$5)',[cid,session,digest('email'),a.phone,code]);
  const invoke=verification=>result(f.admin,'select bookey_private.guest_hold($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as value',
   [a.key,a.token,a.phone,a.ip,a.resource,monday,a.slots,cid,session,verification]);
  assert.equal(await invoke(digest('wrong')),null);
  for(let i=0;i<4;i++)assert.equal(await invoke(null),null);
  assert.equal((await f.admin.query('select attempts from bookey_private.guest_challenges where id=$1',[cid])).rows[0].attempts,1);
  const b=await invoke(code),recovered=await invoke(null);
  assert.equal(recovered.id,b.id);assert.equal(recovered.expiresAt,b.expiresAt);assert.equal(recovered.quote.dueNow,0);
 });
}));
