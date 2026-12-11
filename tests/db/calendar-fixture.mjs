import {randomUUID} from 'node:crypto';
import {actors,id} from './policy-matrix.mjs';
export async function calendarFixture(f){
 const venue=id(2,1),resource=id(3,1),empty=id(3,10),closed=id(3,20);
 await f.admin.query("update public.resources set name=case id when $1 then 'DEMO Court A' else 'DEMO Court B' end,is_listed=true where venue_id=$2",[resource,venue]);
 await f.admin.query("insert into public.resources(id,business_id,venue_id,name,kind,is_listed,is_demo) values($1,$2,$3,'DEMO Closed court','court',false,true)",[closed,id(1,1),venue]);
 await f.admin.query('delete from public.opening_hours where venue_id=$1',[venue]);
 for(const unit of [resource,empty])for(const [day,closes] of [[1,'22:00'],[2,'20:00']])
  await f.admin.query('insert into public.opening_hours(business_id,venue_id,resource_id,iso_weekday,opens_at,closes_at,is_demo) values($1,$2,$3,$4,$5,$6,true)',[id(1,1),venue,unit,day,'08:00',closes]);
 await f.admin.query('insert into public.staff_venues(business_id,venue_id,user_id,can_schedule,is_demo) values($1,$2,$3,false,true)',[id(1,1),venue,actors.staff]);
 const bookings={};
 async function insert(key,unit,start,end,state,amount,desk=null,payload=null){
  const bid=randomUUID();
  await f.admin.query(`insert into bookey_private.reservations(id,business_id,venue_id,resource_id,span,state,is_demo,
    venue_minor,fee_minor,notice_minutes,desk_status,expires_at,create_payload,phone_hash)
   values($1,$2,$3,$4,tstzrange($5,$6,'[)'),$7,true,$8,$9,0,$10,'2030-01-07T15:00Z',$11,$12)`,
   [bid,id(1,1),venue,unit,start+'+05:30',end+'+05:30',state,amount,amount===null?null:5000,desk,payload===null?null:JSON.stringify(payload),state==='confirmed'?'synthetic-unrecoverable-hash':null]);
  bookings[key]=bid;return bid;
 }
 await insert('partial',resource,'2030-01-07T10:00','2030-01-07T11:00','confirmed',100000,'checked_in');
 await insert('adjacent',resource,'2030-01-07T11:00','2030-01-07T12:00','walk_in',200000,null,['manual',actors.owner,'walk_in']);
 await insert('midnight',resource,'2030-01-07T23:00','2030-01-08T01:00','confirmed',300000);
 await insert('held',empty,'2030-01-07T09:00','2030-01-07T10:00','held',100000);
 await insert('blocked',empty,'2030-01-07T12:00','2030-01-07T13:00','closure',null,null,['manual',actors.owner,'closure']);
 await insert('cancelled',resource,'2030-01-08T09:00','2030-01-08T10:00','cancelled',150000);
 await insert('noShow',resource,'2030-01-08T12:00','2030-01-08T14:00','confirmed',400000,'no_show');
 await insert('closed',empty,'2030-01-08T08:00','2030-01-08T10:00','closure',null);
 await insert('expired',empty,'2030-01-07T15:00','2030-01-07T16:00','expired',100000);
 for(const [booking,kind,amount,at] of [[bookings.partial,'collection',10000,'2030-01-07T11:00'],
   [bookings.cancelled,'collection',20000,'2030-01-07T16:00'],[bookings.cancelled,'refund',20000,'2030-01-08T09:00']])
  await f.admin.query("insert into bookey_private.payment_entries(booking_id,actor,request_key,kind,amount_minor,method,reference,recorded_at) values($1,$2,$3,$4,$5,'cash','DEMO offline record',$6)",[booking,actors.owner,randomUUID(),kind,amount,at+'+05:30']);
 await f.admin.query("update bookey_test_meta.clock set at='2030-01-07T05:00Z'");
 return {venue,resource,empty,closed,bookings};
}
