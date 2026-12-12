import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {billingCall,issuer} from './subscription-fixture.mjs';

export async function accountingFixture(f,first,second){
 const admin=(method,...args)=>billingCall(f,method,args);
 async function issuePair(business,label,december,january){
  const plan=randomUUID();
  const issue=async(month,revision,price,dueDays)=>{
   await admin('plan',plan,revision,month,'DEMO '+label,price,dueDays,3,randomUUID());
   if(!revision){
    const assignment=[business,plan,month,'full_month'];
    const review=await admin('assignmentReview',...assignment);
    await admin('assign',...assignment,review.review,randomUUID());
   }
   const draft=await admin('draft',business,month);
   return admin('issue',business,month,draft.review,issuer,randomUUID());
  };
  return [await issue('2030-12-01',0,december,7),await issue('2031-01-01',1,january,14)];
 }
 const a=await issuePair(first,'North',350000,400000);
 const b=await issuePair(second,'South',210000,240000);
 const entry=(invoice,kind,amount,source=null)=>admin('settle',invoice.id,kind,amount,invoice.issueOn,
  kind==='void'?null:'cash','DEMO '+kind,null,source,randomUUID());
 async function payment(invoice,amount,reversed=0){
  const paid=await entry(invoice,'payment',amount);
  if(reversed)await entry(invoice,'reversal',reversed,paid.history.at(-1).id);
 }
 await payment(a[0],100000);
 await payment(a[0],250000,50000);
 await payment(a[1],100000,20000);
 await payment(b[0],90000,90000);
 await payment(b[1],150000,10000);
 await f.admin.query(`create table bookey_test_meta.as_of(day date);
  insert into bookey_test_meta.as_of values(null);
  create or replace function bookey_private.billing_today() returns date language sql stable set search_path=''
  as $$ select day from bookey_test_meta.as_of $$`);
 async function grace(){
  await f.admin.query(`update bookey_test_meta.as_of set day=(select max(due_on)+1
    from bookey_ops.subscription_invoices where period_start='2030-12-01')`);
  const rows=await f.admin.query(`select period_start::text period,day>due_on late,day<=grace_through within_grace
    from bookey_ops.subscription_invoices cross join bookey_test_meta.as_of`);
  assert.equal(rows.rowCount,4);
  for(const row of rows.rows){
   assert.equal(row.late,row.period==='2030-12-01');
   assert.ok(row.within_grace);
  }
 }
 await grace();
 return {a,b,clearA:()=>payment(a[0],50000),voidB:()=>entry(b[0],'void',0)};
}
