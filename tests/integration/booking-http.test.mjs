import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import { migrateAndSeed, withTestDatabase } from '../db/fixture.mjs';
import { id } from '../db/policy-matrix.mjs';
import { installClock, resetBookings, monday } from '../db/booking-helpers.mjs';

import {productionServer} from './production-server.mjs';

test('production HTTP booking interfaces backed by real PostgreSQL',async t=>withTestDatabase(async ({admin,login,apiConfig})=>{
  await migrateAndSeed(admin); await installClock(admin);
  await admin.query('grant bookey_gateway to '+login);
  const ingress=randomBytes(32).toString('hex');
  const mailbox=await mkdtemp(join(tmpdir(),'bookey-mail-'));
  t.after(()=>rm(mailbox,{recursive:true,force:true}));
  await productionServer(apiConfig,ingress,async url=>{
    function headers(ip='192.0.2.10') {
      const time=String(Math.floor(Date.now()/1000));
      return {'x-bookey-ip':ip,'x-bookey-time':time,'x-bookey-signature':createHmac('sha256',ingress).update(time+':'+ip).digest('hex')};
    }
    const start=i=>new Date(Date.parse(monday)+i*1800000).toISOString();
    const body=(i=0)=>({action:'hold',resource:id(3,1),start:start(i),slots:1,durationMinutes:30,phone:'+9470000'+String(i).padStart(4,'0')});
    async function challenge(phone,email=randomUUID()+'@example.invalid',cookie='') {
      const response=await fetch(url+'/api/guest-code',{method:'POST',headers:{...headers(),'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify({email,phone})});
      if(!response.ok)return {status:response.status};
      const {proof}=await response.json();
      return {proof,code:await readFile(join(mailbox,proof),'utf8'),cookie:response.headers.get('set-cookie').split(';')[0]};
    }
    const intents=new Map();
    async function post(data,{key=randomUUID(),token,ip,extra={},verification}={}) {
      let auth=verification;
      if(data.action==='hold' && auth===undefined){
        if(!intents.has(key))intents.set(key,challenge(data.phone?.match(/^\+94\d{9}$/)?data.phone:body().phone));
        auth=await intents.get(key);
      }
      if(auth?.proof)data={...data,proof:auth.proof,code:auth.code};
      const r=await fetch(url+'/api/bookings',{method:'POST',headers:{...headers(ip),Cookie:auth?.cookie??'','Content-Type':'application/json',
        'Idempotency-Key':key,...(token?{Authorization:'Bearer '+token}:{}),...extra},body:JSON.stringify(data)});
      return {status:r.status,body:await r.json(),headers:r.headers};
    }
    const scenario=(name,fn)=>t.test(name,async()=>{await resetBookings(admin);await admin.query('truncate bookey_private.request_limits');await fn();});
    await scenario('verification binds the contact and session, limits resend and guesses, expires and is spent once',async()=>{
      const data=body(),email='guest@example.invalid',auth=await challenge(data.phone,email);
      assert.ok(auth.proof);
      assert.equal((await challenge(data.phone,email,auth.cookie)).status,429);
      assert.equal((await post(data,{verification:null})).status,403);
      assert.equal((await post(data,{verification:{...auth,cookie:''}})).status,403);
      assert.equal((await post({...data,phone:body(1).phone},{verification:auth})).status,403);
      await admin.query("update bookey_test_meta.clock set at=at+interval '1 minute'");
      const wrong=auth.code==='000000'?'111111':'000000';
      for(let i=0;i<5;i++)assert.equal((await post(data,{ip:'192.0.2.21',verification:{...auth,code:wrong}})).status,403);
      await admin.query("update bookey_test_meta.clock set at=at+interval '1 minute'");
      assert.equal((await post(data,{verification:auth})).status,403);
      const expired=await challenge(data.phone);
      await admin.query("update bookey_test_meta.clock set at=at+interval '5 minutes'");
      assert.equal((await post(data,{verification:expired})).status,403);
      assert.equal((await admin.query('select from bookey_private.reservations')).rowCount,0);
      const fresh=await challenge(data.phone),key=randomUUID();
      const held=await post(data,{key,verification:fresh}); assert.equal(held.status,201);
      assert.equal(Date.parse(held.body.booking.expiresAt)-Date.parse(held.body.booking.serverTime),600000);
      assert.deepEqual(held.body.booking.quote,{currency:'LKR',demo:true,base:225000,addons:0,tax:0,serviceFee:5000,total:230000,dueNow:0,dueAtVenue:230000});
      assert.equal((await post(data,{verification:fresh})).status,403);
      assert.equal((await post(data,{key,verification:{...fresh,code:undefined}})).body.booking.expiresAt,held.body.booking.expiresAt);
    });
    await scenario('12 competing HTTP holds yield exactly one winner and 11 stable conflicts',async()=>{
      const results=await Promise.all(Array.from({length:12},(_,i)=>post({...body(i),start:monday})));
      assert.equal(results.filter(r=>r.status===201).length,1);
      assert.equal(results.filter(r=>r.status===409&&r.body.error==='slot_conflict').length,11);
      assert.equal((await admin.query("select id from bookey_private.reservations where state='held'")).rowCount,1);
      t.diagnostic('HTTP contention: 12 requests, 1 committed, 11 HTTP 409 slot_conflict');
    });
    await scenario('concurrent idempotent retries keep one capability, quote and expiry',async()=>{
      const key=randomUUID(); const rows=await Promise.all(Array.from({length:4},()=>post(body(),{key})));
      assert.ok(rows.every(r=>r.status===201));
      const first=rows[0].body; assert.ok(/^[A-Za-z0-9_-]{43}$/.test(first.manageToken));
      assert.ok(rows.every(r=>r.body.manageToken===first.manageToken&&r.body.booking.id===first.booking.id&&r.body.booking.expiresAt===first.booking.expiresAt));
      assert.equal(first.booking.venueMinor,225000); assert.equal(first.booking.feeMinor,5000);
      assert.ok(rows[0].headers.get('cache-control').includes('no-store'));
      assert.equal((await post({...body(),slots:2},{key})).body.error,'key_reused');
      const stored=(await admin.query('select manage_hash,phone_hash,ip_hash from bookey_private.reservations')).rows[0];
      assert.ok(Object.values(stored).every(v=>/^[0-9a-f]{64}$/.test(v)&&v!==first.manageToken));
      const op={action:'confirm',id:first.booking.id};
      assert.equal((await post(op)).status,401);
      assert.equal((await post(op,{token:randomBytes(32).toString('base64url')})).status,404);
      assert.equal((await post(op,{token:first.manageToken})).body.booking.state,'confirmed');
      assert.equal((await post({action:'move',id:op.id,resource:id(3,1),start:start(4),slots:2},{token:first.manageToken})).status,200);
      assert.equal((await post({action:'cancel',id:op.id},{token:first.manageToken})).body.booking.state,'cancelled');
    });
    await scenario('phone and IP active-hold limits survive simultaneous independent requests',async()=>{
      const same=await Promise.all(Array.from({length:4},(_,i)=>post({...body(i),phone:body().phone},{ip:'192.0.2.'+(i+1)})));
      assert.equal(same.filter(r=>r.status===201).length,2);
      assert.equal(same.filter(r=>r.body.error==='hold_limit').length,2);
      await resetBookings(admin);
      const perIp=await Promise.all(Array.from({length:7},(_,i)=>post(body(i))));
      assert.equal(perIp.filter(r=>r.status===201).length,5);
      assert.equal(perIp.filter(r=>r.body.error==='hold_limit').length,2);
      assert.equal((await post(body(8),{ip:'192.0.2.11'})).status,201);
    });
    await scenario('failed attempts count against the phone rate limit and renew in a new window',async()=>{
      for(let i=0;i<6;i++) assert.equal((await post({...body(),start:'2030-01-08T00:00:00Z'})).status,422);
      const busy=await post(body()); assert.equal(busy.status,429);
      assert.equal(busy.body.error,'rate_limit'); assert.equal(busy.headers.get('retry-after'),'60');
      await admin.query("update bookey_test_meta.clock set at=at+interval '1 minute'");
      assert.equal((await post(body())).status,201);
    });
    await scenario('IP budget spans endpoints and ignores unsigned forwarding headers',async()=>{
      const query=url+'/api/availability?resource='+id(3,1)+'&date=2030-01-07';
      for(let i=0;i<30;i++) assert.equal((await fetch(query,{headers:{...headers(),'X-Forwarded-For':'198.51.100.'+i}})).status,200);
      assert.equal((await post(body())).status,429);
      assert.equal((await fetch(query,{headers:headers('192.0.2.99')})).status,200);
      assert.equal((await fetch(query,{headers:{...headers(),'x-bookey-ip':'192.0.2.99'}})).status,403);
    });
    await scenario('at ten minutes both retry and confirmation return 410, public data contains occupancy only',async()=>{
      const key=randomUUID(); const row=(await post(body(),{key})).body;
      const query=url+'/api/availability?resource='+id(3,1)+'&date=2030-01-07';
      const slots=(await (await fetch(query,{headers:headers()})).json()).slots;
      assert.equal(slots.filter(s=>s.occupancy==='held').length,1);
      assert.deepEqual(Object.keys(slots[0]).sort(),['occupancy','slot_end','slot_start']);
      await admin.query("update bookey_test_meta.clock set at=at+interval '10 minutes'");
      assert.equal((await post(body(),{key})).status,410);
      assert.equal((await post({action:'confirm',id:row.booking.id},{token:row.manageToken})).status,410);
      assert.equal((await post(body())).status,201);
    });
    await scenario('invalid or authoritative input is rejected before booking',async()=>{
      for(const bad of [{...body(),phone:'missing'},{...body(),slots:0},{...body(),start:'2030-01-07T10:00'},
        {...body(),customer_id:id(9,1)},{...body(),venueMinor:1}]) assert.equal((await post(bad)).status,400);
      assert.equal((await post(body(),{key:'short'})).status,400);
      assert.equal((await post(body(),{extra:{'content-type':'text/plain'}})).status,415);
      assert.equal((await post({...body(),challenge:'x'.repeat(8500)})).status,413);
      assert.equal((await fetch(url+'/api/availability?date=invalid',{headers:headers()})).status,400);
      assert.equal((await admin.query('select id from bookey_private.reservations')).rowCount,0);
    });

    await scenario('HTTP legacy pending intent is recoverable only after an actual commit',async()=>{
      const {durationMinutes,...legacy}=body();assert.equal(durationMinutes,30);
      const key=randomUUID(),verification=await challenge(legacy.phone);
      const missing=await post(legacy,{key,verification});assert.equal(missing.status,422);assert.equal(missing.body.error,'duration_required');
      assert.equal((await admin.query('select id from bookey_private.reservations')).rowCount,0);
      const made=await post({...legacy,durationMinutes},{key,verification});assert.equal(made.status,201);
      // Reproduce the exact pre022 stored payload layout; identity/capability and the committed span stay unchanged.
      await admin.query("update bookey_private.reservations set create_payload=(select jsonb_agg(value order by ord) from jsonb_array_elements(create_payload) with ordinality x(value,ord) where ord<=5) where id=$1",[made.body.booking.id]);
      await admin.query('update public.venues set slot_minutes=15 where id=$1',[id(2,1)]);
      const recovered=await post(legacy,{key,verification:{...verification,code:undefined}});
      assert.equal(recovered.status,201);assert.equal(recovered.body.booking.id,made.body.booking.id);
      assert.equal(recovered.body.booking.durationMinutes,30);assert.equal(recovered.body.manageToken,made.body.manageToken);
      await admin.query('update public.venues set slot_minutes=30 where id=$1',[id(2,1)]);
    });
    await scenario('configured duration and party quote the full span and recover unchanged intent',async()=>{
      await admin.query('update public.resources set capacity=4 where id=$1',[id(3,1)]);
      await admin.query('update public.venues set min_booking_slots=3 where id=$1',[id(2,1)]);
      await admin.query("update public.price_rules set basis='player_hour',hourly_minor=30000 where resource_id=$1",[id(3,1)]);
      await admin.query("update public.venue_addons set basis='player',unit_minor=12550,max_quantity=2 where id=$1",[id(14,1)]);
      const selected=[{id:id(14,1),quantity:2}],params=new URLSearchParams({resource:id(3,1),date:'2030-01-07',configured:'1',duration:'3',players:'4',addons:JSON.stringify(selected)});
      const options=await (await fetch(url+'/api/availability?'+params,{headers:headers()})).json();
      assert.equal(options.policy.minSlots,3);assert.equal(options.requiresPlayers,true);
      assert.ok(options.slots.some(s=>s.occupancy==='free'));
      const data={...body(2),slots:3,durationMinutes:90,players:4,addons:selected},key=randomUUID();
      const made=await post(data,{key});assert.equal(made.status,201);
      assert.equal(made.body.booking.quote.base,180000);assert.equal(made.body.booking.quote.addons,100400);
      assert.equal(made.body.booking.quote.total,285400);assert.equal(made.body.booking.durationMinutes,90);
      await admin.query('update public.venues set slot_minutes=15 where id=$1',[id(2,1)]);
      await admin.query('update public.venue_addons set enabled=false where id=$1',[id(14,1)]);
      assert.deepEqual((await post(data,{key})).body,made.body);
      assert.equal((await post({...data,players:3},{key})).body.error,'key_reused');
      const confirm=await post({action:'confirm',id:made.body.booking.id},{token:made.body.manageToken});assert.equal(confirm.status,200);
      const target={resource:id(3,1),start:start(10)},preview=await post({action:'moveQuote',id:made.body.booking.id,...target},{token:made.body.manageToken});
      assert.equal(preview.status,200);assert.equal(preview.body.booking.durationMinutes,90);
      const moved=await post({action:'move',id:made.body.booking.id,...target,quoteRevision:preview.body.booking.revision},{token:made.body.manageToken});
      assert.equal(moved.status,200);assert.equal(moved.body.booking.durationMinutes,90);assert.equal(moved.body.booking.players,4);
      assert.equal(moved.body.booking.slotMinutes,30);assert.equal(moved.body.booking.addons[0].unitMinor,12550);
    });
  },{BOOKEY_MOCK_MAILBOX:mailbox});
}));
