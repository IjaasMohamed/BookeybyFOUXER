import { createHash, randomBytes } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import pg from 'pg';
import { withLocalPostgres } from '../../scripts/local-postgres.mjs';

const migrations = new URL('../../supabase/migrations/', import.meta.url);
const seed = new URL('./demo-seed.sql', import.meta.url);

export async function migrateAndSeed(client, { seedDemo = true, through } = {}) {
  const applied = [];
  await client.query('begin');
  try {
    await client.query('select pg_advisory_xact_lock(71731001)');
    await client.query(`create schema if not exists bookey_test_meta;
      revoke all on schema bookey_test_meta from public;
      create table if not exists bookey_test_meta.migrations (name text primary key, checksum text not null)`);
    for (const name of (await readdir(migrations)).filter(file => file.endsWith('.sql')).sort()) {
      if (through && name.slice(0, 14) > through) break;
      const sql = await readFile(new URL(name, migrations), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const previous = await client.query('select checksum from bookey_test_meta.migrations where name=$1', [name]);
      if (previous.rowCount) {
        if (previous.rows[0].checksum !== checksum) throw new Error('Applied migration changed: ' + name);
        continue;
      }
      await client.query(sql);
      await client.query('insert into bookey_test_meta.migrations values ($1,$2)', [name, checksum]);
      applied.push(name);
    }
    if (seedDemo) await client.query(await readFile(seed, 'utf8'));
    await client.query('commit');
    return applied;
  } catch (error) {
    await client.query('rollback');
    throw error;
  }
}

async function withDatabase(server, run) {
  const control = new pg.Client(server);
  await control.connect();
  const suffix = randomBytes(8).toString('hex');
  const database = 'bookey_s01_' + suffix;
  const login = 'bookey_api_' + suffix;
  const password = randomBytes(24).toString('hex');
  let created = false;
  let loginCreated = false;
  let admin;
  let api;
  try {
    await control.query('begin');
    await control.query('select pg_advisory_xact_lock(71731002)');
    for (const role of ['anon', 'authenticated']) {
      const previous = await control.query('select rolsuper, rolbypassrls, rolcanlogin from pg_roles where rolname=$1', [role]);
      if (!previous.rowCount) await control.query('create role ' + role + ' nologin nosuperuser nobypassrls');
      else if (Object.values(previous.rows[0]).some(Boolean)) throw new Error('Expected unprivileged NOLOGIN role ' + role);
    }
    // Both identifiers and the temporary password are generated hexadecimal tokens.
    await control.query(`create role ${login} login noinherit nosuperuser nobypassrls password '${password}'`);
    await control.query(`grant anon, authenticated to ${login}`);
    await control.query('commit');
    loginCreated = true;
    await control.query('create database ' + database);
    created = true;
    // Override the URI database/user fields explicitly for each isolated connection.
    const base = { host: control.host, port: control.port, user: control.user, password: control.password, database };
    admin = new pg.Client(base);
    await admin.connect();
    await admin.query(`create schema auth;
      create table auth.users (id uuid primary key, raw_app_meta_data jsonb, email text, email_confirmed_at timestamptz);
      create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz default now(),aal text,factor_id uuid,not_after timestamptz);
      create table auth.mfa_factors(id uuid primary key,user_id uuid,status text,factor_type text default 'totp');
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema auth to anon, authenticated;
      grant execute on function auth.uid() to anon, authenticated`);
    api = new pg.Client({ ...base, user: login, password });
    await api.connect();

    async function as(actor, check) {
      const role = actor === 'guest' ? 'anon' : 'authenticated';
      await api.query('begin');
      try {
        await api.query('set local role ' + role);
        await api.query("select set_config('request.jwt.claim.sub', $1, true)", [actor === 'guest' ? '' : actor]);
        return await check(api);
      } finally {
        await api.query('rollback');
      }
    }
    async function connect(options = {}) {
      const client = new pg.Client({ ...base, ...options });
      await client.connect();
      return client;
    }
    return await run({ admin, as, login, connect, apiConfig: { ...base, user: login, password } });
  } finally {
    // Owned test objects only. The caller's existing database is never reset.
    try {
      await api?.end();
      await admin?.end();
      await control.query('rollback');
      if (created) await control.query('drop database ' + database);
      if (loginCreated) await control.query('drop role ' + login);
    } finally {
      await control.end();
    }
  }
}

export function withTestDatabase(run) {
  const url = process.env.BOOKEY_TEST_POSTGRES_URL;
  if (!url) return withLocalPostgres(config => withDatabase(config, run));
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname)) {
    throw new Error('Use a disposable loopback PostgreSQL service for BOOKEY_TEST_POSTGRES_URL.');
  }
  return withDatabase({ connectionString: url }, run);
}
