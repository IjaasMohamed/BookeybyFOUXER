import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { migrateAndSeed, withTestDatabase } from '../db/fixture.mjs';
import { id } from '../db/policy-matrix.mjs';
import { installClock, resetBookings, monday } from '../db/booking-helpers.mjs';

async function productionServer(config, ingress, run) {
  const socket=createServer(); socket.listen(0,'127.0.0.1'); await once(socket,'listening');
  const {port}=socket.address(); await new Promise(resolve=>socket.close(resolve));
  const uri=new URL('postgresql://127.0.0.1');
  uri.hostname=config.host; uri.port=String(config.port); uri.pathname='/'+config.database;
  uri.username=config.user; uri.password=config.password;
  const bin=fileURLToPath(new URL('../../node_modules/next/dist/bin/next',import.meta.url));
  const child=spawn(process.execPath,[bin,'start','--hostname','127.0.0.1','--port',String(port)],{
    env:{...process.env,BOOKEY_BOOKING_DATABASE_URL:uri.href,BOOKEY_INGRESS_SECRET:ingress,
      BOOKEY_BOOKING_SECRET:randomBytes(32).toString('hex'),TURNSTILE_SECRET_KEY:'',NEXT_PUBLIC_TURNSTILE_SITE_KEY:''},
    stdio:'ignore',
  });
  const ended=once(child,'exit'); const url='http://127.0.0.1:'+port;
  try {
    let ready=false;
    for(let i=0;i<100;i++){
      if(child.exitCode!==null) throw Error('Production server exited before readiness');
      try {ready=(await fetch(url)).ok;} catch {}
      if(ready) break; await delay(150);
    }
    assert.ok(ready,'Build the application with pnpm build before running HTTP tests');
    return await run(url);
  } finally { child.kill('SIGTERM'); await ended; }
}

test('production HTTP booking interfaces backed by real PostgreSQL',async t=>withTestDatabase(async ({admin,login,apiConfig})=>{
  await migrateAndSeed(admin); await installClock(admin);
  await admin.query('grant bookey_gateway to '+login);
  const ingress=randomBytes(32).toString('hex');
  await productionServer(apiConfig,ingress,async url=>{
    function headers(ip='192.0.2.10') {
      const time=String(Math.floor(Date.now()/1000));
      return {'x-bookey-ip':ip,'x-bookey-time':time,'x-bookey-signature':createHmac('sha256',ingress).update(time+':'+ip).digest('hex')};
    }
    const start=i=>new Date(Date.parse(monday)+i*1800000).toISOString();
    const body=(i=0)=>({action:'hold',resource:id(3,1),start:start(i),slots:1,phone:'+9470000'+String(i).padStart(4,'0')});
    async function post(data,{key=randomUUID(),token,ip,extra={}}={}) {
      const r=await fetch(url+'/api/bookings',{method:'POST',headers:{...headers(ip),'Content-Type':'application/json',
        'Idempotency-Key':key,...(token?{Authorization:'Bearer '+token}:{}),...extra},body:JSON.stringify(data)});
      return {status:r.status,body:await r.json(),headers:r.headers};
    }
    const scenario=(name,fn)=>t.test(name,async()=>{await resetBookings(admin);await admin.query('truncate bookey_private.request_limits');await fn();});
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
  });
}));
