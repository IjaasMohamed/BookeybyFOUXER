import {randomBytes,randomUUID} from 'node:crypto';
import {baseline,digest,holdArgs,hold,manage} from './booking-helpers.mjs';
import {portalAs,result} from './portal-helpers.mjs';
import {actors} from './policy-matrix.mjs';
import {venue,unit} from './community-helpers.mjs';

// Same two-slot move as ticket-payments. All state transitions use the booking and ledger contracts.
export async function refundFixture(f){
 const db=f.admin;
 await db.query('update bookey_test_meta.clock set at=$1',[baseline]);
 const token=randomBytes(32).toString('base64url'),args=holdArgs({token:digest(token),start:'2030-01-07T06:00Z'});
 const row=await hold(db,args);
 await manage(db,row,args,'confirm');
 const booking=row.id,moveKey=randomUUID(),cancelKey=randomUUID();
 const pay=(amount,kind='refund',key=randomUUID())=>portalAs(f,actors.owner,c=>
  result(c,'select bookey_ops.record_payment($1,$2,$3,$4,$5,$6,$7) as value',[venue,booking,key,kind,amount,'cash','DEMO return']));
 const move=async()=>{
  await db.query('update public.price_rules set hourly_minor=225000 where resource_id=$1 and is_published',[unit]);
  return manage(db,row,args,'move',moveKey,{resource:unit,start:'2030-01-07T07:00Z',slots:1});
 };
 return {booking,token,pay,move,cancel:()=>manage(db,row,args,'cancel',cancelKey),
  claim:{action:'claim',id:booking,digest:args.token,operation:randomUUID()}};
}
