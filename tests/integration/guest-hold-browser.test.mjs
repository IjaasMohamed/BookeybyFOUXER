import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,mkdir,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {migrateAndSeed,withTestDatabase} from '../db/fixture.mjs';
import {installClock} from '../db/booking-helpers.mjs';
import {productionServer} from './production-server.mjs';

for(const [layout,width,height] of [['mobile',360,800],['desktop',1440,1000]]) {
  test(layout+' guest search → email verification → hold, original quote and expiry',async t=>withTestDatabase(async f=>{
    await migrateAndSeed(f.admin,{through:'20261208001400'});
    await migrateAndSeed(f.admin,{seedDemo:false});
    await installClock(f.admin);
    await f.admin.query('grant bookey_gateway to '+f.login);
    const mailbox=await mkdtemp(join(tmpdir(),'bookey-mail-'));
    t.after(()=>rm(mailbox,{recursive:true,force:true}));
    await productionServer(f.apiConfig,'',async url=>{
      const browser=await chromium.launch({executablePath:chromiumPath()});
      try {
        const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});
        const page=await ctx.newPage();
        const errors=[];page.on('pageerror',e=>errors.push(e.name));
        const audit=async screen=>{
          if(screen==='quote')await page.getByRole('heading',{name:'Your ten-minute hold'}).evaluate(el=>el.scrollIntoView({block:'start'}));
          const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
          assert.deepEqual(result.violations.map(v=>v.id),[]);
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          if(process.env.BOOKEY_HOLD_CAPTURE){
            await mkdir(process.env.BOOKEY_HOLD_CAPTURE,{recursive:true});
            await page.screenshot({path:join(process.env.BOOKEY_HOLD_CAPTURE,layout+'-'+screen+'.png'),
              mask:[page.locator('input[type=email],input[type=tel],input[autocomplete=one-time-code]')]});
          }
        };
        await page.goto(url+'/search?destination=Colombo&sport=futsal');
        const select=page.getByRole('link',{name:'Choose a slot'});
        await select.focus();await page.keyboard.press('Enter');
        await page.getByLabel('Date',{exact:true}).fill('2030-01-07');
        await page.getByRole('button',{name:'Find available times'}).click();
        const chosenTime=page.getByLabel('Start time (Colombo)');
        await expect(chosenTime).toHaveValue('');
        await expect(page.getByRole('button',{name:'Send verification code'})).toHaveCount(0);
        const [chosenStart]=await chosenTime.selectOption({index:2});
        await expect(page.getByRole('combobox')).toBeVisible();
        await page.getByLabel('Email',{exact:true}).fill('fixture@example.invalid');
        await page.getByLabel('Phone (+94)',{exact:true}).fill('+94700000001');
        const sent=page.waitForResponse(r=>r.url().endsWith('/api/guest-code'));
        await page.getByRole('button',{name:'Send verification code'}).click();
        const response=await sent;assert.equal(response.status(),200);
        const data=await response.json();assert.deepEqual(Object.keys(data),['proof']);
        await expect(page.getByRole('status')).toHaveText('Check your email for your six-digit code.');
        await expect(page.getByLabel('Email code')).toBeVisible();await audit('verify');
        const code=await readFile(join(mailbox,data.proof),'utf8');
        await page.getByLabel('Email code').fill(code);
        await page.keyboard.press('Tab');await page.keyboard.press('Enter');
        await expect(page.getByRole('heading',{name:'DEMO quote'})).toBeVisible();
        await expect(page.getByText('Due at venue',{exact:true})).toBeVisible();
        await audit('quote');
        const rows=()=>f.admin.query('select id,expires_at,lower(span) as starts_at from bookey_private.reservations');
        const before=(await rows()).rows;
        assert.equal(before.length,1);
        assert.equal(new Date(before[0].starts_at).toISOString(),new Date(chosenStart).toISOString());
        await f.admin.query("update bookey_test_meta.clock set at=at+interval '4 minutes'");
        await page.reload();await expect(page.getByText('6 minutes remaining',{exact:true})).toBeVisible();
        assert.deepEqual((await rows()).rows,before);
        await f.admin.query("update bookey_test_meta.clock set at=at+interval '6 minutes'");
        await page.reload();await expect(page.getByRole('heading',{name:'Hold ended'})).toBeVisible();
        await page.getByRole('button',{name:'Choose another slot'}).click();await expect(page.getByLabel('Date',{exact:true})).toBeVisible();
        assert.deepEqual(errors,[]);
      } finally {await browser.close();}
    },{BOOKEY_MOCK_MAILBOX:mailbox});
  }));
}
