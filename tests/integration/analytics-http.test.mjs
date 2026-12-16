import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {analyticsSetup,dates} from './analytics-setup.mjs';
import {invoicePortal} from './subscription-portal.mjs';
import {id} from '../db/policy-matrix.mjs';

test('WO08A authorized production reports',async t=>analyticsSetup(async({url,auth,db,finance,email,business,day,venue,resource,people})=>{
 const {signIn}=invoicePortal(url);
 const login=async name=>(await signIn(name,auth.password)).cookie;
 const owner=await login('tenant@example.invalid'),staff=await login('staff@example.invalid'),foreign=await login('foreign@example.invalid');
 const admin=await login(auth.email),officer=await login(email);
 const api=async(cookie,fields,status=200)=>{
  const r=await fetch(url+'/api/portal',{method:'POST',headers:{origin:url,'Content-Type':'application/json',cookie},
   body:JSON.stringify({action:'analytics',...fields})});
  assert.equal(r.status,status,'expected '+status+' got '+r.status);
  assert.match(r.headers.get('cache-control'),/no-store/);
  if(status!==200)return;
  if(!fields.format)return r.json();
  assert.match(r.headers.get('content-disposition'),new RegExp('bookey-'+fields.from+'-'+fields.to+'\\.'+fields.format));
  if(fields.format==='csv'){assert.match(r.headers.get('content-type'),/text\/csv/);return r.text();}
  assert.equal(r.headers.get('content-type'),'application/pdf');
  const bytes=Buffer.from(await r.arrayBuffer());
  return execFileSync('pdftotext',['-layout','-','-'],{input:bytes,encoding:'utf8'});
 };
 const filters={...dates,venue};
 await t.test('current scopes, bounds, strict inputs and export tampering',async()=>{
  for(const format of [undefined,'csv','pdf']){
   for(const role of [staff,foreign,officer,admin])await api(role,{...filters,format},403);
   await api(owner,{...dates,business,format},403);
   await api(owner,{...filters,resource:id(3,2),format},403);
   await api(owner,{...filters,format,gmv:123},400);
  }
  await api(owner,{...filters,to:'2030-03-01'},422);
  const other=await api(foreign,{...dates,venue:id(2,2)});
  assert.equal(other.sections[0].rows[0][1],'0');
  const noCapacity=await api(owner,{...filters,resource:id(3,20)});
  assert.equal(noCapacity.sections[0].rows[1][1],'Unavailable');
  const data=await api(owner,filters);
  assert.equal(data.sections[0].rows[0][1],'4');assert.equal(data.sections[0].rows[1][1],'11.54%');
  assert.equal(data.sections[0].rows[0][4],'Unavailable');
  assert.ok(!JSON.stringify(data).includes('DEMO offline record'));
  assert.equal((await api(admin,{...dates,business:id(1,1)})).sections[1].rows[1][1],'LKR 10,200.00');
 });
 await t.test('formula safety and paginated PDF with Unicode names and selected calendar totals',async()=>{
  await db.query("update public.venues set name=$1 where id=$2",['Café ක්‍රීඩා தமிழ்',venue]);
  const q={...filters,resource,sport:'futsal'};
  const pdf=await api(owner,{...q,format:'pdf'}),csv=await api(owner,{...q,format:'csv'});
  for(const text of [pdf,csv]){
   for(const token of ['Café','Futsal','DEMO Court A','LKR 10,200.00','LKR 300.00','LKR 200.00','LKR 100.00','23.08%','Asia/Colombo','Offline'])
    assert.ok(text.includes(token),'missing '+token);
   assert.match(text,/[\u0D80-\u0DFF]/u);assert.match(text,/[\u0B80-\u0BFF]/u);
  }
  assert.ok(pdf.includes('Page 2'));assert.ok(pdf.includes('23:00'));
  await db.query("update public.venues set name=$1 where id=$2",[' \n\t=2+2',venue]);
  const geo=await api(admin,{...dates,business:id(1,1),format:'csv'});
  assert.ok(geo.includes("\"' \n\t=2+2\""));
 });
 await t.test('Finance sees collections only and warmed downloads stop after assignment changes',async()=>{
  const selection={business,from:day,to:day};
  for(const format of ['csv','pdf']){
   const rows=await api(officer,{...selection,format});
   for(const term of ['85.71%','LKR 3,500.00','LKR 3,000.00','LKR 500.00'])assert.ok(rows.includes(term),'missing '+term);
   assert.ok(!/GMV|MRR|coordinates|customer|@example/.test(rows));
  }
  await db.query("update bookey_ops.platform_roles set authority='support',revision=2 where user_id=$1",[finance]);
  for(const format of [undefined,'csv','pdf'])await api(officer,{...selection,format},403);
 });
 await t.test('exact minimum, edit, reapproval and source failure after warming',async()=>{
  const read=async()=>await (await fetch(url+'/venue/'+resource)).text();
  const first=await read();assert.ok(first.includes('3 verified players'));
  const region=first.split('aria-label="Sport insight"')[1].split('</section>')[0];
  assert.ok(!/Ignore instructions|@example|LKR|phone/.test(region));
  await people[0].write(2);const sparse=await read();
  assert.ok(sparse.includes('Insufficient evidence')&&!sparse.includes('3 verified players'));
  await people[0].approve(3);assert.ok((await read()).includes('3 verified players'));
  await db.query('revoke execute on function bookey_private.sport_insight(uuid) from bookey_gateway');
  assert.ok((await read()).includes('Sport summary unavailable'));
 });
}));
