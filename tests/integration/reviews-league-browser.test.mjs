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
import {sandbox,visit,policy,unit,values,venue} from '../db/community-helpers.mjs';

test('WO07B production browser, synthetic visits, MockAuth and MockCustomerMail',{timeout:480000},async()=>
 customerFixture(async({fixture,db,url,auth,mail})=>{
 await sandbox(db);
 const first=await visit(fixture,{complete:false});
 const browser=await chromium.launch({executablePath:chromiumPath()});
 const dir=process.env.BOOKEY_LEAGUE_CAPTURE;
 const sharp=dir?createRequire(createRequire(import.meta.url).resolve('next/package.json'))('sharp'):null;
 if(dir)await mkdir(dir,{recursive:true});
 const email='player@example.invalid',password=randomUUID(),secrets=[email,password,first.token,auth.password];
 const observed=[],errors=[];
 let stage='entry',count=0;
 const button=(page,name)=>page.getByRole('button',{name,exact:true});
 const press=async(page,name)=>{stage=name;await button(page,name).first().press('Enter');};
 const label=(p,name)=>p.getByLabel(name,{exact:true});
 const box=(p,name)=>p.getByRole('region',{name,exact:true});
 const expand=async(p,name)=>{stage=name;await p.locator('summary').filter({hasText:name}).first().press('Enter');await box(p,name).waitFor();};
 async function open(path){
  const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce'});
  const p=await context.newPage();p.setDefaultTimeout(16000);
  p.on('console',m=>observed.push(m.text()));p.on('request',r=>observed.push(r.url()));p.on('pageerror',()=>errors.push('runtime'));
  await p.goto(url+path);return p;
 }
 async function login(path,address){
  const p=await open(path);
  await label(p,'Email').fill(address);await label(p,'Password').fill(auth.password);
  await press(p,'Sign in');await button(p,'Sign out').waitFor();return p;
 }
 async function capture(page,region,name){
  stage=name;
  const selector='.community[aria-label="'+region+'"]';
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
  await label(user,'Account code').fill(code);await press(user,'Verify email');
  await press(user,'League');await user.getByText(/currently disabled/).waitFor();
  await capture(user,'Bookey League','disabled');
  await press(user,'Reviews');await user.getByText(/No completed visits/).waitFor();
  await capture(user,'My reviews','empty');
  const admin=await login('/admin',auth.email);
  await expand(admin,'League settings');const settings=box(admin,'League settings');
  await label(settings,'Enable sandbox programme').check();
  await label(settings,'Points per completed visit').fill(String(policy.award));
  for(const [i,perk] of policy.perks.entries()){
   const tier=perk.label.split(' ')[1];
   if(i)await label(settings,tier+' threshold').fill(String(policy.levels[i]));
   await label(settings,tier+' perk').fill(perk.label);
   if(perk.enabled)await label(settings,'Show '+tier+' perk').check();
  }
  await label(settings,'Reason for change').fill(policy.reason);
  await press(settings,'Save League settings');await settings.getByText('Saved.').waitFor();
  await label(settings,'Show Silver perk').waitFor();await capture(admin,'League settings','settings');
  const owner=await login('/business','tenant@example.invalid');
  await label(owner,'Selected venue').selectOption(venue);
  const attend=async kind=>owner.evaluate(async({booking,venue,kind})=>{
   const r=await fetch('/api/portal',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'desk',operation:crypto.randomUUID(),venue,kind,fields:{booking}})});
   return r.status;
  },{venue,booking:first.booking,kind});
  assert.equal(await attend('check_in'),200);assert.equal(await attend('complete'),200);
  await user.evaluate(({id,token})=>sessionStorage.setItem('bookey-ticket-'+id,JSON.stringify({id,token})),{id:first.booking,token:first.token});
  await user.goto(url+'/ticket?id='+first.booking);
  await user.getByRole('link',{name:'Add this booking to my account'}).press('Enter');
  await press(user,'Add this booking to my account');await user.getByText('Booking saved to your account.').waitFor();
  await press(user,'League');await user.getByText(/Level up! You reached Silver/).waitFor();
  await expect(user.getByRole('heading',{name:'My account'})).toBeFocused();
  await capture(user,'Bookey League','silver');
  await press(user,'Refresh Bookey League');await user.getByText('10 points',{exact:true}).waitFor();
  await expect(user.getByText(/Level up!/)).toHaveCount(0);
  await expand(admin,'Review moderation');
  await admin.getByText('Award without a public review',{exact:false}).waitFor();
  await capture(admin,'Review moderation','unreviewed');
  await admin.locator('summary').filter({hasText:'Review moderation'}).first().press('Enter');
  await press(user,'Reviews');
  const mine=box(user,'My reviews');
  for(const [i,category] of ['Staff','Equipment','Cleanliness','Value','Location'].entries()){
   await mine.getByRole('combobox',{name:category}).selectOption(String(values.scores[i]));
  }
  await label(mine,'Review').fill(values.body);
  await capture(user,'My reviews','compose');
  const keys=[];
  await user.route('**/api/customer',async route=>{
   const {request}=route.request().postDataJSON();
   if(request?.cmd!=='review')return route.continue();
   keys.push(request.operation);
   if(keys.length===1){const r=await route.fetch();assert.equal(r.status(),200);return route.abort('failed');}
   return route.continue();
  });
  await press(mine,'Submit review');await mine.getByRole('alert').filter({hasText:'Result unconfirmed'}).waitFor();
  await capture(user,'My reviews','interrupted');
  await press(mine,'Submit review');await mine.locator('strong').filter({hasText:'pending'}).waitFor();
  assert.ok(keys.length===2&&keys[0]===keys[1]);await capture(user,'My reviews','pending');
  const publicPage=await open('/venue/'+unit);
  await publicPage.getByText('No approved reviews yet.').waitFor();await capture(publicPage,'Visitor reviews','public-empty');
  await expand(admin,'Review moderation');const queue=box(admin,'Review moderation');
  await queue.locator('select[name=status]').selectOption('approved');await label(queue,'Private reason').first().fill('DEMO private decision');
  await capture(admin,'Review moderation','moderation');await press(queue,'Save moderation');await queue.locator('strong').filter({hasText:'approved'}).waitFor();
  await expand(owner,'Venue reviews');const reviews=box(owner,'Venue reviews');
  await label(reviews,'Public reply').fill('DEMO Thank you for visiting.');
  await capture(owner,'Venue reviews','reply');
  await press(reviews,'Post reply');await button(reviews,'Update reply').waitFor();
  await publicPage.reload();await publicPage.getByText('4.2 / 5').waitFor();await publicPage.getByText('DEMO Thank you for visiting.').waitFor();
  await capture(publicPage,'Visitor reviews','public');
  const foreign=await login('/business','foreign@example.invalid');
  await expand(foreign,'Venue reviews');await foreign.getByText('No reviews here yet.').waitFor();
  await expect(button(foreign,'Post reply')).toHaveCount(0);
  await expand(owner,'Customer visits');await owner.getByText(/Verified account ·/).waitFor();
  await capture(owner,'Customer visits','visits');
  await queue.locator('summary').filter({hasText:'Correct visit eligibility'}).press('Enter');
  await queue.locator('select[name=cause]').selectOption('no_show');await label(queue,'Private reason').last().fill('DEMO attendance corrected');
  await capture(admin,'Review moderation','correction');
  await press(queue,'Invalidate visit');await queue.getByText(/This version changed/).waitFor();
  await press(queue,'Retry loading');await queue.getByText(/Venue reply · DEMO/).waitFor();
  await queue.locator('summary').filter({hasText:'Correct visit eligibility'}).press('Enter');
  await queue.locator('select[name=cause]').selectOption('no_show');await label(queue,'Private reason').last().fill('DEMO attendance corrected');
  await press(queue,'Invalidate visit');await queue.getByText(/Visit no longer eligible/).waitFor();
  await publicPage.reload();await publicPage.getByText('No approved reviews yet.').waitFor();
  await press(user,'League');await user.getByText('0 points',{exact:true}).waitFor();
  await user.getByText(/no show/).waitFor();await capture(user,'Bookey League','reversal');
  assert.ok(!errors.length&&!observed.some(s=>secrets.some(v=>s.includes(v)||s.includes(encodeURIComponent(v)))));
  console.log('PASS keyboard completion, claim, Silver once, interrupted review replay, approval, scoped venue reply, CRM, no-show correction, withdrawal and Bronze');
  console.log('PASS',count,'focused axe and fit checks at 360 and 1440, both themes and reduced motion');
 }catch(e){
  console.error('Failed stage',stage,e.name,e.stack?.match(/reviews-league-browser.test.mjs:\d+/)?.[0]??'');
  if(Array.isArray(e.actual))console.error('axe',e.actual.filter(v=>/^[a-z0-9-]+$/.test(v)));
  throw Error('Synthetic browser journey failed');
 }finally{await browser.close();}
}));
