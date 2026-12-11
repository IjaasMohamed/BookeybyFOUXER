import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {withTestDatabase,migrateAndSeed} from './fixture.mjs';
import {actors,id} from './policy-matrix.mjs';
import {portalAs} from './portal-helpers.mjs';
import {installClock,holdArgs,resetBookings,monday} from './booking-helpers.mjs';
import {actorTransaction,waitForBlocked} from './owner-fixture.mjs';
const venue=id(2,1),resource=id(3,1),extra=id(14,1);
const selected=JSON.stringify([{id:extra,quantity:2}]);
const claim=(db,a)=>db.query('select bookey_private.create_hold($1,$2,$3,$4,$5,$6,$7,3,4,$8::jsonb,90) value',
 [a.key,a.token,a.phone,a.ip,null,resource,monday,selected]);
const item={id:extra,name:'DEMO retired equipment',description:'Synthetic retirement',unitMinor:1,basis:'player',maxQuantity:2,enabled:false};
test('WO05B configured catalog races obey the configuration gate in both orders',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);await f.admin.query('update public.resources set capacity=4 where id=$1',[resource]);
 for(const winner of ['claim','configuration'])await t.test(winner+' commits before the genuinely waiting opposite writer',async()=>{
  await resetBookings(f.admin);await f.admin.query("update public.venue_addons set name='DEMO original equipment',unit_minor=12550,basis='player',max_quantity=2,enabled=true where id=$1",[extra]);
  const config=await actorTransaction(f,actors.owner),booking=await f.connect(),a=holdArgs({slots:3});
  await booking.query('begin');await booking.query("set local lock_timeout='1500ms'");await booking.query("set local statement_timeout='5000ms'");
  const configure=()=>config.query("select bookey_ops.configure('addon',$1,null,$2) value",[venue,item]);
  try{
   if(winner==='claim'){
    const held=(await claim(booking,a)).rows[0].value;
    const pid=(await config.query('select pg_backend_pid() pid')).rows[0].pid;
    const waiting=configure().then(value=>({value}),error=>({error}));
    await waitForBlocked(f,pid);await booking.query('commit');
    const outcome=await waiting;assert.equal(outcome.error,undefined);await config.query('commit');
    const saved=(await f.admin.query('select addon_lines from bookey_private.reservations where id=$1',[held.id])).rows[0].addon_lines;
    assert.equal(saved[0].name,'DEMO original equipment');assert.equal(saved[0].totalMinor,'100400');
   }else{
    await configure();const pid=(await booking.query('select pg_backend_pid() pid')).rows[0].pid;
    const waiting=claim(booking,a).then(value=>({value}),error=>({error}));
    await waitForBlocked(f,pid);await config.query('commit');
    const outcome=await waiting;assert.equal(outcome.error?.code,'BK422');assert.equal(outcome.error?.message,'addon_unavailable');
    await booking.query('rollback');assert.equal((await f.admin.query('select id from bookey_private.reservations where create_key=$1',[a.key])).rowCount,0);
   }
  }finally{await config.query('rollback').catch(()=>{});await booking.query('rollback').catch(()=>{});await config.end();await booking.end();}
 });
 await t.test('a waiting move rejects a changed base quote without changing span or cash',async()=>{
  await resetBookings(f.admin);await f.admin.query('update public.venue_addons set enabled=true where id=$1',[extra]);
  const a=holdArgs({slots:3}),held=(await claim(f.admin,a)).rows[0].value;
  await f.admin.query("select bookey_private.manage_booking($1,$2,$3,'confirm',null,null,null)",[held.id,a.token,randomUUID()]);
  const target='2030-01-07T08:30:00Z';
  const quote=(await f.admin.query('select bookey_private.move_quote($1,$2,$3,$4) value',[held.id,a.token,resource,target])).rows[0].value;
  const before=(await f.admin.query('select span,venue_minor,fee_minor,addon_lines from bookey_private.reservations where id=$1',[held.id])).rows[0];
  const config=await actorTransaction(f),moving=await f.connect();
  try{
   await config.query("select bookey_ops.configure('price',$1,$2,$3)",[venue,resource,{hourly:60000,basis:'unit_hour',category:'base',start:'2029-01-01',end:'',from:'00:00',until:'24:00',holiday:''}]);
   await moving.query("set lock_timeout='1500ms'");await moving.query("set statement_timeout='5000ms'");
   const pid=(await moving.query('select pg_backend_pid() pid')).rows[0].pid;
   const pending=moving.query("select bookey_private.manage_booking($1,$2,$3,'move',$4,$5,null,$6)",[held.id,a.token,randomUUID(),resource,target,quote.revision])
    .then(value=>({value}),error=>({error}));
   await waitForBlocked(f,pid);await config.query('commit');
   const outcome=await pending;assert.equal(outcome.error?.code,'BK409');assert.equal(outcome.error?.message,'quote_changed');
   assert.deepEqual((await f.admin.query('select span,venue_minor,fee_minor,addon_lines from bookey_private.reservations where id=$1',[held.id])).rows[0],before);
   assert.equal((await f.admin.query('select id from bookey_private.payment_entries where booking_id=$1',[held.id])).rowCount,0);
  }finally{await config.query('rollback').catch(()=>{});await config.end();await moving.end();}
 });
}));

test('WO05B player/unit pricing splits rate boundaries before one final rounding',async()=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);await f.admin.query('update public.resources set capacity=4 where id=$1',[resource]);
 const configure=(kind,data)=>portalAs(f,actors.owner,db=>db.query('select bookey_ops.configure($1,$2,$3,$4)',[kind,venue,resource,data]));
 const price=data=>configure('price',{hourly:10001,basis:'unit_hour',category:'base',start:'2029-01-01',end:'',from:'00:00',until:'24:00',holiday:'',...data});
 await price({});
 await price({hourly:9000,basis:'player_hour',category:'off_peak',from:'09:15',until:'09:45'});
 const quote=async start=>(await f.admin.query('select bookey_private.quote_configured($1,$2,2,4,$3::jsonb) value',[resource,start,'[]'])).rows[0].value;
 assert.equal((await quote('2030-01-07T03:30:00Z')).baseMinor,'23001'); // 10001*30/60 + 9000*4*30/60
 await price({hourly:30000,basis:'player_hour',category:'peak',from:'09:30',until:'10:00'});
 assert.equal((await quote('2030-01-07T03:30:00Z')).baseMinor,'71500'); // 10001*15/60 + 9000*4*15/60 + 30000*4*30/60
 await price({hourly:60000,category:'holiday',from:'09:45',until:'10:00',holiday:'2030-01-07'});
 const holiday=await quote('2030-01-07T03:30:00Z');assert.equal(holiday.baseMinor,'56500');assert.equal(holiday.totalMinor,'61500');
 await configure('hours',{day:6,ranges:[{opens:'08:00',closes:'12:00'}]});
 await price({hourly:40000,category:'weekend',from:'09:00',until:'10:00'});
 assert.equal((await quote('2030-01-12T03:30:00Z')).baseMinor,'40000');
 await price({hourly:50000,category:'holiday',from:'09:30',until:'10:00',holiday:'2030-01-12'});
 assert.equal((await quote('2030-01-12T03:30:00Z')).baseMinor,'45000');
}));
