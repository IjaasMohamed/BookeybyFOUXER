// Reuse the mobile budget on a production process with disposable inventory and local storage.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createRequire} from 'node:module';
import {mkdtemp,writeFile,readFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {chromiumPath} from './chromium.mjs';
import {customerFixture} from '../tests/integration/customer-fixture.mjs';
import {search,seed} from '../tests/integration/discovery-fixture.mjs';
import {secondResource as unit} from '../tests/db/owner-fixture.mjs';

const require=createRequire(import.meta.url);
const {settings,numberOfRuns}=require('../lighthouserc.cjs').ci.collect;
await customerFixture(async f=>{
 await seed(f);
 const pages=[search,'/venue/'+unit+search.slice(7),'/reserve?resource='+unit+'&slots=2'+search.slice(8).replace(/^sport=futsal/,'')];
 const cwd=await mkdtemp(join(tmpdir(),'bookey-mobile-'));
 const url=pages.map(path=>f.url+path);
 await writeFile(join(cwd,'config.json'),JSON.stringify({ci:{collect:{url,settings,numberOfRuns}}}));
 await promisify(execFile)(process.execPath,[require.resolve('@lhci/cli/src/cli.js'),'collect','--config=config.json'],
  {cwd,env:{...process.env,CHROME_PATH:chromiumPath()}});
 const dir=join(cwd,'.lighthouseci'),runs=[[],[],[]];
 for(const file of (await readdir(dir)).filter(x=>/^lhr-.*json$/.test(x))){
  const r=JSON.parse(await readFile(join(dir,file),'utf8'));
  assert.ok(!r.runtimeError);
  runs[url.indexOf(r.finalDisplayedUrl)].push([r.categories.performance.score,r.audits['largest-contentful-paint'].numericValue,r.audits['cumulative-layout-shift'].numericValue]);
 }
 runs.forEach((samples,i)=>{
  assert.equal(samples.length,3);
  const [score,lcp,cls]=[0,1,2].map(k=>samples.map(s=>s[k]).sort((a,b)=>a-b)[1]);
  console.log(['search','venue','booking'][i],JSON.stringify(samples),'medians',score,lcp,cls);
  if(score<.85||lcp>=2500||cls>=.1)process.exitCode=1;
 });
});
