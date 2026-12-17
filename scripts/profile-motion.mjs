// Run with node from the root of a production build. Supports replay against main from /tmp.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const root=pathToFileURL(process.cwd()+'/');
const local=path=>import(new URL(path,root));
const {chromium,expect}=createRequire(new URL('package.json',root))('@playwright/test');
const {chromiumPath}=await local('scripts/chromium.mjs');
const {customerFixture}=await local('tests/integration/customer-fixture.mjs');
const {invoicePortal}=await local('tests/integration/subscription-portal.mjs');
const {unit,visit}=await local('tests/db/community-helpers.mjs');
const {baseline}=await local('tests/db/booking-helpers.mjs');
const day='2030-01-07',routes={discovery:'/search?destination=Colombo&sport=futsal',booking:'/reserve?resource='+unit,calendar:'/business'};
const network={offline:false,latency:150,downloadThroughput:1638400/8,uploadThroughput:750000/8};
const lead=process.argv.includes('--lead');
if(lead){
 routes.calendar='/business/login';
 network.uploadThroughput=102400;
}
const viewport={width:360,height:800},cpu=4;
const revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
await customerFixture(async({db,url,auth,fixture})=>{
 await db.query("update public.resources set sport_id='futsal' where id=$1",[unit]);
 await visit(fixture,{complete:false});await db.query('update bookey_test_meta.clock set at=$1',[baseline]);
 const {cookie}=await invoicePortal(url).signIn('tenant@example.invalid',auth.password);
 if(process.argv.includes('--scores'))return score(url,cookie);
 const browser=await chromium.launch({executablePath:chromiumPath()});
 console.log(JSON.stringify({revision,chromium:browser.version(),network,viewport,cpu,dpr:lead?2:1,theme:lead?"light":"dark",calendar:routes.calendar}));
 try{
  for(const [route,path] of Object.entries(routes)){
   for(const preference of (lead?['no-preference']:['no-preference','reduce'])){
    for(let trial=1;trial<=3;trial++){
     const ctx=await browser.newContext({viewport,deviceScaleFactor:lead?2:1,reducedMotion:preference,isMobile:true,hasTouch:true,timezoneId:'Asia/Colombo'});
     if(route==='calendar')await ctx.addCookies([{name:'bookey_portal',value:cookie.slice(cookie.indexOf('=')+1),url,httpOnly:true}]);
     const page=await ctx.newPage(),client=await ctx.newCDPSession(page);
     if(lead){
      await page.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{
       document.querySelector('#light-theme').checked=true;
      }));
      if(route==='calendar'){
       await page.goto(url+path);
       const select=page.getByRole('combobox',{name:'Selected venue'});
       await select.selectOption(await select.inputValue());
       await page.locator('.day-title').waitFor();
      }
     }
     await client.send('Network.enable');
     await client.send('Network.setCacheDisabled',{cacheDisabled:true});
     await client.send('Network.emulateNetworkConditions',network);
     await client.send('Emulation.setCPUThrottlingRate',{rate:cpu});
     const requests=new Set(),scripts=new Set();
     let bytes=0,js=0;
     client.on('Network.requestWillBeSent',e=>{
      if(e.request.url.startsWith(url+'/'))requests.add(e.requestId);
      if(e.type==='Script')scripts.add(e.requestId);
     });
     client.on('Network.loadingFinished',e=>{
      if(requests.has(e.requestId)){bytes+=e.encodedDataLength;if(scripts.has(e.requestId))js+=e.encodedDataLength;}
     });
     await page.addInitScript(()=>{
      const data=window.measurement={lcp:0,cls:0,shifts:[],input:0};
      let start=0,last=0,sum=0;
      new PerformanceObserver(list=>{for(const e of list.getEntries())data.lcp=Math.round(e.startTime);})
       .observe({type:'largest-contentful-paint',buffered:true});
      new PerformanceObserver(list=>{for(const e of list.getEntries()){
       if(e.hadRecentInput)continue;
       if(e.startTime-last>=1000||e.startTime-start>=5000){sum=0;start=e.startTime;}
       last=e.startTime;sum+=e.value;data.cls=Math.max(data.cls,sum);
       data.shifts.push({ms:Math.round(last),score:+e.value.toFixed(5),nodes:e.sources.map(s=>s.node?.nodeName)});
      }}).observe({type:'layout-shift',buffered:true});
      document.addEventListener('input',()=>{data.input||=Math.round(performance.now());},true);
     });
     if(lead&&route==='calendar')await page.reload({waitUntil:'commit'});
     else await page.goto(url+path,{waitUntil:'commit'});
     const field=page.locator({booking:'.guest-hold input[type=date]',calendar:'.calendar-toolbar input[type=date]',discovery:'input[name=destination]'}[route]);
     const value=route==='discovery'?'Galle':day;
     await field.fill(value);
     await expect(field).toHaveValue(value);
     if(route==='booking'){
      await page.getByRole('button',{name:'Find available times'}).press('Enter');
      await page.getByLabel('Start time (Colombo)').waitFor();
     }
     if(route==='calendar')await expect(page.locator('.day-title')).toContainText(day,{timeout:12000});
     if(route==='discovery')await page.getByRole('link',{name:'Choose a slot'}).waitFor();
     const result=Math.round(await page.evaluate(()=>performance.now()));
     await page.waitForFunction(()=>performance.now()>=6000);
     await expect(field).toHaveValue(value);
     if(lead)await expect(page.locator('html')).toHaveCSS('color-scheme','light');
     const data=await page.evaluate(()=>window.measurement);
     assert.ok(data.lcp>0&&data.input>0);
     console.log(JSON.stringify({route,preference,trial,requests:requests.size,bytes,js,...data,cls:+data.cls.toFixed(5),result}));
     await ctx.close();
    }
   }
  }
 }finally{await browser.close();}
});

// Supplemental Lighthouse navigation scores. Reuse the locked CLI's engine and mobile settings.
// Keep the local session in a fresh context and discard raw audits (which can contain request data).
async function score(url,cookie){
 const require=createRequire(new URL('package.json',root));
 const cli=createRequire(require.resolve('@lhci/cli/package.json'));
 const engine=cli.resolve('lighthouse');
 const {default:lighthouse}=await import(pathToFileURL(engine).href);
 const {launch}=await import(pathToFileURL(createRequire(engine).resolve('puppeteer-core')).href);
 const {chromeFlags,...settings}=require('./lighthouserc.cjs').ci.collect.settings;
 const browser=await launch({executablePath:chromiumPath(),args:chromeFlags.split(' ')});
 console.log(JSON.stringify({revision,chromium:await browser.version(),settings}));
 try{
  for(const [route,path] of Object.entries(routes)){
   const rows=[];
   for(let i=0;i<3;i++){
    const context=await browser.createBrowserContext();
    if(route==='calendar')await context.setCookie({name:'bookey_portal',value:cookie.slice(cookie.indexOf('=')+1),domain:new URL(url).hostname,path:'/',httpOnly:true});
    const page=await context.newPage();
    const {lhr}=await lighthouse(url+path,{...settings,disableStorageReset:true,logLevel:'silent'},undefined,page);
    assert.ok(!lhr.runtimeError);
    await page.waitForSelector({calendar:'.day-title',discovery:'.unit-list li',booking:'.guest-hold input:enabled'}[route],{timeout:12000});
    const row={performance:lhr.categories.performance.score,lcp:lhr.audits['largest-contentful-paint'].numericValue,
     cls:lhr.audits['cumulative-layout-shift'].numericValue};
    console.log(JSON.stringify({route,trial:i+1,...row}));rows.push(row);
    await context.close();
   }
   const median=k=>rows.map(r=>r[k]).sort((a,b)=>a-b)[1];
   if(median('performance')<.85||median('lcp')>=2500||median('cls')>=.1)process.exitCode=1;
  }
 }finally{await browser.close();}
}
