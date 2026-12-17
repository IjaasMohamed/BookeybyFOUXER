import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {actors,id} from './policy-matrix.mjs';
import {withTestDatabase,migrateAndSeed} from './fixture.mjs';
import {installClock} from './booking-helpers.mjs';
import {portalAs,result} from './portal-helpers.mjs';
import {approved,completed} from './analytics-fixture.mjs';
import {calendarFixture} from './calendar-fixture.mjs';
import {issuer,registeredBillingOwner,billingCall} from './subscription-fixture.mjs';

test('08A range and authorization',async t=>withTestDatabase(async f=>{
 const db=f.admin;
 await migrateAndSeed(db,{through:'20261216003500'});await installClock(db);
 const {venue,resource,closed,bookings,empty}=await calendarFixture(f);
 await migrateAndSeed(db,{seedDemo:false});
 const dates={from:'2030-01-07',to:'2030-01-08'};
 const report=(user,d)=>portalAs(f,user,c=>result(c,'select bookey_ops.analytics($1) as value',[d]));
 const owner=(params={})=>report(actors.owner,{venue,...dates,...params});
 const deny={code:'BK403'};
 await t.test('calendar parity and hour denominators',async()=>{
  const {current:x,before,through}=await owner();
  assert.deepEqual([before,through],['2030-01-05','2030-01-06']);
  assert.equal(x.bookings,4);assert.equal(x.holds,1);assert.equal(x.cancelled,1);assert.equal(x.noShows,1);
  const month=await portalAs(f,actors.owner,c=>result(c,"select bookey_ops.calendar_month($1,'2030-01-01') as value",[venue]));
  for(const [i,day] of x.days.entries()){
   const m=month.days[6+i];
   assert.deepEqual([day.bookings,day.booked,day.collected,day.refunded,day.net],[m.bookingCount,m.bookedMinor,m.collectedMinor,m.refundedMinor,m.netMinor]);
   const sums=[2,3,4,5,6,7].map(n=>x.hours.filter(h=>h[0]===day.date).reduce((a,h)=>a+h[n],0));
   assert.deepEqual(sums,[m.bookedMinutes,m.openMinutes,m.outsideOpenMinutes,i?0:60,m.blockedMinutes,m.closedOpenMinutes]);
   t.diagnostic([day.date,day.bookings,day.booked,day.net,...sums].join(' / '));
  }
  assert.equal(x.days[0].unpaid,'605000');
  assert.equal((await owner({resource})).current.hours.reduce((a,h)=>a+h[3],0),1560);
  assert.equal((await owner({resource:closed})).current.bookings,0);
  assert.equal((await owner({from:'2030-01-01',to:'2030-01-31'})).current.hours.length,744);
  await assert.rejects(owner({to:'2030-02-07'}),{code:'BK400'});
 });
 await t.test('current scopes and no direct reads',async()=>{
  for(const uid of [actors.staff,actors.foreignOwner,actors.admin,actors.customer])await assert.rejects(report(uid,{venue,...dates}),deny);
  await assert.rejects(owner({resource:id(3,2)}),deny);await assert.rejects(owner({business:id(1,1)}),deny);
  await assert.rejects(report(actors.owner,dates),deny);
  for(const uid of ['guest',actors.owner,actors.admin])await f.as(uid,c=>assert.rejects(c.query("select bookey_ops.analytics('{}')"),{code:'42501'}));
  await assert.rejects(portalAs(f,actors.owner,c=>c.query("select bookey_private.platform_now(null,0)")),{code:'42501'});
  assert.equal((await report(actors.admin,dates)).current.gmv,'1020000');
  assert.equal((await report(actors.admin,{...dates,business:id(1,2)})).current.gmv,'0');
 });
 await t.test('full and partial returns, current schedule and frozen amounts',async()=>{
  await db.query("insert into bookey_private.payment_entries(booking_id,actor,request_key,kind,amount_minor,method,reference,recorded_at) values($1,$2,$3,'refund',4000,'cash','DEMO','2030-01-08 06:00Z')",[bookings.partial,actors.owner,randomUUID()]);
  await db.query("update public.opening_hours set closes_at='09:00' where resource_id=$1",[resource]);
  await db.query("update bookey_test_meta.clock set at='2030-01-09'");
  await db.query("update public.price_rules set hourly_minor=hourly_minor+100 where resource_id=$1",[resource]);
  const x=(await owner({resource})).current;
  assert.equal(x.days[1].net,'-24000');assert.equal(x.days[0].booked,'615000');
  assert.equal(x.hours.reduce((a,h)=>a+h[3],0),120);assert.equal(x.hours.reduce((a,h)=>a+h[2],0),360);
  assert.equal((await owner()).current.holds,0);
 });
 await t.test('three verified reviewers, withdrawal on edit, new once and prior across resources',async()=>{
  const people=await approved(f);
  const insight=()=>result(db,'select bookey_private.sport_insight($1) as value',[resource]);
  const original=await insight();assert.equal(original.people,3);assert.equal(original.rating,4.2);
  await people[0].write(2);assert.equal(await insight(),null);
  await people[0].approve(3);assert.deepEqual(await insight(),original);
  await completed(db,people[0].sub,'2030-01-01 11:00');
  await completed(db,people[1].sub,'2029-12-31 11:00',empty);
  for(const h of [12,13])await completed(db,null,'2030-01-01 '+h+':00');
  const x=(await owner({from:'2030-01-01',to:'2030-01-02',resource,sport:'futsal'})).current;
  assert.deepEqual([x.newCustomers,x.returning,x.unclaimed,x.completed],[1,1,2,5]);
  assert.equal(x.top[0][1],2);
  assert.ok(!JSON.stringify(x).includes(people[0].sub));
 });
 await t.test('issued cohort, partial reversal, void, and current plan version',async()=>{
  const registered=await registeredBillingOwner(f,'Analytics'),business=registered.business,plan=randomUUID();
  const month=(await db.query("select bookey_private.billing_month(bookey_private.billing_today())::text m")).rows[0].m;
  const call=(method,args)=>billingCall(f,method,args);
  await call('plan',[plan,0,month,'DEMO',350000,7,3,randomUUID()]);
  const today=(await db.query('select bookey_private.billing_today()::text d')).rows[0].d;
  const assignment=[business,plan,today,'full_month'];
  const preview=await call('assignmentReview',assignment);
  await call('assign',[...assignment,preview.review,randomUUID()]);
  const laterPlan=randomUUID();
  await call('plan',[laterPlan,0,month,'DEMO deferred',450000,7,3,randomUUID()]);
  const end=(await db.query("select (bookey_private.billing_month(bookey_private.billing_today())+interval '1 month'-interval '1 day')::date::text d")).rows[0].d;
  const later=[business,laterPlan,end,'next_month'];
  {
   const pr=await call('assignmentReview',later);
   await call('assign',[...later,pr.review,randomUUID()]);
  }
  const draft=await call('draft',[business,month]);
  const i=await call('issue',[business,month,draft.review,issuer,randomUUID()]);
  const read=(user=actors.admin)=>report(user,{from:i.issueOn,to:i.issueOn,business});
  const post=(kind,amount,source=null)=>call('settle',[i.id,kind,amount,i.issueOn,kind==='void'?null:'cash','DEMO',null,source,randomUUID()]);
  const paid=await post('payment',350000);
  assert.equal((await read()).current.paid,1);
  await post('reversal',50000,paid.history[0].id);
  const x=await read();
  assert.equal(x.snapshot.mrr,'350000');assert.equal(x.current.paid,0);
  assert.deepEqual([x.current.amount,x.current.received,x.current.balance],['350000','300000','50000']);
  assert.equal(x.current.cohort,0);
  for(const [day,event] of [[1,'past_due -> active'],[5,'active -> revoked'],[6,'revoked -> active'],[7,'active -> revoked']])
   await db.query("insert into bookey_ops.audit(business_id,actor,event,recorded_at) values($1,$2,$3,$4)",[business,actors.admin,event,'2031-01-0'+day+' 06:00Z']);
  const churn=await report(actors.admin,{business,from:'2031-01-04',to:'2031-01-10'});
  assert.deepEqual([churn.current.cohort,churn.current.revocations],[1,1]);
  const finance=randomUUID();
  await db.query('insert into auth.users(id,email_confirmed_at) values($1,now())',[finance]);
  await db.query("insert into bookey_ops.platform_roles values($1,'finance',1)",[finance]);
  const narrow=await read(finance);assert.equal(narrow.snapshot,null);assert.ok(!('gmv' in narrow.current));
  await db.query("update bookey_ops.platform_roles set authority='support' where user_id=$1",[finance]);
  await assert.rejects(read(finance),deny);
  await post('reversal',300000,paid.history[0].id);await post('void',0);
  await db.query("insert into public.venues (id,business_id,name,city,kind,slug,is_demo) select gen_random_uuid(),$1,'DEMO venue '||n,'Kandy','futsal','demo-analytics-'||n,true from generate_series(1,1100) n",[business]);
  assert.equal((await read()).snapshot.places.length,21);
  assert.equal((await report(actors.admin,{from:i.issueOn,to:i.issueOn,business,page:54})).snapshot.places.length,20);
  assert.equal((await read()).current.amount,'0');assert.equal((await read()).current.voids,1);
 });
}));
