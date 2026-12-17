import {refundFixture} from '../db/refund-review.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {customerFixture} from './customer-fixture.mjs';
import {venue,unit,business} from '../db/community-helpers.mjs';
import {id} from '../db/policy-matrix.mjs';

test('WO08B production HTTP with PostgreSQL, MockAuth and MockCustomerMail',async t=>customerFixture(async({url,auth,db,fixture,mail})=>{

 const first=await refundFixture(fixture);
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
 const request=async(session,data,status=200)=>(await send(session.scope?'customer':'portal',{action:'messages',request:data},session,status)).data;
 const all={cmd:'inbox',page:0,filter:'all'},mine={...all,venue};
 const booking=first.booking;
 await send('customer',{action:'claim',id:booking,operation:randomUUID()},A,200,{authorization:'Bearer '+first.token});
 await t.test('no-store, strict pagination, per-recipient read state and scoped booking detail',async()=>{
  await request(A,{...all,page:-1},400);await request(A,{...all,limit:1000},400);
  const own=await request(A,all);assert.equal(own.unread,1);
  assert.equal(own.items[0].channels.sms,'disabled');
  assert.ok(!JSON.stringify(own).includes(first.token));
  const read={cmd:'read',id:own.items[0].id};
  await request(B,read,403);await request(A,read);await request(A,read);
  assert.equal((await request(owner,mine)).unread,1);
  await request(foreign,{...all,business},403);
  assert.equal((await request(owner,{...all,business})).items.length,0);
  await request(foreign,mine,403);await request(A,mine,400);
  await send('customer',{action:'ticket',id:booking},B,404);
  await send('portal',{action:'bookingDetail',booking,venue},foreign,403);
  await request(owner,{cmd:'readAll',venue});assert.equal((await request(owner,mine)).unread,0);
  await request(owner,{cmd:'health'},400);assert.equal((await request(admin,{cmd:'health'})).health,'unknown');
 });
 await t.test('offline refund prompts use current ledger only for claimant and owner, independent of booking history',async()=>{
  const restricted=await login('staff@example.invalid');
  await db.query('insert into public.staff_venues(business_id,venue_id,user_id,can_schedule) values($1,$2,$3,false)',[business,venue,id(9,3)]);
  const record=async(amount,kind='refund',operation=randomUUID())=>
   (await send('portal',{action:'recordPayment',venue,booking,operation,kind,amount,method:'cash',reference:'DEMO desk'},owner)).data;
  const reviews=async amount=>{
   for(const [who,d] of [[A,all],[owner,mine],[B,all],[restricted,mine]]){
    const rows=(await request(who,d)).items;
    const expected=amount&&(who===A||who===owner);
    assert.deepEqual(rows.filter(r=>r.kind==='Refund review pending').map(r=>r.refundDueMinor),expected?[amount]:[]);
    if(!expected)assert.ok(!JSON.stringify(rows).includes('refundDueMinor'));
   }
  };
  await record('4550.00','collection');await reviews(0);
  await first.move();await first.move();await reviews(225000);
  await request(A,{...all,refundDueMinor:1},400);
  await record('2250.00');await reviews(0);
  await first.cancel();await first.cancel();await reviews(230000);
  const key=randomUUID();
  await record('1000.00','refund',key);await record('1000.00','refund',key);await reviews(130000);
  await record('1300.00');await reviews(0);
  for(const [who,d] of [[A,all],[owner,mine],[restricted,mine]]){
   const kinds=(await request(who,d)).items.map(i=>i.kind);
   assert.ok(kinds.includes('Booking moved')&&kinds.includes('Booking cancelled'));
  }
 });
 await t.test('separate customer and business requests for the same booking',async()=>{
  const create={cmd:'request',booking,body:'DEMO private request'},list={cmd:'requests',booking};
  await request(A,create);await request(B,list,403);await request(foreign,create,403);
  await request(owner,{...create,body:'DEMO business question'});
  const [row]=await request(A,list);
  assert.equal(row.subject,create.body);assert.equal((await request(owner,list)).length,1);
  await request(owner,{cmd:'comment',booking,id:row.id,body:'DEMO tamper'},403);
  await request(A,{cmd:'comment',booking,id:row.id,body:'DEMO follow-up'});
  await request(A,{cmd:'comment',booking,id:row.id,body:'DEMO note',kind:'note'},400);
  await request(A,{...create,body:'x'.repeat(501)},400);
  assert.deepEqual((await request(A,list))[0].messages.map(m=>m.kind),['requester']);
 });
 await t.test('allowlisted image and generated link, current visibility on warmed home and destination',async()=>{
  const read=async path=>{
   const response=await fetch(url+'/api/editorial'+path);
   assert.match(response.headers.get('cache-control'),/no-store/);return response.json();
  };
  const base={venue,surface:'home'},draft={...base,cmd:'draft',body:'DEMO evening games',revision:0,
    image:'/images/floodlight-five.webp',alt:'Synthetic pitch'};
  for(const patch of [{image:'//bad.invalid'},{link:'https://bad.invalid'},{alt:''},{alt:'<script>'},{body:'javascript:alert(1)'},{body:'<a href="//bad.invalid">Click</a>'}])
   await request(admin,{...draft,...patch},400);
  await request(owner,draft,400);
  await db.query('insert into bookey_mail.rehearsal values(true)');
  for(const [surface,path] of [['home',''],['destination','?resource='+unit]]){
   await request(admin,{...draft,surface});await request(admin,{...draft,surface},409);
   assert.equal(await read(path),null);
   await request(admin,{cmd:'publish',venue,surface,revision:1});
   const row=await read(path);assert.equal(row.link,'/venue/'+unit);assert.equal(row.body,draft.body);
   assert.equal(row.actor,undefined);
  }
  const control=(decision,revision)=>send('portal',{action:'controlChange',kind:'listing',decision,revision,
   business,target:venue,operation:randomUUID(),reason:'DEMO visibility'},admin);
  await control('hold',0);
  for(const path of ['','?resource='+unit])assert.equal(await read(path),null);
  await control('release',1);assert.ok(await read(''));
  await request(admin,{cmd:'archive',...base,revision:2});assert.equal(await read(''),null);
 });
 await t.test('announcement scope and expiry, client flags cannot enable access',async()=>{
  await db.query("update bookey_test_meta.clock set at='2030-01-07T02:30Z'");
  const draft={action:'controlChange',business,target:business,operation:randomUUID(),reason:'DEMO',
   kind:'notice',decision:'draft',revision:0,body:'DEMO short update',starts:'2030-01-07T02:00:00Z',ends:'2030-01-07T03:00:00Z'};
  await send('portal',{...draft,calendarLink:true},admin,400);
  await send('portal',draft,admin);
  await send('portal',{...draft,body:undefined,starts:undefined,ends:undefined,decision:'publish',revision:1,operation:randomUUID()},admin);
  const list={...mine,filter:'announcement'};
  assert.equal((await request(owner,list)).items[0].notice,draft.body);
  assert.equal((await request(foreign,{...list,venue:id(2,2)})).items.length,0);
  assert.equal((await db.query("select from bookey_mail.jobs j join bookey_mail.events e on j.event=e.seq where e.notice is not null and j.channel<>'inbox'")).rowCount,0);
  await db.query("update bookey_test_meta.clock set at='2030-01-07T03:00Z'");
  assert.equal((await request(owner,list)).items.length,0);
  assert.equal((await send('portal',{action:'businessUpdates',business},owner)).data.notice,null);
 });
}));
