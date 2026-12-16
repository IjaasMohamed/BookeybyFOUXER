import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {analyticsSetup,dates} from './analytics-setup.mjs';

test('08A production analytics and downloaded totals',{timeout:420000},async()=>analyticsSetup(async({url,auth,venue,resource,email,business,day,people,db})=>{
 const browser=await chromium.launch({executablePath:chromiumPath()});
 const dir=process.env.BOOKEY_ANALYTICS_CAPTURE;
 const sharp=dir?createRequire(createRequire(import.meta.url).resolve('next/package.json'))('sharp'):null;
 if(dir)await mkdir(dir,{recursive:true});
 const errors=[];
 let stage='entry',checks=0;
 const button=(p,name)=>p.getByRole('button',{name,exact:true});
 const press=async(p,name)=>{stage=name;await button(p,name).press('Enter');};
 const label=(p,name)=>/^(Report |Daily measure|Heatmap day)/.test(name)?
  p.getByRole('combobox',{name,exact:true}):p.getByLabel(name,{exact:true});
 const panel='.analytics';
 async function open(path){
  const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce'});
  const p=await context.newPage();p.setDefaultTimeout(13000);
  p.on('pageerror',e=>errors.push(e.name));await p.goto(url+path);return p;
 }
 async function login(path,address){
  stage='login '+path;
  const p=await open(path);
  await label(p,'Email').fill(address);await label(p,'Password').fill(auth.password);
  await press(p,'Sign in');await button(p,'Sign out').waitFor();
  if(path==='/business')await label(p,'Selected venue').selectOption(venue);
  await p.locator('summary').filter({hasText:/^(Collection analytics|Analytics)$/}).press('Enter');
  await p.locator(panel).waitFor();return p;
 }
 async function range(p,from=dates.from,to=dates.to){
  stage='dates';
  await label(p,'From date').fill(from);await label(p,'Through date').fill(to);
 }
 async function run(p){
  await press(p,'Run report');await button(p,'Download PDF').waitFor();
 }
 async function capture(p,name,selector=panel){
  stage=name;
  const box=p.locator(selector);
  for(const [size,width,height] of [['mobile',360,800],['desktop',1440,1000]]){
   await p.setViewportSize({width,height});
   for(const theme of ['dark','light']){
    await label(p,'Light theme').setChecked(theme==='light');
    await expect(p.locator('html')).toHaveCSS('color-scheme',theme);
    assert.ok(await box.evaluate(el=>matchMedia('(prefers-reduced-motion: reduce)').matches&&el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
    for(const header of await box.locator("tbody th:visible").all()){
     assert.ok(await header.evaluate(th=>th.clientWidth>=90),'readable row labels');
    }
    const audit=await new AxeBuilder({page:p}).include(selector).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(audit.violations.map(v=>v.id),[]);
    if(dir)await sharp(await box.screenshot({animations:'disabled',mask:[box.locator('[data-sensitive],input[type=password]')]}))
     .webp({quality:50}).toFile(join(dir,[name,size,theme].join('-')+'.webp'));
    checks++;
   }
  }
 }
 async function download(p,scope,totals){
  for(const format of ['csv','pdf']){
   const event=p.waitForEvent('download');
   await press(p,'Download '+format.toUpperCase());
   const download=await event;
   assert.match(download.suggestedFilename(),new RegExp('^bookey-.*\\.'+format+'$'));
   const bytes=await readFile(await download.path());
   const text=format==='csv'?bytes.toString():execFileSync('pdftotext',['-layout','-','-'],{input:bytes,encoding:'utf8'});
   const visible=await p.locator(panel).innerText();
   for(const token of totals)assert.ok(text.includes(token)&&visible.includes(token),'download and visible totals');
   assert.ok(!/@example|DEMO offline record|manage_hash/.test(text));
   if(dir)await writeFile(join(dir,scope+'.'+format),bytes);
  }
 }
 try{
  const p=await login('/business','tenant@example.invalid');
  await range(p);await run(p);
  await expect(p.locator(panel)).toContainText('11.54%');
  await expect(p.locator(panel)).toContainText('4 bookings.');
  await download(p,'owner',['LKR 10,200.00','LKR 300.00','LKR 200.00','LKR 100.00','11.54%']);
  await label(p,'Daily measure').selectOption({label:'Net recorded'});
  await label(p,'Heatmap day').selectOption(dates.to);
  await capture(p,'owner');
  await p.locator('summary').filter({hasText:'Hourly minutes'}).press('Enter');
  await capture(p,'hours','.analytics .report-block:has(.heat)');
  await label(p,'Report sport').selectOption('futsal');await label(p,'Report resource').selectOption(resource);
  await run(p);await expect(p.locator(panel)).toContainText('23.08%');
  await download(p,'filtered',['23.08%','DEMO Court A','Futsal']);
  await capture(p,'filtered','.analytics .report-info');
  await range(p,'2030-01-09','2030-01-09');await run(p);
  await expect(p.locator(panel)).toContainText('Insufficient evidence');
  await capture(p,'sparse','.analytics .observation');
  await p.route('**/api/portal',route=>route.request().postDataJSON().action==='analytics'?route.abort():route.continue());
  await press(p,'Refresh report');await p.locator(panel).getByRole('alert').waitFor();
  await expect(button(p,'Download PDF')).toHaveCount(0);await capture(p,'failed');
  const a=await login('/admin',auth.email);await range(a);await run(a);
  await expect(a.locator(panel)).toContainText('LKR 10,200.00');
  await capture(a,'platform');
  await label(a,'Report business').selectOption(business);await range(a,day,day);await run(a);
  await download(a,'selected',['LKR 3,500.00','LKR 3,000.00','LKR 500.00','85.71%']);await capture(a,'selected');
  const finance=await login('/admin',email);
  await label(finance,'Report business').selectOption(business);await range(finance,day,day);await run(finance);
  await expect(finance.locator(panel)).not.toContainText('MRR');await capture(finance,'finance');
  const pub=await open('/venue/'+resource);
  const insight='.community[aria-label="Sport insight"]';
  await expect(pub.locator(insight)).toContainText('3 verified players');await capture(pub,'approved',insight);
  await people[0].write(2);await pub.reload();await expect(pub.locator(insight)).toContainText('Insufficient evidence');await capture(pub,'pending',insight);
  await people[0].approve(3);await pub.reload();await expect(pub.locator(insight)).toContainText('3 verified players');
  await db.query('revoke execute on function bookey_private.sport_insight(uuid) from bookey_gateway');
  await pub.reload();await expect(pub.locator(insight)).toContainText('unavailable');await capture(pub,'unavailable',insight);
  assert.equal(errors.length,0);
  console.log('PASS',checks,'focused axe, layout and reduced motion checks. Keyboard reports, comparison, filters and three CSV/PDF pairs reconciled.');
 }catch(e){
  console.error('Failed stage',stage,e.name,e.stack?.match(/analytics-browser.test.mjs:\d+/)?.[0]??'');
  if(Array.isArray(e.actual))console.error('axe',e.actual.filter(v=>/^[a-z0-9-]+$/.test(v)));
  throw Error('Synthetic analytics browser check failed');
 }finally{await browser.close();}
}));
