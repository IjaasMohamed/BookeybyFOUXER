import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {withTestDatabase,migrateAndSeed} from './fixture.mjs';
import {installClock,hold,holdArgs,manage} from './booking-helpers.mjs';
import {actors,id} from './policy-matrix.mjs';
import {portalAs,result} from './portal-helpers.mjs';
import {calendarFixture} from './calendar-fixture.mjs';

test('WO04 Colombo totals, timetable windows and role-scoped private drawer',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);const s=await calendarFixture(f);
 const month=(user=actors.owner,venue=s.venue)=>portalAs(f,user,db=>result(db,"select bookey_ops.calendar_month($1,'2030-01-01') as value",[venue]));
 const day=date=>portalAs(f,actors.owner,db=>result(db,'select bookey_ops.calendar($1,$2,1,null) as value',[s.venue,date]));
 const detail=(user=actors.owner,bid=s.bookings.partial,venue=s.venue)=>portalAs(f,user,db=>result(db,'select bookey_ops.booking_detail($1,$2) as value',[venue,bid]));
 await t.test('two dates reconcile independently of booked date and count midnight IDs once per month',async()=>{
  const m=await month(),a=m.days.find(d=>d.day==='2030-01-07'),b=m.days.find(d=>d.day==='2030-01-08');
  assert.equal(m.days.length,31);
  assert.deepEqual([a.bookingCount,a.holdCount,a.historyCount,a.openMinutes,a.bookedMinutes,a.occupancy,a.blockedMinutes,a.outsideOpenMinutes],[3,1,1,1680,180,10.71,60,60]);
  assert.deepEqual([b.bookingCount,b.openMinutes,b.bookedMinutes,b.occupancy,b.outsideOpenMinutes],[2,1440,180,12.5,60]);
  assert.deepEqual([a.bookedMinor,a.collectedMinor,a.refundedMinor,a.netMinor],['615000','30000','0','30000']);
  assert.deepEqual([b.bookedMinor,b.collectedMinor,b.refundedMinor,b.netMinor],['405000','0','20000','-20000']);
  assert.equal(a.closedMinutes,2640);assert.equal(b.closedMinutes,3000);
  assert.equal(m.totals.bookingCount,4);assert.equal(m.totals.bookedMinor,'1020000');
  assert.equal(m.totals.collectedMinor,'30000');assert.equal(m.totals.refundedMinor,'20000');assert.equal(m.totals.netMinor,'10000');
  const empty=m.days.find(d=>d.day==='2030-01-09');assert.equal(empty.bookingCount,0);assert.equal(empty.occupancy,null);assert.equal(empty.openMinutes,0);
 });
 await t.test('resource intervals preserve adjacency, empty availability, expired history and closures under booked spans',async()=>{
  const a=await day('2030-01-07'),b=await day('2030-01-08');
  assert.equal(a.rows.find(r=>r.id===s.bookings.partial).display,'In progress');
  assert.equal(a.rows.find(r=>r.id===s.bookings.held).display,'Held');
  assert.equal(a.rows.find(r=>r.id===s.bookings.expired).display,'Expired');
  assert.equal(a.rows.find(r=>r.id===s.bookings.blocked).display,'Blocked');
  assert.equal(b.rows.find(r=>r.id===s.bookings.closed).display,'Closed');
  assert.equal(b.rows.find(r=>r.id===s.bookings.noShow).display,'No-show');
  assert.equal(a.rows.find(r=>r.id===s.bookings.partial).end,a.rows.find(r=>r.id===s.bookings.adjacent).start);
  const court=a.resources.find(r=>r.id===s.resource),empty=a.resources.find(r=>r.id===s.empty),closed=a.resources.find(r=>r.id===s.closed);
  assert.ok(empty.available.some(x=>Date.parse(x.start)===Date.parse('2030-01-07T13:00+05:30')));
  assert.deepEqual(closed.available,[]);assert.equal(closed.closed.length,1);
  assert.ok(court.closed.some(x=>Date.parse(x.start)<=Date.parse('2030-01-07T23:00+05:30')));
  assert.ok(a.rows.some(r=>r.id===s.bookings.midnight));assert.ok(b.rows.some(r=>r.id===s.bookings.midnight));
  await f.admin.query("update bookey_test_meta.clock set at='2030-01-07T16:00Z'");
  assert.equal((await day('2030-01-07')).rows.find(r=>r.id===s.bookings.held).display,'Expired');
  await f.admin.query("update bookey_test_meta.clock set at='2030-01-07T05:00Z'");
 });
 await t.test('owner, restricted staff, two tenants and non-portal roles receive only authorized fields',async()=>{
  const owner=await detail(),staff=await detail(actors.staff);
  assert.equal(owner.customer.kind,'Guest; verification not recorded');assert.equal(owner.customer.contact,null);assert.equal(owner.customer.name,null);
  assert.deepEqual(owner.addons,[]);assert.equal(staff.addons,null);assert.equal(staff.components,null);assert.equal(owner.payments.length,1);assert.equal(owner.payments[0].reference,'DEMO offline record');
  assert.equal(owner.delivery.message,'not_configured');assert.equal(owner.delivery.receipt,'not_configured');
  assert.equal(staff.customer,null);assert.equal(staff.payments,null);assert.ok(Object.values(staff.actions).every(x=>!x));
  assert.equal(staff.canRecordPayment,false);assert.ok(staff.history.every(h=>h.actor===null));
  assert.ok(!JSON.stringify(owner).includes('synthetic-unrecoverable-hash'));
  assert.ok(!JSON.stringify(owner).includes('manage_hash'));assert.equal((await month(actors.staff)).totals.bookingCount,4);
  for(const user of [actors.foreignOwner,actors.foreignStaff,actors.customer,actors.admin]){
   await assert.rejects(detail(user),{code:'BK403'});await assert.rejects(month(user),{code:'BK403'});
  }
  await assert.rejects(detail(actors.owner,s.bookings.partial,id(2,2)),{code:'BK403'});
  assert.equal((await month(actors.foreignOwner,id(2,2))).totals.bookingCount,0);
  await f.as(actors.owner,db=>assert.rejects(db.query('select bookey_ops.booking_detail($1,$2)',[s.venue,s.bookings.partial]),{code:'42501'}));
  assert.equal((await f.admin.query("select relrowsecurity from pg_class where oid='bookey_private.reservation_history'::regclass")).rows[0].relrowsecurity,true);
  for(const role of ['anon','authenticated','bookey_gateway','bookey_portal','bookey_writer']){
   const p=await f.admin.query("select has_table_privilege($1,'bookey_private.reservation_history','SELECT,INSERT,UPDATE,DELETE') allowed",[role]);assert.equal(p.rows[0].allowed,false,role);
  }
 });
 await t.test('completion requires check-in, is race-safe/idempotent, preserves money/inventory and closes all transitions',async()=>{
  const desk=(action,bid=s.bookings.partial,op=randomUUID(),uid=actors.owner)=>portalAs(f,uid,db=>result(db,'select bookey_ops.desk($1,$2,$3,$4) as value',[s.venue,op,action,{booking:bid,resource:s.resource,start:'2030-01-07T18:00',slots:1,reason:'DEMO change'}]));
  await assert.rejects(desk('complete',s.bookings.adjacent),{code:'BK409'});
  await assert.rejects(desk('complete',s.bookings.partial,randomUUID(),actors.staff),{code:'BK403'});
  for(const [desk,at,by] of [[null,'2030-01-07T05:00Z',actors.owner],[null,null,actors.owner],
   [null,'2030-01-07T05:00Z',null],['completed',null,actors.owner],['completed','2030-01-07T05:00Z',null],['completed',null,null]]){
   await assert.rejects(f.admin.query('update bookey_private.reservations set desk_status=$1,completed_at=$2,completed_by=$3 where id=$4',[desk,at,by,s.bookings.adjacent]),{code:'23514'});
  }
  const before=await detail(),key=randomUUID(),done=await Promise.all([desk('complete',s.bookings.partial,key),desk('complete',s.bookings.partial,key)]);
  assert.deepEqual(done[0],done[1]);await desk('complete');
  const after=await detail();assert.equal(after.display,'Completed');assert.equal(after.state,'confirmed');
  assert.equal(new Date(after.completedAt).toISOString(),'2030-01-07T05:00:00.000Z');assert.equal(after.completedBy,actors.owner);
  assert.deepEqual(after.payment,before.payment);assert.equal(after.start,before.start);assert.equal(after.end,before.end);
  assert.equal(after.history.filter(h=>h.event==='completed').length,1);
  for(const action of ['check_in','no_show','move','cancel','decline','approve'])await assert.rejects(desk(action),{code:'BK409'});
  for(const action of ['complete','check_in','no_show','move','cancel'])assert.equal(after.actions[action],false);
  await f.admin.query("update bookey_private.reservations set manage_hash=repeat('a',64) where id=$1",[s.bookings.partial]);
  for(const action of ['move','cancel'])await assert.rejects(f.admin.query("select bookey_private.manage_booking($1,repeat('a',64),$2,$3,$4,'2030-01-07T13:00Z',1)",[s.bookings.partial,randomUUID(),action,s.resource]),{code:'BK409'});
  await assert.rejects(f.admin.query("update bookey_private.reservations set desk_status=null,completed_at=null,completed_by=null where id=$1",[s.bookings.partial]),{code:'BK409'});
  for(const action of ['update bookey_private.reservation_history set event=event','delete from bookey_private.reservation_history'])await assert.rejects(f.admin.query(action),{code:'BK403'});
 });
}));

test('WO04 midnight quote, pricing and inventory boundaries match opening hours',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);
 await f.admin.query("update public.opening_hours set closes_at='24:00' where resource_id=$1",[id(3,1)]);
 await f.admin.query("insert into public.opening_hours(business_id,venue_id,resource_id,iso_weekday,opens_at,closes_at,is_demo) values($1,$2,$3,2,'00:00','01:00',true)",[id(1,1),id(2,1),id(3,1)]);
 const q=()=>f.admin.query("select * from bookey_private.quote($1,'2030-01-07T18:00Z',1)",[id(3,1)]);
 await t.test('23:30 to 24:00 is quoted, adjacent next-day slot is included atomically',async()=>{
  assert.equal((await q()).rowCount,1);
  const a=holdArgs({start:'2030-01-07T18:00Z',slots:2}),b=await hold(f.admin,a);
  assert.equal(Date.parse(b.end),Date.parse('2030-01-08T00:30+05:30'));
  await manage(f.admin,b,a,'confirm');
  const adjacent=await hold(f.admin,holdArgs({start:'2030-01-07T19:00Z',slots:1}));assert.ok(adjacent.id);
 });
 await t.test('earlier closing hours and price windows cannot masquerade as midnight coverage',async()=>{
  await f.admin.query("update public.opening_hours set closes_at='23:45' where resource_id=$1 and iso_weekday=1",[id(3,1)]);
  await assert.rejects(q(),{code:'BK422',message:'outside_hours'});
  await f.admin.query("update public.opening_hours set closes_at='24:00' where resource_id=$1 and iso_weekday=1",[id(3,1)]);
  await f.admin.query("update public.price_rules set local_until='23:45' where resource_id=$1",[id(3,1)]);
  await assert.rejects(q(),{code:'BK422',message:'missing_price'});
 });
}));
