import test from 'node:test';
import assert from 'node:assert/strict';
import {withTestDatabase,migrateAndSeed} from './fixture.mjs';
import {installClock} from './booking-helpers.mjs';
import {business,venue,unit,visit} from './community-helpers.mjs';

export async function publish(db){
 await db.query('update public.businesses set is_demo=false where id=$1',[business]);
 await db.query('update public.venues set is_demo=false where id=$1',[venue]);
 await db.query("update public.resources set is_demo=false,sport_id='futsal' where id=$1",[unit]);
}
test('Index is gateway-only, excludes demonstration records and withdraws without changing bookings',()=>withTestDatabase(async f=>{
 const db=f.admin;
 await migrateAndSeed(db);await installClock(db);
 await db.query('grant bookey_gateway,bookey_portal to '+f.login);
 const list=async()=> (await db.query('select bookey_private.index_units(null) ids')).rows[0].ids;
 for(const role of ['bookey_gateway','anon','authenticated','bookey_portal']){
  assert.equal((await db.query("select has_function_privilege($1,'bookey_private.index_units(uuid)','execute') ok",[role])).rows[0].ok,role==='bookey_gateway');
 }
 const {booking}=await visit(f,{complete:false});
 assert.deepEqual(await list(),[]);
 await publish(db);
 assert.deepEqual(await list(),[unit]);
 await db.query('update public.venues set is_published=false where id=$1',[venue]);
 assert.deepEqual(await list(),[]);
 assert.equal((await db.query('select count(*)::int n from bookey_private.reservations where id=$1',[booking])).rows[0].n,1);
}));
