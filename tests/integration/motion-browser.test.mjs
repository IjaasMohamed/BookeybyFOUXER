import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {customerFixture} from './customer-fixture.mjs';
import {invoicePortal} from './subscription-portal.mjs';
import {visit,unit,policy,sandbox,call,command} from '../db/community-helpers.mjs';
import {actors} from '../db/policy-matrix.mjs';
import catalogue from '../../src/data/sports.json' with {type:'json'};

const day='2030-01-07',dir=process.env.BOOKEY_MOTION_CAPTURE;
const sharp=dir?createRequire(createRequire(import.meta.url).resolve('next/package.json'))('sharp'):null;
const button=(p,name)=>p.getByRole('button',{name,exact:true});
const press=(p,name)=>button(p,name).press('Enter');
const label=(p,name)=>p.getByLabel(name,{exact:true});
const samples=p=>p.evaluate(()=>window.samples);
const names=async p=>(await samples(p)).map(s=>s.name);
const variants=[['mobile',360,800],['tablet',768,1024],['desktop',1440,1000],['4k',3840,2160]];
async function audit(page,selector,name){
 const panel=page.locator(selector);
 for(const [size,width,height] of variants){
  await page.setViewportSize({width,height});
  for(const theme of ['dark','light']){
   await label(page,'Light theme').setChecked(theme==='light');
   await expect(page.locator('html')).toHaveCSS('color-scheme',theme);
   assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
   const axe=await new AxeBuilder({page}).include(selector).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
   assert.deepEqual(axe.violations.map(x=>x.id),[]);
   if(dir&&['mobile','desktop'].includes(size)){
    await mkdir(dir,{recursive:true});
    await sharp(await panel.screenshot({mask:[panel.locator('input,[data-sensitive],.audit-actor,code')]}))
     .webp({quality:72}).toFile(join(dir,[name,size,theme].join('-')+'.webp'));
   }
  }
 }
 console.log(name,'8 focused axe and fit checks, both themes at 360/768/1440/3840');
}

// Observe actual browser animations, without changing the clock, keyframes or production code.
function observe(){
 const animate=Element.prototype.animate;
 window.samples=[];window.effects=[];window.shifts=[];
 new PerformanceObserver(list=>{for(const e of list.getEntries())window.shifts.push(e.startTime);}).observe({type:'layout-shift'});
 Element.prototype.animate=function(...args){
  const a=animate.apply(this,args);
  const name=this.dataset.effect||(
   this.matches('dialog')?'drawer':this.closest('.league-total')?'tier':
   this.closest('.calendar-figures')?'counter':this.closest('.calendar')?'arrival':'press');
  const row={name,ms:a.effect.getTiming().duration,start:Math.round(performance.now())};
  window.samples.push(row);window.effects.push(a);
  a.finished.then(()=>row.end=Math.round(performance.now()),()=>row.cancelled=true);
  return a;
 };
}
async function effectChunk(){
 const path='.next/static/chunks';
 for(const file of await readdir(path)){
  if(file.endsWith('.js')&&(await readFile(join(path,file),'utf8')).includes('rotate(-110deg)'))return '**/'+file+'*';
 }
 throw Error('Optional effect chunk missing');
}
function scenario(name,run){
 test(name,{timeout:240000},async()=>customerFixture(async data=>{
  const browser=await chromium.launch({executablePath:chromiumPath()});
  const errors=[];
  async function open(reducedMotion='no-preference'){
   const ctx=await browser.newContext({viewport:{width:360,height:800},reducedMotion,timezoneId:'Asia/Colombo'});
   const page=await ctx.newPage();
   await page.addInitScript(observe);
   page.setDefaultTimeout(12000);
   page.on('pageerror',e=>errors.push(e.name));
   page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('net::ERR_FAILED'))errors.push('console');});
   return page;
  }
  try{await run({...data,open});assert.deepEqual(errors,[]);}
  catch(e){
   // Playwright exceptions can contain form values. Only emit the check location and category.
   throw Error(e.name+' at '+e.stack?.match(/motion-browser.test.mjs:\d+/g)?.join(', '),{cause:undefined});
  }finally{await browser.close();}
 }));
}

scenario('Catalogue scenes, visibility, live preference changes and static fallback',async({url,db,open})=>{
 const effects=['kick','roll','roll','ripple','dice','bounce','shuttle','bounce','pixels','pixels'];
 assert.equal(Object.keys(catalogue).length,effects.length);
 const page=await open(),path='/search?destination=Colombo&sport=';
 const scene=page.locator('.sport-scene');
 for(const [i,[id,title]] of Object.entries(catalogue).entries()){
  await db.query('update public.resources set sport_id=$1 where id=$2',[id,unit]);
  await page.goto(url+path+id);
  await expect(scene).toHaveAttribute('data-sport',id);
  await expect(page.locator('.unit-list')).toContainText(title);
  await scene.scrollIntoViewIfNeeded();
  await expect.poll(()=>names(page)).toContain(effects[i]);
  if(i===1){
   await expect.poll(async()=>(await samples(page)).some(s=>s.end)).toBe(true);
   const timing=await page.evaluate(()=>{
    const {start,end,ms}=window.samples[0];
    return {start,end,ms,shifts:window.shifts.filter(t=>t>=start&&t<=end).length};
   });
   assert.equal(timing.shifts,0);
   console.log('Roll timing',JSON.stringify(timing));
  }
  if(i===0){
   const state=()=>page.evaluate(()=>window.effects[0].playState);
   const visibility=hidden=>page.evaluate(h=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:h});
    document.dispatchEvent(new Event('visibilitychange'));
   },hidden);
   await visibility(true);await expect.poll(state).toBe('paused');
   await page.waitForTimeout(100);
   await visibility(false);await expect.poll(state).toBe('running');
   await page.setViewportSize({width:360,height:270});
   await page.evaluate(()=>scrollTo(0,document.body.scrollHeight));
   await expect.poll(state).toBe('paused');
   await page.waitForTimeout(100);
   await scene.scrollIntoViewIfNeeded();await expect.poll(state).toBe('running');
   await page.emulateMedia({reducedMotion:'reduce'});
   await expect.poll(state).toBe('idle');
   await expect(scene.locator('[data-effect]')).toHaveCSS('transform','none');
   await page.emulateMedia({reducedMotion:'no-preference'});
   assert.deepEqual(await names(page),['kick']);
   console.log('Kick paused on simulated document.hidden and real scroll independently, resumed twice, preference cancelled without replay');
   await audit(page,'.unit-list li','discovery');
  }
  await page.getByRole('link',{name:'View venue details'}).press('Enter');
  await expect(page.locator('.venue-sport')).toContainText(title);
  await expect(scene).toHaveAttribute('data-sport',id);
  await expect(page.getByRole('link',{name:'Choose a slot'})).toBeVisible();
  if(i===3)await audit(page,'.venue-sport','venue');
 }
 await db.query("insert into bookey_catalog.sports values('future','DEMO Future sport')");
 await db.query("update public.resources set sport_id='future' where id=$1",[unit]);
 const reduced=await open('reduce');
 let requests=0;
 await reduced.route(await effectChunk(),r=>{requests++;return r.abort();});
 await reduced.goto(url+'/venue/'+unit);
 await expect(reduced.locator('.venue-sport')).toContainText('DEMO Future sport');
 await expect(reduced.locator('.sport-scene')).toHaveAttribute('data-sport','indoor-games');
 await reduced.waitForTimeout(400);
 assert.equal(requests,0);assert.deepEqual(await names(reduced),[]);
 await reduced.emulateMedia({reducedMotion:'no-preference'});await reduced.reload();
 await expect.poll(()=>requests).toBeGreaterThan(0);
 await expect(reduced.locator('.venue-sport')).toContainText('DEMO Future sport');
 await reduced.getByRole('link',{name:'Choose a slot'}).press('Enter');
 await label(reduced,'Date').fill(day);
 await press(reduced,'Find available times');
 await reduced.getByLabel('Start time (Colombo)').waitFor();
 console.log('10 sport pairs, future label, reduced initial zero imports and aborted chunk with usable booking');
});

scenario('A stalled import cannot delay a real hold, confirmation or ticket recovery',async({db,url,mailbox,open})=>{
 await sandbox(db);
 const p=await open(),client=await p.context().newCDPSession(p);
 await client.send('Network.enable');
 await client.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:204800,uploadThroughput:93750});
 await client.send('Emulation.setCPUThrottlingRate',{rate:4});
 let pending=false;
 const gate=Promise.withResolvers(),posts=[];
 await p.route(await effectChunk(),async r=>{
  pending=true;await gate.promise;pending=false;await r.continue();
 });
 p.on('request',r=>{if(r.url().endsWith('/api/bookings'))posts.push(r.postDataJSON().action);});
 await p.goto(url+'/reserve?resource='+unit);
 await label(p,'Date').fill(day);
 await press(p,'Find available times');
 await expect.poll(()=>pending).toBe(true);
 const start=p.getByLabel('Start time (Colombo)');
 const [chosen]=await start.selectOption({index:1});
 const email='motion@example.invalid';
 await label(p,'Email').fill(email);
 await label(p,'Phone (+94)').fill('+94700000005');
 const sent=p.waitForResponse(r=>r.url().endsWith('/api/guest-code'));
 await press(p,'Send verification code');
 const proof=(await (await sent).json()).proof;
 await label(p,'Email code').fill(await readFile(join(mailbox,proof),'utf8'));
 assert.ok((await label(p,'Email').inputValue())===email&&await start.inputValue()===chosen&&pending);
 await press(p,'Verify and hold slot');
 const timer=p.getByRole('timer'),price=p.locator('.quote-total');
 await expect(timer).toBeVisible();await expect(price).toContainText('LKR');
 const remaining=()=>timer.innerText().then(s=>s.match(/\d+/g).reduce((n,d)=>n*60+Number(d),0));
 const before=await remaining(),total=await price.innerText();
 await p.emulateMedia({reducedMotion:'reduce'});
 await expect.poll(remaining).toBeLessThan(before);
 assert.equal(await price.innerText(),total);
 assert.ok(pending);
 await press(p,'Confirm pay-at-venue booking');
 const ticket=p.getByRole('heading',{name:'Your booking ticket'});
 await ticket.waitFor();assert.ok(pending);
 assert.deepEqual(posts,['hold','confirm']);
 const rows=(await db.query('select state,lower(span) as at from bookey_private.reservations')).rows;
 assert.ok(rows.length===1&&rows[0].state==='confirmed'&&Date.parse(rows[0].at)===Date.parse(chosen));
 gate.resolve();await expect.poll(()=>pending).toBe(false);
 await p.reload();await ticket.waitFor();
 console.log('4x CPU / 150ms / 1.6384 Mbps, chunk gated through email + OTP, one hold, clock advanced at fixed total, one confirm, one persisted reservation, ticket reopened');
});

scenario('Exact calendar updates, keyboard focus and Escape during a delayed save',async({fixture,url,auth,open,db})=>{
 const {cookie}=await invoicePortal(url).signIn('tenant@example.invalid',auth.password);
 const p=await open(),quiet=await open('reduce');
 const total=page=>page.locator('.calendar-figures dd[aria-live]');
 for(const page of [p,quiet]){
  await page.context().addCookies([{name:'bookey_portal',value:cookie.slice(cookie.indexOf('=')+1),url,httpOnly:true}]);
  const calendar=Promise.withResolvers();
  await page.route('**/api/portal',async r=>{
   if(r.request().postDataJSON().action==='calendar')await calendar.promise;
   await r.continue();
  });
  await page.goto(url+'/business/login');
  await label(page,'Calendar date').fill(day);
  await expect(page.locator('.calendar-loading')).toBeVisible();
  await expect(button(page,'Add booking')).toBeEnabled();
  await expect(page.locator('.desk-tools')).not.toBeInViewport();
  await expect(page.locator('.site-footer')).not.toBeInViewport();
  calendar.resolve();
  await expect(page.locator('.day-title')).toContainText(day);
  await page.unroute('**/api/portal');
  await expect(total(page)).toHaveText('0');
  await total(page).scrollIntoViewIfNeeded();
  assert.deepEqual(await names(page),[]);
 }
 await visit(fixture,{complete:false});
 for(const page of [p,quiet]){
  await expect(total(page)).toHaveText('1',{timeout:10000});
  await expect(page.locator('.calendar [role=status] .feedback-value')).toContainText('1 new booking received');
 }
 await expect.poll(()=>names(p)).toContain('counter');
 await expect.poll(()=>names(p)).toContain('arrival');
 await expect.poll(async()=>(await samples(p)).filter(s=>s.end).length).toBe(2);
 await press(quiet,'Add booking');await quiet.getByRole('dialog').waitFor();
 await quiet.keyboard.press('Escape');await expect(button(quiet,'Add booking')).toBeFocused();
 assert.deepEqual(await names(quiet),[]);await quiet.context().close();
 await press(p,'Add booking');
 const form=p.getByRole('dialog',{name:'Add booking',exact:true});
 await expect(form).toBeVisible();
 const inside=()=>form.evaluate(el=>el.contains(document.activeElement)&&el.matches(':modal'));
 await p.keyboard.press('Shift+Tab');await p.keyboard.press('Tab');
 assert.ok(await inside());
 await button(p,'Today').evaluate(el=>el.focus());assert.ok(await inside());
 await expect.poll(()=>names(p)).toContain('drawer');
 await form.getByLabel('Booking start (Colombo)').selectOption({label:'10:00'});
 await label(form,'Customer name').fill('DEMO Guest');await label(form,'Customer phone (+94)').fill('070 000 0007');
 await expect(form.getByLabel('Booking channel').locator('option[value=walk_in]')).toHaveText('Walk-in');
 await press(form,'Review booking quote');await expect(form.locator('.owner-quote')).toContainText('LKR');
 const gate=Promise.withResolvers();let saves=0;
 await p.route('**/api/portal',async r=>{
  if(r.request().postDataJSON().action==='ownerBooking'){saves++;await gate.promise;}
  await r.continue();
 });
 await press(form,'Create booking');await expect.poll(()=>saves).toBe(1);
 await expect(button(form,'Close add booking')).toBeDisabled();
 await p.keyboard.press('Escape');await p.keyboard.press('Enter');
 await expect(form).toBeVisible();assert.ok(await inside());
 await expect(form.locator('button[type=submit]')).toBeDisabled();
 gate.resolve();
 const details=p.getByRole('dialog',{name:'Booking details'});
 await expect(details).toContainText('Phone reservation');
 await expect(details).toContainText('Walk-in');
 await expect(details).toContainText('Unknown');
 await expect(total(p)).toHaveText('2');
 await p.keyboard.press('Escape');
 await expect.poll(()=>p.evaluate(()=>document.activeElement.matches('[data-booking]'))).toBe(true);
 assert.equal(saves,1);
 assert.equal((await db.query("select count(*)::int n from bookey_private.booking_details where channel='phone'")).rows[0].n,1);
 console.log('Native modal, inert background, Escape blocked during single save, Escape to recorded booking, reduced exact totals without effects');
 const shifts=await p.evaluate(()=>window.shifts.filter(t=>window.samples.some(s=>
  ['counter','arrival'].includes(s.name)&&t>=s.start&&t<=s.end)).length);
 assert.equal(shifts,0);console.log('Counter and arrival shifts',shifts);
 console.log('Calendar timings',JSON.stringify(await samples(p)));
 await audit(p,'.calendar-figures','calendar');
});

scenario('Fictional completed visit earns one tier, including refresh, reopen and reversal',async({fixture,db,url,open,mail})=>{
 await sandbox(db);
 await call(fixture,actors.admin,command(policy));
 const {booking,token}=await visit(fixture,{complete:true});
 const p=await open(),email='progress@example.invalid';
 await p.goto(url+'/account');
 await press(p,'Create account');await label(p,'Email').fill(email);
 await label(p,'New password (12 or more characters)').fill(randomUUID());
 await press(p,'Create account');await label(p,'Account code').waitFor();
 await label(p,'Account code').fill(mail.get(email).code);await press(p,'Verify email');
 await button(p,'League').waitFor();
 await p.evaluate(({id,token})=>sessionStorage.setItem('bookey-ticket-'+id,JSON.stringify({id,token})),{id:booking,token});
 await p.goto(url+'/ticket?id='+booking);
 await p.getByRole('link',{name:'Add this booking to my account'}).press('Enter');
 await press(p,'Add this booking to my account');await p.getByText('Booking saved to your account.').waitFor();
 await press(p,'League');
 const notice=p.getByText(/Level up! You reached Silver/);
 await notice.waitFor();await p.locator('.league-total').scrollIntoViewIfNeeded();
 await expect(p.locator('.league-score')).toHaveText('10 points');
 await expect.poll(async()=>(await samples(p)).some(s=>s.name==='tier'&&s.end)).toBe(true);
 await p.emulateMedia({reducedMotion:'reduce'});await p.emulateMedia({reducedMotion:'no-preference'});
 await audit(p,'.league-total','league');
 assert.deepEqual(await names(p),['tier']);console.log('Tier timing',JSON.stringify(await samples(p)));
 await press(p,'Refresh Bookey League');await expect(notice).toHaveCount(0);
 await expect(p.locator('.league-score')).toHaveText('10 points');
 assert.deepEqual(await names(p),['tier']);
 await p.reload();await press(p,'League');await expect(p.locator('.league-score')).toHaveText('10 points');
 await expect(notice).toHaveCount(0);
 await press(p,'Privacy & updates');await p.locator('.inbox').waitFor();await press(p,'League');
 await expect(p.locator('.league-score')).toHaveText('10 points');await expect(notice).toHaveCount(0);
 await call(fixture,actors.admin,command({cmd:'correct',booking,cause:'no_show',reason:'DEMO attendance correction'}));
 await press(p,'Refresh Bookey League');
 await expect(p.locator('.league-score')).toHaveText('0 points');
 await expect(p.locator('.league-total h3')).toHaveText('Bronze');
 await expect(notice).toHaveCount(0);await expect(p.getByText('No live benefits apply.')).toBeVisible();
 assert.deepEqual(await names(p),[]);
 assert.equal((await db.query('select count(*)::int n from bookey_community.announced')).rows[0].n,1);
 console.log('Bronze to Silver once, 10 to 0 after no-show, one ledger announcement, no replay');
});

scenario('Populated recent searches stay still through repeated catalogue rolls',async({url,db,open})=>{
 const path=url+'/search?destination=Colombo&sport=';
 for(const [width,height] of [[360,800],[3840,2160]]){
  const p=await open();
  await p.setViewportSize({width,height});
  await p.goto(path+'futsal');
  await expect.poll(()=>p.evaluate(()=>JSON.parse(localStorage.getItem('bookey-recent-search'))?.[0])).toBe('futsal');
  const timings=[];
  for(let i=0;i<8;i++){
   const sport=i%2?'8-ball':'snooker';
   await db.query('update public.resources set sport_id=$1 where id=$2',[sport,unit]);
   await p.goto(path+sport);
   await expect(p.locator('.recent a')).toHaveCount(i?3:2);
   await p.locator('.sport-scene').scrollIntoViewIfNeeded();
   await expect.poll(async()=>(await samples(p)).some(s=>s.name==='roll'&&s.end)).toBe(true);
   const timing=await p.evaluate(()=>{
    const {start,end}=window.samples.find(s=>s.name==='roll');
    return {start,end,shifts:window.shifts.filter(t=>t>=start&&t<=end).length,total:window.shifts.length};
   });
   assert.equal(timing.shifts,0);
   assert.equal(timing.total,0);
   timings.push([timing.start,timing.end]);
  }
  console.log('History roll windows, zero shifts',width,JSON.stringify(timings));
  await p.close();
 }
});
