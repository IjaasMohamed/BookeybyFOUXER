import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {migrateAndSeed,withTestDatabase} from '../db/fixture.mjs';
import {withMockAuth} from './mock-auth.mjs';
import {productionServer} from './production-server.mjs';
import {invoicePortal} from './subscription-portal.mjs';

test('monthly subscription HTTP contract with registered businesses and the actual portal role', async t => withTestDatabase(async f => {
  await migrateAndSeed(f.admin); await f.admin.query('grant bookey_portal to ' + f.login);
  await withMockAuth(f.admin, auth => productionServer(f.apiConfig,'',async url => {
    const {call,signIn,register}=invoicePortal(url);
    const admin=(await signIn(auth.email,auth.password)).cookie;
    const first=await register(admin,'Invoice & HTTP'), second=await register(admin,'Other invoice HTTP');
    const staff=(await signIn('staff@example.invalid',auth.password)).cookie;
    const plan=randomUUID(), amount={action:'saveBillingPlan', plan, operation:randomUUID(), expectedRevision:0,
      effectiveMonth:'2028-01', name:'DEMO Monthly', monthlyAmount:'3500.00', dueDays:7, graceDays:3};
    const write=(body,cookie=admin)=>call(body,cookie);
    let id, number;
    await t.test('ordinary LKR and strict server-controlled money, dates, and scope',async()=>{
      assert.deepEqual((await write({action:'billingPlans'})).data,[]);
      for(const delta of [{monthlyAmount:'3500.001'},{monthlyAmount:'-1'},{monthlyAmount:'21474836.48'},
        {monthlyAmount:350000},{currency:'EUR'},{dueDays:-1},{graceDays:366},{effectiveMonth:'2028-13'}]) {
        assert.equal((await write({...amount,...delta})).status,400);
      }
      assert.equal((await call(amount)).status,401); assert.equal((await call(amount,admin,'https://denied.example.invalid')).status,403);
      for(const cookie of [first.cookie,second.cookie,staff]) assert.equal((await write(amount,cookie)).status,403);
      const created=await write(amount); assert.equal(created.status,200); assert.equal(created.data.monthlyMinor,350000);
      assert.deepEqual((await write(amount)).data,created.data);
      assert.equal((await write({...amount,monthlyAmount:'2.00'})).status,409);
      assert.equal((await write({action:'billingDraft',business:first.business,period:'2030-12'})).data.state,'unconfigured');
    });
    await t.test('assignment disclosure, concurrent issuance, statements and immutable totals',async()=>{
      const fields={business:first.business,plan,effectiveOn:'2030-12-15',partialMonth:'full_month'};
      const preview=await write({action:'reviewBillingAssignment',...fields}); assert.equal(preview.status,200);
      assert.equal(preview.data.startingMonthMinor,350000); assert.equal(preview.data.firstMonth,'2030-12-01');
      const later=await write({action:'reviewBillingAssignment',...fields,partialMonth:'next_month'}); assert.equal(later.status,200);
      assert.equal(later.data.firstMonth,'2031-01-01'); assert.equal(later.data.startingMonthMinor,0);
      const assignment={action:'assignBillingPlan',...fields,review:preview.data.review,operation:randomUUID()};
      assert.equal((await write({...assignment,review:later.data.review})).status,409);
      assert.equal((await write(assignment)).status,200); assert.equal((await write(assignment)).status,200);
      const draft=await write({action:'billingDraft',business:first.business,period:'2030-12'});
      assert.equal(draft.status,200); assert.equal(draft.data.totalMinor,350000); assert.equal(draft.data.recordedMinor,0);
      const issue={action:'issueBillingInvoice',business:first.business,period:'2030-12',operation:randomUUID(),review:draft.data.review};
      for(const extra of [{totalMinor:1},{issuer:{name:'Other'}},{taxMinor:100},{issuedOn:'2028-01-01'}]) assert.equal((await write({...issue,...extra})).status,400);
      const outcomes=await Promise.all([write(issue),write({...issue,operation:randomUUID()})]);
      assert.deepEqual(outcomes.map(x=>x.status),[200,200]); assert.deepEqual(outcomes[0].data,outcomes[1].data);
      const invoice=outcomes[0].data; id=invoice.id; number=invoice.number;
      assert.equal(invoice.currency,'LKR'); assert.equal(invoice.status,'unpaid');
      assert.equal(invoice.totalMinor,350000); assert.equal(invoice.recordedMinor,0); assert.equal(invoice.balanceMinor,350000);
      assert.equal((await write({...issue,period:'2031-01'})).status,409); assert.deepEqual((await write(issue)).data,invoice);
      assert.equal((await write({...amount,operation:randomUUID(),expectedRevision:1,monthlyAmount:'4000.00'})).status,200);
      const own=await write({action:'billingInvoice',invoice:id},first.cookie);
      assert.equal(own.status,200); assert.match(own.headers.get('cache-control'),/private.*no-store/); assert.deepEqual(own.data,invoice);
      const statement=await write({action:'billingStatement',business:first.business},first.cookie);
      assert.equal(statement.status,200); assert.equal(statement.data.balanceMinor,'350000'); assert.equal(statement.data.invoices[0].number,number);
      assert.equal((await write({action:'billingDraft',business:first.business,period:'2031-01'})).data.totalMinor,400000);
      assert.equal((await f.admin.query('select from bookey_ops.subscription_invoices where business_id=$1',[first.business])).rowCount,1);
      assert.equal((await f.admin.query('select from bookey_private.payment_entries')).rowCount,0);
      assert.equal((await f.admin.query('select from bookey_private.pay_at_venue_settings')).rowCount,0);
    });
    await t.test('cross-tenant and staff statement/detail denial',async()=>{
      for(const cookie of [second.cookie,staff]) {
        assert.equal((await write({action:'billingInvoice',invoice:id},cookie)).status,403);
        assert.equal((await write({action:'billingStatement',business:first.business},cookie)).status,403);
      }
      const empty=await write({action:'billingStatement',business:second.business},second.cookie);
      assert.equal(empty.status,200); assert.deepEqual(empty.data.invoices,[]); assert.equal(empty.data.balanceMinor,'0');
      assert.equal((await call({action:'billingInvoice',invoice:id})).status,401);
    });
    await t.test('printed HTML is private, escapes registered text and requires the same invoice access after reload',async()=>{
      const route=url+'/business/invoices/'+id+'/print';
      for(const [cookie,status] of [[null,401],[staff,403],[second.cookie,403]]) {
        const denied=await fetch(route,{headers:cookie?{cookie}:{},signal:AbortSignal.timeout(8000)});
        assert.equal(denied.status,status); assert.match(denied.headers.get('cache-control'),/private.*no-store/);
        assert.doesNotMatch(await denied.text(),/DEMO Invoice|3,500|BK-INV-/);
      }
      for(const cookie of [admin,first.cookie]) {
        const printed=await fetch(route,{headers:{cookie},signal:AbortSignal.timeout(8000)});
        assert.equal(printed.status,200); assert.match(printed.headers.get('content-type'),/text\/html/);
        assert.match(printed.headers.get('cache-control'),/private.*no-store/);
        assert.match(printed.headers.get('content-security-policy'),/frame-ancestors 'none'/);
        const html=await printed.text(); assert.ok(html.includes(number)); assert.ok(html.includes('DEMO Invoice &amp; HTTP')); assert.ok(html.includes('3,500.00'));
      }
      assert.equal((await fetch(url+'/business/invoices/invalid/print',{headers:{cookie:admin}})).status,404);
    });
    await t.test('admin-only settlement, strict values, replay, owner history and private paper',async()=>{
      const initial=(await write({action:'billingInvoice',invoice:id})).data;
      const entry={action:'recordSubscription',invoice:id,operation:randomUUID(),amount:'1000.00',
        method:'cash',reference:'DEMO <first>',occurredOn:initial.issueOn,note:'Internal fixture note'};
      for(const change of [{amount:'0'},{amount:'1.005'},{amount:'21474836.48'},{amount:'-1'},{amount:1},
        {method:'card'},{reference:' '},{occurredOn:'2030-02-30'},{operation:null},{actor:randomUUID()},{currency:'USD'}])
        assert.equal((await write({...entry,...change})).status,400);
      for(const occurredOn of ['2001-01-01','2099-01-01']) assert.equal((await write({...entry,occurredOn})).status,422);
      for(const cookie of [admin,first.cookie,second.cookie,staff])
        assert.equal((await write({action:'evaluateSubscription',business:first.business},cookie)).status,403);
      for(const cookie of [first.cookie,second.cookie,staff])assert.equal((await write(entry,cookie)).status,403);
      const firstReceipt=await write(entry);
      assert.equal(firstReceipt.status,200);
      assert.deepEqual((await write(entry)).data,firstReceipt.data);
      assert.equal((await write({...entry,amount:'1.00'})).status,409);
      const final=await write({...entry,amount:'2500',reference:'DEMO last',operation:randomUUID()});
      assert.equal(final.data.status,'paid');
      assert.equal((await write({...entry,amount:'0.01',operation:randomUUID()})).status,409);
      const reverse={...entry,operation:randomUUID(),reference:'DEMO correction',action:'reverseSubscription',
        original:firstReceipt.data.history[0].id,amount:'500'};
      const correction=await write(reverse);
      assert.equal(correction.data.balanceMinor,50000);
      assert.deepEqual((await write(reverse)).data,correction.data);
      assert.equal((await write({...reverse,operation:randomUUID(),amount:'500.01'})).status,409);
      const receipt=(await write({action:'billingInvoice',invoice:id},first.cookie)).data;
      assert.deepEqual(receipt.history,correction.data.history);
      assert.equal(receipt.recordedMinor,300000);assert.equal(receipt.history.length,3);
      assert.ok(!JSON.stringify(receipt).includes(entry.note));
      const html=await (await fetch(url+'/business/invoices/'+id+'/print',{headers:{cookie:first.cookie}})).text();
      assert.match(html,/DEMO &lt;first&gt;/);assert.match(html,/3,000\.00/);assert.match(html,/Reversal/);
      assert.ok(!html.includes(entry.note));
      const cancel={action:'voidSubscription',invoice:id,reference:'DEMO cancelled',occurredOn:entry.occurredOn,operation:randomUUID()};
      assert.equal((await write(cancel)).status,409);
      for(const [index,amount] of [[0,'500'],[1,'2500']])
        assert.equal((await write({...reverse,original:receipt.history[index].id,amount,operation:randomUUID()})).status,200);
      assert.equal((await write(cancel)).data.status,'void');
      assert.equal((await write({...entry,operation:randomUUID()})).status,409);
    });
    await t.test('an earlier effective date cannot replace a later assignment in the same invoice month',async()=>{
      const lower=randomUUID();
      assert.equal((await write({...amount,plan:lower,operation:randomUUID(),name:'DEMO Lower HTTP',monthlyAmount:'1050.00'})).status,200);
      const initial={business:second.business,plan:lower,effectiveOn:'2031-01-15',partialMonth:'full_month'};
      const early=await write({action:'reviewBillingAssignment',...initial}); assert.equal(early.status,200);
      const later={...initial,plan,effectiveOn:'2031-01-20'};
      const chosen=await write({action:'reviewBillingAssignment',...later}); assert.equal(chosen.status,200);
      assert.equal((await write({action:'assignBillingPlan',...later,review:chosen.data.review,operation:randomUUID()})).status,200);
      const refusal=await write({action:'assignBillingPlan',...initial,review:early.data.review,operation:randomUUID()});
      assert.equal(refusal.status,409); assert.match(refusal.data.error,/later effective date/i);
      const jan=await write({action:'billingDraft',business:second.business,period:'2031-01'});
      assert.equal(jan.data.totalMinor,chosen.data.startingMonthMinor); assert.equal(jan.data.totalMinor,400000);
      const defer={...initial,partialMonth:'next_month'};
      const review=await write({action:'reviewBillingAssignment',...defer}); assert.equal(review.status,200);
      assert.equal(review.data.startingMonthMinor,400000); assert.equal(review.data.newPlanStartingMonthMinor,0);
      assert.equal((await write({action:'assignBillingPlan',...defer,review:review.data.review,operation:randomUUID()})).status,200);
      const feb=await write({action:'billingDraft',business:second.business,period:'2031-02'});
      const actual=await write({action:'issueBillingInvoice',business:second.business,period:'2031-02',review:feb.data.review,operation:randomUUID()});
      assert.equal(actual.status,200); assert.equal(actual.data.totalMinor,105000); assert.equal(actual.data.totalMinor,review.data.plan.monthlyMinor);
    });
  },auth.bindings));
}));
