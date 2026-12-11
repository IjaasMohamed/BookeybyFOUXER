import {randomUUID} from 'node:crypto';
import {id,actors} from './policy-matrix.mjs';
import {portalAs,result} from './portal-helpers.mjs';
export const ownerVenue=id(2,1),ownerResource=id(3,1),secondResource=id(3,10),scheduler=id(9,7);
export async function ownerFixture(f){
 await f.admin.query("update bookey_test_meta.clock set at='2030-01-07T02:00Z'");
 await f.admin.query("update public.venues set name='DEMO Owner venue',change_notice_minutes=0 where id=$1",[ownerVenue]);
 await f.admin.query("update public.resources set capacity=6,is_listed=true,name=case when id=$1 then 'DEMO Court A' else 'DEMO Court B' end where id=any($2::uuid[])",[ownerResource,[ownerResource,secondResource]]);
 await f.admin.query("update public.opening_hours set closes_at='22:00' where venue_id=$1",[ownerVenue]);
 await f.admin.query("insert into public.staff_venues(business_id,venue_id,user_id,can_schedule,is_demo) values($1,$2,$3,false,true)",[id(1,1),ownerVenue,actors.staff]);
 await f.admin.query("insert into auth.users(id,raw_app_meta_data) values($1,'{\"is_demo\":true}')",[scheduler]);
 await f.admin.query("insert into public.business_members(business_id,user_id,role,is_demo) values($1,$2,'staff',true)",[id(1,1),scheduler]);
 await f.admin.query("insert into public.staff_venues(business_id,venue_id,user_id,can_schedule,is_demo) values($1,$2,$3,true,true)",[id(1,1),ownerVenue,scheduler]);
}
export async function ownerCall(f,sql,args=[],actor=actors.owner){
 return portalAs(f,actor,async db=>{await db.query("set local lock_timeout='1500ms'");return result(db,sql,args);});
}
const quoteCache=new WeakMap();
export const createOwner=async(f,overrides={},actor=actors.owner)=>{
 const d={venue:ownerVenue,operation:randomUUID(),resource:ownerResource,start:'2030-01-07T04:30Z',slots:2,
  name:'DEMO guest',phone:'+94700000007',players:2,requests:'DEMO request',channel:'phone',...overrides};
 let cached=quoteCache.get(f);if(!cached){cached=new Map();quoteCache.set(f,cached);}
 const identity=actor+":"+d.operation;
 const revision=d.quoteRevision??cached.get(identity)??(await ownerCall(f,'select bookey_ops.owner_quote($1,$2,$3,$4,$5) value',[d.venue,d.resource,d.start,d.slots,d.players],actor)).revision;
 cached.set(identity,revision);
 return ownerCall(f,'select bookey_ops.owner_booking($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) value',
  [d.venue,d.operation,d.resource,d.start,d.slots,d.name,d.phone,d.players,d.requests,d.channel,revision],actor);
};
export const previewClose=(f,start=null,actor=actors.owner)=>ownerCall(f,'select bookey_ops.closure_preview($1,$2) value',[ownerVenue,start],actor);
export const applyClose=(f,preview,operation=randomUUID(),actor=actors.owner)=>ownerCall(f,'select bookey_ops.close_today($1,$2,$3,$4,$5) value',[ownerVenue,operation,preview.start,preview.revision,'DEMO closure'],actor);
export const reopen=(f,closure,operation=randomUUID(),actor=actors.owner)=>ownerCall(f,'select bookey_ops.reopen_closure($1,$2,$3) value',[ownerVenue,operation,closure],actor);
export async function actorTransaction(f,actor=actors.owner){
 const db=await f.connect();await db.query('begin');await db.query("set local lock_timeout='1500ms'");await db.query("set local statement_timeout='5000ms'");
 await db.query('set local role bookey_portal');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor]);return db;
}
export async function waitForBlocked(f,pid){
 for(let i=0;i<40;i++){const r=await f.admin.query("select wait_event_type from pg_stat_activity where pid=$1",[pid]);
  if(r.rows[0]?.wait_event_type==='Lock')return;await new Promise(resolve=>setTimeout(resolve,20));}
 throw Error('Expected concurrent writer to wait on a database lock');
}
