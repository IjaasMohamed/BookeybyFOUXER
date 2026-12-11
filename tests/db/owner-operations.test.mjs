import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {migrateAndSeed,withTestDatabase} from './fixture.mjs';
import {hold,holdArgs,manage,installClock,resetBookings} from './booking-helpers.mjs';
import {actors,id} from './policy-matrix.mjs';
import {ownerFixture,ownerVenue,ownerResource,secondResource,scheduler,ownerCall,createOwner,previewClose,applyClose,reopen,actorTransaction,waitForBlocked} from './owner-fixture.mjs';

test('WO05A supplied booking details, closure authority and retries',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);await ownerFixture(f);
 await t.test('private relations enable RLS and expose no direct role grants',async()=>{
  for(const table of ['booking_details','closure_groups','closure_events','owner_requests']){
   assert.equal((await f.admin.query("select relrowsecurity from pg_class where oid=$1::regclass",['bookey_private.'+table])).rows[0].relrowsecurity,true);
   for(const role of ['anon','authenticated','bookey_gateway','bookey_portal','bookey_writer']){
    assert.equal((await f.admin.query("select has_table_privilege($1,$2,'SELECT,INSERT,UPDATE,DELETE') allowed",[role,'bookey_private.'+table])).rows[0].allowed,false);
   }
  }
 });
 await t.test('server quote, private supplied contact, actual creator and operation identity',async()=>{
  const op=randomUUID(),created=await createOwner(f,{operation:op},scheduler);
  assert.equal(created.resource,ownerResource);assert.equal(created.quote.totalMinor,'455000');
  assert.deepEqual(await createOwner(f,{operation:op},scheduler),created);
  await assert.rejects(createOwner(f,{operation:op,phone:'+94700000008'},scheduler),{code:'BK409'});
  const detail=await ownerCall(f,'select bookey_ops.booking_detail($1,$2) value',[ownerVenue,created.booking]);
  assert.equal(detail.customer.name,'DEMO guest');assert.equal(detail.customer.contact,'+94700000007');
  assert.equal(detail.customer.kind,'Supplied by venue; not verified');assert.equal(detail.customer.provenance,'supplied_unverified');
  assert.equal(detail.createdBy,scheduler);assert.equal(detail.players,2);assert.equal(detail.channel,'phone');
  assert.equal(detail.state,'walk_in');assert.equal(detail.desk,null);
  const limited=await ownerCall(f,'select bookey_ops.booking_detail($1,$2) value',[ownerVenue,created.booking],actors.staff);
  assert.equal(limited.customer,null);assert.equal(limited.createdBy,null);assert.equal(limited.players,null);
  for(const who of [actors.staff,actors.foreignOwner,actors.foreignStaff,actors.customer]){
   await assert.rejects(createOwner(f,{start:'2030-01-07T06:30Z'},who),{code:'BK403'});
  }
  await assert.rejects(createOwner(f,{players:7,start:'2030-01-07T06:30Z'}),{code:'BK422'});
  await assert.rejects(createOwner(f,{resource:id(3,2)}),{code:'BK403'});
  for(const bad of [-1,0,10001])await assert.rejects(createOwner(f,{players:bad,start:'2030-01-07T06:30Z'}),{code:'BK422'});
  await assert.rejects(createOwner(f,{phone:'0770000007',start:'2030-01-07T06:30Z'}),{code:'BK400'});
  const recovered=await ownerCall(f,'select bookey_ops.owner_operation($1,$2) value',[ownerVenue,op],scheduler);
  assert.equal(recovered.recorded,true);assert.equal(recovered.result.booking,created.booking);
  assert.equal((await f.admin.query('select count(*)::int n from bookey_private.booking_details')).rows[0].n,1);
 });
 await t.test('stale preview rejects; closure preserves paid bookings and invalidates holds permanently',async()=>{
  const before=await previewClose(f);
  const pendingArgs=holdArgs({resource:secondResource,start:'2030-01-07T06:30Z',slots:1}),pending=await hold(f.admin,pendingArgs);
  await assert.rejects(applyClose(f,before),{code:'BK409',message:'preview_changed'});
  const created=(await f.admin.query('select booking_id from bookey_private.booking_details')).rows[0].booking_id;
  await ownerCall(f,"select bookey_ops.record_payment($1,$2,$3,'collection',10000,'cash','DEMO receipt') value",[ownerVenue,created,randomUUID()]);
  const active=await previewClose(f),key=randomUUID(),closed=await applyClose(f,active,key);
  assert.equal(closed.invalidatedHolds,1);assert.equal(closed.keptBookings,1);
  assert.deepEqual(await applyClose(f,active,key),closed);
  assert.equal((await f.admin.query('select state from bookey_private.reservations where id=$1',[created])).rows[0].state,'walk_in');
  assert.equal((await f.admin.query('select count(*)::int n from bookey_private.payment_entries')).rows[0].n,1);
  const invalidated=(await f.admin.query('select state,cancellation_reason from bookey_private.reservations where id=$1',[pending.id])).rows[0];
  assert.deepEqual(invalidated,{state:'cancelled',cancellation_reason:'Venue closed by owner'});
  assert.equal((await f.admin.query("select changes->>'reason' reason from bookey_private.reservation_history where booking_id=$1 and event='cancelled'",[pending.id])).rows[0].reason,'Venue closed by owner');
  await assert.rejects(manage(f.admin,pending,pendingArgs,'confirm'),{code:'BK409',message:'venue_closed'});
  await assert.rejects(createOwner(f,{start:'2030-01-07T08:30Z'}),{code:'BK409',message:'venue_closed'});
  const slots=await f.as('guest',db=>db.query("select * from public.bookey_occupancy($1,'2030-01-07')",[ownerResource]));
  assert.ok(slots.rows.every(x=>x.occupancy==='closed'));
  const projection=await f.as('guest',async db=>(await db.query("select public.bookey_closures($1,'2030-01-07') value",[[ownerResource]])).rows[0].value);
  assert.equal(projection[0].closedNow,true);assert.ok(!JSON.stringify(projection).includes('DEMO closure'));
  const calendar=await ownerCall(f,"select bookey_ops.calendar($1,'2030-01-07',1,null) value",[ownerVenue]);
  assert.ok(calendar.rows.some(r=>r.id===created&&r.display==='Booked'));
  assert.ok(calendar.resources.every(r=>r.available.length===0));
  const beforeMove=(await f.admin.query('select span::text span from bookey_private.reservations where id=$1',[created])).rows[0].span;
  await assert.rejects(ownerCall(f,"select bookey_ops.desk($1,$2,'move',$3) value",[ownerVenue,randomUUID(),{booking:created,resource:secondResource,start:'2030-01-07T14:00',slots:2,reason:'DEMO explicit move'}]),{code:'BK409'});
  assert.equal((await f.admin.query('select span::text span from bookey_private.reservations where id=$1',[created])).rows[0].span,beforeMove);
  assert.equal((await f.admin.query('select count(*)::int n from bookey_private.payment_entries where booking_id=$1',[created])).rows[0].n,1);
  await reopen(f,closed.closure);await assert.rejects(manage(f.admin,pending,pendingArgs,'confirm'),{code:'BK409'});
  assert.equal((await f.admin.query('select state from bookey_private.reservations where id=$1',[pending.id])).rows[0].state,'cancelled');
 });
 await t.test('manual blocks remain unpriced and inactive businesses cannot replay earlier manual requests',async()=>{
  const manual=async operation=>{
   const db=await f.connect();
   try{
    await db.query('begin');await db.query('set local role authenticated');
    await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actors.owner]);
    const r=await db.query("select public.bookey_manual($1,$2,'2030-01-07T10:30Z',1,'closure') value",[operation,secondResource]);
    await db.query('commit');return r.rows[0].value;
   }finally{await db.end();}
  };
  await f.admin.query('update public.price_rules set is_published=false where resource_id=$1',[secondResource]);
  const op=randomUUID(),blocked=await manual(op);
  assert.equal(blocked.state,'closure');assert.equal(blocked.venueMinor,null);assert.equal(blocked.feeMinor,null);
  assert.deepEqual(await manual(op),blocked);
  await f.admin.query("update public.businesses set status='past_due' where id=$1",[id(1,1)]);
  try{await assert.rejects(manual(op),{code:'BK404',message:'unavailable'});}
  finally{
   await f.admin.query("update public.businesses set status='active' where id=$1",[id(1,1)]);
   await f.admin.query('update public.price_rules set is_published=true where resource_id=$1',[secondResource]);
  }
  assert.equal((await f.admin.query('select count(*)::int n from bookey_private.reservations where create_key=$1',[op])).rows[0].n,1);
 });
 await t.test('future from-time label, independent closures, maintenance and later resources',async()=>{
  const first=await applyClose(f,await previewClose(f,'2030-01-07T12:30Z'));
  const publicView=await f.as('guest',async db=>(await db.query('select public.bookey_closures($1,null) value',[[ownerResource]])).rows[0].value);
  assert.equal(publicView[0].closedNow,false);assert.equal(Date.parse(publicView[0].intervals[0].start),Date.parse('2030-01-07T12:30Z'));
  const second=await applyClose(f,await previewClose(f,'2030-01-07T13:30Z'));
  await reopen(f,first.closure);
  await assert.rejects(createOwner(f,{start:'2030-01-07T14:30Z'}),{code:'BK409'});
  await ownerCall(f,"select bookey_ops.setup('blackout',$1,$2,$3,$4) value",[id(1,1),ownerVenue,secondResource,{start:'2030-01-07T14:00',end:'2030-01-07T15:00'}]);
  const newResource=await ownerCall(f,"select bookey_ops.setup('resource',$1,$2,null,$3) value",[id(1,1),ownerVenue,{name:'DEMO added court',kind:'court',capacity:4,listed:true,sportId:'futsal'}]);
  await ownerCall(f,"select bookey_ops.setup('hours',$1,$2,$3,$4) value",[id(1,1),ownerVenue,newResource,{day:1,opens:'08:00',closes:'22:00',closed:false}]);
  await ownerCall(f,"select bookey_ops.setup('price',$1,$2,$3,$4) value",[id(1,1),ownerVenue,newResource,{hourly:100000,category:'base',from:'00:00',until:'24:00',start:'2030-01-01',end:'',holiday:''}]);
  await assert.rejects(createOwner(f,{resource:newResource,start:'2030-01-07T14:30Z'}),{code:'BK409'});
  await reopen(f,second.closure);
  assert.ok((await createOwner(f,{resource:newResource,start:'2030-01-07T14:30Z'})).booking);
  const blocked=await f.as('guest',db=>db.query("select occupancy from public.bookey_occupancy($1,'2030-01-07') where slot_start='2030-01-07T08:30Z'",[secondResource]));
  assert.equal(blocked.rows[0].occupancy,'blocked');
  for(const who of [actors.staff,actors.foreignOwner,actors.foreignStaff]){
   await assert.rejects(previewClose(f,null,who),{code:'BK403'});
   await assert.rejects(reopen(f,second.closure,randomUUID(),who),{code:'BK403'});
  }
 });
 await t.test('changed quotes require fresh confirmation but committed retries retain original response',async()=>{
  const fields={start:'2030-01-07T06:30Z',slots:1,operation:randomUUID()};
  const quote=()=>ownerCall(f,'select bookey_ops.owner_quote($1,$2,$3,1,2) value',[ownerVenue,ownerResource,fields.start]);
  const before=await quote();
  await f.admin.query('update public.price_rules set hourly_minor=hourly_minor+1000 where resource_id=$1',[ownerResource]);
  await assert.rejects(createOwner(f,{...fields,quoteRevision:before.revision}),{code:'BK409',message:'quote_changed'});
  const current=await quote(),created=await createOwner(f,{...fields,quoteRevision:current.revision});
  await f.admin.query('update public.price_rules set hourly_minor=hourly_minor+1000 where resource_id=$1',[ownerResource]);
  assert.deepEqual(await createOwner(f,{...fields,quoteRevision:current.revision}),created);
  assert.equal((await f.admin.query('select count(*)::int n from bookey_private.reservations where create_key=$1',[fields.operation])).rows[0].n,1);
 });

}));

test('WO05A resource and closure races use canonical gates',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);await ownerFixture(f);
 await t.test('online claim against manual creation has one winner; adjacent resources/times work',async()=>{
  const db=await f.connect();await db.query("set lock_timeout='1500ms'");
  try{
   const outcomes=await Promise.allSettled([hold(db,holdArgs({resource:ownerResource,start:'2030-01-07T04:30Z',slots:2})),createOwner(f)]);
   assert.equal(outcomes.filter(r=>r.status==='fulfilled').length,1);
   assert.ok(['BK409','23P01'].includes(outcomes.find(r=>r.status==='rejected').reason.code));
   assert.ok((await createOwner(f,{resource:secondResource})).booking);
   assert.ok((await createOwner(f,{start:'2030-01-07T05:30Z',slots:1})).booking);
  }finally{await db.end();}
 });
 await t.test('close-first blocks a genuinely waiting earlier hold confirmation',async()=>{
  await resetBookings(f.admin);await f.admin.query("update bookey_test_meta.clock set at='2030-01-07T02:00Z'");
  const args=holdArgs({resource:ownerResource,slots:1}),h=await hold(f.admin,args),p=await previewClose(f);
  const closing=await actorTransaction(f),guest=await f.connect();
  try{
   const pid=(await guest.query('select pg_backend_pid() pid')).rows[0].pid;await guest.query("set lock_timeout='1500ms'");
   const closed=(await closing.query("select bookey_ops.close_today($1,$2,$3,$4,'DEMO race') value",[ownerVenue,randomUUID(),p.start,p.revision])).rows[0].value;
   const attempt=manage(guest,h,args,'confirm').then(value=>({value}),error=>({error}));
   await waitForBlocked(f,pid);await closing.query('commit');
   assert.equal((await attempt).error?.code,'BK409');
   assert.equal((await f.admin.query('select state from bookey_private.reservations where id=$1',[h.id])).rows[0].state,'cancelled');
   await reopen(f,closed.closure);await assert.rejects(manage(guest,h,args,'confirm'),{code:'BK409'});
  }finally{await closing.end();await guest.end();}
 });
 await t.test('confirm-first is retained by a waiting closure preview and subsequent close',async()=>{
  await resetBookings(f.admin);await f.admin.query("update bookey_test_meta.clock set at='2030-01-07T02:00Z'");
  const args=holdArgs({resource:ownerResource,slots:1}),h=await hold(f.admin,args),guest=await f.connect(),closing=await actorTransaction(f);
  try{
   await guest.query('begin');await guest.query("set local lock_timeout='1500ms'");await manage(guest,h,args,'confirm');
   const pid=(await closing.query('select pg_backend_pid() pid')).rows[0].pid;
   const pending=closing.query('select bookey_ops.closure_preview($1,null) value',[ownerVenue]).then(r=>r.rows[0].value);
   await waitForBlocked(f,pid);await guest.query('commit');const p=await pending;
   await closing.query("select bookey_ops.close_today($1,$2,$3,$4,'DEMO keep')",[ownerVenue,randomUUID(),p.start,p.revision]);
   await closing.query('commit');
   assert.equal((await f.admin.query('select state from bookey_private.reservations where id=$1',[h.id])).rows[0].state,'confirmed');
  }finally{await guest.end();await closing.end();}
 });
 await t.test('configuration statement waits before row locks while a booking writer holds its gate',async()=>{
  await resetBookings(f.admin);await f.admin.query("update bookey_test_meta.clock set at='2030-01-07T02:00Z'");
  const writer=await f.connect(),config=await f.connect();
  try{
   await writer.query('begin');await hold(writer,holdArgs({resource:ownerResource,slots:1}));
   const pid=(await config.query('select pg_backend_pid() pid')).rows[0].pid;await config.query("set lock_timeout='1500ms'");
   const pending=config.query("update public.resources set capacity=5 where id=$1",[ownerResource]);
   await waitForBlocked(f,pid);await writer.query('commit');assert.equal((await pending).rowCount,1);
   assert.equal((await f.admin.query('select capacity from public.resources where id=$1',[ownerResource])).rows[0].capacity,5);
  }finally{await writer.end();await config.end();}
 });
}));

test('WO05A waiting owner mutations reauthorize after suspension',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);await ownerFixture(f);
 for(const action of ['create','close','reopen'])await t.test(action+' cannot use a pre-wait authorization decision',async()=>{
  await resetBookings(f.admin);await f.admin.query("update bookey_test_meta.clock set at='2030-01-07T02:00Z'");
  await f.admin.query("update public.businesses set status='active' where id=$1",[id(1,1)]);
  await f.admin.query("update public.business_members set lifecycle_blocked=false where business_id=$1",[id(1,1)]);
  let sql,args;
  if(action==='create'){
   const quote=await ownerCall(f,"select bookey_ops.owner_quote($1,$2,'2030-01-07T04:30Z',1,2) value",[ownerVenue,ownerResource]);
   sql="select bookey_ops.owner_booking($1,$2,$3,'2030-01-07T04:30Z',1,'DEMO guest','+94700000007',2,'DEMO request','phone',$4)";
   args=[ownerVenue,randomUUID(),ownerResource,quote.revision];
  }else if(action==='close'){
   const preview=await previewClose(f);sql="select bookey_ops.close_today($1,$2,$3,$4,'DEMO wait')";args=[ownerVenue,randomUUID(),preview.start,preview.revision];
  }else{
   const closed=await applyClose(f,await previewClose(f));sql='select bookey_ops.reopen_closure($1,$2,$3)';args=[ownerVenue,randomUUID(),closed.closure];
  }
  const before=(await f.admin.query('select count(*)::int n from bookey_private.closure_events')).rows[0].n;
  const blocker=await f.connect(),waiting=await actorTransaction(f);
  try{
   await blocker.query('begin');await blocker.query('select bookey_private.lock_venue($1)',[ownerVenue]);
   const pid=(await waiting.query('select pg_backend_pid() pid')).rows[0].pid;
   const result=waiting.query(sql,args).then(value=>({value}),error=>({error}));
   await waitForBlocked(f,pid);
   await ownerCall(f,"select bookey_ops.lifecycle($1,'suspended','DEMO suspension') value",[id(1,1)],actors.admin);
   await blocker.query('commit');assert.equal((await result).error?.code,'BK403');await waiting.query('rollback');
   assert.equal((await f.admin.query('select count(*)::int n from bookey_private.closure_events')).rows[0].n,before);
   assert.equal((await f.admin.query('select count(*)::int n from bookey_private.booking_details')).rows[0].n,0);
  }finally{await blocker.end();await waiting.end();}
 });
}));

test('WO05A engine starts and configuration-first gates',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);await ownerFixture(f);
 await t.test('free-span boundary respects opening origin, minimum duration and buffer',async()=>{
  await f.admin.query("update public.venues set min_booking_slots=2,buffer_minutes=15 where id=$1",[ownerVenue]);
  await f.admin.query("update public.opening_hours set opens_at='08:15',closes_at='12:00' where resource_id=$1",[ownerResource]);
  await createOwner(f,{start:'2030-01-07T02:45Z',slots:2});
  const options=await ownerCall(f,"select bookey_ops.owner_options($1,$2,'2030-01-07','2030-01-07T04:00Z','2030-01-07T06:30Z') value",[ownerVenue,ownerResource]);
  assert.equal(options.minSlots,2);assert.equal(Date.parse(options.starts[0].start),Date.parse('2030-01-07T04:15Z'));
  assert.ok(options.starts.every(x=>new Date(x.start).getUTCMinutes()%30===15&&Date.parse(x.end)+900000<=Date.parse('2030-01-07T06:30Z')));
  await assert.rejects(createOwner(f,{start:'2030-01-07T04:00Z',slots:2}),{code:'BK422'});
  await assert.rejects(createOwner(f,{start:'2030-01-07T04:15Z',slots:1}),{code:'BK422'});
 });
 for(const target of ['claim','close'])await t.test('exclusive configuration first serializes a waiting '+target,async()=>{
  await resetBookings(f.admin);await f.admin.query("update bookey_test_meta.clock set at='2030-01-07T02:00Z'");
  await f.admin.query("update public.venues set min_booking_slots=1,buffer_minutes=0 where id=$1",[ownerVenue]);
  await f.admin.query("update public.opening_hours set opens_at='08:00',closes_at='22:00' where venue_id=$1",[ownerVenue]);
  const preview=await previewClose(f),config=await f.connect(),waiting=target==='close'?await actorTransaction(f):await f.connect();
  try{
   await waiting.query("set lock_timeout='1500ms'");
   const pid=(await waiting.query('select pg_backend_pid() pid')).rows[0].pid;
   await config.query('begin');await config.query("set local lock_timeout='1500ms'");
   await config.query("update public.opening_hours set closes_at='20:00' where venue_id=$1",[ownerVenue]);
   const attempt=(target==='claim'?hold(waiting,holdArgs({resource:ownerResource,start:'2030-01-07T15:00Z',slots:1})):
    waiting.query("select bookey_ops.close_today($1,$2,$3,$4,'DEMO configuration race')",[ownerVenue,randomUUID(),preview.start,preview.revision]))
     .then(value=>({value}),error=>({error}));
   await waitForBlocked(f,pid);await config.query('commit');
   const result=await attempt;assert.equal(result.error?.code,target==='claim'?'BK422':'BK409');
   if(target==='close'){assert.equal(result.error.message,'preview_changed');await waiting.query('rollback');}
   assert.equal((await f.admin.query('select count(*)::int n from bookey_private.closure_groups')).rows[0].n,0);
   assert.equal((await f.admin.query('select count(*)::int n from bookey_private.reservations')).rows[0].n,0);
  }finally{await config.end();await waiting.end();}
 });
}));

test('WO05A operation fences are permanent and preserve a committed winner',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);await ownerFixture(f);
 const stop=(operation,actor=actors.owner)=>ownerCall(f,'select bookey_ops.abandon_owner_operation($1,$2) value',[ownerVenue,operation],actor);
 await t.test('fencing a missing booking rejects its delayed write and all tenant mutation',async()=>{
  const operation=randomUUID(),q=await ownerCall(f,"select bookey_ops.owner_quote($1,$2,'2030-01-07T04:30Z',2,2) value",[ownerVenue,ownerResource]);
  for(const who of [actors.staff,actors.foreignOwner])await assert.rejects(stop(operation,who),{code:'BK403'});
  const stopped=await stop(operation);assert.equal(stopped.result.abandoned,true);assert.deepEqual(await stop(operation),stopped);
  await assert.rejects(createOwner(f,{operation,quoteRevision:q.revision}),{code:'BK409',message:'operation_abandoned'});
  assert.equal((await f.admin.query('select count(*)::int n from bookey_private.reservations')).rows[0].n,0);
  await assert.rejects(f.admin.query('update bookey_private.owner_requests set response=$1 where operation=$2',[{},operation]),{code:'BK403'});
  await assert.rejects(f.admin.query('delete from bookey_private.owner_requests where operation=$1',[operation]),{code:'BK403'});
  const fresh=await createOwner(f);assert.ok(fresh.booking);
 });
 await t.test('changed preview can be resolved without allowing a delayed close or reopen',async()=>{
  const operation=randomUUID(),before=await previewClose(f);
  assert.equal((await ownerCall(f,'select bookey_ops.owner_operation($1,$2) value',[ownerVenue,operation])).recorded,false);
  await f.admin.query('update public.resources set capacity=capacity+1 where id=$1',[ownerResource]);
  await stop(operation);
  const current=await previewClose(f),closed=await applyClose(f,current);
  await assert.rejects(applyClose(f,before,operation),{code:'BK409',message:'operation_abandoned'});
  const reopenKey=randomUUID();await stop(reopenKey);
  await assert.rejects(reopen(f,closed.closure,reopenKey),{code:'BK409',message:'operation_abandoned'});
  assert.equal((await f.admin.query('select count(*)::int n from bookey_private.closure_groups where reopened_at is null')).rows[0].n,1);
  await reopen(f,closed.closure);
 });
 for(const winner of ['booking','fence'])await t.test(winner+' wins before a genuinely waiting opposite operation',async()=>{
  await resetBookings(f.admin);await f.admin.query("update bookey_test_meta.clock set at='2030-01-07T02:00Z'");
  const operation=randomUUID(),q=await ownerCall(f,"select bookey_ops.owner_quote($1,$2,'2030-01-07T04:30Z',2,2) value",[ownerVenue,ownerResource]);
  const sql="select bookey_ops.owner_booking($1,$2,$3,'2030-01-07T04:30Z',2,'DEMO guest','+94700000007',2,'DEMO request','phone',$4) value";
  const args=[ownerVenue,operation,ownerResource,q.revision],first=await actorTransaction(f),second=await actorTransaction(f);
  try{
   const pid=(await second.query('select pg_backend_pid() pid')).rows[0].pid;
   const firstResult=winner==='booking'?(await first.query(sql,args)).rows[0].value:
    (await first.query('select bookey_ops.abandon_owner_operation($1,$2) value',[ownerVenue,operation])).rows[0].value;
   const pending=(winner==='booking'?second.query('select bookey_ops.abandon_owner_operation($1,$2) value',[ownerVenue,operation]):second.query(sql,args))
    .then(result=>({value:result.rows[0].value}),error=>({error}));
   await waitForBlocked(f,pid);await first.query('commit');const result=await pending;
   if(winner==='booking'){
    assert.deepEqual(result.value.result,firstResult);await second.query('commit');
    assert.equal((await stop(operation)).result.booking,firstResult.booking);
   }else{assert.equal(result.error?.message,'operation_abandoned');await second.query('rollback');}
   assert.equal((await f.admin.query('select count(*)::int n from bookey_private.booking_details')).rows[0].n,winner==='booking'?1:0);
  }finally{await first.end();await second.end();}
 });
}));
