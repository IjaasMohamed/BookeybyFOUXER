import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {company} from '../../src/config/company.ts';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {withTestDatabase,migrateAndSeed} from '../db/fixture.mjs';
import {accountingFixture} from '../db/accounting-fixture.mjs';
import {installClock,hold,holdArgs} from '../db/booking-helpers.mjs';
import {invoicePortal,createInvoiceBookingFixture} from './subscription-portal.mjs';
import {withMockAuth} from './mock-auth.mjs';
import {productionServer} from './production-server.mjs';

const notice=page=>page.getByRole('complementary',{name:'Past-due subscription'});
const panel=page=>page.locator('.business-subscription');
async function contacts(region){
 const links=await region.locator('.company-links a').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('href')));
 assert.ok([company.tel,company.whatsapp,company.mailto,company.website].every(value=>links.includes(value)),
  'approved support contacts are present');
}
async function capture(page){
 const card=notice(page);
 await contacts(card);
 for(const [layout,width,height] of [['mobile',360,800],['desktop',1440,1000]]){
  await page.setViewportSize({width,height});
  for(const theme of ['dark','light']){
   await page.getByLabel('Light theme',{exact:true}).setChecked(theme==='light');
   await expect(page.locator('html')).toHaveCSS('color-scheme',theme);
   await card.scrollIntoViewIfNeeded();
   assert.ok(await card.evaluate(el=>el.scrollWidth<=el.clientWidth && document.documentElement.scrollWidth<=innerWidth));
   const audit=await new AxeBuilder({page}).include('.subscription-notice')
    .withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
   assert.deepEqual(audit.violations.map(issue=>issue.id),[]);
   const dir=process.env.BOOKEY_ACCOUNTING_CAPTURE;
   if(dir){
    await mkdir(dir,{recursive:true});
    // Mask the original value boxes only, leaving the channel labels readable.
    const links=card.locator('.company-links a');
    await links.evaluateAll(nodes=>nodes.forEach(link=>{
     const value=document.createElement('bdi');
     const text=link.lastChild;
     if(text.nodeType!==Node.TEXT_NODE)throw Error('Cannot mask support details');
     text.replaceWith(value);
     value.append(text);
    }));
    const values=links.locator('bdi');
    try{
     await expect(values).toHaveCount(4);
     const labels=await links.locator('span').allTextContents();
     assert.deepEqual(labels,['Phone','WhatsApp','Email','Website']);
     await card.screenshot({path:join(dir,layout+'-'+theme+'.jpg'),quality:80,animations:'disabled',
      mask:[values],maskColor:'#637387'});
    }finally{
     await values.evaluateAll(nodes=>nodes.forEach(value=>value.replaceWith(value.textContent)));
    }
   }
  }
 }
}

test('owner workspace reconciles the overdue amount during active grace, clears it and preserves manual status',
 {timeout:120000},async()=>withTestDatabase(async f=>{
  await migrateAndSeed(f.admin);await installClock(f.admin);
  await f.admin.query('grant bookey_portal,bookey_gateway to '+f.login);
  await withMockAuth(f.admin,auth=>productionServer(f.apiConfig,'',async url=>{
   const api=invoicePortal(url),admin=(await api.signIn(auth.email,auth.password)).cookie;
   const north=await api.register(admin,'North'),south=await api.register(admin,'South');
   const prior=await createInvoiceBookingFixture(api.call,north,admin);
   const {a,b,clearA,voidB}=await accountingFixture(f,north.business,south.business,async business=>{
    const response=await api.call({action:'billingStatement',business},business===north.business?north.cookie:south.cookie);
    assert.equal(response.status,200);
    return response.data;
   });
   await f.admin.query("update bookey_test_meta.clock set at='2031-01-03T03:00Z'");
   const browser=await chromium.launch({executablePath:chromiumPath()});
   const errors=[];
   let failures=0;
   async function failStatement(route){
    if(route.request().postDataJSON().action!=='billingStatement')return route.continue();
    failures++;
    await route.fulfill({status:503,json:{error:'Synthetic statement outage'}});
   }
   async function login(user,outage=false){
    const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce'});
    const page=await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror',e=>errors.push(e.name));
    page.on('console',e=>{
     if(e.type()==='error' && !(failures && e.location().url===url+'/api/portal' && e.text().includes('503')))errors.push('console error');
    });
    if(outage)await page.route('**/api/portal',failStatement);
    await page.goto(url+'/business');
    await page.getByLabel('Email',{exact:true}).fill(user.email);
    await page.getByLabel('Password',{exact:true}).fill(user.password);
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await expect(page.getByRole('heading',{name:'My venues'})).toBeVisible();
    return page;
   }
   const balance=page=>panel(page).locator('dt').filter({hasText:'Subscription balance'}).locator('..').locator('dd');
   async function checkOwner(page,amount,total,foreign){
    await expect(panel(page).locator('summary')).toBeVisible();
    assert.equal(await panel(page).evaluate(el=>el.open),false);
    await expect(notice(page).getByRole('status')).toHaveText('LKR '+amount+' overdue');
    await expect(notice(page)).toContainText(/December 2030 · Due 0?2 Jan 2031/);
    await expect(notice(page)).not.toContainText('January 2031');
    await panel(page).locator('summary').press('Enter');
    await expect(balance(page)).toHaveText('LKR '+total);
    await expect(panel(page)).toContainText('December 2030 · Overdue');
    await expect(panel(page)).toContainText('January 2031 · Partially paid');
    for(const invoice of foreign)await expect(panel(page)).not.toContainText(invoice.number);
   }
   async function refresh(page,amount,status){
    await panel(page).getByRole('button',{name:'Refresh statement'}).click();
    await expect(balance(page)).toHaveText('LKR '+amount);
    await expect(panel(page)).toContainText('December 2030 · '+status);
    await expect(notice(page)).toHaveCount(0);
   }
   try{
    const first=await login(north,true),second=await login(south);
    const unavailable=first.getByRole('alert').filter({hasText:'Subscription status is unavailable'});
    async function recover(){
     await expect(unavailable).toBeVisible();
     await expect(notice(first)).toHaveCount(0);
     await expect(balance(first)).toHaveCount(0);
     await first.unroute('**/api/portal',failStatement);
     await first.getByRole('button',{name:'Retry subscription status'}).press('Enter');
     await expect(notice(first).getByRole('status')).toHaveText('LKR 500.00 overdue');
     await expect(unavailable).toHaveCount(0);
    }
    await expect(unavailable).toBeVisible();
    assert.equal(await panel(first).evaluate(el=>el.open),false);
    const audit=await new AxeBuilder({page:first}).include('.subscription-notice').analyze();
    assert.deepEqual(audit.violations.map(issue=>issue.id),[]);
    await recover();
    await expect(notice(first)).toBeVisible();
    await capture(first);
    await checkOwner(first,'500.00','3,700.00',b);
    await checkOwner(second,'2,100.00','3,100.00',a);
    await first.route('**/api/portal',failStatement);
    await panel(first).getByRole('button',{name:'Refresh statement'}).click();
    await recover();
    assert.equal(failures,2);
    for(const [owner,foreign] of [[north,south],[south,north]]){
     const workspace=await api.call({action:'workspace'},owner.cookie);
     assert.ok(workspace.data.length===1 && workspace.data[0].id===owner.business && workspace.data[0].status==='active');
     assert.equal((await api.call({action:'billingStatement',business:foreign.business},owner.cookie)).status,403);
    }
    const params=new URLSearchParams({resource:prior.resource,date:'2031-01-06',configured:'1'});
    const response=await fetch(url+'/api/availability?'+params,{signal:AbortSignal.timeout(8000)});
    assert.equal(response.status,200);
    assert.ok((await response.json()).slots.some(slot=>slot.occupancy==='free'));
    const claim=await hold(f.admin,holdArgs({resource:prior.resource,start:'2031-01-06T06:30Z',slots:1}));
    assert.ok(claim.id);
    assert.equal((await api.call({action:'lifecycle',business:north.business,target:'past_due',reason:'DEMO manual status'},admin)).status,200);
    await first.setViewportSize({width:360,height:800});
    await first.reload();
    const flag=first.getByText('Account past due. Contact support.',{exact:true});
    await expect(flag).toBeVisible();
    await checkOwner(first,'500.00','3,700.00',b);
    await expect(flag.locator('..').locator('.company-links')).toHaveCount(1);
    await contacts(flag.locator('..'));
    await clearA();
    await refresh(first,'3,200.00','Paid');
    await expect(flag).toBeVisible();
    await expect(flag.locator('..').locator('.company-links')).toHaveCount(1);
    await expect(notice(second).getByRole('status')).toHaveText('LKR 2,100.00 overdue');
    await voidB();
    await refresh(second,'1,000.00','Void');
    await first.reload();
    await panel(first).locator('summary').press('Enter');
    await expect(balance(first)).toHaveText('LKR 3,200.00');
    await expect(notice(first)).toHaveCount(0);
    assert.equal((await api.call({action:'lifecycle',business:south.business,target:'past_due',reason:'DEMO manual status'},admin)).status,200);
    await second.reload();
    const manual=second.getByText('Account past due. Contact support.',{exact:true});
    await expect(manual).toBeVisible();
    await contacts(manual.locator('..'));
    await panel(second).locator('summary').press('Enter');
    await expect(balance(second)).toHaveText('LKR 1,000.00');
    await expect(notice(second)).toHaveCount(0);
    const staff=await login({email:'staff@example.invalid',password:auth.password});
    await expect(staff.getByLabel('Selected business')).toBeVisible();
    await expect(panel(staff)).toHaveCount(0);
    await expect(notice(staff)).toHaveCount(0);
    assert.equal((await f.admin.query('select amount_minor from bookey_private.payment_entries where booking_id=$1',[prior.booking])).rows[0].amount_minor,'10000');
    assert.deepEqual(errors,[]);
   }finally{await browser.close();}
  },auth.bindings));
 }));
