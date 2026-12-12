import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes} from 'node:crypto';
import {mkdir,mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {exerciseVenueActivation,openActivationAdmin} from './venue-activation-browser.mjs';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {installClock} from '../db/booking-helpers.mjs';
import {fields} from '../db/portal-helpers.mjs';
import {migrateAndSeed,withTestDatabase} from '../db/fixture.mjs';
import {productionServer} from './production-server.mjs';
import {withMockAuth} from './mock-auth.mjs';

test('production portal, real PostgreSQL and MockAuth',async t=>withTestDatabase(async f=>{
  await migrateAndSeed(f.admin);await installClock(f.admin);await f.admin.query('grant bookey_portal,bookey_gateway to '+f.login);
  const mailbox=await mkdtemp(join(tmpdir(),'bookey-mail-'));t.after(()=>rm(mailbox,{recursive:true,force:true}));
  await withMockAuth(f.admin,auth=>productionServer(f.apiConfig,'',async url=>{
    const browser=await chromium.launch({executablePath:chromiumPath()});
    const context=await browser.newContext();
    const page=await context.newPage();page.setDefaultTimeout(10000);
    const button=name=>page.getByRole('button',{name,exact:true});
    async function capture(name,screen=page,section=null){
      for(const [layout,width,height] of [['mobile',360,800],['desktop',1440,1000]]){
        await screen.setViewportSize({width,height});
        if(section)await section.evaluate(el=>el.scrollIntoView({block:"start"}));
        const audit=await new AxeBuilder({page:screen}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
        assert.deepEqual(audit.violations.map(v=>({rule:v.id,targets:v.nodes.map(n=>n.target)})),[],name+' '+layout);
        assert.ok(await screen.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' fits viewport');
        if(process.env.BOOKEY_PORTAL_CAPTURE){
          const dir=process.env.BOOKEY_PORTAL_CAPTURE;await mkdir(dir,{recursive:true});
          await screen.locator('input[type=password],input[type=email]').evaluateAll(elements=>{for(const el of elements)el.toggleAttribute('data-filled-secret',!!el.value);});
          await screen.screenshot({maskColor:'#40536a',path:dir+'/'+layout+'-'+name+'.jpg',quality:54,mask:[screen.locator('[data-sensitive],.handover dd,[data-filled-secret]')]});
        }
      }
    }
    async function login(email,password){
      await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);
      const pending=page.waitForResponse(r=>r.url().endsWith('/api/portal'));
      await button('Sign in').click();const res=await pending;assert.equal(res.status(),200,(await res.json()).error);
    }
    try {
      await page.goto(url+'/admin');await expect(button('Sign in')).toBeVisible();await capture('admin-login');
      await login(auth.email,auth.password);await expect(button('Issue credentials')).toBeVisible();await capture('administration');await capture('business-registration',page,page.getByRole('heading',{name:'Register a business'}));
      const registration=page.locator('form').filter({has:button('Issue credentials')});
      for(const [name,value] of Object.entries(fields)){
        const field=registration.locator('[name="'+name+'"]');
        if(name==='demo')await field.check();else await field.fill(String(value));
      }
      auth.server.failCreateOnce=true;await button('Issue credentials').click();
      await expect(button('Retry issuance')).toBeVisible();await button('Retry issuance').click();
      await expect(page.getByRole('heading',{name:'Credential handover'})).toBeVisible();
      let temporary=await page.locator('[data-sensitive]').innerText();
      assert.ok(temporary.length>=14);await capture('handover');
      await page.reload();await expect(button('Reissue credentials').first()).toBeVisible();assert.equal(await page.locator('[data-sensitive]').count(),0);
      await button('Sign out').click();await page.goto(url+'/business/login');await expect(button('Sign in')).toBeVisible();await capture('business-login');
      await login(fields.email,temporary);await expect(button('Save new password')).toBeVisible();await capture('forced-change');
      await page.goto(url+'/admin');await expect(button('Save new password')).toBeVisible();
      await f.admin.query('update bookey_ops.accounts set expires_at=now() where email=$1',[fields.email]);
      await page.reload();await expect(page.getByRole('heading',{name:'Temporary credentials expired'})).toBeVisible();await capture('expired');
      await button('Return to sign in').click();await login(auth.email,auth.password);
      await button('Reissue credentials').click();const replacement=await page.locator('[data-sensitive]').innerText();
      assert.ok(replacement!==temporary);temporary=replacement;await button('Close card').click();await button('Sign out').click();
      await page.goto(url+'/business');await login(fields.email,temporary);await expect(button('Save new password')).toBeVisible();
      const newPassword=randomBytes(18).toString('hex');
      await page.getByLabel('Email',{exact:true}).fill(fields.email);
      await page.getByLabel('Temporary password',{exact:true}).fill(temporary);await page.getByLabel('New password',{exact:false}).fill(newPassword);
      await button('Save new password').click();await expect(button('Sign in')).toBeVisible();
      await page.goto(url+'/business');await login(fields.email,newPassword);await expect(page.getByRole('heading',{name:'My venues'})).toBeVisible();
      const feeAdmin=await openActivationAdmin(browser,auth,url);
      await page.getByLabel('Venue name',{exact:true}).fill('DEMO Studio');
      await page.getByLabel('Public slug').fill('demo-studio');await page.getByLabel('City',{exact:true}).fill('Kandy');
      await page.getByLabel('Publish venue').check();await button('Save venue').click();
      await page.getByLabel('Resource name',{exact:true}).fill('DEMO Room');
      const errors=[];
      const consoleError=message=>{if(message.type()==='error')errors.push(message.text());};
      const pageError=error=>errors.push(error.message);
      page.on('console',consoleError);page.on('pageerror',pageError);
      await page.emulateMedia({reducedMotion:'reduce'});
      await page.getByRole('combobox',{name:'Sport',exact:true}).focus();
      await page.keyboard.press('s');await page.keyboard.press('Enter');
      await expect(page.getByRole('combobox',{name:'Sport',exact:true})).toHaveValue('snooker');
      await page.getByLabel('Maximum players (exclusive reservation)').fill('8');await page.getByLabel('List resource').check();await button('Save resource').click();
      // The workspace refresh can close Venue settings when the first resource appears.
      await expect(page.getByRole('heading',{name:'Published schedule',includeHidden:true})).toBeAttached();
      if(!await page.getByRole('heading',{name:'Published schedule'}).isVisible())await page.getByText('Venue settings',{exact:true}).click();
      await expect(page.getByRole('heading',{name:'Published schedule'})).toBeVisible();const profile=page.getByText('Venue profile and booking rules',{exact:true});await profile.click();await capture('venue-setup',page,profile);await profile.click();
      const setup = page.getByText('Resource setup',{exact:true});
      await setup.click();
      await expect(page.getByRole('combobox',{name:'Sport',exact:true})).toHaveValue('snooker');
      for (const theme of ['dark','light']) {
        await page.getByRole('checkbox',{name:'Light theme'}).setChecked(theme==='light');
        for (const [layout,width,height] of [['mobile',360,800],['desktop',1440,1000]]) {
          await page.setViewportSize({width,height});
          await setup.evaluate(el=>el.scrollIntoView({block:'start'}));
          const audit=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
          assert.deepEqual(audit.violations.map(v=>v.id),[]);
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          const dir=process.env.BOOKEY_DISCOVERY_CAPTURE;
          if(dir){await mkdir(dir,{recursive:true});await page.screenshot({path:dir+'/'+layout+'-assignment-'+theme+'.png'});}
        }
      }
      assert.deepEqual(errors,[]);page.off('console',consoleError);page.off('pageerror',pageError);
      await setup.click();
      const guest = await browser.newContext({ javaScriptEnabled:false, reducedMotion:"reduce" });
      const search = await guest.newPage();
      await search.goto(url+'/search?destination=Kandy&sport=snooker');
      await expect(search.getByRole('heading',{name:'DEMO Studio'})).toBeVisible();
      await expect(search.getByText('DEMO Room · Snooker')).toBeVisible();
      await expect(search.locator('main')).not.toContainText(fields.email);
      await guest.close();
      await page.getByText('Weekly hours',{exact:true}).click();await page.getByLabel('Weekday',{exact:true}).selectOption('1');
      await button('Add opening range').click();await button('Save weekly hours').click();
      await expect(page.getByText(/Mon · 08:00:00/)).toBeVisible();
      await page.getByText('Venue gallery',{exact:true}).click();
      await page.getByLabel('Venue photo (JPEG, PNG or WebP, up to 5 MiB)',{exact:true}).setInputFiles({name:'demo.png',mimeType:'image/png',buffer:Buffer.from('invalid')});
      await button('Upload venue photo').click();await expect(page.getByText('Unsupported file format',{exact:true})).toBeVisible();
      await page.getByText('Private registration documents',{exact:true}).click();
      await page.getByLabel('Registration PDF (up to 5 MiB)',{exact:true}).setInputFiles({
        name:'synthetic.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n% Synthetic transport fixture\n%%EOF')});
      await button('Upload registration document').click();await expect(page.getByText('Private document uploaded.',{exact:true})).toBeVisible();
      await button('View registration documents').click();await expect(page.getByRole('link',{name:'Open private document 1'})).toBeVisible();
      const inventory={business:await page.getByLabel('Selected business').inputValue(),venue:await page.getByLabel('Selected venue').inputValue(),resource:await page.getByLabel('Selected resource').inputValue()};
      assert.ok(Object.values(inventory).every(value=>value&&value!=='new'));
      await page.getByText('Pricing',{exact:true}).click();
      await page.getByLabel('Price per hour (LKR)').fill('600.00');await page.getByLabel('Effective from').fill('2030-01-01');
      await button('Publish price').click();await expect(page.getByText('base · LKR 600.00 per unit per hour')).toBeVisible();
      await exerciseVenueActivation({browser,owner:page,feeAdmin,url,inventory,db:f.admin,mailbox,t});
      await page.getByLabel('Calendar date').fill('2030-01-14');
      const deskHeading=page.getByRole('heading',{name:'Booking calendar'});
      await expect(page.getByRole('heading',{name:'2030-01-14 · Resource timetable'})).toBeVisible();
      const watch=await context.newPage();await watch.goto(url+'/business');await watch.getByLabel('Calendar date').fill('2030-01-14');
      await expect(watch.getByRole('heading',{name:'2030-01-14 · Resource timetable'})).toBeVisible();
      const dayUrl=url+'/api/availability?resource='+inventory.resource+'&date=2030-01-14';
      const occupancy=async()=>{const res=await fetch(dayUrl);assert.equal(res.status,200);return (await res.json()).slots;};
      assert.ok((await occupancy()).every(s=>s.occupancy==='free'));
      await page.getByText('Walk-in or blocked slots',{exact:true}).click();
      await page.locator('form').filter({has:button('Reserve interval')}).getByLabel('Start (Colombo)',{exact:true}).fill('2030-01-14T10:00');
      const started=performance.now();await button('Reserve interval').click();
      await expect(watch.getByText('1 new booking received')).toBeVisible({timeout:9800});
      assert.ok((await occupancy()).some(s=>s.occupancy==='booked'));const elapsed=performance.now()-started;
      assert.ok(elapsed<10000);t.diagnostic('Independent dashboard poll and public occupancy observed the walk-in after '+Math.round(elapsed)+' ms');
      await page.locator('form').filter({has:button('Reserve interval')}).getByLabel('Start (Colombo)',{exact:true}).fill('2030-01-14T11:00');
      await button('Reserve interval').click();await expect(watch.getByText('2 new bookings received')).toBeVisible({timeout:9800});
      const nextPoll=watch.waitForResponse(r=>r.url().endsWith('/api/portal')&&r.request().postDataJSON()?.action==='calendar');
      assert.equal((await (await nextPoll).json()).count,0);await expect(watch.getByText('2 new bookings received')).toBeVisible();
      await watch.close();await expect(page.getByRole('button',{name:'DEMO Room · Booked · 10:00–10:30',exact:true})).toBeVisible();
      await capture('calendar-day',page,deskHeading);await button('Week').click();await capture('calendar-week',page,deskHeading);
      await button('List').click();await capture('calendar-list',page,deskHeading);
      await f.admin.query("update bookey_test_meta.clock set at='2030-01-14T04:30:00Z'");
      const ref=await page.locator('button[data-booking]').filter({hasText:'10:00–10:30'}).getAttribute('data-booking');
      assert.ok(ref);
      await page.getByText('Scan or enter booking code',{exact:true}).click();
      await page.getByLabel('Booking code or QR scanner input').fill('bookey:booking:'+ref);
      await button('Check in by code').click();await expect(page.getByRole('button',{name:/DEMO Room.*In progress/})).toBeVisible();
      // A local sign-out revokes this provider session. Keep an independent
      // signed-in owner for the suspension check and verify both boundaries.
      const prior=await browser.newContext();
      const signed=await prior.request.post(url+'/api/portal',{headers:{origin:url},
        data:{action:'login',email:fields.email,password:newPassword}});
      assert.equal((await signed.json()).state,'business');
      const copy=await browser.newContext({storageState:await context.storageState()});
      await button('Sign out').click();await expect(button('Sign in')).toBeVisible();
      const ended=await copy.request.post(url+'/api/portal',{headers:{origin:url},data:{action:'workspace'}});
      assert.equal(ended.status(),401);await copy.close();
      await page.goto(url+'/admin');await login(auth.email,auth.password);
      const businessId=inventory.business;
      await page.getByLabel('Business',{exact:true}).selectOption(businessId);
      await page.getByLabel('Status',{exact:true}).selectOption('suspended');await page.getByLabel('Reason',{exact:true}).fill('Demo lifecycle review');
      auth.server.failUpdateOnce=true;
      await button('Update status').click();await expect(button('Retry Auth sync')).toBeVisible();
      await button('Retry Auth sync').click();await expect(button('Retry Auth sync')).toHaveCount(0);
      const stale=await prior.newPage();await stale.goto(url+'/business');
      await expect(stale.getByRole('heading',{name:'Account access unavailable'})).toBeVisible();await capture('inactive',stale);await prior.close();
      await page.getByLabel('Status',{exact:true}).selectOption('active');await button('Update status').click();
      await expect(page.getByText(/suspended -> active/)).toBeVisible();
      t.diagnostic('MockAuth interrupted issuance recovered; one-time card, forced change and authenticated workspace passed');
    } finally {await browser.close();}
  },{...auth.bindings,BOOKEY_MOCK_MAILBOX:mailbox}));
}));
