import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { migrateAndSeed, withTestDatabase } from './fixture.mjs';
import { actors, id, matrix } from './policy-matrix.mjs';

test('PostgreSQL foundation', async t => withTestDatabase(async ({ admin, as, login }) => {
  const first = await migrateAndSeed(admin, { seedDemo: false });
  await t.test('migration-only setup contains no demo records or identities', async () => {
    for (const table of ['auth.users', ...Object.keys(matrix).map(name => 'public.' + name)]) {
      assert.equal((await admin.query('select 1 from ' + table)).rowCount, 0);
    }
  });
  await migrateAndSeed(admin);
  t.diagnostic('PostgreSQL ' + (await admin.query('show server_version')).rows[0].server_version + ' | migrations ' + first.join(', '));
  await t.test('migrations and seeds safely reapply', async () => {
    assert.ok(first.length > 0);
    const snapshot = async () => {
      const tables = {};
      for (const table of Object.keys(matrix)) {
        const rows = await admin.query('select to_jsonb(t) as data from public.' + table + ' t order by to_jsonb(t)::text');
        tables[table] = rows.rows;
      }
      return tables;
    };
    const before = await snapshot();
    assert.deepEqual(await migrateAndSeed(admin), []);
    assert.deepEqual(await snapshot(), before);
  });
  await t.test('every public table enables RLS and has a matrix entry', async () => {
    const { rows } = await admin.query(`select relname,relrowsecurity from pg_class
      where relnamespace='public'::regnamespace and relkind in ('r','p') order by relname`);
    assert.deepEqual(rows.map(r => r.relname), Object.keys(matrix).sort());
    assert.deepEqual(rows.filter(r => !r.relrowsecurity), []);
  });
  await t.test('all seeded rows carry demo provenance and production inserts default to real data', async () => {
    for (const table of Object.keys(matrix)) {
      const counts = await admin.query('select count(*)::int as total, count(*) filter (where is_demo)::int as demos from public.' + table);
      assert.ok(counts.rows[0].total > 0);
      assert.equal(counts.rows[0].demos, counts.rows[0].total);
    }
    await as(actors.admin, async client => {
      const { rows } = await client.query("insert into public.businesses (name) values ('Fixture check') returning is_demo");
      assert.equal(rows[0].is_demo, false);
    });
  });
  for (const [name, identity] of Object.entries(actors)) {
    await t.test(name + ' uses an unprivileged role and the expected identity', () => as(identity, async client => {
      const { rows: [role] } = await client.query(`select current_user,session_user,auth.uid() as uid,rolsuper,rolbypassrls
        from pg_roles where rolname=current_user`);
      assert.deepEqual(role, { current_user: name === 'guest' ? 'anon' : 'authenticated', session_user: login,
        uid: name === 'guest' ? null : identity, rolsuper: false, rolbypassrls: false });
    }));
    for (const [table, policy] of Object.entries(matrix)) {
      await t.test(name + ' SELECT ' + table, () => as(identity, async client => {
        const column = policy.readKey ?? 'id';
        const read = client.query(`select ${column} as key from public.${table} order by ${column}`);
        const expected = policy.read[name];
        if (expected === null) return assert.rejects(read, { code: '42501' });
        assert.deepEqual((await read).rows.map(row => Number(row.key.slice(-12))), expected);
      }));
      const statements = {
        INSERT: policy.insert,
        UPDATE: `update public.${table} set ${policy.update} where ${policy.target}`,
        DELETE: `delete from public.${table} where ${policy.target}`,
      };
      for (const [op, statement] of Object.entries(statements)) {
        await t.test(name + ' ' + op + ' ' + table, () => as(identity, async client => {
          let sql=statement,params=[];
          if(op==='DELETE'&&policy.write.includes(name)&&policy.deleteFixture){
            // Authorization uses an empty owned fixture. Existing catalogue/history references remain restrictive.
            const created=await client.query(policy.deleteFixture);
            sql='delete from public.'+table+' where id=$1';params=[created.rows[0].id];
          }
          const write = client.query(sql,params);
          if (policy.write.includes(name)) assert.equal((await write).rowCount, 1);
          else if (op === 'INSERT' || name === 'guest' || policy.noDml) await assert.rejects(write, { code: '42501' });
          else assert.equal((await write).rowCount, 0);
        }));
      }
    }
  }
  for (const [label, venue] of [['read-only assigned', 3], ['unassigned public', 1], ['foreign private', 9]]) {
    const business = venue === 9 ? 2 : 1;
    const statements = {
      INSERT: `insert into public.opening_hours (business_id,venue_id,resource_id,iso_weekday,opens_at,closes_at)
        values ('${id(1,business)}','${id(2,venue)}','${id(3,venue)}',2,'08:00','09:00')`,
      UPDATE: `update public.opening_hours set opens_at='09:15' where id='${id(4,venue)}'`,
      DELETE: `delete from public.opening_hours where id='${id(4,venue)}'`,
    };
    for (const [op, statement] of Object.entries(statements)) {
      await t.test('staff cannot ' + op + ' hours for ' + label + ' venue', () => as(actors.staff, async client => {
        if (op === 'INSERT') await assert.rejects(client.query(statement), { code: '42501' });
        else assert.equal((await client.query(statement)).rowCount, 0);
      }));
    }
  }
  const rejectionCases = [
    ['ownership FK excludes foreign venue', '23503', `insert into public.resources (business_id,venue_id,name,kind) values ('${id(1,1)}','${id(2,2)}','Test','court')`],
    ['ownership FK excludes foreign resource', '23503', `insert into public.price_rules (business_id,venue_id,resource_id,hourly_minor,valid_from) values ('${id(1,1)}','${id(2,6)}','${id(3,2)}',100,now())`],
    ['ownership keys are immutable through the API', '42501', `update public.venues set business_id='${id(1,2)}' where id='${id(2,6)}'`],
    ['positive integer pricing', '23514', `update public.price_rules set hourly_minor=-1 where id='${id(5,6)}'`],
    ['ordered schedule window', '23514', `update public.opening_hours set closes_at='01:00' where id='${id(4,6)}'`],
    ['ordered pricing instants', '23514', `update public.price_rules set valid_until=valid_from where id='${id(5,6)}'`],
  ];
  for (const [label, code, statement] of rejectionCases) {
    await t.test(label, () => as(actors.owner, client => assert.rejects(client.query(statement), { code })));
  }
  await t.test('membership requires an existing Auth user', () => as(actors.admin, client =>
    assert.rejects(client.query('insert into public.business_members values ($1,$2,$3)', [id(1,1),id(9,999),'owner']), { code:'23503' })));
  await t.test('admin suspension immediately withdraws a public tenant and its children', () => as(actors.admin, async client => {
    assert.equal((await client.query('update public.businesses set approval=$1 where id=$2', ['suspended',id(1,1)])).rowCount, 1);
    await client.query('set local role anon');
    await client.query("select set_config('request.jwt.claim.sub','',true)");
    for (const table of ['venues','resources','opening_hours','price_rules']) {
      assert.equal((await client.query('select 1 from public.' + table + ' where business_id=$1', [id(1,1)])).rowCount, 0);
    }
  }));
  await t.test('public directory matches seeded cities, resources and minor-unit prices', () => as('guest', async client => {
    const fixtures = JSON.parse(await readFile(new URL('../../src/data/venues.json', import.meta.url), 'utf8'));
    const { rows } = await client.query(`select v.is_demo,v.slug,v.name,v.city,v.kind,r.name as resource,p.hourly_minor as "hourlyMinor"
      from public.venues v join public.resources r on r.venue_id=v.id join public.price_rules p on p.resource_id=r.id order by v.id`);
    assert.deepEqual(rows, fixtures.map(v => ({ is_demo:v.is_demo, slug:v.slug, name:v.name, city:v.city, kind:v.kind, resource:v.resource, hourlyMinor:v.hourlyMinor })));
  }));
}));
