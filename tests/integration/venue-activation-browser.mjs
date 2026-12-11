import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir,readdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const layouts=[['mobile',360,800],['desktop',1440,1000]];
const tags=['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'];
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function capture(screen,subject,name,region,prepare,finish){
 const originalSize=screen.viewportSize(),light=screen.getByRole('checkbox',{name:'Light theme'}),originalLight=await light.isChecked();
 for(const theme of ['dark','light']){
  await screen.getByRole('checkbox',{name:'Light theme'}).setChecked(theme==='light');
  await expect(screen.locator('html')).toHaveCSS('color-scheme',theme);
  for(const [layout,width,height] of layouts){
   console.log('Venue activation capture '+name+' '+layout+' '+theme);
   await screen.setViewportSize({width,height});
   if(prepare)await prepare();
   await subject.scrollIntoViewIfNeeded();
   const audit=await new AxeBuilder({page:screen}).withTags(tags).analyze();
   assert.deepEqual(audit.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[],name+' '+layout+' '+theme);
   assert.ok(await screen.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' fits '+layout);
   const dir=process.env.BOOKEY_ACTIVATION_CAPTURE;
   if(dir){
    await mkdir(dir,{recursive:true});
    const prefix=join(dir,layout+'-'+theme+'-'+name);
    await subject.screenshot({path:prefix+'.jpg',quality:48,timeout:15000,animations:'disabled',
     mask:[screen.locator('[data-sensitive],input[type=password],input[type=email],input[type=tel],input[autocomplete=one-time-code],input[name=booking],a[href^="tel:"],a[href^="mailto:"],a[href^="https://wa.me/"]')]});
    await writeFile(prefix+'.json',JSON.stringify({viewport:{width,height},theme,region,fixture:'New synthetic DEMO venue, fixture mailbox, 2030 dates and test amounts'}));
   }
   if(finish)await finish();
  }
 }
 await screen.setViewportSize(originalSize);await light.setChecked(originalLight);
}
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const amount=(section,label)=>section.getByText(label,{exact:true}).locator('..').locator('dd');

function observe(screen,errors){
 screen.on('pageerror',error=>errors.push(error.name));
 screen.on('console',message=>{
  if(message.type()!=='error')return;
  let endpoint='page or asset';
  try{const path=new URL(message.location().url).pathname;if(/^\/api\/(?:[a-z-]+\/?){1,2}$/.test(path))endpoint=path;}catch{/* Browser console events can omit a location. */}
  const status=message.text().match(/status of (\d{3})/i)?.[1]??'unspecified';
  errors.push('Console error at '+endpoint+' (status '+status+')');
 });
 screen.setDefaultTimeout(12000);screen.setDefaultNavigationTimeout(15000);
}

export async function openActivationAdmin(browser,auth,url){
 const context=await browser.newContext({reducedMotion:'reduce',viewport:{width:360,height:800}}),page=await context.newPage(),errors=[];
 try{
  observe(page,errors);await page.goto(url+'/admin');
  await page.getByLabel('Email',{exact:true}).fill(auth.email);await page.getByLabel('Password',{exact:true}).fill(auth.password);
  await button(page,'Sign in').click();
  const editor=page.getByRole('region',{name:'Customer service fee'});
  await editor.getByLabel('Fee business').selectOption({label:'Test club'});
  await expect(editor.getByText('After the owner adds a venue, refresh this list to configure its fee.')).toBeVisible();
  await capture(page,editor,'owner-setup-needed','newly registered business before its owner adds a venue');
  return {context,page,errors};
 }catch(error){await context.close();throw error;}
}

export async function exerciseVenueActivation({browser,owner,feeAdmin,url,inventory,db,mailbox,t}){
 const {page:admin,context:adminContext,errors}=feeAdmin;
 const first=await browser.newContext({reducedMotion:'reduce',viewport:{width:360,height:800}});
 const later=await browser.newContext({reducedMotion:'reduce',viewport:{width:1440,height:1000}});
 const guest=await first.newPage(),next=await later.newPage();
 [guest,next].forEach(screen=>observe(screen,errors));await owner.emulateMedia({reducedMotion:'reduce'});
 const readMode=async()=>(await db.query(
  'select b.is_demo,v.is_published,r.is_listed,exists(select from bookey_private.pay_at_venue_settings s where s.business_id=b.id) has_mode from public.businesses b join public.venues v on v.business_id=b.id join public.resources r on r.venue_id=v.id where b.id=$1 and v.id=$2 and r.id=$3',
  [inventory.business,inventory.venue,inventory.resource])).rows;
 const initialMode=await readMode();
 assert.deepEqual(initialMode,[{is_demo:true,is_published:true,is_listed:true,has_mode:false}]);
 try{
  const editor=admin.getByRole('region',{name:'Customer service fee'});
  const business=editor.getByLabel('Fee business'),venue=editor.getByLabel('Fee venue');
  await expect(business).toHaveValue(inventory.business);
  await button(editor,'Refresh venue list').click();
  await venue.selectOption({label:'DEMO Studio'});await expect(venue).toHaveValue(inventory.venue);
  await expect(editor).toContainText('Fee not configured. Set the customer service fee before accepting the first booking.');
  await capture(admin,editor,'missing-fee','administrator selecting the new business and its unconfigured venue');
  async function availability(){
   const params=new URLSearchParams({resource:inventory.resource,date:'2030-01-07',configured:'1'});
   const response=await fetch(url+'/api/availability?'+params,{signal:AbortSignal.timeout(8000)});assert.equal(response.status,200);
   const {slots}=await response.json();return {intervals:slots.length,bookable:slots.filter(slot=>slot.occupancy==='free').length};
  }
  const unconfigured=await availability();assert.ok(unconfigured.intervals>1);assert.equal(unconfigured.bookable,0);
  const field=editor.getByLabel('Customer service fee (LKR)');
  await field.fill('1.001');await field.press('Enter');
  await expect(editor.getByRole('status')).toContainText('at most two decimal places');
  await expect(editor).toContainText('Fee not configured.');
  async function save(text){
   await field.fill(text);
   const written=admin.waitForResponse(r=>r.url().endsWith('/api/portal')&&r.request().postDataJSON()?.action==='setVenueFee');
   await field.press('Enter');assert.equal((await written).status(),200);
   await expect(editor.getByRole('status')).toHaveText('Saved customer service fee of LKR '+text+'.');
   await expect(editor).toContainText('Current customer service fee: LKR '+text);
  }
  await save('0.00');assert.deepEqual(await availability(),{intervals:unconfigured.intervals,bookable:unconfigured.intervals});
  await capture(admin,editor,'zero-fee','explicitly configured zero service fee');
  await save('37.50');await capture(admin,editor,'positive-fee','positive customer fee and unchanged prior-hold terms');
  assert.deepEqual(await readMode(),initialMode);

  async function chooseAndHold(screen,time,contact,recordSearch){
   await screen.goto(url+'/search?destination=Kandy&sport=snooker');
   const card=screen.getByRole('listitem').filter({has:screen.getByRole('heading',{name:'DEMO Studio',exact:true})});
   await expect(card).toHaveCount(1);await expect(card).toContainText('Kandy');await expect(card).toContainText('DEMO Room · Snooker');
   const choose=card.getByRole('link',{name:'Choose a slot',exact:true});
   await expect(choose).toHaveAttribute('href','/reserve?resource='+inventory.resource);
   if(recordSearch)await capture(screen,card,'search-result','registered venue with separate details and booking actions in live inventory',async()=>{
    const details=await card.getByRole('link',{name:'View venue details'}).boundingBox(),action=await choose.boundingBox();
    assert.ok(details&&action&&details.height>=44&&action.height>=44,'both search actions have a full touch target');
    assert.ok(action.x>=details.x+details.width+8||action.y>=details.y+details.height+7,'booking action is visibly separated from venue details');
   });
   await choose.focus();await screen.keyboard.press('Enter');
   await expect(screen.getByLabel('Date',{exact:true})).toBeVisible();
   assert.equal(new URL(screen.url()).pathname,'/reserve');assert.equal(new URL(screen.url()).searchParams.get('resource'),inventory.resource);
   await screen.getByLabel('Date',{exact:true}).fill('2030-01-07');await button(screen,'Find available times').click();
   const start=screen.getByLabel('Start time (Colombo)');await expect(start).toHaveValue('');
   const options=await start.locator('option').evaluateAll(nodes=>nodes.filter(n=>n.value&&!n.disabled).map(n=>n.textContent.trim()));
   assert.ok(options.indexOf(time)>0,'choose a non-first available time');
   const [chosen]=await start.selectOption({label:time});
   await screen.getByLabel('Email',{exact:true}).fill('venue-'+contact+'@example.invalid');
   await screen.getByLabel('Phone (+94)',{exact:true}).fill(contact==='first'?'+94700000061':'+94700000062');
   const previous=new Set(await readdir(mailbox));
   await button(screen,'Send verification code').click();await expect(screen.getByLabel('Email code')).toBeVisible();
   const newProofs=(await readdir(mailbox)).filter(file=>uuid.test(file)&&!previous.has(file));
   assert.equal(newProofs.length,1,'one private fixture delivery');
   await screen.getByLabel('Email code').fill(await readFile(join(mailbox,newProofs[0]),'utf8'));
   await button(screen,'Verify and hold slot').click();await expect(screen.getByRole('heading',{name:'DEMO quote'})).toBeVisible();
   return {chosen,quote:screen.locator('.hold-receipt')};
  }
  const held=await chooseAndHold(guest,'14:00','first',true);
  await expect(amount(held.quote,'Base')).toHaveText('LKR 300.00');
  await expect(amount(held.quote,'Service fee')).toHaveText('LKR 37.50');
  await expect(amount(held.quote,'Total')).toHaveText('LKR 337.50');
  await expect(amount(held.quote,'Due now')).toHaveText('LKR 0.00');
  await save('50.00');
  await expect(amount(held.quote,'Service fee')).toHaveText('LKR 37.50');
  await capture(guest,held.quote,'held-quote','earlier held rate and separately disclosed fee after the admin saved a later rate');
  await button(guest,'Confirm pay-at-venue booking').focus();await guest.keyboard.press('Enter');
  const ticket=guest.locator('.booking-ticket');await expect(ticket).toContainText('Your booking ticket');
  const booking=(await ticket.locator('.booking-reference').textContent()).trim();assert.match(booking,uuid);
  await guest.reload();await expect(ticket.locator('.booking-reference')).toHaveText(booking);
  await expect(amount(ticket,'Service fee')).toHaveText('LKR 37.50');await expect(amount(ticket,'Balance at venue')).toHaveText('LKR 337.50');
  await expect(amount(ticket,'Recorded collection')).toHaveText('LKR 0.00');await capture(guest,ticket,'issued-ticket','reloaded ticket with its original fee and zero recorded collection');
  const png=join(mailbox,'first-ticket.png');await ticket.getByTestId('ticket-qr').screenshot({path:png});
  const decoded=execFileSync('zbarimg',['--quiet','--raw',png],{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:8000}).trim();
  assert.equal(decoded,'bookey:booking:'+booking);
  const subsequent=await chooseAndHold(next,'15:00','later',false);
  await expect(amount(subsequent.quote,'Service fee')).toHaveText('LKR 50.00');await expect(amount(subsequent.quote,'Total')).toHaveText('LKR 350.00');
  assert.deepEqual(await readMode(),initialMode);
  const before=(await db.query('select id,state,desk_status,fee_minor,lower(span) starts from bookey_private.reservations where venue_id=$1 order by lower(span)',[inventory.venue])).rows;
  assert.equal(before.length,2);assert.equal(before[0].id,booking);assert.equal(before[0].state,'confirmed');
  assert.equal(before[0].fee_minor,3750);assert.equal(before[0].starts.toISOString(),new Date(held.chosen).toISOString());
  assert.equal(before[1].state,'held');assert.equal(before[1].fee_minor,5000);assert.equal(before[1].starts.toISOString(),new Date(subsequent.chosen).toISOString());
  await db.query('update bookey_test_meta.clock set at=$1',[held.chosen]);
  await owner.getByLabel('Calendar date').fill('2030-01-07');
  const disclosure=owner.getByText('Scan or enter booking code',{exact:true});
  await disclosure.click();
  await owner.getByLabel('Booking code or QR scanner input').fill(decoded);
  await button(owner,'Check in by code').click();
  const arrived=owner.getByRole('button',{name:/DEMO Room · In progress · 14:00/});await expect(arrived).toBeVisible();
  const saved=await db.query('select id,state,desk_status,fee_minor from bookey_private.reservations where id=$1 and venue_id=$2',[booking,inventory.venue]);
  assert.deepEqual(saved.rows,[{id:booking,state:'confirmed',desk_status:'checked_in',fee_minor:3750}]);
  assert.equal((await db.query('select from bookey_private.payment_entries where booking_id=$1',[booking])).rowCount,0);
  await expect(arrived).toHaveAttribute('data-booking',booking);
  const drawer=owner.getByRole('dialog',{name:'Booking details'});
  await capture(owner,drawer,'desk-check-in','booking details with matching ticket reference, confirmed inventory and checked-in attendance',async()=>{
   await arrived.click();await expect(drawer.locator('.booking-reference code')).toHaveText(booking);
   await expect(amount(drawer,'Reserved inventory')).toHaveText('confirmed');await expect(amount(drawer,'Attendance')).toHaveText('checked in');
   await drawer.evaluate(el=>{el.scrollTop=0;});
  },async()=>{
   await drawer.getByRole('button',{name:'Close booking details'}).click();await expect(drawer).toHaveCount(0);
  });
  await disclosure.click();
  assert.deepEqual(errors,[]);
  t.diagnostic('New business first ticket: reloaded reference and decoded QR matched the checked-in booking. Original fee LKR 37.50, subsequent hold LKR 50.00, recorded collections zero.');
 }finally{await later.close();await first.close();await adminContext.close();}
}
