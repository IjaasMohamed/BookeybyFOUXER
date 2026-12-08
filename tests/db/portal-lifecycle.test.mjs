import test from 'node:test';
import assert from 'node:assert/strict';
import {withTestDatabase,migrateAndSeed} from './fixture.mjs';
import {actors,id} from './policy-matrix.mjs';
import {installClock,hold,holdArgs,manage} from './booking-helpers.mjs';
import {portalAs,result} from './portal-helpers.mjs';

test('tenant lifecycle preserves bookings and assignments through Auth failures',()=>withTestDatabase(async f=>{
  await migrateAndSeed(f.admin);await installClock(f.admin);
  const bid=id(1,1),a=holdArgs(),booking=await hold(f.admin,a);await manage(f.admin,booking,a,'confirm');
  await f.admin.query('insert into public.business_members(business_id,user_id,role,enabled) values($1,$2,\'staff\',false)',[bid,actors.customer]);
  await f.admin.query('insert into public.business_members(business_id,user_id,role) values($1,$2,\'staff\')',[id(1,2),actors.staff]);
  const admin=fn=>portalAs(f,actors.admin,fn);
  const move=(target,why)=>admin(db=>db.query('select bookey_ops.lifecycle($1,$2,$3)',[bid,target,why]));
  const sync=uid=>admin(db=>result(db,'select bookey_ops.sync_target($1) as value',[uid]));
  const overview=uid=>portalAs(f,uid,db=>result(db,'select bookey_ops.oversight() as value'));
  await assert.rejects(overview(actors.foreignOwner),{code:'BK403'});
  await assert.rejects(move('suspended',' '),{code:'BK400'});
  for(const s of ['past_due','suspended','revoked']){
    await move(s,'Synthetic review');
    assert.equal((await f.admin.query('select status from public.businesses where id=$1',[bid])).rows[0].status,s);
    await assert.rejects(hold(f.admin,holdArgs()),{code:'BK404'});
    if(s!=='past_due'){
      assert.equal(await sync(actors.owner),'876000h');assert.equal(await sync(actors.staff),'none');
      assert.equal(await portalAs(f,actors.staff,db=>result(db,'select bookey_ops.session_state() as value')),'business');
      await f.as(actors.owner,async db=>assert.equal(await result(db,'select bookey_private.owns($1) as value',[bid]),false));
    }
  }
  await admin(db=>db.query('select bookey_ops.sync_result($1,false)',[actors.owner]));
  assert.ok((await overview(actors.admin)).sync.some(s=>s.phase==='failed'));
  await move('active','Reinstate');assert.equal(await sync(actors.owner),'none');
  const memberships=(await f.admin.query('select * from public.business_members where business_id=$1',[bid])).rows;
  assert.equal(memberships.find(m=>m.user_id===actors.customer).enabled,false);
  assert.equal(memberships.find(m=>m.user_id===actors.staff).lifecycle_blocked,false);
  assert.equal((await f.admin.query('select state from bookey_private.reservations where id=$1',[booking.id])).rows[0].state,'confirmed');
  await assert.rejects(portalAs(f,actors.foreignOwner,db=>db.query('select bookey_ops.dispute($1,$2)',[booking.id,'Synthetic intake'])),{code:'BK403'});
  await portalAs(f,actors.owner,db=>db.query('select bookey_ops.dispute($1,$2)',[booking.id,'Synthetic intake']));
  const dispute=(await overview(actors.admin)).disputes[0];
  await admin(db=>db.query('select bookey_ops.dispute($1,$2,$3)',[booking.id,'Reviewed',dispute.id]));
  const report=await overview(actors.admin);
  assert.equal(report.disputes[0].resolution,'Reviewed');assert.equal(report.bookings[0].id,booking.id);
  assert.equal(report.audit.length,6);assert.ok(report.audit.every(a=>a.actor&&a.recorded_at&&a.reason));
}));
