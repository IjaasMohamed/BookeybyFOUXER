import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {actors,id} from './policy-matrix.mjs';
import {withTestDatabase,migrateAndSeed} from './fixture.mjs';
import {hold,holdArgs,manage,installClock} from './booking-helpers.mjs';
import {portalAs} from './portal-helpers.mjs';

test('WO07A customer isolation on a populated upgrade',async t=>withTestDatabase(async f=>{
 const db=f.admin;
 await migrateAndSeed(db,{through:'20261213003300'});await installClock(db);
 const legacy=holdArgs(),first=await hold(db,legacy);await manage(db,first,legacy,'confirm');
 await migrateAndSeed(db,{seedDemo:false});
 await db.query('grant bookey_portal to '+f.login);
 const grants=await db.query(`select grantee,privilege_type from information_schema.table_privileges
  where table_schema='bookey_customer' and grantee in ('PUBLIC','anon','authenticated','bookey_portal','bookey_writer','bookey_gateway')`);
 assert.equal(grants.rowCount,0);
 const bypass=await db.query("select has_function_privilege('bookey_gateway','bookey_private.customer_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer,integer,jsonb,integer)','execute') as allowed");
 assert.equal(bypass.rows[0].allowed,false);
 const functions=await db.query(`select grantee,routine_name from information_schema.routine_privileges
  where routine_schema='bookey_customer' and grantee in ('PUBLIC','anon','authenticated','bookey_portal','bookey_writer','bookey_gateway')`);
 assert.deepEqual(functions.rows,[{grantee:'bookey_portal',routine_name:'request'}]);
 const a=randomUUID(),b=randomUUID();
 await db.query('insert into auth.users(id) values ($1),($2)',[a,b]);
 await db.query('update auth.users set email_confirmed_at=now()');
 await db.query('update public.staff_venues set is_manager=true where user_id=$1',[actors.foreignStaff]);
 async function identity(sub){
  const sid=randomUUID();
  await db.query("insert into auth.sessions(id,user_id,aal) values ($1,$2,'aal1')",[sid,sub]);
  return {session_id:sid,sub,aal:'aal1',exp:Math.floor(Date.now()/1000)+900};
 }
 const A=await identity(a),B=await identity(b);
 const rpc='select bookey_customer.request($1) as data';
 const call=(claims,action,params={})=>portalAs(f,claims.sub,async client=>{
  await client.query("select set_config('request.jwt.claims',$1,true)",[claims]);
  return (await client.query(rpc,[{action,...params}])).rows[0].data;
 });
 const denied={code:'BK403'};
 for(const [name,user] of Object.entries({guest:'guest',a,b,owner:actors.owner,foreignOwner:actors.foreignOwner,
  manager:actors.foreignStaff,staff:actors.staff,admin:actors.admin})){
  await t.test(name+' has no direct grant on customer relations or private functions',async()=>{
   for(const table of ['profiles','claims','sessions','favourites','original_quotes']){
    const sql='select * from bookey_customer.'+table;
    await f.as(user,c=>assert.rejects(c.query(sql),{code:'42501'}));
    await assert.rejects(portalAs(f,user==='guest'?null:user,c=>c.query(sql)),{code:'42501'});
   }
   await f.as(user,c=>assert.rejects(c.query(rpc,[{action:'enter'}]),{code:'42501'}));
   if(user==='guest')await assert.rejects(portalAs(f,null,c=>c.query(rpc,[{action:'enter'}])),denied);
   else if(user!==a&&user!==b){
    const staff=await identity(user);
    for(const action of ['enter','recover'])await assert.rejects(call(staff,action),denied);
   }
  });
 }
 assert.equal((await db.query("select count(*)::int n from pg_class where relnamespace='bookey_customer'::regnamespace and relkind='r' and relrowsecurity")).rows[0].n,5);
 await call(A,'enter');await call(B,'enter');
 const command={id:first.id,digest:legacy.token,operation:randomUUID()};
 const history={page:0,filter:'upcoming'};
 let winner,other;
 await t.test('exact capability, one winner, idempotent recovery and unchanged guest ticket',async()=>{
  const before=async()=>(await db.query('select * from bookey_private.reservations where id=$1',[first.id])).rows;
  const prior=await before();
  for(const digest of [null,'a'.repeat(64)])await assert.rejects(call(A,'claim',{...command,digest}),{code:'BK404'});
  const attempts=await Promise.allSettled([call(A,'claim',command),call(B,'claim',{...command,operation:randomUUID()})]);
  assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1);
  const i=attempts.findIndex(r=>r.status==='fulfilled');
  winner=[A,B][i];other=[B,A][i];
  assert.equal(attempts[1-i].reason.code,'BK403');
  assert.deepEqual(await call(winner,'claim',command),attempts[i].value);
  assert.equal((await db.query('select from bookey_customer.claims')).rowCount,1);
  assert.ok(JSON.stringify(await before())===JSON.stringify(prior));
  assert.equal((await db.query('select bookey_private.read_ticket($1,$2) t',[first.id,legacy.token])).rows[0].t.state,'confirmed');
  assert.deepEqual(await call(other,'history',history),[]);
  for(const action of ['ticket','cancel','moveOptions','moveQuote','move'])await assert.rejects(call(other,action,{id:first.id,operation:randomUUID()}),{code:'BK404'});
  await assert.rejects(db.query('delete from bookey_customer.claims'),denied);
 });
 const create=async(n,confirm=true)=>{
  const args=holdArgs({resource:id(3,2),start:new Date(Date.parse('2030-01-07T03:00Z')+3600000*n).toISOString()});
  const h=await hold(db,args);
  if(confirm)await manage(db,h,args,'confirm');
  return {id:h.id,digest:args.token,operation:randomUUID()};
 };
 await t.test('six-row window, two businesses, past, cancelled and expired holds',async()=>{
  const rows=[];
  for(let n=0;n<6;n++){
   const req=await create(n);rows.push(req);await call(winner,'claim',req);
  }
  const page=await call(winner,'history',history),next=await call(winner,'history',{...history,page:1});
  assert.equal(page.length,6);assert.equal(next.length,2);assert.equal(page[5].id,next[0].id);
  assert.deepEqual(await call(winner,'history',{...history,page:2}),[]);
  assert.equal(new Set([...page,...next].map(x=>x.id)).size,7);
  assert.equal((await db.query('select from bookey_customer.original_quotes')).rowCount,6);
  await assert.rejects(db.query('delete from bookey_customer.original_quotes'),denied);
  await call(winner,'cancel',rows[0]);
  assert.equal((await call(winner,'history',{...history,filter:'cancelled'})).length,1);
  const expired=await create(7,false);
  await db.query("update bookey_test_meta.clock set at='2030-01-10'");
  await assert.rejects(call(winner,'claim',expired),denied);
  assert.equal((await call(winner,'history',{...history,filter:'past'})).length,6);
 });
 await t.test('profile and claim serialized behind global logout cannot restore access',async()=>{
  const saved=await call(winner,'profile',{revision:0,policy:0,name:'Demo',phone:'+94700000000',updates:true,language:'si'});
  assert.equal(saved.phoneVerified,false);
  const second=await identity(winner.sub);await call(second,'enter');
  const lock=await f.connect();
  try{
   await lock.query('begin');
   await lock.query("set local role bookey_portal");
   await lock.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[winner.sub,winner]);
   await lock.query(rpc,[{action:'logoutAll'}]);
   const work=Promise.all([assert.rejects(call(second,'profile',{name:'Late',language:'ta',updates:false}),denied),
    assert.rejects(call(winner,'claim',command),denied)]);
   await new Promise(r=>setTimeout(r,100));await lock.query('commit');await work;
   assert.equal((await db.query('select display_name from bookey_customer.profiles where actor=$1',[winner.sub])).rows[0].display_name,'Demo');
   await assert.rejects(call(winner,'enter'),denied);
  }finally{await lock.end();}
 });
 await t.test('blocked and deleted identity cannot release ownership or lose financial history',async()=>{
  const fresh=await identity(winner.sub);await call(fresh,'enter');
  await db.query('update bookey_customer.profiles set enabled=false where actor=$1',[winner.sub]);
  await assert.rejects(call(fresh,'recover'),denied);
  await assert.rejects(call(fresh,'profile',{name:'Changed'}),denied);
  await db.query('delete from auth.users where id=$1',[winner.sub]);
  await assert.rejects(call(fresh,'history',history),denied);
  await assert.rejects(call(other,'claim',command),denied);
  assert.equal((await db.query('select from bookey_customer.claims')).rowCount,7);
  assert.ok((await db.query('select venue_minor from bookey_private.reservations where id=$1',[first.id])).rows[0].venue_minor>0);
 });
}));
