import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {migrateAndSeed, withTestDatabase} from './fixture.mjs';
import {actors,id} from './policy-matrix.mjs';
import {hold,holdArgs,installClock,manage} from './booking-helpers.mjs';
import {portalAs,result} from './portal-helpers.mjs';
import {actorTransaction,waitForBlocked} from './owner-fixture.mjs';
import {issuer,billingSql,billingCall,registeredBillingOwner} from './subscription-fixture.mjs';

test('subscription terms, immutable issue, scoped statements and an unchanged booking ledger', async t => withTestDatabase(async f => {
  await migrateAndSeed(f.admin, {through: '20261211002400'});
  await installClock(f.admin);
  const reservationArgs = holdArgs(), reservation = await hold(f.admin, reservationArgs);
  await manage(f.admin, reservation, reservationArgs, 'confirm');
  await portalAs(f, actors.owner, db => result(db,'select bookey_ops.record_payment($1,$2,$3,$4,$5,$6,$7) as value',
    [id(2,1), reservation.id, randomUUID(), 'collection', 10000, 'cash', 'DEMO prior venue receipt']));
  const bookingHistory = async () => (await f.admin.query('select to_jsonb(r) as booking,to_jsonb(p) as payment from bookey_private.reservations r join bookey_private.payment_entries p on p.booking_id=r.id where r.id=$1',[reservation.id])).rows;
  const before = await bookingHistory();
  assert.equal(before.length, 1);
  assert.deepEqual(await migrateAndSeed(f.admin, {seedDemo: false, through:'20261211002500'}), ['20261211002500_subscription_invoices.sql']);
  await migrateAndSeed(f.admin, {seedDemo: false});
  assert.deepEqual(await bookingHistory(), before);
  assert.deepEqual(await billingCall(f,'catalog'), []);
  const a=await registeredBillingOwner(f,'Invoice Court'), b=await registeredBillingOwner(f,'Second Court');
  const plan=randomUUID(), createKey=randomUUID(), feb='2028-02-01', dec='2030-12-01';
  const firstPlan=[plan,0,'2028-01-01','DEMO Monthly',350000,7,3,createKey];
  const savePlan=(values, actor)=>billingCall(f,'plan',values,actor);
  let issued;
  await t.test('price precision, dates, empty state, and append-only plan versions', async () => {
    const empty=await billingCall(f,'statement',[a.business],a);
    assert.deepEqual(empty.invoices,[]); assert.equal(empty.balanceMinor,'0'); assert.deepEqual(empty.assignments,[]);
    assert.equal((await billingCall(f,'draft',[a.business,feb])).state,'unconfigured');
    for (const [index,value] of [[4,-1],[4,null],[4,'3.505'],[4,'2147483648'],[5,-1],[5,366],[6,366],[2,'2028-01-03'],[3,'  ']]) {
      const invalid=[...firstPlan]; invalid[index]=value; invalid[7]=randomUUID();
      await assert.rejects(savePlan(invalid), error => ['BK422','22P02','22003'].includes(error.code));
    }
    const created=await savePlan(firstPlan);
    assert.equal(created.monthlyMinor,350000); assert.equal(created.revision,1);
    assert.deepEqual(await savePlan(firstPlan),created);
    await assert.rejects(savePlan([...firstPlan.slice(0,4),350001,...firstPlan.slice(5)]),{code:'BK409',message:'billing_operation_conflict'});
    await assert.rejects(savePlan([...firstPlan.slice(0,7),randomUUID()]),{code:'BK409',message:'billing_terms_changed'});
  });
  await t.test('partial-month disclosure, exact recovery, leap day and Colombo year boundary', async () => {
    const full=[a.business,plan,'2028-02-15','full_month'], next=[a.business,plan,'2028-02-15','next_month'];
    const fullReview=await billingCall(f,'assignmentReview',full), nextReview=await billingCall(f,'assignmentReview',next);
    assert.equal(fullReview.firstMonth,feb); assert.equal(fullReview.startingMonthMinor,350000);
    assert.equal(nextReview.firstMonth,'2028-03-01'); assert.equal(nextReview.newPlanStartingMonthMinor,0); assert.equal(nextReview.startingMonthMinor,0);
    await assert.rejects(billingCall(f,'assign',[...full,nextReview.review,randomUUID()]),{code:'BK409',message:'billing_terms_changed'});
    const op=randomUUID(), saved=await billingCall(f,'assign',[...full,fullReview.review,op]);
    assert.deepEqual(await billingCall(f,'assign',[...full,fullReview.review,op]),saved);
    await assert.rejects(billingCall(f,'assign',[...next,nextReview.review,op]),{code:'BK409',message:'billing_operation_conflict'});
    const leap=await billingCall(f,'draft',[a.business,feb]);
    assert.equal(leap.periodStartAt,'2028-01-31T18:30:00Z'); assert.equal(leap.periodEndAt,'2028-02-29T18:30:00Z'); assert.equal(leap.periodEnd,'2028-03-01');
    const year=await billingCall(f,'draft',[a.business,dec]);
    assert.equal(year.periodStartAt,'2030-11-30T18:30:00Z'); assert.equal(year.periodEndAt,'2030-12-31T18:30:00Z');
    assert.deepEqual(year.lines,[{description:'DEMO Monthly',quantity:1,unitMinor:350000,amountMinor:350000}]);
    assert.equal(year.currency,'LKR'); assert.equal(year.recordedMinor,0); assert.equal(year.balanceMinor,350000);
    const timed=await result(f.admin,'select bookey_private.billing_draft_data($1,$2,$3) as value',[a.business,dec,'2030-12-29']);
    assert.equal(timed.dueOn,'2031-01-05'); assert.equal(timed.graceThrough,'2031-01-08');
    assert.equal((await billingCall(f,'draft',[b.business,dec])).state,'unconfigured');
    const continuing=await billingCall(f,'assignmentReview',[a.business,plan,'2029-04-09','next_month']);
    assert.equal(continuing.newPlanStartingMonthMinor,0); assert.equal(continuing.startingMonthMinor,350000);
  });
  await t.test('changed draft rejects, concurrent requests produce one immutable LKR 3,500 issue', async () => {
    const stale=await billingCall(f,'draft',[a.business,dec]);
    await savePlan([plan,1,dec,'DEMO Future',345000,5,2,randomUUID()]);
    await assert.rejects(billingCall(f,'issue',[a.business,dec,stale.review,issuer,randomUUID()]),{code:'BK409',message:'billing_draft_changed'});
    await savePlan([plan,2,dec,'DEMO Monthly Invoice',350000,7,3,randomUUID()]);
    const draft=await billingCall(f,'draft',[a.business,dec]);
    await assert.rejects(billingCall(f,'issue',[a.business,dec,draft.review,{...issuer,name:'Different fixture issuer'},randomUUID()]),{code:'BK422',message:'unapproved_invoice_identity'});
    await assert.rejects(billingCall(f,'issue',[a.business,dec,draft.review,{...issuer,tax:'not supplied'},randomUUID()]),{code:'BK422',message:'unapproved_invoice_identity'});
    const first=await actorTransaction(f,actors.admin),second=await actorTransaction(f,actors.admin);
    const key=randomUUID(), otherKey=randomUUID();
    try {
      issued=await result(first,billingSql.issue,[a.business,dec,draft.review,issuer,key]);
      const pid=(await second.query('select pg_backend_pid() as pid')).rows[0].pid;
      const pending=result(second,billingSql.issue,[a.business,dec,draft.review,issuer,otherKey]).then(value=>({value}),error=>({error}));
      await waitForBlocked(f,pid); await first.query('commit');
      const outcome=await pending; assert.equal(outcome.error,undefined); await second.query('commit');
      assert.deepEqual(outcome.value,issued);
    } finally {
      await first.query('rollback').catch(()=>{}); await second.query('rollback').catch(()=>{}); await first.end(); await second.end();
    }
    assert.match(issued.number,/^BK-INV-\d+$/); assert.equal(issued.totalMinor,350000); assert.equal(issued.recordedMinor,0); assert.equal(issued.balanceMinor,350000);
    assert.equal(issued.status,'unpaid'); assert.deepEqual(issued.issuer,issuer);
    assert.deepEqual(await billingCall(f,'issue',[a.business,dec,draft.review,issuer,key]),issued);
    await assert.rejects(billingCall(f,'issue',[a.business,'2031-01-01',draft.review,issuer,key]),{code:'BK409',message:'billing_operation_conflict'});
    assert.equal((await f.admin.query('select from bookey_ops.subscription_invoices where business_id=$1 and period_start=$2',[a.business,dec])).rowCount,1);
    assert.equal((await f.admin.query("select from bookey_ops.audit where business_id=$1 and event='subscription_invoice_issued'",[a.business])).rowCount,1);
    const later=[plan,3,dec,'DEMO New monthly price',360000,1,0,randomUUID()];
    await savePlan(later);
    await f.admin.query("update public.businesses set name='DEMO Updated source name' where id=$1",[a.business]);
    await f.admin.query("update bookey_ops.accounts set contact='DEMO Updated contact' where business_id=$1",[a.business]);
    assert.deepEqual(await billingCall(f,'invoice',[issued.id],a),issued);
    assert.deepEqual(await billingCall(f,'draft',[a.business,dec]),issued);
    const next=await billingCall(f,'draft',[a.business,'2031-01-01']);
    assert.equal(next.totalMinor,360000); assert.equal(next.terms.plan.revision,4); assert.equal(next.customer.contact,'DEMO Updated contact');
    const statement=await billingCall(f,'statement',[a.business],a);
    assert.equal(statement.balanceMinor,'350000'); assert.equal(statement.recordedMinor,'0'); assert.equal(statement.invoices[0].number,issued.number);
    await assert.rejects(f.admin.query('update bookey_ops.subscription_invoices set total_minor=0 where id=$1',[issued.id]),{code:'BK409'});
    await assert.rejects(f.admin.query('delete from bookey_ops.subscription_invoices where id=$1',[issued.id]),{code:'BK409'});
    assert.deepEqual(await bookingHistory(),before);
  });
  await t.test('a zero invoice stays at zero and due-day equality is not overdue', async () => {
    const free=randomUUID(); await savePlan([free,0,'2028-01-01','DEMO zero plan',0,0,0,randomUUID()]);
    const args=[b.business,free,'2028-02-15','next_month'],review=await billingCall(f,'assignmentReview',args);
    await billingCall(f,'assign',[...args,review.review,randomUUID()]);
    assert.equal((await billingCall(f,'draft',[b.business,feb])).state,'unconfigured');
    const draft=await billingCall(f,'draft',[b.business,'2028-03-01']);
    const zero=await billingCall(f,'issue',[b.business,'2028-03-01',draft.review,issuer,randomUUID()]);
    assert.equal(zero.totalMinor,0); assert.equal(zero.balanceMinor,0); assert.equal(zero.recordedMinor,0); assert.equal(zero.status,'zero_balance');
    assert.equal(zero.issueOn,zero.dueOn); assert.equal(zero.dueOn,zero.graceThrough); assert.notEqual(zero.number,issued.number);
    const states=await f.admin.query("select bookey_private.billing_status(0,'2030-01-02','2030-01-03') as zero,bookey_private.billing_status(1,'2030-01-02','2030-01-02') as due,bookey_private.billing_status(1,'2030-01-02','2030-01-03') as overdue");
    assert.deepEqual(states.rows[0],{zero:'zero_balance',due:'unpaid',overdue:'overdue'});
  });
  await t.test('a superseded full or deferred assignment is rejected and the winning preview equals the draft and issue', async () => {
    const tenant=await registeredBillingOwner(f,'Assignment order');
    const higher=randomUUID(),lower=randomUUID(),january='2031-01-01',february='2031-02-01';
    await savePlan([higher,0,'2030-01-01','DEMO Higher',480000,7,3,randomUUID()]);
    await savePlan([lower,0,'2030-01-01','DEMO Lower',220000,7,3,randomUUID()]);
    const earlier=[tenant.business,lower,'2031-01-15','full_month'];
    const decemberDeferred=[tenant.business,lower,'2030-12-15','next_month'];
    const earlyReview=await billingCall(f,'assignmentReview',earlier);
    const later=[tenant.business,higher,'2031-01-20','full_month'];
    const winning=await billingCall(f,'assignmentReview',later);
    await billingCall(f,'assign',[...later,winning.review,randomUUID()]);
    const refused={code:'BK409',message:'subscription_assignment_superseded'};
    await assert.rejects(billingCall(f,'assignmentReview',earlier),refused);
    await assert.rejects(billingCall(f,'assign',[...earlier,earlyReview.review,randomUUID()]),refused);
    await assert.rejects(billingCall(f,'assignmentReview',decemberDeferred),refused);
    const startDraft=await billingCall(f,'draft',[tenant.business,january]);
    const startIssue=await billingCall(f,'issue',[tenant.business,january,startDraft.review,issuer,randomUUID()]);
    assert.equal(winning.startingMonthMinor,480000); assert.equal(startDraft.totalMinor,winning.startingMonthMinor);
    assert.equal(startIssue.totalMinor,startDraft.totalMinor);
    const next=[tenant.business,lower,'2031-01-15','next_month'];
    const deferred=await billingCall(f,'assignmentReview',next);
    assert.equal(deferred.firstMonth,february); assert.equal(deferred.newPlanStartingMonthMinor,0);
    assert.equal(deferred.startingMonthMinor,startIssue.totalMinor);
    await billingCall(f,'assign',[...next,deferred.review,randomUUID()]);
    const billed=await billingCall(f,'draft',[tenant.business,february]);
    const issuedNext=await billingCall(f,'issue',[tenant.business,february,billed.review,issuer,randomUUID()]);
    assert.equal(billed.totalMinor,220000); assert.equal(billed.totalMinor,deferred.plan.monthlyMinor);
    assert.equal(issuedNext.totalMinor,billed.totalMinor); assert.deepEqual(await billingCall(f,'invoice',[startIssue.id],tenant),startIssue);
  });
  await t.test('statement resolves this Colombo month using the same plan as the monthly draft',async()=>{
    const tenant=await registeredBillingOwner(f,'Current plan fixture');
    const today=(await f.admin.query('select bookey_private.billing_today()::text as day')).rows[0].day;
    const month=today.slice(0,7)+'-01', pid=randomUUID();
    await savePlan([pid,0,month,'DEMO Current',12345,2,1,randomUUID()]);
    const args=[tenant.business,pid,today,'full_month']; const preview=await billingCall(f,'assignmentReview',args);
    await billingCall(f,'assign',[...args,preview.review,randomUUID()]);
    const statement=await billingCall(f,'statement',[tenant.business],tenant),draft=await billingCall(f,'draft',[tenant.business,month]);
    assert.equal(statement.periodPlan.plan.id,draft.terms.plan.id); assert.equal(statement.periodPlan.plan.monthlyMinor,draft.totalMinor);
  });
  await t.test('both owners, assigned and restricted venue staff, anonymous and the platform role', async () => {
    const venue=await portalAs(f,a.id,db=>result(db,'select bookey_ops.setup($1,$2,$3,$4,$5) as value',
      ['venue',a.business,null,null,{name:'DEMO Invoice venue',slug:'demo-invoice-venue',city:'Kandy',kind:'gaming',rules:'Synthetic invoice access fixture',approval:false,published:false,slot:30,min:1,max:4,buffer:0}]),a.epoch);
    for(const [user,canSchedule] of [[actors.staff,true],[actors.foreignStaff,false]]) {
      await f.admin.query("insert into public.business_members(business_id,user_id,role,is_demo) values($1,$2,'staff',true)",[a.business,user]);
      await f.admin.query('insert into public.staff_venues(business_id,user_id,venue_id,can_schedule) values($1,$2,$3,$4)',[a.business,user,venue,canSchedule]);
    }
    for(const user of [a,b,{id:actors.staff},{id:actors.foreignStaff},{id:actors.customer}]) {
      await assert.rejects(billingCall(f,'catalog',[],user),{code:'BK403'});
      await assert.rejects(savePlan([randomUUID(),0,dec,'Forbidden',1,1,1,randomUUID()],user),{code:'BK403'});
      await assert.rejects(billingCall(f,'assign',[a.business,plan,dec,'full_month','x',randomUUID()],user),{code:'BK403'});
      await assert.rejects(billingCall(f,'draft',[a.business,dec],user),{code:'BK403'});
      await assert.rejects(billingCall(f,'issue',[a.business,dec,'x',issuer,randomUUID()],user),{code:'BK403'});
    }
    for(const user of [b,{id:actors.staff},{id:actors.foreignStaff},{id:actors.customer},{id:a.id,epoch:randomUUID()}]) {
      await assert.rejects(billingCall(f,'invoice',[issued.id],user),{code:'BK403'});
      await assert.rejects(billingCall(f,'statement',[a.business],user),{code:'BK403'});
    }
    await assert.rejects(billingCall(f,'statement',[b.business],a),{code:'BK403'});
    assert.deepEqual(await billingCall(f,'invoice',[issued.id]),issued);
    await f.as('guest',db=>assert.rejects(db.query(billingSql.invoice,[issued.id]),{code:'42501'}));
    for(const role of ['bookey_portal','bookey_gateway','bookey_writer','anon','authenticated']) {
      const permissions=await f.admin.query("select has_table_privilege($1,'bookey_ops.subscription_invoices','insert') as direct,has_function_privilege($1,'bookey_private.billing_draft_data(uuid,date,date)','execute') as trusted",[role]);
      assert.deepEqual(permissions.rows[0],{direct:false,trusted:false});
    }
  });
}));

test('concurrent plan edits and invoice issue preserve the reviewed monthly amount in either lock order', async t => withTestDatabase(async f => {
  await migrateAndSeed(f.admin);
  const tenant=await registeredBillingOwner(f,'Billing lock order'), plan=randomUUID();
  await billingCall(f,'plan',[plan,0,'2028-01-01','DEMO Original',350000,7,3,randomUUID()]);
  const assign=[tenant.business,plan,'2028-01-01','full_month'],review=await billingCall(f,'assignmentReview',assign);
  await billingCall(f,'assign',[...assign,review.review,randomUUID()]);
  let revision=1, amount=350000;
  for(const winner of ['edit','issue']) await t.test(winner+' commits first',async()=>{
    const period=winner==='edit'?'2030-12-01':'2031-01-01', nextAmount=amount+10000;
    const draft=await billingCall(f,'draft',[tenant.business,period]);
    const editor=await actorTransaction(f,actors.admin),issuerTx=await actorTransaction(f,actors.admin);
    const edit=()=>result(editor,billingSql.plan,[plan,revision,'2028-01-01','DEMO Revised',nextAmount,7,3,randomUUID()]);
    const issue=()=>result(issuerTx,billingSql.issue,[tenant.business,period,draft.review,issuer,randomUUID()]);
    try {
      const first=winner==='edit'?editor:issuerTx,second=winner==='edit'?issuerTx:editor;
      const performed=winner==='edit'?await edit():await issue();
      const pid=(await second.query('select pg_backend_pid() as pid')).rows[0].pid;
      const awaiting=(winner==='edit'?issue():edit()).then(value=>({value}),error=>({error}));
      await waitForBlocked(f,pid);await first.query('commit');const outcome=await awaiting;
      if(winner==='edit') {
        assert.equal(outcome.error?.code,'BK409');assert.equal(outcome.error?.message,'billing_draft_changed');await second.query('rollback');
        const fresh=await billingCall(f,'draft',[tenant.business,period]);
        assert.equal(fresh.state,'draft');assert.equal(fresh.totalMinor,nextAmount);
      } else {
        assert.equal(outcome.error,undefined);await second.query('commit');
        assert.equal(performed.totalMinor,amount);assert.deepEqual(await billingCall(f,'invoice',[performed.id],tenant),performed);
        assert.equal((await billingCall(f,'draft',[tenant.business,'2031-02-01'])).totalMinor,nextAmount);
      }
      revision++;amount=nextAmount;
    } finally {
      await editor.query('rollback').catch(()=>{});await issuerTx.query('rollback').catch(()=>{});await editor.end();await issuerTx.end();
    }
  });
}));
