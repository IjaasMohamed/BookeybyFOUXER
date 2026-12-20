import test from 'node:test';
import {isDeepStrictEqual} from 'node:util';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {customerFixture} from './customer-fixture.mjs';
import {seed,search} from './discovery-fixture.mjs';
import {syntheticPng} from './image-fixture.mjs';
import {hold,holdArgs,manage} from '../db/booking-helpers.mjs';
import {invoicePortal} from './subscription-portal.mjs';
import {actors} from '../db/policy-matrix.mjs';
import {ownerVenue as venue,ownerResource as a,secondResource as b} from '../db/owner-fixture.mjs';
const field=(p,name)=>p.getByLabel(name,{exact:true});
const press=(p,name)=>p.getByRole('button',{name,exact:true}).press('Enter');
async function views(p,step,verifyView){
 for(const width of [360,1440])for(const theme of ['dark','light']){
  await p.setViewportSize({width,height:900});
  await field(p,'Light theme').setChecked(theme==='light');
  await expect(p.locator('html')).toHaveCSS('color-scheme',theme);
  await verifyView?.();
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const axe=await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
  assert.deepEqual(axe.violations.map(x=>x.id),[]);
  const dir=process.env.BOOKEY_EXTRAS_CAPTURE??(process.env.BOOKEY_DISCOVERY_CAPTURE?join(process.env.BOOKEY_DISCOVERY_CAPTURE,'extras'):null);
  if(dir){
   await mkdir(dir,{recursive:true});
   await p.screenshot({path:join(dir,[step,width,theme].join('-')+'.jpg'),quality:52,fullPage:true,
    maskColor:'#748398',mask:[p.locator('footer,address,a[href^="tel:"],a[href^="mailto:"],input:not([type=checkbox]),textarea,[data-sensitive],[data-testid=ticket-qr]'),
     p.locator('main p,main code').filter({hasText:/[0-9a-f]{8}-[0-9a-f]{4}-/i})]});
  }
 }
}
function scenario(title,run){
 test('WO10B '+title,{timeout:180000},()=>customerFixture(async f=>{
  await seed(f);
  const browser=await chromium.launch({executablePath:chromiumPath()});
  try{
   const ctx=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce'});
   ctx.setDefaultTimeout(12000);
   const p=await ctx.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(e.name));
   await run(f,p,ctx);assert.deepEqual(errors,[]);
  }finally{await browser.close();}
 }));
}
async function verify(p,f,waiting=false){
 await field(p,'Email').fill(randomUUID()+'@example.invalid');
 await field(p,'Phone (+94)').fill('+94700000007');
 const sent=p.waitForResponse(r=>r.url().endsWith('/api/guest-code'));
 await press(p,'Send verification code');
 const {proof}=await (await sent).json();
 await field(p,'Email code').fill(await readFile(join(f.mailbox,proof),'utf8'));
 if(!waiting)await field(p,'Guest name').fill('DEMO Player');
}
async function downloadPlan(p){
 const file=p.waitForEvent('download');
 await press(p,'Download plan receipt');
 return JSON.parse(await readFile(await (await file).path(),'utf8'));
}
async function verifyCodes(p,f,data){
 assert.ok(data.items.every(row=>row.qrPayload==='bookey:booking:'+row.id));
 for(const [index,item] of data.items.entries()){
  const path=join(f.mailbox,'item.png');
  await p.getByTestId('ticket-qr').nth(index).screenshot({path});
  const decoded=execFileSync('zbarimg',['--quiet','--raw',path],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
  assert.ok(decoded.trim()===item.qrPayload);
 }
}
scenario('exact two units, lost hold reply, agreement, private split and receipt',async(f,p)=>{
 await p.goto(f.url+search+'&units=2&facility=Parking');
 const card=p.locator('.found li').filter({hasText:'DEMO Court B'});
 await card.getByRole('link',{name:/Book together · DEMO Court B/}).press('Enter');
 await field(p,'Equal shares including organizer').fill('3');
 await press(p,'Preview all reservations');
 await field(p,'Email').waitFor();
 await views(p,'group');
 await verify(p,f);
 await p.route('**/api/plans',async route=>{
  if(route.request().postDataJSON().cmd!=='hold')return route.continue();
  const r=await route.fetch();
  assert.equal(r.status(),200);
  await route.abort();
 });
 await press(p,'Verify and hold together');
 await p.getByRole('button',{name:'Recover hold'}).waitFor();
 await p.reload();await press(p,'Recover hold');
 await p.getByRole('timer').waitFor();
 assert.equal((await f.db.query("select from bookey_private.reservations where state='held'")).rowCount,2);
 await press(p,'Confirm pay-at-venue booking');
 await expect(p.locator('[data-testid=ticket-qr]')).toHaveCount(2);
 await p.reload();
 const data=await downloadPlan(p);
 assert.deepEqual(data.items.map(row=>row.resource),[b,a]);
 assert.deepEqual(data.items.map(row=>row.feeMinor),[5000,0]);
 assert.equal(data.shares.reduce((n,s)=>n+s.requested,0),data.snapshot.total);
 assert.equal(data.items.reduce((n,i)=>n+i.payment.balanceMinor,0),data.snapshot.total);
 await verifyCodes(p,f,data);
 const original='2030-01-07T04:30:00Z',moved='2030-01-07T06:30:00Z';
 const colombo=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Colombo',dateStyle:'medium',timeStyle:'short'});
 const local=start=>colombo.format(new Date(start));
 const label=start=>local(start)+' Colombo';
 const ticketTimes=p.locator('main article p').filter({hasText:'Colombo · 60 min · confirmed'});
 async function checkTickets(start){
  const {rows}=await f.db.query('select id,resource_id,state,lower(span) as start from bookey_private.reservations');
  assert.equal(rows.length,2);
  for(const item of data.items){
   const row=rows.find(r=>r.id===item.id);
   assert.ok(row&&row.resource_id===item.resource&&row.state==='confirmed');
   assert.equal(row.start.getTime(),Date.parse(start));
  }
  await expect(ticketTimes).toHaveText(Array(2).fill(label(start)+' · 60 min · confirmed'));
 }
 await views(p,'ticket',()=>checkTickets(original));
 const email=randomUUID()+'@example.invalid';
 await field(p,'Recipient email 2').fill(email);
 await press(p,'Create invitation 2');
 const invite=await p.getByLabel(/Private invitation/).inputValue();
 const ctx=await p.context().browser().newContext({reducedMotion:'reduce'});
 ctx.setDefaultTimeout(12000);
 const guest=await ctx.newPage();
 await guest.goto(f.url+'/account');await press(guest,'Create account');
 await field(guest,'Email').fill(email);await field(guest,'New password (12 or more characters)').fill(randomUUID());
 await press(guest,'Create account');await field(guest,'Account code').waitFor();
 await field(guest,'Account code').fill(f.mail.get(email).code);await press(guest,'Verify email');
 await guest.getByRole('button',{name:'Profile'}).waitFor();
 await guest.evaluate(link=>location.assign(link),invite);
 const guestTime=guest.locator('main p').filter({hasText:'Colombo'});
 async function checkInvitation(start,received){
  const reply=guest.waitForResponse(r=>r.url().endsWith('/api/customer')&&r.request().postDataJSON()?.action==='participate');
  await press(guest,'Check my invitation');
  const response=await reply;
  assert.equal(response.status(),200);
  const value=await response.json();
  assert.deepEqual(Object.keys(value).sort(),['share','start','venue']);
  assert.equal(value.venue,data.snapshot.name);
  assert.equal(Date.parse(value.start),Date.parse(start));
  assert.deepEqual(value.share,{...data.shares[1],invited:true,received});
  await expect(guestTime).toHaveText(label(start));
  await expect(guest.locator('main')).toContainText('Share 2');
  await expect(guest.locator('main')).not.toContainText(/Share [13]|Download plan|Revoke/);
  assert.equal(new URL(guest.url()).hash.length,0);
 }
 await checkInvitation(original,0);
 const desk=await owner(f,p.context());
 await press(desk,'List');
 await desk.locator('[data-booking="'+data.items[0].id+'"]').first().press('Enter');
 await desk.getByText('Contributions and transfer review',{exact:true}).press('Enter');
 await press(desk,'Load offline records');
 await field(desk,'Share number').fill('2');
 await field(desk,'Actual received (LKR)').fill('10.55');
 await field(desk,'Offline reference').fill('DEMO cash');
 await press(desk,'Record contribution');
 await expect.poll(async()=> (await f.db.query('select from bookey_private.payment_entries')).rowCount).toBe(1);
 await checkInvitation(original,1055);
 await expect(guest.locator('main')).toContainText(/recorded LKR\s10.55/);
 await views(guest,'participant',()=>expect(guestTime).toHaveText(label(original)));
 const before=await downloadPlan(p);
 await field(p,'Move first affected start in Colombo or leave blank to cancel').fill('2030-01-07T12:00');
 await press(p,'Preview changes');
 await expect(p.locator('main p').filter({hasText:local(original)+' → '+local(moved)})).toHaveCount(2);
 await checkInvitation(original,1055);
 await checkTickets(original);
 await press(p,'Apply reviewed changes');
 await p.getByRole('button',{name:'Apply reviewed changes'}).waitFor({state:'detached'});
 await checkTickets(moved);
 await checkInvitation(moved,1055);
 await p.reload();
 await guest.reload();
 await checkInvitation(moved,1055);
 await views(guest,'participant-moved',()=>expect(guestTime).toHaveText(label(moved)));
 await views(p,'ticket-moved',()=>checkTickets(moved));
 const after=await downloadPlan(p);
 assert.ok(after.id===data.id&&after.items.length===2);
 assert.ok(after.items.every((item,i)=>item.id===data.items[i].id&&item.qrPayload===data.items[i].qrPayload));
 assert.ok(isDeepStrictEqual(after.snapshot,data.snapshot),'original quote changed');
 assert.deepEqual(after.shares,before.shares);
 assert.deepEqual(after.items.map(item=>item.payment),before.items.map(item=>item.payment));
 await verifyCodes(p,f,after);
 await press(p,'Revoke invitation 2');
 await p.getByRole('button',{name:'Revoke invitation 2'}).waitFor({state:'detached'});
 await press(guest,'Check my invitation');
 await guest.getByText('Invitation unavailable.').waitFor();
 await expect(guest.locator('main')).not.toContainText(/Share 2/);
 await expect(guestTime).toHaveCount(0);
});

async function owner(f,ctx){
 const p=await ctx.newPage();
 await p.goto(f.url+'/business/login');
 await field(p,'Email').fill('tenant@example.invalid');
 await field(p,'Password').fill(f.auth.password);
 await press(p,'Sign in');
 await p.getByRole('combobox',{name:'Selected venue'}).selectOption(venue);
 await field(p,'Calendar date').fill('2030-01-07');
 return p;
}
async function choose(f,p){
 await p.goto(f.url+search+'&facility=Parking');
 await p.locator('.found li').filter({hasText:'DEMO Court A'}).getByRole('link',{name:'Weekly, split or voucher'}).press('Enter');
}
async function settle(p,f){
 await verify(p,f);
 await press(p,'Verify and hold together');
 await p.getByRole('timer').waitFor();
 await press(p,'Confirm pay-at-venue booking');
 await p.locator('[data-testid=ticket-qr]').first().waitFor();
}
scenario('voucher limit, private transfer, lost acceptance and attributed reversal',async(f,p,ctx)=>{
 const desk=await owner(f,ctx);
 await desk.getByText('Venue voucher',{exact:true}).press('Enter');
 for(const [name,value] of [['Private voucher code','DEMO-ONLY'],['Valid from (Colombo)','2030-01-01T00:00'],
  ['Valid until (Colombo)','2030-02-01T00:00'],['Discount in LKR or percent','10.25'],
  ['Maximum discount (LKR)','11'],['Minimum base (LKR)','1'],['Total redemptions','1']])await field(desk,name).fill(value);
 await field(desk,'Enable voucher').check();
 await press(desk,'Save voucher');
 await desk.getByText('Voucher version 1 saved.').waitFor();
 await choose(f,p);
 await field(p,'Voucher for a single unit and week').fill('DEMO-ONLY');
 await press(p,'Preview all reservations');
 await expect(p.locator('main')).toContainText('Venue discount');
 await views(p,'voucher');
 await settle(p,f);
 const {rows:[{booking}]}=await f.db.query('select booking from bookey_extra.items');
 const file=syntheticPng();
 await p.getByText('Private transfer receipt',{exact:true}).press('Enter');
 const upload=p.locator('input[type=file]');
 const submit=async buffer=>{
  await upload.setInputFiles({name:'unsafe-name.png',mimeType:'image/png',buffer});
  const sent=p.waitForResponse(r=>r.url().endsWith('/api/receipts')&&r.request().headers()['x-command']==='submit');
  await press(p,'Submit receipt');
  const response=await sent;
  // The form stays disabled while it refreshes the receipt list after a successful POST.
  await expect(p.getByRole('button',{name:'Submit receipt',exact:true})).toBeEnabled();
  return response.status();
 };
 assert.equal(await submit(Buffer.concat([file,Buffer.from('<script>')])),422);
 f.auth.server.missingUploadOnce=true;
 assert.equal(await submit(file),503);
 assert.equal((await f.db.query('select from bookey_extra.receipts')).rowCount,0);
 assert.equal(await submit(file),200);
 assert.equal(await submit(file),200);
 assert.equal((await f.db.query('select from bookey_extra.receipts')).rowCount,1);
 await p.getByText('Submitted for manual review.').waitFor();
 await views(p,'transfer');
 assert.equal((await f.db.query('select from bookey_private.payment_entries')).rowCount,0);
 const {rows:[{id}]}=await f.db.query('select id from bookey_extra.receipts');
 const wrong=await invoicePortal(f.url).signIn('foreign@example.invalid',f.auth.password);
 for(const cookie of ['',wrong.cookie]){
  const denied=await fetch(f.url+'/api/receipts',{method:'POST',headers:{origin:f.url,cookie,'x-venue':venue,'x-actor':actors.foreignOwner,'x-file':id,'x-booking':booking,'x-command':'file'}});
  assert.ok([401,403].includes(denied.status));
 }
 for(const page of [p,desk]){
  if(page===desk){
   await press(desk,'List');await desk.locator('[data-booking="'+booking+'"]').first().press('Enter');
   await desk.getByText('Contributions and transfer review',{exact:true}).press('Enter');
   await press(desk,'Load offline records');
  }
  const button=page.getByRole('button',{name:'Download private proof',exact:true});
  await expect(button).toBeVisible();
  const download=page.waitForEvent('download').catch(()=>null);
  const proof=page.waitForResponse(r=>r.url().endsWith('/api/receipts')).catch(()=>null);
  await button.click();
  assert.equal((await proof)?.status(),200,page===desk?'staff proof':'guest proof');
  const doc=await download;
  assert.equal(doc.suggestedFilename(),'bookey-transfer.png');
  assert.ok((await readFile(await doc.path())).equals(file));
 }
 await press(desk,'Start review');
 const review=desk.getByRole('dialog').locator('form').filter({hasText:'Record verified offline transfer'});
 await field(review,'Actual received (LKR)').fill('25.01');
 await field(review,'Offline reference').fill('DEMO-verified');
 let dropped=false;
 await desk.route('**/api/portal',async route=>{
  if(!dropped&&route.request().postDataJSON().request?.cmd==='accept'){
   const r=await route.fetch();assert.equal(r.status(),200);dropped=true;return route.abort();
  }
  return route.continue();
 });
 await press(desk,'Record verified offline transfer');
 await expect.poll(()=>dropped).toBe(true);
 await press(desk,'Record verified offline transfer');
 await desk.getByText('Transfer · accepted',{exact:true}).waitFor();
 assert.equal((await f.db.query('select from bookey_private.payment_entries')).rowCount,1);
 await field(desk,'Correction reason').fill('DEMO correction');
 await press(desk,/Reverse/);
 await expect.poll(async()=> (await f.db.query('select from bookey_private.payment_entries')).rowCount).toBe(2);
 const other=await ctx.newPage();
 await other.goto(f.url+search+'&facility=Parking');
 await other.locator('.found li').filter({hasText:'DEMO Court B'}).getByRole('link',{name:'Weekly, split or voucher'}).press('Enter');
 await field(other,'Voucher for a single unit and week').fill('DEMO-ONLY');
 await press(other,'Preview all reservations');
 await expect(other.locator('main')).toContainText('unavailable');
 const active=await invoicePortal(f.url).signIn('tenant@example.invalid',f.auth.password);
 const proof=()=>fetch(f.url+'/api/receipts',{method:'POST',headers:{origin:f.url,cookie:active.cookie,
  'x-venue':venue,'x-actor':actors.owner,'x-file':id,'x-booking':booking,'x-command':'file'}});
 const before=await proof();
 assert.equal(before.status,200);
 assert.match(before.headers.get('cache-control'),/no-store/);
 await f.db.query("update auth.sessions set not_after=now()-interval '1 minute' where user_id=$1",[actors.owner]);
 assert.ok([401,403].includes((await proof()).status));
});
scenario('venue to weekly conflict, preview, commit, change one and cancel remaining',async(f,p)=>{
 const args=holdArgs({start:'2030-01-14T04:30Z'}),occupied=await hold(f.db,args);
 await p.goto(f.url+'/venue/'+a+'?'+search.split('?')[1]);
 await p.getByRole('link',{name:'Weekly, split or voucher'}).first().press('Enter');
 const preview=async()=>{await field(p,'Weekly occurrences').fill('3');await press(p,'Preview all reservations');};
 await preview();
 await expect(p.locator('main article').nth(1)).toContainText('Conflict');
 await expect(p.getByRole('button',{name:'Send verification code'})).toHaveCount(0);
 await views(p,'weekly');
 await manage(f.db,occupied,args,'cancel');
 await press(p,'Edit plan');await preview();await settle(p,f);
 await expect(p.locator('[data-testid=ticket-qr]')).toHaveCount(3);
 await field(p,'Week number').fill('2');
 await press(p,'Preview changes');await press(p,'Apply reviewed changes');
 await expect(p.locator('[data-testid=ticket-qr]')).toHaveCount(2);
 await p.getByRole('combobox',{name:'Apply to'}).selectOption('remaining');
 await press(p,'Preview changes');await press(p,'Apply reviewed changes');
 await expect(p.locator('[data-testid=ticket-qr]')).toHaveCount(1);
});
scenario('waitlist via venue, opening inbox, cancellation and stale alert',async(f,p)=>{
 const args=holdArgs(),occupied=await hold(f.db,args);
 await p.goto(f.url+'/venue/'+a+'?'+search.split('?')[1]);
 await p.getByRole('link',{name:'Join waitlist'}).first().press('Enter');
 await press(p,'Preview all reservations');
 await verify(p,f,true);await p.getByRole('checkbox',{name:/Notify me/}).check();
 await press(p,'Join waitlist');await p.getByText('Waitlist · waiting').waitFor();
 await manage(f.db,occupied,args,'cancel');
 await press(p,'Check for openings');
 await p.getByRole('link',{name:'Review opening'}).waitFor();
 await views(p,'opening');
 await press(p,'Cancel waitlist');await p.getByText('Waitlist · cancelled').waitFor();
 assert.equal((await f.db.query("select from bookey_private.reservations where state<>'cancelled'")).rowCount,0);
});
