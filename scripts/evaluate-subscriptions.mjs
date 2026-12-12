import pg from 'pg';
import {createClient} from '@supabase/supabase-js';
import {synchronizeAccess} from '../src/lib/portal/provider-sync.ts';

// Run once per schedule tick. The DB role and the Colombo clock are never request data.
export async function evaluateSubscriptions(env) {
  if (env.BOOKEY_BILLING_SCHEDULE !== 'enabled') return {disabled:true};
  if (!env.BOOKEY_BILLING_JOB_URL) throw Error('Missing billing job database binding');
  const db = new pg.Client({connectionString:env.BOOKEY_BILLING_JOB_URL,connectionTimeoutMillis:5000,statement_timeout:15000});
  const provider = () => createClient(env.NEXT_PUBLIC_SUPABASE_URL,env.SUPABASE_SECRET_KEY,
    {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const summary = {evaluated:0,synced:0,failed:0};
  await db.connect();
  try {
    await db.query('set role bookey_billing_job');
    const businesses = await db.query('select bookey_ops.scheduled_businesses() as id');
    for (const {id} of businesses.rows) {
      const users = await db.query('select uid from bookey_ops.evaluate_subscription($1)',[id]);
      summary.evaluated++;
      for (const {uid} of users.rows) {
        await db.query('begin');
        try {
          const target = await db.query('select bookey_ops.scheduled_sync_target($1,$2) as duration',[id,uid]);
          const duration = target.rows[0].duration;
          if (duration) {
            const ok = await synchronizeAccess(provider,uid,duration);
            await db.query('select bookey_ops.scheduled_sync_result($1,$2,$3)',[id,uid,ok]);
            if (ok) summary.synced++;
            else summary.failed++;
          }
          await db.query('commit');
        } catch (error) {
          await db.query('rollback');
          throw error;
        }
      }
    }
    return summary;
  } finally {
    await db.end();
  }
}

if (import.meta.main) {
  try {
    const result = await evaluateSubscriptions(process.env);
    console.log(JSON.stringify(result));
    if (result.failed) process.exitCode = 1;
  } catch {
    console.error('Subscription evaluation failed. Check the job bindings and retry.');
    process.exitCode = 1;
  }
}
