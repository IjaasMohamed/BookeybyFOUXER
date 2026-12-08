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
    async function capture(name){
      for(const [layout,width,height] of [['mobile',360,800],['desktop',1440,1000]]){
        await page.setViewportSize({width,height});
        const audit=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
        assert.deepEqual(audit.violations.map(v=>v.id),[],name+' '+layout);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' fits viewport');
        if(process.env.BOOKEY_PORTAL_CAPTURE){
          const dir=process.env.BOOKEY_PORTAL_CAPTURE;await mkdir(dir,{recursive:true});
          await page.screenshot({path:dir+'/'+layout+'-'+name+'.jpg',quality:54,mask:[page.locator('[data-sensitive],.handover dd,input[type=password],input[type=email]')]});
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
      t.diagnostic('MockAuth interrupted issuance recovered; one-time card, forced change and authenticated workspace passed');
    } finally {await browser.close();}
  },auth.bindings));
}));
