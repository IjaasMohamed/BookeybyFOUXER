import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {portalAs} from './portal-helpers.mjs';
import {actors,id} from './policy-matrix.mjs';
import {migrateAndSeed,withTestDatabase} from './fixture.mjs';

test('WO06B-4 private SQL after enrollment on a populated upgrade',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin,{through:'20261212003100'});
 const venue=id(2,6),foreign=id(2,9),business=id(1,1);
 const now=Math.floor(Date.now()/1000);
 async function identity(sub,aal='aal1',factor=null){
  const sid=randomUUID();
  await f.admin.query('insert into auth.sessions(id,user_id,aal,factor_id) values($1,$2,$3,$4)',[sid,sub,aal,factor]);
  return {sub,session_id:sid,aal,exp:now+600};
 }
 const staff=await identity(actors.staff),root=await identity(actors.admin);
 const query=(c,sql,args=[])=>async db=>{
  await db.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify(c)]);
  return (await db.query('select '+sql+' as value',args)).rows[0]?.value;
 };
 const read=(c,sql,args)=>f.as(c.sub,query(c,sql,args));
 const portal=(c,sql,args)=>portalAs(f,c.sub,query(c,sql,args));
 const topic=(c,v=venue)=>read(c,'bookey_private.current_topic($1)',[v]);
 const previous=await topic(staff);
 assert.ok(previous);
 assert.deepEqual(await migrateAndSeed(f.admin,{seedDemo:false}),['20261213003200_authenticator.sql','20261213003300_assurance_recovery.sql','20261213003400_customer_accounts.sql','20261216003500_reviews_league.sql','20261216003600_analytics.sql','20261217003700_notifications.sql','20261217003800_refund_review.sql','20261217003900_resource_sport.sql','20261217004000_public_index.sql','20261217004100_privacy.sql','20261217004200_private_files.sql','20261217004300_reviewed_deletion.sql','20261217004400_discovery.sql','20261217004500_booking_extras.sql','20261219004600_invitation_start.sql']);
 assert.ok(previous===await topic(staff));
 const factor=async c=>{
  const fid=randomUUID();
  await f.admin.query("insert into auth.mfa_factors(id,user_id,status) values($1,$2,'verified')",[fid,c.sub]);
  return identity(c.sub,'aal2',fid);
 };
 const sibling=await identity(actors.owner),stable=await topic(sibling);
 await t.test('pending retains delivery and removal cannot resurrect a retired staff destination',async()=>{
  const fid=randomUUID();
  await f.admin.query("insert into auth.mfa_factors(id,user_id,status) values($1,$2,'unverified')",[fid,staff.sub]);
  assert.ok(stable&&await topic(staff)===previous);
  await f.admin.query("update auth.mfa_factors set status='verified' where id=$1",[fid]);
  const verified=await topic(await identity(staff.sub,'aal2',fid));
  assert.ok(verified&&verified!==previous&&await topic(sibling)===stable);
  await f.admin.query("delete from auth.mfa_factors where id=$1",[fid]);
  const fresh=await topic(staff);
  assert.ok(fresh&&fresh!==verified&&fresh!==previous&&await topic(sibling)===stable);
  for(const retired of [verified,previous])assert.equal(await read(staff,'bookey_private.can_receive($1)',[retired]),false);
 });
 const high=await factor(staff),verified=await factor(root);
 const scope="bookey_ops.media_scope($1,false,false)";
 await t.test('own occupancy, private objects and workspace require both membership and current AAL2',async()=>{
  const current=await topic(high);
  assert.ok(current&&current!==previous);
  assert.equal(await topic(staff),null);assert.equal(await topic(high,foreign),null);
  assert.equal(await read(high,'bookey_private.can_receive($1)',[previous]),false);
  assert.equal(await read(staff,'bookey_private.can_receive($1)',[current]),false);
  assert.equal(await read(high,'bookey_private.can_receive($1)',[current]),true);
  assert.deepEqual(await portal(staff,'bookey_ops.workspace()'),[]);
  assert.equal((await portal(high,'bookey_ops.workspace()')).length,1);
  await assert.rejects(portal(staff,scope,[venue]),{code:'BK403'});
  assert.ok(await portal(high,scope,[venue])===business);
  await assert.rejects(portal(high,scope,[foreign]),{code:'BK403'});
  assert.equal(await read(staff,'(select count(*)::int from public.business_members)'),0);
  await f.as(high.sub,db=>assert.rejects(db.query('select id from auth.mfa_factors'),{code:'42501'}));
 });
 await t.test('low assurance cannot read controls, write decisions or inspect or leave a read-only view',async()=>{
  const view="bookey_ops.open_view($1,'DEMO support',$2)",op=randomUUID();
  assert.equal(await portal(root,'bookey_ops.session_state()'),'challenge');
  await assert.rejects(portal(root,'bookey_ops.control_room($1)',[business]),{code:'BK403'});
  await assert.rejects(portal(root,view,[business,op]),{code:'BK403'});
  await portal(verified,view,[business,op]);
  assert.equal(await portal(root,'bookey_ops.view_scope()'),null);
  await assert.rejects(portal(root,"bookey_ops.business_view('2030-01-07')"),{code:'BK403'});
  await assert.rejects(portal(root,'bookey_ops.exit_view($1,$2)',[op,randomUUID()]),{code:'BK403'});
  assert.equal(await portal(verified,'bookey_ops.session_state()'),'view');
  await portal(verified,'bookey_ops.exit_view($1,$2)',[op,randomUUID()]);
  assert.equal(await portal(verified,'bookey_ops.session_state()'),'admin');
 });
 await t.test('expired, revoked and mismatched sessions lose private reads while guest discovery stays open',async()=>{
  for(const c of [{...staff,aal:'aal2'},{...high,exp:now-1},{...high,session_id:verified.session_id},{...high,aal:'aal1'}])
   assert.equal(await topic(c),null);
  await f.admin.query("update auth.sessions set not_after=now()-interval '1 minute' where id=$1",[high.session_id]);
  assert.equal(await topic(high),null);
  await f.admin.query('delete from auth.sessions where id=$1',[verified.session_id]);
  assert.equal(await portal(verified,'bookey_ops.session_state()'),'challenge');
  assert.ok(await f.as('guest',async db=>(await db.query("select * from public.bookey_search_units('','')")).rowCount>0));
 });
}));
