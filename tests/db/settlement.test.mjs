import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {migrateAndSeed,withTestDatabase} from './fixture.mjs';
import {hold,holdArgs,installClock} from './booking-helpers.mjs';
import {actors,id} from './policy-matrix.mjs';
import {issuer,registeredBillingOwner,billingCall,billingSql} from './subscription-fixture.mjs';
import {actorTransaction,waitForBlocked} from './owner-fixture.mjs';
import {portalAs,result} from './portal-helpers.mjs';

test('upgrade, serialized subscription ledger and scheduled authority',async t=>withTestDatabase(async f=>{
  await migrateAndSeed(f.admin,{through:'20261211002500'});
  const owner=await registeredBillingOwner(f,'Settlement');
  const bid=owner.business,plan=randomUUID(),month='2030-12-01';
  await billingCall(f,'plan',[plan,0,month,'DEMO',350000,7,3,randomUUID()]);
  const assignment=[bid,plan,month,'full_month'];
  const review=await billingCall(f,'assignmentReview',assignment);
  await billingCall(f,'assign',[...assignment,review.review,randomUUID()]);
  const draft=await billingCall(f,'draft',[bid,month]);
  const issued=await billingCall(f,'issue',[bid,month,draft.review,issuer,randomUUID()]);
  await migrateAndSeed(f.admin,{seedDemo:false});
  const read=()=>billingCall(f,'invoice',[issued.id],owner);
  assert.deepEqual(await read(),{...issued,history:[]});
  const command=(kind,amount,source=null)=>[issued.id,kind,amount,issued.issueOn,kind==='void'?null:'cash','DEMO',null,source,randomUUID()];
  const post=args=>billingCall(f,'settle',args);
  const payment=command('payment',100000);
  const policy=[bid,true,true,'DEMO policy',randomUUID()];
  const evaluate='select * from bookey_ops.evaluate_subscription($1)';
  await t.test('only the platform actor writes and the job never inherits portal operations',async()=>{
    for(const actor of [owner,{id:actors.staff},{id:actors.foreignOwner},{id:actors.customer}]) {
      for(const args of [payment,command('reversal',1,randomUUID()),command('void',0)])
        await assert.rejects(billingCall(f,'settle',args,actor),{code:'BK403'});
      await assert.rejects(billingCall(f,'policy',policy,actor),{code:'BK403'});
      await assert.rejects(billingCall(f,'policyState',[bid],actor),{code:'BK403'});
    }
    for(const role of ['anon','authenticated','bookey_gateway','bookey_portal','bookey_billing_job']){
      const jobs=await f.admin.query(`select proname,has_function_privilege($1,oid,'execute') allowed from pg_proc
        where pronamespace='bookey_ops'::regnamespace and (proname like 'scheduled_%' or proname='evaluate_subscription')`,[role]);
      assert.equal(jobs.rowCount,4);
      assert.ok(jobs.rows.every(row=>row.allowed===(role==='bookey_billing_job')));
      for(const table of ['subscription_entries','subscription_policy','subscription_reminders'])
        assert.equal(await result(f.admin,"select has_table_privilege($1,$2,'select,insert,delete,update') as value",[role,'bookey_ops.'+table]),false);
    }
    await assert.rejects(portalAs(f,actors.admin,db=>db.query(evaluate,[bid])),{code:'42501'});
    await assert.rejects(billingCall(f,'policy',[bid,true,true,' ',randomUUID()]),{code:'BK422'});
    for(const delta of [{2:0},{2:-1},{3:'2000-01-01'},{3:'infinity'},{4:'other value'},{5:' '},{8:null}])
      await assert.rejects(post(Object.assign([...payment],delta)),{code:'BK422'});
    assert.deepEqual((await read()).history,[]);
  });

  // Keep the first writer open until PostgreSQL reports the second session blocked.
  async function ordered(firstSql,firstArgs,secondSql,secondArgs,jobFirst=false,jobSecond=false){
    const first=await actorTransaction(f,actors.admin),second=await actorTransaction(f,actors.admin);
    try {
      if(jobFirst)await first.query('set local role bookey_billing_job');
      if(jobSecond)await second.query('set local role bookey_billing_job');
      const pid=(await second.query('select pg_backend_pid() pid')).rows[0].pid;
      const value=await result(first,firstSql,firstArgs);
      const waiting=result(second,secondSql,secondArgs).then(data=>({data}),error=>({error}));
      await waitForBlocked(f,pid);
      await first.query('commit');
      const outcome=await waiting;
      if(!outcome.error)await second.query('commit');
      return {value,...outcome};
    } finally {await first.end();await second.end();}
  }
  const sql=billingSql.settle;
  await t.test('duplicate retry, concurrent full payment and competing reversal',async()=>{
    const first=await ordered(sql,payment,sql,payment);
    assert.deepEqual(first.value,first.data);
    assert.equal(first.value.status,'partial');
    await assert.rejects(post([...payment.slice(0,5),'changed',...payment.slice(6)]),{code:'BK409'});
    const full=await ordered(sql,command('payment',250000),sql,command('payment',1));
    assert.equal(full.error.message,'subscription_overpayment');
    assert.equal(full.value.status,'paid');
    assert.deepEqual(await post(payment),first.value);
    const original=first.value.history[0].id;
    const reverse=command('reversal',50000,original);
    const reopened=await ordered(sql,reverse,sql,command('reversal',50001,original));
    assert.equal(reopened.error.message,'invalid_reversal');
    assert.equal(reopened.value.balanceMinor,50000);
    assert.deepEqual(await post(reverse),reopened.value);
    const state=await billingCall(f,'statement',[bid],owner);
    assert.deepEqual([state.recordedMinor,state.balanceMinor],['300000','50000']);
    assert.deepEqual(state.invoices[0].history,reopened.value.history);
    const mix=await ordered(sql,command('payment',50000),sql,command('reversal',50000,original));
    assert.equal(mix.value.status,'paid');assert.equal(mix.data.recordedMinor,300000);
    await assert.rejects(post(command('void',0)),{message:'reverse_before_void'});
    await assert.rejects(f.admin.query('delete from bookey_ops.subscription_entries'),{code:'BK409'});
    await assert.rejects(f.admin.query('update bookey_ops.subscription_entries set amount_minor=1'),{code:'BK409'});
  });
  await t.test('evaluation waits for payment, simultaneous jobs deduplicate and manual override wins',async()=>{
    const disabled=await billingCall(f,'policyState',[bid]);
    assert.equal(disabled.autoSuspend,false);
    assert.equal(disabled.enabled,false);
    assert.equal((await f.admin.query('select bookey_ops.scheduled_businesses()')).rowCount,0);
    const saved=await billingCall(f,'policy',policy);
    assert.deepEqual(await billingCall(f,'policy',policy),saved);
    await assert.rejects(billingCall(f,'policy',[bid,true,false,policy[3],policy[4]]),{code:'BK409'});
    await f.admin.query("create or replace function bookey_private.billing_today() returns date language sql stable set search_path='' as $$ select date '2031-02-01' $$");
    const settled=await ordered(sql,command('payment',50000),evaluate,[bid],false,true);
    assert.equal(settled.error,undefined);
    assert.deepEqual((await billingCall(f,'policyState',[bid])).reminders,[]);
    await post(command('reversal',50000,settled.value.history.at(-1).id));
    assert.equal((await read()).status,'overdue');
    const jobs=await ordered(evaluate,[bid],evaluate,[bid],true,true);
    assert.equal(jobs.error,undefined);
    assert.equal((await billingCall(f,'policyState',[bid])).reminders.length,1);
    const reminder=await f.admin.query("select j.channel,j.state,e.relevant=(i.grace_through+1)::timestamp at time zone 'Asia/Colombo' as exact from bookey_mail.events e join bookey_mail.jobs j on j.event=e.seq join bookey_ops.subscription_invoices i on i.id=e.invoice where e.invoice=$1 and e.kind='Invoice grace ended'",[issued.id]);
    assert.equal(reminder.rowCount,4);
    assert.ok(reminder.rows.every(j=>j.exact&&j.state===(j.channel==='inbox'?'available':'disabled')));
    const override=await ordered(evaluate,[bid],"select bookey_ops.lifecycle($1,'active','DEMO reinstatement')",[bid],true);
    assert.equal(override.error,undefined);
    await f.admin.query(evaluate,[bid]);
    const inbox=await portalAs(f,owner.id,c=>result(c,'select bookey_ops.messages($1,false) as value',[{cmd:'inbox',business:bid}]),owner.epoch);
    assert.ok(inbox.items.some(item=>item.kind==='Business active'));
    // Reinstatement disarms automatic suspension. The unpaid balance still qualifies for a reminder.
    assert.ok(inbox.items.some(item=>item.kind==='Invoice grace ended'&&item.invoice===issued.id));
    const current=await billingCall(f,'policyState',[bid]);
    assert.equal(current.status,'active');assert.equal(current.autoSuspend,false);
    assert.equal((await f.admin.query("select from bookey_ops.audit where principal='bookey_billing_job'")).rowCount,1);
    assert.equal(await result(f.admin,'select bookey_ops.scheduled_sync_target($1,$2) value',[bid,owner.id]),null);
    await billingCall(f,'policy',[...policy.slice(0,-1),randomUUID()]);
    assert.equal((await billingCall(f,'policyState',[bid])).autoSuspend,true);
    const manual=await ordered("select bookey_ops.lifecycle($1,'revoked','DEMO revoke')",[bid],evaluate,[bid],false,true);
    assert.equal(manual.error,undefined);
    const revoked=await billingCall(f,'policyState',[bid]);
    assert.equal(revoked.status,'revoked');assert.equal(revoked.autoSuspend,false);
    const revokeAudit=await f.admin.query("select actor,reason from bookey_ops.audit where business_id=$1 and event='manual revoked · automatic suspension off'",[bid]);
    assert.deepEqual(revokeAudit.rows,[{actor:actors.admin,reason:'DEMO revoke'}]);
    await portalAs(f,actors.admin,db=>db.query("select bookey_ops.lifecycle($1,'active','DEMO restore')",[bid]));
    const audit=await f.admin.query("select actor,reason from bookey_ops.audit where event like 'manual %' and business_id=$1",[bid]);
    assert.equal(audit.rowCount,3);assert.ok(audit.rows.every(row=>row.actor===actors.admin && row.reason));
  });
  await t.test('fully reverse before void and serialize void against payment',async()=>{
    const {history}=await read();
    for(const item of history.filter(entry=>entry.kind==='payment')){
      const remaining=item.amountMinor-history.filter(entry=>entry.original===item.id).reduce((sum,entry)=>sum+entry.amountMinor,0);
      if(remaining)await post(command('reversal',remaining,item.id));
    }
    assert.equal((await read()).recordedMinor,0);
    const cancel=command('void',0);
    const closed=await ordered(sql,cancel,sql,command('payment',100));
    assert.equal(closed.error.message,'invoice_void');
    assert.deepEqual(await post(cancel),closed.value);
    const final=await read();
    assert.deepEqual([final.status,final.recordedMinor,final.balanceMinor],['void',0,0]);
    assert.deepEqual(final.lines,issued.lines);assert.equal(final.number,issued.number);
    assert.equal((await billingCall(f,'statement',[bid],owner)).balanceMinor,'0');
  });
}));

test('a booking waiting behind suspension cannot enter the closed business',()=>withTestDatabase(async f=>{
  await migrateAndSeed(f.admin);
  await installClock(f.admin);
  const lifecycle=await actorTransaction(f,actors.admin);
  const booking=await f.connect();
  try {
    await lifecycle.query("select bookey_ops.lifecycle($1,'suspended','DEMO grace ended')",[id(1,1)]);
    const pid=(await booking.query('select pg_backend_pid() pid')).rows[0].pid;
    const pending=hold(booking,holdArgs()).then(()=>null,error=>error.code);
    await waitForBlocked(f,pid);
    await lifecycle.query('commit');
    assert.equal(await pending,'BK404');
  } finally {await lifecycle.end();await booking.end();}
}));
