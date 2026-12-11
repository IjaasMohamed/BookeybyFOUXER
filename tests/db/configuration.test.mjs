import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {migrateAndSeed,withTestDatabase} from './fixture.mjs';
import {actors,id} from './policy-matrix.mjs';
import {portalAs,result} from './portal-helpers.mjs';
import {hold,holdArgs,installClock,monday} from './booking-helpers.mjs';

const venue=id(2,1),resource=id(3,1);
const profile={description:'Synthetic indoor court',address:'DEMO test address',area:'DEMO area',
 latitude:'6.927079',longitude:'79.861244',facilities:['Parking','Changing room'],cancellationDisclosure:'Synthetic notice only'};
const addon={name:'DEMO equipment',description:'Synthetic optional equipment',unitMinor:12550,basis:'player',maxQuantity:2,enabled:true};
const configure=(f,kind,data,actor=actors.owner,vid=venue,rid=resource)=>portalAs(f,actor,db=>
 result(db,'select bookey_ops.configure($1,$2,$3,$4) value',[kind,vid,rid,data]));
const readConfig=(f,actor=actors.owner,vid=venue)=>portalAs(f,actor,db=>result(db,'select bookey_ops.configuration($1) value',[vid]));
const quote=async(f,players=4,slots=3,selections=[],start=monday)=>(await f.admin.query(
 'select bookey_private.quote_configured($1,$2,$3,$4,$5::jsonb) value',[resource,start,slots,players,JSON.stringify(selections)])).rows[0].value;

test('WO05B exact configuration and private media authority',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);
 await t.test('new relations enable RLS with explicit tenant denial for every mutation',async()=>{
  for(const table of ['public.venue_addons','bookey_private.gallery_assets']){
   assert.equal((await f.admin.query('select relrowsecurity from pg_class where oid=$1::regclass',[table])).rows[0].relrowsecurity,true);
   for(const role of ['anon','authenticated','bookey_gateway','bookey_portal'])
    for(const op of ['INSERT','UPDATE','DELETE'])
     assert.equal((await f.admin.query('select has_table_privilege($1,$2,$3) allowed',[role,table,op])).rows[0].allowed,false);
  }
  for(const role of ['anon','authenticated','bookey_gateway','bookey_portal'])
   assert.equal((await f.admin.query("select has_table_privilege($1,'bookey_private.gallery_assets','SELECT') allowed",[role])).rows[0].allowed,false);
 });
 await t.test('owner profile remains empty until supplied; published projection carries only approved fields',async()=>{
  assert.equal((await readConfig(f)).description,'');assert.equal((await readConfig(f)).profileComplete,false);
  await configure(f,'profile',profile);
  const saved=await readConfig(f);assert.equal(saved.profileComplete,true);assert.equal(saved.latitude,6.927079);
  const shown=await f.as('guest',db=>result(db,'select public.bookey_venue_profile($1) value',[venue]));
  assert.equal(shown.address,profile.address);assert.equal(shown.demo,true);
  assert.equal(JSON.stringify(shown).includes('registration'),false);
  await assert.rejects(configure(f,'profile',{...profile,latitude:'90.000001'}),{code:'BK422'});
  await assert.rejects(configure(f,'profile',{...profile,longitude:''}),{code:'BK422'});
  assert.equal((await readConfig(f)).latitude,6.927079);
  for(const actor of [actors.staff,actors.foreignOwner,actors.foreignStaff,actors.customer])
   await assert.rejects(configure(f,'profile',profile,actor),{code:'BK403'});
  await f.admin.query('update public.venues set is_published=false where id=$1',[venue]);
  assert.equal(await f.as('guest',db=>result(db,'select public.bookey_venue_profile($1) value',[venue])),null);
  await f.admin.query('update public.venues set is_published=true where id=$1',[venue]);
 });
 await t.test('deposit preferences describe configuration without recording a payment',async()=>{
  await configure(f,'deposit',{kind:'percent',value:2500});
  const saved=await readConfig(f);assert.equal(saved.depositKind,'percent');assert.equal(saved.depositValue,2500);
  await assert.rejects(configure(f,'deposit',{kind:'percent',value:10001}),{code:'23514'});
  await assert.rejects(configure(f,'deposit',{kind:'none',value:10}),{code:'23514'});
  assert.equal((await f.admin.query('select count(*)::int n from bookey_private.payment_entries')).rows[0].n,0);
 });
 let asset;
 await t.test('opaque gallery assets cannot address registration paths or cross a tenant boundary',async()=>{
  asset=randomUUID();
  await portalAs(f,actors.owner,db=>result(db,'select bookey_ops.register_gallery($1,$2,$3) value',[venue,asset,'image/jpeg']));
  const file=(actor,privateView)=>portalAs(f,actor,db=>result(db,'select bookey_ops.gallery_file($1,$2) value',[asset,privateView]));
  assert.equal(await file(actors.owner,false),null);
  assert.deepEqual(await file(actors.owner,true),{mime:'image/jpeg',path:venue+'/'+asset+'.jpeg'});
  assert.equal(await file(actors.foreignOwner,true),null);
  await assert.rejects(configure(f,'gallery',{id:asset,alt:'',position:0,cover:true,enabled:true}),{code:'23514'});
  await configure(f,'gallery',{id:asset,alt:'DEMO court photo',position:2,cover:true,enabled:true});
  assert.deepEqual(await file(actors.foreignOwner,false),{mime:'image/jpeg',path:venue+'/'+asset+'.jpeg'});
  const publicView=await f.as('guest',db=>result(db,'select public.bookey_venue_profile($1) value',[venue]));
  assert.deepEqual(publicView.gallery,[{id:asset,alt:'DEMO court photo',cover:true}]);
  assert.equal(JSON.stringify(publicView).includes(asset+'.jpeg'),false);
  await assert.rejects(configure(f,'gallery',{id:asset,alt:'Foreign edit',position:0,cover:true,enabled:true},actors.foreignOwner,id(2,2),id(3,2)),{code:'BK403'});
  await assert.rejects(portalAs(f,actors.owner,db=>result(db,'select bookey_ops.register_gallery($1,$2,$3) value',[venue,randomUUID(),'application/pdf'])),{code:'23514'});
  await f.admin.query("update public.businesses set status='suspended' where id=$1",[id(1,1)]);
  assert.equal(await file(actors.foreignOwner,false),null);
  await f.admin.query("update public.businesses set status='active' where id=$1",[id(1,1)]);
 });
 await t.test('multiple and overnight hours are atomic, and only assigned schedulers may edit',async()=>{
  await configure(f,'hours',{day:1,ranges:[{opens:'08:00',closes:'12:00'},{opens:'13:00',closes:'18:00'},{opens:'23:00',closes:'01:00'}]});
  const hours=async()=>(await f.admin.query('select iso_weekday,opens_at,closes_at,source_day from public.opening_hours where resource_id=$1 order by iso_weekday,opens_at',[resource])).rows;
  const saved=await hours();assert.equal(saved.filter(x=>x.iso_weekday===1).length,3);
  assert.ok(saved.some(x=>x.iso_weekday===2&&x.opens_at==='00:00:00'&&x.closes_at==='01:00:00'));
  await configure(f,'hours',{day:2,ranges:[{opens:'09:00',closes:'17:00'}]});
  const withTuesday=await hours();
  assert.ok(withTuesday.some(x=>x.iso_weekday===2&&x.source_day===1&&x.closes_at==='01:00:00'));
  await assert.rejects(configure(f,'hours',{day:2,ranges:[{opens:'00:30',closes:'09:00'}]}),{code:'BK422'});
  assert.deepEqual(await hours(),withTuesday);
  await configure(f,'hours',{day:2,ranges:[]});
  await assert.rejects(configure(f,'hours',{day:1,ranges:[{opens:'08:00',closes:'12:00'},{opens:'11:00',closes:'13:00'}]}),{code:'BK422'});
  assert.deepEqual(await hours(),saved);
  await configure(f,'hours',{day:1,ranges:[{opens:'08:00',closes:'00:00'}]});
  assert.equal((await hours()).some(x=>x.source_day===1&&x.iso_weekday===2),false);
  assert.equal((await hours()).find(x=>x.iso_weekday===1).closes_at,'24:00:00');
  await configure(f,'hours',{day:1,ranges:[{opens:'09:00',closes:'12:00'}]},actors.staff,id(2,6),id(3,6));
  await assert.rejects(configure(f,'hours',{day:1,ranges:[]},actors.staff,id(2,3),id(3,3)),{code:'BK403'});
 });
 let extra;
 await t.test('fixed unit/player examples reconcile base plus immutable add-on values exactly once',async()=>{
  await f.admin.query('update public.resources set capacity=4 where id=$1',[resource]);
  await f.admin.query("update public.price_rules set hourly_minor=120000,basis='unit_hour' where resource_id=$1",[resource]);
  let q=await quote(f);assert.equal(q.baseMinor,'180000');assert.equal(q.venueMinor,'180000');
  await f.admin.query("update public.price_rules set hourly_minor=30000,basis='player_hour' where resource_id=$1",[resource]);
  q=await quote(f);assert.equal(q.baseMinor,'180000');
  await assert.rejects(quote(f,null),{code:'BK422',message:'party_required'});
  await assert.rejects(quote(f,5),{code:'BK422',message:'capacity_exceeded'});
  extra=await configure(f,'addon',addon);
  q=await quote(f,4,3,[{id:extra,quantity:2}]);
  assert.equal(q.addonsMinor,'100400');assert.equal(q.venueMinor,'280400');assert.equal(q.totalMinor,'285400');
  assert.equal(q.feeMinor,'5000');assert.equal(q.dueNowMinor,'0');
  assert.deepEqual(q.addons,[{id:extra,name:addon.name,quantity:2,basis:'player',players:4,unitMinor:12550,totalMinor:'100400'}]);
  await assert.rejects(quote(f,4,3,[{id:id(14,2),quantity:1}]),{code:'BK422',message:'addon_unavailable'});
  await assert.rejects(quote(f,4,3,[{id:extra,quantity:3}]),{code:'BK422'});
  await assert.rejects(quote(f,4,3,[{id:extra,quantity:1,totalMinor:1}]),{code:'BK400'});
  await assert.rejects(quote(f,4,3,[{id:extra,quantity:1},{id:extra,quantity:1}]),{code:'BK400'});
  await assert.rejects(configure(f,'addon',{...addon,id:id(14,2)}),{code:'BK403'});
  for(const actor of [actors.staff,actors.foreignOwner,actors.customer])
   await assert.rejects(configure(f,'addon',addon,actor),{code:'BK403'});
 });
 await t.test('same-window price corrections select the latest amount and preserve held snapshots',async()=>{
  const data={hourly:120000,basis:'unit_hour',category:'base',start:'2029-01-01',end:'',from:'00:00',until:'24:00',holiday:''};
  const rule=await configure(f,'price',data);
  const before=await quote(f);assert.equal(before.baseMinor,'180000');
  const booking=await hold(f.admin,holdArgs({start:'2030-01-07T08:00:00Z'}));
  const snapshot=(await f.admin.query('select venue_minor,fee_minor,price_components from bookey_private.reservations where id=$1',[booking.id])).rows[0];
  for(const hourly of [130000,140000,150000]){
   assert.equal(await configure(f,'price',{...data,hourly}),rule);
   assert.equal((await quote(f)).baseMinor,String(hourly*1.5));
  }
  assert.equal((await f.admin.query("select count(*)::int n from public.price_rules where resource_id=$1 and valid_from='2029-01-01 00:00 Asia/Colombo' and is_published",[resource])).rows[0].n,1);
  assert.deepEqual((await f.admin.query('select venue_minor,fee_minor,price_components from bookey_private.reservations where id=$1',[booking.id])).rows[0],snapshot);
  await assert.rejects(configure(f,'price',{...data,from:'09:00',until:'11:00'}),{code:'BK409',message:'ambiguous_price_window'});
  assert.equal((await quote(f)).baseMinor,'225000');
  await assert.rejects(configure(f,'price',data,actors.staff),{code:'BK403'});
  await assert.rejects(configure(f,'price',data,actors.foreignOwner),{code:'BK403'});
 });
 await t.test('six ten-minute slots round the base once, not each segment',async()=>{
  await f.admin.query('update public.venues set slot_minutes=10 where id=$1',[venue]);
  await f.admin.query("update public.price_rules set hourly_minor=10001,basis='unit_hour' where resource_id=$1",[resource]);
  const q=await quote(f,4,6);assert.equal(q.durationMinutes,60);assert.equal(q.components.length,6);assert.equal(q.baseMinor,'10001');
  assert.equal(q.totalMinor,'15001');
  await f.admin.query('update public.venues set slot_minutes=30 where id=$1',[venue]);
 });
 await t.test('new reservations snapshot policy; configuration cannot rewrite the saved price or duration',async()=>{
  const booking=await hold(f.admin,holdArgs());
  const before=(await f.admin.query('select * from bookey_private.reservations where id=$1',[booking.id])).rows[0];
  assert.equal(before.slot_minutes_snapshot,30);assert.equal(before.buffer_minutes_snapshot,0);
  await f.admin.query('update public.venues set slot_minutes=15,buffer_minutes=20 where id=$1',[venue]);
  const after=(await f.admin.query('select * from bookey_private.reservations where id=$1',[booking.id])).rows[0];
  assert.deepEqual(after,before);
  await assert.rejects(f.admin.query('update bookey_private.reservations set party_size=2 where id=$1',[booking.id]),{code:'BK409'});
 });
 await t.test('venue-leading indexes support correctly scoped catalog and ordered gallery reads',async()=>{
  for(let n=0;n<60;n++){
   await f.admin.query('insert into bookey_private.gallery_assets(id,business_id,venue_id,mime,position,created_by) values($1,$2,$3,$4,$5,$6)',
    [randomUUID(),id(1,n%2?2:1),id(2,n%2?2:1),'image/png',59-n,n%2?actors.foreignOwner:actors.owner]);
  }
  const own=await readConfig(f),foreign=await readConfig(f,actors.foreignOwner,id(2,2));
  assert.equal(own.gallery.length,31);assert.equal(foreign.gallery.length,30);
  assert.ok(own.gallery.every((x,i)=>i===0||own.gallery[i-1].position<=x.position));
  assert.ok(!own.gallery.some(x=>foreign.gallery.some(y=>x.id===y.id)));
  const indexes=(await f.admin.query("select indexname,indexdef from pg_indexes where indexname in ('venue_addons_by_venue','gallery_assets_by_venue')")).rows;
  assert.equal(indexes.length,2);assert.ok(indexes.find(x=>x.indexname==='gallery_assets_by_venue').indexdef.includes('(venue_id, "position", id)')||
   indexes.find(x=>x.indexname==='gallery_assets_by_venue').indexdef.includes('(venue_id, position, id)'));
  assert.ok(indexes.find(x=>x.indexname==='venue_addons_by_venue').indexdef.includes('(venue_id, id)'));
 });
}));
