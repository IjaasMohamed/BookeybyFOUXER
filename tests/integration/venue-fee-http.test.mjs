import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {migrateAndSeed,withTestDatabase} from '../db/fixture.mjs';
import {id} from '../db/policy-matrix.mjs';
import {hold,holdArgs,installClock} from '../db/booking-helpers.mjs';
import {fields} from '../db/portal-helpers.mjs';
import {withMockAuth} from './mock-auth.mjs';
import {productionServer} from './production-server.mjs';

test('admin customer service fee over the production HTTP route',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);
 await f.admin.query('grant bookey_portal,bookey_gateway to '+f.login);
 await withMockAuth(f.admin,auth=>productionServer(f.apiConfig,'',async url=>{
  const call=async(body,cookie,origin=url)=>{
   const response=await fetch(url+'/api/portal',{method:'POST',signal:AbortSignal.timeout(8000),
    headers:{'content-type':'application/json',origin,...(cookie?{cookie}:{})},body:JSON.stringify(body)});
   const data=await response.json();return {status:response.status,data,headers:response.headers};
  };
  async function login(email){
   const response=await call({action:'login',email,password:auth.password});
   assert.equal(response.status,200);return response.headers.get('set-cookie').split(';')[0];
  }
  const admin=await login(auth.email),owner=await login('tenant@example.invalid'),staff=await login('staff@example.invalid'),foreign=await login('foreign@example.invalid');
  const business=id(1,1);
  const created=await call({action:'setup',kind:'venue',business,venue:null,resource:null,fields:{name:'DEMO HTTP fee venue',slug:'demo-http-fee',city:'Kandy',kind:'gaming',rules:'Synthetic',slot:'30',min:'1',max:'4',buffer:'0',published:'on'}},owner);
  assert.equal(created.status,200);const venue=created.data.id;
  const input={action:'setVenueFee',business,venue,expectedFeeMinor:null,amount:'37.50',operation:randomUUID()};
  const fees=async()=>(await f.admin.query('select venue_id,fee_minor from bookey_private.venue_fees order by venue_id')).rows;
  const audit=async()=>(await f.admin.query("select actor,business_id from bookey_ops.audit where event='venue_service_fee_changed'")).rows;
  await t.test('role, origin, target and exact ordinary LKR validation',async()=>{
   const original=await fees();
   const anonymous=await call({action:'session'});assert.equal(anonymous.status,200);assert.deepEqual(anonymous.data,{state:'login'});
   assert.match(anonymous.headers.get('cache-control'),/no-store/);
   assert.equal((await call({action:'session'},'bookey_portal=invalid-fixture-token')).status,401);
   assert.equal((await call(input)).status,401);assert.equal((await call(input,admin,'https://unrelated.invalid')).status,403);
   for(const session of [owner,staff,foreign]){
    assert.equal((await call(input,session)).status,403);
    assert.equal((await call({action:'reviewVenues'},session)).status,403);
   }
   for(const target of [id(2,3),id(2,6)])assert.equal((await call({...input,venue:target},staff)).status,403);
   assert.equal((await call({...input,business:id(1,2)},admin)).status,403);
   assert.equal((await call({...input,venue:randomUUID()},admin)).status,403);
   for(const amount of [null,0,'','-1','0.001','1e2','21474836.48','5 0','1,200.00']){
    assert.equal((await call({...input,amount},admin)).status,400);
   }
   for(const invalid of [{expectedFeeMinor:-1},{expectedFeeMinor:'5000'},{operation:'wrong'},{collected:100},{enabled:true}]){
    assert.equal((await call({...input,...invalid},admin)).status,400);
   }
   assert.deepEqual(await fees(),original);assert.deepEqual(await audit(),[]);
  });
  await t.test('receipt replay, explicit zero, positive amount, stale edits and strict isolation',async()=>{
   const current=async()=>(await call({action:'reviewVenues'},admin)).data.find(v=>v.id===venue);
   assert.equal((await current()).serviceFeeMinor,null);
   const zero={...input,amount:'0.00'},first=await call(zero,admin);
   assert.equal(first.status,200);assert.match(first.headers.get('cache-control'),/no-store/);
   assert.equal(first.data.previousFeeMinor,null);assert.equal(first.data.serviceFeeMinor,0);
   const positive={...input,operation:randomUUID(),expectedFeeMinor:0};
   const second=await call(positive,admin);assert.equal(second.status,200);assert.equal(second.data.serviceFeeMinor,3750);
   assert.deepEqual((await call(zero,admin)).data,first.data);assert.deepEqual((await call(positive,admin)).data,second.data);
   for(const delta of [{amount:'1.00'},{venue:id(2,3)},{business:id(1,2)},{expectedFeeMinor:null}]){
    assert.equal((await call({...positive,...delta},admin)).status,409);
   }
   const stale=await call({...positive,operation:randomUUID(),amount:'42.00'},admin);
   assert.equal(stale.status,409);assert.match(stale.data.error,/current service fee changed/i);
   assert.equal((await current()).serviceFeeMinor,3750);
   assert.deepEqual(await audit(),Array.from({length:2},()=>({actor:id(9,5),business_id:business})));
   const maximum=await call({...input,operation:randomUUID(),amount:'21474836.47',expectedFeeMinor:3750},admin);
   assert.equal(maximum.status,200);assert.equal(maximum.data.serviceFeeMinor,2147483647);
   assert.equal((await f.admin.query('select from bookey_private.pay_at_venue_settings')).rowCount,0);
   assert.equal((await f.admin.query('select from bookey_private.payment_entries')).rowCount,0);
  });
  await t.test('a newly registered synthetic non-DEMO account still requires separate payment-mode authorization',async()=>{
   const bid=randomUUID(),email='new-fee-owner@example.invalid';
   const issued=await call({action:'register',business:bid,operation:randomUUID(),fields:{...fields,name:'New synthetic non-DEMO club',email,demo:false}},admin);
   assert.equal(issued.status,200);assert.equal(issued.data.email,email);
   const first=await call({action:'login',email,password:issued.data.password});
   assert.equal(first.status,200);assert.equal(first.data.state,'change');
   const next=randomUUID()+randomUUID();
   const changed=await call({action:'change',email,password:issued.data.password,next},first.headers.get('set-cookie').split(';')[0]);assert.equal(changed.status,200);
   const active=await call({action:'login',email,password:next});assert.equal(active.status,200);assert.equal(active.data.state,'business');
   const cookie=active.headers.get('set-cookie').split(';')[0];
   const setup=(kind,venue,resource,fields)=>call({action:'setup',kind,business:bid,venue,resource,fields},cookie);
   const venue=await setup('venue',null,null,{name:'Fixture non-DEMO venue',slug:'fixture-non-demo-fee',city:'Kandy',kind:'gaming',rules:'Synthetic',slot:'30',min:'1',max:'4',buffer:'0',published:'on'});
   assert.equal(venue.status,200);const vid=venue.data.id;
   const unit=await setup('resource',vid,null,{name:'Fixture table',kind:'table',sportId:'snooker',capacity:'4',listed:'on'});assert.equal(unit.status,200);
   const rid=unit.data.id;
   assert.equal((await setup('hours',vid,rid,{day:'1',opens:'08:00',closes:'18:00'})).status,200);
   assert.equal((await setup('price',vid,rid,{hourly:'600',basis:'unit_hour',category:'base',from:'00:00',until:'24:00',start:'2029-01-01',end:'',holiday:''})).status,200);
   const current=(await call({action:'reviewVenues'},admin)).data.find(v=>v.id===vid);assert.equal(current.serviceFeeMinor,null);
   const fee=await call({action:'setVenueFee',business:bid,venue:vid,operation:randomUUID(),amount:'37.50',expectedFeeMinor:null},admin);
   assert.equal(fee.status,200);assert.equal(fee.data.serviceFeeMinor,3750);
   const provenance=await f.admin.query('select b.is_demo business,v.is_demo venue,r.is_demo resource from public.businesses b join public.venues v on v.business_id=b.id join public.resources r on r.venue_id=v.id where b.id=$1 and v.id=$2 and r.id=$3',[bid,vid,rid]);
   assert.deepEqual(provenance.rows,[{business:false,venue:false,resource:false}]);
   await assert.rejects(hold(f.admin,holdArgs({resource:rid,slots:1})),{code:'BK422',message:'pay_at_venue_disabled'});
   assert.equal((await f.admin.query('select from bookey_private.reservations where resource_id=$1',[rid])).rowCount,0);
   assert.equal((await f.admin.query('select from bookey_private.pay_at_venue_settings where business_id=$1',[bid])).rowCount,0);
  });
 },auth.bindings));
}));
