import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {id,actors} from '../db/policy-matrix.mjs';
import {ownerFixture,ownerCall,ownerVenue as vid,ownerResource as rid} from '../db/owner-fixture.mjs';
import {sandbox} from '../db/community-helpers.mjs';
import {syntheticPng} from './image-fixture.mjs';
export const search='/search?sport=futsal&day=2030-01-07&at=10%3A00&minutes=60&players=4&teams=2';
export async function seed({fixture,db,auth}){
 await ownerFixture(fixture);await sandbox(db);
 await db.query("update bookey_test_meta.clock set at='2030-01-01T00:00Z'");
 await db.query("update public.venues set is_demo=false where id=$1",[vid]);
 await db.query("update public.resources set is_demo=false where venue_id=$1",[vid]);
 await db.query("update public.resources set capacity=6,sport_id='futsal' where venue_id=any($1::uuid[])",[[vid,id(2,3),id(2,4),id(2,6)]]);
 const config=(cmd,fields)=>ownerCall(fixture,'select bookey_ops.configure($1,$2,$3,$4) value',[cmd,vid,rid,fields]);
 await config('profile',{description:'DEMO indoor courts',address:'DEMO street',area:'DEMO park',latitude:'6.927079',longitude:'79.861244',facilities:['Parking'],cancellationDisclosure:'DEMO deadline shown at checkout'});
 await config('addon',{name:'DEMO rackets',description:'Synthetic equipment',unitMinor:12550,basis:'player',maxQuantity:2,enabled:true});
 for(const n of [1,2]){
  const uuid=randomUUID();
  await db.query("insert into bookey_private.gallery_assets(id,business_id,venue_id,mime,alt,position,enabled,created_by) values($1,$2,$3,'image/png',$4,$5,true,$6)",[uuid,id(1,1),vid,'DEMO hall '+n,n,actors.owner]);
  const {path}=(await db.query('select bookey_private.gallery_file($1,false) x',[uuid])).rows[0].x;
  const upload=await fetch(auth.bindings.NEXT_PUBLIC_SUPABASE_URL+'/storage/v1/object/bookey-venue-media/'+path,{method:'POST',headers:{apikey:auth.bindings.SUPABASE_SECRET_KEY,'Content-Type':'image/png'},body:syntheticPng(112,70)});
  assert.equal(upload.status,200);
 }
}
