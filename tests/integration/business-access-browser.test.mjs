import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {withTestDatabase,migrateAndSeed} from '../db/fixture.mjs';
import {installClock} from '../db/booking-helpers.mjs';
import {invoicePortal,createInvoiceBookingFixture} from './subscription-portal.mjs';
import {withMockAuth} from './mock-auth.mjs';
import {productionServer} from './production-server.mjs';

const button=(page,name)=>page.getByRole('button',{name,exact:true});
const reason='DEMO shift coverage',day='2030-01-07';
async function capture(page,selector,name){
 const region=page.locator(selector);
 await expect(region).toBeVisible();
 assert.ok(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches));
 for(const [layout,width,height] of [['mobile',360,800],['desktop',1440,1000]]){
  await page.setViewportSize({width,height});
  for(const theme of ['dark','light']){
   await page.getByLabel('Light theme',{exact:true}).setChecked(theme==='light');
   await expect(page.locator('html')).toHaveCSS('color-scheme',theme);
   await region.scrollIntoViewIfNeeded();
   assert.ok(await region.evaluate(el=>el.scrollWidth<=el.clientWidth && document.documentElement.scrollWidth<=innerWidth),name+' fits '+layout);
   const audit=await new AxeBuilder({page}).include(selector)
    .withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
   assert.deepEqual(audit.violations.map(v=>v.id),[]);
   const dir=process.env.BOOKEY_ACCESS_CAPTURE;
   if(dir){
    await mkdir(dir,{recursive:true});
    await expect(page.locator('.staff-card')).toHaveCount(0);
    await region.screenshot({path:join(dir,[name,layout,theme].join('-')+'.jpg'),quality:80,animations:'disabled',
     mask:[region.locator('.company-links')],maskColor:'#637387'});
   }
  }
 }
}

test('WO06B-1 real portal with disposable PostgreSQL and Mock Auth', {timeout:180000},async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);
 await f.admin.query('grant bookey_portal,bookey_gateway to '+f.login);
 await withMockAuth(f.admin,auth=>productionServer(f.apiConfig,'',async url=>{
  const api=invoicePortal(url),admin=(await api.signIn(auth.email,auth.password)).cookie;
  const north=await api.register(admin,'North'),south=await api.register(admin,'South');
  const {business}=north,{venue,booking,resource}=await createInvoiceBookingFixture(api.call,north,admin);
  const foreign=await createInvoiceBookingFixture(api.call,south,admin);
  const request=async(input,cookie=north.cookie,status=200)=>{
   const response=await api.call(input,cookie);
   assert.equal(response.status,status,input.action+' '+(input.kind??'')+' expected '+status+' got '+response.status);
   return response.data;
  };
  const fields={name:'DEMO West',slug:'demo-west',city:'Kandy',kind:'sports',rules:'Synthetic fixture',published:'off',approval:'off',slot:'30',min:'1',max:'4',buffer:'0'};
  const other=(await request({action:'setup',kind:'venue',business,venue:null,resource:null,fields})).id;
  const roster=()=>request({action:'staffList',business});
  const change=(command,operation=randomUUID())=>({action:'staffChange',business,operation,command:{reason,...command}});
  const calendar=venue=>({action:'calendar',venue,day,days:1,after:null});
  const detail={action:'bookingDetail',venue,booking};
  const note=()=>({action:'desk',venue,kind:'note',operation:randomUUID(),fields:{booking,note:'DEMO internal note'}});
  const assignments=[{venue,role:'manager'},{venue:other,role:'restricted'}];
  const email='duty@example.invalid';
  async function activate({email,password}){
   const temp=await api.signIn(email,password);
   assert.equal(temp.state,'change');
   await request({action:'workspace'},temp.cookie,403);
   const next=randomUUID()+randomUUID();
   await request({action:'change',email,password,next},temp.cookie);
   await request({action:'workspace'},temp.cookie,403);
   const session=await api.signIn(email,next);assert.equal(session.state,'business');
   return {cookie:session.cookie,email,password:next};
  }
  const browser=await chromium.launch({executablePath:chromiumPath()});
  const errors=[];let expectedConflict=false;
  async function login(user){
   const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce'});
   const page=await context.newPage();
   page.setDefaultTimeout(10000);
   page.on('pageerror',e=>errors.push(e.name));
   page.on('response',r=>{
    if(expectedConflict&&r.url().endsWith('/api/portal')&&r.status()===409&&r.request().postDataJSON().action==='staffChange'){
     expectedConflict=false;return;
    }
    if(r.url().endsWith('/api/portal')&&r.status()>=400&&!(r.status()===503&&r.request().postDataJSON().action==='staffChange'))errors.push(r.status());
   });
   await page.goto(url+'/business/login');
   await page.getByLabel('Email',{exact:true}).fill(user.email);
   await page.getByLabel('Password',{exact:true}).fill(user.password);
   await button(page,'Sign in').press('Enter');
   await expect(page.locator('.calendar')).toBeVisible();
   return page;
  }
  try{
   const owner=await login(north),team=owner.locator('.staff-access');
   await team.locator('summary').press('Enter');
   await expect(team.getByLabel('Staff email')).toBeVisible();
   await capture(owner,'.staff-access','invite');
   await team.getByLabel('Staff email').fill(email);
   await team.locator('select[name="'+venue+'"]').selectOption('manager');
   await team.locator('select[name="'+other+'"]').selectOption('restricted');
   await team.getByLabel('Reason for change').fill(reason);
   auth.server.failCreateOnce=true;
   await button(team,'Issue staff credentials').press('Enter');
   await expect(team.getByRole('status')).toContainText('pending');
   const pending=(await roster())[0],user=pending.user;
   assert.equal(pending.phase,'pending');assert.equal(pending.enabled,false);
   await request(change({kind:'invite',email,assignments,reason:'Changed'},pending.pending),north.cookie,409);
   await team.getByLabel('Staff member').selectOption(user);
   await button(team,'Retry issuance').press('Enter');
   await expect(team.locator('.staff-card code')).toBeVisible();
   const password=await team.locator('.staff-card code').innerText();
   await button(team,'Hide credentials').press('Enter');
   await expect(team.locator('.staff-card')).toHaveCount(0);
   const retry={action:'staffRetry',operation:pending.pending,business};
   assert.ok(!('credentials' in await request(retry)));
   const manager=await activate({email,password});
   t.diagnostic('Interrupted account creation recovered through owner UI, changed request rejected, completed retry returned no credential.');
   // Discard a successful response exactly as a transport loss would.
   const lost=change({kind:'invite',email:'shift@example.invalid',assignments:[{venue,role:'scheduling'}]});
   await request(lost);
   assert.ok(!('credentials' in await request(lost)));
   await request({...lost,command:{...lost.command,email:'other@example.invalid'}},north.cookie,409);
   const shift=(await roster()).find(m=>m.email===lost.command.email);
   const reissued=await request(change({kind:'reissue',user:shift.user,revision:shift.revision}));
   const scheduler=await activate(reissued.credentials);
   const restricted=await activate((await request(change({kind:'invite',email:'limited@example.invalid',assignments:[{venue,role:'restricted'}]}))).credentials);
   // Submit a real portal form with an occupied synthetic address, then correct it.
   await owner.setViewportSize({width:360,height:800});
   await team.getByLabel('Staff member').selectOption('');
   await team.getByLabel('Staff email').fill(south.email);
   await team.locator('select[name="'+venue+'"]').selectOption('restricted');
   await team.getByLabel('Reason for change').fill(reason);
   expectedConflict=true;
   const sent=owner.waitForRequest(r=>r.url().endsWith('/api/portal')&&r.postDataJSON().action==='staffChange');
   await button(team,'Issue staff credentials').press('Enter');
   const conflict=(await sent).postDataJSON();
   await expect(team.getByRole('status')).toContainText('Invitation withdrawn');
   assert.equal(expectedConflict,false);
   assert.ok(!(await roster()).some(m=>m.email===south.email));
   for(const body of [conflict,{action:'staffRetry',business,operation:conflict.operation}]){
    const response=await request(body,north.cookie,409);
    assert.equal(response.error,'Invitation withdrawn. Check the email and invite again with a different address.');
   }
   assert.equal((await api.signIn(south.email,south.password)).state,'business');
   const corrected='corrected@example.invalid';
   await team.getByLabel('Staff email').fill(corrected);
   const committed=Promise.withResolvers(),release=Promise.withResolvers();
   const intercept=async route=>{
    if(route.request().postDataJSON().action!=='staffChange')return route.continue();
    const response=await route.fetch();
    committed.resolve(response.status());
    await release.promise;
    await route.fulfill({response});
   };
   await owner.route('**/api/portal',intercept);
   try{
    await button(team,'Issue staff credentials').press('Enter');
    assert.equal(await committed.promise,200);
    await team.locator('summary').press('Enter');
    await expect(team.locator('form')).toBeHidden();
   }finally{release.resolve();}
   await expect(team.locator('.staff-card')).toHaveCount(0);
   await expect(team.getByRole('status',{includeHidden:true})).toContainText('Handover closed');
   await owner.unroute('**/api/portal',intercept);
   await team.locator('summary').press('Enter');
   await expect(team.locator('.staff-card')).toHaveCount(0);
   const late=(await roster()).find(m=>m.email===corrected);
   assert.equal(late.phase,'issued');
   await team.getByLabel('Staff member').selectOption(late.user);
   await team.getByLabel('Reason for change').fill(reason);
   await button(team,'Reissue staff credentials').press('Enter');
   await expect(team.locator('.staff-card')).toBeVisible();
   await button(team,'Hide credentials').press('Enter');
   await expect(team.locator('.staff-card')).toHaveCount(0);
   t.diagnostic('Permanent invitation conflict withdrawn, same-key replay refused, previous identity intact. At 360px a late success stayed hidden through reopen. Explicit reissue worked.');
   const ownerId=(await request({action:'session'})).actor;
   await request(change({kind:'disable',user:ownerId,revision:0}),north.cookie,403);
   await request(change({kind:'edit',user,revision:1,assignments:[{venue,role:'owner'}]}),north.cookie,400);
   await request(change({kind:'edit',user,revision:1,assignments:[{venue:foreign.venue,role:'manager'}]}),north.cookie,422);
   await request(change({kind:'disable',user,revision:1}),south.cookie,403);
   const lifecycle=target=>({action:'lifecycle',business,target,reason});
   for(const account of [north,manager,scheduler,restricted]){
    const {cookie}=account,staff=account!==north,canWork=account!==restricted,configure=account===north||account===manager;
    const data=await request(detail,cookie);
    assert.equal(!!data.customer?.contact,canWork);assert.equal(data.payments!==null,!staff);
    await request(note(),cookie,canWork?200:403);
    await request(calendar(venue),cookie);
    await request(calendar(foreign.venue),cookie,403);
    await request({...detail,venue:foreign.venue,booking:foreign.booking},cookie,403);
    await request({action:'media',venue:foreign.venue,kind:'photo'},cookie,403);
    await request({action:'billingStatement',business},cookie,staff?403:200);
    await request({action:'configure',venue,kind:'addon',fields:{name:'DEMO kit '+randomUUID().slice(0,6),
     description:'Synthetic',price:'5.00',basis:'booking',maxQuantity:2,enabled:true}},cookie,configure?200:403);
    await request({action:'configure',venue,resource,kind:'hours',fields:{day:2,ranges:[{opens:'08:00',closes:'16:00'}]}},cookie,canWork?200:403);
    for(const blocked of [lifecycle('suspended'),{action:'issue',business,operation:randomUUID()},
      {action:'issueBillingInvoice',business,period:'2030-01',review:'0'.repeat(64),operation:randomUUID()},
      ...['recordSubscription','reverseSubscription'].map(action=>({action,invoice:randomUUID(),operation:randomUUID(),occurredOn:day,
       amount:'1.00',reference:reason,method:'cash',...(action==='reverseSubscription'?{original:randomUUID()}:{})})),
      {action:'billingPlans'},{action:'businesses'}])await request(blocked,cookie,403);
    if(staff){
     for(const blocked of [{action:'staffList',business},change({kind:'disable',user,revision:1}),
      {action:'media',venue,kind:'registration'},{action:'configure',venue,kind:'deposit',fields:{kind:'none'}},
      ...['collection','refund'].map(kind=>({action:'recordPayment',kind,venue,booking,amount:'1.00',method:'cash',reference:reason,operation:randomUUID()}))])
      await request(blocked,cookie,403);
    }
   }
   const desk=(kind,booking,extra={})=>({action:'desk',venue,kind,operation:randomUUID(),fields:{booking,...extra}});
   const selection={venue,resource,start:'2030-01-07T05:30:00Z',slots:1,players:1};
   const create=async(cookie,status=200)=>{
    const quote=await request({action:'ownerQuote',...selection},manager.cookie);
    return (await request({action:'ownerBooking',...selection,operation:randomUUID(),name:'DEMO Guest',phone:'070 000 0007',
     requests:'',channel:'phone',quoteRevision:quote.revision},cookie,status)).booking;
   };
   await create(restricted.cookie,403);
   for(const account of [manager,scheduler]){
    const ref=await create(account.cookie);
    const start='2030-01-07T11:30:00';
    const quote=await request({action:'deskMoveQuote',venue,resource,booking:ref,start},account.cookie);
    for(const command of [desk('move',ref,{resource,start,quoteRevision:quote.revision}),desk('cancel',ref,{reason})]){
     await request(command,restricted.cookie,403);
     await request(command,account.cookie);
    }
    assert.ok(!JSON.stringify(await request({...detail,booking:ref},restricted.cookie)).includes(reason));
   }
   const visit=await create(manager.cookie);
   await f.admin.query("update bookey_test_meta.clock set at='2030-01-07T06:15Z'");
   for(const [kind,who] of [['check_in',scheduler],['complete',manager]]){
    await request(desk(kind,visit),restricted.cookie,403);
    await request(desk(kind,visit),who.cookie);
   }
   const profile={description:'DEMO operation',address:'',area:'',latitude:'',longitude:'',facilities:[],cancellationDisclosure:''};
   for(const input of [{action:'configure',kind:'profile',venue,fields:profile},
     {action:'setup',kind:'price',business,venue,resource,fields:{category:'peak',hourly:'620.00',basis:'unit_hour',start:'2031-01-01',end:'',from:'09:00',until:'10:00',holiday:''}}]){
    await request(input,scheduler.cookie,403);
    await request(input,manager.cookie);
   }
   await request({action:'setup',business,kind:'venue',venue:other,resource:null,fields},manager.cookie,403);
   await request(calendar(other),scheduler.cookie,403);
   await request(calendar(other),manager.cookie);
   t.diagnostic('Four role paths, two businesses, mixed venue grants, private fields, staff changes, cash, billing and platform denials verified.');


   for(const [person,title] of [[scheduler,'Scheduling Staff'],[restricted,'Restricted Staff']]){
    const page=await login(person);
    await expect(page.locator('.access-role')).toContainText(title);
    await expect(button(page,'Add booking')).toHaveCount(person===restricted?0:1);
    await expect(page.locator('.staff-access,.business-subscription')).toHaveCount(0);
    await page.context().close();
   }
   const page=await login(manager);
   let polls=0,updatePolls=0;
   page.on('request',r=>{if(r.url().endsWith('/api/portal')&&r.postDataJSON().action==='businessUpdates')updatePolls++;});
   page.on('request',r=>{if(r.url().endsWith('/api/portal')&&r.postDataJSON().action==='calendar')polls++;});
   const selected=page.getByLabel('Selected venue');
   await expect(page.locator('.access-role')).toContainText('Manager');
   await expect(selected.locator('option')).toHaveCount(2);
   await capture(page,'.access-role','manager');
   await selected.selectOption(other);
   await expect(page.locator('.access-role')).toContainText('Restricted Staff');
   await expect(button(page,'Add booking')).toHaveCount(0);
   await selected.selectOption(venue);
   await expect(button(page,'Add booking')).toBeVisible();
   const paused=async()=>{
    await expect(page.locator('.access-paused')).toBeVisible({timeout:10000});
    await expect(page.locator('.calendar,.access-role,.business-updates')).toHaveCount(0);
   };
   const recover=async()=>{
    await button(page,'Check access').press('Enter');
    await expect(page.locator('.calendar')).toBeVisible();
    await expect(selected.locator('option')).toHaveCount(1);
    await expect(selected).toHaveValue(venue);
    await expect(page.locator('.access-role')).toContainText('Restricted Staff');
    await expect(button(page,'Add booking')).toHaveCount(0);
   };
   await team.getByLabel('Staff member').selectOption(user);
   await team.locator('select[name="'+venue+'"]').selectOption('restricted');
   await team.locator('select[name="'+other+'"]').selectOption('');
   await team.getByLabel('Reason for change').fill(reason);
   await button(team,'Save assignments').press('Enter');
   await expect(team.getByRole('status')).toHaveText('Staff access saved.');
   await paused();
   assert.equal((await request(detail,manager.cookie)).customer,null);
   await request(note(),manager.cookie,403);await request(calendar(other),manager.cookie,403);
   await recover();
   async function publish(revision,body){
    const command={action:'controlChange',kind:'notice',business,target:business,reason};
    await request({...command,decision:'draft',revision,body,operation:randomUUID()},admin);
    await request({...command,decision:'publish',revision:revision+1,operation:randomUUID()},admin);
   }
   const previous='DEMO first notice',current='DEMO current notice';
   await publish(0,previous);
   await expect(page.getByText(previous)).toBeVisible({timeout:10000});
   for(const label of ['Disable staff','Enable staff']){
    await team.getByLabel('Reason for change').fill(reason);
    await button(team,label).press('Enter');
    await expect(button(team,label==='Disable staff'?'Enable staff':'Disable staff')).toBeVisible();
    if(label==='Disable staff'){
     await paused();await request(calendar(venue),manager.cookie,403);await request(note(),manager.cookie,403);
     await request({action:'businessUpdates',business},manager.cookie,403);
     await publish(2,current);
    }else{
     await recover();
     await expect(page.getByText(current)).toBeVisible();
     await expect(page.getByText(previous)).toHaveCount(0);
    }
   }
   const start=performance.now();
   assert.equal((await request(lifecycle('suspended'),admin)).failed,0);
   await paused();const time=performance.now(),before=polls,updatesBefore=updatePolls;
   assert.ok(updatesBefore>0);
   const updates={action:'businessUpdates',business};
   assert.deepEqual(await request({...updates,observe:true},manager.cookie),{accessChanged:true});
   await request(updates,manager.cookie,403);
   await expect(owner.locator('.access-paused')).toBeVisible({timeout:10000});
   await capture(page,'.access-paused','paused');
   await page.waitForTimeout(4500);const quiet=Math.round(performance.now()-time);
   assert.equal(polls,before);assert.equal(updatePolls,updatesBefore);
   await request(detail,manager.cookie,403);
   assert.equal((await request(lifecycle('active'),admin)).failed,0);
   await recover();
   await button(owner,'Check access').press('Enter');
   await expect(owner.getByLabel('Selected venue').locator('option')).toHaveCount(3);
   await expect(page.getByRole('heading',{name:/Resource timetable/})).toBeVisible();
   assert.deepEqual(errors,[]);
   t.diagnostic('Suspension to pause '+Math.round(time-start)+' ms, 0 calendar or announcement polls during '+quiet+' ms before recovery. Current venue subset restored.');
  }finally{await browser.close();}
 },auth.bindings));
}));
