import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {migrateAndSeed,withTestDatabase} from '../db/fixture.mjs';
import {actors,id} from '../db/policy-matrix.mjs';
import {portalAs,result} from '../db/portal-helpers.mjs';
import {withMockAuth} from './mock-auth.mjs';
import {productionServer} from './production-server.mjs';

const business=id(1,1);
const pilot='20261211002400';
const action=request=>request.url().endsWith('/api/portal') && request.postDataJSON().action;
const createVenue=(f,name)=>portalAs(f,actors.owner,db=>result(db,
  'select bookey_ops.setup($1,$2,$3,$4,$5) as value',['venue',business,null,null,{
    name:'DEMO '+name,slug:'demo-'+name,city:'Kandy',kind:'gaming',rules:'Synthetic',
    published:true,approval:false,slot:30,min:1,max:4,buffer:0}]));

for(const [schema,through,width] of [['pilot',pilot,360],['current',undefined,1440]]){
 test('admin fee recovery on '+schema+' schema',{timeout:120000},async t=>withTestDatabase(async f=>{
  const migrations=await migrateAndSeed(f.admin,{through});
  if(through)assert.equal(migrations.at(-1).slice(0,14),pilot);
  await f.admin.query('grant bookey_portal to '+f.login);
  const counts=async venue=>(await f.admin.query(`select
    (select fee_minor from bookey_private.venue_fees where venue_id=$1) fee,
    (select count(*)::int from bookey_ops.venue_fee_changes where venue_id=$1) receipts,
    (select count(*)::int from bookey_ops.audit where business_id=$2 and event='venue_service_fee_changed'
      and reason like 'Venue '||$1::uuid::text||',%') audits`,[venue,business])).rows[0];
  await withMockAuth(f.admin,auth=>productionServer(f.apiConfig,'',async url=>{
   const browser=await chromium.launch({executablePath:chromiumPath()});
   const errors=[];
   async function login(){
    const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
    const page=await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror',error=>errors.push(error.name));
    await page.goto(url+'/admin');
    await page.getByLabel('Email',{exact:true}).fill(auth.email);
    await page.getByLabel('Password',{exact:true}).fill(auth.password);
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    return page;
   }
   async function select(page,venue){
    const editor=page.getByRole('region',{name:'Customer service fee'});
    await editor.getByLabel('Fee business').selectOption(business);
    await editor.getByLabel('Fee venue').selectOption(venue);
    return editor;
   }
   async function evidence(page,editor,name){
    const audit=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(audit.violations.map(v=>v.id),[]);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const directory=process.env.BOOKEY_FEE_RECOVERY_CAPTURE;
    if(!directory)return;
    await mkdir(directory,{recursive:true});
    await editor.screenshot({path:join(directory,schema+'-'+name+'.jpg'),type:'jpeg',quality:78,
      maskColor:'#586675',mask:[editor.getByLabel('Fee business')]});
   }
   const amount=editor=>editor.getByLabel('Customer service fee (LKR)');
   async function save(page,editor,value){
    if(value!==undefined)await amount(editor).fill(value);
    const reply=page.waitForResponse(r=>action(r.request())==='setVenueFee');
    await amount(editor).press('Enter');
    const response=await reply;
    assert.equal(response.status(),200);
    await expect(editor.getByRole('status')).toContainText(/Saved customer service fee|Recorded/);
    return {input:response.request().postDataJSON(),receipt:await response.json()};
   }
   try{
    for(const scenario of ['committed','interrupted','intervening','different','conflict']){
     const venue=await createVenue(f,scenario);
     const first=await login(),editor=await select(first,venue);
     await expect(editor).toContainText('Fee not configured');
     const committed=scenario!=='interrupted'&&scenario!=='conflict';
     let original,receipt,atDrop;
     const intercept=async route=>{
      if(action(route.request())!=='setVenueFee')return route.continue();
      original=route.request().postDataJSON();
      if(committed){
       const response=await route.fetch({timeout:8000});
       receipt=await response.json();
      }
      atDrop=await counts(venue);
      await route.abort('failed');
     };
     await first.route('**/api/portal',intercept);
     await amount(editor).fill('37.50');
     const refreshed=first.waitForResponse(r=>action(r.request())==='reviewVenues');
     await amount(editor).press('Enter');
     assert.equal((await refreshed).status(),200);
     await expect(editor.getByRole('status')).toBeVisible();
     await first.unroute('**/api/portal',intercept);
     assert.equal(original.expectedFeeMinor,null);
     assert.deepEqual(atDrop,committed?{fee:3750,receipts:1,audits:1}:{fee:null,receipts:0,audits:0});
     if(committed)assert.ok(receipt.operation===original.operation,'committed original operation');
     await expect(editor).toContainText(committed?'Current customer service fee: LKR 37.50':'Fee not configured');
     await expect(editor.getByRole('status')).toContainText('Save not confirmed');
     await first.reload();
     await select(first,venue);
     await editor.getByLabel('Fee venue').selectOption(id(2,1));
     await expect(editor).not.toContainText('Pending fee review');
     await editor.getByLabel('Fee venue').selectOption(venue);
     await expect(editor).toContainText('Pending fee review for LKR 37.50');
     await expect(amount(editor)).toHaveValue('37.50');
     if(scenario==='committed'||scenario==='interrupted')await evidence(first,editor,scenario+'-pending');
     if(scenario==='intervening'||scenario==='conflict'){
      const second=await login();
      const changed=await save(second,await select(second,venue),'55.00');
      assert.ok(changed.input.operation!==original.operation);
      assert.equal(changed.input.expectedFeeMinor,committed?3750:null);
      const expected={fee:5500,receipts:committed?2:1,audits:committed?2:1};
      assert.deepEqual(await counts(venue),expected);
      await second.context().close();
      if(!committed){
       const denied=first.waitForResponse(r=>action(r.request())==='setVenueFee');
       await amount(editor).press('Enter');
       assert.equal((await denied).status(),409);
       await expect(editor.getByRole('status')).toContainText('The current service fee changed');
       await expect(editor).not.toContainText('Pending fee review');
       await expect(amount(editor)).toHaveValue('55.00');
       assert.deepEqual(await counts(venue),expected);
       await first.context().close();
       continue;
      }
     }
     const different=scenario==='different';
     const retry=await save(first,editor,different?'0.00':scenario==='intervening'?'37.5':undefined);
     const current=different?0:scenario==='intervening'?5500:3750;
     const changes=current===3750?1:2;
     const actual=await counts(venue);
     t.diagnostic(scenario+' retry: '+actual.receipts+' receipts, '+actual.audits+' audits, '+actual.fee+' minor units');
     assert.deepEqual(actual,{fee:current,receipts:changes,audits:changes});
     assert.ok((retry.input.operation===original.operation)===!different,'original operation reused only on retry');
     assert.equal(retry.input.expectedFeeMinor,different?3750:null);
     if(committed&&!different)assert.ok(JSON.stringify(retry.receipt)===JSON.stringify(receipt),'identical stored receipt');
     const display=(current/100).toFixed(2);
     await expect(editor).toContainText('Current customer service fee: LKR '+display);
     await expect(editor).not.toContainText('Pending fee review');
     if(scenario==='intervening')await expect(editor.getByRole('status')).toContainText('Recorded LKR 37.50');
     else await expect(editor.getByRole('status')).toHaveText('Saved customer service fee of LKR '+display+'.');
     if(!different)await evidence(first,editor,scenario+'-recovered');
     await first.reload();await select(first,venue);
     await expect(editor).not.toContainText('Pending fee review');
     await expect(amount(editor)).toHaveValue(display);
     await expect(editor).toContainText('Current customer service fee: LKR '+display);
     await amount(editor).press('Enter');
     await expect(editor.getByRole('status')).toHaveText('This fee is already current.');
     assert.deepEqual(await counts(venue),actual);
     await first.context().close();
    }
    for(const table of ['bookey_private.payment_entries','bookey_private.pay_at_venue_settings','bookey_private.pay_at_venue_audit'])
     assert.equal((await f.admin.query('select from '+table)).rowCount,0);
    assert.deepEqual(errors,[]);
   }finally{await browser.close();}
  },auth.bindings));
 }));
}
