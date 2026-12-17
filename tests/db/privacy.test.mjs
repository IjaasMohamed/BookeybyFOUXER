import {randomUUID} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {actors} from './policy-matrix.mjs';
import {withTestDatabase,migrateAndSeed} from './fixture.mjs';
import {holdArgs,hold,installClock} from './booking-helpers.mjs';
import {portalAs,result} from './portal-helpers.mjs';

const denied={code:'BK403'},conflict={code:'BK409'};
test('WO09B isolated privacy controls',async t=>withTestDatabase(async f=>{
 const db=f.admin;
 await migrateAndSeed(db);await installClock(db);
 await db.query('grant bookey_portal to '+f.login);
 const [a,b,support,other,finance]=Array.from({length:5},()=>randomUUID());
 await db.query('insert into auth.users(id,email_confirmed_at) select unnest($1::uuid[]),now()',[[a,b,support,other,finance]]);
 await db.query("insert into bookey_ops.platform_roles values($1,'support',1),($2,'support',1),($3,'finance',1)",[support,other,finance]);
 async function login(sub){
  const session_id=randomUUID();
  await db.query("insert into auth.sessions(id,user_id,aal) values($1,$2,'aal1')",[session_id,sub]);
  const jwt={sub,session_id,exp:Math.floor(Date.now()/1000)+900,aal:'aal1'};
  const send=(d,fn='bookey_customer.request')=>portalAs(f,sub,async c=>{
   await c.query("select set_config('request.jwt.claims',$1,true)",[jwt]);
   return result(c,'select '+fn+'($1) as value',[d]);
  });
  await send({action:'enter'});
  return send;
 }
 const A=await login(a),B=await login(b);
 const desk=(d,actor=actors.admin)=>portalAs(f,actor,c=>result(c,'select bookey_ops.privacy($1) as value',[d]));
 async function publish(kind,version){
  for(const cmd of ['approved','published'])await desk({cmd,kind,version});
 }
 await t.test('private tables, gate, scoped roles and approval history',async()=>{
  assert.equal((await db.query("select from pg_class where relnamespace='bookey_privacy'::regnamespace and relkind='r' and not relrowsecurity")).rowCount,0);
  for(const role of ['guest',a,b,actors.admin,actors.owner,actors.staff,support,finance]){
   await f.as(role,c=>assert.rejects(c.query('select * from bookey_privacy.choices'),{code:'42501'}));
   if(role!==actors.admin&&role!=='guest')await assert.rejects(desk({cmd:'policies'},role),denied);
  }
  assert.deepEqual(await result(db,'select bookey_private.notices() as value'),{});
  await assert.rejects(publish('booking',1),denied);
  await db.query('insert into bookey_privacy.rehearsal values(true)');
  await assert.rejects(desk({cmd:'published',kind:'booking',version:1}),denied);
  await publish('booking',1);
  assert.equal((await desk({cmd:'policies'})).documents[0].history.length,2);
 });
 await t.test('independent choices, stale correction and material renewal',async()=>{
  await publish('privacy',1);
  const prefs={action:'preferences',updates:true,analytics:false,revision:1,policy:1};
  assert.equal((await A(prefs)).updates,true);
  assert.equal((await A({...prefs,revision:2,updates:false,analytics:true})).updates,false);
  await assert.rejects(A(prefs),conflict);
  await desk({cmd:'draft',kind:'privacy',body:'DEMO wording change',version:1,material:false});await publish('privacy',2);
  const session=()=>A({action:'session'});
  assert.equal((await session()).renew,false);assert.equal((await session()).analytics,true);
  await desk({cmd:'draft',kind:'privacy',body:'DEMO purpose change',version:2,material:true});await publish('privacy',3);
  assert.equal((await session()).renew,true);assert.equal((await session()).analytics,false);
  assert.equal((await B({action:'session'})).updates,false);
 });
 await t.test('confirmed tickets preserve each edition across publication and replay',async()=>{
  const x=holdArgs(),y=holdArgs({start:'2030-01-07T06:30Z'});
  const first=await hold(db,x),second=await hold(db,y);
  const confirm=(row,args,v)=>result(db,'select bookey_private.confirm_terms($1,$2,$3,$4) as value',[row.id,args.token,args.key,v]);
  await assert.rejects(confirm(first,x,null),conflict);
  assert.equal((await confirm(first,x,1)).termsVersion,1);
  await desk({cmd:'draft',kind:'booking',body:'DEMO replacement terms',version:1,material:true});await publish('booking',2);
  await assert.rejects(confirm(second,y,1),conflict);
  assert.equal((await confirm(second,y,2)).termsVersion,2);
  assert.equal((await confirm(first,x,1)).termsVersion,1);
  assert.equal((await result(db,'select bookey_private.agreed_ticket($1,$2) as value',[first.id,x.token])).termsVersion,1);
 });
}));
