import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {customerFixture} from './customer-fixture.mjs';
import {seed,search} from './discovery-fixture.mjs';
import {invoicePortal} from './subscription-portal.mjs';
import {actors} from '../db/policy-matrix.mjs';
import {ownerResource as first,secondResource as second,ownerVenue as venue,ownerCall,scheduler} from '../db/owner-fixture.mjs';

const field=(p,name)=>p.getByLabel(name,{exact:true});
const press=(p,name)=>p.getByRole('button',{name,exact:true}).press('Enter');
const capture=process.env.BOOKEY_DISCOVERY_CAPTURE;
async function expectSecondPhoto(card,timeout=10000){
 const image=card.getByAltText('DEMO hall 2',{exact:true});
 await expect(image).toBeVisible();
 await image.scrollIntoViewIfNeeded();
 await expect.poll(()=>image.evaluate(async img=>{
  if(!img.complete||img.currentSrc!==img.src||!img.naturalWidth||!img.naturalHeight)return false;
  try{await img.decode();}catch{return false;}
  return img.complete&&img.currentSrc===img.src&&img.naturalWidth>0&&img.naturalHeight>0;
 }),{timeout,message:'Second gallery photo must decode with positive dimensions'}).toBe(true);
}
async function audit(p,stage){
 const {width}=p.viewportSize();
 const theme=await p.locator('html').evaluate(el=>getComputedStyle(el).colorScheme);
 const result=await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
 assert.deepEqual(result.violations.map(v=>[stage,v.id,v.nodes.slice(0,2).map(n=>n.target)]),[]);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),stage+' fit '+width);
 if(capture){
  await mkdir(capture,{recursive:true});
  await p.screenshot({path:join(capture,stage+'-'+width+'-'+theme+'.jpg'),quality:58,fullPage:true,
   mask:[p.locator('input[type=email],input[type=tel],input[autocomplete=one-time-code],textarea,[data-sensitive],.booking-reference,[data-testid=ticket-qr],footer')]});
 }
}
test('WO10A independent discovery, exact second court, requote, replay, policy, receipt, QR and scoped details',{timeout:150000},()=>customerFixture(async f=>{
 const {url,db,fixture,mailbox,auth}=f;
 await seed(f);
 await db.query('insert into bookey_privacy.rehearsal values(true)');
 const {call,signIn}=invoicePortal(url),{cookie}=await signIn(auth.email,auth.password);
 const browser=await chromium.launch({executablePath:chromiumPath()});
 try{
 const ctx=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce',permissions:['geolocation'],geolocation:{latitude:6.93,longitude:79.87,accuracy:10}});
 ctx.setDefaultTimeout(11000);
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.name));
 p.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.type());});
 await p.goto(url+search+'&view=map');
 const card=p.locator('.found li').filter({hasText:'DEMO Court B'});
 await expect(card).toContainText('2 matching units at this time');
 await expect(p.locator('.found li')).toHaveCount(4);
 await press(p,'Near me');await expect(card).toContainText('1.0 km');
 await press(p,'Zoom in');await press(p,'Zoom out');
 await press(card,'Next photo');await expectSecondPhoto(card);
 assert.doesNotMatch(p.url()+await p.evaluate(()=>JSON.stringify(localStorage)),/6\.93|79\.87/);
 await audit(p,'map');
 await card.getByRole('link',{name:'View venue details'}).press('Enter');
 await expect(p.locator('link[rel=canonical]')).toHaveAttribute('href','http://127.0.0.1/venue/'+first);
 assert.match(p.url(),new RegExp(second));
 await expect(p.locator('.public-gallery img')).toHaveCount(2);
 await p.getByRole('link',{name:'Games and prices'}).press('Enter');
 await audit(p,'venue');
 await db.query('update public.resources set is_listed=false where id=$1',[first]);
 await p.reload();
 const canonical='http://127.0.0.1/venue/'+second;
 await expect(p.locator('link[rel=canonical]')).toHaveAttribute('href',canonical);
 assert.equal(JSON.parse(await p.locator('script[type="application/ld+json"]').textContent()).url,canonical);
 const map=await (await fetch(url+'/sitemap.xml')).text();
 assert.ok(map.includes(canonical)&&!map.includes(first));
 const retired=await (await fetch(url+'/venue/'+first)).text();
 assert.ok(!retired.includes('DEMO Court A'));
 const current=await (await fetch(url+search)).text();
 assert.ok(current.includes('DEMO Court B')&&!current.includes('DEMO Court A'));
 await p.getByRole('link',{name:'Reserve DEMO Court B · 10:00'}).press('Enter');
 await p.waitForURL(u=>u.pathname==='/reserve');
 assert.match((await (await fetch(p.url())).text()).split('</main>')[0],/3,050.00/);
 const start=field(p,'Start time (Colombo)');
 await expect(start.locator('option:checked')).toHaveText('10:00');
 await expect(field(p,'Players')).toHaveValue('4');await expect(field(p,'Teams')).toHaveValue('2');
 await field(p,'DEMO rackets quantity').fill('1');
 await expect(start).toHaveValue('');
 await start.selectOption({label:'10:00'});
 await expect(p.locator('.estimate')).toContainText('3,552.00');
 await audit(p,'details');
 await field(p,'Guest name').fill('DEMO private visitor');await field(p,'Special requests').fill('DEMO private bench');
 await field(p,'Email').fill('guest@example.invalid');await field(p,'Phone (+94)').fill('+94700000007');
 const mail=p.waitForResponse(r=>r.url().endsWith('/api/guest-code'));
 await press(p,'Send verification code');
 const otp=await readFile(join(mailbox,(await (await mail).json()).proof),'utf8');
 const rate=n=>db.query('update public.price_rules set hourly_minor=$1 where resource_id=$2',[n,second]);
 await rate(350000);
 const verify=async status=>{
  await field(p,'Email code').fill(otp);
  const response=p.waitForResponse(r=>r.url().endsWith('/api/bookings')&&r.request().postDataJSON().action==='hold');
  await press(p,'Verify and hold slot');
  const r=await response;
  assert.equal(r.status(),status);return r.json();
 };
 assert.equal((await verify(409)).error,'quote_changed');
 await expect(p.locator('.estimate')).toContainText('4,052.00');
 await expect(start.locator('option:checked')).toHaveText('10:00');
 assert.equal((await db.query('select count(*) n from bookey_private.reservations')).rows[0].n,'0');
 await p.route('**/api/bookings',async route=>{
  const response=await route.fetch();await new Promise(resolve=>setTimeout(resolve,450));await route.fulfill({response});
 },{times:1});
 const {booking}=await verify(201);
 assert.equal(booking.resource,second);assert.equal(booking.quote.total,405200);
 assert.equal(new Date(booking.start).toISOString(),'2030-01-07T04:30:00.000Z');
 await expect(p.getByRole('timer')).toBeVisible();
 await rate(800000);await ctx.setOffline(true);await ctx.setOffline(false);await p.reload();
 await expect(p.locator('.hold-receipt')).toContainText('4,052.00');
 await audit(p,'hold');
 for(const cmd of ['approved','published'])assert.equal((await call({action:'privacy',request:{cmd,version:1,kind:'booking'}},cookie)).status,200);
 const confirm='Confirm pay-at-venue booking';
 await press(p,confirm);await press(p,'Refresh terms');
 await expect(p.getByRole('button',{name:confirm})).toBeDisabled();
 await field(p,'I agree to these booking terms').press('Space');await press(p,confirm);
 await expect(p.locator('.booking-ticket')).toContainText('4,052.00');
 await p.reload();await expect(p.locator('.booking-ticket')).toContainText('DEMO Court B');
 await audit(p,'ticket');
 const download=async label=>{
  const got=p.waitForEvent('download');await press(p,label);
  return readFile(await (await got).path(),'utf8');
 };
 const receipt=JSON.parse(await download('Download receipt')),cal=await download('Download calendar');
 assert.equal(receipt.id,booking.id);assert.equal(receipt.payment.totalMinor,405200);assert.equal(receipt.termsVersion,1);
 assert.equal(receipt.baseMinor+receipt.addonsMinor+receipt.feeMinor,405200);
 assert.match(cal,/DTSTART:20300107T043000Z/);assert.match(cal,/DTEND:20300107T053000Z/);
 const share=decodeURIComponent(await p.getByRole('link',{name:'Open WhatsApp composer'}).getAttribute('href'));
 assert.doesNotMatch(share+cal+JSON.stringify(receipt),/private visitor|private bench|manage|94700000007|example.invalid/);
 assert.ok(!share.includes(booking.id));
 const qr=join(mailbox,'qr.png');await p.getByTestId('ticket-qr').screenshot({path:qr});
 const decoded=execFileSync('zbarimg',['--quiet','--raw',qr],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 assert.equal(decoded,'bookey:booking:'+booking.id);
 const detail=actor=>ownerCall(fixture,'select bookey_ops.booking_detail($1,$2) value',[venue,booking.id],actor);
 for(const actor of [actors.owner,scheduler]){
  const d=await detail(actor);assert.equal(d.customer.name,'DEMO private visitor');assert.equal(d.teams,2);
  assert.equal(d.requests,'DEMO private bench');assert.equal(d.customer.provenance,'supplied_unverified');
 }
 assert.equal((await detail(actors.staff)).customer,null);await assert.rejects(detail(actors.foreignOwner),{code:'BK403'});
 const file=(await db.query('select bookey_privacy.file_data(null,$1) x',[booking.id])).rows[0].x;
 assert.equal(file.supplied[0].requests,'DEMO private bench');
 await db.query('update bookey_test_meta.clock set at=$1',[booking.start]);
 const scan={booking:decoded.slice("bookey:booking:".length),reason:"DEMO attendance"};
 await ownerCall(fixture,'select bookey_ops.desk($1,$2,$3,$4) value',[venue,randomUUID(),'check_in',scan]);
 assert.equal((await detail(scheduler)).desk,'checked_in');
 const state=(await db.query('select resource_id,state,venue_minor+fee_minor total from bookey_private.reservations')).rows;
 assert.deepEqual(state,[{state:'confirmed',resource_id:second,total:'405200'}]);
 for(const path of [search,'/venue/'+second,'/api/availability?configured=1&resource='+second+'&date=2030-01-07']){
  const r=await fetch(url+path);assert.match(r.headers.get('cache-control'),/no-store/);assert.doesNotMatch(await r.text(),/private bench|private visitor|94700000007/);
 }
 await p.getByRole('link',{name:'Manage booking'}).press('Enter');await expect(p.locator('main')).toContainText('DEMO Court B');
 assert.deepEqual(errors,[]);
 }finally{await browser.close();}
},{BOOKEY_PUBLIC_ORIGIN:'http://127.0.0.1'}));

test('WO10A multi-viewport keyboard, location refusal, filters, favourites and language fallback',{timeout:180000},()=>customerFixture(async f=>{
 await seed(f);
 const browser=await chromium.launch({executablePath:chromiumPath()});
 try{
 const ctx=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce'});
 const p=await ctx.newPage();
 p.setDefaultTimeout(12000);
 const errors=[];p.on('pageerror',e=>errors.push(e.name));
 await p.addInitScript(()=>{
  Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(_,reject){window.refused=true;reject();}}});
 });
 await p.goto(f.url+'/account');await press(p,'Create account');
 const email='player@example.invalid';
 await field(p,'Email').fill(email);await field(p,'New password (12 or more characters)').fill(randomUUID());
 await press(p,'Create account');await field(p,'Account code').waitFor();
 await field(p,'Account code').fill(f.mail.get(email).code);await press(p,'Verify email');
 await p.getByRole('button',{name:'Profile'}).waitFor();
 await p.goto(f.url+search);
 assert.equal(await p.evaluate(()=>window.refused),undefined);
 await press(p,'Near me');await expect(p.locator('main')).toContainText('Location unavailable');
 const card=p.locator('.found li').filter({hasText:'Court B'});
 await press(card,'Save to favourites');await expect(card).toContainText('Saved to favourites.');
 await p.reload();await press(card,'Remove favourite');await expect(card).toContainText('Removed from favourites.');
 await press(p,'Clear searches');assert.ok(!await p.evaluate(()=>localStorage.getItem('bookey-recent-search')));
 for(const sort of ['top','price','rating','distance','popularity']){
  await p.locator('.find-options summary').press('Enter');
  await p.getByRole('combobox',{name:'Sort by',exact:true}).selectOption(sort);await press(p,'Search units');
  await p.waitForURL(u=>u.searchParams.get('sort')===sort);await expect(card).toBeVisible();
 }
 await p.locator('.find-options summary').press('Enter');
 await field(p,'Facility').fill('Parking');await p.getByRole('combobox',{name:'View',exact:true}).selectOption('grid');await press(p,'Search units');
 await expect(p.locator('.found.grid li')).toHaveCount(2);
 const href=await card.getByRole('link',{name:'View venue details'}).getAttribute('href');
 await p.goto(f.url+href);
 await field(p,'Ask the venue').fill('DEMO Is equipment available?');
 await press(p,'Submit question');
 await expect(p.locator('main')).toContainText('Submitted for review.');
 assert.equal((await f.db.query("select from bookey_community.questions where venue=$1 and status='asked'",[venue])).rowCount,1);
 await p.reload();await expect(p.locator('main')).not.toContainText('DEMO Is equipment available?');
 for(const [width,height] of [[360,800],[768,1024],[1440,960],[3840,2160]]){
  await p.setViewportSize({width,height});
  for(const [view,path] of [['grid',search+'&view=grid'],['games',href],['reserve','/reserve?resource='+second+'&slots=2&'+search.slice(8)]]){
   await p.goto(f.url+path);
   if(view==='reserve')await field(p,'Guest name').waitFor();
   for(const theme of ['light','dark']){
    await p.locator('#light-theme').setChecked(theme==='light');
    await expect(p.locator('html')).toHaveCSS('color-scheme',theme);
    await audit(p,view);
   }
   for(const lang of ['si','ta','en']){
    await p.locator('.language-menu').selectOption(lang);
    await expect(p.locator('html')).toHaveAttribute('lang',lang);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),view+' '+lang+' '+width);
    if(lang!=='en'&&view==='games')assert.ok(await p.locator('main [lang=en]').count());
   }
  }
 }
 assert.deepEqual(errors,[]);
 }finally{await browser.close();}
}));

test('WO10A radius retains ordered IDs under keyboard switches with one volatile fix',()=>customerFixture(async f=>{
 await seed(f);
 const browser=await chromium.launch({executablePath:chromiumPath()});
 try{
  const ctx=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce'});
  const p=await ctx.newPage(),requests=[];
  p.setDefaultTimeout(11000);
  p.on('request',r=>requests.push(r.url()+' '+(r.postData()??'')));
  await p.addInitScript(()=>{
   window.fixes=0;
   Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(ok,fail){
    window.fixes++;
    if(window.deny)return fail();
    ok({coords:{latitude:6.931234,longitude:79.875432,accuracy:25}});
   }}});
  });
  await p.goto(f.url+search+'&km=5&sort=distance&cancel=1&facility=Parking');
  const recovery=p.getByRole('link',{name:'Remove distance filter and show all matching venues'});
  await expect(recovery).toBeVisible();await expect(p.locator('main')).not.toContainText('No matching units');
  assert.equal(await p.evaluate(()=>window.fixes),0);
  await press(p,'Near me');
  const ids=()=>p.locator('.found li').evaluateAll(rows=>rows.map(row=>row.dataset.resource));
  for(const view of ['list','map','grid','list']){
   if(view!=='list'||new URL(p.url()).searchParams.has('view'))await p.getByRole('link',{name:view,exact:true}).press('Enter');
   await expect(p.locator('.found.'+view+' li')).toHaveCount(2);
   assert.deepEqual(await ids(),[first,second]);
   await expect(p.locator('.found')).toContainText('including the service fee');
   assert.equal(await p.evaluate(()=>window.fixes),1);
   assert.equal(new URL(p.url()).searchParams.get('km'),'5');
  }
  await p.goBack();await expect(p.locator('.found.grid li')).toHaveCount(2);
  const persisted=await p.evaluate(()=>JSON.stringify([history.state,localStorage,sessionStorage,document.cookie]));
  assert.doesNotMatch(JSON.stringify([persisted,requests,p.url()]),/6\.931234|79\.875432/);
  await p.reload();await expect(recovery).toBeVisible();
  await p.evaluate(()=>window.deny=true);await press(p,'Near me');
  await expect(p.locator('main')).toContainText('Location unavailable');
  await expect(p.locator('main')).not.toContainText('No matching units');
  await recovery.press('Enter');await expect(p.locator('.found li')).toHaveCount(2);
 }finally{await browser.close();}
}));

test('WO10A second gallery image waits for delayed decoding and rejects missing pixels',{timeout:60000},()=>customerFixture(async f=>{
 await seed(f);
 const {id}=(await f.db.query('select id from bookey_private.gallery_assets where venue_id=$1 and position=2',[venue])).rows[0];
 const secondUrl=f.url+'/api/gallery/'+id;
 const browser=await chromium.launch({executablePath:chromiumPath()});
 try{
  for(const missing of [false,true]){
   const p=await browser.newPage({viewport:{width:360,height:800}});
   p.setDefaultTimeout(10000);
   await p.route(secondUrl,async route=>{
    if(missing)return route.fulfill({status:404,body:''});
    // Inject network latency only. Success always depends on the decoded image.
    await new Promise(resolve=>setTimeout(resolve,550));
    await route.continue();
   });
   await p.goto(f.url+search);
   const card=p.locator('.found li').filter({hasText:'DEMO Court B'});
   const response=p.waitForResponse(secondUrl);
   await press(card,'Next photo');
   const image=card.getByAltText('DEMO hall 2',{exact:true});
   await expect(image).toHaveAttribute('src','/api/gallery/'+id);
   if(missing){
    assert.equal((await response).status(),404);
    await assert.rejects(expectSecondPhoto(card,1200),/Second gallery photo must decode with positive dimensions/);
    assert.equal(await image.evaluate(i=>i.naturalWidth),0);
   }else{
    await expectSecondPhoto(card);
    assert.equal((await response).status(),200);
    assert.deepEqual(await image.evaluate(i=>[i.complete,i.naturalWidth,i.naturalHeight]),[true,112,70]);
   }
   await p.close();
  }
 }finally{await browser.close();}
}));

test('WO10A guest-only results and profile never request a session, public answers and booking remain available',()=>customerFixture(async f=>{
 await seed(f);
 const author=randomUUID();
 await f.db.query('insert into auth.users(id,email_confirmed_at) values($1,now())',[author]);
 await f.db.query("insert into bookey_community.questions(id,revision,venue,author,editor,question,answer,status) values($1,1,$2,$3,$4,'DEMO Public question','DEMO Published answer','approved')",[randomUUID(),venue,author,actors.admin]);
 const browser=await chromium.launch({executablePath:chromiumPath()});
 try{
  const p=await browser.newPage(),errors=[],reads=[];
  p.on('request',r=>{if(new URL(r.url()).pathname==='/api/customer')reads.push(r.method());});
  p.on('console',m=>{if(m.type()==='error')errors.push(m.type());});
  p.on('pageerror',e=>errors.push(e.name));
  await p.goto(f.url+search);
  const card=p.locator('.found li').filter({hasText:'DEMO Court B'});
  await press(card,'Next photo');await expectSecondPhoto(card);
  await expect(p.getByRole('button',{name:'Save to favourites'})).toHaveCount(0);
  await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await card.getByRole('link',{name:'View venue details'}).press('Enter');
  await expect(p.locator('main')).toContainText('DEMO Published answer');
  await expect(p.getByRole('button',{name:'Save to favourites'})).toHaveCount(0);
  await expect(p.getByRole('button',{name:'Submit question'})).toHaveCount(0);
  await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await p.getByRole('link',{name:'Reserve DEMO Court B · 10:00'}).press('Enter');
  await expect(field(p,'Start time (Colombo)').locator('option:checked')).toHaveText('10:00');
  await expect(p.getByRole('button',{name:'Send verification code'})).toBeEnabled();
  assert.deepEqual(reads,[]);assert.deepEqual(errors,[]);
 }finally{await browser.close();}
},{BOOKEY_CUSTOMER_AUTH:''}));
