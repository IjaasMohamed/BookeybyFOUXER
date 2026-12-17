import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {portalAs} from '../db/portal-helpers.mjs';
import {customerFixture} from './customer-fixture.mjs';
import {monday} from '../db/booking-helpers.mjs';
import {actors,id} from '../db/policy-matrix.mjs';

test('WO07A production HTTP • disposable PostgreSQL, MockAuth, MockCustomerMail and guest MockMailbox',async t=>
 customerFixture(async({url,db,mail,mailbox,auth,fixture})=>{
 const email='first@example.invalid',second='other@example.invalid',password=randomUUID();
 const command=async(action,values={},session={},expected=200,extra={})=>{
  const response=await fetch(url+'/api/customer',{method:'POST',headers:{origin:url,'Content-Type':'application/json',
   ...(session.cookie?{cookie:session.cookie,'X-Account-Scope':session.scope}:{}),...extra},body:JSON.stringify({action,...values})});
  assert.equal(response.status,expected,action+' status '+response.status);
  assert.match(response.headers.get('cache-control'),/no-store/);
  assert.match(response.headers.get('x-robots-tag'),/noindex/);
  const data=await response.json(),raw=JSON.stringify(data);
  assert.ok(!/access_token|refresh_token|manage_hash|manageToken|@example|password":|eyJhbG/.test(raw));
  const cookie=response.headers.get('set-cookie');
  if(data.scope&&cookie)assert.ok(/httponly/i.test(cookie)&&/samesite=strict/i.test(cookie));
  return {data,cookie:cookie?.split(';')[0],scope:data.scope};
 };
 const sign=async email=>{
  await command('signup',{email,password});
  await command('login',{email,password},{},401);
  const code=mail.get(email).code;
  const result=await command('verify',{email,code});
  await command('verify',{email,code},{},401);
  return result;
 };
 await t.test('MockAuth lost first confirmation, fresh MockCustomerMail recovery before login and real denials',async()=>{
  const email='interrupted@example.invalid',replacement=randomUUID();
  const pending=await command('signup',{email,password});
  const code=mail.get(email).code;
  auth.server.dropConfirmationOnce=true;
  assert.match((await command('verify',{email,code},{},503)).data.error,/unconfirmed/);
  assert.equal(mail.has(email),false);
  assert.equal((await db.query('select from bookey_customer.profiles')).rowCount,0);
  assert.deepEqual((await command('signup',{email,password})).data,pending.data);
  assert.equal(mail.has(email),false);
  assert.match((await command('verify',{email,code},{},401)).data.error,/invalid or expired/);
  await command('forgot',{email});
  const reset={email,code:mail.get(email).code,password:replacement};
  await command('reset',{...reset,code:'000000'},{},401);
  await command('reset',reset);
  assert.equal((await db.query('select from bookey_customer.sessions')).rowCount,0);
  await command('reset',reset,{},401);
  auth.server.loginOutageOnce=true;
  assert.match((await command('login',{email,password:replacement},{},503)).data.error,/unavailable/);
  await command('login',{email,password},{},401);
  const restored=await command('login',{email,password:replacement});
  assert.ok(restored.scope);
  await command('logout',{},restored);
 });
 const a=await sign(email),b=await sign(second);
 const history={filter:'upcoming',page:0};
 await t.test('no redirects, injected identities, CSRF or unauthenticated access',async()=>{
  const page=await fetch(url+'/account');
  assert.match(page.headers.get('cache-control'),/no-store/);
  assert.match(page.headers.get('x-robots-tag'),/noindex/);
  await command('signup',{email,password,redirectTo:'https://other.invalid'},{},400);
  await command('forgot',{email,next:'//other.invalid'},{},400);
  await command('signup',{email,password,role:'business_owner'},{},400);
  await command('history',{...history,actor:randomUUID()},a,400);
  await command('history',{...history,business:id(1,1)},a,400);
  await command('history',history,a,403,{origin:'https://other.invalid'});
  await command('history',history,{...a,scope:b.scope},401);
  for(const [action,body] of [['receipt',{id:randomUUID()}],['history',history],['claim',{id:randomUUID(),operation:randomUUID()}]])
   await command(action,body,{},401);
  assert.equal((await db.query("select from public.business_members where user_id in (select actor from bookey_customer.profiles)")).rowCount,0);
 });
 await t.test('guest proof is specific, race-safe and receipt remains private after an interrupted response',async()=>{
  const phone='+94700000000';
  const guest=async(path,data,headers={})=>{
   const res=await fetch(url+'/api/'+path,{method:'POST',headers:{origin:url,'Content-Type':'application/json',...headers},body:JSON.stringify(data)});
   assert.ok(res.ok,'guest '+res.status);return {data:await res.json(),headers:res.headers};
  };
  const sent=await guest('guest-code',{email,phone});
  const proof=sent.data.proof,code=await readFile(join(mailbox,proof),'utf8');
  const hold=await guest('bookings',{action:'hold',resource:id(3,1),phone,start:monday,slots:2,durationMinutes:60,proof,code},
   {cookie:sent.headers.get('set-cookie').split(';')[0],'Idempotency-Key':randomUUID()});
  const booking=hold.data.booking.id,authorization='Bearer '+hold.data.manageToken;
  const manage=action=>guest('bookings',{action,id:booking},{authorization,'Idempotency-Key':randomUUID()});
  await manage('confirm');
  const request={id:booking,operation:randomUUID()};
  assert.deepEqual((await command('history',history,a)).data,[]);
  await command('claim',request,a,403);
  await command('claim',{...request,email,phone},a,400);
  await command('claim',request,a,404,{authorization:'Bearer '+'a'.repeat(43)});
  await command('claim',request,a,200,{authorization});
  const replay=await command('claim',request,a,200,{authorization});
  assert.ok(replay.data.saved);
  await command('claim',{...request,operation:randomUUID()},b,403,{authorization});
  for(const action of ['ticket','receipt'])await command(action,{id:booking},b,404);
  await command('cancel',request,b,404);
  const receipt=(await command('receipt',{id:booking},a)).data;
  assert.ok(receipt.original.total===hold.data.booking.quote.total);
  assert.equal((await manage('ticket')).data.booking.state,'confirmed');
  assert.equal((await command('history',history,a)).data.length,1);
  assert.deepEqual((await command('history',history,b)).data,[]);
  await portalAs(fixture,actors.owner,c=>c.query("select bookey_ops.record_payment($1,$2,$3,'collection',1000,'cash','Private synthetic entry')",
   [id(2,1),booking,randomUUID()]));
  await command('cancel',{id:booking,operation:randomUUID()},a);
  const cancelled=(await command('receipt',{id:booking},a)).data;
  assert.equal(cancelled.original.total,receipt.original.total);
  assert.equal(cancelled.entries[0].amount,1000);assert.equal(cancelled.payment.refundDueMinor,1000);
  assert.ok(!JSON.stringify(cancelled).includes('Private synthetic'));
  const profile={revision:0,policy:0,name:'DEMO',phone,language:'ta',updates:true};
  await command('profile',{...profile,phoneVerified:true},a,400);
  assert.equal((await command('profile',profile,a)).data.phoneVerified,false);
 });
 await t.test('favourites and current visibility, revoked provider session fails closed',async()=>{
  const venue=id(2,2);
  for(let n=0;n<2;n++)assert.equal((await command('save',{venue},a)).data.length,1);
  assert.deepEqual((await command('favourites',{},b)).data,[]);
  await db.query("update public.businesses set status='suspended' where id=$1",[id(1,2)]);
  const hidden=(await command('favourites',{},a)).data[0];
  assert.ok(!hidden.name&&!hidden.resource&&!hidden.city);
  await command('save',{venue},a,404);
  for(let n=0;n<2;n++)assert.deepEqual((await command('remove',{venue},a)).data,[]);
  await db.query('delete from auth.sessions where user_id=(select id from auth.users where email=$1)',[second]);
  await command('history',history,b,401);
 });
 await t.test('local and all-session revocation survive still-valid Auth JWTs and provider failure',async()=>{
  auth.server.retainJwt=true;
  const registered=async(session,at,expected)=>{
   const r=await fetch(url+'/api/bookings',{method:'POST',headers:{origin:url,'Content-Type':'application/json',
    authorization:'Bearer '+session.cookie.split('=')[1],'Idempotency-Key':randomUUID()},
    body:JSON.stringify({action:'hold',phone:'+94700000001',resource:id(3,1),start:at,slots:2,durationMinutes:60})});
   assert.equal(r.status,expected);
   return r.json();
  };
  const held=await registered(a,monday,201);
  const result=await fetch(url+'/api/bookings',{method:'POST',headers:{origin:url,'Content-Type':'application/json',
   authorization:'Bearer '+held.manageToken,'Idempotency-Key':randomUUID()},
   body:JSON.stringify({action:'confirm',id:held.booking.id})});
  assert.equal(result.status,200);
  assert.equal((await command('history',history,a)).data[0].id,held.booking.id);
  const other=await command('login',{email,password});
  await command('logout',{},a);
  await registered(a,'2030-01-07T09:30:00Z',403);
  await command('history',history,a,403);
  await command('history',history,other);
  const extra=await command('login',{email,password});
  auth.server.failLogoutOnce=true;
  assert.ok((await command('logoutAll',{},other)).data.providerPending);
  for(const session of [other,extra]){
   await command('save',{venue:id(2,1)},session,403);
   await command('history',history,session,403);
  }
 });
 await t.test('recovery requires fresh provider code, invalidates old sessions and limits requests',async()=>{
  const unused='unused@example.invalid';
  await command('signup',{email:unused,password});
  const staleSignup=mail.get(unused);staleSignup.expires=0;
  await command('verify',{email:unused,code:staleSignup.code},{},401);
  const old=await command('login',{email,password});
  const next=randomUUID();
  const generic=await command('forgot',{email:'unknown@example.invalid'});
  assert.deepEqual((await command('forgot',{email})).data,generic.data);
  const stale=mail.get(email);stale.expires=0;
  await command('reset',{email,code:stale.code,password:next},{},401);
  await command('forgot',{email});
  const reset={email,code:mail.get(email).code,password:next};
  await command('reset',reset);await command('reset',reset,{},401);
  await command('history',history,old,403);
  await command('login',{email,password},{},401);
  await command('login',{email,password:next});
  for(const action of ['forgot','signup']){
   const data={email:'limited@example.invalid',...(action==='signup'?{password}:{})};
   for(let i=0;i<6;i++)await command(action,data);
   await command(action,data,{},429);
  }
 });
}));
