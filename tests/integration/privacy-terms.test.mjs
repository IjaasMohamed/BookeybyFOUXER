import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,expect} from '@playwright/test';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {customerFixture} from './customer-fixture.mjs';
import {invoicePortal} from './subscription-portal.mjs';
import {id} from '../db/policy-matrix.mjs';
import drafts from '../../src/i18n/drafts.json' with {type:'json'};

const changed='Booking terms changed. Refresh terms and review them before confirming.';
const accept='I agree to these booking terms',save='Save this booking to my account on confirmation';
const confirm='Confirm pay-at-venue booking';
const field=(page,name)=>page.getByLabel(name,{exact:true});
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const press=(page,name)=>button(page,name).press('Enter');

for(const [previous,account,interrupted] of [[0,false],[0,true],[1,false],[1,true],[1,true,true]]){
 const label=(account?'Account':'Guest')+' v'+previous+' → v'+(previous+1);
 test(label+(interrupted?' with a lost confirmation response':' during an open non-first slot'),{timeout:75000},()=>customerFixture(async({url,db,auth,mail,mailbox})=>{
  await db.query('insert into bookey_privacy.rehearsal values(true)');
  const {signIn,call}=invoicePortal(url);
  const {cookie}=await signIn(auth.email,auth.password);
  const policy=async request=>{
   const response=await call({action:'privacy',request:{kind:'booking',...request}},cookie);
   assert.equal(response.status,200);
  };
  async function publish(version){
   if(version>1)await policy({cmd:'draft',version:version-1,body:'DEMO revised agreement for this visit.',material:true});
   for(const cmd of ['approved','published'])await policy({cmd,version});
  }
  if(previous)await publish(previous);
  const browser=await chromium.launch({executablePath:chromiumPath()});
  const ctx=await browser.newContext({viewport:{width:account?1440:360,height:900},reducedMotion:'reduce'});
  ctx.setDefaultTimeout(11000);
  const p=await ctx.newPage(),attempts=[];
  const action=account?'confirmSave':'confirm';
  const endpoint=account?'/api/customer':'/api/bookings';
  const isConfirm=r=>r.url().endsWith(endpoint)&&r.postDataJSON()?.action===action;
  p.on('request',r=>{
   if(isConfirm(r))attempts.push(r.postDataJSON().operation??r.headers()['idempotency-key']);
  });
  let stage='identity';
  try{
   const email='rehearsal@example.invalid';
   if(account){
    await p.goto(url+'/account');await press(p,'Create account');
    await field(p,'Email').fill(email);await field(p,'New password (12 or more characters)').fill(randomUUID());
    await press(p,'Create account');await field(p,'Account code').waitFor();
    await field(p,'Account code').fill(mail.get(email).code);await press(p,'Verify email');
    await button(p,'Profile').waitFor();
   }
   stage='hold';
   await p.goto(url+'/reserve?resource='+id(3,1));
   const origin=await p.evaluate(()=>performance.timeOrigin);
   await field(p,'Date').fill('2030-01-07');await press(p,'Find available times');
   await field(p,'Start time (Colombo)').selectOption({label:'10:00'});
   await field(p,'Email').fill(email);await field(p,'Phone (+94)').fill('+94700000001');
   const delivery=p.waitForResponse(r=>r.url().endsWith('/api/guest-code'));
   await press(p,'Send verification code');
   const {proof}=await (await delivery).json();
   await field(p,'Email code').fill(await readFile(join(mailbox,proof),'utf8'));
   const hold=p.waitForResponse(r=>r.url().endsWith('/api/bookings')&&r.request().postDataJSON().action==='hold');
   await press(p,'Verify and hold slot');
   const {booking}=await (await hold).json();
   await button(p,confirm).waitFor();
   if(account)await field(p,save).press('Space');
   if(previous)await field(p,accept).press('Space');
   await expect(button(p,confirm)).toBeEnabled();
   const state=async()=> (await db.query(`select state,lower(span) as starts,(venue_minor+fee_minor)::int as total,
    (select count(*)::int from bookey_private.booking_operations where booking_id=r.id) as ops,
    (select count(*)::int from bookey_customer.claims where booking=r.id) as claims,
    (select version from bookey_privacy.agreements where booking=r.id) as version
    from bookey_private.reservations r where id=$1`,[booking.id])).rows[0];
   const original=await state();
   assert.equal(original.starts.toISOString(),'2030-01-07T04:30:00.000Z');
   assert.equal(original.total,booking.quote.total);
   assert.equal(original.state,'held');assert.equal(original.version,null);
   assert.equal(original.ops+original.claims,0);
   stage='conflict';
   await publish(previous+1);
   const lang=(previous===Number(account))?'si':'ta';
   const tr=key=>drafts[key][lang==='si'?0:1];
   await p.locator('.language-menu').selectOption(lang);
   const send=async status=>{
    const reply=p.waitForResponse(r=>isConfirm(r.request()));
    await press(p,tr(confirm));const response=await reply;
    assert.equal(response.status(),status);return response.json();
   };
   assert.equal((await send(409)).error,'terms_changed');
   await expect(p.locator('.hold-receipt').getByRole('alert')).toHaveText(tr(changed));
   await expect(button(p,tr(confirm))).toBeDisabled();
   await expect(field(p,tr(accept))).toHaveCount(0);
   assert.deepEqual(await state(),original);
   stage='review';
   await press(p,tr('Refresh terms'));
   await expect(p.locator('.hold-receipt')).toContainText(tr('Booking terms')+' · v'+(previous+1));
   await expect(field(p,tr(accept))).not.toBeChecked();
   await expect(button(p,tr(confirm))).toBeDisabled();
   if(account)await expect(field(p,tr(save))).toBeChecked();
   assert.deepEqual(await state(),original);assert.equal(attempts.length,1);
   await field(p,tr(accept)).press('Space');
   await expect(button(p,tr(confirm))).toBeEnabled();assert.equal(attempts.length,1);
   stage='deliberate confirmation';
   if(interrupted){
    // The database commits successfully, but the upstream response is lost.
    await p.route('**/api/customer',async route=>{
     if(!isConfirm(route.request()))return route.continue();
     const committed=await route.fetch();
     assert.equal(committed.status(),200);
     return route.fulfill({status:503,headers:{'cache-control':'private, no-store'},json:{error:'Request unconfirmed.'}});
    });
    await send(503);
    await expect(p.locator('.hold-receipt')).toContainText(tr('Confirmation could not be verified. Check your ticket or retry the same choice.'));
    await expect(field(p,tr(accept))).toBeChecked();
    assert.equal((await state()).claims,1);
    await p.unroute('**/api/customer');
   }
   await send(200);
   await expect(p.locator('.booking-ticket')).toContainText(tr('Booking terms')+' · v'+(previous+1));
   assert.equal(await p.evaluate(()=>performance.timeOrigin),origin);
   assert.ok(attempts.length===(interrupted?3:2)&&attempts[0]&&new Set(attempts).size===1);
   assert.deepEqual(await state(),{...original,state:'confirmed',ops:1,version:previous+1,claims:Number(account)});
   const matching=await db.query(`select from bookey_private.booking_operations o
    where booking_id=$1 and request_key=$2 and ($3::boolean=false or exists(
      select from bookey_customer.claims c join bookey_customer.sessions s using(actor)
      where c.booking=o.booking_id and c.operation=o.request_key and not s.revoked))`,[booking.id,attempts[0],account]);
   assert.equal(matching.rowCount,1);
   assert.equal((await db.query('select from bookey_private.reservations')).rowCount,1);
   console.log(label,lang,interrupted?'lost response retried':'direct','409 → held, zero writes → keyboard refresh + fresh acceptance → 200, unchanged instant and total, one key, claims',Number(account));
  }catch(e){
   console.error(label,stage,e.name,e.stack?.match(/privacy-terms.test.mjs:\d+/)?.[0]);
   throw Error('Synthetic terms recovery failed');
  }finally{await browser.close();}
 }));
}
