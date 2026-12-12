import assert from 'node:assert/strict';
import test from 'node:test';
import {withTestDatabase,migrateAndSeed} from './fixture.mjs';
import {actors} from './policy-matrix.mjs';

test('portal private tables require the scoped application functions',async t=>withTestDatabase(async f=>{
  await migrateAndSeed(f.admin);
  const columns={control_events:'body',platform_roles:'authority',platform_events:'reason',platform_views:'operation',staff_accounts:'phase',staff_requests:'command',accounts:'city',audit:'reason',auth_sync:'phase',disputes:'reason',desk_requests:'payload',arrivals:'recorded_at',venue_fee_changes:'fee_minor',
    subscription_plans:'created_by',subscription_plan_versions:'monthly_minor',subscription_assignments:'first_month',
    subscription_invoices:'total_minor',subscription_requests:'command',subscription_entries:'reference',
    subscription_policy:'enabled',subscription_reminders:'phase'};
  const catalog=await f.admin.query("select relname,relrowsecurity from pg_class where relnamespace='bookey_ops'::regnamespace and relkind='r'");
  assert.deepEqual(catalog.rows.map(row=>row.relname).sort(),Object.keys(columns).sort());
  assert.ok(catalog.rows.every(row=>row.relrowsecurity));
  for(const [role,uid] of Object.entries(actors)){
    for(const [table,column] of Object.entries(columns)){
      const target='bookey_ops.'+table;
      const statements={SELECT:'select '+column+' from '+target, INSERT:'insert into '+target+' default values',
        UPDATE:'update '+target+' set '+column+'='+column,DELETE:'delete from '+target};
      for(const [op,sql] of Object.entries(statements))await t.test(role+' '+op+' '+table,()=>
        f.as(uid,db=>assert.rejects(db.query(sql),{code:'42501'})));
    }
  }
}));
