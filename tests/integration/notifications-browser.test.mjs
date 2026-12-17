import {createClient} from '@supabase/supabase-js';
import {invoicePortal,createInvoiceBookingFixture} from './subscription-portal.mjs';
import {MockTransport,tick} from '../../scripts/notification-worker.mjs';
import {refundFixture} from '../db/refund-review.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {customerFixture} from './customer-fixture.mjs';
import {unit,business,venue} from '../db/community-helpers.mjs';

test('WO08B production browser, synthetic visits, MockAuth and MockCustomerMail',{timeout:480000},async()=>
 customerFixture(async({fixture,db,url,auth,mail})=>{
 await db.query("insert into bookey_mail.rehearsal values(true)");
 const api=invoicePortal(url),adminCookie=(await api.signIn(auth.email,auth.password)).cookie;
 const call=async(input,cookie=adminCookie,status=200)=>{
  const response=await api.call(input,cookie);
  assert.equal(response.status,status,input.action+' incorrect status');
  return response.data;
 };
 const authUrl=auth.bindings.NEXT_PUBLIC_SUPABASE_URL;
 assert.equal(new URL(authUrl).hostname,'127.0.0.1');
 const provider=createClient(authUrl,auth.bindings.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 async function agent(){
  const id=randomUUID(),email=id+'@example.invalid';
  assert.ok(!(await provider.auth.admin.createUser({id,email,password:auth.password,email_confirm:true})).error);
  await call({action:'assignPlatform',user:id,email,role:'support',revision:0,reason:'DEMO roster',operation:randomUUID()});
  return {id,email,cookie:(await api.signIn(email,auth.password)).cookie};
 }
 const old=await agent(),next=await agent();
 const first=await refundFixture(fixture);
 const browser=await chromium.launch({executablePath:chromiumPath()});
 const dir=process.env.BOOKEY_NOTIFICATIONS_CAPTURE;
 const sharp=dir?createRequire(createRequire(import.meta.url).resolve('next/package.json'))('sharp'):null;
 if(dir)await mkdir(dir,{recursive:true});
 const email='player@example.invalid',password=randomUUID(),secrets=[email,password,first.token,auth.password,old.email,next.email];
 const observed=[],errors=[];
 let stage='entry',count=0;
 const button=(page,name)=>page.getByRole('button',{name,exact:true});
 const press=async(page,name)=>{stage=name;await button(page,name).first().press('Enter');};
 const label=(p,name)=>p.getByLabel(name,{exact:true});
 async function open(path){
  const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce'});
  await context.route('**/*',route=>{
   if(new URL(route.request().url()).origin===url)return route.continue();
   errors.push('external request');return route.abort();
  });
  const p=await context.newPage();p.setDefaultTimeout(16000);
  p.on('console',m=>{observed.push(m.text());if(m.type()==='error')errors.push('console');});p.on('request',r=>observed.push(r.url()));p.on('pageerror',()=>errors.push('runtime'));
  await p.goto(url+path);return p;
 }
 async function login(path,address){
  const p=await open(path);
  await label(p,'Email').fill(address);await label(p,'Password').fill(auth.password);
  await press(p,'Sign in');await button(p,'Sign out').waitFor();return p;
 }
 async function capture(page,region,name){
  stage=name;
  const selector=region;
  const panel=page.locator(selector);
  await panel.waitFor();
  for(const [size,width,height] of [['mobile',360,800],['desktop',1440,1000]]){
   await page.setViewportSize({width,height});
   for(const theme of ['dark','light']){
    await label(page,'Light theme').setChecked(theme==='light');
    await expect(page.locator('html')).toHaveCSS('color-scheme',theme);
    assert.ok(await panel.evaluate(el=>matchMedia('(prefers-reduced-motion: reduce)').matches&&el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
    const axe=await new AxeBuilder({page}).include(selector).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(axe.violations.map(x=>x.id),[]);
    if(dir)await sharp(await panel.screenshot({animations:'disabled',maskColor:'#62728a',
     mask:[panel.locator('[data-sensitive],input[type=password],input[name=reason]')]}))
     .webp({quality:58}).toFile(join(dir,[name,size,theme].join('-')+'.webp'));
    count++;
   }
  }
 }
 try{
  const user=await open('/account');
  await press(user,'Create account');await label(user,'Email').fill(email);
  await label(user,'New password (12 or more characters)').fill(password);
  await press(user,'Create account');await label(user,'Account code').waitFor();
  const code=mail.get(email).code;secrets.push(code);
  await label(user,'Account code').fill(code);await press(user,'Verify email');await button(user,'Privacy & updates').waitFor();
  await user.evaluate(({id,token})=>sessionStorage.setItem('bookey-ticket-'+id,JSON.stringify({id,token})),{id:first.booking,token:first.token});
  await user.goto(url+'/ticket?id='+first.booking);
  await user.getByRole('link',{name:'Add this booking to my account'}).press('Enter');
  await press(user,'Add this booking to my account');await user.getByText('Booking saved to your account.').waitFor();
  await press(user,'Privacy & updates');
  const inbox=user.locator('.inbox');
  await expect(inbox).toContainText('1 unread');await expect(inbox).toContainText('email · disabled');
  await capture(user,'.inbox','customer');
  await press(inbox,'Mark read');await expect(inbox).toContainText('0 unread');
  await press(inbox,'View booking');await user.getByText('Your booking ticket').waitFor();
  const share=await user.getByRole('link',{name:'Open WhatsApp composer'}).getAttribute('href');
  assert.equal(new URL(share).hostname,'wa.me');assert.ok(!share.includes(first.booking)&&!share.includes(first.token));
  const requests=user.locator('.requests');
  await requests.locator('summary').press('Enter');
  await label(requests,'How can we help?').fill('DEMO reschedule question');
  await press(requests,'Open support request');await expect(requests).toContainText('Request opened.');
  const [row]=await call({action:'caseQueue'});
  const assign=(user,revision)=>call({action:'assignCase',caseId:row.id,revision,user,operation:randomUUID(),reason:'DEMO handoff'});
  await assign(old.id,0);
  const support=await login('/admin',old.email);
  await press(support,'Open case 1');
  const detail=support.locator('.support-case');
  await label(detail,'Case message').fill('DEMO staff eyes only');await press(detail,'Save case message');
  await expect(detail.locator('blockquote')).toContainText('DEMO staff eyes only',{timeout:9000});
  await detail.getByRole('combobox',{name:'Visibility',exact:true}).selectOption('reply');
  await label(detail,'Case message').fill('DEMO check the move options');
  await press(detail,'Save case message');
  await expect(label(detail,'Case message')).toHaveValue('');
  await expect(requests).toContainText('DEMO check the move options',{timeout:12000});
  await expect(requests).not.toContainText('staff eyes only');
  await capture(user,'.requests','request');await capture(support,'.support-case','assigned');
  await assign(next.id,1);
  await call({action:'caseDetail',caseId:row.id},old.cookie,403);
  await call({action:'messages',request:{cmd:'comment',body:'DEMO denied',kind:'reply',revision:1,id:row.id}},old.cookie,403);
  await expect(detail).toHaveCount(0,{timeout:10000});
  assert.equal((await call({action:'caseDetail',caseId:row.id},next.cookie)).messages.length,2);
  console.log('Open case reassigned. Previous read and write denied, view cleared, requester saw only reply.');
  const tenant=await login('/business','tenant@example.invalid');
  await tenant.getByRole('combobox',{name:'Selected venue',exact:true}).selectOption(venue);
  await tenant.getByText('Notifications and support',{exact:true}).press('Enter');
  await press(user,'Privacy & updates');
  const businessInbox=tenant.locator('.inbox');
  const review=async amount=>{
   for(const panel of [inbox,businessInbox]){
    await press(panel,'Refresh inbox');
    const prompt=panel.locator('.refund-review');
    if(amount){
     await expect(prompt).toContainText('LKR '+amount+'.00 requires offline refund review. Bookey has not sent a refund.');
     await expect(prompt).toHaveCount(1);
    }else await expect(prompt).toHaveCount(0,{timeout:9000});
   }
  };
  await first.pay(455000,'collection');await review(null);
  await first.move();await review('2,250');
  await capture(user,'.inbox','refund-customer');
  await first.pay(225000);await review(null);
  await first.cancel();await review('2,300');
  await first.pay(100000);await review('1,300');
  await capture(tenant,'.inbox','refund-owner');
  await first.pay(130000);await review(null);
  for(const panel of [inbox,businessInbox]){
   await expect(panel).toContainText('Booking cancelled');await expect(panel).toContainText('Booking moved');
  }
  await tenant.getByText('Notifications and support',{exact:true}).press('Enter');
  console.log('Claimant and owner review LKR 2250 / clear / 2300 / 1300 / clear. Both booking changes retained.');
  const owner=await api.register(adminCookie,'Notification Club');
  const registered=await createInvoiceBookingFixture(api.call,owner,adminCookie);
  const plan=randomUUID(),period='2030-12';
  await call({action:'saveBillingPlan',plan,operation:randomUUID(),expectedRevision:0,effectiveMonth:'2028-01',
   name:'DEMO Monthly',monthlyAmount:'3500.00',dueDays:7,graceDays:3});
  const assignment={business:owner.business,plan,effectiveOn:'2030-12-01',partialMonth:'full_month'};
  const planReview=await call({action:'reviewBillingAssignment',...assignment});
  await call({action:'assignBillingPlan',...assignment,review:planReview.review,operation:randomUUID()});
  const draft=await call({action:'billingDraft',business:owner.business,period});
  await db.query("insert into bookey_mail.mock_routes values('sms','MockOnce')");
  const issued=await call({action:'issueBillingInvoice',business:owner.business,period,operation:randomUUID(),review:draft.review});
  await call({action:'recordSubscription',invoice:issued.id,operation:randomUUID(),occurredOn:issued.issueOn,
   amount:'50.00',method:'bank_transfer',reference:'DEMO settlement'});
  const MockOnce=new MockTransport('MockOnce','reject');
  assert.deepEqual(await tick(db,{MockOnce}),['failed','failed']);
  assert.equal(MockOnce.effects.length,0);
  const businessPage=await open('/business');secrets.push(owner.password,owner.email);
  await label(businessPage,'Email').fill(owner.email);await label(businessPage,'Password').fill(owner.password);await press(businessPage,'Sign in');
  await businessPage.getByText('Notifications and support',{exact:true}).press('Enter');
  const centre=businessPage.locator('.inbox');
  await centre.getByRole('combobox',{name:'Show updates',exact:true}).selectOption('invoice');
  await expect(centre).toContainText('Invoice payment');await expect(centre).toContainText('sms · failed');
  await press(centre,'Mark all read');await expect(centre).toContainText('0 unread');
  await capture(businessPage,'.inbox','business');
  await press(centre,'View invoice');await expect(centre.locator('.subscription-invoice')).toContainText(issued.number);
  await centre.getByRole('combobox',{name:'Show updates',exact:true}).selectOption('booking');await press(centre,'View booking');
  await expect(centre).toContainText('Booking details');
  await call({action:'billingInvoice',invoice:issued.id},old.cookie,403);
  await call({action:'bookingDetail',venue:registered.venue,booking:registered.booking},old.cookie,403);
  console.log('Invoice issue and payment, failed Mock, mark all read and scoped invoice and booking passed.');
  const admin=await login('/admin',auth.email);
  await press(admin,'Check worker');await expect(admin.locator('.delivery')).toContainText('sms · failed');
  await capture(admin,'.delivery','health');
  const controls=admin.locator('.platform-controls');
  await controls.getByRole('combobox',{name:'Business and audience',exact:true}).selectOption(business);
  await controls.getByRole('combobox',{name:'Listing to review',exact:true}).selectOption(venue);
  const editor=controls.locator('.editor');
  const guest=await open('/');
  for(const [placement,path] of [['home','/'],['destination','/venue/'+unit]]){
   await editor.getByRole('combobox',{name:'Placement',exact:true}).selectOption(placement);
   const title='DEMO evening games '+placement;
   await label(editor,'Spotlight text').fill(title);
   await press(editor,'Save spotlight draft');await expect(editor).toContainText('Spotlight preview');
   await guest.goto(url+path);await expect(guest.locator('.editorial')).toHaveCount(0);
   if(placement==='home')await capture(admin,'.editor','editor');
   await press(editor,'Publish spotlight');await expect(editor).toContainText('Published preview');
   await guest.reload();await expect(guest.locator('.editorial')).toContainText(title);
   if(placement==='home')await capture(guest,'.editorial','public');
   await press(editor,'Archive spotlight');await expect(button(editor,'Archive spotlight')).toHaveCount(0);
   const refreshed=guest.waitForResponse(r=>r.url().includes('/api/editorial'));
   await guest.reload();await refreshed;await expect(guest.locator('.editorial')).toHaveCount(0);
  }
  await db.query("update bookey_test_meta.clock set at='2030-01-07T02:30Z'");
  const panel=controls.locator('.notice-controls');
  await label(panel,'Visible from (UTC)').fill('2030-01-07T02:00');
  await label(panel,'Visible until (UTC)').fill('2030-01-07T03:00');
  await label(panel,'Announcement text').fill('DEMO today only');
  await label(panel,'Draft reason').fill('DEMO window');await press(panel,'Save draft');
  await label(panel,'Publication reason').fill('DEMO approved');await press(panel,'Publish preview');
  await expect(panel).toContainText('Published message');await capture(admin,'.notice-controls','window');
  await expect(tenant.locator('.business-updates')).toContainText('DEMO today only',{timeout:12000});
  await db.query("update bookey_test_meta.clock set at='2030-01-07T03:00Z'");
  await expect(tenant.locator('.business-updates')).toHaveCount(0,{timeout:12000});
  assert.deepEqual(errors,[]);
  assert.ok(!observed.some(line=>secrets.some(s=>line.includes(s))));
  console.log('Home and destination preview, publish, archive and audience expiry passed. External requests 0. Sensitive URL or console matches 0.');
  console.log('Keyboard, reduced motion, overflow and axe checks passed for '+count+' screen variants.');
 }catch(error){
  console.log('Failed stage '+stage);
  throw error;
 }finally{await browser.close();}
}));
