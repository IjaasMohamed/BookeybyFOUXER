import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { migrateAndSeed, withTestDatabase } from './fixture.mjs';
import { id, actors } from './policy-matrix.mjs';
import {ownerCall} from './owner-fixture.mjs';
import { holdArgs, hold, manage, installClock, monday } from './booking-helpers.mjs';

test('booking tenant policies and occupancy', async t => withTestDatabase(async ({admin,as,login,connect,apiConfig}) => {
  // Mock the optional Supabase transport contract; exercise the actual Postgres RLS and trigger.
  await admin.query(`create schema realtime;
    create table realtime.messages(extension text,topic text,event text,payload jsonb,private boolean);
    alter table realtime.messages enable row level security;
    grant usage on schema realtime to anon, authenticated;
    grant select,insert on realtime.messages to anon,authenticated;
    create policy mock_other_channels on realtime.messages for all using(true) with check(true);
    create function realtime.topic() returns text language sql stable as $$ select current_setting('mock.topic',true) $$;
    create function realtime.send(jsonb,text,text,boolean) returns void language sql as $$
      insert into realtime.messages values('broadcast',$3,$2,$1,$4) $$`);
  await migrateAndSeed(admin); await installClock(admin);
  await admin.query('insert into public.staff_venues(business_id,venue_id,user_id,can_schedule,is_demo) values($1,$2,$3,true,true)',[id(1,1),id(2,1),actors.staff]);
  const own=holdArgs({customer:actors.customer}), other=holdArgs({resource:id(3,2),customer:actors.foreignStaff});
  const one=await hold(admin,own), two=await hold(admin,other);
  const expected={guest:null,customer:[one.id],staff:[one.id],owner:[one.id],foreignOwner:[two.id],foreignStaff:[two.id],admin:[one.id,two.id]};
  const tables=['gallery_assets','booking_details','closure_groups','closure_events','owner_requests','reservation_history','reservations','booking_operations','request_limits','venue_fees','guest_challenges','payment_entries','pay_at_venue_settings','pay_at_venue_audit'];
  for(const [name,actor] of Object.entries(actors)) {
    for(const table of tables) {
      await t.test(name+' SELECT '+table,()=>as(actor,async db=>{
        const key={gallery_assets:'id',booking_details:'booking_id',closure_groups:'id',closure_events:'sequence',owner_requests:'operation',reservation_history:'sequence',reservations:'id',booking_operations:'booking_id',request_limits:'subject',venue_fees:'venue_id',guest_challenges:'id',payment_entries:'id',pay_at_venue_settings:'business_id',pay_at_venue_audit:'sequence'}[table];
        const read=db.query('select '+key+' from bookey_private.'+table);
        if(table!=='reservations'||expected[name]===null) await assert.rejects(read,{code:'42501'});
        else assert.deepEqual((await read).rows.map(r=>r.id).sort(),[...expected[name]].sort());
      }));
      const col={gallery_assets:'alt',booking_details:'supplied_name',closure_groups:'reason',closure_events:'event',owner_requests:'payload_hash',reservation_history:'event',reservations:'state',booking_operations:'payload',request_limits:'attempts',venue_fees:'fee_minor',guest_challenges:'attempts',payment_entries:'amount_minor',pay_at_venue_settings:'enabled',pay_at_venue_audit:'enabled'}[table];
      for(const [op,sql] of Object.entries({
        INSERT:'insert into bookey_private.'+table+' default values',
        UPDATE:'update bookey_private.'+table+' set '+col+'='+col,
        DELETE:'delete from bookey_private.'+table,
      })) await t.test(name+' '+op+' '+table,()=>as(actor,db=>assert.rejects(db.query(sql),{code:'42501'})));
    }
    await t.test(name+' access to history RPC and quote inputs',async()=>{
      await as(actor,async db=>{
        const q=db.query('select * from public.bookey_my_bookings()');
        if(name==='guest') await assert.rejects(q,{code:'42501'});
        else assert.deepEqual((await q).rows.map(r=>r.id).sort(),[...expected[name]].sort());
      });
      for(const col of ['manage_hash','phone_hash','ip_hash','create_payload','customer_id']) {
        await as(actor,db=>assert.rejects(db.query('select '+col+' from bookey_private.reservations'),{code:'42501'}));
      }
      await as(actor,db=>assert.rejects(db.query('select * from bookey_private.quote($1,$2,1)',[own.resource,monday]),{code:'42501'}));
      await as(actor,db=>assert.rejects(hold(db,holdArgs()),{code:'42501'}));
    });
  }
  const manual=(db,resource,key=randomUUID(),kind='closure')=>db.query(
    'select public.bookey_manual($1,$2,$3,1,$4) as result',[key,resource,'2030-01-07T08:00Z',kind]);
  await t.test('staff and owners can record only authorized manual inventory; retries preserve identity',async()=>{
    for(const actor of [actors.owner,actors.staff,actors.admin]) await as(actor,async db=>{
      const key=randomUUID(); const original=(await manual(db,own.resource,key)).rows[0].result;
      assert.deepEqual((await manual(db,own.resource,key)).rows[0].result,original);
      await assert.rejects(manual(db,own.resource,randomUUID(),'walk_in'),{code:'23P01'});
    });
    for(const actor of [actors.customer,actors.foreignOwner,actors.foreignStaff])
      await as(actor,db=>assert.rejects(manual(db,own.resource),{code:'BK403'}));
    await as(actors.staff,db=>assert.rejects(manual(db,id(3,3)),{code:'BK403'}));
    await as('guest',db=>assert.rejects(manual(db,own.resource),{code:'42501'}));
  });
  await t.test('guests see public slots with occupancy only; stale holds disappear before cleanup',async()=>{
    const query=(db,r)=>db.query("select * from public.bookey_occupancy($1,'2030-01-07')",[r]);
    await as('guest',async db=>{
      const q=await query(db,own.resource);
      assert.deepEqual(q.fields.map(f=>f.name),['slot_start','slot_end','occupancy']);
      assert.equal(q.rows.length,28); assert.equal(q.rows.filter(s=>s.occupancy==='held').length,2);
      assert.equal((await query(db,id(3,9))).rowCount,0);
    });
    await manage(admin,one,own,'confirm');
    await admin.query("update bookey_test_meta.clock set at='2030-01-01T00:10Z'");
    await as('guest',async db=>{
      assert.equal((await query(db,own.resource)).rows.filter(r=>r.occupancy==='booked').length,2);
      assert.ok((await query(db,other.resource)).rows.every(r=>r.occupancy==='free'));
    });
  });
  await t.test('private transport sends only resource invalidations; guest/foreign listeners and client sends denied',async()=>{
    const topics=await admin.query('select * from bookey_private.inventory_topics($1)',[id(2,1)]);
    assert.equal(topics.rowCount,2);
    assert.equal((await admin.query('select 1 from realtime.messages where topic=$1',['bookey:venue:'+id(2,1)])).rowCount,0);
    for(const {topic,recipient} of topics.rows){
      const events=await admin.query('select * from realtime.messages where topic=$1',[topic]);
      assert.ok(events.rowCount>0);
      for(const e of events.rows){assert.equal(e.private,true);assert.equal(e.event,'occupancy');assert.deepEqual(e.payload,{resource:own.resource});}
      for(const [name,actor] of Object.entries(actors)) {
        await as(actor,async db=>{
          await db.query("select set_config('mock.topic',$1,true)",[topic]);
          const q=await db.query('select payload from realtime.messages where topic=$1',[topic]);
          assert.equal(q.rowCount,(actor===recipient||name==='admin')?events.rowCount:0);
          await assert.rejects(db.query("insert into realtime.messages(extension,topic) values('broadcast',$1)",[topic]),{code:'42501'});
        });
        await as(actor,async db=>{
          await db.query("select set_config('mock.topic','another-topic',true)");
          assert.equal((await db.query('select payload from realtime.messages where topic=$1',[topic])).rowCount,0);
          await assert.rejects(db.query("insert into realtime.messages(extension,topic) values('broadcast',$1)",[topic]),{code:'42501'});
        });
      }
    }
  });
  await t.test('publisher retires cached grants and retains the unaffected recipient',async()=>{
    const business=id(1,1),venue=id(2,1);
    const topic=actor=>as(actor,async db=>(await db.query('select bookey_private.current_topic($1) as value',[venue])).rows[0].value);
    const owner=await topic(actors.owner),staff=await topic(actors.staff);
    const expectDestinations=async(...destinations)=>{
      await admin.query('truncate realtime.messages');
      await admin.query('update bookey_private.reservations set state=state where id=$1',[one.id]);
      const sent=await admin.query('select topic from realtime.messages');
      assert.equal(sent.rowCount,destinations.length);
      assert.ok(sent.rows.every(row=>destinations.includes(row.topic)));
    };
    const change=(revision,kind,venues)=>ownerCall({connect},'select bookey_ops.staff_command($1,$2,$3) value',
      [business,randomUUID(),{kind,user:actors.staff,revision,reason:'DEMO shift',
       ...(venues?{assignments:venues.map(venue=>({venue,role:'scheduling'}))}:{})}]);
    await expectDestinations(owner,staff);
    await change(0,'edit',[id(2,6)]);
    await expectDestinations(owner);
    await change(1,'edit',[venue,id(2,6)]);
    const next=await topic(actors.staff);
    assert.ok(next&&next!==staff);
    await expectDestinations(owner,next);
    await change(2,'disable');
    await expectDestinations(owner);
    await change(3,'enable');
    const enabled=await topic(actors.staff);
    assert.ok(enabled&&enabled!==next);
    await expectDestinations(owner,enabled);
    const status=state=>ownerCall({connect},"select bookey_ops.lifecycle($1,$2,'DEMO status') value",[business,state],actors.admin);
    await status('suspended');
    await expectDestinations();
    await status('active');
    const returned=await topic(actors.staff),returnedOwner=await topic(actors.owner);
    assert.ok(returned&&returned!==enabled&&returnedOwner&&returnedOwner!==owner);
    await expectDestinations(returnedOwner,returned);
  });
  await t.test('suspension denies existing tenant sessions and both the writer and its RLS policy',async()=>{
    const db=await connect(apiConfig);
    try{
      await db.query('set role authenticated');
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actors.owner]);
      assert.equal((await db.query('select * from public.bookey_my_bookings()')).rowCount,1);
      const manualKey=randomUUID();
      assert.equal((await manual(db,own.resource,manualKey)).rows[0].result.state,'closure');
      await admin.query("update public.businesses set status='suspended' where id=$1",[id(1,1)]);
      assert.equal((await db.query('select * from public.bookey_my_bookings()')).rowCount,0);
      assert.equal((await db.query("select * from public.bookey_occupancy($1,'2030-01-07')",[own.resource])).rowCount,0);
      await assert.rejects(manual(db,own.resource),{code:'BK403'});
      await assert.rejects(manual(db,own.resource,manualKey),{code:'BK403'});
      await assert.rejects(hold(admin,holdArgs()),{code:'BK404'});
      await as(actors.customer,async db=>assert.equal((await db.query('select state from public.bookey_my_bookings()')).rows[0].state,'confirmed'));
      await admin.query('grant bookey_writer to '+login);
      await db.query('set role bookey_writer');
      assert.equal((await db.query('select rolbypassrls or rolsuper as bypass from pg_roles where rolname=current_user')).rows[0].bypass,false);
      await assert.rejects(db.query(`insert into bookey_private.reservations(business_id,venue_id,resource_id,span,state,is_demo)
        values($1,$2,$3,tstzrange(now(),now()+interval '1 hour'),'walk_in',true)`,[id(1,1),id(2,1),own.resource]),{code:'42501'});
    } finally {await db.end();await admin.query('revoke bookey_writer from '+login);}
  });
  await t.test('all booking tables enable RLS and mutation functions run as a non-bypass owner',async()=>{
    const q=await admin.query("select relname,relrowsecurity from pg_class where relnamespace='bookey_private'::regnamespace and relkind='r'");
    assert.deepEqual(q.rows.map(r=>r.relname).sort(),[...tables].sort());
    assert.ok(q.rows.every(r=>r.relrowsecurity));
    const signatures=[
      'bookey_private.create_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer)',
      'bookey_private.create_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer,integer,jsonb,integer)',
      'bookey_private.manage_booking(uuid,text,uuid,text,uuid,timestamptz,integer)',
      'bookey_private.manage_booking(uuid,text,uuid,text,uuid,timestamptz,integer,text)',
      'public.bookey_manual(uuid,uuid,timestamptz,integer,text)',
      'public.bookey_manual(uuid,uuid,timestamptz,integer,text,integer,jsonb)',
      'bookey_private.expire_holds()',
      'bookey_private.customer_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer)',
      'bookey_private.customer_hold(uuid,text,text,text,uuid,uuid,timestamptz,integer,integer,jsonb,integer)',
      'bookey_private.guest_hold(uuid,text,text,text,uuid,timestamptz,integer,uuid,text,text)',
      'bookey_private.guest_hold(uuid,text,text,text,uuid,timestamptz,integer,uuid,text,text,integer,jsonb,integer)',
    ];
    const def=await admin.query("select p.oid::regprocedure::text signature,r.rolname,r.rolbypassrls,r.rolsuper,r.rolcanlogin from pg_proc p join pg_roles r on r.oid=p.proowner where p.oid=any($1::regprocedure[])",[signatures]);
    assert.equal(def.rowCount,signatures.length);
    assert.ok(def.rows.every(row=>row.rolname==='bookey_writer'&&!row.rolbypassrls&&!row.rolsuper&&!row.rolcanlogin));
  });
}));

