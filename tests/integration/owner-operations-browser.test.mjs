import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,mkdir,rm,writeFile,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {withTestDatabase,migrateAndSeed} from '../db/fixture.mjs';
import {installClock} from '../db/booking-helpers.mjs';
import {ownerFixture,ownerVenue,ownerResource,secondResource,ownerCall} from '../db/owner-fixture.mjs';
import {actors,id} from '../db/policy-matrix.mjs';
import {withMockAuth} from './mock-auth.mjs';
import {productionServer} from './production-server.mjs';

for(const theme of ['dark','light'])for(const [layout,width,height] of [['mobile',360,800],['desktop',1440,1000]])
test('WO05A '+layout+' '+theme+' owner creation, closure and recovery',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);await ownerFixture(f);
 await f.admin.query('grant bookey_portal,bookey_gateway to '+f.login);
 const mailbox=await mkdtemp(join(tmpdir(),'bookey-mail-'));t.after(()=>rm(mailbox,{recursive:true,force:true}));
 await withMockAuth(f.admin,auth=>productionServer(f.apiConfig,'',async url=>{
  const browser=await chromium.launch({executablePath:chromiumPath()});
  try{
   const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});
   const page=await context.newPage();page.setDefaultTimeout(12000);
   await page.clock.setSystemTime(new Date('2030-01-07T02:00:00Z'));
   const errors=[];page.on('pageerror',error=>errors.push(error.name));
   const button=name=>page.getByRole('button',{name,exact:true});
   async function audit(name,subject,screen=page,region=name){
    const result=await new AxeBuilder({page:screen}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(result.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[]);
    assert.ok(await screen.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.BOOKEY_OWNER_CAPTURE){
     const dir=process.env.BOOKEY_OWNER_CAPTURE;await mkdir(dir,{recursive:true});
     const namePrefix=layout+'-'+theme+'-'+name;
     await subject.screenshot({path:join(dir,namePrefix+'.jpg'),quality:45,
      mask:[screen.locator('[data-sensitive],input[type=email],input[type=tel],input[type=password],.audit-actor,a[href^="tel:"],a[href^="mailto:"],a[href^="https://wa.me/"]')]});
     await writeFile(join(dir,namePrefix+'.json'),JSON.stringify({viewport:{width,height},theme,region,
      fixture:'DEMO owner venue; supplied synthetic contacts masked; fabricated 2030 bookings and offline amounts'}));
    }
   }
   const stored=()=>page.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('bookey-owner-operation-')).map(k=>({storage:k,...JSON.parse(sessionStorage.getItem(k))})));
   await page.goto(url+'/business/login');await page.getByLabel('Email',{exact:true}).fill('tenant@example.invalid');
   await page.getByLabel('Password',{exact:true}).fill(auth.password);await button('Sign in').click();
   await expect(page.getByRole('heading',{name:'Booking calendar'})).toBeVisible();
   await page.getByRole('combobox',{name:'Selected venue'}).selectOption(ownerVenue);
   await page.getByLabel('Light theme').setChecked(theme==='light');
   await button('Today').click();await expect(page.getByLabel('Calendar date')).toHaveValue('2030-01-07');
   await expect(page.locator('.calendar-figures')).toBeVisible();
   assert.ok(await page.locator('.calendar-primary-actions').evaluate(el=>!!(el.compareDocumentPosition(document.querySelector('.calendar-figures'))&Node.DOCUMENT_POSITION_FOLLOWING)));
   await button('Add booking').focus();await page.keyboard.press('Enter');
   let form=page.getByRole('dialog',{name:'Add booking',exact:true});await expect(form).toBeVisible();
   await page.keyboard.press('Escape');await expect(button('Add booking')).toBeFocused();
   const available=page.getByRole('button',{name:'DEMO Court A · Available · 08:00–22:00',exact:true});
   await available.focus();await page.keyboard.press('Enter');await expect(form.getByLabel('Booking resource')).toHaveValue(ownerResource);
   await expect.poll(async()=>Date.parse(await form.getByLabel('Booking start (Colombo)').inputValue())).toBe(Date.parse('2030-01-07T02:30Z'));
   await form.getByLabel('Booking start (Colombo)').selectOption({label:'10:00'});
   await form.getByLabel('Number of slots').fill('2');await form.getByLabel('Players',{exact:true}).fill('3');
   await form.getByLabel('Customer name',{exact:true}).fill('DEMO phone guest');
   await form.getByLabel('Customer phone (+94)',{exact:true}).fill('070 000 0007');
   await form.getByLabel('Customer requests / notes').fill('DEMO private request');
   await form.evaluate(el=>el.scrollTop=0);await audit('booking-form',form,page,'booking creation dialog, top and private fields masked');
   await form.getByRole('button',{name:'Review booking quote',exact:true}).click();
   await expect(form.getByRole('region',{name:'Owner booking quote'})).toContainText('LKR');
   await f.admin.query('update public.price_rules set hourly_minor=hourly_minor+1000 where resource_id=$1',[ownerResource]);
   await form.getByRole('button',{name:'Create booking',exact:true}).click();
   await expect(form.getByRole('status')).toContainText('quote changed');
   const staleKey=(await stored())[0].key;
   await form.getByRole('button',{name:'Review booking quote',exact:true}).click();
   await expect(form.getByRole('button',{name:'Create booking',exact:true})).toBeEnabled();
   await expect(form.locator('.owner-quote dd').last()).toContainText('LKR');
   await form.getByRole('button',{name:'Create booking',exact:true}).scrollIntoViewIfNeeded();
   await form.evaluate(el=>el.scrollTop=el.scrollHeight);
   await expect(form.locator('.owner-quote dd').last()).toBeInViewport({ratio:1});
   await expect(form.getByRole('button',{name:'Create booking',exact:true})).toBeInViewport({ratio:1});
   await audit('booking-quote',form,page,'booking creation dialog, revised server quote and create action');
   // Network accepted the first request but delayed its delivery to the server.
   // Early recovery must not mint a second operation identity.
   let delayed=null,delayOnce=true,dropClosure=true,failPreview=true,delayClosure=false,delayedClosure=null,pauseFence=false,fenceStored=false,releaseFence;
   const fenceResponse=new Promise(resolve=>{releaseFence=resolve;});
   await page.route('**/api/portal',async route=>{
    const body=route.request().postDataJSON();
    if(pauseFence&&body.action==='ownerAbandon'){pauseFence=false;const response=await route.fetch();assert.equal(response.status(),200);fenceStored=true;await fenceResponse;await route.fulfill({response});return;}
    if(failPreview&&body.action==='closurePreview'){failPreview=false;await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Synthetic preview unavailable'})});return;}
    if(delayOnce&&body.action==='ownerBooking'){delayOnce=false;delayed=body;await route.abort('failed');return;}
    if(delayClosure&&body.action==='closeToday'){delayClosure=false;delayedClosure=body;await route.abort('failed');return;}
    if(dropClosure&&body.action==='closeToday'){
     dropClosure=false;const reply=await route.fetch();assert.equal(reply.status(),200);
     await route.abort('failed');return;
    }
    await route.continue();
   });
   await form.getByRole('button',{name:'Create booking',exact:true}).click();
   await expect(form.getByRole('button',{name:'Check previous request',exact:true})).toBeEnabled();
   const earlyLookup=page.waitForResponse(r=>r.url().endsWith('/api/portal')&&r.request().postDataJSON().action==='ownerOperation');
   await form.getByRole('button',{name:'Check previous request',exact:true}).click();
   assert.equal((await (await earlyLookup).json()).recorded,false);
   await expect(form.getByRole('status')).toContainText('previous result is still unknown');
   await expect.poll(async()=>(await stored())[0]?.key).toBe(staleKey);
   assert.equal((await f.admin.query('select count(*)::int n from bookey_private.booking_details')).rows[0].n,0);
   assert.equal(delayed.operation,staleKey);
   assert.equal((await stored())[0].storage,'bookey-owner-operation-'+actors.owner+'-'+ownerVenue);
   await form.getByLabel('Customer name',{exact:true}).fill('DEMO changed request');
   await form.getByRole('button',{name:'Create booking',exact:true}).click();
   await expect(form.getByRole('status')).toContainText('Restore its unchanged details');
   assert.equal((await stored())[0].key,staleKey);
   await form.getByLabel('Customer name',{exact:true}).fill('DEMO phone guest');
   await form.getByRole('button',{name:'Create booking',exact:true}).click();
   let drawer=page.getByRole('dialog',{name:'Booking details',exact:true});await expect(drawer).toBeVisible();
   const late=await context.request.post(url+'/api/portal',{headers:{origin:url},data:delayed});
   assert.equal(late.status(),200);const booking=(await late.json()).booking;
   assert.equal((await f.admin.query('select count(*)::int n from bookey_private.booking_details')).rows[0].n,1);
   assert.equal((await stored()).length,0);
   await expect(drawer.locator('.booking-reference')).toContainText(booking);
   await expect(drawer.getByText('Supplied by venue; not verified',{exact:true})).toBeVisible();
   const detail=(await f.admin.query('select created_by,supplied_phone,players,requests from bookey_private.booking_details where booking_id=$1',[booking])).rows[0];
   assert.equal(detail.created_by,actors.owner);assert.equal(detail.supplied_phone,'+94700000007');assert.equal(detail.players,3);
   await drawer.getByLabel('Recorded amount (LKR)').fill('100.00');await drawer.getByLabel('Payment record reference').fill('DEMO receipt');
   await drawer.getByRole('button',{name:'Record payment received',exact:true}).click();
   await expect(drawer.getByRole('status')).toContainText('Offline payment record saved');
   await drawer.evaluate(el=>el.scrollTop=0);await audit('booking-details',drawer,page,'created booking dialog, private supplied details masked');
   await page.keyboard.press('Escape');await expect(drawer).toHaveCount(0);
   let guest=await context.newPage();guest.setDefaultTimeout(12000);
   await guest.goto(url+'/reserve?resource='+secondResource);await guest.getByLabel('Light theme').setChecked(theme==='light');
   await guest.getByLabel('Date',{exact:true}).fill('2030-01-07');await guest.getByRole('button',{name:'Find available times'}).click();
   await expect(guest.getByLabel('Start time (Colombo)')).toBeVisible();
   await expect(guest.getByLabel('Start time (Colombo)')).toHaveValue('');
   await expect(guest.getByRole('button',{name:'Send verification code'})).toHaveCount(0);
   await guest.getByLabel('Start time (Colombo)').selectOption({label:'12:30'});
   await guest.getByLabel('Email',{exact:true}).fill('owner-hold@example.invalid');await guest.getByLabel('Phone (+94)',{exact:true}).fill('+94700000008');
   const codeResponse=guest.waitForResponse(r=>r.url().endsWith('/api/guest-code'));
   await guest.getByRole('button',{name:'Send verification code'}).click();
   const proof=(await (await codeResponse).json()).proof;await guest.getByLabel('Email code').fill(await readFile(join(mailbox,proof),'utf8'));
   await guest.getByRole('button',{name:'Verify and hold slot'}).click();await expect(guest.getByRole('heading',{name:'Your ten-minute hold'})).toBeVisible();
   const held=(await f.admin.query("select id from bookey_private.reservations where state='held'")).rows[0];
   const heldGuest=guest,confirm=heldGuest.getByRole('button',{name:'Confirm pay-at-venue booking'});
   const before=await heldGuest.getByRole('timer').textContent();await confirm.focus();
   await heldGuest.waitForResponse(r=>r.url().endsWith('/api/bookings')&&r.request().postDataJSON().action==='ticket');
   await expect(confirm).toBeFocused();assert.notEqual(await heldGuest.getByRole('timer').textContent(),before);
   guest=await context.newPage();guest.setDefaultTimeout(12000);
   await guest.goto(url+'/reserve?resource='+secondResource);await guest.getByLabel('Light theme').setChecked(theme==='light');
   await guest.getByLabel('Date',{exact:true}).fill('2030-01-07');await guest.getByRole('button',{name:'Find available times'}).click();
   await expect(guest.getByLabel('Start time (Colombo)')).toBeVisible();
   await ownerCall(f,"select bookey_ops.setup('blackout',$1,$2,$3,$4) value",[id(1,1),ownerVenue,secondResource,{start:'2030-01-07T20:00',end:'2030-01-07T21:00'}]);
   await button('Closed Today').focus();await page.keyboard.press('Enter');
   let closure=page.getByRole('dialog',{name:'Closed Today',exact:true});
   await expect(closure.getByRole('status')).toHaveText('Synthetic preview unavailable');
   await expect(closure.getByRole('button',{name:'Retry closure preview',exact:true})).toBeEnabled();
   assert.equal((await f.admin.query('select count(*)::int n from bookey_private.closure_groups')).rows[0].n,0);
   await closure.getByRole('button',{name:'Retry closure preview',exact:true}).click();
   await expect(closure.getByText('Closure preview',{exact:true})).toBeVisible();
   await closure.getByLabel('Closing interval').selectOption('from_time');
   const chosen=page.waitForResponse(r=>r.url().endsWith('/api/portal')&&r.request().postDataJSON().action==='closurePreview'&&r.request().postDataJSON().start?.includes('T17:00:'));
   await closure.getByLabel('Close from (Colombo)').fill('17:00');await expect(closure.getByLabel('Close from (Colombo)')).toBeEnabled();await chosen;
   const edited=page.waitForResponse(r=>r.url().endsWith('/api/portal')&&r.request().postDataJSON().action==='closurePreview'&&r.request().postDataJSON().start?.includes('T17:30:'));
   await closure.getByLabel('Close from (Colombo)').fill('17:30');await expect(closure.getByLabel('Close from (Colombo)')).toBeEnabled();await edited;
   assert.equal((await f.admin.query('select count(*)::int n from bookey_private.closure_groups')).rows[0].n,0);
   await page.keyboard.press('Escape');await expect(button('Closed Today')).toBeFocused();
   await button('Closed Today').click();
   await expect(closure.getByText('Closure preview',{exact:true})).toBeVisible();
   const automaticPreview=page.waitForResponse(r=>r.url().endsWith('/api/portal')&&r.request().postDataJSON().action==='closurePreview'&&r.request().postDataJSON().fromNow===true);
   await closure.getByLabel('Closing interval').selectOption('from_now');await automaticPreview;
   await expect(closure.getByText('Closure preview',{exact:true})).toBeVisible();
   await expect(closure).toContainText('1 confirmed/manual bookings kept · 1 unconfirmed holds cancelled');
   await closure.evaluate(el=>el.scrollTop=0);await audit('closure-preview',closure,page,'closure dialog top, affected reservation counts and keep-bookings policy');
   await closure.evaluate(el=>el.scrollTop=el.scrollHeight);await audit('closure-confirm',closure,page,'closure dialog affected bookings, recorded money and confirmation');
   await closure.getByRole('button',{name:'Close venue; keep bookings',exact:true}).click();
   await expect(closure.getByRole('button',{name:'Check previous request',exact:true})).toBeEnabled();
   // The response was lost after commit; reload recovers the original group.
   await page.reload();await page.getByLabel('Light theme').setChecked(theme==='light');
   await expect(page.getByRole('status').filter({hasText:'Closure recorded.'})).toBeVisible();
   assert.equal((await stored()).length,0);
   await expect(guest.getByText('Closed by owner now',{exact:true})).toBeVisible({timeout:10000});
   await expect(guest.getByLabel('Start time (Colombo)')).toHaveCount(0);
   await audit('public-closed',guest.locator('main'),guest,'guest availability after eight-second closure refresh');
   await expect(heldGuest.getByRole('heading',{name:'Hold ended'})).toBeVisible({timeout:10000});
   await audit('hold-ended',heldGuest.locator('main'),heldGuest,'authorized guest hold refresh, permanent venue closure reason and no confirmation action');
   assert.equal((await f.admin.query('select state from bookey_private.reservations where id=$1',[booking])).rows[0].state,'walk_in');
   assert.equal((await f.admin.query('select count(*)::int n from bookey_private.payment_entries where booking_id=$1',[booking])).rows[0].n,1);
   await expect(heldGuest.getByRole('heading',{name:'Hold ended'})).toBeVisible({timeout:10000});
   await expect(heldGuest.getByRole('status')).toContainText('cancelled because the venue closed');
   await expect(confirm).toHaveCount(0);
   assert.equal((await f.admin.query('select state from bookey_private.reservations where id=$1',[held.id])).rows[0].state,'cancelled');
   assert.equal((await f.admin.query('select count(*)::int n from bookey_private.closure_groups')).rows[0].n,1);
   await button('Closed Today').click();closure=page.getByRole('dialog',{name:'Closed Today',exact:true});
   await expect(closure.getByRole('button',{name:'Reopen this closure',exact:true})).toHaveCount(1);
   await closure.getByRole('button',{name:'Reopen this closure',exact:true}).focus();await page.keyboard.press('Enter');
   await expect(button('Closed Today')).toBeFocused();
   await expect(guest.getByText('Closed by owner now',{exact:true})).toHaveCount(0,{timeout:10000});
   await expect(guest.getByLabel('Start time (Colombo)')).toBeVisible();
   assert.equal((await f.admin.query('select state from bookey_private.reservations where id=$1',[held.id])).rows[0].state,'cancelled');
   assert.equal((await f.admin.query("select count(*)::int n from bookey_private.reservations where state='closure'")).rows[0].n,1);
   await page.locator('.time-block[data-booking="'+booking+'"]').click();
   drawer=page.getByRole('dialog',{name:'Booking details',exact:true});
   await drawer.getByText('Cancel or decline booking',{exact:true}).click();await drawer.getByLabel('Reason for change').fill('DEMO explicit cancellation');
   await drawer.getByRole('button',{name:'Cancel booking',exact:true}).click();await expect(drawer.locator('.calendar-state')).toHaveText('Cancelled');
   await expect(drawer).toContainText(/Offline refund pending:.*100/);
   await page.keyboard.press('Escape');await expect(button('Today')).toBeFocused();
   const payment=(await f.admin.query('select bookey_private.payment_summary(r) value from bookey_private.reservations r where id=$1',[booking])).rows[0].value;
   assert.equal(payment.refundDueMinor,10000);assert.equal(payment.collectedMinor,10000);
   // Lost before write, then reload and changed configuration: explicit fencing is required.
   await button('Closed Today').click();closure=page.getByRole('dialog',{name:'Closed Today',exact:true});
   await expect(closure.getByText('Closure preview',{exact:true})).toBeVisible();delayClosure=true;
   await closure.getByRole('button',{name:'Close venue; keep bookings',exact:true}).click();
   await expect(closure.getByRole('button',{name:'Check previous request',exact:true})).toBeEnabled();
   assert.ok(delayedClosure);const abandonedKey=delayedClosure.operation;
   await f.admin.query('update public.resources set capacity=capacity+1 where id=$1',[ownerResource]);
   await page.reload();await page.getByLabel('Light theme').setChecked(theme==='light');
   const recovery=page.getByRole('region',{name:'Pending owner request'});
   await expect(recovery.getByRole('status')).toContainText('previous result is still unknown');
   assert.equal((await stored())[0].key,abandonedKey);
   await audit('request-recovery',recovery,page,'unresolved owner request and explicit safe-stop control after reload');
   pauseFence=true;
   await recovery.getByRole('button',{name:'Stop pending request',exact:true}).click();
   await expect.poll(()=>fenceStored).toBe(true);
   await expect(recovery.getByRole('button',{name:'Stop pending request',exact:true})).toBeDisabled();
   await expect(recovery.getByRole('button',{name:'Check previous request',exact:true})).toBeDisabled();
   await expect(button('Add booking')).toBeDisabled();await expect(button('Closed Today')).toBeDisabled();
   assert.equal((await stored())[0].key,abandonedKey);
   releaseFence();
   await expect(page.getByRole('status').filter({hasText:'pending request was stopped'})).toBeVisible();
   assert.equal((await stored()).length,0);await expect(button('Today')).toBeFocused();
   assert.equal((await f.admin.query("select response->>'abandoned' stopped from bookey_private.owner_requests where operation=$1",[abandonedKey])).rows[0].stopped,'true');
   await button('Closed Today').click();closure=page.getByRole('dialog',{name:'Closed Today',exact:true});
   await expect(closure.getByText('Closure preview',{exact:true})).toBeVisible();
   await closure.getByRole('button',{name:'Close venue; keep bookings',exact:true}).click();await expect(closure).toHaveCount(0);
   const lateClosure=await context.request.post(url+'/api/portal',{headers:{origin:url},data:delayedClosure});
   assert.equal(lateClosure.status(),409);assert.match((await lateClosure.json()).error,/request was stopped/);
   assert.equal((await f.admin.query('select count(*)::int n from bookey_private.closure_groups where reopened_at is null')).rows[0].n,1);
   assert.equal((await f.admin.query('select count(*)::int n from bookey_private.closure_groups')).rows[0].n,2);
   assert.deepEqual(errors,[]);t.diagnostic('Owner create/quote revision, delayed original request plus early recovery, committed closure reload, private details, offline money preservation, targeted reopen, keyboard focus, reduced motion and axe passed: '+layout+' '+theme+'.');
  }finally{await browser.close();}
 },{...auth.bindings,BOOKEY_MOCK_MAILBOX:mailbox}));
}));
