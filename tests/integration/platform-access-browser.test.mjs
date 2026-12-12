import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {createClient} from '@supabase/supabase-js';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {withTestDatabase,migrateAndSeed} from '../db/fixture.mjs';
import {installClock} from '../db/booking-helpers.mjs';
import {invoicePortal,createInvoiceBookingFixture} from './subscription-portal.mjs';
import {withMockAuth} from './mock-auth.mjs';
import {productionServer} from './production-server.mjs';

const button=(page,name)=>page.getByRole('button',{name,exact:true});
const enter=(page,name)=>button(page,name).press('Enter');
const reason='DEMO coverage',day='2030-01-07',period='2030-12';
const role=(person,role,revision=0)=>({action:'assignPlatform',user:person.id,email:person.email,role,revision,reason,operation:randomUUID()});
async function capture(page,selector,name){
 const region=page.locator(selector);
 await expect(region).toBeVisible();
 assert.ok(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches));
 for(const [size,width,height] of [['mobile',360,800],['desktop',1440,1000]]){
  await page.setViewportSize({width,height});
  for(const theme of ['dark','light']){
   await page.getByLabel('Light theme',{exact:true}).setChecked(theme==='light');
   await expect(page.locator('html')).toHaveCSS('color-scheme',theme);
   await region.scrollIntoViewIfNeeded();
   assert.ok(await region.evaluate(el=>el.scrollWidth<=el.clientWidth&&document.documentElement.scrollWidth<=innerWidth),name+' fits '+size);
   const audit=await new AxeBuilder({page}).include(selector)
    .withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
   assert.deepEqual(audit.violations.map(issue=>issue.id),[]);
   const dir=process.env.BOOKEY_PLATFORM_CAPTURE;
   if(dir){
    await mkdir(dir,{recursive:true});
    await region.screenshot({path:join(dir,[name,size,theme].join('-')+'.jpg'),quality:80,animations:'disabled',
     mask:[region.locator('[data-sensitive]')],maskColor:'#637387'});
   }
  }
 }
}

test('WO06B-2 private onboarding, platform portal and live role boundaries',{timeout:180000},async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);
 await f.admin.query('grant bookey_portal,bookey_gateway to '+f.login);
 await withMockAuth(f.admin,auth=>productionServer(f.apiConfig,'',async url=>{
  const api=invoicePortal(url),admin=(await api.signIn(auth.email,auth.password)).cookie;
  const authUrl=auth.bindings.NEXT_PUBLIC_SUPABASE_URL;
  assert.equal(new URL(authUrl).hostname,'127.0.0.1');
  const privateAuth=createClient(authUrl,auth.bindings.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const provision=async label=>{
   const user={email:label+'@example.invalid',password:randomUUID()+randomUUID(),id:randomUUID()};
   const result=await privateAuth.auth.admin.createUser({...user,email_confirm:true});
   assert.ok(!result.error&&result.data.user.id===user.id);
   return user;
  };
  const finance=await provision('ledger'),first=await provision('first'),second=await provision('second');
  const request=async(input,cookie=admin,status=200)=>{
   const response=await api.call(input,cookie);
   assert.equal(response.status,status,input.action+' expected '+status+' got '+response.status);
   return response.data;
  };
  const north=await api.register(admin,'North'),south=await api.register(admin,'South');
  const {venue,booking}=await createInvoiceBookingFixture(api.call,north,admin);
  const foreign=await createInvoiceBookingFixture(api.call,south,admin,'DEMO South Courts');
  const business=north.business,plan=randomUUID();
  const terms={action:'saveBillingPlan',plan,operation:randomUUID(),expectedRevision:0,effectiveMonth:'2028-01',
   name:'DEMO Monthly',monthlyAmount:'3500.00',dueDays:7,graceDays:3};
  await request(terms);
  const assignment={business,plan,effectiveOn:'2030-12-01',partialMonth:'full_month'};
  const review=await request({action:'reviewBillingAssignment',...assignment});
  await request({action:'assignBillingPlan',...assignment,review:review.review,operation:randomUUID()});
  await request({action:'dispute',booking,reason:'DEMO North schedule'},north.cookie);
  await request({action:'dispute',booking:foreign.booking,reason:'DEMO South schedule'},south.cookie);
  const queue={action:'caseQueue'},cases=await request(queue);
  const one=cases.find(row=>row.business==='DEMO North'),two=cases.find(row=>row.business==='DEMO South');
  assert.equal(cases.length,2);
  const openView={action:'openView',business,reason,operation:randomUUID()};
  const assignCase=(item,user)=>({action:'assignCase',caseId:item.id,revision:item.revision,user,reason,operation:randomUUID()});
  const detail=caseId=>({action:'caseDetail',caseId});
  const root=(await request({action:'session'})).actor;
  await request({...role(first,'finance'),user:root},admin,403);
  await request({...role(first,'support'),email:second.email},admin,403);
  await request({...role(first,'support'),user:(await request({action:'session'},north.cookie)).actor,email:north.email},admin,403);
  const browser=await chromium.launch({executablePath:chromiumPath()});
  const errors=[];
  async function login(user){
   const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce'});
   const page=await context.newPage();page.setDefaultTimeout(12000);
   page.on('pageerror',e=>errors.push(e.name));
   await page.goto(url+'/admin');
   await page.getByLabel('Email',{exact:true}).fill(user.email);
   await page.getByLabel('Password',{exact:true}).fill(user.password);
   await enter(page,'Sign in');
   return page;
  }
  try{
   const owner=await login(auth),panel=owner.locator('.platform-access');
   const roles=panel.getByText('Finance and Support staff',{exact:true});
   await roles.press('Enter');
   await capture(owner,'.platform-access','roles');
   await panel.getByLabel('Auth user ID').fill(finance.id);
   await panel.getByLabel('Confirmed email').fill(finance.email);
   await panel.getByLabel('Platform role').selectOption('finance');
   await panel.getByLabel('Role change reason').fill(reason);
   await enter(panel,'Save platform role');
   await expect(panel.getByRole('status')).toHaveText('Platform role saved.');
   await roles.press('Enter');
   const granted=role(first,'support');
   await request(granted);await request(granted);
   await request({...granted,reason:'DEMO changed'},admin,409);
   await request(role(second,'support'));
   await request(role(first,'finance'),admin,409);
   await owner.reload();
   const dispute=owner.locator('.dispute-row').filter({hasText:'DEMO North schedule'});
   async function assign(person,buttonName){
    await dispute.getByLabel('Support officer').selectOption(person.id);
    await dispute.getByLabel('Assignment reason').fill(reason);
    await enter(dispute,buttonName);
    await expect(dispute.getByText('Assigned to '+person.email,{exact:true})).toBeVisible();
   }
   await assign(first,'Assign case');
   const routed=assignCase(two,second.id);
   await request(routed);await request(routed);
   await request({...routed,user:first.id},admin,409);
   const signIn=async(user,state)=>{
    const session=await api.signIn(user.email,user.password);
    assert.equal(session.state,state);return session.cookie;
   };
   const money=await signIn(finance,'finance'),agent=await signIn(first,'support'),other=await signIn(second,'support');
   const roster={action:'platformRoster'},list={action:'financeBusinesses'};
   assert.equal((await request(roster)).length,3);
   assert.equal((await request(list,money)).length,2);
   const protectedWrites=[{action:'lifecycle',business,target:'suspended',reason},
    {action:'issue',business,operation:randomUUID()},{action:'media',venue,kind:'registration'},
    {action:'recordPayment',kind:'collection',venue,booking,amount:'1.00',method:'cash',reference:reason,operation:randomUUID()},
    {action:'setVenueFee',venue,operation:randomUUID(),amount:'10.00'},roster,role(finance,'support',1),assignCase(one,second.id),openView,{action:'oversight'},{action:'businesses'},
    {action:'bookingDetail',venue,booking},terms,{action:'saveBillingPolicy',business,enabled:true,autoSuspend:true,operation:randomUUID(),reason}];
   for(const who of [money,agent])for(const input of protectedWrites)await request(input,who,403);
   for(const who of [money,north.cookie])for(const input of [queue,detail(one.id),{action:'businessView',day}])await request(input,who,403);
   for(const input of [roster,list,role(finance,'revoked',1),openView,assignCase(one,second.id)])await request(input,north.cookie,403);
   await request(detail(two.id),agent,403);await request(detail(one.id),other,403);
   assert.equal((await request(queue,agent)).length,1);
   t.diagnostic('Three confirmed loopback Auth identities assigned without SQL edits. Two fictional businesses and disputes isolated.');

   const ledger=await login(finance),desk=ledger.locator('.finance-desk');
   await expect(desk).toBeVisible();await expect(ledger.locator('.platform-access')).toHaveCount(0);
   await desk.getByLabel('Billing business').selectOption(business);
   await desk.getByLabel('Invoice month (Colombo)').fill(period);
   await capture(ledger,'.finance-desk','finance');
   await enter(desk,'Review invoice draft');await enter(desk,'Issue subscription invoice');
   await expect(desk.getByText('Invoice issued.',{exact:true})).toBeVisible();
   const statement={action:'billingStatement',business};
   const invoice=(await request(statement,money)).invoices[0].id;
   const invoiceRead={action:'billingInvoice',invoice};
   const issued=await request(invoiceRead,money);
   assert.equal(issued.totalMinor,350000);
   const print=async cookie=>(await fetch(url+'/business/invoices/'+invoice+'/print',{headers:{cookie}})).status;
   assert.equal(await print(money),200);assert.equal(await print(agent),403);
   const settlement=desk.getByRole('region',{name:'Offline settlement'});
   await settlement.getByLabel('Amount (LKR)').fill('50.00');
   await settlement.getByLabel('Payment reference').fill('DEMO first');
   await enter(settlement,'Record payment');
   await expect(settlement.getByRole('status')).toHaveText('Entry saved.');
   const receipt=(await request(invoiceRead,money)).history[0];
   const payment={action:'recordSubscription',invoice,operation:randomUUID(),occurredOn:issued.issueOn,
    amount:'50.00',method:'bank_transfer',reference:'DEMO reversal'};
   const reversal={...payment,action:'reverseSubscription',original:receipt.id};
   const issue={action:'issueBillingInvoice',business,period,operation:randomUUID(),review:'0'.repeat(64)};
   for(const input of [list,statement,invoiceRead,{action:'billingDraft',business,period},issue,payment,reversal])await request(input,agent,403);
   await request(reversal,money);await request(reversal,money);
   assert.equal((await request(invoiceRead,money)).history.length,2);
   t.diagnostic('Finance issued, printed and collected, then replayed one reversal without duplicating the ledger entry.');

   const details=await request(detail(one.id),agent);
   assert.deepEqual(Object.keys(details).sort(),['business','contact','id','invoiceStatus','reason','revision','start','state','venue']);
   assert.ok(details.contact);assert.equal(details.invoiceStatus,'unpaid');
   const support=await login(first),supportDesk=support.locator('.support-desk');
   await enter(supportDesk,'Open case 1');await expect(supportDesk.locator('.support-case')).toBeVisible();
   await capture(support,'.support-desk','support');
   const start=performance.now();
   await assign(second,'Reassign case');
   await request(detail(one.id),agent,403);
   const close={action:'closeCase',caseId:one.id,revision:1,reason,operation:randomUUID()};
   await request(close,agent,403);await request(close,other,409);
   await expect(supportDesk.locator('.support-case')).toHaveCount(0,{timeout:9000});
   assert.ok(!(await supportDesk.innerText()).includes(details.contact));
   t.diagnostic('Original case denied on the next request, stale detail cleared within '+Math.ceil(performance.now()-start)+' ms including reassignment.');
   assert.equal((await request(queue,other)).length,2);
   const next=await login(second);
   const northRow=next.locator('.support-desk article').filter({hasText:'DEMO North'});
   await northRow.getByRole('button').press('Enter');
   await next.getByLabel('Resolution').fill('DEMO completed');
   await enter(next,'Resolve dispute');
   await expect(next.getByText('Dispute resolved.',{exact:true})).toBeVisible();
   await request(detail(one.id),other,403);
   assert.equal((await request(queue,other)).length,1);
   await request(role(finance,'support',1));
   for(const input of [statement,invoiceRead,payment])await request(input,money,403);
   assert.equal(await print(money),403);
   await expect(ledger.locator('.support-desk')).toBeVisible({timeout:10000});
   await expect(desk).toHaveCount(0);
   await request(role(second,'revoked',1));await request(detail(two.id),other,403);
   await request(role(second,'support',2));assert.equal((await request(queue,other)).length,0);
   await request(role(finance,'finance',2));await request(invoiceRead,money);
   const cancel={action:'voidSubscription',invoice,reference:'DEMO void',occurredOn:issued.issueOn,operation:randomUUID()};
   await request(cancel,agent,403);
   await request(cancel,money);await request(cancel,money);
   assert.equal((await request(invoiceRead,money)).status,'void');
   await panel.getByText('Read-only business view',{exact:true}).press('Enter');
   await panel.getByLabel('Business to view').selectOption(business);
   await panel.getByLabel('Reason for viewing').fill(reason);
   await enter(panel,'Start read-only view');
   const banner=owner.locator('.view-banner');
   await expect(banner).toContainText('DEMO North');
   await owner.reload();await expect(banner).toContainText('DEMO North');
   await owner.getByLabel('Calendar date (Colombo)').fill(day);
   await expect(owner.locator('.business-view article')).toHaveCount(1);
   await capture(owner,'.business-view','view');
   const view=await request({action:'businessView',day});
   assert.equal(view.name,'DEMO North');assert.ok(!JSON.stringify(view).includes(details.contact));
   await request({action:'businessView',day,business:south.business},admin,400);
   const session=await request({action:'session'});
   assert.ok(session.actor===root&&session.state==='view');
   for(const input of [...protectedWrites,payment,issue,{action:'dispute',booking,reason},
     {action:'setup',kind:'venue',business,venue,resource:null,fields:{}},{action:'desk',kind:'cancel',venue,operation:randomUUID(),fields:{booking,reason}}])
    await request(input,admin,403);
   const leave={action:'exitView',entry:view.entry,operation:randomUUID()};
   for(const who of [agent,money,north.cookie])await request(leave,who,403);
   await request({...leave,entry:randomUUID()},admin,403);
   const peer=await login(auth);
   await expect(peer.locator('.view-banner')).toContainText('DEMO North');
   await enter(peer,'Sign out');
   await peer.getByLabel('Email',{exact:true}).fill(auth.email);
   await peer.getByLabel('Password',{exact:true}).fill(auth.password);
   await enter(peer,'Sign in');
   await expect(peer.locator('.view-banner')).toContainText('DEMO North');
   await request(roster,admin,403);await request(protectedWrites[0],admin,403);

   const calendar=owner.locator('.business-view');
   const northVenue=calendar.getByText('DEMO Invoice Courts',{exact:true});
   await expect(northVenue).toBeVisible();
   // Make the switch between checks so the first tab observes view -> view.
   const refreshed=()=>owner.waitForResponse(r=>r.url().endsWith('/api/portal')&&
    r.request().postDataJSON()?.action==='session'&&r.ok());
   await refreshed();
   const switching=performance.now();
   await enter(peer,'Exit view');
   const controls=peer.locator('.platform-access');
   await controls.getByText('Read-only business view',{exact:true}).press('Enter');
   await controls.getByLabel('Business to view').selectOption(south.business);
   await controls.getByLabel('Reason for viewing').fill(reason);
   await enter(controls,'Start read-only view');
   await expect(peer.locator('.view-banner')).toContainText('DEMO South');
   const elapsed=Math.round(performance.now()-switching);
   await request(leave,admin,403);
   const current=await request({action:'session'});
   assert.ok(current.actor===root&&current.state==='view');
   assert.ok(current.view.name==='DEMO South'&&current.view.entry!==view.entry);

   await t.test('an open workspace drops North and loads South on the next view refresh',async()=>{
    const release=Promise.withResolvers();
    const delay=async route=>{
     if(route.request().postDataJSON().action==='businessView')await release.promise;
     await route.continue();
    };
    await owner.route('**/api/portal',delay);
    try{
     await refreshed();
     await expect(banner).toContainText('DEMO South');
     await expect(northVenue).toHaveCount(0);
     await expect(calendar.locator('article')).toHaveCount(0);
     await expect(calendar.getByRole('status')).toHaveText('Loading calendar…');
    }finally{release.resolve();}
    await expect(calendar.getByText('DEMO South Courts',{exact:true})).toBeVisible();
    await owner.unroute('**/api/portal',delay);
    await expect(calendar.locator('article')).toHaveCount(1);
    await expect(northVenue).toHaveCount(0);
    t.diagnostic('Second session switched in '+elapsed+' ms. Previous exit denied. Old calendar cleared before the new response.');
    await capture(owner,'.business-view','switched');
   });
   await t.test('calendar outage leaves the target and audited keyboard exit available',async()=>{
    let unavailable=0;
    await owner.route('**/api/portal',route=>{
     if(route.request().postDataJSON().action!=='businessView')return route.continue();
     unavailable++;
     return route.fulfill({status:503,json:{error:'Calendar unavailable'}});
    });
    await owner.reload();
    await expect(calendar.getByRole('alert')).toBeVisible();
    await expect(banner).toContainText('DEMO South');
    await expect(button(owner,'Exit view')).toBeEnabled();
    await expect(calendar.locator('article')).toHaveCount(0);
    assert.ok(unavailable>0);
    await request(roster,admin,403);
    await capture(owner,'.business-view','unavailable');
    await enter(owner,'Exit view');
    await expect(panel).toBeVisible();await expect(banner).toHaveCount(0);
   });
   const restored=await request({action:'session'});
   assert.ok(restored.actor===root&&restored.state==='admin');
   await request({action:'businessView',day},admin,403);
   await request(roster);
   const events=(await f.admin.query('select * from bookey_ops.platform_events')).rows;
   assert.ok(events.every(e=>e.target&&e.reason&&e.operation));
   const history=events.filter(e=>e.action.startsWith('view '));
   assert.equal(history.length,4);
   const audit=await f.admin.query("select actor,business_id,event from bookey_ops.audit where event like 'view %'");
   assert.equal(audit.rowCount,4);
   for(const event of history)assert.ok(audit.rows.some(row=>row.actor===root&&row.business_id===event.target&&
    row.event===event.action+' '+event.operation));
   for(const [target,entry] of [[business,view.entry],[south.business,current.view.entry]]){
    const pair=history.filter(e=>e.target===target&&e.business_id===target&&e.actor===root);
    assert.ok(pair.some(e=>e.action==='view entered'&&e.operation===entry));
    assert.ok(pair.some(e=>e.action==='view exited'&&e.reason==='End view '+entry));
   }
   assert.ok(events.some(e=>e.action==='case closed'&&e.actor===second.id&&e.case_id===one.id));
   const authors=await f.admin.query('select actor from bookey_ops.subscription_entries where invoice_id=$1',[invoice]);
   assert.ok(authors.rowCount===3&&authors.rows.every(r=>r.actor===finance.id));
   assert.deepEqual(errors,[]);
   t.diagnostic('Read-only mode persisted across reload and a separate signed session. Sign-in retained North. Keyboard exit restored the original administrator. All four events retained the actual actor and business.');
  }finally{await browser.close();}
 },auth.bindings));
}));
