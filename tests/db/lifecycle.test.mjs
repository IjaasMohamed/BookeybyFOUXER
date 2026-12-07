import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { withTestDatabase, migrateAndSeed } from './fixture.mjs';
import { id } from './policy-matrix.mjs';
import { baseline, digest, holdArgs, hold, manage, installClock, resetBookings } from './booking-helpers.mjs';

test('booking lifecycle under a database-controlled clock', async t => withTestDatabase(async ({admin,connect}) => {
  await migrateAndSeed(admin);
  await installClock(admin);
  const scenario = (name, fn) => t.test(name,async()=>{await resetBookings(admin); await fn();});
  const clock = time => admin.query('update bookey_test_meta.clock set at=$1',[time]);
  await scenario('server snapshots UTC range, rule price, fee once and ten-minute expiry', async()=>{
    const a=holdArgs({slots:3}); const row=await hold(admin,a);
    assert.deepEqual([row.state,row.venueMinor,row.feeMinor],['held',675000,5000]);
    assert.equal(Date.parse(row.end)-Date.parse(row.start),90*60000);
    assert.equal(Date.parse(row.expiresAt)-Date.parse(baseline),600000);
    await clock('2030-01-01T00:05Z');
    assert.deepEqual(await hold(admin,a),row);
    await assert.rejects(hold(admin,{...a,slots:1}),{code:'BK409'});
  });
  await scenario('valid just before expiry, idempotent confirmation, cancellation and late replay',async()=>{
    const a=holdArgs(); const row=await hold(admin,a); const key=randomUUID();
    await clock('2030-01-01T00:09:59.999Z');
    assert.equal((await manage(admin,row,a,'confirm',key)).state,'confirmed');
    assert.equal((await manage(admin,row,a,'confirm',key)).state,'confirmed');
    await assert.rejects(manage(admin,row,a,'cancel',key),{code:'BK409'});
    assert.equal((await manage(admin,row,a,'cancel')).state,'cancelled');
    assert.equal((await manage(admin,row,a,'confirm',key)).state,'cancelled');
    await assert.rejects(manage(admin,row,a,'confirm'),{code:'BK409'});
  });
  await scenario('expiry worker races confirmation on the exact boundary',async()=>{
    const a=holdArgs(); const row=await hold(admin,a);
    await clock('2030-01-01T00:10Z');
    const c=await connect(); try {
      const [receipt]=await Promise.all([manage(c,row,a,'confirm'),admin.query('select bookey_private.expire_holds()')]);
      assert.equal(receipt.state,'expired');
      assert.equal((await hold(admin,a)).state,'expired');
    } finally {await c.end();}
  });
  await scenario('immediate reclaim expires stale hold without waiting for cron',async()=>{
    const a=holdArgs(); const old=await hold(admin,a);
    await clock('2030-01-01T00:10Z');
    assert.equal((await hold(admin,holdArgs())).state,'held');
    assert.equal((await manage(admin,old,a,'confirm')).state,'expired');
  });
  await scenario('failed move preserves old range and quote; retry of a valid move applies once',async()=>{
    const a=holdArgs(); const row=await hold(admin,a);
    await hold(admin,holdArgs({start:'2030-01-07T05:30Z'}));
    const move={resource:a.resource,start:'2030-01-07T05:00Z',slots:2};
    await assert.rejects(manage(admin,row,a,'move',randomUUID(),move),{code:'23P01'});
    assert.deepEqual(await hold(admin,a),row);
    move.start='2030-01-07T07:00Z'; const key=randomUUID();
    const updated=await manage(admin,row,a,'move',key,move);
    assert.equal(Date.parse(updated.start),Date.parse(move.start));
    assert.equal(updated.expiresAt,row.expiresAt);
    assert.deepEqual(await manage(admin,row,a,'move',key,move),updated);
  });
  await scenario('manage capability, snapshotted policy and suspension are enforced',async()=>{
    const a=holdArgs(); const row=await hold(admin,a);
    await assert.rejects(manage(admin,row,{...a,token:digest('wrong')},'cancel'),{code:'BK404'});
    await manage(admin,row,a,'confirm');
    await admin.query("update public.businesses set status='suspended' where id=$1",[id(1,1)]);
    try {
      await assert.rejects(hold(admin,holdArgs()),{code:'BK404'});
      assert.equal((await hold(admin,a)).state,'confirmed');
      await clock('2030-01-07T02:00Z');
      await assert.rejects(manage(admin,row,a,'cancel'),{code:'BK403'});
      await assert.rejects(manage(admin,row,a,'move',randomUUID(),{resource:a.resource,start:a.start,slots:1}),{code:'BK403'});
    } finally {await admin.query("update public.businesses set status='active' where id=$1",[id(1,1)]);}
  });
  await scenario('Colombo local midnight crosses the UTC date and hours are aligned',async()=>{
    await admin.query("insert into public.opening_hours(business_id,venue_id,resource_id,iso_weekday,opens_at,closes_at,is_demo) values ($1,$2,$3,1,'00:00','02:00',true)",[id(1,1),id(2,1),id(3,1)]);
    const row=await hold(admin,holdArgs({start:'2030-01-06T18:30Z'}));
    assert.equal(Date.parse(row.start),Date.parse('2030-01-07T00:00:00+05:30'));
    for(const time of ['2030-01-06T18:00Z','2030-01-06T18:35Z','2029-12-30T18:30Z'])
      await assert.rejects(hold(admin,holdArgs({start:time})),{code:'BK422'});
  });
  await scenario('private pricing is ignored and missing prices fail closed',async()=>{
    await admin.query("update public.price_rules set valid_until='2030-01-07T05:00Z' where resource_id=$1 and is_published",[id(3,1)]);
    await assert.rejects(hold(admin,holdArgs()),{code:'BK422'});
    assert.equal((await hold(admin,holdArgs({slots:1}))).venueMinor,225000);
  });
}));
