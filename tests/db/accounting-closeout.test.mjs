import assert from 'node:assert/strict';
import test from 'node:test';
import {migrateAndSeed,withTestDatabase} from './fixture.mjs';
import {actors} from './policy-matrix.mjs';
import {billingCall,registeredBillingOwner} from './subscription-fixture.mjs';
import {accountingFixture} from './accounting-fixture.mjs';

test('two owners reconcile December and January independently during grace and after payment or void',async()=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);
 const north=await registeredBillingOwner(f,'North'),south=await registeredBillingOwner(f,'South');
 const {a,b,opening:december,clearA,voidB}=await accountingFixture(f,north.business,south.business,
  business=>billingCall(f,'statement',[business],business===north.business?north:south));
 async function reconcile(owner,issued,expected){
  const statement=await billingCall(f,'statement',[owner.business],owner);
  assert.ok(statement.businessId===owner.business);
  assert.equal(statement.invoices.length,2);
  assert.equal(statement.asOf,'2031-01-03');
  const carried=december[owner===north?0:1];
  let opening=carried,recorded=0;
  for(const [i,original] of issued.entries()){
   const summary=statement.invoices.find(item=>item.id===original.id);
   assert.ok(summary,'owner statement includes its own issued invoice');
   const invoice=await billingCall(f,'invoice',[original.id],owner);
   assert.equal(invoice.periodStart,['2030-12-01','2031-01-01'][i]);
   assert.equal(invoice.periodEnd,['2031-01-01','2031-02-01'][i]);
   assert.deepEqual(invoice.lines,original.lines);
   const charge=invoice.lines.reduce((n,line)=>n+line.quantity*line.unitMinor,0);
   const sum=kind=>invoice.history.filter(item=>item.kind===kind).reduce((n,item)=>n+item.amountMinor,0);
   const payments=sum('payment'),reversed=sum('reversal');
   const voided=invoice.history.some(entry=>entry.kind==='void')?charge:0;
   assert.deepEqual([charge,payments,reversed,voided,invoice.status],expected[i]);
   assert.ok(invoice.history.every(entry=>entry.kind!=='reversal'||invoice.history.some(p=>p.kind==='payment'&&p.id===entry.original)));
   assert.ok(JSON.stringify(invoice.history)===JSON.stringify(summary.history),'statement matches the posted ledger');
   const net=payments-reversed,balance=charge-net-voided;
   for(const row of [invoice,summary])assert.deepEqual([row.totalMinor,row.recordedMinor,row.balanceMinor,row.status],
    [charge,net,balance,invoice.status]);
   // December's face value is already in the observed carry. Only January
   // postings (including payment or void against December) change it.
   if(i===1)opening+=charge;
   for(const entry of invoice.history.filter(item=>item.occurredOn>='2031-01-01')){
    opening+=entry.kind==='void'?-charge:entry.kind==='payment'?-entry.amountMinor:entry.amountMinor;
   }
   recorded+=net;
  }
  assert.equal(statement.balanceMinor,String(opening));
  assert.equal(statement.recordedMinor,String(recorded));
  return opening;
 }
 const northJan=[400000,100000,20000,0,'partial'],southJan=[240000,150000,10000,0,'partial'];
 const southOpen=[[210000,90000,90000,0,'overdue'],southJan];
 assert.equal(await reconcile(north,a,[[350000,350000,50000,0,'overdue'],northJan]),370000);
 assert.equal(await reconcile(south,b,southOpen),310000);
 for(const [owner,foreign] of [[north,b],[south,a]]){
  for(const actor of [owner,{id:actors.staff}]){
   await assert.rejects(billingCall(f,'statement',[foreign[0].businessId],actor),{code:'BK403'});
   for(const invoice of foreign)await assert.rejects(billingCall(f,'invoice',[invoice.id],actor),{code:'BK403'});
  }
 }
 await clearA();
 const northPaid=[[350000,400000,50000,0,'paid'],northJan];
 assert.equal(await reconcile(north,a,northPaid),320000);
 assert.equal(await reconcile(south,b,southOpen),310000);
 await voidB();
 assert.equal(await reconcile(south,b,[[210000,90000,90000,210000,'void'],southJan]),100000);
 assert.equal(await reconcile(north,a,northPaid),320000);
 assert.equal((await f.admin.query('select from bookey_private.payment_entries')).rowCount,0);
}));
