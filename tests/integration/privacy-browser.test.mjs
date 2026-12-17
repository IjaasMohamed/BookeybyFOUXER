import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {customerFixture} from './customer-fixture.mjs';
import {invoicePortal} from './subscription-portal.mjs';
import {id} from '../db/policy-matrix.mjs';
import drafts from '../../src/i18n/drafts.json' with {type:'json'};

const dir=process.env.BOOKEY_PRIVACY_CAPTURE;
const sharp=createRequire(createRequire(import.meta.url).resolve('next/package.json'))('sharp');
const button=(p,name)=>p.getByRole('button',{name,exact:true});
const press=(p,name)=>button(p,name).press('Enter');
const label=(p,name)=>p.getByLabel(name,{exact:true});
async function inspect(p,selector,name,heading){
 const panel=p.locator(selector);
 await panel.waitFor();
 for(const lang of ['si','ta','en']){
  await p.locator('.language-menu').selectOption(lang);
  await expect(p.locator('html')).toHaveAttribute('lang',lang);
  await expect(panel).toContainText(lang==='en'?heading:drafts[heading][lang==='si'?0:1]);
  for(const width of [360,1440])for(const theme of ['light','dark']){
   await p.setViewportSize({width,height:width===360?800:1000});
   await p.locator('#light-theme').setChecked(theme==='light');
   await expect(p.locator('html')).toHaveCSS('color-scheme',theme);
   const fit=await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1);
   assert.ok(fit,name+' fit '+lang+' '+width);
   const axe=await new AxeBuilder({page:p}).include(selector).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
   if(axe.violations.length)console.log(name,lang,width,axe.violations.map(v=>v.id));
   assert.equal(axe.violations.length,0);
   if(dir){
    await mkdir(dir,{recursive:true});
    const mask=panel.locator('code,canvas,input:not([type=checkbox]),select,.booking-reference,[data-sensitive],.ticket-qr,a[href^="mailto:"],a[href^="tel:"],.policy-review details p');
    await sharp(await panel.screenshot({animations:'disabled',mask:[mask],maskColor:'#677489'}))
     .webp({quality:62}).toFile(join(dir,[name,lang,width,theme].join('-')+'.webp'));
   }
  }
 }
 console.log(name,'12 axe and fit checks across three languages, two widths and two themes');
}

test('WO09B production browser with local identity and delivery',{timeout:380000},()=>customerFixture(async({url,db,auth,mail,mailbox})=>{
 const browser=await chromium.launch({executablePath:chromiumPath()});
 const ctx=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce',timezoneId:'Asia/Colombo'});
 ctx.setDefaultTimeout(14000);
 const p=await ctx.newPage(),admin=await ctx.newPage();
 const email='demo@example.invalid',password=randomUUID();
 let stage='review';
 try{
  await db.query('insert into bookey_privacy.rehearsal values(true)');
  const {signIn,call}=invoicePortal(url);
  const {cookie}=await signIn(auth.email,auth.password);
  await ctx.addCookies([{name:'bookey_portal',value:cookie.slice(cookie.indexOf('=')+1),url,httpOnly:true}]);
  await admin.goto(url+'/admin');
  await press(admin,'Review drafts');
  const booking=admin.locator('.policy-review details').filter({hasText:'booking · v1'});
  await booking.locator('summary').press('Enter');
  await inspect(admin,'.policy-review','drafts','Review drafts');
  await press(booking,'Approve demo');await press(booking,'Publish demo');
  await expect(booking.locator('summary')).toContainText('published');
  const policy=async request=>{
   const r=await call({action:'privacy',request},cookie);assert.equal(r.status,200,request.cmd);
  };
  const publish=async(kind,version)=>{
   for(const cmd of ['approved','published'])await policy({cmd,kind,version});
  };
  stage='legal';
  await p.goto(url+'/legal');await expect(p.locator('#booking')).toContainText('v1');
  await expect(p.locator('#privacy')).toContainText('Awaiting approval');
  await inspect(p,'main','legal','Booking terms');
  stage='booking';
  async function book(n){
   const contact='visitor'+n+'@example.invalid';
   stage='booking '+n;await p.goto(url+'/reserve?resource='+id(3,n));
   await label(p,'Date').fill('2030-01-07');await press(p,'Find available times');
   await label(p,'Start time (Colombo)').selectOption({label:n===1?'08:00':'10:00'});
   await label(p,'Email').fill(contact);await label(p,'Phone (+94)').fill('+9470000000'+n);
   const delivery=p.waitForResponse(r=>r.url().endsWith('/api/guest-code'));
   await press(p,'Send verification code');
   const {proof}=await (await delivery).json();
   await label(p,'Email code').fill(await readFile(join(mailbox,proof),'utf8'));
   await press(p,'Verify and hold slot');
   await expect(p.locator('.hold-receipt')).toContainText('Booking terms · v'+n);
   await expect(button(p,'Confirm pay-at-venue booking')).toBeDisabled();
   await label(p,'I agree to these booking terms').press('Space');
   await press(p,'Confirm pay-at-venue booking');
   await expect(p.locator('.booking-ticket')).toContainText('Booking terms · v'+n);
   return p.getByRole('link',{name:'Manage booking',exact:true}).getAttribute('href');
  }
  const old=await book(1);
  await policy({cmd:'draft',kind:'booking',version:1,body:'DEMO fictional terms, second edition.',material:true});
  await publish('booking',2);await book(2);
  await p.goto(url+old);await expect(p.locator('.booking-ticket')).toContainText('Booking terms · v1');
  await p.locator('.privacy summary').press('Enter');
  await inspect(p,'.booking-ticket .privacy','guest','Guest booking export');
  stage='account';
  await p.goto(url+'/account');await press(p,'Create account');
  await label(p,'Email').fill(email);await label(p,'New password (12 or more characters)').fill(password);
  await press(p,'Create account');await label(p,'Account code').waitFor();
  await label(p,'Account code').fill(mail.get(email).code);await press(p,'Verify email');
  await press(p,'Profile');await label(p,'Display name').fill('=DEMO Player');await press(p,'Save profile');
  await p.getByText('Profile saved.').waitFor();
  await press(p,'Privacy & updates');
  await label(p,'Marketing updates').check();await press(p,'Save choices');
  await p.getByText('Choices saved').waitFor();
  await expect(label(p,'Marketing updates')).toBeChecked();
  await label(p,'Marketing updates').press('Space');await expect(label(p,'Marketing updates')).not.toBeChecked();
  const change=p.waitForResponse(r=>r.url().endsWith('/api/customer')&&r.request().postDataJSON().action==='preferences');
  await press(p,'Save choices');assert.equal((await (await change).json()).updates,false);
  await expect(label(p,'Optional analytics')).not.toBeChecked();
  stage='file';
  await press(p,'Export my data');await press(p,'Prepare file');
  const event=p.waitForEvent('download');await press(p,'Download once');
  const d=await event;
  const bytes=await readFile(await d.path());await d.delete();
  const parsed=JSON.parse(bytes);
  assert.equal(parsed.profile.name,'=DEMO Player');assert.equal(parsed.choices.find(x=>x.purpose==='marketing').agreed,false);
  assert.ok(!/staff|otp|hash|token|@|secret/i.test(bytes.toString()));
  console.log('Actual browser JSON digest',createHash('sha256').update(bytes).digest('hex'));
  await expect(p.locator('.privacy')).toContainText('issued');
  stage='review request';
  await press(p,'Delete my account');
  await button(p,'Request deletion review').waitFor();
  await inspect(p,'.account-panel','preferences','Privacy & updates');
  await press(p,'Request deletion review');
  await expect(p.locator('.privacy')).toContainText('pending');
  stage='blocked';
  await press(admin,'Refresh status');
  await press(admin,'Review and process demo');
  await expect(admin.locator('.privacy')).toContainText('Retention unset');
  await press(p,'Refresh status');await expect(p.locator('.privacy')).toContainText('blocked');
  await inspect(admin,'.privacy','queue','Privacy requests');
  stage='completion';
  await policy({cmd:'draft',kind:'retention',body:'DEMO profile, after settlement only.',days:0,version:1,material:true});
  await publish('retention',2);
  await press(admin,'Review and process demo');await expect(admin.locator('.privacy')).toContainText('completed');
  await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await button(p,'Sign in').waitFor();
  assert.ok(!await p.getByText('=DEMO Player').count());
  await p.locator('.install summary').press('Enter');
  await press(p,'Enable offline page');
  await p.getByText('Offline page ready',{exact:true}).waitFor();
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await ctx.setOffline(true);await p.reload({waitUntil:'domcontentloaded'});
  await expect(p.locator('main')).not.toContainText('=DEMO Player');
  await ctx.setOffline(false);await p.goto(url+'/account');await button(p,'Sign in').waitFor();
  assert.ok(await p.evaluate(async()=>!(await Promise.all((await caches.keys()).map(async k=>
   (await (await caches.open(k)).keys()).some(r=>/\/(api|account|manage|ticket|admin)(\/|$)/.test(new URL(r.url).pathname))))).some(Boolean)));
  console.log('Keyboard, corrected profile, withdrawn preference, issued file, pending → blocked → completed, revoked session, offline and reconnect passed.');
 }catch(e){
  console.error('Synthetic stage',stage,e.stack?.match(/privacy-browser.test.mjs:\d+/)?.[0]??'',e.name);
  throw Error('Privacy browser assertion failed');
 }finally{await browser.close();}
}));
