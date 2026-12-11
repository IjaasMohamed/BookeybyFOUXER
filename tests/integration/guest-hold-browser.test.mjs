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
        assert.equal((await f.admin.query('select count(*)::int n from bookey_private.guest_challenges')).rows[0].n,0);
        let [chosenStart]=await chosenTime.selectOption({index:2});
        assert.notEqual(chosenStart,await chosenTime.locator('option').nth(1).getAttribute('value'));
        const resource=new URL(page.url()).searchParams.get('resource');
        const hours=(await f.admin.query('select id,closes_at from public.opening_hours where resource_id=$1 and iso_weekday=1',[resource])).rows;
        await f.admin.query("update public.opening_hours set closes_at='08:30' where resource_id=$1 and iso_weekday=1",[resource]);
        await expect(chosenTime).toHaveValue('',{timeout:12000});
        await expect(page.getByRole('button',{name:'Send verification code'})).toHaveCount(0);
        await expect(page.getByLabel('Email code')).toHaveCount(0);
        for(const h of hours)await f.admin.query('update public.opening_hours set closes_at=$1 where id=$2',[h.closes_at,h.id]);
        await expect.poll(()=>chosenTime.locator('option').count(),{timeout:12000}).toBeGreaterThan(3);
        await expect(chosenTime).toHaveValue('');
        await chosenTime.selectOption({index:2});
        await page.getByLabel('Date',{exact:true}).fill('2030-01-08');
        await expect(chosenTime).toHaveCount(0);
        await expect(page.getByRole('button',{name:'Send verification code'})).toHaveCount(0);
        await page.getByLabel('Date',{exact:true}).fill('2030-01-07');
        await page.getByRole('button',{name:'Find available times'}).click();
        await expect(chosenTime).toHaveValue('');
        [chosenStart]=await chosenTime.selectOption({index:2});
        await expect(page.getByRole('combobox')).toBeVisible();
        await page.getByLabel('Email',{exact:true}).fill('fixture@example.invalid');
        await page.getByLabel('Phone (+94)',{exact:true}).fill('+94700000001');
        await page.getByLabel('Email',{exact:true}).fill('fixture@example.test');
        const deniedMail=page.waitForResponse(r=>r.url().endsWith('/api/guest-code'));
        await page.getByRole('button',{name:'Send verification code'}).click();
        assert.equal((await deniedMail).status(),400);
        await expect(page.getByRole('status')).toHaveText('Email verification is unavailable for this address. Check the address or try again later.');
        assert.equal((await f.admin.query('select count(*)::int n from bookey_private.guest_challenges')).rows[0].n,0);
        await page.getByLabel('Email',{exact:true}).fill('fixture@example.invalid');
        async function sendCode(){
          const sent=page.waitForResponse(r=>r.url().endsWith('/api/guest-code'));
          await page.getByRole('button',{name:'Send verification code'}).click();
          const response=await sent;assert.equal(response.status(),200);
          const data=await response.json();assert.deepEqual(Object.keys(data),['proof']);
          await expect(page.getByRole('status')).toHaveText('Check your email for your six-digit code.');
          return data.proof;
        }
        const expiredProof=await sendCode(),expiredCode=await readFile(join(mailbox,expiredProof),'utf8');
        // The venue closes the chosen interval after selection but before the first claim.
        const closure=(await f.admin.query(`insert into bookey_private.closure_groups(business_id,venue_id,span,resource_snapshot,created_by)
          select r.business_id,r.venue_id,tstzrange($2::timestamptz,$2::timestamptz+interval '30 minutes','[)'),array[r.id],m.user_id
          from public.resources r join public.business_members m on m.business_id=r.business_id and m.role='owner'
          where r.id=$1 returning id`,[resource,chosenStart])).rows[0].id;
        await page.getByLabel('Email code').fill(expiredCode);await page.getByRole('button',{name:'Verify and hold slot'}).click();
        await expect(page.getByRole('status')).toContainText('venue closed this interval');
        await expect(page.getByRole('button',{name:'Choose another time',exact:true})).toBeEnabled();
        assert.equal((await f.admin.query('select count(*)::int n from bookey_private.reservations')).rows[0].n,0);
        assert.equal((await f.admin.query('select hold_key from bookey_private.guest_challenges where id=$1',[expiredProof])).rows[0].hold_key,null);
        await f.admin.query('delete from bookey_private.closure_groups where id=$1',[closure]);
        await page.getByRole('button',{name:'Choose another time',exact:true}).click();
        await page.getByRole('button',{name:'Find available times'}).click();await expect(chosenTime).toHaveValue('');
        [chosenStart]=await chosenTime.selectOption({index:2});
        await f.admin.query("update bookey_test_meta.clock set at=at+interval '5 minutes'");
        await page.getByLabel('Email code').fill(expiredCode);await page.getByRole('button',{name:'Verify and hold slot'}).click();
        await expect(page.getByRole('status')).toContainText('Code invalid or expired');
        assert.equal((await f.admin.query('select count(*)::int n from bookey_private.reservations')).rows[0].n,0);
        const saved=()=>page.evaluate(resource=>JSON.parse(sessionStorage.getItem('bookey-hold-'+resource)),resource);
        const expiredIntent=await saved();assert.equal(expiredIntent.rejected,true);
        await page.reload();await expect(page.getByRole('button',{name:'Choose a time and request a new code'})).toBeEnabled();
        assert.equal((await f.admin.query('select attempts from bookey_private.guest_challenges where id=$1',[expiredProof])).rows[0].attempts,0);
        await page.getByRole('button',{name:'Choose a time and request a new code'}).click();
        await page.getByLabel('Date',{exact:true}).fill('2030-01-07');await page.getByRole('button',{name:'Find available times'}).click();
        await expect(chosenTime).toHaveValue('');[chosenStart]=await chosenTime.selectOption({index:2});
        await page.getByLabel('Email',{exact:true}).fill('fixture@example.invalid');
        await page.getByLabel('Phone (+94)',{exact:true}).fill('+94700000001');
        const proof=await sendCode();
        await expect(page.getByLabel('Email code')).toBeVisible();await audit('verify');
        const code=await readFile(join(mailbox,proof),'utf8');
        let dropBefore=true,dropAfter=true,delayedBody,delayedKey;
        await page.route('**/api/bookings',async route=>{
          const input=route.request().postDataJSON();
          assert.equal('attempt' in input||'rejected' in input,false);
          if(input.action==='hold'&&input.code&&dropBefore){dropBefore=false;delayedBody=input;delayedKey=route.request().headers()['idempotency-key'];await route.abort('failed');return;}
          if(input.action==='hold'&&input.code&&dropAfter){
            dropAfter=false;const response=await route.fetch();assert.equal(response.status(),201);
            await route.abort('failed');return;
          }
          await route.continue();
        });
        await page.getByLabel('Email code').fill(code);await page.keyboard.press('Tab');await page.keyboard.press('Enter');
        await expect(page.getByRole('status')).toContainText('Service unavailable');
        const firstUnknown=await saved();assert.equal(firstUnknown.rejected,false);
        assert.equal((await f.admin.query('select count(*)::int n from bookey_private.reservations')).rows[0].n,0);
        await page.reload();await expect(page.getByLabel('Email code')).toBeVisible();
        await expect(page.getByRole('button',{name:'Choose a time and request a new code'})).toHaveCount(0);
        assert.equal((await saved()).key===firstUnknown.key,true);
        assert.equal((await f.admin.query('select attempts from bookey_private.guest_challenges where id=$1',[proof])).rows[0].attempts,0);
        await page.getByLabel('Email code').fill(code);await page.getByRole('button',{name:'Verify and hold slot'}).click();
        await expect(page.getByRole('status')).toContainText('Service unavailable');
        const unknownIntent=await saved();assert.equal(unknownIntent.rejected,false);
        assert.equal(unknownIntent.key===firstUnknown.key,true);
        assert.equal(unknownIntent.start===chosenStart&&unknownIntent.proof===proof,true);
        assert.equal(unknownIntent.key!==expiredIntent.key,true);
        const rows=()=>f.admin.query('select id,expires_at,lower(span) as starts_at from bookey_private.reservations');
        const before=(await rows()).rows;assert.equal(before.length,1);
        assert.equal(new Date(before[0].starts_at).toISOString(),new Date(chosenStart).toISOString());
        const availability=await page.waitForResponse(r=>r.url().includes('/api/availability?'));
        const refreshed=await availability.json();
        assert.equal(refreshed.slots.find(s=>s.slot_start===chosenStart)?.occupancy,'held');
        assert.equal(JSON.stringify(await saved())===JSON.stringify(unknownIntent),true);
        await expect(page.getByRole('button',{name:'Verify and hold slot'})).toBeEnabled();
        await expect(page.getByRole('button',{name:'Choose a time and request a new code'})).toHaveCount(0);
        await page.reload();await expect(page.getByRole('heading',{name:'DEMO quote'})).toBeVisible();
        const late=await ctx.request.post(url+'/api/bookings',{headers:{'Idempotency-Key':delayedKey},data:delayedBody});
        assert.equal(late.status(),201);assert.equal((await late.json()).booking.id===before[0].id,true);
        assert.deepEqual((await rows()).rows,before);
        assert.equal((await f.admin.query('select attempts from bookey_private.guest_challenges where id=$1',[proof])).rows[0].attempts,0);
        await expect(page.getByText('Due at venue',{exact:true})).toBeVisible();await audit('quote');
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
