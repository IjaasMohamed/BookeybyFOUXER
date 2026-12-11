import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {withTestDatabase,migrateAndSeed} from './fixture.mjs';
import {actors,id} from './policy-matrix.mjs';
import {hold,holdArgs,manage,installClock} from './booking-helpers.mjs';
import {portalAs,result} from './portal-helpers.mjs';

test('trusted pay-at-venue mode defaults off and preserves existing obligations after disablement',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);
 const business=id(1,1),venue=id(2,1);
 await f.admin.query('update public.businesses set is_demo=false where id in ($1,$2)',[business,id(1,2)]);
 const mode=enabled=>f.admin.query('insert into bookey_private.pay_at_venue_settings values($1,$2,$3) on conflict(business_id) do update set enabled=excluded.enabled,authorization_ref=excluded.authorization_ref',[business,enabled,'WO03 synthetic operator authorization']);
 const pay=(b,kind,amount,key=randomUUID(),uid=actors.owner)=>portalAs(f,uid,db=>result(db,'select bookey_ops.record_payment($1,$2,$3,$4,$5,$6,$7) as value',[venue,b.id,key,kind,amount,'cash','Synthetic offline record']));
 const calendar=uid=>portalAs(f,uid,db=>result(db,"select bookey_ops.calendar($1,'2030-01-07',1,null) as value",[venue]));
 await t.test('missing and explicit-false modes deny new inventory, even at zero service fee',async()=>{
  assert.equal((await f.admin.query('select * from bookey_private.pay_at_venue_settings')).rowCount,0);
  await assert.rejects(hold(f.admin,holdArgs()),{code:'BK422',message:'pay_at_venue_disabled'});
  await mode(false);
  await f.admin.query('update bookey_private.venue_fees set fee_minor=0 where venue_id=$1',[venue]);
  await assert.rejects(hold(f.admin,holdArgs()),{code:'BK422'});
  await f.admin.query('update bookey_private.venue_fees set fee_minor=5000 where venue_id=$1',[venue]);
  assert.equal((await f.admin.query('select from bookey_private.reservations')).rowCount,0);
 });
 await t.test('tenant, guest and API roles cannot mutate settings or demo provenance',async()=>{
  for(const actor of Object.values(actors)){
   for(const table of ['businesses','venues','resources']){
    await f.as(actor,db=>assert.rejects(db.query('update public.'+table+' set is_demo=true'),{code:'42501'}));
   }
  }
  for(const role of ['anon','authenticated','bookey_gateway','bookey_portal','bookey_writer']){
   const permissions=await f.admin.query("select has_table_privilege($1,'bookey_private.pay_at_venue_settings','INSERT,UPDATE,DELETE') as allowed",[role]);
   assert.equal(permissions.rows[0].allowed,false,role);
  }
  for(const uid of [actors.owner,actors.foreignOwner,actors.staff,actors.admin]){
   await assert.rejects(portalAs(f,uid,db=>db.query('update bookey_private.pay_at_venue_settings set enabled=true')),{code:'42501'});
   await assert.rejects(portalAs(f,uid,db=>db.query('select bookey_private.pay_at_venue_enabled($1,true)',[business])),{code:'42501'});
  }
 });
 await mode(true);
 const a=holdArgs({slots:2}),b=await hold(f.admin,a);
 assert.equal(b.demo,false);await manage(f.admin,b,a,'confirm');
 const pendingArgs=holdArgs({start:'2030-01-07T07:00Z'}),pending=await hold(f.admin,pendingArgs);
 await assert.rejects(hold(f.admin,holdArgs({resource:id(3,2)})),{code:'BK422'});
 const operation=randomUUID();await pay(b,'collection',10000,operation);
 await mode(false);
 await t.test('disablement denies new holds, held confirmations and new collections but permits exact retries',async()=>{
  await assert.rejects(hold(f.admin,holdArgs({start:'2030-01-07T09:00Z'})),{code:'BK422'});
  await assert.rejects(manage(f.admin,pending,pendingArgs,'confirm'),{code:'BK422'});
  await assert.rejects(f.admin.query("update bookey_private.reservations set state='confirmed' where id=$1",[pending.id]),{code:'BK422'});
  assert.equal((await manage(f.admin,b,a,'confirm')).state,'confirmed');
  assert.equal((await pay(b,'collection',10000,operation)).collectedMinor,10000);
  await assert.rejects(pay(b,'collection',100),{code:'BK403'});
  const row=(await calendar(actors.owner)).rows.find(r=>r.id===b.id);
  assert.equal(row.canRecordCollection,false);assert.equal(row.canRecordRefund,false);
  await portalAs(f,actors.owner,db=>db.query('select bookey_ops.desk($1,$2,$3,$4)',[venue,randomUUID(),'walk_in',{resource:a.resource,start:'2030-01-07T17:00',slots:1}]));
  const walkIn=(await f.admin.query("select id from bookey_private.reservations where state='walk_in'")).rows[0];
  assert.ok(walkIn);await assert.rejects(pay(walkIn,'collection',100),{code:'BK403'});
  assert.equal((await calendar(actors.owner)).rows.find(r=>r.id===walkIn.id).canRecordCollection,false);
 });
 await t.test('existing policy-bound moves, cancellation and bounded refunds retain all records while disabled',async()=>{
  await f.admin.query('update bookey_private.venue_fees set fee_minor=9000 where venue_id=$1',[venue]);
  await f.admin.query('update public.venues set change_notice_minutes=60 where id=$1',[venue]);
  const moved=await manage(f.admin,b,a,'move',randomUUID(),{resource:a.resource,start:'2030-01-07T09:00Z',slots:2});
  assert.equal(moved.feeMinor,5000);assert.equal(moved.noticeMinutes,720);assert.equal(moved.payment.collectedMinor,10000);
  const cancelled=await manage(f.admin,b,a,'cancel');assert.equal(cancelled.payment.refundDueMinor,10000);
  const row=(await calendar(actors.owner)).rows.find(r=>r.id===b.id);
  assert.equal(row.canRecordCollection,false);assert.equal(row.canRecordRefund,true);
  await assert.rejects(pay(b,'refund',10000,randomUUID(),actors.staff),{code:'BK403'});
  await assert.rejects(pay(b,'refund',10001),{code:'BK422'});
  const refundKey=randomUUID(),refunds=await Promise.all([pay(b,'refund',10000,refundKey),pay(b,'refund',10000,refundKey)]);
  assert.ok(refunds.every(r=>r.status==='refunded'&&r.refundedMinor===10000));
  assert.equal((await f.admin.query('select from bookey_private.payment_entries')).rowCount,2);
  await assert.rejects(pay(b,'refund',1),{code:'BK422'});
  await assert.rejects(manage(f.admin,b,a,'confirm'),{code:'BK409'});
  await assert.rejects(manage(f.admin,b,a,'move',randomUUID(),{resource:a.resource,start:'2030-01-07T10:00Z',slots:2}),{code:'BK409'});
  const final=(await calendar(actors.owner)).rows.find(r=>r.id===b.id);assert.equal(final.canRecordRefund,false);
  await f.admin.query("update bookey_test_meta.clock set at='2030-01-01T00:11Z'");
  assert.equal((await manage(f.admin,pending,pendingArgs,'confirm')).state,'expired');
  const audit=(await f.admin.query('select * from bookey_private.pay_at_venue_audit order by sequence')).rows;
  assert.deepEqual(audit.map(r=>r.enabled),[false,true,false]);
  assert.ok(audit.every(r=>r.business_id===business&&r.authorization_ref==='WO03 synthetic operator authorization'&&r.operator_role&&r.changed_at));
  for(const sql of ['update bookey_private.pay_at_venue_audit set enabled=true','delete from bookey_private.pay_at_venue_audit'])
   await assert.rejects(f.admin.query(sql),{code:'BK403'});
 });
}));
