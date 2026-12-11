import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {withTestDatabase,migrateAndSeed} from '../db/fixture.mjs';
import {installClock} from '../db/booking-helpers.mjs';
import {calendarFixture} from '../db/calendar-fixture.mjs';
import {id} from '../db/policy-matrix.mjs';
import {withMockAuth} from './mock-auth.mjs';
import {productionServer} from './production-server.mjs';
test('WO04 HTTP month/day/drawer scope, completion and refreshed permissions',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);const s=await calendarFixture(f);
 await f.admin.query('grant bookey_portal to '+f.login);
 await withMockAuth(f.admin,auth=>productionServer(f.apiConfig,'',async url=>{
  const call=async(body,cookie)=>{const r=await fetch(url+'/api/portal',{method:'POST',headers:{'content-type':'application/json',origin:url,...(cookie?{cookie}:{})},body:JSON.stringify(body)});return {status:r.status,data:await r.json(),headers:r.headers};};
  const login=async email=>{const r=await call({action:'login',email,password:auth.password});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0];};
  const owner=await login('tenant@example.invalid'),staff=await login('staff@example.invalid'),foreign=await login('foreign@example.invalid');
  const month={action:'calendarMonth',venue:s.venue,month:'2030-01-01'};
  const detail={action:'bookingDetail',venue:s.venue,booking:s.bookings.partial};
  await t.test('server numbers and role fields cannot be requested with a booking reference alone',async()=>{
   assert.equal((await call(month)).status,401);assert.equal((await call(detail)).status,401);
   assert.equal((await call(month,foreign)).status,403);assert.equal((await call(detail,foreign)).status,403);
   assert.equal((await call({...detail,venue:id(2,2)},owner)).status,403);
   const m=await call(month,owner);assert.equal(m.status,200);assert.equal(m.headers.get('cache-control'),'private, no-store');
   assert.equal(m.data.totals.bookingCount,4);assert.equal(m.data.totals.netMinor,'10000');
   const a=m.data.days.find(x=>x.day==='2030-01-07');assert.equal(a.occupancy,10.71);assert.equal(a.collectedMinor,'30000');
   const d=await call({action:'calendar',venue:s.venue,day:'2030-01-07',days:1,after:null},owner);
   assert.equal(d.status,200);assert.equal(d.data.rows.find(r=>r.id===s.bookings.partial).display,'In progress');
   const full=await call(detail,owner),limited=await call(detail,staff);
   assert.equal(full.data.payments[0].reference,'DEMO offline record');
   assert.equal(full.data.customer.kind,'Guest; verification not recorded');assert.equal(full.data.customer.contact,null);
   assert.equal(limited.data.payments,null);assert.equal(limited.data.customer,null);
   assert.ok(Object.values(limited.data.actions).every(v=>!v));assert.equal(limited.data.canRecordCollection,false);
   assert.equal((await call({...month,month:'invalid'},owner)).status,400);
   assert.equal((await call({...month,venue:id(2,2)},foreign)).data.totals.bookingCount,0);
  });
  await t.test('completion retries once, denies subsequent state changes and refreshes authorization',async()=>{
   const action={action:'desk',venue:s.venue,operation:randomUUID(),kind:'complete',fields:{booking:s.bookings.partial}};
   assert.equal((await call(action,staff)).status,403);
   const outcomes=await Promise.all([call(action,owner),call(action,owner)]);assert.ok(outcomes.every(x=>x.status===200));
   const result=await call(detail,owner);assert.equal(result.data.display,'Completed');assert.equal(result.data.state,'confirmed');
   assert.equal(result.data.payment.collectedMinor,10000);assert.equal(result.data.actions.move,false);assert.equal(result.data.actions.cancel,false);
   assert.equal(result.data.history.filter(h=>h.event==='completed').length,1);
   assert.equal((await call({...action,operation:randomUUID(),kind:'check_in'},owner)).status,409);
   await f.admin.query('delete from public.staff_venues where venue_id=$1',[s.venue]);
   assert.equal((await call(detail,staff)).status,403);assert.equal((await call(month,staff)).status,403);
  });
 },auth.bindings));
}));
