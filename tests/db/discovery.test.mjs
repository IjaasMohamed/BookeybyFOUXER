import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { migrateAndSeed, withTestDatabase } from './fixture.mjs';
import { actors, id } from './policy-matrix.mjs';
import { hold, holdArgs, installClock, manage } from './booking-helpers.mjs';
import { portalAs } from './portal-helpers.mjs';

const catalogue = JSON.parse(await readFile(new URL('../../src/data/sports.json',import.meta.url)));
const demo = JSON.parse(await readFile(new URL('../../src/data/venues.json',import.meta.url)));
const search = async (db,city='',sport='') =>
  (await db.query('select * from public.bookey_search_units($1,$2)',[city,sport])).rows;
const resource = {name:'Console lounge',kind:'console',capacity:1,listed:true,sportId:'snooker'};

test('empty installation has only reference sports and a guest-readable empty projection',()=>withTestDatabase(async f=>{
  await migrateAndSeed(f.admin,{seedDemo:false});
  assert.deepEqual(await f.as('guest',db=>search(db)),[]);
  for (const who of Object.values(actors)) {
    const rows=await f.as(who,db=>db.query('select id,label from bookey_catalog.sports'));
    assert.deepEqual(Object.fromEntries(rows.rows.map(row=>[row.id,row.label])),catalogue);
    for(const command of ['insert','update','delete']){
      const privileges=await f.as(who,db=>db.query("select has_table_privilege(current_user,'bookey_catalog.sports',$1) as allowed",[command]));
      assert.equal(privileges.rows[0].allowed,false);
    }
  }
  assert.equal((await f.admin.query("select relrowsecurity from pg_class where oid='bookey_catalog.sports'::regclass")).rows[0].relrowsecurity,true);
}));

test('forward upgrade preserves booked inventory, holds, prices, expiry and unspecified sports',()=>withTestDatabase(async f=>{
  assert.equal((await migrateAndSeed(f.admin,{through:'20261208001400'})).length,12);
  await installClock(f.admin);
  const a=holdArgs(), h=await hold(f.admin,a);
  const b=holdArgs({start:'2030-01-07T07:00:00Z'}), confirmed=await hold(f.admin,b);
  await manage(f.admin,confirmed,b,'confirm');
  const snapshot=async()=>Promise.all([
    "select to_jsonb(r)-'sport_id' as data from public.resources r order by id",
    "select to_jsonb(p)-'basis' as data from public.price_rules p order by id",
    "select to_jsonb(r)-'created_at'-'completed_at'-'completed_by'-'slot_minutes_snapshot'-'buffer_minutes_snapshot'-'party_size'-'addon_lines'-'price_components'-'policy_snapshot' as data from bookey_private.reservations r order by id",
    "select conname,pg_get_constraintdef(oid) from pg_constraint where conrelid='bookey_private.reservations'::regclass and conname not in ('completion_record','reservations_desk_status_check','reservations_completed_by_fkey','reservations_slot_minutes_snapshot_check','reservations_buffer_minutes_snapshot_check','reservations_party_size_check','reservations_addon_lines_check','reservations_price_components_check') order by conname",
  ].map(async sql=>(await f.admin.query(sql)).rows));
  const before=await snapshot();
  assert.deepEqual(await migrateAndSeed(f.admin,{seedDemo:false}),['20261208001500_sport_discovery.sql','20261208001600_guest_verification.sql','20261211001700_ticket_payments.sql','20261211001800_pay_at_venue_mode.sql','20261211001900_calendar_views.sql','20261211002000_owner_operations.sql','20261211002100_configuration.sql','20261211002200_configured_bookings.sql','20261211002300_configuration_workspace.sql','20261211002400_venue_service_fee.sql','20261211002500_subscription_invoices.sql','20261212002600_subscription_settlement.sql','20261212002700_business_access.sql','20261212002800_access_recovery.sql','20261212002900_platform_access.sql','20261212003000_view_scope.sql','20261212003100_platform_controls.sql','20261213003200_authenticator.sql','20261213003300_assurance_recovery.sql','20261213003400_customer_accounts.sql','20261216003500_reviews_league.sql','20261216003600_analytics.sql','20261217003700_notifications.sql','20261217003800_refund_review.sql','20261217003900_resource_sport.sql','20261217004000_public_index.sql','20261217004100_privacy.sql','20261217004200_private_files.sql','20261217004300_reviewed_deletion.sql','20261217004400_discovery.sql','20261217004500_booking_extras.sql','20261219004600_invitation_start.sql']);
  assert.deepEqual(await snapshot(),before);
  assert.equal((await f.admin.query('select from bookey_customer.original_quotes')).rowCount,0);
  const added=await f.admin.query("select conname from pg_constraint where conrelid='bookey_private.reservations'::regclass and conname in ('completion_record','reservations_completed_by_fkey') order by conname");
  assert.deepEqual(added.rows.map(r=>r.conname),['completion_record','reservations_completed_by_fkey']);
  assert.equal((await manage(f.admin,h,a,'confirm')).state,'confirmed');
  const rows=await f.as('guest',db=>search(db));
  assert.equal(rows.length,5);
  for(const item of rows){
    const profile=await f.as('guest',async db=>(await db.query('select public.bookey_resource_profile($1) p',[item.resource_id])).rows[0].p);
    assert.deepEqual([profile.sportId,profile.sportLabel],[item.sport_id,item.sport_label]);
    const fixture=demo.find(v=>v.name===item.venue);
    assert.deepEqual(item,{resource_id:item.resource_id,city:fixture.city,unit:fixture.resource,venue:fixture.name,
      sport_id:fixture.sport_id,sport_label:catalogue[fixture.sport_id]??null,is_demo:true});
  }
  assert.deepEqual(await f.as('guest',db=>search(db,'','ps5-gaming')),[]);
  assert.deepEqual(await migrateAndSeed(f.admin,{seedDemo:false}),[]);
}));

test('only the owning business assigns a sport; every read uses current public visibility',()=>withTestDatabase(async f=>{
  await migrateAndSeed(f.admin);
  const tenant=id(1,2), venue=id(2,2), unit=id(3,2);
  const save=(actor,data=resource,bid=tenant,vid=venue,rid=unit)=>portalAs(f,actor,db=>
    db.query("select bookey_ops.setup('resource',$1,$2,$3,$4)",[bid,vid,rid,data]));
  const guest=(city='',sport='')=>f.as('guest',db=>search(db,city,sport));
  await save(actors.foreignOwner);
  await save(actors.owner,{...resource,name:'South court',kind:'court',sportId:'8-ball'},id(1,1),id(2,1),id(3,1));
  for(const actor of [actors.owner,actors.foreignStaff,actors.staff,actors.customer]){
    await assert.rejects(save(actor),{code:'BK403'});
  }
  await assert.rejects(save(actors.owner,resource,id(1,1),id(2,1),unit),{code:'P0002'});
  await f.as('guest',db=>assert.rejects(db.query("select bookey_ops.setup('resource',$1,$2,$3,$4)",[tenant,venue,unit,resource]),{code:'42501'}));
  for(const actor of ['guest',actors.foreignStaff,actors.owner]){
    await f.as(actor,db=>assert.rejects(db.query('update public.resources set sport_id=$1 where id=$2',['futsal',unit]),{code:'42501'}));
  }
  const actual=await guest(' kAnDy ','snooker');
  assert.deepEqual(actual,[{resource_id:unit,unit:'Console lounge',venue:'Hillline Arcade',city:'Kandy',sport_id:'snooker',sport_label:'Snooker',is_demo:true}]);
  assert.deepEqual(await guest('Kandy'),actual);
  assert.deepEqual(await guest('','snooker'),actual);
  assert.deepEqual(await guest('Colombo','snooker'),[]);
  assert.deepEqual(await guest('%','snooker'),[]);
  await assert.rejects(save(actors.foreignOwner,{...resource,name:'Invalid save',sportId:'missing'}),{code:'23503'});
  assert.deepEqual(await guest('Kandy'),actual);
  const {sportId,...legacy}=resource;
  assert.equal(sportId,'snooker');
  await save(actors.foreignOwner,legacy);
  assert.deepEqual(await guest('Kandy'),actual);
  await save(actors.foreignOwner,{...resource,listed:false});
  assert.deepEqual(await guest('Kandy'),[]);
  assert.deepEqual(await f.as(actors.foreignOwner,db=>search(db,'Kandy')),[]);
  await save(actors.foreignOwner);
  for(const [hide,restore,target] of [
    ['update public.venues set is_published=false where id=$1','update public.venues set is_published=true where id=$1',venue],
    ["update public.businesses set status='suspended' where id=$1","update public.businesses set status='active' where id=$1",tenant],
    ["update public.businesses set approval='pending' where id=$1","update public.businesses set approval='approved' where id=$1",tenant],
  ]){
    await f.admin.query(hide,[target]);assert.deepEqual(await guest('Kandy'),[]);
    await f.admin.query(restore,[target]);assert.deepEqual(await guest('Kandy'),actual);
  }
  await save(actors.foreignOwner,{...resource,sportId:''});
  assert.deepEqual(await guest('Kandy','snooker'),[]);
  assert.equal((await guest('Kandy'))[0].sport_id,null);
}));

