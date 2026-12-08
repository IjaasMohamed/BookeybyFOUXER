import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {migrateAndSeed,withTestDatabase} from './fixture.mjs';
import {actors} from './policy-matrix.mjs';
import {portalAs,reserve,result} from './portal-helpers.mjs';
test('issued accounts and portal authorization',()=>withTestDatabase(async f=>{
  await migrateAndSeed(f.admin);
  await assert.rejects(reserve(f,actors.customer),{code:'BK403'});
  await assert.rejects(f.admin.query('insert into public.platform_admins(user_id) values($1)',[actors.owner]),{code:'23505'});
  const {bid,op}=await reserve(f,actors.admin);
  const target=()=>portalAs(f,actors.admin,db=>result(db,'select bookey_ops.issue_target($1,$2) as value',[bid,op]));
  const original=await target();
  assert.equal(original.exists,false);
  // Auth committed but the application lost its response.
  await f.admin.query('insert into auth.users(id) values($1)',[original.user]);
  assert.equal((await target()).exists,true);
  const finish=()=>portalAs(f,actors.admin,db=>db.query('select bookey_ops.finish_issue($1,$2)',[bid,op]));
  await finish();await assert.rejects(finish(),{code:'P0002'});await assert.rejects(target(),{code:'P0002'});
  const status=epoch=>portalAs(f,original.user,db=>result(db,'select bookey_ops.session_state() as value'),epoch);
  assert.equal(await status(original.epoch),'change');
  await f.as(original.user,async db=>assert.equal(await result(db,'select bookey_private.owns($1) as value',[bid]),false));
  await f.admin.query("update bookey_ops.accounts set expires_at=now() where business_id=$1",[bid]);
  assert.equal(await status(original.epoch),'expired');
  await assert.rejects(portalAs(f,original.user,db=>db.query('select bookey_ops.change_target()'),original.epoch),{code:'BK403'});
  const nextOp=randomUUID();
  const reissued=await portalAs(f,actors.admin,async db=>{
    await db.query('select bookey_ops.prepare_issue($1,$2,true)',[bid,nextOp]);
    const r=await result(db,'select bookey_ops.issue_target($1,$2) as value',[bid,nextOp]);
    await db.query('select bookey_ops.finish_issue($1,$2)',[bid,nextOp]);return r;
  });
  assert.equal(await status(original.epoch),'denied');
  const epoch=await portalAs(f,original.user,async db=>{
    const value=await result(db,'select bookey_ops.change_target() as value');
    await db.query('select bookey_ops.finish_change($1)',[value]);return value;
  },reissued.epoch);
  assert.equal(await status(reissued.epoch),'denied');assert.equal(await status(epoch),'business');
  assert.equal((await f.admin.query('select event from bookey_ops.audit where business_id=$1',[bid])).rowCount,3);
  await f.as(actors.customer,db=>assert.rejects(db.query('select * from bookey_ops.accounts'),{code:'42501'}));
}));
