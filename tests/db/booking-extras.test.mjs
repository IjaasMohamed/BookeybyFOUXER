import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID as uuid} from 'node:crypto';
import {migrateAndSeed,withTestDatabase} from './fixture.mjs';
import {digest,installClock,monday,hold,holdArgs,manage} from './booking-helpers.mjs';
import {ownerFixture,ownerCall,ownerResource as a,secondResource as b,ownerVenue as venue,waitForBlocked,scheduler} from './owner-fixture.mjs';
import {portalAs} from './portal-helpers.mjs';
import {previewClose,applyClose,reopen} from './owner-fixture.mjs';
import {actors,id} from './policy-matrix.mjs';

const extra=async(db,d)=>(await db.query('select bookey_private.extra($1) value',[d])).rows[0].value;
const desk=(f,d,actor)=>ownerCall(f,'select bookey_ops.extras($1) value',[{venue,op:uuid(),...d}],actor);
const plan=(options={})=>({units:[a,b],weeks:1,people:3,players:2,slots:2,minutes:60,start:monday,addons:[],...options});
async function prepare(f,through){
 const db=f.admin;
 await migrateAndSeed(db,{through});await installClock(db);await ownerFixture(f);
 await db.query('grant bookey_gateway,bookey_portal to '+f.login);
 await db.query('update public.price_rules set hourly_minor=2500 where resource_id=any($1::uuid[])',[[a,b]]);
 await db.query('update bookey_private.venue_fees set fee_minor=5000 where venue_id=$1',[venue]);
 return db;
}
async function claim(db,selection,identity={}){
 const d={cmd:'hold',selection,proof:uuid(),session:digest(uuid()),phone:digest(uuid()),code:digest(uuid()),
  ip:digest(uuid()),op:uuid(),secret:digest(uuid()),details:{name:'DEMO',phone:'+94700000007'},...identity};
 await db.query('select bookey_private.issue_code($1,$2,$3,$4,$5)',[d.proof,d.session,d.email??digest(uuid()),d.phone,d.code]);
 const quote=await extra(db,{cmd:'preview',selection});
 assert.equal(quote.conflict,false);
 return {...d,revision:quote.revision};
}
const count=async db=>(await db.query("select count(*)::int n from bookey_private.reservations where state in ('held','confirmed','walk_in')")).rows[0].n;
const confirm=(db,id,secret)=>extra(db,{cmd:'confirm',id,secret,op:uuid()});
const codes=(...allowed)=>e=>allowed.includes(e.code);
const run=(name,fn)=>test(name,{timeout:45000},()=>withTestDatabase(async f=>fn(f,await prepare(f))));
run('WO10B verified group, shared expiry, retries, immutable quotes, shares and corrections',async(f,db)=>{
 const d=await claim(db,plan());
 assert.equal(await extra(db,{...d,code:digest(uuid())}),null);
 const held=await extra(db,d);
 assert.equal(await count(db),2);
 assert.equal(held.items[0].expiresAt,held.items[1].expiresAt);
 assert.deepEqual(held.items.map(i=>i.feeMinor),[5000,0]);
 assert.deepEqual(held.shares.map(s=>s.requested),[3334,3333,3333]);
 assert.equal((await extra(db,{...d,code:undefined})).id,held.id);
 await assert.rejects(extra(db,{...d,selection:plan({players:3})}),{code:'BK409'});
 const credentials={id:held.id,secret:d.secret};
 const command={...credentials,cmd:'confirm',op:uuid()};
 const ticket=await extra(db,command);assert.equal(ticket.state,'confirmed');
 assert.equal((await extra(db,command)).id,held.id);
 const booking=ticket.items[0].id;
 const pay={booking,cmd:'pay',seat:1,amount:1234,reference:'DEMO',method:'cash',op:uuid()};
 await assert.rejects(desk(f,pay,actors.foreignOwner),{code:'BK403'});
 const paid=await desk(f,pay);
 assert.equal((await desk(f,pay)).entry,paid.entry);
 assert.deepEqual(paid.shares.map(s=>s.received),[1234,0,0]);
 await assert.rejects(desk(f,{...pay,op:uuid(),amount:2101}),{code:'BK422'});
 const back=await desk(f,{booking,cmd:'reverse',entry:paid.entry,reference:'DEMO correction'});
 assert.equal(back.payment.collectedMinor,0);
 assert.deepEqual(back.shares.map(s=>s.received),[0,0,0]);
 await assert.rejects(ownerCall(f,"select bookey_ops.record_payment($1,$2,$3,'collection',100,'cash','DEMO') value",
  [venue,booking,uuid()]),{code:'BK422'});
 await desk(f,{...pay,op:uuid(),seat:2});
 const cancel={...credentials,week:1,range:'all',op:uuid()};
 const {revision}=await extra(db,{...cancel,cmd:'previewChange'});
 await extra(db,{...cancel,cmd:'change',revision});
 const refund={...pay,cmd:'refund',op:uuid()};
 await assert.rejects(desk(f,refund),{code:'BK422'});
 const returned=await desk(f,{...refund,seat:2});
 assert.equal(returned.payment.refundDueMinor,0);
 assert.deepEqual(returned.shares.map(s=>s.received),[0,0,0]);
 await assert.rejects(extra(db,{cmd:'read',id:held.id,secret:digest(uuid())}),{code:'BK404'});
});
async function race(f,first,second){
 const left=await f.connect(),right=await f.connect();
 try{
  for(const db of [left,right])await db.query("begin; set local lock_timeout='3500ms'; set local statement_timeout='6s'");
  const win=await first(left);
  const waiting=second(right).then(value=>({value}),error=>({error}));
  await waitForBlocked(f,right.processID);
  await left.query('commit');
  const outcome=await waiting;
  await right.query(outcome.error?'rollback':'commit');
  return {win,...outcome};
 }finally{await left.end();await right.end();}
}
for(const group of [true,false])for(const normalFirst of [true,false])
run('WO10B '+(group?'second unit':'middle week')+' collision, '+(normalFirst?'single':'plan')+' wins',async(f,db)=>{
 const selection=plan(group?{}:{weeks:3,units:[a]});
 const d=await claim(db,selection);
 const normal=c=>hold(c,holdArgs(group?{resource:b}:{start:'2030-01-14T04:30Z'}));
 const batch=c=>extra(c,d);
 const {error}=await race(f,...(normalFirst?[normal,batch]:[batch,normal]));
 assert.ok(codes('BK409','23P01')(error));
 assert.equal(await count(db),normalFirst?1:group?2:3);
 if(normalFirst){
  assert.equal((await db.query('select hold_key from bookey_private.guest_challenges where id=$1',[d.proof])).rows[0].hold_key,null);
  const preview=await extra(db,{cmd:'preview',selection});
  assert.deepEqual(preview.lines.map(x=>x.free),group?[true,false]:[true,false,true]);
 }
});

run('WO10B one or remaining changes preview money and preserve earlier attendance',async(f,db)=>{
 const d=await claim(db,plan({weeks:3,units:[a]})),ticket=await extra(db,d);
 const confirmed=await confirm(db,ticket.id,d.secret);
 const edit={id:ticket.id,secret:d.secret,op:uuid(),week:2,range:'one',start:'2030-01-14T06:30Z'};
 const preview=await extra(db,{...edit,cmd:'previewChange'});
 assert.equal(preview.changes.length,1);
 assert.equal(preview.changes[0].before.totalMinor,7500);
 const moved=await extra(db,{...edit,cmd:'change',revision:preview.revision});
 assert.equal(Date.parse(moved.items[1].start),Date.parse(edit.start));
 const cancel={...edit,op:uuid(),start:undefined,range:'remaining'};
 const quoted=await extra(db,{...cancel,cmd:'previewChange'});
 assert.equal(quoted.changes.length,2);
 const changed=await extra(db,{...cancel,cmd:'change',revision:quoted.revision});
 assert.deepEqual(changed.items.map(r=>r.state),['confirmed','cancelled','cancelled']);
 assert.equal(changed.items[0].id,confirmed.items[0].id);
});
run('WO10B waitlist release, deduplication, consent, expiry and filled slot at follow',async(f,db)=>{
 const standard=holdArgs(),r=await hold(db,standard);
 const wait=async()=>{
  const d={cmd:'wait',selection:plan({units:[a]}),proof:uuid(),session:digest(uuid()),phone:digest(uuid()),code:digest(uuid()),
   op:uuid(),secret:digest(uuid()),link:digest(uuid())};
  await db.query('select bookey_private.issue_code($1,$2,$3,$4,$5)',[d.proof,d.session,digest(uuid()),d.phone,d.code]);
  const row=await extra(db,d);
  assert.equal((await extra(db,d)).id,row.id);
  return {id:row.id,session:d.session,secret:d.secret,link:d.link};
 };
 const [one,two,three,four]=[await wait(),await wait(),await wait(),await wait()];
 for(let i=0;i<2;i++)assert.equal((await extra(db,{...one,cmd:'cancelWait'})).state,'cancelled');
 await manage(db,r,standard,'cancel');
 assert.equal((await extra(db,{...two,cmd:'poll'})).state,'notified');
 const follow=row=>extra(db,{cmd:'follow',session:row.session,secret:row.link});
 assert.equal((await follow(two)).state,'notified');
 await assert.rejects(follow({...two,session:digest(uuid())}),{code:'BK403'});
 assert.equal((await extra(db,{...three,cmd:'pause'})).state,'paused');
 await assert.rejects(follow(three),{code:'BK403'});
 assert.equal(await count(db),0);
 await hold(db,holdArgs());
 await assert.rejects(follow(two),{code:'BK409'});
 await db.query("update bookey_test_meta.clock set at=at+interval '11 minutes'");
 assert.equal((await extra(db,{...four,cmd:'poll'})).state,'expired');
 await assert.rejects(follow(four),{code:'BK403'});
 assert.equal((await db.query('select from bookey_extra.alerts where delivered is not null')).rowCount,3);
});
run('WO10B final voucher locks across independent clients and releases only once',async(f,db)=>{
 const code=digest(uuid());
 const config={cmd:'configure',code,basis:'percent',amount:5000,minimum:2000,cap:1200,uses:1,enabled:true,from:'2030-01-01',until:'2030-02-01'};
 await desk(f,config,actors.admin);
 const first=await claim(db,plan({units:[a],voucher:code})),second=await claim(db,plan({units:[b],voucher:code}));
 const {win,error}=await race(f,c=>extra(c,first),c=>extra(c,second));
 assert.equal(error.code,'BK422');
 assert.equal(win.snapshot.total,6300);
 assert.equal(await count(db),1);
 await db.query("update bookey_test_meta.clock set at=at+interval '11 minutes'");
 await extra(db,{cmd:'read',secret:first.secret,id:win.id});
 const third=await claim(db,second.selection);
 const held=await extra(db,third);
 await desk(f,{...config,amount:1000});
 const ticket=await confirm(db,held.id,third.secret);
 assert.equal(ticket.items[0].payment.totalMinor,6300);
 const cancel={id:ticket.id,secret:third.secret,week:1,range:'one',op:uuid()};
 const {revision}=await extra(db,{cmd:'previewChange',...cancel});
 for(let n=0;n<2;n++)await extra(db,{...cancel,cmd:'change',revision});
 assert.equal((await db.query("select from bookey_extra.redemptions where state='released'")).rowCount,2);
});
run('WO10B private transfer scope, concurrent acceptance, retry, rejection and audited correction',async(f,db)=>{
 const d=await claim(db,plan()),held=await extra(db,d);
 const {items:[row]}=await confirm(db,held.id,d.secret),booking=row.id;
 const submit=()=>extra(db,{cmd:'submit',secret:d.secret,booking,path:uuid(),fingerprint:digest(uuid()),op:uuid()});
 const rejected=await submit();
 await desk(f,{booking,cmd:'reject',file:rejected.id});
 assert.equal((await db.query('select from bookey_private.payment_entries')).rowCount,0);
 const {id:file}=await submit();
 assert.deepEqual((await desk(f,{booking,cmd:'desk'})).files.map(r=>r.status).sort(),['rejected','submitted']);
 const read={booking,file,cmd:'file'};
 await assert.rejects(desk(f,read,actors.foreignOwner),{code:'BK403'});
 await assert.rejects(desk(f,read,actors.staff),{code:'BK403'});
 assert.ok((await desk(f,read,scheduler)).path);
 await db.query('delete from public.staff_venues where user_id=$1',[scheduler]);
 await assert.rejects(desk(f,read,scheduler),{code:'BK403'});
 await assert.rejects(extra(db,{...read,secret:digest(uuid())}),{code:'BK403'});
 const other=uuid();
 await db.query("insert into auth.users(id,raw_app_meta_data) values($1,'{\"is_demo\":true}')",[other]);
 await db.query("insert into public.business_members(business_id,user_id,role,is_demo) values($1,$2,'owner',true)",[id(1,1),other]);
 await desk(f,{booking,cmd:'review',file});
 const accept={cmd:'accept',booking,venue,file,op:uuid(),amount:3334,seat:1,reference:'DEMO transfer'};
 const review=(uid,data)=>async c=>{
  await c.query("set local role bookey_portal");
  await c.query("select set_config('request.jwt.claim.sub',$1,true)",[uid]);
  return (await c.query('select bookey_ops.extras($1) value',[data])).rows[0].value;
 };
 const {win,error}=await race(f,review(actors.owner,accept),review(other,{...accept,op:uuid()}));
 assert.equal(error.code,'BK409');
 assert.equal((await desk(f,accept)).entry,win.entry);
 assert.equal((await db.query('select from bookey_private.payment_entries')).rowCount,1);
 assert.equal((await desk(f,{cmd:'reverse',booking,entry:win.entry,reference:'DEMO wrong transfer'})).payment.collectedMinor,0);
});
run('WO10B RLS, denied direct writes and invalid plans',async(f,db)=>{
 const tables=await db.query("select relname,relrowsecurity from pg_class where relnamespace='bookey_extra'::regnamespace and relkind='r'");
 for(const row of tables.rows){
  assert.ok(row.relrowsecurity);
  for(const role of ['guest',actors.owner,actors.admin])await f.as(role,c=>assert.rejects(c.query('select * from bookey_extra.'+row.relname),{code:'42501'}));
 }
 for(const options of [{units:[a,a]},{units:[a,id(3,2)]},{units:[a,b,a]},{weeks:5},{people:33},{minutes:61}]){
  await assert.rejects(extra(db,{cmd:'preview',selection:plan(options)}),{code:'BK422'});
 }
});

async function customer(f,address){
 const db=f.admin;
 const sub=uuid(),session_id=uuid(),claims={sub,session_id,aal:'aal1',exp:Math.floor(Date.now()/1000)+900};
 await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[sub,address]);
 await db.query("insert into auth.sessions(id,user_id,aal) values($1,$2,'aal1')",[session_id,sub]);
 return async(action,digest)=>portalAs(f,sub,async c=>{
  await c.query("select set_config('request.jwt.claims',$1,true)",[claims]);
  return (await c.query(action==='join'?'select bookey_ops.participate($1) value':'select bookey_customer.request($1) value',
   [action==='join'?digest:{action}])).rows[0].value;
 });
}

test('WO10B invitation follows the committed first group start across the 045 upgrade',t=>withTestDatabase(async f=>{
 const db=await prepare(f,'20261217004500');
 const access=async()=>(await db.query(`select oid,proowner,proacl,prosecdef,proconfig
  from pg_proc where oid='bookey_ops.participate(text)'::regprocedure`)).rows[0];
 const before=await access();
 const d=await claim(db,plan({weeks:2})),held=await extra(db,d);
 const key={id:held.id,secret:d.secret},email=uuid()+'@example.invalid',token=digest(uuid());
 const ticket=await confirm(db,key.id,key.secret);
 await extra(db,{...key,cmd:'invite',seat:2,op:uuid(),recipient:digest(email),digest:token});
 const member=await customer(f,email);
 await member('enter');
 const check=async()=>{
  const view=await member('join',token);
  // The portal and organizer connections may serialize the same instant with different offsets.
  return {...view,start:Date.parse(view.start)};
 };
 const original=await check();
 assert.deepEqual(original,{venue:ticket.snapshot.name,start:Date.parse(ticket.items[0].start),share:{...ticket.shares[1],invited:true}});
 const change=async(week,start)=>{
  const edit={...key,op:uuid(),week,range:'one',start};
  const {revision,changes}=await extra(db,{...edit,cmd:'previewChange'});
  assert.equal(changes.length,2);
  return ()=>extra(db,{...edit,cmd:'change',revision});
 };
 const apply=await change(1,'2030-01-07T06:30Z');
 assert.deepEqual(await check(),original);
 const moved=await apply();
 assert.equal(Date.parse(moved.items[0].start),Date.parse('2030-01-07T06:30Z'));
 assert.deepEqual(moved.snapshot,ticket.snapshot);
 const colombo=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Colombo',timeStyle:'short'});
 t.diagnostic('045 after commit · ticket '+colombo.format(Date.parse(moved.items[0].start))+' · invitation '+colombo.format((await check()).start));
 assert.deepEqual(await migrateAndSeed(db,{seedDemo:false,through:'20261219004600'}),['20261219004600_invitation_start.sql']);
 assert.deepEqual(await access(),before);
 const expected={...original,start:Date.parse(moved.items[0].start)};
 assert.deepEqual(await check(),expected);
 // Move only week two into the vacated slot. Occurrence order must beat clock order.
 const later=await change(2,monday);
 assert.deepEqual(await check(),expected);
 const updated=await later();
 assert.equal(Date.parse(updated.items[2].start),Date.parse(monday));
 assert.deepEqual(updated.snapshot,ticket.snapshot);
 const finalView=await check();
 assert.deepEqual(finalView,expected);
 t.diagnostic('046 after later-only move · week two '+colombo.format(Date.parse(updated.items[2].start))+' · invitation '+colombo.format(finalView.start));
 const cancel=await change(1);
 await cancel();
 await assert.rejects(check(),{code:'BK403'});
}));

run('WO10B stolen, revoked, expired and recovery-session invite has no authority',async(f,db)=>{
 const d=await claim(db,plan()),held=await extra(db,d);
 await confirm(db,held.id,d.secret);
 const email=uuid()+'@example.invalid';
 const key={id:held.id,seat:2,secret:d.secret};
 const invite=async()=>{
  const token=digest(uuid());
  await extra(db,{...key,op:uuid(),cmd:'invite',recipient:digest(email),digest:token});
  return token;
 };
 const token=await invite(),member=await customer(f,email),stranger=await customer(f,uuid()+'@example.invalid');
 const denied={code:'BK403'};
 await stranger('enter');
 await assert.rejects(stranger('join',token),denied);
 await assert.rejects(member('join',token),denied);
 await member('enter');
 const view=await member('join',token);
 assert.deepEqual(Object.keys(view).sort(),['share','start','venue']);
 assert.equal(view.share.seat,2);
 await extra(db,{...key,cmd:'revoke',op:uuid()});
 await assert.rejects(member('join',token),denied);
 const renewed=await invite();
 await member('recover');
 await assert.rejects(member('join',renewed),denied);
 await db.query("update bookey_test_meta.clock set at=at+interval '25 hours'");
 const fresh=await customer(f,email);
 await fresh('enter');
 await assert.rejects(fresh('join',renewed),denied);
});
const writer=(sql,args,who=actors.owner)=>async c=>{
 await c.query("set local role bookey_portal");
 await c.query("select set_config('request.jwt.claim.sub',$1,true)",[who]);
 return c.query(sql,args);
};
for(const scenario of ['owner','close','fee','suspend','move','expire'])
run('WO10B blocked two-unit series behind '+scenario+' writer',async(f,db)=>{
 const selection=plan({weeks:3});
 let first,expected=0;
 if(scenario==='owner'){
  const quote=await ownerCall(f,'select bookey_ops.owner_quote($1,$2,$3,$4,$5) value',[venue,b,monday,2,2]);
  first=writer('select bookey_ops.owner_booking($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
   [venue,uuid(),b,monday,2,'DEMO','+94700000007',2,'DEMO','phone',quote.revision]);
  expected=1;
 }else if(scenario==='close'){
  const q=await previewClose(f);
  first=writer('select bookey_ops.close_today($1,$2,$3,$4,$5)',[venue,uuid(),q.start,q.revision,'DEMO closure']);
 }else if(scenario==='fee'){
  first=writer('select bookey_ops.set_venue_fee($1,$2,$3,$4,$5)',[id(1,1),venue,5100,5000,uuid()],actors.admin);
 }else if(scenario==='suspend'){
  first=writer('select bookey_ops.lifecycle($1,$2,$3)',[id(1,1),'suspended','DEMO pause'],actors.admin);
 }else if(scenario==='move'){
  const args=holdArgs({resource:b,start:'2030-01-07T07:30Z'}),row=await hold(db,args);
  first=c=>manage(c,row,args,'move',uuid(),{resource:b,start:monday,slots:2});
  expected=1;
 }else{
  await extra(db,await claim(db,selection));
  await db.query("update bookey_test_meta.clock set at=at+interval '11 minutes'");
  first=c=>c.query('select bookey_private.expire_holds()');
  expected=6;
 }
 const d=await claim(db,selection);
 const {error,value}=await race(f,first,c=>extra(c,d));
 if(scenario==='expire'){
  assert.ifError(error);
  assert.equal(value.items.length,6);
  assert.equal((await db.query("select from bookey_private.reservations where state='expired'")).rowCount,6);
 }else assert.ok(['BK409','BK404','BK403','23P01'].includes(error?.code),error?.code);
 assert.equal(await count(db),expected);
});
run('WO10B exact Colombo midnight, half-open adjacency and buffer exclusion',async(f,db)=>{
 await db.query("insert into public.opening_hours(business_id,venue_id,resource_id,iso_weekday,opens_at,closes_at,is_demo) values ($1,$2,$3,1,'00:00','02:00',true)",[id(1,1),venue,a]);
 const midnight=await extra(db,await claim(db,plan({units:[a],weeks:2,start:'2030-01-13T18:30Z'})));
 assert.ok(midnight.items.every(i=>i.start.includes('T00:00:00+05:30')));
 await hold(db,holdArgs());
 const free=async start=>(await extra(db,{cmd:'preview',selection:plan({start})})).lines.map(l=>l.free);
 assert.deepEqual(await free('2030-01-07T05:30Z'),[true,true]);
 await db.query("update public.venues set buffer_minutes=30 where id=$1",[venue]);
 await hold(db,holdArgs({resource:b}));
 assert.deepEqual(await free('2030-01-07T05:30Z'),[true,false]);
 assert.deepEqual(await free('2030-01-07T06:00Z'),[true,true]);
});

run('WO10B closing one week releases the shared hold, reopening never restores it',async(f,db)=>{
 const claimData=await claim(db,plan({weeks:3}));
 const ticket=await extra(db,claimData);
 const closed=await applyClose(f,await previewClose(f));
 assert.equal(await count(db),0);
 await reopen(f,closed.closure);
 await assert.rejects(confirm(db,ticket.id,claimData.secret),{code:'BK409'});
 assert.equal(await count(db),0);
});
run('WO10B stale alerts cannot reserve after withdrawal or late delivery',async(f,db)=>{
 const args=holdArgs(),r=await hold(db,args),selection=plan({units:[a]});
 async function registration(){
  const proof=uuid(),session=digest(uuid()),email=digest(uuid()),phone=digest(uuid()),code=digest(uuid());
  const op=uuid(),secret=digest(uuid()),link=digest(uuid());
  await db.query('select bookey_private.issue_code($1,$2,$3,$4,$5)',[proof,session,email,phone,code]);
  const row=await extra(db,{cmd:'wait',selection,proof,session,phone,code,op,secret,link});
  return {id:row.id,session,email,phone,secret,link};
 }
 const early=await registration(),late=await registration();
 await manage(db,r,args,'cancel');
 const poll=row=>extra(db,{...row,cmd:'poll'});
 await ownerCall(f,"select bookey_ops.lifecycle($1,'suspended','DEMO') value",[id(1,1)],actors.admin);
 assert.equal((await poll(early)).state,'waiting');
 await ownerCall(f,"select bookey_ops.lifecycle($1,'active','DEMO') value",[id(1,1)],actors.admin);
 assert.equal((await poll(early)).state,'notified');
 await extra(db,{...early,cmd:'cancelWait'});
 await db.query("update bookey_test_meta.clock set at=at+interval '61 seconds'");
 const d=await claim(db,selection,{session:early.session,email:early.email,phone:early.phone,alert:early.link});
 await assert.rejects(extra(db,d),{code:'BK403'});
 await db.query("update bookey_test_meta.clock set at=at+interval '11 minutes'");
 assert.equal((await poll(late)).state,'expired');
 assert.equal(await count(db),0);
});
