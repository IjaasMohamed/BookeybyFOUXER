import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {customerFixture} from './customer-fixture.mjs';
import {invoicePortal} from './subscription-portal.mjs';
import {seed,search} from './discovery-fixture.mjs';
import {hold,holdArgs} from '../db/booking-helpers.mjs';
import {ownerCall,ownerVenue as venue,ownerResource as resource,secondResource} from '../db/owner-fixture.mjs';
import {id} from '../db/policy-matrix.mjs';

test('WO10A anonymous SSR interval overlap, adjacency, closure, fees, capacity, visibility and paged ties',()=>customerFixture(async f=>{
 await seed(f);
 const {db,url}=f;
 const html=async path=>{
  const r=await fetch(url+path);assert.equal(r.status,200);
  return (await r.text()).split('</main>')[0].replace(/<[^>]*>/g,'').replaceAll('&nbsp;',' ');
 };
 const find=async (time='10%3A00',params='')=>html(search.replace('10%3A00',time)+params);
 assert.match(await find(),/2 matching units at this time/);
 assert.match(await find(undefined,'&destination=DEMO+park'),/Court B/);
 assert.doesNotMatch(await find(undefined,'&units=2'),/Choose a slot/);
 assert.doesNotMatch(await find(undefined,'&maxPrice=3000'),/Court B/);
 assert.doesNotMatch(await find(undefined,'&facility=Spa'),/Court A/);
 assert.match(await find(undefined,'&facility=Parking&pay=1&cancel=1&minPrice=3000&period=morning'),/Court A/);
 assert.doesNotMatch(await find(undefined,'&rating=5'),/Court B/);
 assert.match(await html(search.replace('players=4','players=40')),/No matching units/);
 assert.match(await html(search.replace('minutes=60','minutes=47')),/No matching units/);
 assert.match(await html(search+'&page=0'),/Check the date/);
 assert.match(await html(search+'&day=duplicate'),/Check your search/);
 const contender=async()=>{const c=await f.fixture.connect();try{return await hold(c,holdArgs({resource:secondResource}));}finally{await c.end();}};
 const raced=await Promise.allSettled([contender(),contender()]);
 assert.equal(raced.filter(x=>x.status==='fulfilled').length,1);
 assert.equal((await db.query('select count(*) n from bookey_private.reservations')).rows[0].n,'1');
 assert.equal((await db.query('select count(*) n from bookey_private.payment_entries')).rows[0].n,'0');
 const [overlap,adjacent]=await Promise.all([find('10%3A30'),find('11%3A00')]);
 assert.doesNotMatch(overlap,/Court B/);assert.match(overlap,/Court A/);assert.match(adjacent,/Court B/);
 assert.match(overlap,/PC bay/);assert.match(adjacent,/PC bay/);
 await db.query('update public.venues set buffer_minutes=30 where id=$1',[venue]);
 assert.doesNotMatch(await find('09%3A00'),/Court B/);
 await ownerCall(f.fixture,'select bookey_ops.desk($1,$2,$3,$4) value',[venue,randomUUID(),'block',{resource,start:'2030-01-07T13:00:00',slots:2}]);
 assert.match(await find('13%3A00'),/Closed by owner/);
 assert.doesNotMatch(await find('15%3A00'),/Closed by owner/);
 for(const patch of ["approval='pending'","approval='approved',status='suspended'"]){
  await db.query('update public.businesses set '+patch+' where id=$1',[id(1,2)]);
  assert.doesNotMatch(await find(),/PC bay/);
 }
 for(let n=0;n<10;n++)await db.query("insert into public.resources(id,business_id,venue_id,name,kind,sport_id,is_listed,is_demo) values($1,$2,$3,$4,'court','futsal',true,false)",[id(3,101+n),id(1,1),venue,'DEMO tied '+n]);
 const path='/search?sport=futsal&sort=rating&page=';
 const a=await html(path+1),b=await html(path+2);
 assert.ok(a!==b);assert.equal(a,await html(path+1));assert.equal(b,await html(path+999));
 assert.equal(new Set((a+b).match(/DEMO tied \d/g)).size,10);
}));

test('WO10A verified Q&A, owner isolation, audited moderation and stale rejection',()=>customerFixture(async f=>{
 await seed(f);
 const {url,db,auth,mail}=f;
 const {signIn,call}=invoicePortal(url);
 const customer=async (body,session={})=>fetch(url+'/api/customer',{method:'POST',headers:{origin:url,'Content-Type':'application/json',...session},body:JSON.stringify(body)});
 const email='fixture@example.invalid',ask=body=>({action:'community',request:{cmd:'ask',venue,body}});
 assert.ok(!(await customer(ask('DEMO unverified'))).ok);
 assert.equal((await customer({action:'signup',email,password:randomUUID()})).status,200);
 const r=await customer({action:'verify',email,code:mail.get(email).code});
 const session={cookie:r.headers.get('set-cookie').split(';')[0],'X-Account-Scope':(await r.json()).scope};
 for(const invalid of ['demo@example.invalid','a'.repeat(241),'077 000 0000'])assert.ok(!(await customer(ask(invalid),session)).ok);
 const question='DEMO Are nets available?';
 assert.equal((await customer(ask(question),session)).status,200);
 const portal=async email=>{
  const {cookie}=await signIn(email,auth.password);
  return request=>call({action:'community',request},cookie);
 };
 const owner=await portal('tenant@example.invalid'),foreign=await portal('foreign@example.invalid'),admin=await portal(auth.email);
 const inbox={cmd:'inbox',venue,page:0};
 assert.equal((await foreign(inbox)).status,403);
 const [row]=(await owner(inbox)).data;
 const reply={cmd:'answer',id:row.id,revision:1,venue,body:'DEMO Nets are available.'};
 assert.equal((await foreign({...reply,venue:id(2,4)})).status,403);
 assert.equal((await owner(reply)).status,200);
 const publicPage=async()=> (await (await fetch(url+'/venue/'+resource)).text()).split('</main>')[0];
 assert.ok(!(await publicPage()).includes(question));
 const review={cmd:'decide',id:row.id,revision:2,decision:'approved',reason:'DEMO reviewed'};
 assert.equal((await owner(review)).status,403);assert.equal((await admin(review)).status,200);
 assert.equal((await admin({...review,decision:'hidden'})).status,409);
 assert.ok((await publicPage()).includes(reply.body));
 assert.equal((await admin({...review,revision:3,decision:'hidden'})).status,200);
 assert.ok(!(await publicPage()).includes(question));
 assert.equal((await db.query("select count(*) n from bookey_ops.audit where event like 'question_%'")).rows[0].n,'2');
}));

for(const collected of [false,true])test('WO10A displayed cancellation policy matches '+(collected?'full offline collection':'unpaid booking'),()=>customerFixture(async f=>{
 await seed(f);
 const {url,db,mailbox,auth}=f;
 const html=(await (await fetch(url+search+'&facility=Parking&cancel=1')).text()).split('</main>')[0];
 const card=html.split('data-resource="'+secondResource+'"')[1].split('</li>')[0];
 assert.match(card,/3,050.00/);assert.match(card,/Cancel by the deadline and owe nothing/);
 assert.match(card,/including the service fee/);assert.match(card,/Bookey does not send the refund/);
 // Match the single booking link explicitly. /reserve/plan has a separate atomic contract.
 const target=new URL(card.match(/href="(\/reserve\?[^"]+)"/)[1].replaceAll('&amp;','&'),url).searchParams;
 assert.equal(target.get('resource'),secondResource);assert.equal(target.get('at'),'10:00');
 const post=async(path,body,headers={})=>{
  const r=await fetch(url+path,{method:'POST',headers:{origin:url,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  assert.ok(r.ok,path+' '+r.status);return r;
 };
 const phone='+94700000003';
 const issued=await post('/api/guest-code',{email:'cancel@example.invalid',phone});
 const {proof}=await issued.json(),code=await readFile(join(mailbox,proof),'utf8');
 const held=await post('/api/bookings',{action:'hold',resource:target.get('resource'),start:'2030-01-07T04:30:00Z',
  slots:+target.get('slots'),durationMinutes:+target.get('minutes'),players:+target.get('players'),phone,proof,code},
  {cookie:issued.headers.get('set-cookie').split(';')[0],'Idempotency-Key':randomUUID()});
 const {booking,manageToken}=await held.json();
 assert.equal(booking.baseMinor,300000);assert.equal(booking.feeMinor,5000);
 const act=async action=>(await (await post('/api/bookings',{action,id:booking.id},{authorization:'Bearer '+manageToken,'Idempotency-Key':randomUUID()})).json()).booking;
 assert.equal((await act('confirm')).payment.totalMinor,305000);
 if(collected){
  const {call,signIn}=invoicePortal(url);
  const owner=await signIn('tenant@example.invalid',auth.password);
  const record=await call({action:'recordPayment',venue,booking:booking.id,kind:'collection',operation:randomUUID(),amount:'3050.00',method:'cash',reference:'DEMO collection'},owner.cookie);
  assert.equal(record.status,200);
 }
 const {payment,state}=await act('cancel');
 assert.equal(state,'cancelled');assert.equal(payment.balanceMinor,0);
 assert.equal(payment.refundDueMinor,collected?305000:0);assert.equal(payment.refundedMinor,0);
 assert.equal((await db.query("select from bookey_private.payment_entries where kind='refund'")).rowCount,0);
}));
