import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {id} from '../db/policy-matrix.mjs';
import {customerFixture} from './customer-fixture.mjs';

test('WO07A private customer journey • production build, MockAuth, MockCustomerMail and guest MockMailbox',{timeout:420000},async()=>
 customerFixture(async({url,db,mail,mailbox})=>{
 const browser=await chromium.launch({executablePath:chromiumPath()});
 const ctx=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce',acceptDownloads:true});
 const page=await ctx.newPage();page.setDefaultTimeout(14000);
 const email='player@example.invalid',password=randomUUID(),other='sibling@example.invalid';
 const secrets=[email,password,other],seen=[],leaks=[];
 let count=0,stage='start';
 const button=name=>page.getByRole('button',{name,exact:true});
 const press=async name=>{stage=name;await button(name).first().press('Enter');};
 const label=name=>page.getByLabel(name,{exact:true});
 const title=name=>page.getByRole('heading',{name,exact:true});
 const link=name=>page.getByRole('link',{name,exact:true});
 async function fill(name,value){
  secrets.push(value);await label(name).fill(value).catch(()=>{throw Error('Field unavailable');});
 }
 function observe(target){
  target.on('console',msg=>seen.push(msg.text()));
  target.on('pageerror',()=>leaks.push('runtime'));
  target.on('request',req=>seen.push(req.url()));
  target.on('response',res=>{
   if(res.url().endsWith('/api/customer')&&!res.headers()['cache-control']?.includes('no-store'))leaks.push('cache');
  });
 }
 observe(page);
 const capture=async(name,selector='main')=>{
  stage=name;
  const dir=process.env.BOOKEY_CUSTOMER_CAPTURE;
  if(dir)await mkdir(dir,{recursive:true});
  const sharp=dir?createRequire(createRequire(import.meta.url).resolve('next/package.json'))('sharp'):null;
  const region=page.locator(selector);
  for(const [size,width,height] of [['mobile',360,800],['desktop',1440,1000]]){
   await page.setViewportSize({width,height});
   for(const theme of ['dark','light']){
    await label('Light theme').setChecked(theme==='light');
    await expect(page.locator('html')).toHaveCSS('color-scheme',theme);
    assert.ok(await region.evaluate(el=>matchMedia('(prefers-reduced-motion: reduce)').matches&&el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth));
    const audit=await new AxeBuilder({page}).include(selector).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(audit.violations.map(row=>row.id),[]);
    if(dir)await sharp(await region.screenshot({animations:'disabled',
     maskColor:'#62728a',mask:[region.locator('input:not([type=checkbox]),.booking-reference,[data-testid="ticket-qr"],a[href^="mailto:"],a[href^="tel:"]')]}))
     .webp({quality:65}).toFile(join(dir,[name,size,theme].join('-')+'.webp'));
    count++;
   }
  }
 };
 const unavailable=async route=>{
  if(route.request().postDataJSON().action!=='session')return route.continue();
  return route.fulfill({status:503,headers:{'cache-control':'private, no-store'},json:{error:'Unavailable'}});
 };
 async function interruptSession(){
  await page.route('**/api/customer',unavailable);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await button('Retry session check').waitFor();
  await expect(title('Booking receipt')).toHaveCount(0);
  await expect(title('Demo player')).toHaveCount(0);
 }
 async function signup(address,record=false){
  await press('Create account');
  if(record)await capture('register');
  await fill('Email',address);await fill('New password (12 or more characters)',password);await press('Create account');
  await label('Account code').waitFor();
  if(record)await capture('verify');
  await fill('Account code',mail.get(address).code);await press('Verify email');await title('My bookings').waitFor();
 }
 async function reserve(time,number){
  stage='slots';
  await label('Date').fill('2030-01-07');await press('Find available times');
  await label('Start time (Colombo)').selectOption({label:time});
  await fill('Email','guest'+number+'@example.invalid');await fill('Phone (+94)','+9470000000'+number);
  const delivery=page.waitForResponse(r=>r.url().endsWith('/api/guest-code'));
  await press('Send verification code');
  const {proof}=await (await delivery).json();
  await fill('Email code',await readFile(join(mailbox,proof),'utf8'));
  const held=page.waitForResponse(r=>r.url().endsWith('/api/bookings')&&r.request().postDataJSON().action==='hold');
  await press('Verify and hold slot');
  const result=await (await held).json();assert.ok(result.manageToken);
  secrets.push(result.manageToken);
  await title('Your ten-minute hold').waitFor();
  return result.booking;
 }
 try{
  await page.goto(url+'/reserve?resource='+id(3,1));
  const first=await reserve('08:00',1);
  await press('Confirm pay-at-venue booking');await title('Your booking ticket').waitFor();
  const guestLink=await link('Manage booking').getAttribute('href');
  await capture('guest-ticket','.booking-ticket');
  await link('Add this booking to my account').press('Enter');
  await expect(title('Sign in')).toBeFocused();await capture('login');
  await signup(email,true);await title('Link this ticket?').waitFor();
  await capture('claim');
  const claims=[];
  const interrupt=async route=>{
   const d=route.request().postDataJSON();
   if(d.action!=='claim')return route.continue();
   claims.push(d.operation);
   if(claims.length===1){
    const committed=await route.fetch();
    assert.equal(committed.status(),200);
    return route.abort('failed');
   }
   return route.continue();
  };
  await page.route('**/api/customer',interrupt);
  await press('Add this booking to my account');await page.getByRole('alert').waitFor();
  await page.reload();await press('Add this booking to my account');
  await page.getByText('Booking saved to your account.').waitFor();
  assert.ok(claims.length===2&&claims[0]===claims[1]);
  await page.unroute('**/api/customer',interrupt);
  await button('Open ticket').waitFor();await capture('history');
  await press('Open ticket');await title('Booking receipt').waitFor();
  await capture('receipt');
  const download=page.waitForEvent('download');await press('Download receipt');
  const downloaded=JSON.parse(await readFile(await (await download).path(),'utf8'));
  assert.ok(downloaded.id===first.id&&downloaded.original.total===first.quote.total&&!JSON.stringify(downloaded).includes('manage'));
  await label('New date').fill('2030-01-07');await press('Find new times');
  await press('Review reschedule quote');await button('Move to selected time').waitFor();
  await capture('manage','.booking-management');
  await press('Move to selected time');await page.getByText('Booking moved.',{exact:true}).waitFor();
  const operation=()=>page.evaluate(()=>sessionStorage.getItem(Object.keys(sessionStorage).find(k=>k.startsWith('bookey-account-operation-'))));
  const pending=await operation();assert.ok(pending);
  await interruptSession();
  await capture('session-retry');
  await page.unroute('**/api/customer',unavailable);
  await press('Retry session check');await title('Booking receipt').waitFor();
  assert.ok(pending===await operation());
  await press('Back to bookings');
  await db.query('update public.price_rules set hourly_minor=hourly_minor+12000 where resource_id=$1',[first.resource]);
  await link('Rebook').press('Enter');await page.getByText(/New booking ·/).waitFor();
  assert.ok(page.url().includes(first.resource));
  const fresh=await reserve('11:00',2);
  assert.ok(fresh.id!==first.id&&fresh.quote.total>first.quote.total&&fresh.payment.collectedMinor===0);
  await page.getByRole('checkbox',{name:/Save this booking/}).check();
  await capture('rebook','.hold-receipt');
  await press('Confirm pay-at-venue booking');await title('Your booking ticket').waitFor();
  await link('Account').press('Enter');await expect(button('Open ticket')).toHaveCount(2);
  await page.goto(url+'/venue/'+id(3,2));await press('Save to favourites');await page.getByText(/Saved to favourites/).waitFor();
  await link('Account').press('Enter');await press('Favourites');await button('Remove favourite').waitFor();
  await capture('favourites');
  await db.query("update public.businesses set status='suspended' where id=$1",[id(1,2)]);
  await page.reload();await press('Favourites');await page.getByText('Venue unavailable').waitFor();
  await expect(page.locator('main a[href^="/venue/"]')).toHaveCount(0);
  await press('Remove favourite');await page.getByText(/Save a venue from/).waitFor();
  await press('Profile');await label('Display name').fill('Demo player');
  await fill('Phone (+94, optional)','+94700000007');await page.getByRole('combobox',{name:'Preferred language'}).selectOption('si');
  await page.getByRole('checkbox',{name:/Receive booking/}).check();await press('Save profile');await page.getByText('Profile saved.').waitFor();
  await capture('profile');
  await press('Privacy & updates');await press('Export my data');await capture('privacy');await press('Delete my account');
  await page.getByText(/Delete my account · Pending/).waitFor();
  await press('Security');await capture('security');
  const separate=await browser.newContext();const device=await separate.newPage();observe(device);
  await device.goto(url+'/account');await device.getByLabel('Email',{exact:true}).fill(email);
  await device.getByLabel('Password',{exact:true}).fill(password);await device.getByRole('button',{name:'Sign in',exact:true}).click();
  await device.getByRole('heading',{name:'Demo player'}).waitFor();
  await press('Sign out everywhere');await button('Sign in').waitFor();
  await device.reload();await device.getByRole('button',{name:'Sign in',exact:true}).waitFor();
  await separate.close();
  await signup(other);
  await expect(page.getByText(/No upcoming bookings/)).toBeVisible();
  await expect(title('Demo player')).toHaveCount(0);
  await page.goto(url+'/ticket?id='+first.id);
  await page.getByText(/Open the private manage link/).waitFor();
  await expect(title('Your booking ticket')).toHaveCount(0);
  // The second user must supply the private link explicitly to attempt a cross-account claim.
  await page.goto(url+guestLink.replace('/manage#','/ticket#'));await title('Your booking ticket').waitFor();
  await link('Add this booking to my account').press('Enter');await press('Add this booking to my account');
  await page.getByRole('alert').waitFor();await expect(button('Open ticket')).toHaveCount(0);
  await press('Dismiss');
  const side=await ctx.newPage();observe(side);
  const sideButton=name=>side.getByRole('button',{name,exact:true});
  async function loginAs(address){
   await side.getByLabel('Email',{exact:true}).fill(address);
   await side.getByLabel('Password',{exact:true}).fill(password);
   await sideButton('Sign in').click();await sideButton('Sign out').waitFor();
  }
  const save=page.getByRole('checkbox',{name:/Save this booking/});
  const confirm='Confirm pay-at-venue booking';
  const ownerOf=async id=>(await db.query('select actor from bookey_customer.claims where booking=$1',[id])).rows[0]?.actor;
  for(const change of [false,true]){
   stage='checkout after '+(change?'switch':'logout');
   await page.goto(url+'/reserve?rebook=1&resource='+first.resource);
   const held=await reserve(change?'14:00':'13:00',change?4:3);
   await save.check();
   await side.goto(url+'/account');
   await sideButton('Sign out').click();await sideButton('Sign in').waitFor();
   if(change)await loginAs(email);
   await page.getByText(/Your sign-in changed/).waitFor();
   await expect(button(confirm)).toBeDisabled();
   assert.equal((await db.query('select state from bookey_private.reservations where id=$1',[held.id])).rows[0].state,'held');
   assert.ok(!await ownerOf(held.id));
   if(change){
    await expect(save).toBeVisible();await expect(save).not.toBeChecked();
    await capture('checkout-switch','.hold-receipt');
    await save.check();
   }else{
    await expect(save).toHaveCount(0);await capture('checkout-guest','.hold-receipt');
    await press('Continue as guest');
   }
   await press(confirm);await title('Your booking ticket').waitFor();
   assert.ok((await ownerOf(held.id))===(change?await ownerOf(first.id):undefined));
   if(!change)await loginAs(other);
  }
  await link('Account').press('Enter');await press('Open ticket');await title('Booking receipt').waitFor();
  await interruptSession();
  await page.unroute('**/api/customer',unavailable);
  await sideButton('Sign out').click();await button('Sign in').waitFor();
  await expect(title('Booking receipt')).toHaveCount(0);
  await expect(title('Demo player')).toHaveCount(0);
  await side.close();
  console.log('PASS private session retry preserves operation and restores receipt, sign-out removes it, open checkout requires fresh guest or switched-account choice');
  await press('Forgot password?');await capture('recover');
  await fill('Email',other);await press('Send recovery code');await label('Account code').waitFor();await capture('reset');
  await fill('Account code',mail.get(other).code);await fill('New password (12 or more characters)',randomUUID());await press('Reset password');
  await button('Sign in').waitFor();
  assert.ok(await page.evaluate(async()=>!(await caches.keys()).length&&!Object.keys(sessionStorage).some(k=>k.startsWith('bookey-account-'))));
  assert.ok(seen.every(value=>!secrets.some(s=>value.includes(s)||value.includes(encodeURIComponent(s))))&&leaks.length===0);
  console.log('PASS private journey, keyboard and focus, lost response replay, scoped receipt, move, fresh quote, favourites, profile, logout-all, second account denied, recovery');
  console.log('PASS',count,'focused axe and fit checks, reduced motion, 360 and 1440 px, both themes, URL/console/cache inspection');
 }catch(e){
  // Do not include Playwright call arguments, intercepted traffic or form values.
  console.error('Failed stage',stage,e.stack?.match(/customer-browser.test.mjs:\d+/)?.[0]??'',e.name);
  if(e.code==='ERR_ASSERTION'&&Array.isArray(e.actual))console.error('axe rules',e.actual.filter(v=>/^[a-z-]+$/.test(v)));
  throw Error('Synthetic journey failed');
 }finally{await browser.close();}
}));
