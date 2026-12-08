import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {fields} from '../db/portal-helpers.mjs';
import {migrateAndSeed,withTestDatabase} from '../db/fixture.mjs';
import {productionServer} from './production-server.mjs';
import {withMockAuth} from './mock-auth.mjs';

test('production portal, real PostgreSQL and MockAuth',async t=>withTestDatabase(async f=>{
  await migrateAndSeed(f.admin);await f.admin.query('grant bookey_portal to '+f.login);
  await withMockAuth(f.admin,auth=>productionServer(f.apiConfig,'',async url=>{
    const browser=await chromium.launch({executablePath:chromiumPath()});
    const context=await browser.newContext();
    const page=await context.newPage();page.setDefaultTimeout(10000);
    const button=name=>page.getByRole('button',{name,exact:true});
    async function capture(name,screen=page){
      for(const [layout,width,height] of [['mobile',360,800],['desktop',1440,1000]]){
        await screen.setViewportSize({width,height});
        const audit=await new AxeBuilder({page:screen}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
        assert.deepEqual(audit.violations.map(v=>v.id),[],name+' '+layout);
        assert.ok(await screen.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' fits viewport');
        if(process.env.BOOKEY_PORTAL_CAPTURE){
          const dir=process.env.BOOKEY_PORTAL_CAPTURE;await mkdir(dir,{recursive:true});
          await screen.screenshot({path:dir+'/'+layout+'-'+name+'.jpg',quality:54,mask:[screen.locator('[data-sensitive],.handover dd,input[type=password],input[type=email]')]});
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
      await login(auth.email,auth.password);await expect(button('Issue credentials')).toBeVisible();await capture('administration');
      for(const [name,value] of Object.entries(fields)){
        const field=page.locator('[name="'+name+'"]');
        if(name==='demo')await field.check();else await field.fill(String(value));
      }
      auth.server.failCreateOnce=true;await button('Issue credentials').click();
      await expect(button('Retry issuance')).toBeVisible();await button('Retry issuance').click();
      await expect(page.getByRole('heading',{name:'Credential handover'})).toBeVisible();
      const temporary=await page.locator('[data-sensitive]').innerText();
      assert.ok(temporary.length>=14);await capture('handover');
      await page.reload();await expect(button('Reissue credentials').first()).toBeVisible();assert.equal(await page.locator('[data-sensitive]').count(),0);
      await button('Sign out').click();await page.goto(url+'/business/login');await expect(button('Sign in')).toBeVisible();await capture('business-login');
      await login(fields.email,temporary);await expect(button('Save new password')).toBeVisible();await capture('forced-change');
      await page.goto(url+'/admin');await expect(button('Save new password')).toBeVisible();
      const newPassword=randomBytes(18).toString('hex');
      await page.getByLabel('Email',{exact:true}).fill(fields.email);
      await page.getByLabel('Temporary password',{exact:true}).fill(temporary);await page.getByLabel('New password',{exact:false}).fill(newPassword);
      await button('Save new password').click();await expect(button('Sign in')).toBeVisible();
      await page.goto(url+'/business');await login(fields.email,newPassword);await expect(page.getByRole('heading',{name:'My venues'})).toBeVisible();
      await page.getByLabel('Venue name',{exact:true}).fill('DEMO Studio');
      await page.getByLabel('Public slug').fill('demo-studio');await page.getByLabel('City',{exact:true}).fill('Kandy');
      await page.getByLabel('Publish venue').check();await button('Save venue').click();
      await page.getByLabel('Resource name',{exact:true}).fill('DEMO Room');
      await page.getByLabel('Player capacity').fill('8');await page.getByLabel('List resource').check();await button('Save resource').click();
      await expect(page.getByRole('heading',{name:'Published schedule'})).toBeVisible();await capture('venue-setup');
      await page.getByText('Weekly hours',{exact:true}).click();await page.getByLabel('Weekday (Monday = 1)').fill('2');
      await button('Save hours').click();await expect(page.getByText(/Tue · 08:00:00/)).toBeVisible();
      await page.getByText('Venue media and registration',{exact:true}).click();
      await page.locator('input[type=file]').setInputFiles({name:'demo.png',mimeType:'image/png',buffer:Buffer.from('invalid')});
      await button('Upload file').click();await expect(page.getByRole('status')).toHaveText('Unsupported file format');
      const tenantSession=await context.storageState();
      await button('Sign out').click();await page.goto(url+'/admin');await login(auth.email,auth.password);
      const businessId=(await f.admin.query('select business_id from bookey_ops.accounts where email=$1',[fields.email])).rows[0].business_id;
      await page.getByLabel('Business',{exact:true}).selectOption(businessId);
      await page.getByLabel('Status',{exact:true}).selectOption('suspended');await page.getByLabel('Reason',{exact:true}).fill('Demo lifecycle review');
      auth.server.failUpdateOnce=true;
      await button('Update status').click();await expect(button('Retry Auth sync')).toBeVisible();
      await button('Retry Auth sync').click();await expect(button('Retry Auth sync')).toHaveCount(0);
      const prior=await browser.newContext({storageState:tenantSession});const stale=await prior.newPage();await stale.goto(url+'/business');
      await expect(stale.getByRole('heading',{name:'Account access unavailable'})).toBeVisible();await capture('inactive',stale);await prior.close();
      await page.getByLabel('Status',{exact:true}).selectOption('active');await button('Update status').click();
      await expect(page.getByText(/suspended -> active/)).toBeVisible();
      t.diagnostic('MockAuth interrupted issuance recovered; one-time card, forced change and authenticated workspace passed');
    } finally {await browser.close();}
  },auth.bindings));
}));
