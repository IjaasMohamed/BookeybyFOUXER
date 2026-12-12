import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {billingCall,issuer} from './subscription-fixture.mjs';

export async function accountingFixture(f,first,second,readOwner){
 const admin=(method,...args)=>billingCall(f,method,args);
 function account(business,label){
  const plan=randomUUID();
  async function configure(month,revision,price,dueDays){
   await admin('plan',plan,revision,month,'DEMO '+label,price,dueDays,3,randomUUID());
   if(!revision){
    const assignment=[business,plan,month,'full_month'];
    const review=await admin('assignmentReview',...assignment);
    await admin('assign',...assignment,review.review,randomUUID());
   }
  }
  async function issue(month){
   const draft=await admin('draft',business,month);
   return admin('issue',business,month,draft.review,issuer,randomUUID());
  }
  return {configure,issue};
 }
 // In this disposable database only, supply the issue timestamp from the
 // same Colombo clock used by the existing draft and settlement functions.
 await f.admin.query(`create table bookey_test_meta.as_of(day date);
  insert into bookey_test_meta.as_of values('2030-12-01');
  create or replace function bookey_private.billing_today() returns date language sql stable set search_path=''
  as $$ select day from bookey_test_meta.as_of $$;
  alter table bookey_ops.subscription_entries alter column recorded_at set default
    ((bookey_private.billing_today()+time '12:00') at time zone 'Asia/Colombo')`);
 const {rows:[{definition}]}=await f.admin.query(`select pg_get_functiondef(
  'bookey_ops.issue_subscription_invoice(uuid,date,text,jsonb,uuid)'::regprocedure) as definition`);
 const stamp='stamp := clock_timestamp();';
 assert.equal(definition.split(stamp).length,2);
 await f.admin.query(definition.replace(stamp,
  "stamp := (bookey_private.billing_today()+time '10:00') at time zone 'Asia/Colombo';"));
 const day=date=>f.admin.query('update bookey_test_meta.as_of set day=$1',[date]);
 const north=account(first,'North'),south=account(second,'South');
 const entry=(invoice,kind,amount,occurred,source=null)=>admin('settle',invoice.id,kind,amount,occurred,
  kind==='void'?null:'cash','DEMO '+kind,null,source,randomUUID());
 async function payment(invoice,amount,occurred,reversed=0){
  const paid=await entry(invoice,'payment',amount,occurred);
  if(reversed)await entry(invoice,'reversal',reversed,occurred,paid.history.at(-1).id);
 }
 // Assign on the first, then issue late in December. The closing checkpoint
 // must happen before creating either January plan revision or invoice.
 await north.configure('2030-12-01',0,350000,7);
 await south.configure('2030-12-01',0,210000,7);
 await day('2030-12-26');
 const a=[await north.issue('2030-12-01')],b=[await south.issue('2030-12-01')];
 await day('2030-12-31');
 await payment(a[0],100000,'2030-12-27');
 await payment(a[0],250000,'2030-12-30',50000);
 await payment(b[0],90000,'2030-12-29',90000);
 async function closing(business,invoice,expected){
  const statement=await readOwner(business);
  assert.equal(statement.asOf,'2030-12-31');
  assert.equal(statement.invoices.length,1);
  const [line]=statement.invoices;
  assert.ok(line.id===invoice.id && invoice.businessId===business);
  assert.equal(invoice.issueOn,'2030-12-26');
  assert.equal(invoice.dueOn,'2031-01-02');
  assert.equal(invoice.graceThrough,'2031-01-05');
  assert.ok(line.history.every(item=>item.occurredOn>=invoice.issueOn && item.occurredOn<=statement.asOf));
  assert.equal(line.balanceMinor,expected);
  assert.equal(statement.balanceMinor,String(expected));
  return line.balanceMinor;
 }
 const opening=[await closing(first,a[0],50000),await closing(second,b[0],210000)];
 const snapshot=await f.admin.query(`select count(*)::int as entries from bookey_ops.subscription_entries
  where (recorded_at at time zone 'Asia/Colombo')::date='2030-12-31'`);
 assert.equal(snapshot.rows[0].entries,5);
 await day('2031-01-01');
 await north.configure('2031-01-01',1,400000,14);
 await south.configure('2031-01-01',1,240000,14);
 a.push(await north.issue('2031-01-01'));
 b.push(await south.issue('2031-01-01'));
 for(const invoice of [a[1],b[1]]){
  assert.equal(invoice.issueOn,'2031-01-01');
  assert.equal(invoice.dueOn,'2031-01-15');
 }
 await day('2031-01-02');
 await payment(a[1],100000,'2031-01-02',20000);
 await payment(b[1],150000,'2031-01-02',10000);
 await day('2031-01-03');
 return {a,b,opening,clearA:()=>payment(a[0],50000,'2031-01-03'),voidB:()=>entry(b[0],'void',0,'2031-01-03')};
}
