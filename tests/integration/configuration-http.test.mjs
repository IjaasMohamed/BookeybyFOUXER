import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {migrateAndSeed,withTestDatabase} from '../db/fixture.mjs';
import {installClock} from '../db/booking-helpers.mjs';
import {id} from '../db/policy-matrix.mjs';
import {ownerFixture} from '../db/owner-fixture.mjs';
import {withMockAuth} from './mock-auth.mjs';
import {productionServer} from './production-server.mjs';
import {syntheticPng} from './image-fixture.mjs';
const venue=id(2,1),resource=id(3,1);
test('WO05B actual configuration and intercepted private Storage HTTP boundaries',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);await ownerFixture(f);
 await f.admin.query('grant bookey_portal,bookey_gateway to '+f.login);
 await withMockAuth(f.admin,auth=>productionServer(f.apiConfig,'',async url=>{
  const call=async(body,cookie)=>{const r=await fetch(url+'/api/portal',{method:'POST',headers:{'content-type':'application/json',origin:url,...(cookie?{cookie}:{})},body:JSON.stringify(body)});return {status:r.status,data:await r.json(),headers:r.headers};};
  const login=async email=>{const r=await call({action:'login',email,password:auth.password});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0];};
  const owner=await login('tenant@example.invalid'),staff=await login('staff@example.invalid'),foreign=await login('foreign@example.invalid');
  const configure=(kind,fields,cookie=owner,vid=venue,rid=null)=>call({action:'configure',kind,venue:vid,resource:rid,fields},cookie);
  const read=()=>call({action:'configuration',venue},owner);
  await t.test('profile validation, owner-only catalog/preferences and every sport unit',async()=>{
   const fields={description:'DEMO multi-sport venue',address:'DEMO test address',area:'DEMO area',latitude:'6.927079',longitude:'79.861244',facilities:['Changing room','Parking'],cancellationDisclosure:'Synthetic venue notice'};
   assert.equal((await configure('profile',fields)).status,200);
   assert.equal((await read()).data.address,fields.address);
   assert.equal((await configure('profile',{...fields,latitude:'90.000001'})).status,400);
   assert.equal((await configure('profile',{...fields,longitude:''})).status,400);
   for(const cookie of [staff,foreign])for(const [kind,data] of [['profile',fields],['deposit',{kind:'fixed',amount:'100.00'}],['addon',{name:'DEMO extra',description:'',price:'1.00',basis:'booking',maxQuantity:1,enabled:true}]])
    assert.equal((await configure(kind,data,cookie)).status,403);
   assert.equal((await call({action:'configuration',venue},foreign)).status,403);
   const units=[['futsal','court',10],['snooker','table',4],['8-ball','table',4],['swimming-pool','pool',12],['indoor-games','area',8],
    ['indoor-tennis','court',4],['indoor-badminton','court',4],['indoor-table-tennis','table',4],['ps5-gaming','console',4],['gaming-pcs','pc',1]];
   for(const [sportId,kind,capacity] of units){
    const r=await call({action:'setup',kind:'resource',business:id(1,1),venue,resource:null,fields:{name:'DEMO '+sportId,kind,sportId,capacity:String(capacity),listed:'on'}},owner);
    assert.equal(r.status,200);
    const saved=(await f.admin.query('select sport_id,kind,capacity,business_id,venue_id from public.resources where id=$1',[r.data.id])).rows[0];
    assert.deepEqual(saved,{sport_id:sportId,kind,capacity,business_id:id(1,1),venue_id:venue});
   }
   assert.equal((await call({action:'setup',kind:'resource',business:id(1,1),venue,resource:id(3,2),fields:{name:'Foreign transfer',kind:'table',sportId:'snooker',capacity:'4',listed:'on'}},owner)).status,409);
  });
  await t.test('ordinary decimal hourly pricing, add-on quote, and data-only deposit preference',async()=>{
   const price={hourly:'300.00',basis:'player_hour',category:'base',from:'00:00',until:'24:00',start:'2029-01-01',end:'',holiday:''};
   const pricing=fields=>call({action:'setup',kind:'price',business:id(1,1),venue,resource,fields},owner);
   const beforeLegacy=(await f.admin.query('select id,hourly_minor,basis,valid_from from public.price_rules where resource_id=$1 order by id',[resource])).rows;
   const {basis:legacyBasis,...legacyFields}=price;assert.equal(legacyBasis,'player_hour');
   const legacy=await pricing({...legacyFields,hourly:'120000'});assert.equal(legacy.status,400);
   assert.deepEqual((await f.admin.query('select id,hourly_minor,basis,valid_from from public.price_rules where resource_id=$1 order by id',[resource])).rows,beforeLegacy);
   for(const hourly of ['1.001','-1','1e2','21474836.48'])assert.equal((await pricing({...price,hourly})).status,400);
   assert.equal((await pricing({...price,hourly:300})).status,400);
   const first=await pricing(price);assert.equal(first.status,200);
   const changed=await pricing({...price,hourly:'400.00'});assert.equal(changed.status,200);assert.equal(changed.data.id,first.data.id);
   const changedQuote=await call({action:'ownerQuote',venue,resource,start:'2030-01-07T04:30:00Z',slots:3,players:4,addons:[]},owner);
   assert.equal(changedQuote.status,200);assert.equal(changedQuote.data.baseMinor,'240000');
   const ambiguous=await pricing({...price,from:'09:00',until:'11:00'});assert.equal(ambiguous.status,409);assert.match(ambiguous.data.error,/Rate to edit/);
   assert.equal((await pricing(price)).data.id,first.data.id);
   const added=await configure('addon',{name:'DEMO equipment rental',description:'Optional synthetic equipment',price:'125.50',basis:'player',maxQuantity:'2',enabled:true});
   assert.equal(added.status,200);
   const interval={venue,resource,start:'2030-01-07T04:30:00Z',slots:3,players:4,addons:[{id:added.data.id,quantity:2}]};
   const q=await call({action:'ownerQuote',...interval},owner);assert.equal(q.status,200);
   assert.equal(q.data.baseMinor,'180000');assert.equal(q.data.addonsMinor,'100400');assert.equal(q.data.venueMinor,'280400');assert.equal(q.data.totalMinor,'285400');
   assert.equal((await call({action:'ownerQuote',...interval,addons:[{id:id(14,2),quantity:1}]},owner)).status,422);
   assert.equal((await configure('deposit',{kind:'percent',amount:'25.00'})).status,200);
   assert.equal((await read()).data.depositValue,2500);
   assert.equal((await configure('deposit',{kind:'percent',amount:'100.01'})).status,400);
   assert.equal((await f.admin.query('select id from bookey_private.payment_entries')).rowCount,0);
  });
  await t.test('multi-range overnight hours preserve earlier spills and retain schedule permissions',async()=>{
   assert.equal((await configure('hours',{day:1,ranges:[{opens:'08:00',closes:'12:00'},{opens:'13:00',closes:'18:00'},{opens:'23:00',closes:'01:00'}]},owner,venue,resource)).status,200);
   assert.equal((await configure('hours',{day:2,ranges:[{opens:'09:00',closes:'17:00'}]},owner,venue,resource)).status,200);
   const rows=(await f.admin.query('select source_day,opens_at,closes_at from public.opening_hours where resource_id=$1 and iso_weekday=2 order by opens_at',[resource])).rows;
   assert.deepEqual(rows,[{source_day:1,opens_at:'00:00:00',closes_at:'01:00:00'},{source_day:2,opens_at:'09:00:00',closes_at:'17:00:00'}]);
   const overlap=await configure('hours',{day:2,ranges:[{opens:'00:30',closes:'09:00'}]},owner,venue,resource);
   assert.equal(overlap.status,422);assert.match(overlap.data.error,/Separate the ranges/);
   assert.equal((await configure('hours',{day:2,ranges:[]},staff,id(2,6),id(3,6))).status,200);
   assert.equal((await configure('hours',{day:2,ranges:[]},staff,venue,resource)).status,403);
  });
  const pixels=syntheticPng(),hash=b=>createHash('sha256').update(b).digest('hex');
  const upload=async({cookie=owner,kind='photo',bytes=pixels,mime='image/png',vid=venue,include=true}={})=>{
   const body=new FormData();body.set('venue',vid);body.set('kind',kind);
   if(include)body.set('file',new Blob([bytes],{type:mime}),kind==='photo'?'synthetic.png':'synthetic.pdf');
   const r=await fetch(url+'/api/portal/media',{method:'POST',headers:{origin:url,...(cookie?{cookie}:{})},body});
   return {status:r.status,data:await r.json()};
  };
  let asset;
  await t.test('verified upload stays private until enabled and serves only the trusted object',async()=>{
   assert.equal((await upload({include:false})).status,422);
   assert.equal((await upload({cookie:foreign})).status,403);
   assert.equal((await upload({cookie:staff})).status,403);
   auth.server.failUploadOnce=true;assert.equal((await upload()).status,503);
   auth.server.missingUploadOnce=true;assert.equal((await upload()).status,503);
   assert.equal((await f.admin.query('select id from bookey_private.gallery_assets')).rowCount,0);
   const saved=await upload();assert.equal(saved.status,201);asset=saved.data.asset;
   assert.match(asset,/^[0-9a-f-]{36}$/);
   assert.equal((await fetch(url+'/api/gallery/'+asset)).status,404);
   assert.equal((await fetch(url+'/api/portal/gallery/'+asset)).status,401);
   assert.equal((await fetch(url+'/api/portal/gallery/'+asset,{headers:{cookie:foreign}})).status,404);
   const privatePhoto=await fetch(url+'/api/portal/gallery/'+asset,{headers:{cookie:owner}});
   assert.equal(privatePhoto.status,200);assert.equal(hash(Buffer.from(await privatePhoto.arrayBuffer())),hash(pixels));
   assert.equal((await configure('gallery',{id:asset,alt:'',position:0,cover:true,enabled:true})).status,422);
   assert.equal((await configure('gallery',{id:asset,alt:'DEMO generated purple image',position:1,cover:true,enabled:true})).status,200);
   const image=await fetch(url+'/api/gallery/'+asset);assert.equal(image.status,200);assert.equal(image.headers.get('cache-control'),'private, no-store');
   assert.equal(image.headers.get('content-type'),'image/png');assert.equal(image.headers.get('x-content-type-options'),'nosniff');
   assert.equal(hash(Buffer.from(await image.arrayBuffer())),hash(pixels));
   const reads=auth.server.storageReads;
   for(const path of ['/api/gallery/'+asset+'?path=bookey-registration/secret.pdf','/api/gallery/'+randomUUID(),'/api/gallery/not-an-id'])
    assert.equal((await fetch(url+path)).status,404);
   assert.equal(auth.server.storageReads,reads);
   const page=await fetch(url+'/venue/'+resource),html=await page.text();assert.equal(page.status,200);
   assert.ok(html.includes('DEMO generated purple image'));assert.ok(html.includes('DEMO test address'));
   assert.equal(html.includes('bookey-registration'),false);assert.equal(html.includes('signedURL'),false);
  });
  await t.test('disabled photos and unpublished or suspended venues cannot fetch Storage',async()=>{
   const update=enabled=>configure('gallery',{id:asset,alt:'DEMO generated purple image',position:1,cover:true,enabled});
   await update(false);let reads=auth.server.storageReads;assert.equal((await fetch(url+'/api/gallery/'+asset)).status,404);assert.equal(auth.server.storageReads,reads);
   await update(true);
   await f.admin.query('update public.venues set is_published=false where id=$1',[venue]);
   reads=auth.server.storageReads;assert.equal((await fetch(url+'/api/gallery/'+asset)).status,404);assert.equal(auth.server.storageReads,reads);
   await f.admin.query('update public.venues set is_published=true where id=$1',[venue]);
   await f.admin.query("update public.businesses set status='suspended' where id=$1",[id(1,1)]);
   reads=auth.server.storageReads;assert.equal((await fetch(url+'/api/gallery/'+asset)).status,404);assert.equal(auth.server.storageReads,reads);
   await f.admin.query("update public.businesses set status='active' where id=$1",[id(1,1)]);
   auth.server.failDownloadOnce=true;assert.equal((await fetch(url+'/api/gallery/'+asset)).status,503);
  });
  await t.test('registration remains private and cannot be forged into gallery metadata',async()=>{
   const doc=await upload({kind:'registration',bytes:Buffer.from('%PDF-1.7 synthetic only'),mime:'application/pdf'});assert.equal(doc.status,201);assert.equal(doc.data.asset,undefined);
   assert.equal((await f.admin.query('select id from bookey_private.gallery_assets')).rowCount,1);
   assert.equal((await configure('gallery',{id:randomUUID(),alt:'Forged',position:0,cover:false,enabled:true})).status,403);
   const links=await call({action:'media',venue,kind:'registration'},owner);assert.equal(links.status,200);assert.equal(links.data.length,1);
   assert.equal((await call({action:'media',venue,kind:'registration'},staff)).status,403);
  });
 },auth.bindings));
}));
