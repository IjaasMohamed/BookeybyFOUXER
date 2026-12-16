import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {customerFixture} from './customer-fixture.mjs';
import {venue,unit,sandbox,visit,values,command,policy} from '../db/community-helpers.mjs';
import {id} from '../db/policy-matrix.mjs';

test('WO07B production HTTP with PostgreSQL, MockAuth and MockCustomerMail',async t=>customerFixture(async({url,auth,db,fixture,mail})=>{
 await sandbox(db);
 const first=await visit(fixture);
 const send=async(area,body,session={},expected=200,headers={})=>{
  const r=await fetch(url+'/api/'+area,{method:'POST',headers:{'content-type':'application/json',origin:url,
   ...(session.cookie?{cookie:session.cookie}:{}),...(session.scope?{'x-account-scope':session.scope}:{}),...headers},body:JSON.stringify(body)});
  assert.equal(r.status,expected,(body.request?.cmd??body.action)+' returned '+r.status);
  assert.match(r.headers.get('cache-control'),/no-store/);
  const data=await r.json();
  assert.ok(!/manageToken|access_token|@example|manage_hash|refresh_token/.test(JSON.stringify(data)));
  return {cookie:r.headers.get('set-cookie')?.split(';')[0],scope:data.scope,data};
 };
 const player=async email=>{
  await send('customer',{action:'signup',email,password:randomUUID()});
  return send('customer',{action:'verify',email,code:mail.get(email).code});
 };
 const login=email=>send('portal',{action:'login',email,password:auth.password});
 const A=await player('player@example.invalid'),B=await player('another@example.invalid');
 const admin=await login(auth.email),owner=await login('tenant@example.invalid'),foreign=await login('foreign@example.invalid');
 const request=async(session,data,status=200)=>(await send(session.scope?'customer':'portal',{action:'community',request:data},session,status)).data;
 await request(admin,command(policy));
 const mine={cmd:'mine',page:0},queue={cmd:'moderation',page:0};
 const submit=command({cmd:'review',booking:first.booking,...values});
 await t.test('capability alone, arbitrary account, overlong text, forged scores, tier and points denied',async()=>{
  await request(A,submit,403);
  await send('customer',{action:'claim',id:first.booking,operation:randomUUID()},A,200,{authorization:'Bearer '+first.token});
  await request(B,submit,403);await request(A,queue,400);await request(owner,queue,403);
  for(const extra of [{actor:randomUUID()},{points:40},{tier:'Gold'},{aggregate:5},{scores:[0,2,3,4,5]},
    {scores:[4.2,3,3,3,3]},{body:'x'.repeat(601)},{body:'phone +94 70 000 0000'},{body:'test@example.invalid'}])
   await request(A,{...submit,...extra},400);
  assert.equal((await request(A,mine))[0].status,'unreviewed');
  assert.equal((await request(A,{cmd:'league'})).points,10);
  assert.equal((await request(B,{cmd:'league'})).points,0);
 });
 let row;
 await t.test('lost response replay, concurrent duplicate, stale revision and moderation',async()=>{
  const lost={...submit,body:'DEMO <b>Good visit</b>'};
  await Promise.all([request(A,lost),request(A,lost)]);await request(A,lost);
  await request(A,command({...submit,operation:randomUUID()}),409);
  assert.equal((await request(A,mine))[0].status,'pending');
  [row]=await request(admin,queue);
  const decision=command({cmd:'moderate',review:row.review,revision:1,status:'approved',reason:'Private moderation record'});
  await request(admin,decision);await request(admin,decision);
  await request(admin,{...decision,operation:randomUUID()},409);
  assert.equal((await db.query('select from bookey_community.versions')).rowCount,2);
 });
 await t.test('venue and tenant tampering, reply replay, no internal data in public markup',async()=>{
  const reply=command({cmd:'reply',venue,revision:2,review:row.review,body:'DEMO Thank you'});
  await request(foreign,reply,403);await request(owner,{...reply,venue:id(2,3)},403);
  await request(owner,reply);await request(owner,reply);
  await request(foreign,{cmd:'customers',page:0,venue},403);
  await request(owner,{cmd:'customers',page:0,venue,business:id(1,2)},400);
  const page=await (await fetch(url+'/venue/'+unit)).text();
  assert.ok(page.includes('DEMO Thank you')&&page.includes('Verified player')&&!page.includes('<b>Good visit</b>'));
  for(const privateValue of [first.booking,first.token,row.review,'Private moderation record','@example.invalid','Synthetic ledger'])assert.ok(!page.includes(privateValue));
  await request(A,command({cmd:'withdraw',booking:first.booking,revision:3}));
  assert.ok(!(await (await fetch(url+'/venue/'+unit)).text()).includes('DEMO Thank you'));
 });
}));
