import {randomUUID,randomBytes} from 'node:crypto';
import {actors,id} from './policy-matrix.mjs';
import {hold,holdArgs,manage,digest,baseline} from './booking-helpers.mjs';
import {portalAs,result} from './portal-helpers.mjs';

export const venue=id(2,1),business=id(1,1),unit=id(3,1);
export const policy={cmd:'configure',revision:0,enabled:true,award:10,levels:[0,10,20,30,40],
 perks:['Bronze','Silver','Gold','Platinum','Diamond'].map((tier,i)=>({label:'DEMO '+tier+' badge',enabled:i===1})),
 reason:'Synthetic progress fixture'};
export const values={body:'DEMO Bright courts and helpful staff.',scores:[5,4,3,4,5]};
export const command=(fields)=>({operation:randomUUID(),revision:0,...fields});
export const rpc='select bookey_ops.community($1) as value';
export const call=(f,actor,d)=>portalAs(f,typeof actor==="string"?actor:actor.sub,async db=>{
 if(typeof actor==="object")await db.query("select set_config('request.jwt.claims',$1,true)",[actor]);
 return result(db,rpc,[d]);
});
export async function sandbox(db){
 await db.query('insert into bookey_community.sandbox values(true)');
 await db.query('update public.businesses set is_demo=false where id=$1',[business]);
 await db.query('insert into bookey_private.pay_at_venue_settings values($1,true,$2)',[business,'WO07B fictional test']);
}
export async function visit(f,{n=0,resource=unit,complete=true,owner=actors.owner,vid=venue,confirm=true}={}){
 const db=f.admin,token=randomBytes(32).toString('base64url');
 await db.query('update bookey_test_meta.clock set at=$1',[baseline]);
 const start=new Date(Date.parse('2030-01-07T02:30Z')+n*3600000).toISOString();
 const a=holdArgs({slots:1,start,resource,token:digest(token)});
 const b=await hold(db,a);
 if(confirm)await manage(db,b,a,'confirm');
 const desk=(action,key=randomUUID())=>portalAs(f,owner,c=>result(c,'select bookey_ops.desk($1,$2,$3,$4) as value',
  [vid,key,action,{booking:b.id,reason:'DEMO attendance'}]));
 await db.query('update bookey_test_meta.clock set at=$1',[start]);
 if(complete){await desk('check_in');await desk('complete');}
 return {booking:b.id,token,desk,claim:{action:'claim',id:b.id,digest:a.token,operation:randomUUID()}};
}
export async function entry(db,booking,amount,kind='refund'){
 await db.query('insert into bookey_private.payment_entries(booking_id,actor,request_key,kind,amount_minor,method,reference) values($1,$2,$3,$4,$5,\'cash\',\'Synthetic ledger\')',
  [booking,actors.owner,randomUUID(),kind,amount]);
}
