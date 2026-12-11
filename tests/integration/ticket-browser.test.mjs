import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {withTestDatabase,migrateAndSeed} from '../db/fixture.mjs';
import {installClock} from '../db/booking-helpers.mjs';
import {id} from '../db/policy-matrix.mjs';
import {withMockAuth} from './mock-auth.mjs';
import {productionServer} from './production-server.mjs';

for(const [layout,width,height,verifyDesk] of [['mobile',360,800,false],['desktop',1440,1000,false],['mobile',360,800,true],['desktop',1440,1000,true]])test(verifyDesk?layout+' guest ticket QR checks in the same booking at the venue desk':layout+' synthetic non-demo ticket, private management and owner collection',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin,{through:'20261208001400'});await migrateAndSeed(f.admin,{seedDemo:false});await installClock(f.admin);
 await f.admin.query('update public.businesses set is_demo=false where id=$1',[id(1,1)]);
 await f.admin.query('insert into bookey_private.pay_at_venue_settings values($1,true,$2)',[id(1,1),'WO03 synthetic browser opt-in']);
 await f.admin.query('grant bookey_gateway,bookey_portal to '+f.login);
 const mailbox=await mkdtemp(join(tmpdir(),'bookey-mail-'));t.after(()=>rm(mailbox,{recursive:true,force:true}));
 await withMockAuth(f.admin,auth=>productionServer(f.apiConfig,'',async url=>{
  const browser=await chromium.launch({executablePath:chromiumPath()});
  try{
   const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'}),page=await ctx.newPage();
   const errors=[];page.on('pageerror',e=>errors.push(e.name));
   async function audit(name,target=page){
    const result=await new AxeBuilder({page:target}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(result.violations.map(v=>v.id),[]);assert.ok(await target.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.BOOKEY_TICKET_CAPTURE&&!verifyDesk){
     const dir=process.env.BOOKEY_TICKET_CAPTURE;await mkdir(dir,{recursive:true});
     const subject=name==='owner-payment'?target.getByRole('heading',{name:'Payment records',exact:true}).locator('..'):target.locator('main');
     await subject.screenshot({path:join(dir,layout+'-'+name+'.jpg'),quality:55,mask:[target.locator('input[type=email],input[type=tel],input[type=password],input[autocomplete=one-time-code],a[href^="tel:"],a[href^="mailto:"],a[href^="https://wa.me/"]')]});
     await writeFile(join(dir,layout+'-'+name+'.json'),JSON.stringify({viewport:target.viewportSize(),region:name==='owner-payment'?'payment records section':'main content',fixture:'synthetic non-demo business; trusted pay-at-venue opt-in'}));
    }
   }
   await page.goto(url+'/search?destination=Colombo&sport=futsal');
   await page.getByRole('link',{name:'Choose a slot'}).focus();await page.keyboard.press('Enter');
   await page.getByLabel('Date',{exact:true}).fill('2030-01-07');await page.getByRole('button',{name:'Find available times'}).click();
   const chosenTime=page.getByLabel('Start time (Colombo)');
   await expect(chosenTime).toHaveValue('');
   await expect(page.getByRole('button',{name:'Send verification code'})).toHaveCount(0);
   const [chosenStart]=await chosenTime.selectOption({label:verifyDesk?'08:30':'08:00'});
   await page.getByLabel('Email',{exact:true}).fill('browser-ticket@example.invalid');await page.getByLabel('Phone (+94)',{exact:true}).fill('+94700000005');
   const sent=page.waitForResponse(r=>r.url().endsWith('/api/guest-code'));
   await page.getByRole('button',{name:'Send verification code'}).click();
   const proof=(await (await sent).json()).proof,code=await readFile(join(mailbox,proof),'utf8');
   await page.getByLabel('Email code').fill(code==='000000'?'111111':'000000');await page.getByRole('button',{name:'Verify and hold slot'}).click();
   await expect(page.getByRole('status')).toContainText('Code invalid');
   if(verifyDesk)await page.evaluate(()=>{
    const key=Object.keys(sessionStorage).find(name=>name.startsWith('bookey-hold-'));
    const saved=JSON.parse(sessionStorage.getItem(key));delete saved.rejected;delete saved.attempt;delete saved.rejection;
    sessionStorage.setItem(key,JSON.stringify(saved));
   });
   await page.reload();await expect(page.getByLabel('Email code')).toBeVisible();
   await expect(page.getByRole('button',{name:'Choose a time and request a new code'})).toHaveCount(verifyDesk?0:1);
   assert.equal((await f.admin.query('select attempts from bookey_private.guest_challenges where id=$1',[proof])).rows[0].attempts,1);
   await page.getByLabel('Email code').fill(code);await page.getByRole('button',{name:'Verify and hold slot'}).click();
   await expect(page.getByRole('heading',{name:'Booking quote',exact:true})).toBeVisible();
   await expect(page.getByText('Synthetic amounts in LKR.',{exact:false})).toHaveCount(0);
   await page.getByRole('button',{name:'Confirm pay-at-venue booking'}).focus();await page.keyboard.press('Enter');
   await expect(page.getByRole('heading',{name:'Your booking ticket'})).toBeVisible();
   const booked=(await f.admin.query('select id,lower(span) as starts_at from bookey_private.reservations')).rows;
   assert.equal(booked.length,1);const bid=booked[0].id;
   assert.equal(new Date(booked[0].starts_at).toISOString(),new Date(chosenStart).toISOString());
   await page.reload();await expect(page.getByRole('heading',{name:'Your booking ticket'})).toBeVisible();
   const qr=join(mailbox,'ticket-qr.png');await page.getByTestId('ticket-qr').screenshot({path:qr});
   const decoded=execFileSync('zbarimg',['--quiet','--raw',qr],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
   assert.equal(decoded,'bookey:booking:'+bid);t.diagnostic('Rendered '+layout+' QR decoded to its booking reference; no manage credential.');
   await audit('ticket');
   await page.reload();await expect(page.getByRole('heading',{name:'Your booking ticket'})).toBeVisible();
   await page.getByRole('link',{name:'Manage booking',exact:true}).click();await expect(page.getByRole('heading',{name:'Booking policy'})).toBeVisible();
   assert.equal(new URL(page.url()).hash,'');await audit('manage');
   const owner=await ctx.newPage();await owner.goto(url+'/business/login');
   await owner.getByLabel('Email',{exact:true}).fill('tenant@example.invalid');await owner.getByLabel('Password',{exact:true}).fill(auth.password);
   await owner.getByRole('button',{name:'Sign in',exact:true}).click();
   const vid=(await f.admin.query('select venue_id from bookey_private.reservations where id=$1',[bid])).rows[0].venue_id;
   await owner.getByRole('combobox',{name:'Selected venue'}).selectOption(vid);
   await owner.getByLabel('Calendar date').fill('2030-01-07');
   if(verifyDesk){
    const reservation=await f.admin.query('select state from bookey_private.reservations where id=$1',[bid]);
    assert.deepEqual(reservation.rows,[{state:'confirmed'}]);
    const clock=await f.admin.query('update bookey_test_meta.clock set at=$1',[chosenStart]);
    assert.equal(clock.rowCount,1);
    await owner.getByText('Scan or enter booking code',{exact:true}).click();
    await owner.getByLabel('Booking code or QR scanner input').fill(decoded);
    await owner.getByRole('button',{name:'Check in by code',exact:true}).click();
    await expect(owner.getByRole('button',{name:/South court · In progress/})).toBeVisible();
    await owner.reload();
    await owner.getByRole('combobox',{name:'Selected venue'}).selectOption(vid);
    await owner.getByLabel('Calendar date').fill('2030-01-07');
    await expect(owner.getByRole('button',{name:/South court · In progress/})).toBeVisible();
    const readback=await f.admin.query('select id,state,desk_status from bookey_private.reservations');
    assert.deepEqual(readback.rows,[{id:bid,state:'confirmed',desk_status:'checked_in'}]);
    const payments=await f.admin.query('select count(*)::int n from bookey_private.payment_entries');
    assert.equal(payments.rows[0].n,0);assert.deepEqual(errors,[]);return;
   }
   await owner.getByRole('button',{name:/South court · Booked/}).click();
   await owner.getByLabel('Recorded amount (LKR)').fill('100.00');await owner.getByLabel('Payment record reference').fill('DEMO receipt');
   await owner.getByRole('button',{name:'Record payment received'}).click();await expect(owner.getByRole('dialog',{name:'Booking details'}).getByRole('status').filter({hasText:'Offline payment record saved'})).toBeVisible();
   await audit('owner-payment',owner);
   await f.admin.query('update bookey_private.pay_at_venue_settings set enabled=false where business_id=$1',[id(1,1)]);
   await expect(owner.getByText('Pay-at-venue collection recording is currently disabled.')).toBeVisible({timeout:10000});
   await expect(owner.getByRole('button',{name:'Record payment received'})).toHaveCount(0);
   await page.reload();await expect(page.getByText('LKR 100.00',{exact:true})).toBeVisible();
   await page.getByLabel('New date').fill('2030-01-07');await page.getByRole('button',{name:'Find new times'}).click();
   await page.getByRole('button',{name:'Review reschedule quote'}).click();
   await expect(page.getByRole('region',{name:'Reschedule quote'})).toBeVisible();
   await page.getByRole('button',{name:'Move to selected time'}).click();await expect(page.getByRole('status').filter({hasText:'Booking moved.'})).toBeVisible();
   await page.getByRole('button',{name:'Cancel booking',exact:true}).click();await expect(page.getByText(/requires an offline refund review/)).toBeVisible();
   await audit('cancelled');assert.equal((await f.admin.query('select count(*)::int n from bookey_private.payment_entries')).rows[0].n,1);
   await expect(owner.getByRole('button',{name:'Record refund already returned'})).toBeVisible({timeout:10000});
   await owner.getByLabel('Payment record reference').fill('DEMO returned outside Bookey');
   const refundResponse=owner.waitForResponse(r=>r.url().endsWith('/api/portal')&&r.request().postDataJSON()?.action==='recordPayment');
   await owner.getByRole('button',{name:'Record refund already returned'}).click();
   const refund=await refundResponse;assert.equal(refund.status(),200);assert.equal((await refund.json()).status,'refunded');
   assert.equal((await f.admin.query('select count(*)::int n from bookey_private.payment_entries')).rows[0].n,2);
   await expect(owner.getByText(/Collected LKR\s0\.00.*refunded/)).toBeVisible();
   await page.reload();await expect(page.getByText('Offline refund recorded: LKR 100.00.')).toBeVisible();
   assert.deepEqual(errors,[]);
  }finally{await browser.close();}
 },{...auth.bindings,BOOKEY_MOCK_MAILBOX:mailbox}));
}));
