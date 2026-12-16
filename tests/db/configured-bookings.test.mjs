import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {migrateAndSeed,withTestDatabase} from './fixture.mjs';
import {actors,id} from './policy-matrix.mjs';
import {hold,holdArgs,manage,installClock,resetBookings,monday,digest} from './booking-helpers.mjs';
import {ownerFixture,createOwner} from './owner-fixture.mjs';
import {portalAs,result} from './portal-helpers.mjs';
const venue=id(2,1),resource=id(3,1),extra=id(14,1);
const claim=(f,a,players,addons=[],duration=a.slots*30)=>result(f.admin,
 'select bookey_private.create_hold($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11) value',
 [a.key,a.token,a.phone,a.ip,a.customer,a.resource,a.start,a.slots,players,JSON.stringify(addons),duration]);
const available=(f,slots,players,addons=[])=>result(f.admin,
 "select bookey_private.configured_availability($1,'2030-01-07',$2,$3,$4::jsonb) value",[resource,slots,players,JSON.stringify(addons)]);
const ownerQuote=(f,start=monday,slots=3,players=4,addons=[])=>portalAs(f,actors.owner,db=>result(db,
 'select bookey_ops.owner_quote($1,$2,$3,$4,$5,$6::jsonb) value',[venue,resource,start,slots,players,JSON.stringify(addons)]));
const ownerCreate=(f,q,op=randomUUID(),addons=[])=>portalAs(f,actors.owner,db=>result(db,
 'select bookey_ops.owner_booking($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb) value',
 [venue,op,resource,q.start,q.slots,'DEMO customer','+94700000007',q.players,'Synthetic request','phone',q.revision,JSON.stringify(addons)]));

test('WO05B configured booking continuity and full-span availability',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);
 const scenario=(name,fn)=>t.test(name,async()=>{
  await resetBookings(f.admin);
  await f.admin.query('update public.venues set slot_minutes=30,min_booking_slots=1,max_booking_slots=48,buffer_minutes=0 where id=$1',[venue]);
  await f.admin.query('update public.resources set capacity=8 where id=$1',[resource]);
  await f.admin.query("update public.price_rules set hourly_minor=120000,basis='unit_hour' where resource_id=$1",[resource]);
  await f.admin.query("update public.venue_addons set name='DEMO equipment',unit_minor=12550,basis='player',max_quantity=2,enabled=true where id=$1",[extra]);
  await fn();
 });
 await scenario('gateway rejects an ambiguous legacy first claim but recovers an already committed legacy key',async()=>{
  const a=holdArgs({slots:3}),cid=randomUUID(),session=digest('legacy-session'),email=digest('legacy-email'),code=digest('legacy-code');
  await f.admin.query('select bookey_private.issue_code($1,$2,$3,$4,$5)',[cid,session,email,a.phone,code]);
  const db=await f.connect();
  const publicClaim=()=>result(db,'select bookey_private.guest_hold($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13) value',
   [a.key,a.token,a.phone,a.ip,resource,monday,3,cid,session,code,null,'[]',null]);
  try{
   await db.query('set role bookey_gateway');
   await assert.rejects(publicClaim(),{code:'BK422',message:'duration_required'});
   assert.equal((await f.admin.query('select id from bookey_private.reservations')).rowCount,0);
   const legacy=await result(f.admin,'select bookey_private.guest_hold($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) value',[a.key,a.token,a.phone,a.ip,resource,monday,3,cid,session,code]);
   await f.admin.query('update public.venues set slot_minutes=15 where id=$1',[venue]);
   const recovered=await publicClaim();assert.equal(recovered.id,legacy.id);assert.equal(recovered.durationMinutes,90);
   assert.equal(recovered.venueMinor,legacy.venueMinor);
   await assert.rejects(db.query('select bookey_private.customer_hold($1,$2,$3,$4,$5,$6,$7,$8)',[randomUUID(),a.token,a.phone,a.ip,actors.customer,resource,monday,3]),{code:'42501'});
  }finally{await db.end();}
 });
 await scenario('lost-before-write intent rejects changed slot policy instead of shortening the duration',async()=>{
  const a=holdArgs({slots:3}),originalMinutes=90; // payload prepared before the first database request
  await f.admin.query('update public.venues set slot_minutes=15 where id=$1',[venue]);
  await assert.rejects(claim(f,a,4,[],originalMinutes),{code:'BK409',message:'configuration_changed'});
  assert.equal((await f.admin.query('select id from bookey_private.reservations where create_key=$1',[a.key])).rowCount,0);
  await f.admin.query('update public.venues set slot_minutes=30 where id=$1',[venue]);
  assert.equal((await claim(f,a,4,[],originalMinutes)).durationMinutes,90);
 });
 await scenario('new snapshots reconcile base/add-ons/fee and exact retry after configuration changes',async()=>{
  const a=holdArgs({slots:3}),chosen=[{id:extra,quantity:2}],b=await claim(f,a,4,chosen);
  assert.equal(b.baseMinor,180000);assert.equal(b.addonsMinor,100400);assert.equal(b.venueMinor,280400);
  assert.equal(b.quote.total,285400);assert.equal(b.payment.balanceMinor,285400);
  assert.equal(b.durationMinutes,90);assert.equal(b.slotCount,3);assert.equal(b.slotMinutes,30);assert.equal(b.players,4);
  await f.admin.query('update public.venues set slot_minutes=15,min_booking_slots=2,buffer_minutes=30 where id=$1',[venue]);
  await f.admin.query("update public.price_rules set hourly_minor=60000,basis='player_hour' where resource_id=$1",[resource]);
  await f.admin.query("update public.venue_addons set name='Changed label',unit_minor=1,enabled=false where id=$1",[extra]);
  assert.deepEqual(await claim(f,a,4,chosen),b);
  await assert.rejects(claim(f,a,3,chosen),{code:'BK409'});
  await assert.rejects(claim(f,a,4,[]),{code:'BK409'});
  const stored=(await f.admin.query('select party_size,addon_lines,policy_snapshot from bookey_private.reservations where id=$1',[b.id])).rows[0];
  assert.equal(stored.party_size,4);assert.equal(stored.addon_lines[0].unitMinor,12550);assert.equal(stored.policy_snapshot.slotMinutes,30);
 });
 await scenario('full requested duration, capacity and trailing buffer decide available starts',async()=>{
  await f.admin.query('update public.venues set min_booking_slots=2,buffer_minutes=30 where id=$1',[venue]);
  await hold(f.admin,holdArgs({start:'2030-01-07T06:00:00Z',slots:2}));
  const options=await available(f,2,4);
  const at=instant=>options.slots.find(s=>Date.parse(s.slot_start)===Date.parse(instant)).occupancy;
  assert.equal(at('2030-01-07T04:30:00Z'),'free');
  assert.equal(at('2030-01-07T05:00:00Z'),'unavailable'); // start alone is free; trailing buffer overlaps
  assert.equal((await available(f,1,4)).slots.some(s=>s.occupancy==='free'),false);
  assert.equal((await available(f,2,9)).slots.some(s=>s.occupancy==='free'),false);
  await f.admin.query("update public.price_rules set basis='player_hour' where resource_id=$1",[resource]);
  assert.equal((await available(f,2,null)).requiresPlayers,true);
  assert.equal((await available(f,2,null)).slots.some(s=>s.occupancy==='free'),false);
  assert.equal((await available(f,2,4)).slots.some(s=>s.occupancy==='free'),true);
 });
 await scenario('owner quote rejects stale configuration while committed operations recover',async()=>{
  const selected=[{id:extra,quantity:2}],q=await ownerQuote(f,monday,3,4,selected),op=randomUUID();
  await f.admin.query('update public.venue_addons set unit_minor=12600 where id=$1',[extra]);
  await assert.rejects(ownerCreate(f,q,op,selected),{code:'BK409',message:'quote_changed'});
  assert.equal((await f.admin.query('select id from bookey_private.reservations')).rowCount,0);
  const fresh=await ownerQuote(f,monday,3,4,selected),made=await ownerCreate(f,fresh,op,selected);
  await f.admin.query('update public.price_rules set hourly_minor=10 where resource_id=$1',[resource]);
  assert.deepEqual(await ownerCreate(f,fresh,op,selected),made);
  const detail=await portalAs(f,actors.owner,db=>result(db,'select bookey_ops.booking_detail($1,$2) value',[venue,made.booking]));
  assert.equal(detail.players,4);assert.equal(detail.addons[0].unitMinor,12600);assert.equal(detail.durationMinutes,90);
  assert.equal(detail.baseMinor,'180000');assert.equal(detail.venueMinor,'280800');
 });
 await scenario('move retains actual duration, party, retired add-ons and cash; lower base exposes refund',async()=>{
  const a=holdArgs({slots:3}),chosen=[{id:extra,quantity:2}],b=await claim(f,a,4,chosen);
  await manage(f.admin,b,a,'confirm');
  await portalAs(f,actors.owner,db=>result(db,'select bookey_ops.record_payment($1,$2,$3,$4,$5,$6,$7) value',
   [venue,b.id,randomUUID(),'collection',285400,'cash','Synthetic collection']));
  await f.admin.query('update public.venues set slot_minutes=15,buffer_minutes=30 where id=$1',[venue]);
  await f.admin.query('update public.price_rules set hourly_minor=60000 where resource_id=$1',[resource]);
  await f.admin.query('update public.venue_addons set enabled=false,unit_minor=1 where id=$1',[extra]);
  const start='2030-01-07T08:30:00Z',q=await result(f.admin,'select bookey_private.move_quote($1,$2,$3,$4) value',[b.id,a.token,resource,start]);
  assert.equal(q.baseMinor,'90000');assert.equal(q.addonsMinor,'100400');assert.equal(q.totalMinor,'195400');
  assert.equal(q.refundDueMinor,'90000');assert.equal(q.savedDurationMinutes,90);
  const key=randomUUID(),move=()=>result(f.admin,'select bookey_private.manage_booking($1,$2,$3,$4,$5,$6,$7,$8) value',
   [b.id,a.token,key,'move',resource,start,null,q.revision]);
  const moved=await move();
  assert.equal(moved.durationMinutes,90);assert.equal(moved.slotCount,3);assert.equal(moved.slotMinutes,30);
  assert.equal(moved.players,4);assert.deepEqual(moved.addons,b.addons);assert.equal(moved.payment.collectedMinor,285400);
  assert.equal(moved.payment.refundDueMinor,90000);assert.equal(moved.policy.bufferMinutes,0);
  await f.admin.query('update public.price_rules set hourly_minor=100 where resource_id=$1',[resource]);
  assert.deepEqual(await move(),moved);
  assert.equal((await f.admin.query('select id from bookey_private.payment_entries where booking_id=$1',[b.id])).rowCount,1);
 });
 await scenario('per-player intent cannot be created by legacy unit adapters or unprivileged RPC callers',async()=>{
  await f.admin.query("update public.price_rules set basis='player_hour',hourly_minor=30000 where resource_id=$1",[resource]);
  await assert.rejects(hold(f.admin,holdArgs({slots:3})),{code:'BK422',message:'party_required'});
  const b=await claim(f,holdArgs({slots:3}),4);assert.equal(b.baseMinor,180000);
  for(const actor of Object.values(actors)){
   await f.as(actor,db=>assert.rejects(db.query('select bookey_private.quote_configured($1,$2,3,4,$3::jsonb)',[resource,monday,'[]']),{code:'42501'}));
   await f.as(actor,db=>assert.rejects(db.query('select public.bookey_manual($1,$2,$3,3,$4,4,$5::jsonb)',[randomUUID(),resource,monday,'walk_in','[]']),{code:'42501'}));
  }
 });
 await scenario('guest recovery retains original players/add-ons without an additional code attempt',async()=>{
  const a=holdArgs({slots:3}),cid=randomUUID(),session=digest('configuration-session'),code=digest('configuration-code');
  const issued=await f.admin.query('select bookey_private.issue_code($1,$2,$3,$4,$5) accepted',[cid,session,digest('configuration-email'),a.phone,code]);
  assert.equal(issued.rows[0].accepted,true);
  const guest=otp=>result(f.admin,'select bookey_private.guest_hold($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13) value',
   [a.key,a.token,a.phone,a.ip,resource,monday,3,cid,session,otp,4,JSON.stringify([{id:extra,quantity:2}]),90]);
  const b=await guest(code);assert.ok(b?.id);assert.equal(b.durationMinutes,90);
  await f.admin.query('update public.venues set slot_minutes=15 where id=$1',[venue]);
  await f.admin.query('update public.venue_addons set enabled=false where id=$1',[extra]);
  assert.equal((await guest(null)).id,b.id);
  assert.equal((await guest(null)).quote.total,285400);
  assert.equal((await f.admin.query('select attempts from bookey_private.guest_challenges where id=$1',[cid])).rows[0].attempts,0);
 });
}));

test('WO05B legacy pre-snapshot duration stays unknown and moves by actual saved span',()=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin,{through:'20261211002000'});await installClock(f.admin);
 const a=holdArgs({slots:3}),old=await hold(f.admin,a);await manage(f.admin,old,a,'confirm');
 await migrateAndSeed(f.admin,{seedDemo:false});
 const first=await result(f.admin,'select bookey_private.read_ticket($1,$2) value',[old.id,a.token]);
 assert.equal(first.durationMinutes,90);assert.equal(first.slotMinutes,null);assert.equal(first.slotCount,null);
 await f.admin.query('update public.venues set slot_minutes=15 where id=$1',[venue]);
 const moved=await manage(f.admin,old,a,'move',randomUUID(),{resource,start:'2030-01-07T08:30:00Z',slots:3});
 assert.equal(moved.durationMinutes,90);assert.equal(moved.slotMinutes,null);assert.equal(moved.slotCount,null);
 assert.equal(moved.venueMinor,old.venueMinor);assert.equal(moved.feeMinor,old.feeMinor);
 assert.equal(new Date(moved.end).toISOString(),'2030-01-07T10:00:00.000Z');
}));

test('WO05B upgrade retains a known historical owner party without inventing guest details',()=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin,{through:'20261211002000'});await installClock(f.admin);await ownerFixture(f);
 const old=await createOwner(f,{slots:3,players:4});
 await migrateAndSeed(f.admin,{seedDemo:false});
 const saved=(await f.admin.query('select * from bookey_private.reservations where id=$1',[old.booking])).rows[0];
 assert.equal(saved.party_size,4);assert.equal(saved.slot_minutes_snapshot,null);
 await f.admin.query('update public.venues set slot_minutes=15 where id=$1',[venue]);
 await f.admin.query("update public.price_rules set basis='player_hour',hourly_minor=30000 where resource_id=$1",[resource]);
 const q=await portalAs(f,actors.owner,db=>result(db,'select bookey_ops.desk_move_quote($1,$2,$3,$4) value',[venue,old.booking,resource,'2030-01-07T08:30:00Z']));
 assert.equal(q.durationMinutes,90);assert.equal(q.players,4);assert.equal(q.baseMinor,'180000');
 await portalAs(f,actors.owner,db=>result(db,'select bookey_ops.desk($1,$2,$3,$4) value',
  [venue,randomUUID(),'move',{booking:old.booking,resource,start:'2030-01-07T14:00',quoteRevision:q.revision}]));
 const detail=await portalAs(f,actors.owner,db=>result(db,'select bookey_ops.booking_detail($1,$2) value',[venue,old.booking]));
 assert.equal(detail.players,4);assert.equal(detail.durationMinutes,90);assert.equal(detail.slotMinutes,null);assert.equal(detail.baseMinor,'180000');
}));
