import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {createServer,request} from 'node:http';
import {once} from 'node:events';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {customerFixture} from './customer-fixture.mjs';
import {invoicePortal} from './subscription-portal.mjs';
import {refundFixture} from '../db/refund-review.mjs';
import {venue,unit,sandbox} from '../db/community-helpers.mjs';
import drafts from '../../src/i18n/drafts.json' with {type:'json'};

const dir=process.env.BOOKEY_LOCALIZATION_CAPTURE;
const sharp=createRequire(createRequire(import.meta.url).resolve('next/package.json'))('sharp');
const button=(p,name)=>p.getByRole('button',{name,exact:true});
const press=(p,name)=>button(p,name).press('Enter');
const label=(p,name)=>p.getByLabel(name,{exact:true});
const word=(lang,key)=>lang==='en'?key:drafts[key][lang==='si'?0:1];
const day='2030-01-07',languages=['si','ta','en'];

function scenario(name,run){
 test(name,{timeout:240000},()=>customerFixture(async data=>{
  const browser=await chromium.launch({executablePath:chromiumPath()});
  const ctx=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce',timezoneId:'Asia/Colombo'});
  ctx.setDefaultTimeout(11000);
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.name));
  try{await run({...data,p,ctx});assert.deepEqual(errors,[]);}
  catch(e){
   // Never serialize the Playwright call log, form values or private URLs.
   throw Error(e.name+' at '+e.stack?.match(/localization-browser.test.mjs:\d+/g)?.join(', '));
  }finally{await browser.close();}
 }));
}
async function choose(p,lang){
 const select=p.locator('.language-menu');
 await select.focus();
 await select.press('Home');
 for(let i=0;i<['en','si','ta'].indexOf(lang);i++)await select.press('ArrowDown');
 await expect(p.locator('html')).toHaveAttribute('lang',lang);
 await expect(select).toHaveAccessibleName(word(lang,'Language'));
}
async function glyphs(p,selector,lang){
 if(lang==='en')return;
 await p.evaluate(()=>document.fonts.ready.then(()=>true));
 const cdp=await p.context().newCDPSession(p);
 await cdp.send('DOM.enable');await cdp.send('CSS.enable');
 const {root}=await cdp.send('DOM.getDocument');
 const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector});
 const {fonts}=await cdp.send('CSS.getPlatformFontsForNode',{nodeId});
 assert.ok(fonts.some(f=>f.isCustomFont&&f.glyphCount>0&&f.familyName.includes(lang==='si'?'Sinhala':'Tamil')));
 await cdp.detach();
}
async function capture(panel,name){
 if(!dir)return;
 await mkdir(dir,{recursive:true});
 const bytes=await panel.screenshot({mask:[panel.locator('code,canvas,[data-testid=ticket-qr],input:not([type=checkbox]),[data-sensitive],.ticket-qr')]});
 await sharp(bytes).webp({quality:66}).toFile(join(dir,name+'.webp'));
}
async function audit(p,selector,name,lang){
 const panel=p.locator(selector);
 await panel.waitFor();
 for(const width of [360,768,1440,3840]){
  await p.setViewportSize({width,height:width===360?800:1000});
  await p.locator('#light-theme').setChecked(width===1440||width===768);
  assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
  if(width===360||width===1440){
   const axe=await new AxeBuilder({page:p}).include(selector).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
   if(axe.violations.length)console.log(name,lang,width,axe.violations.map(v=>v.id));
   assert.equal(axe.violations.length,0);
   await capture(panel,[name,lang,width].join('-'));
  }
 }
 await p.setViewportSize({width:360,height:800});
}
scenario('Three scripts, local glyphs, keyboard, calendar, refund review and administrator',async({p,ctx,url,fixture,auth})=>{
 const first=await refundFixture(fixture);
 await first.pay(455000,'collection');await first.move();
 const login=async(email,path)=>{
  const {cookie}=await invoicePortal(url).signIn(email,auth.password);
  await ctx.addCookies([{name:'bookey_portal',value:cookie.slice(cookie.indexOf('=')+1),url,httpOnly:true}]);
  await p.goto(url+path);
 };
 await login('tenant@example.invalid','/business');
 await label(p,'Selected venue').selectOption(venue);
 await label(p,'Calendar date').fill(day);
 await p.getByText('Notifications and support',{exact:true}).press('Enter');
 const review='.inbox .refund-review';
 await expect(p.locator(review)).toContainText('LKR 2,250.00');
 for(const lang of languages){
  await choose(p,lang);
  await expect(p.locator('#calendar-title')).toHaveText(word(lang,'Booking calendar'));
  await expect(label(p,word(lang,'Calendar date'))).toHaveValue(day);
  await expect(p.locator(review)).toContainText(word(lang,'requires offline refund review. Bookey has not sent a refund.'));
  await glyphs(p,'#calendar-title',lang);await glyphs(p,review,lang);
  await audit(p,'.calendar-figures','calendar',lang);await audit(p,review,'refund',lang);
  console.log(lang,'calendar and refund, keyboard, 8 fit and 4 axe checks');
 }
 // A separate sender in the same tab would hear its own event and interrupt the next login.
 const peer=await ctx.newPage();
 await peer.goto(url+'/business');await peer.locator('#calendar-title').waitFor();
 for(const tab of [p,peer])await tab.evaluate(()=>sessionStorage.setItem('bookey-payment-fixture','DEMO'));
 const documentStart=await p.evaluate(()=>performance.timeOrigin);
 await press(p,'Sign out');
 for(const tab of [p,peer]){
  await button(tab,'Sign in').waitFor();
  assert.ok(await tab.evaluate(()=>!sessionStorage.getItem('bookey-payment-fixture')));
 }
 assert.equal(await p.evaluate(()=>performance.timeOrigin),documentStart);
 await peer.close();
 console.log('Portal sign-out cleared both tabs and kept the initiating document stable');
 await login(auth.email,'/admin');
 for(const lang of languages){
  await choose(p,lang);
  await p.getByRole('heading',{name:word(lang,'Register a business'),exact:true}).waitFor();
  await expect(p.locator('.masthead nav')).toHaveAccessibleName(word(lang,'Main navigation'));
 }
 console.log('Administrator form and navigation names across three scripts');
});

// Local-only wire fault. Forward intact to Next, then drop the first committed response.
// The worker update changes only the release string, then references an absent static file.
async function transport(url,run){
 const target=new URL(url),worker=await (await fetch(url+'/sw.js')).text();
 const held=Promise.withResolvers(),release=Promise.withResolvers();
 const state={version:1,holds:[],confirms:0,held:held.promise,release:release.resolve};
 const server=createServer(async(req,res)=>{
  if(req.url==='/sw.js'){
   res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-store'});
   const source=worker.replace('"v1"','"v'+state.version+'"');
   res.end(state.version===3?source.replace('/offline.html','/missing-static.html'):source);return;
  }
  const chunks=[];
  for await(const c of req)chunks.push(c);
  const body=Buffer.concat(chunks);
  let drop=false;
  if(req.url==='/api/bookings'&&body.length){
   const action=JSON.parse(body).action;
   if(action==='hold'){
    state.holds.push(req.headers['idempotency-key']);
    drop=state.holds.length===1;
   }
   if(action==='confirm')state.confirms++;
  }
  const headers={...req.headers,host:target.host};
  if(headers.origin)headers.origin=url;
  const proxy=request({host:target.hostname,port:target.port,path:req.url,method:req.method,headers},async r=>{
   if(!drop){res.writeHead(r.statusCode,r.headers);r.pipe(res);return;}
   r.resume();await once(r,'end');
   res.writeHead(200,{'content-type':'application/json','cache-control':'no-store','content-length':'100'});
   res.write('{'); // Lost body after headers, avoiding a browser transport retry.
   held.resolve(r.statusCode);await release.promise;res.destroy();
  });
  proxy.on('error',()=>res.destroy());proxy.end(body);
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try{await run('http://127.0.0.1:'+server.address().port,state);}
 finally{release.resolve();server.close();server.closeAllConnections();}
}
async function storage(p,version){
 const name='bookey-static-v'+version;
 await expect.poll(()=>p.evaluate(()=>caches.keys())).toEqual([name]);
 const paths=['/offline.html','/brand/icon-192.png','/brand/icon-512.png','/brand/icon-maskable-512.png','/fonts/noto-Sinhala.woff','/fonts/noto-Tamil.woff'];
 const valid=await p.evaluate(async({name,paths})=>{
  const cache=await caches.open(name),keys=await cache.keys();
  if(keys.length!==paths.length)return false;
  for(const k of keys){
   if(k.method!=='GET'||k.headers.has('authorization')||!paths.some(path=>k.url===location.origin+path))return false;
   const r=await cache.match(k);
   if(!r.ok||r.redirected||r.url!==k.url)return false;
   // Byte compare each payload with the unauthenticated, original file.
   const expected=await fetch(k.url+'?verify=original',{cache:'no-store',credentials:'omit'});
   const data=new Uint8Array(await r.arrayBuffer()),original=new Uint8Array(await expected.arrayBuffer());
   if(!data.length||original.length!==data.length||!data.every((v,i)=>v===original[i]))return false;
  }
  return true;
 },{name,paths});
 assert.ok(valid);
}
async function signup(p,email,mail){
 await press(p,'Create account');await label(p,'Email').fill(email);
 await label(p,'New password (12 or more characters)').fill(randomUUID());
 await press(p,'Create account');await label(p,'Account code').waitFor();
 await label(p,'Account code').fill(mail.get(email).code);
 await press(p,'Verify email');await button(p,'Profile').waitFor();
}
scenario('Installed shell, lost reply, worker upgrade and failed update, private Back and account switch',async({p,ctx,url,db,mailbox,mail})=>{
 await sandbox(db);
 await transport(url,async(base,wire)=>{
  const reserve='/reserve?resource='+unit;
  await p.goto(base+reserve);
  const assetHits=[];
  p.on('request',r=>{if(r.url().includes('/api/availability?'))assetHits.push(r.method());});
  const manifest=await (await fetch(base+await p.locator('link[rel=manifest]').getAttribute('href'))).json();
  assert.deepEqual([manifest.id,manifest.scope,manifest.start_url,manifest.display],['/','/','/','standalone']);
  assert.deepEqual(manifest.icons.map(i=>i.purpose),['any','any','maskable']);
  for(const icon of manifest.icons){
   const image=await sharp(Buffer.from(await (await fetch(base+icon.src)).arrayBuffer())).metadata();
   assert.equal(image.width+'x'+image.height,icon.sizes);
  }
  await p.locator('.install summary').press('Enter');
  await press(p,'Enable offline page');
  await expect.poll(()=>p.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await storage(p,1);
  await capture(p.locator('.install'),'installation-360');
  await p.setViewportSize({width:1440,height:1000});await capture(p.locator('.install'),'installation-1440');
  await p.setViewportSize({width:360,height:800});
  await choose(p,'ta');
  for(const width of [360,1440]){
   await p.setViewportSize({width,height:800});
   await capture(p.locator('.masthead'),'language-'+width);
  }
  await p.setViewportSize({width:360,height:800});await p.reload();
  await expect(p.locator('html')).toHaveAttribute('lang','ta');
  await expect(label(p,word('ta','Date'))).toBeEnabled();
  await choose(p,'en');
  await p.locator('.install:not([open]) summary').press('Enter');
  await label(p,'Date').fill(day);await press(p,'Find available times');
  const [start]=await label(p,'Start time (Colombo)').selectOption({index:1});
  const email='demo-first@example.invalid';
  await label(p,'Email').fill(email);await label(p,'Phone (+94)').fill('+94700000005');
  for(const lang of languages){
   await choose(p,lang);
   assert.ok(await label(p,word(lang,'Start time (Colombo)')).inputValue()===start);
   assert.ok(await label(p,word(lang,'Email')).inputValue()===email);
  }
  await ctx.setOffline(true);await expect(label(p,'Start time (Colombo)')).toHaveCount(0);
  await expect(button(p,'Find available times')).toBeDisabled();
  const requests=assetHits.length;
  const refreshed=p.waitForResponse(r=>r.url().includes('/api/availability?')&&r.ok());
  await ctx.setOffline(false);await refreshed;assert.ok(assetHits.length>requests);
  await expect(label(p,'Start time (Colombo)')).toHaveValue(start);
  console.log('Offline hid free slots and disabled search. Reconnected with a new availability read and kept the same instant.');
  const sent=p.waitForResponse(r=>r.url().endsWith('/api/guest-code'));
  await press(p,'Send verification code');
  const proof=(await (await sent).json()).proof,code=await readFile(join(mailbox,proof),'utf8');
  await label(p,'Email code').fill(code);
  const pending=()=>p.evaluate(id=>sessionStorage.getItem('bookey-hold-'+id),unit);
  await press(p,'Verify and hold slot');
  await expect.poll(()=>wire.holds.length).toBe(1);
  assert.ok((await wire.held)<300);
  const saved=await pending();assert.ok(saved);
  await choose(p,'si');await expect(p.locator('main')).toContainText(word('si','Pending reservation:'));
  await choose(p,'en');wire.version=2;
  await press(p,'Check for updates');await button(p,'Apply update').waitFor();
  await capture(p.locator('.connectivity'),'update-360');
  await p.setViewportSize({width:1440,height:1000});await capture(p.locator('.connectivity'),'update-1440');
  await p.setViewportSize({width:360,height:800});await press(p,'Apply update');
  await p.getByText('Updated. Your current form is still open.').waitFor();
  await storage(p,2);
  assert.ok(await pending()===saved&&await label(p,'Email code').inputValue()===code);
  wire.release();await expect(button(p,'Verify and hold slot')).toBeEnabled();
  await ctx.setOffline(true);await p.locator('.connectivity').waitFor();
  await choose(p,'ta');await choose(p,'en');await ctx.setOffline(false);
  await expect(p.locator('.connectivity')).toHaveCount(0);
  assert.ok(await pending()===saved&&wire.holds.length===1);
  await press(p,'Verify and hold slot');
  const total=p.locator('.quote-total dd'),amount=await total.innerText();
  assert.ok(wire.holds.length===2&&wire.holds.every(key=>key&&key===JSON.parse(saved).key));
  for(const lang of languages){
   await choose(p,lang);assert.equal(await total.innerText(),amount);
   await expect(p.getByRole('timer')).toBeVisible();
  }
  await press(p,'Confirm pay-at-venue booking');
  const ticket=p.locator('.booking-ticket');await ticket.waitFor();
  const id=await ticket.locator('code').innerText(),link=await ticket.locator('a[href^="/manage"]').getAttribute('href');
  assert.ok(link.includes('#')&&link.includes('key='));
  for(const lang of languages){
   await choose(p,lang);
   await expect(ticket.locator('h2').first()).toHaveText(word(lang,'Your booking ticket'));
   await glyphs(p,'.booking-ticket h2',lang);
   await expect(ticket.locator('[data-testid=ticket-qr]')).toHaveAccessibleName(word(lang,'Booking check-in QR code'));
   await expect(ticket).toContainText(amount);
   await expect(ticket).toContainText(word(lang,'unpaid'));
   await audit(p,'.booking-ticket','confirmation',lang);
  }
  console.log('Install+icons passed. Upgrade during committed hold, dropped reply, same key and inputs. One confirm. Ticket 12 fit and 6 axe checks.');
  wire.version=3;await press(p,'Check for updates');
  await p.getByText('Offline page unavailable').waitFor();await storage(p,2);
  await p.reload();await ticket.waitFor();assert.ok(await ticket.locator('code').innerText()===id);
  await p.getByRole('link',{name:'Add this booking to my account'}).press('Enter');
  await signup(p,email,mail);await press(p,'Add this booking to my account');
  await p.getByText('Booking saved to your account.').waitFor();
  await press(p,'Open ticket');await p.getByRole('heading',{name:'Booking receipt'}).waitFor();
  await press(p,'Profile');await label(p,'Display name').fill('DEMO player');
  await p.getByRole('combobox',{name:'Preferred language'}).selectOption('si');
  await press(p,'Save profile');await p.getByText('Profile saved.').waitFor();
  await expect(p.locator('html')).toHaveAttribute('lang','en');
  await press(p,'Use saved language');await expect(p.locator('html')).toHaveAttribute('lang','si');
  await expect(p.locator('main span[lang=en]').first()).toBeVisible();
  await press(p,word('si','Sign out'));await button(p,'Sign in').waitFor();
  await signup(p,'demo-second@example.invalid',mail);
  await expect(p.locator('html')).toHaveAttribute('lang','en');
  const clean=()=>p.evaluate(([id,email])=>![document.body.innerText,JSON.stringify(sessionStorage),JSON.stringify(localStorage)]
   .some(v=>v.includes(id)||v.includes(email)||v.includes('bookey-ticket-')||v.includes('bookey-hold-')),[id,email]);
  assert.ok(await clean());await storage(p,2);
  const baseline=await (await fetch(base+'/offline.html')).text();
  await ctx.setOffline(true);
  await p.goBack({waitUntil:'domcontentloaded'});await p.getByRole('heading',{name:'You’re offline'}).waitFor();
  assert.ok(await clean());
  const offline=async r=>{
   assert.ok(r.fromServiceWorker()&&r.status()===503&&r.headers()['cache-control']==='no-store');
   assert.ok(await r.text()===baseline&&await clean());
  };
  await offline(await p.reload());
  for(const path of ['/account','/ticket?id='+id,link,reserve,'/business','/admin','/api/availability?resource='+unit]){
   await offline(await p.goto(base+path));
  }
  for(const width of [360,1440]){
   await p.setViewportSize({width,height:800});await capture(p.locator('main'),'offline-'+width);
  }
  console.log("Static offline responses checked. Testing request bypass.");
  assert.ok(await p.evaluate(async()=>{
   for(const [path,options] of [['/api/customer',{}],['/api/bookings',{method:'POST'}],['/brand/icon-192.png?private=1',{}],
     ['/brand/icon-192.png',{headers:{Authorization:'Bearer invalid'}}]]){
    if(await fetch(path,{...options,signal:AbortSignal.timeout(4000)}).then(()=>true,e=>e.name!=='TypeError'))return false;
   }
   return (await fetch('/brand/icon-192.png')).ok;
  }));
  console.log('Offline requests failed closed. Checking with the worker bypassed.');
  const other=await ctx.newPage(),cdp=await ctx.newCDPSession(other);
  await cdp.send('Network.enable');await cdp.send('Network.setBypassServiceWorker',{bypass:true});
  for(const path of ['/account',reserve,'/ticket?id='+id])assert.ok(await other.goto(base+path).then(()=>false,()=>true));
  console.log('Cold client denied offline. Reconnecting.');
  await ctx.setOffline(false);await other.close();
  await p.goto(base+'/account');await button(p,'Profile').waitFor();
  assert.ok(await clean());await storage(p,2);
  console.log("Signed back in with second account and matching shell.");
  assert.equal(wire.confirms,1);
  assert.ok(wire.holds.every(key=>key===JSON.parse(saved).key));
  const rows=(await db.query('select id,state,lower(span) as at from bookey_private.reservations')).rows;
  assert.ok(rows.length===1&&rows[0].id===id&&rows[0].state==='confirmed'&&Date.parse(rows[0].at)===Date.parse(start));
  for(const table of ['bookey_customer.claims','bookey_private.booking_operations']){
   assert.equal((await db.query('select * from '+table)).rowCount,1);
  }
  console.log('Failed release retained v2. Two accounts, logout, Back, reload, private link, API, HTTP cache and six exact static payloads verified. One confirmed reservation, operation and claim.');
 });
});

scenario('Peer sign-out and sign-in discard a live draft, late code and late hold without replay',async({p,ctx,url,db,mail,mailbox})=>{
 await sandbox(db);
 const a='demo-a@example.invalid',b='demo-b@example.invalid',phone='+94700000008';
 await p.goto(url+'/account');await signup(p,a,mail);
 const form=await ctx.newPage();
 const actions=[];
 form.on('request',r=>{if(r.url().endsWith('/api/bookings'))actions.push(r.postDataJSON().action);});
 await form.goto(url+'/reserve?resource='+unit);
 await form.locator('.install summary').press('Enter');await press(form,'Enable offline page');
 await expect.poll(()=>form.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 const prepare=async(email,number)=>{
  await label(form,'Date').fill(day);await press(form,'Find available times');
  await label(form,'Start time (Colombo)').selectOption({index:1});
  await label(form,'Email').fill(email);await label(form,'Phone (+94)').fill(number);
 };
 const send=async()=>{
  const sent=form.waitForResponse(r=>r.url().endsWith('/api/guest-code'));
  await press(form,'Send verification code');
  const proof=(await (await sent).json()).proof,code=await readFile(join(mailbox,proof),'utf8');
  await label(form,'Email code').fill(code);return code;
 };
 const secrets=[a,b,phone];
 const clean=async()=>{
  assert.ok(await form.evaluate(values=>{
   const snapshot=[document.body.innerText,...Array.from(document.querySelectorAll('input'),i=>i.value),JSON.stringify(sessionStorage),JSON.stringify(localStorage)];
   return !values.some(s=>snapshot.some(item=>item.includes(s)))&&!document.querySelector('input[type=email],input[type=tel],input[autocomplete=one-time-code],.hold-receipt,.booking-ticket');
  },secrets));
 };
 const observe=()=>form.evaluate(()=>{
  window.changed=new Promise(resolve=>window.addEventListener('bookey-customer-changed',()=>resolve(
   !document.querySelector('input[type=email],input[type=tel],input[autocomplete=one-time-code],.hold-receipt,.booking-ticket')
  ),{once:true}));
 });
 const boundary=async action=>{
  await observe();await action();assert.ok(await form.evaluate(()=>window.changed));await clean();
 };
 const leave=async()=>{await press(p,'Sign out');await button(p,'Sign in').waitFor();};
 const offline=async()=>{
  await ctx.setOffline(true);await form.locator('.connectivity').waitFor();await clean();
  await ctx.setOffline(false);await expect(form.locator('.connectivity')).toHaveCount(0);await clean();
  await form.reload();await expect(label(form,'Date')).toBeEnabled();await clean();
 };
 await prepare(a,phone);secrets.push(await send());
 await boundary(leave);
 await boundary(()=>signup(p,b,mail));
 await offline();
 assert.equal(actions.length,0);
 assert.equal((await db.query('select count(*)::int n from bookey_private.reservations')).rows[0].n,0);
 console.log('Pre-verification A → signed out → B clean at dispatch, after reconnect and reload. No booking writes.');
 // Delay actual loopback responses at the transport boundary. Never print a body.
 async function delayed(path,trigger,transition){
  const gate=Promise.withResolvers(),committed=Promise.withResolvers(),finished=Promise.withResolvers();
  await form.route('**/api/'+path,async route=>{
   const response=await route.fetch();committed.resolve(response.ok());
   await gate.promise;await route.fulfill({response});finished.resolve();
  },{times:1});
  await trigger();assert.ok(await committed.promise);
  await boundary(transition);gate.resolve();await finished.promise;
  await form.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
  await clean();await offline();
 }
 const next='+94700000009';secrets.push(next);await prepare(b,next);
 await delayed('guest-code',()=>press(form,'Send verification code'),leave);
 assert.equal(actions.length,0);
 const guest='demo-guest@example.invalid',last='+94700000007';secrets.push(guest,last);
 await prepare(guest,last);secrets.push(await send());
 await delayed('bookings',()=>press(form,'Verify and hold slot'),()=>signup(p,'demo-c@example.invalid',mail));
 assert.deepEqual(actions,['hold']);
 assert.deepEqual((await db.query('select state from bookey_private.reservations')).rows,[{state:'held'}]);
 console.log('Late code and committed hold ignored across identity boundaries. Only the requested hold, no confirmation or automatic retry.');
});

scenario('Critical copy is rendered for errors, retries and access controls in each script',async({p,url,mail})=>{
 const check=async(key,locator=p.locator('main'))=>{
  for(const lang of languages){
   await choose(p,lang);await expect(locator).toContainText(word(lang,key));
  }
 };
 await p.goto(url+'/venue/'+randomUUID());
 await check('This venue is not currently available to view.');
 for(const path of ['/business/login','/admin']){
  await p.goto(url+path);
  await label(p,'Email').fill('demo-denied@example.invalid');await label(p,'Password').fill(randomUUID());
  await press(p,'Sign in');
  await check('Sign-in unsuccessful. Contact account support if access has changed.');
  for(const lang of languages){
   await choose(p,lang);
   await expect(label(p,word(lang,'Email'))).toBeVisible();
   await expect(label(p,word(lang,'Password'))).toBeVisible();
   await expect(button(p,word(lang,'Sign in'))).toBeEnabled();
  }
 }
 const email='demo-retry@example.invalid';
 await p.goto(url+'/account');
 await press(p,'Create account');await label(p,'Email').fill(email);
 await label(p,'New password (12 or more characters)').fill(randomUUID());
 await press(p,'Create account');await label(p,'Account code').waitFor();
 const code=mail.get(email).code;
 await label(p,'Account code').fill(code==='000000'?'000001':'000000');
 await press(p,'Verify email');
 await check('Code invalid or expired. Request a new code.');
 for(const lang of languages){
  await choose(p,lang);
  await expect(button(p,word(lang,'Request another code'))).toBeEnabled();
  await expect(label(p,word(lang,'Account code'))).toBeVisible();
 }
 await label(p,'Account code').fill(code);await press(p,'Verify email');
 await button(p,'Sign out').waitFor();
 const outage=route=>route.request().postDataJSON().action==='session'
  ?route.fulfill({status:503,headers:{'cache-control':'private, no-store'},json:{error:'Account service unavailable. Try again later.'}})
  :route.continue();
 await p.route('**/api/customer',outage);
 await p.evaluate(()=>window.dispatchEvent(new Event('account-check')));
 await button(p,'Retry session check').waitFor();
 for(const lang of languages){
  await choose(p,lang);
  const alert=p.locator('main [role=alert]');
  await expect(alert).toHaveText(word(lang,'Your account is hidden until we can verify your sign-in. Pending requests are kept for retry.'));
  const retry=button(p,word(lang,'Retry session check'));
  await retry.focus();await expect(retry).toBeFocused();
  for(const width of [360,1440]){
   await p.setViewportSize({width,height:800});
   await capture(alert.locator('..'),['retry',lang,width].join('-'));
  }
 }
 await p.unroute('**/api/customer',outage);
 await press(p,'Retry session check');await button(p,'Sign out').waitFor();
 console.log('Missing venue, customer OTP error/reissue, paused session and keyboard retry, business/admin sign-in rejection and names rendered in all three scripts.');
});
