import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {id} from '../db/policy-matrix.mjs';
import {hold,holdArgs,manage,monday} from '../db/booking-helpers.mjs';
import {customerFixture} from './customer-fixture.mjs';
import {invoicePortal} from './subscription-portal.mjs';

test('WO09B scoped production downloads',async t=>customerFixture(async({url,db,mail,mailbox,auth})=>{
 async function send(path,body,session={},expected=200,extra={}){
  const response=await fetch(url+'/api/'+path,{method:'POST',headers:{origin:url,'content-type':'application/json',
   ...(session.cookie?{cookie:session.cookie}:{}),...(session.scope?{'x-account-scope':session.scope}:{}),...extra},body:JSON.stringify(body)});
  assert.equal(response.status,expected,(body.request?.cmd??body.action??path)+' status');
  assert.match(response.headers.get('cache-control'),/no-store/);
  const data=await response.json();
  return {data,headers:response.headers,scope:data.scope,cookie:response.headers.get('set-cookie')?.split(';')[0]};
 }
 const pass=randomUUID();
 async function login(n){
  const email='person'+n+'@example.invalid';
  await send('customer',{action:'signup',email,password:pass});
  return send('customer',{action:'verify',email,code:mail.get(email).code});
 }
 const A=await login(1),B=await login(2);
 const request=async(who,cmd,data={},status)=>send('customer',{action:'privacy',request:{cmd,...data}},who,status);
 const prepare=async(who)=>{
  const {id}= (await request(who,'start',{purpose:'export'})).data;
  await request(who,'confirm',{id,purpose:'export'});
  await request(who,'confirm',{id,purpose:'export'},409);
  return {id};
 };
 const profile={action:'profile',name:'=DEMO Player',phone:'',updates:false,language:'en',revision:0,policy:0};
 const privateRows=[];
 await t.test('two similar profiles, distinct businesses, JSON safety and stale correction',async()=>{
  for(const [index,who] of [A,B].entries()){
   await send('customer',{...profile,name:profile.name+(index?' B':'')},who);
   await send('customer',profile,who,409);
   const args=holdArgs({resource:id(3,index?4:1)});
   const row=await hold(db,args);await manage(db,row,args,'confirm');
   await db.query("update bookey_private.reservations set staff_note='PRIVATE_SENTINEL' where id=$1",[row.id]);
   await db.query('insert into bookey_customer.claims(booking,actor,operation) select $1,actor,$2 from bookey_customer.profiles where display_name=$3',[row.id,randomUUID(),profile.name+(index?' B':'')]);
   privateRows.push(row.id);
  }
  assert.equal((await db.query('select distinct business_id from bookey_private.reservations where id=any($1)',[privateRows])).rowCount,2);
  const ready=await prepare(A);
  await request(B,'download',ready,403);
  await request({...B,scope:A.scope},'download',ready,401);
  const {headers,data}=await request(A,'download',ready);
  assert.equal(headers.get('content-disposition'),'attachment; filename="bookey-data.json"');
  assert.match(headers.get('content-type'),/application\/json/);assert.equal(headers.get('x-content-type-options'),'nosniff');
  assert.equal(data.profile.name,profile.name);
  const raw=JSON.stringify(data);
  assert.ok(raw.includes(privateRows[0])&&!raw.includes(privateRows[1]));
  assert.ok(!/PRIVATE_SENTINEL|digest|hash|token|secret|@|session|otp|staff|ip_hash/i.test(raw));
  t.diagnostic('Scoped JSON SHA256 '+createHash('sha256').update(raw).digest('hex')+' · own 1 / other 0 / forbidden 0');
  await request(A,'download',ready,409);
  await send('customer',{action:'privacy',request:{cmd:'status',padding:'x'.repeat(8500)}},A,413);
  await send('customer',{action:'privacy',request:{cmd:'process',id:ready.id}},A,400);
 });
 await t.test('download denial after correction, suspension, expiry and sign-out',async()=>{
  const ready=await prepare(A);
  await send('customer',{...profile,revision:1},A);
  await request(A,'download',ready,403);
  const next=await prepare(A);
  await db.query("update bookey_customer.profiles set enabled=false where display_name=$1",[profile.name]);
  await request(A,'download',next,403);
  await db.query("update bookey_customer.profiles set enabled=true where display_name=$1",[profile.name]);
  await db.query("update bookey_privacy.requests set expires=now()-interval '1 minute' where id=$1",[next.id]);
  await request(A,'download',next,403);
  const final=await prepare(A);
  await send('customer',{action:'logout'},A);
  await request(A,'download',final,401);
 });
 await t.test('fresh matching guest verification and capability, no replay or contact-only access',async()=>{
  const phone='+94700000000',email='guest@example.invalid';
  async function issue(email){
   const {data:{proof},cookie}=await send('guest-code',{email,phone});
   return {cookie,proof,code:await readFile(join(mailbox,proof),'utf8')};
  }
  const original=await issue(email);
  const book=(data,session,status,authorization)=>send('bookings',data,session,status,
   {'Idempotency-Key':randomUUID(),...(authorization?{authorization}:{})});
  const {data:{booking,manageToken}}=await book({action:'hold',phone,resource:id(3,2),start:monday,slots:2,durationMinutes:60,
   proof:original.proof,code:original.code},original,201);
  const key='Bearer '+manageToken;
  await book({action:'confirm',id:booking.id},{},200,key);
  const file=(v,auth,status=403)=>book({action:'guestFile',id:booking.id,proof:v.proof,code:v.code},v,status,auth);
  await file(original,key);
  await file(await issue('someone@example.invalid'),key);
  await db.query("update bookey_test_meta.clock set at=at+interval '61 seconds'");
  const check=await issue(email);
  await file(check,null,401);await file({...check,cookie:original.cookie},key);
  const r=await file(check,key,200);
  assert.deepEqual(Object.keys(r.data.booking).sort(),['bookings','format','limitPerCategory']);
  assert.equal(r.data.booking.bookings[0].id,booking.id);
  await file(check,key);
 });
 await t.test('direct administrative endpoint checks',async()=>{
  const {signIn,call}=invoicePortal(url);
  const owner=await signIn('tenant@example.invalid',auth.password);
  const admin=await signIn(auth.email,auth.password);
  const body={action:'privacy',request:{cmd:'policies'}};
  assert.equal((await call(body,owner.cookie)).status,403);
  assert.equal((await call(body,admin.cookie)).data.demo,false);
  assert.equal((await call({...body,request:{cmd:'approved',kind:'booking',version:1}},admin.cookie)).status,403);
 });
}));
