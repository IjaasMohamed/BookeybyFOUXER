import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium,expect} from '@playwright/test';
import {createClient} from '@supabase/supabase-js';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {withTestDatabase,migrateAndSeed} from '../db/fixture.mjs';
import {actors,id} from '../db/policy-matrix.mjs';
import {installClock,monday} from '../db/booking-helpers.mjs';
import {invoicePortal} from './subscription-portal.mjs';
import {withMockAuth} from './mock-auth.mjs';
import {productionServer} from './production-server.mjs';
import {capture} from './platform-capture.mjs';

const business=id(1,1),venue=id(2,1),resource=id(3,1),foreign=id(1,2);
const dir=process.env.BOOKEY_CONTROLS_CAPTURE;
const press=(page,name)=>page.getByRole('button',{name,exact:true}).press('Enter');
const label=(page,name)=>page.getByLabel(name,{exact:true});
const select=(page,name)=>page.getByRole('combobox',{name,exact:true});
const reason='DEMO schedule review',notice='DEMO · Please review the weekend schedule.';
const audit={business,days:7,limit:10};
const command=(kind,decision,revision,extra={})=>({action:'controlChange',business,target:business,kind,
 decision,reason,revision,operation:randomUUID(),...extra});

test('WO06B-3 production portal and guest routes', {timeout:180000},async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);
 await f.admin.query('grant bookey_portal,bookey_gateway to '+f.login);
 const mailbox=await mkdtemp(join(tmpdir(),'bookey-mail-'));
 t.after(()=>rm(mailbox,{recursive:true,force:true}));
 await withMockAuth(f.admin,auth=>productionServer(f.apiConfig,'',async url=>{
  const api=invoicePortal(url);
  const cookie=async email=>(await api.signIn(email,auth.password)).cookie;
  const admin=await cookie(auth.email),owner=await cookie('tenant@example.invalid'),other=await cookie('foreign@example.invalid');
  const call=async(input,as=admin,status=200)=>{
   const response=await api.call(input,as);
   assert.equal(response.status,status,input.action+' returned '+response.status);
   return response.data;
  };
  const room={action:'controlRoom',business},updates={action:'businessUpdates',business};
  const denied=async as=>{
   for(const action of [room,{action:'exportAudit',...audit},{action:'scopedAudit',...audit},
    command('listing','hold',0,{target:venue}),command('calendar_link','enable',0),command('notice','draft',0,{body:notice})])
    await call(action,as,403);
  };
  const bindings=auth.bindings;
  assert.equal(new URL(bindings.NEXT_PUBLIC_SUPABASE_URL).hostname,'127.0.0.1');
  const client=createClient(bindings.NEXT_PUBLIC_SUPABASE_URL,bindings.SUPABASE_SECRET_KEY,
   {auth:{persistSession:false,autoRefreshToken:false}});
  for(const role of ['finance','support']){
   const user=randomUUID(),email=role+'@example.invalid';
   const result=await client.auth.admin.createUser({id:user,email,password:auth.password,email_confirm:true});
   assert.ok(!result.error);
   await call({action:'assignPlatform',user,email,revision:0,role,reason,operation:randomUUID()});
   const staff=await cookie(email);
   await denied(staff);await call(updates,staff,403);
  }
  for(const as of [owner,other,await cookie('staff@example.invalid')])await denied(as);
  await call(updates,other,403);await call(updates,admin,403);
  await call(command('payments','enable',0),admin,400);
  await call(command('listing','hold',0,{target:id(2,2)}),admin,403);
  for(const extra of [{days:31},{limit:101},{business:undefined},{sql:'invalid'}])
   await call({action:'exportAudit',...audit,...extra},admin,400);
  await call({action:'openView',business,operation:randomUUID(),reason});
  const entry=(await call({action:'session'})).view.entry;
  await denied(admin);
  await call({action:'exitView',entry,operation:randomUUID()});
  const browser=await chromium.launch({executablePath:chromiumPath()});
  const errors=[];
  async function login(path,email){
   const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce'});
   const page=await context.newPage();
   page.on('pageerror',e=>errors.push(e.name));page.setDefaultTimeout(12000);
   await page.goto(url+path);
   await label(page,'Email').fill(email);await label(page,'Password').fill(auth.password);
   await press(page,'Sign in');return page;
  }
  try{
   const page=await login('/admin',auth.email),panel=page.locator('.platform-controls');
   await expect(panel).toBeVisible();
   await select(panel,'Business and audience').selectOption(business);
   const listing=panel.locator('.listing-controls');
   await select(listing,'Listing to review').selectOption(venue);
   await expect(listing).toContainText('Guests · Visible');
   const guest=await browser.newPage();
   const search=async count=>{
    await guest.goto(url+'/search');
    for(const name of ['Floodlight Five','Fortside Futsal','Hillline Arcade'])
     await expect(guest.getByRole('heading',{name,exact:true})).toHaveCount(name==='Floodlight Five'?count:1);
   };
   await search(1);
   let lost;
   const interrupt=async route=>{
    const input=route.request().postDataJSON();
    if(input.action!=='controlChange'||lost)return route.continue();
    const response=await route.fetch();assert.equal(response.status(),200);lost=input;
    await route.abort('failed');
   };
   await page.route('**/api/portal',interrupt);
   await label(listing,'Moderation reason').fill(reason);await press(panel,'Hold listing');
   await expect(panel).toContainText('Result unknown');
   await press(panel,'Retry decision');
   await expect(panel).toContainText('Already recorded · revision 1');
   await page.unroute('**/api/portal',interrupt);
   await expect(listing).toContainText('Guests · Hidden');
   await capture(page,'.listing-controls','moderation',dir);
   await search(0);
   await guest.goto(url+'/venue/'+resource);
   await expect(guest.getByText('This venue is not currently available to view.')).toBeVisible();
   const availability=async()=>fetch(url+'/api/availability?resource='+resource+'&date=2030-01-07&configured=1').then(r=>r.json());
   assert.deepEqual(await availability(),{policy:null,addons:[],slots:[],closures:[]});
   const phone='+94700001111',headers={'Content-Type':'application/json'};
   const verify=await fetch(url+'/api/guest-code',{method:'POST',headers,body:JSON.stringify({phone,email:'demo@example.invalid'})});
   assert.equal(verify.status,200);
   const {proof}=await verify.json(),code=await readFile(join(mailbox,proof),'utf8');
   const attempt=()=>fetch(url+'/api/bookings',{method:'POST',headers:{...headers,'Idempotency-Key':randomUUID(),
    Cookie:verify.headers.get('set-cookie').split(';')[0]},body:JSON.stringify({action:'hold',phone,proof,code,
     resource,slots:1,durationMinutes:30,start:monday})});
   assert.equal((await attempt()).status,404);
   await label(listing,'Moderation reason').fill('DEMO ready');await press(panel,'Release listing');
   await expect(listing).toContainText('Guests · Visible');
   await call({...lost,reason:'DEMO changed'},admin,409);
   assert.equal((await call(lost)).replayed,true);
   const history=(await call(room)).venues.find(v=>v.id===venue).history;
   assert.deepEqual(history.map(h=>h.decision),['release','hold']);
   assert.ok(history[1].actor===actors.admin&&history[1].reason===reason);
   await search(1);
   assert.ok((await availability()).slots.length>0);
   assert.equal((await attempt()).status,201);
   t.diagnostic('Lost hold reply recovered once. Hidden guest hold 404, released guest hold 201. Sibling and foreign venue stayed visible.');

   const sibling=id(2,3),peer=await cookie(auth.email);
   const racers=['DEMO one','DEMO two'].map(reason=>command('listing','hold',0,{target:sibling,reason}));
   const results=await Promise.all([api.call(racers[0],admin),api.call(racers[1],peer)]);
   assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
   const winning=racers[results.findIndex(r=>r.status===200)];
   const decisions=(await call(room)).venues.find(v=>v.id===sibling).history;
   assert.ok(decisions.length===1&&decisions[0].actor===actors.admin&&decisions[0].reason===winning.reason);
   await call(command('listing','release',1,{target:sibling}));
   await call(winning,peer);
   assert.ok((await call(room)).venues.find(v=>v.id===sibling).visible);
   t.diagnostic('Concurrent HTTP decisions returned 200 and 409. Replaying the winner after release retained revision two.');

   const tenant=await login('/business','tenant@example.invalid'),outside=await login('/business','foreign@example.invalid');
   await expect(outside.getByText('My venues',{exact:true})).toBeVisible();
   const save=async(field,action,expected)=>{
    await label(panel,field).fill(reason);await press(panel,action);
    await expect(panel).toContainText(expected);
   };
   await label(panel,'Announcement text').fill(notice);
   await save('Draft reason','Save draft','Draft preview');
   await capture(page,'.notice-controls','preview',dir);
   assert.equal((await call(updates,owner)).notice,null);
   await expect(tenant.getByText(notice)).toHaveCount(0);
   await save('Publication reason','Publish preview','Published message');
   await call(command('notice','publish',1),admin,409);
   await save('Feature reason','Enable shortcut','Calendar shortcut · On');
   await capture(page,'.flag-controls','feature',dir);
   await expect(tenant.getByText(notice)).toBeVisible({timeout:10000});
   const shortcut=tenant.getByRole('link',{name:'Jump to booking calendar'});
   await expect(shortcut).toBeVisible({timeout:10000});
   await capture(tenant,'.business-updates','recipient',dir);
   await shortcut.press('Enter');
   await expect(tenant).toHaveURL(/#calendar-title$/);
   await expect(outside.locator('.business-updates')).toHaveCount(0);
   assert.deepEqual(await call({...updates,business:foreign},other),{notice:null,calendarLink:false});
   await save('Archive reason','Archive announcement','Nothing is live.');
   await save('Feature reason','Disable shortcut','Calendar shortcut · Off');
   await expect(tenant.locator('.business-updates')).toHaveCount(0,{timeout:10000});
   assert.deepEqual(await call(updates,owner),{notice:null,calendarLink:false});
   t.diagnostic('Open workspace received the published announcement and keyboard shortcut, then removed both. Draft and foreign audience stayed private.');

   const marker='DEMO private handoff / registration / excluded@example.invalid';
   await f.admin.query("insert into bookey_ops.audit(business_id,actor,event,reason) values($1,$2,'credentials issued',$3),($4,$5,'foreign event',$3)",
    [business,actors.admin,marker,foreign,actors.foreignOwner]);
   await select(panel,'Maximum entries').selectOption('10');
   await press(panel,'Review audit');
   const log=panel.locator('.audit-controls');
   await expect(log).toContainText('10 entries. Older entries omitted.');
   await expect(log.locator('article')).toHaveCount(10);
   await capture(page,'.audit-controls','audit',dir);
   const pending=page.waitForEvent('download');await press(panel,'Download CSV');
   const download=await pending;assert.equal(download.suggestedFilename(),'bookey-audit.csv');
   const csv=await readFile(await download.path(),'utf8');
   const lines=csv.trimEnd().split('\r\n');
   assert.equal(lines.length,11);
   assert.equal(lines[0],'"business","time","source","record","actor","action","target","correlation","revision"');
   for(const value of [foreign,actors.foreignOwner,reason,notice,'@example.invalid','registration','handoff',phone,auth.password])
    assert.ok(!csv.includes(value));
   const reviewed=await call({action:'scopedAudit',...audit});
   for(const [index,row] of reviewed.rows.entries()){
    assert.ok(lines[index+1].startsWith('"'+business+'",'));
    assert.ok(lines[index+1].includes('"'+row.ref+'"')&&lines[index+1].includes('"'+row.action+'"'));
    assert.ok(row.actor===actors.admin);
   }
   const aliases=new Map([[business,'business-A'],[venue,'venue-A'],[sibling,'venue-B'],[actors.admin,'operator']]);
   if(dir)await writeFile(join(dir,'audit-redacted.csv'),csv.replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g,value=>{
    if(!aliases.has(value))aliases.set(value,'request-'+(aliases.size-3));
    return aliases.get(value);
   }).replaceAll('\r\n','\n'));
   // Existing sessions must check authority again at download time.
   await call({action:'openView',business,operation:randomUUID(),reason},peer);
   await call({action:'exportAudit',...audit},admin,403);
   const active=(await call({action:'session'},peer)).view;
   await call({action:'exitView',entry:active.entry,operation:randomUUID()},peer);
   await t.test('an open form can leave a rejected time but preserves an uncertain operation',async()=>{
    const form=await browser.newPage({viewport:{width:360,height:800},reducedMotion:'reduce'});
    const moderate=(decision,revision)=>call(command('listing',decision,revision,{target:venue}));
    const holdPath='**/api/bookings';
    const choose=form.getByRole('button',{name:'Choose another time',exact:true});
    const time=select(form,'Start time (Colombo)');
    const find=()=>press(form,'Find available times');
    const submit=()=>press(form,'Verify and hold slot');
    const operation=()=>form.evaluate(r=>JSON.parse(sessionStorage.getItem('bookey-hold-'+r))?.key,resource);
    const reservations=async()=>(await f.admin.query('select id,state from bookey_private.reservations where resource_id=$1 and lower(span)<>$2',[resource,monday])).rows;
    await form.goto(url+'/reserve?resource='+resource);
    await label(form,'Date').fill('2030-01-07');await find();
    const [first]=await time.selectOption({index:1});
    await label(form,'Email').fill('open-form@example.invalid');
    await label(form,'Phone (+94)').fill('+94700001112');
    const sent=form.waitForResponse(r=>r.url().endsWith('/api/guest-code'));
    await press(form,'Send verification code');
    const challenge=(await (await sent).json()).proof;
    const otp=await readFile(join(mailbox,challenge),'utf8');
    await label(form,'Email code').fill(otp);
    async function rejected(){
     const result=form.waitForResponse(holdPath);
     await submit();
     const response=await result;
     assert.equal(response.status(),404);
     assert.equal((await response.json()).error,'unavailable');
     assert.equal((await reservations()).length,0);
    }
    await moderate('hold',2);await rejected();
    await expect(choose).toBeEnabled();
    await expect(form.getByRole('status')).toContainText('No hold was created');
    await expect(form.getByText(/result is not yet known/)).toHaveCount(0);
    const refused=await operation();
    await moderate('release',3);
    await form.reload();await choose.press('Enter');
    await expect(label(form,'Date')).toBeEnabled();
    await find();await expect(time).toHaveValue('');
    const [second]=await time.selectOption({index:2});
    assert.notEqual(first,second);
    await label(form,'Email code').fill(otp);
    // A later 404 cannot settle a previously interrupted attempt.
    await form.route(holdPath,route=>route.abort(),{times:1});
    await submit();await expect(form.getByRole('status')).toContainText('Service unavailable');
    const uncertain=await operation();
    assert.ok(refused&&uncertain&&refused!==uncertain);
    await moderate('hold',4);await rejected();
    await expect(form.getByRole('button',{name:'Verify and hold slot'})).toBeEnabled();
    await expect(form.getByText(/result is not yet known/)).toBeVisible();
    await expect(choose).toHaveCount(0);
    assert.ok(await operation()===uncertain);
    await moderate('release',5);
    let committed;
    await form.route(holdPath,async route=>{
     const response=await route.fetch();
     assert.equal(response.status(),201);
     committed=(await response.json()).booking.id;
     await route.abort();
    },{times:1});
    await submit();await expect.poll(()=>!!committed).toBe(true);
    await expect(form.getByRole('button',{name:'Verify and hold slot'})).toBeEnabled();
    await form.reload();
    await press(form,'Confirm pay-at-venue booking');
    await expect(form.locator('.booking-reference')).toHaveText(committed);
    await moderate('hold',6);
    await form.reload();await expect(form.locator('.booking-reference')).toHaveText(committed);
    assert.ok(await operation()===uncertain);
    const rows=await reservations();
    assert.ok(rows.length===1&&rows[0].id===committed&&rows[0].state==='confirmed');
    await moderate('release',7);await form.close();
   });
   await t.test('a temporary 503 clears stale content and the open scheduling workspace recovers',async()=>{
    const staff=await login('/business','staff@example.invalid');
    await select(staff,'Selected venue').selectOption(id(2,6));
    await expect(staff.locator('.access-role')).toContainText('Scheduling Staff');
    const replacement='DEMO · Revised staffing schedule';
    await call(command('notice','draft',3,{body:notice}));await call(command('notice','publish',4));
    await expect(staff.getByText(notice)).toBeVisible({timeout:10000});
    let polls=0,failedAt=0;
    await staff.route('**/api/portal',route=>{
     if(route.request().postDataJSON().action==='businessUpdates'&&++polls===1){
      failedAt=performance.now();
      return route.fulfill({status:503,json:{error:'Temporary outage'}});
     }
     return route.continue();
    });
    await expect(staff.locator('.business-updates')).toHaveCount(0,{timeout:10000});
    assert.ok(failedAt>0);
    await expect(staff.locator('.calendar')).toBeVisible();
    await call(command('notice','draft',5,{body:replacement}));await call(command('notice','publish',6));
    await expect(staff.getByText(replacement)).toBeVisible({timeout:10000});
    assert.ok(polls>=2);
    await expect(staff.getByText(notice)).toHaveCount(0);
    await expect(outside.locator('.business-updates')).toHaveCount(0);
    t.diagnostic('Replacement visible without reload '+Math.round(performance.now()-failedAt)+' ms after one 503.');
   });
   await t.test('losing one membership restores only the remaining workspace',async()=>{
    // Keep a second eligible membership under the same signed-in identity.
    await f.admin.query("insert into public.business_members (business_id,user_id,role,is_demo) values ($1,$2,'staff',true)",[foreign,actors.staff]);
    await f.admin.query('insert into public.staff_venues (business_id,venue_id,user_id,can_schedule,is_demo) values ($1,$2,$3,true,true)',[foreign,id(2,9),actors.staff]);
    const staff=await login('/business','staff@example.invalid');
    const membership=select(staff,'Selected business');
    await expect(membership.locator('option')).toHaveCount(2);
    await membership.selectOption(business);
    await expect(staff.locator('.business-updates')).toBeVisible();
    const signed=await cookie('staff@example.invalid');
    await f.admin.query('update public.business_members set enabled=false where business_id=$1 and user_id=$2',[business,actors.staff]);
    assert.equal((await call({action:'session'},signed)).state,'business');
    await call(updates,signed,403);
    assert.deepEqual(await call({...updates,observe:true},signed),{accessChanged:true});
    await expect(staff.locator('.access-paused')).toBeVisible({timeout:10000});
    await expect(staff.locator('.business-updates')).toHaveCount(0);
    await press(staff,'Check access');
    await expect(membership.locator('option')).toHaveCount(1);
    await expect(membership).toHaveValue(foreign);
    await expect(select(staff,'Selected venue')).toHaveValue(id(2,9));
    await expect(staff.locator('.business-updates')).toHaveCount(0);
   });
   assert.deepEqual(errors,[]);
   t.diagnostic('Downloaded CSV matched ten ordered entries. No free text, contact, credentials, registration data or foreign identifiers.');
  }finally{await browser.close();}
 },{...auth.bindings,BOOKEY_MOCK_MAILBOX:mailbox}));
}));
