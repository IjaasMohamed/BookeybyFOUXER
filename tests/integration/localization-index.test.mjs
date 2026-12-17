import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {chromium} from '@playwright/test';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {productionServer} from './production-server.mjs';
import {migrateAndSeed,withTestDatabase} from '../db/fixture.mjs';
import {installClock} from '../db/booking-helpers.mjs';
import {business,unit,venue,sandbox} from '../db/community-helpers.mjs';
import {actors} from '../db/policy-matrix.mjs';
import {approved} from '../db/analytics-fixture.mjs';
import {ownerCall} from '../db/owner-fixture.mjs';

const origin='http://127.0.0.1';
test('SSR, hydrated profile, public review projection, canonicals and index withdrawal',()=>withTestDatabase(async f=>{
 const db=f.admin;
 await migrateAndSeed(db);await installClock(db);
 await db.query('grant bookey_gateway,bookey_portal to '+f.login);
 const browser=await chromium.launch({executablePath:chromiumPath()});
 try{
  const page=await browser.newPage();
  async function html(url,path){
   const response=await fetch(url+path,{headers:{'x-forwarded-host':'attacker.invalid'}});
   assert.match(response.headers.get('cache-control')||'',/no-store/);
   return page.evaluate(text=>{
    const d=new DOMParser().parseFromString(text,'text/html');
    const meta=k=>d.querySelector('meta[property="'+k+'"],meta[name="'+k+'"]')?.content??null;
    return {title:d.querySelector('main h1')?.textContent,body:d.querySelector('main')?.textContent,
     link:d.querySelector('link[rel=canonical]')?.href??null,robots:meta('robots'),
     ld:JSON.parse(d.querySelector('script[type="application/ld+json"]')?.textContent??'null'),
     og:meta('og:url'),image:meta('og:image')};
   },await response.text());
  }
  const path=id=>'/venue/'+id;
  const hidden=async(url,id=unit)=>{
   const row=await html(url,path(id));
   assert.deepEqual([row.ld,row.link,row.og,row.image],[null,null,null,null]);
   assert.match(row.robots,/noindex/);
  };
  const map=async(url,ids)=>{
   const r=await fetch(url+'/sitemap.xml');
   assert.match(r.headers.get('cache-control')||'',/no-store|max-age=0, must-revalidate/);
   const links=[... (await r.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
   assert.deepEqual(links,ids===null?[]:['/','/about','/contact',...ids.map(path)].map(s=>origin+s));
  };
  const run=(value,fn)=>productionServer(f.apiConfig,'',fn,{BOOKEY_PUBLIC_ORIGIN:value});
  await run(origin,async url=>{
   await hidden(url);await map(url,[]);
   await sandbox(db);
   await db.query('update public.venues set is_demo=false where id=$1',[venue]);
   await db.query("update public.resources set is_demo=false,sport_id='futsal' where id=$1",[unit]);
   const other=(await db.query("insert into public.resources(business_id,venue_id,name,kind,sport_id,is_listed,is_demo) values($1,$2,'DEMO other','court','futsal',true,false) returning id",[business,venue])).rows[0].id;
   const canonical=[unit,other].sort()[0];
   await map(url,[canonical]);
   for(const id of [unit,other]){
    const row=await html(url,path(id)+'?utm_source=test&key=discard');
    assert.equal(row.link,origin+path(canonical));assert.equal(row.og,row.link);
    assert.equal(row.image,origin+'/brand/bookey-logo.png');assert.equal(row.ld.url,row.link);
    assert.equal(row.ld.name,row.title);assert.equal(row.ld['@type'],'SportsActivityLocation');
    for(const key of ['offers','aggregateRating','geo'])assert.ok(!(key in row.ld));
   }
   assert.equal((await html(url,'/search?sport=futsal&city=DEMO')).link,null);
   await hidden(url,randomUUID());await hidden(url,'malformed');
   const robots=await (await fetch(url+'/robots.txt')).text();
   for(const route of ['/business/login','/admin/login','/reserve','/manage','/ticket','/account','/api/bookings']){
    const r=await fetch(url+route);
    assert.match(r.headers.get('cache-control')||'',/no-store/);
    assert.match(r.headers.get('x-robots-tag')||'',/noindex/);
    assert.ok(robots.includes('Disallow: /'+route.split('/')[1]));
   }
   await ownerCall(f,"select bookey_ops.configure('profile',$1,$2,$3) value",[venue,unit,{
    description:'DEMO </script> indoor court',address:'DEMO street',area:'DEMO area',
    latitude:'6.927079',longitude:'79.861244',facilities:['Parking'],cancellationDisclosure:'DEMO terms'
   }],actors.owner);
   await approved(f);
   const rated=await html(url,path(unit));
   assert.equal(rated.ld.address.streetAddress,'DEMO street');assert.equal(rated.ld.geo.latitude,6.927079);
   assert.equal(rated.ld.aggregateRating.reviewCount,3);assert.equal(rated.ld.aggregateRating.ratingValue,4.2);
   assert.ok(rated.body.includes('4.2 / 5')&&rated.body.includes('3 approved'));
   await page.goto(url+path(unit));assert.equal(await page.locator('main h1').textContent(),rated.ld.name);
   assert.equal(await page.locator('.league-score').textContent(),'4.2 / 5');
   for(const [table,id,off,on] of [
    ['resources',unit,'is_listed=false','is_listed=true'],['venues',venue,'is_published=false','is_published=true'],
    ['businesses',business,"approval='pending'","approval='approved'"],['businesses',business,"status='suspended'","status='active'"]]){
    const set=value=>db.query('update public.'+table+' set '+value+' where id=$1',[id]);
    await set(off);await hidden(url);await map(url,id===unit?[other]:[]);
    if(id===unit)assert.equal((await html(url,path(other))).link,origin+path(other));
    await set(on);await map(url,[canonical]);
   }
   console.log('SSR and rendered data agree, three approved reviews. Two units, tracking, pending, suspended, unpublished and delisted checked.');
  });
  for(const value of ['','https://attacker.invalid/path']){
   await run(value,async url=>{await hidden(url);await map(url,null);assert.match(await (await fetch(url+'/robots.txt')).text(),/Disallow: \//);});
  }
  await run(origin,async url=>{
   await html(url,path(unit));await map(url,[[unit,(await db.query("select id from public.resources where name='DEMO other'")).rows[0].id].sort()[0]]);
   await ownerCall(f,'select bookey_ops.control_change($1,$2,$3,$4,$5,$6,$7,$8) value',[business,venue,'listing','hold',0,'DEMO',randomUUID(),null],actors.admin);
   await hidden(url);await map(url,[]);
   await db.query('revoke execute on function bookey_private.index_units(uuid) from bookey_gateway');
   await map(url,[]);
   console.log('Unknown origin, invalid origin, warm moderation withdrawal and index outage fail closed');
  });
 }finally{await browser.close();}
}));
