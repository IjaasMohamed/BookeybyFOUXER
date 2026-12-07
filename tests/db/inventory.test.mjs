import assert from 'node:assert/strict';
import test from 'node:test';
import { migrateAndSeed, withTestDatabase } from './fixture.mjs';
import { id } from './policy-matrix.mjs';

test('active inventory on independent PostgreSQL sessions', async t => withTestDatabase(async ({ admin, connect }) => {
  await migrateAndSeed(admin);
  const start = '2030-01-07T04:30:00Z';
  const claim = (db, resource, time, slots, state) => db.query(
    'select bookey_private.claim_inventory($1,$2,$3,$4) as id', [id(3,resource),time,slots,state]);
  await t.test('12 simultaneous mixed claims produce one durable winner', async () => {
    const clients = await Promise.all(Array.from({length:12}, () => connect()));
    try {
      const types = ['held','confirmed','walk_in','closure'];
      const attempts = await Promise.allSettled(clients.map((db,i) => claim(db,1,start,2,types[i%4])));
      assert.equal(attempts.filter(a=>a.status==='fulfilled').length,1);
      const losers = attempts.filter(a=>a.status==='rejected');
      assert.equal(losers.length,11);
      assert.deepEqual(losers.map(a=>a.reason.code),Array(11).fill('23P01'));
      assert.equal((await admin.query('select * from bookey_private.reservations')).rowCount,1);
      t.diagnostic('12 independent clients: 1 committed, 11 overlap conflicts');
    } finally { await Promise.all(clients.map(db=>db.end())); }
  });
  await t.test('adjacent slots and the same time on a different resource coexist', async () => {
    await claim(admin,1,'2030-01-07T05:30Z',1,'walk_in');
    await claim(admin,2,start,2,'closure');
  });
  await t.test('partially overlapping multi-slot request leaves its free prefix available', async () => {
    await assert.rejects(claim(admin,1,'2030-01-07T04:00Z',2,'held'),{code:'23P01'});
    await claim(admin,1,'2030-01-07T04:00Z',1,'held');
  });
  await t.test('all four inventory kinds exclude each other in both directions', async () => {
    const states = ['held','confirmed','walk_in','closure'];
    for (const [i,state] of states.entries()) {
      const at = '2030-01-07T'+String(10+i).padStart(2,'0')+':00Z';
      await claim(admin,2,at,1,state);
      for (const contender of states) await assert.rejects(claim(admin,2,at,1,contender),{code:'23P01'});
    }
  });
  await t.test('invalid intervals and unpublished resources cannot allocate', async () => {
    for (const count of [null,0,9]) await assert.rejects(claim(admin,1,start,count,'held'),{code:'BK400'});
    await assert.rejects(claim(admin,6,start,1,'held'),{code:'BK404'});
  });
}));
