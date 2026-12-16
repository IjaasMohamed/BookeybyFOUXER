import {randomUUID} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {migrateAndSeed,withTestDatabase} from './fixture.mjs';
import {actors,id} from './policy-matrix.mjs';
import {installClock,hold,holdArgs,manage,monday} from './booking-helpers.mjs';
import {portalAs,result} from './portal-helpers.mjs';
test('calendar commands, atomic inventory, check-in and notification cursor',()=>withTestDatabase(async f=>{
  await migrateAndSeed(f.admin);await installClock(f.admin);
  const venue=id(2,1),resource=id(3,1);
  const desk=(kind,fields,user=actors.owner,key=randomUUID())=>portalAs(f,user,db=>result(db,'select bookey_ops.desk($1,$2,$3,$4) as value',[venue,key,kind,fields]));
  const calendar=(after=null,uid=actors.owner)=>portalAs(f,uid,db=>result(db,"select bookey_ops.calendar($1,'2030-01-07',7,$2) as value",[venue,after]));
  await f.admin.query('update public.venues set approval_mode=true where id=$1',[venue]);
  const slot={resource,start:'2030-01-07T10:00',slots:2},attempts=await Promise.allSettled([
    portalAs(f,actors.admin,db=>db.query('select bookey_ops.session_state()')).then(async()=>{
      const db=await f.connect();try{return await hold(db,holdArgs());}finally{await db.end();}
    }),desk('walk_in',slot),desk('block',slot)
  ]);
  assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);
  assert.ok(attempts.filter(x=>x.status==='rejected').every(x=>x.reason.code==='23P01'));
  const key=randomUUID(),adj={...slot,start:'2030-01-07T11:00'};
  const walk=await desk('walk_in',adj,actors.owner,key);assert.deepEqual(await desk('walk_in',adj,actors.owner,key),walk);
  await assert.rejects(desk('move',{...slot,booking:walk.id}),{code:'23P01'});
  let view=await calendar();
  assert.equal(new Date(view.rows.find(r=>r.id===walk.id).start).toISOString(),'2030-01-07T05:30:00.000Z');
  await assert.rejects(calendar(null,actors.foreignOwner),{code:'BK403'});
  await assert.rejects(desk('note',{booking:walk.id,note:'Sample'},actors.foreignOwner),{code:'BK403'});
  await desk('note',{booking:walk.id,note:'Synthetic walk-in'});
  const bulk={resources:[resource],start:'2030-01-07T14:00',end:'2030-01-07T17:00',reason:'Demo closure'};
  await desk('bulk_close',bulk);view=await calendar();
  const closure=view.rows.find(r=>r.state==='closure'&&Date.parse(r.start) === Date.parse('2030-01-07T08:30:00Z'));
  assert.ok(closure);await desk('unblock',{booking:closure.id,reason:'Reopened'});
  const a=holdArgs({start:'2030-01-07T08:30:00Z'}),b=await hold(f.admin,a);const cursor=view.cursor;
  await manage(f.admin,b,a,'confirm');
  view=await calendar(cursor);assert.equal(view.count,1);assert.equal((await calendar(view.cursor)).count,0);
  assert.equal(view.rows.find(r=>r.id===b.id).desk,'pending');
  await desk('approve',{booking:b.id});
  await desk('move',{booking:b.id,resource,start:'2030-01-07T15:00',slots:1});
  await f.admin.query('update bookey_test_meta.clock set at=$1',[monday]);
  await desk('check_in',{booking:b.id});await assert.rejects(desk('check_in',{booking:b.id}),{code:'BK409'});
  await f.admin.query("update bookey_test_meta.clock set at='2030-01-07T08:30Z'");
  await desk('no_show',{booking:walk.id});
  const later=holdArgs({start:'2030-01-07T13:00:00Z'}),late=await hold(f.admin,later);await manage(f.admin,late,later,'confirm');
  await desk('decline',{booking:late.id,reason:'Synthetic decline'});
  const cancelled=await desk('walk_in',{resource,start:'2030-01-07T19:30',slots:1});
  await desk('cancel',{booking:cancelled.id,reason:'Synthetic cancellation'});
  view=await calendar();assert.equal(view.rows.find(r=>r.id===walk.id).desk,'no_show');
  assert.equal(view.rows.find(r=>r.id===b.id).desk,'checked_in');assert.equal(view.rows.find(r=>r.id===late.id).reason,'Synthetic decline');
}));
