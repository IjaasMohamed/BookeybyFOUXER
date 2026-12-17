import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,mkdir,readdir,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {withTestDatabase,migrateAndSeed} from '../db/fixture.mjs';
import {installClock} from '../db/booking-helpers.mjs';
import {ownerFixture,ownerVenue,ownerResource} from '../db/owner-fixture.mjs';
import {withMockAuth} from './mock-auth.mjs';
import {productionServer} from './production-server.mjs';
import {syntheticPng} from './image-fixture.mjs';

const sharp=createRequire(createRequire(import.meta.url).resolve('next/package.json'))('sharp');
const requested=process.env.BOOKEY_CONFIGURATION_CASE;
const cases=['dark','light'].flatMap(theme=>[['mobile',360,800],['desktop',1440,1000]].map(([layout,width,height])=>({theme,layout,width,height})));
if(requested&&!cases.some(c=>c.layout+'-'+c.theme===requested))throw Error('Unknown configuration browser case');
for(const {theme,layout,width,height} of cases.filter(c=>!requested||c.layout+'-'+c.theme===requested))
test('WO05B '+layout+' '+theme+' owner configuration, gallery and configured booking',async t=>withTestDatabase(async f=>{
 await f.admin.query("set statement_timeout='12s'");
 await migrateAndSeed(f.admin);await installClock(f.admin);await ownerFixture(f);
 await f.admin.query('grant bookey_portal,bookey_gateway to '+f.login);
 const mailbox=await mkdtemp(join(tmpdir(),'bookey-mail-'));t.after(()=>rm(mailbox,{recursive:true,force:true}));
 await withMockAuth(f.admin,auth=>productionServer(f.apiConfig,'',async url=>{
  const browser=await chromium.launch({executablePath:chromiumPath(),timeout:15000});
  let phase='browser setup';
  function stage(label){phase=label;console.log('Configuration '+layout+' '+theme+' — '+label);}
  async function bounded(label,operation,ms=20000){
   stage(label);let timer;
   try{return await Promise.race([operation(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Timed out at '+label)),ms);})]);}
   finally{clearTimeout(timer);}
  }
  const watchdog=setTimeout(()=>{console.error('Configuration worker deadline at '+phase);void browser.close().catch(()=>{});},180000);
  try{
   const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',isMobile:layout==='mobile',hasTouch:layout==='mobile'});
   const page=await context.newPage();page.setDefaultTimeout(12000);page.setDefaultNavigationTimeout(15000);
   await page.clock.setSystemTime(new Date('2030-01-07T02:00:00Z'));
   const errors=[];page.on('pageerror',error=>errors.push(error.name));
   const button=(name,screen=page)=>screen.getByRole('button',{name,exact:true});
   const section=name=>page.locator('details').filter({has:page.getByText(name,{exact:true})}).last();
   async function expand(name){stage('open '+name);const target=section(name);if(!await target.evaluate(el=>el.open)){if(layout==='mobile')await target.locator(':scope > summary').tap();else await target.locator(':scope > summary').click();}return target;}
   async function collapse(name){const target=section(name);if(await target.evaluate(el=>el.open))await target.locator(':scope > summary').click();}
   async function applyTheme(screen){
    await screen.getByLabel('Light theme').setChecked(theme==='light');
    await expect(screen.locator('html')).toHaveCSS('color-scheme',theme);
   }
   async function save(name,action,screen=page,savedScreen=screen){
    stage('save '+name);const response=page.waitForResponse(r=>r.url().endsWith('/api/portal')&&r.request().postDataJSON().action===action);
    await button(name,screen).click();assert.equal((await response).status(),200,name+' authorized response');
    await expect(button(name,savedScreen)).toBeEnabled();
   }
   async function capture(name,subject,screen=page,region=name){
    await expect(screen.locator('html')).toHaveCSS('color-scheme',theme);
    await bounded('scroll '+name,()=>subject.scrollIntoViewIfNeeded({timeout:12000}));
    const audit=await bounded('axe '+name,()=>new AxeBuilder({page:screen}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze(),25000);
    assert.deepEqual(audit.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[]);
    assert.ok(await screen.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.BOOKEY_CONFIGURATION_CAPTURE){
     const dir=process.env.BOOKEY_CONFIGURATION_CAPTURE,prefix=layout+'-'+theme+'-'+name;await mkdir(dir,{recursive:true});
     // Keep all 60 full-resolution regions within the existing evidence budget as the venue profile grows.
     const pixels=await bounded('capture '+name,()=>subject.screenshot({type:'png',timeout:15000,
      mask:[screen.locator('[data-sensitive],input[type=email],input[type=tel],input[type=password],input[autocomplete=one-time-code],.audit-actor,a[href^="tel:"],a[href^="mailto:"],a[href^="https://wa.me/"]')]}));
     await sharp(pixels).jpeg({quality:30,mozjpeg:true}).toFile(join(dir,prefix+'.jpg'));
     await writeFile(join(dir,prefix+'.json'),JSON.stringify({viewport:{width,height},theme,region,fixture:'DEMO multi-sport venue; generated pixels; synthetic 2030 dates and amounts; private supplied fields masked'}));
    }
   }
   await page.goto(url+'/business/login');
   await page.getByLabel('Email',{exact:true}).fill('tenant@example.invalid');
   await page.getByLabel('Password',{exact:true}).fill(auth.password);await button('Sign in').click();
   await expect(page.getByRole('heading',{name:'Booking calendar'})).toBeVisible();
   await page.getByLabel('Selected venue').selectOption(ownerVenue);
   await applyTheme(page);await button('Today').click();
   await expand('Venue settings');
   let basic=await expand('Venue profile and booking rules');
   await basic.getByLabel('Venue type').selectOption('mixed');
   await basic.getByLabel('Venue rules').fill('DEMO indoor shoes required.');
   await basic.getByLabel('Minimum slots').fill('3');await basic.getByLabel('Maximum slots').fill('6');await basic.getByLabel('Buffer (minutes)').fill('5');
   await save('Save venue','setup',basic);await capture('booking-rules',basic);await collapse('Venue profile and booking rules');

   const profile=await expand('Address, facilities and cancellation information');
   await profile.getByLabel('Description',{exact:true}).fill('DEMO multi-sport venue used only for configuration tests.');
   await profile.getByLabel('Street address').fill('DEMO test address');
   await profile.getByLabel('Area / neighbourhood').fill('DEMO central area');
   await profile.getByLabel('Latitude',{exact:true}).fill('6.927079');await profile.getByLabel('Longitude',{exact:true}).fill('79.861244');
   await profile.getByLabel('Facilities (one per line)').fill('Changing room\nParking');
   await profile.getByLabel('Cancellation information',{exact:true}).fill('DEMO notice: discuss any change before the recorded booking deadline.');
   await save('Save venue information','configure',profile);
   await expect(profile.getByRole('status')).toHaveText('Settings saved.');
   await capture('profile',profile);await collapse('Address, facilities and cancellation information');

   const units=[['futsal','court',10],['snooker','table',4],['8-ball','table',4],['swimming-pool','pool',12],['indoor-games','area',8],
    ['indoor-tennis','court',4],['indoor-badminton','court',4],['indoor-table-tennis','table',4],['ps5-gaming','console',4],['gaming-pcs','pc',1]];
   const resource=await expand('Resource setup');
   for(const [sport,kind,capacity] of units){
    await resource.getByLabel('Sport',{exact:true}).selectOption(sport);
    await resource.getByLabel('Resource type').selectOption(kind);
    await resource.getByLabel('Maximum players (exclusive reservation)').fill(String(capacity));
    await save('Save resource','setup',resource);
    const actual=(await f.admin.query('select sport_id,kind,capacity from public.resources where id=$1',[ownerResource])).rows[0];
    assert.deepEqual(actual,{sport_id:sport,kind,capacity});
   }
   await resource.getByLabel('Sport',{exact:true}).selectOption('futsal');await resource.getByLabel('Resource type').selectOption('court');
   await resource.getByLabel('Maximum players (exclusive reservation)').fill('6');await save('Save resource','setup',resource);
   await capture('resource',resource);await collapse('Resource setup');

   const hours=await expand('Weekly hours');
   await hours.getByLabel('Weekday',{exact:true}).selectOption('1');await button('Closed all day',hours).click();
   for(const [i,opens,closes] of [[1,'08:00','12:00'],[2,'13:00','22:00'],[3,'23:00','01:00']]){
    await button('Add opening range',hours).click();await hours.getByLabel('Opens, range '+i,{exact:true}).fill(opens);await hours.getByLabel('Closes, range '+i,{exact:true}).fill(closes);
   }
   await save('Save weekly hours','configure',hours);
   await capture('hours',hours);await hours.getByLabel('Weekday',{exact:true}).selectOption('2');await button('Closed all day',hours).click();
   await button('Add opening range',hours).click();await hours.getByLabel('Opens, range 1').fill('09:00');await hours.getByLabel('Closes, range 1').fill('17:00');
   await save('Save weekly hours','configure',hours);
   assert.equal((await f.admin.query("select id from public.opening_hours where resource_id=$1 and iso_weekday=2 and source_day=1 and closes_at='01:00'",[ownerResource])).rowCount,1);
   await collapse('Weekly hours');

   const pricing=await expand('Pricing');
   await pricing.getByLabel('Price per hour (LKR)').fill('1200.00');await pricing.getByLabel('Effective from').fill('2029-01-01');
   await save('Publish price','setup',pricing);
   const option=pricing.getByLabel('Rate to edit').locator('option').filter({hasText:'2029-01-01'});
   await pricing.getByLabel('Rate to edit').selectOption(await option.getAttribute('value'));
   await expect(pricing.getByLabel('Price per hour (LKR)')).toHaveValue('1200.00');
   await pricing.getByLabel('Price per hour (LKR)').fill('300.00');await pricing.getByLabel('Hourly billing basis').selectOption('player_hour');
   await save('Publish price','setup',pricing);
   const priceRows=(await f.admin.query("select hourly_minor,basis from public.price_rules where resource_id=$1 and valid_from='2029-01-01 00:00 Asia/Colombo' and is_published",[ownerResource])).rows;
   assert.deepEqual(priceRows,[{hourly_minor:30000,basis:'player_hour'}]);
   await capture('pricing',pricing);await collapse('Pricing');

   await expand('Optional add-ons');const item=await expand('Add an optional item');
   await item.getByLabel('Add-on name').fill('DEMO equipment rental');await item.getByLabel('Add-on description').fill('Optional synthetic equipment.');
   await item.getByLabel('Add-on price (LKR)').fill('125.50');await item.getByLabel('Add-on basis').selectOption('player');
   await item.getByLabel('Maximum add-on quantity').fill('2');await save('Add optional item','configure',item);
   const extra=(await f.admin.query("select id from public.venue_addons where venue_id=$1 and name='DEMO equipment rental'",[ownerVenue])).rows[0].id;
   await capture('addons',item);await collapse('Optional add-ons');
   const deposit=await expand('Deposit preference');
   await deposit.getByLabel('Deposit preference',{exact:true}).selectOption('percent');
   await deposit.getByLabel('Deposit amount (LKR for fixed, percent for percentage)').fill('25.00');
   await save('Save deposit preference','configure',deposit);await capture('deposit',deposit);await collapse('Deposit preference');

   const gallery=await expand('Venue gallery');
   await expect(gallery.getByText('No gallery photos uploaded.')).toBeVisible();
   for(const [index,label] of [[0,'DEMO purple court'],[1,'DEMO purple room']]){
    await gallery.getByLabel('Venue photo (JPEG, PNG or WebP, up to 5 MiB)').setInputFiles({name:'generated.png',mimeType:'image/png',buffer:syntheticPng(80+index*20,50)});
    stage('upload private photo '+(index+1));
    const uploaded=page.waitForResponse(r=>r.url().endsWith('/api/portal/media'));
    await button('Upload venue photo',gallery).click();assert.equal((await uploaded).status(),201);
    await expect(gallery.getByText('Photo uploaded privately. Add alternative text before enabling it.',{exact:true})).toBeVisible();
    await expect(gallery.locator('article')).toHaveCount(index+1);
    const newImage=gallery.getByAltText('Private venue photo awaiting alternative text',{exact:true});
    await expect(newImage).toBeVisible();
    await expect.poll(()=>newImage.evaluate(img=>img.complete?img.naturalWidth:0)).toBe(80+index*20);
    const assetPath=await newImage.getAttribute('src');
    const privateRows=(await f.admin.query('select id from bookey_private.gallery_assets where venue_id=$1 and not enabled',[ownerVenue])).rows;
    assert.equal(privateRows.length,1);
    assert.equal(assetPath,'/api/portal/gallery/'+privateRows[0].id);
    const card=gallery.locator('article').filter({has:page.locator('img[src="'+assetPath+'"]')});
    await card.getByLabel('Photo alternative text').fill(label);await card.getByLabel('Photo order').fill(index?'0':'5');
    await card.getByLabel('Use as cover').setChecked(true);await card.getByLabel('Enable public photo').check();
    await save('Save photo','configure',card);
   }
   const formerImage=await gallery.getByAltText('DEMO purple court',{exact:true}).getAttribute('src');
   const formerCover=gallery.locator('article').filter({has:page.locator('img[src="'+formerImage+'"]')});
   await expect(formerCover.getByLabel('Use as cover')).not.toBeChecked();
   await formerCover.getByLabel('Photo alternative text').fill('DEMO purple court, side view');
   await save('Save photo','configure',formerCover);
   assert.equal((await f.admin.query('select alt from bookey_private.gallery_assets where venue_id=$1 and cover',[ownerVenue])).rows[0].alt,'DEMO purple room');
   await expect(gallery.locator('img')).toHaveCount(2);
   await expect.poll(()=>gallery.locator('img').evaluateAll(imgs=>imgs.every(img=>img.complete&&img.naturalWidth>0))).toBe(true);
   await capture('gallery',gallery);await collapse('Venue gallery');

   const publicPage=await context.newPage();publicPage.setDefaultTimeout(12000);await publicPage.goto(url+'/venue/'+ownerResource);
   await applyTheme(publicPage);
   await expect(publicPage.getByRole('heading',{name:'DEMO Owner venue',exact:true})).toBeVisible();
   await expect(publicPage.getByText('DEMO test address',{exact:true})).toBeVisible();
   await expect(publicPage.getByRole('img',{name:'DEMO purple room'})).toBeVisible();
   await expect(publicPage.locator('.public-gallery img').first()).toHaveAttribute('alt','DEMO purple room');
   await expect.poll(()=>publicPage.locator('.public-gallery img').evaluateAll(imgs=>imgs.every(img=>img.complete&&img.naturalWidth>0))).toBe(true);
   await expect(publicPage.getByText(/deposit preference is 25.00%/)).toBeVisible();
   assert.equal((await publicPage.locator('main').innerHTML()).includes('bookey-registration'),false);
   await capture('public-profile',publicPage.locator('main'),publicPage,'published profile, full supplied content and generated gallery');
   await publicPage.close();stage('owner configured booking');

   await collapse('Venue settings');await button('Add booking').focus();await page.keyboard.press('Enter');
   let booking=page.getByRole('dialog',{name:'Add booking',exact:true});
   await booking.getByLabel('Players',{exact:true}).fill('4');await booking.getByLabel('Number of slots').fill('3');
   await booking.getByLabel('DEMO equipment rental quantity').fill('2');
   await expect(booking.getByLabel('Booking start (Colombo)').locator('option').filter({hasText:'10:00'})).toHaveCount(1);
   await booking.getByLabel('Booking start (Colombo)').selectOption({label:'10:00'});
   await booking.getByLabel('Customer name',{exact:true}).fill('DEMO supplied guest');
   await booking.getByLabel('Customer phone (+94)').fill('+94700000007');
   await booking.getByLabel('Customer requests / notes').fill('DEMO supplied request');
   await button('Review booking quote',booking).click();
   const ownerQuote=booking.getByRole('region',{name:'Owner booking quote'});
   await expect(ownerQuote).toContainText('LKR 1,800.00');await expect(ownerQuote).toContainText('LKR 1,004.00');await expect(ownerQuote).toContainText('LKR 2,854.00');
   await booking.evaluate(el=>el.scrollTop=el.scrollHeight);
   await expect(button('Create booking',booking)).toBeInViewport({ratio:1});
   await capture('owner-quote',booking,page,'configured owner quote and create action, private supplied fields masked');
   const created=page.waitForResponse(r=>r.url().endsWith('/api/portal')&&r.request().postDataJSON().action==='ownerBooking');
   await button('Create booking',booking).click();const creation=await created;assert.equal(creation.status(),200);
   let drawer=page.getByRole('dialog',{name:'Booking details',exact:true});await expect(drawer).toBeVisible();
   const booked=(await f.admin.query("select id from bookey_private.reservations where resource_id=$1 and lower(span)='2030-01-07 10:00 Asia/Colombo'::timestamptz and state in ('confirmed','walk_in')",[ownerResource])).rows;
   assert.equal(booked.length,1);
   const ownerBooking=booked[0].id;await expect(drawer.locator('.booking-reference code')).toHaveText(ownerBooking);
   await expect(drawer.getByText('90 minutes · 30-minute saved slots',{exact:true})).toBeVisible();
   await expect(drawer.getByText('DEMO equipment rental × 2 × 4 players · LKR 1,004.00',{exact:true})).toBeVisible();
   await drawer.getByLabel('Recorded amount (LKR)').fill('2854.00');await drawer.getByLabel('Payment record reference').fill('DEMO configured cash record');
   await button('Record payment received',drawer).click();await expect(drawer.getByRole('status')).toContainText('Offline payment record saved');
   await drawer.evaluate(el=>el.scrollTop=0);await capture('saved-booking',drawer,page,'saved duration, party and immutable add-on details; private fields masked');
   await page.keyboard.press('Escape');

   stage('guest configured booking');const guest=await context.newPage();guest.setDefaultTimeout(12000);guest.on('pageerror',error=>errors.push(error.name));
   await guest.goto(url+'/reserve?resource='+ownerResource);await applyTheme(guest);
   await guest.getByLabel('Date',{exact:true}).fill('2030-01-07');await button('Find available times',guest).click();
   await expect(guest.getByText('Enter the number of players to see available times and per-player pricing.',{exact:true})).toBeVisible();
   await expect(guest.getByLabel('Duration',{exact:true})).toHaveValue('3');
   await expect(button('Send verification code',guest)).toHaveCount(0);
   await guest.getByLabel('Players',{exact:true}).fill('4');
   await guest.getByLabel('DEMO equipment rental quantity').fill('2');
   const chosen=guest.getByLabel('Start time (Colombo)');
   await expect(chosen).toBeVisible();await expect(chosen).toHaveValue('');
   await expect(guest.getByText('Enter the number of players to see available times and per-player pricing.',{exact:true})).toHaveCount(0);
   await expect(chosen.locator('option').filter({hasText:/^11:00$/})).toHaveCount(0);
   await chosen.selectOption({label:'14:00'});
   await guest.getByLabel('Duration',{exact:true}).selectOption('4');
   await expect(chosen).toHaveValue('');await expect(button('Send verification code',guest)).toHaveCount(0);
   await guest.getByLabel('Duration',{exact:true}).selectOption('3');
   await expect(chosen.locator('option').filter({hasText:/^14:00$/})).toHaveCount(1);
   await chosen.selectOption({label:'14:00'});await capture('guest-choices',guest.locator('.guest-hold'),guest,'whole-span availability, explicit duration, party and add-on choice');
   await guest.getByLabel('Email',{exact:true}).fill('configured@example.invalid');await guest.getByLabel('Phone (+94)',{exact:true}).fill('+94700000008');
   const sent=guest.waitForResponse(r=>r.url().endsWith('/api/guest-code'));await button('Send verification code',guest).click();
   assert.equal((await sent).status(),200);
   await expect(guest.getByLabel('Email code')).toBeVisible();
   const deliveries=await readdir(mailbox);
   assert.equal(deliveries.length,1);
   assert.match(deliveries[0],/^[0-9a-f-]{36}$/);
   await guest.getByLabel('Email code').fill(await readFile(join(mailbox,deliveries[0]),'utf8'));
   const held=guest.waitForResponse(r=>r.url().endsWith('/api/bookings')&&r.request().postDataJSON().action==='hold');
   await button('Verify and hold slot',guest).click();const heldResponse=await held;assert.equal(heldResponse.status(),201);
   await expect(guest.getByRole('heading',{name:'Your ten-minute hold'})).toBeVisible();
   const heldRows=(await f.admin.query("select id from bookey_private.reservations where resource_id=$1 and lower(span)='2030-01-07 14:00 Asia/Colombo'::timestamptz and state='held'",[ownerResource])).rows;
   assert.equal(heldRows.length,1);const guestBooking=heldRows[0].id;
   await expect(guest.locator('.hold-receipt')).toContainText('LKR 2,854.00');
   const snapshots=(await f.admin.query('select id,venue_minor,fee_minor,party_size,addon_lines,slot_minutes_snapshot,buffer_minutes_snapshot,extract(epoch from(upper(span)-lower(span)))/60 as duration from bookey_private.reservations where id=any($1::uuid[]) order by id',[[ownerBooking,guestBooking]])).rows;
   assert.equal(snapshots.length,2);for(const saved of snapshots){assert.equal(Number(saved.duration),90);assert.equal(saved.party_size,4);assert.equal(saved.venue_minor,'280400');assert.equal(saved.addon_lines[0].totalMinor,'100400');assert.equal(saved.addon_lines[0].id,extra);}
   const total=guest.locator('.hold-receipt .quote-total');
   await expect(total.locator('dt')).toHaveText('Total');
   await expect(total.locator('dd')).toHaveText('LKR 2,854.00');
   await expect(total).toHaveCSS('font-weight','700');
   await capture('guest-hold',guest.locator('.hold-receipt'),guest,'configured held quote before owner edits');

   await expand('Venue settings');basic=await expand('Venue profile and booking rules');
   await basic.getByLabel('Slot length (minutes)').fill('15');await basic.getByLabel('Buffer (minutes)').fill('10');
   await save('Save venue','setup',basic);await collapse('Venue profile and booking rules');
   await expand('Pricing');await pricing.getByLabel('Rate to edit').selectOption(await option.getAttribute('value'));
   await pricing.getByLabel('Price per hour (LKR)').fill('150.00');await save('Publish price','setup',pricing);await collapse('Pricing');
   await expand('Optional add-ons');
   const oldItem=page.locator('details').filter({has:page.locator('summary').filter({hasText:/^DEMO equipment rental ·/})}).last();
   await oldItem.locator(':scope > summary').click();await oldItem.getByLabel('Add-on name').fill('DEMO renamed retired equipment');
   await oldItem.getByLabel('Add-on price (LKR)').fill('999.00');await oldItem.getByLabel('Offer add-on').uncheck();
   const retiredItem=page.locator('details').filter({has:page.locator('summary').filter({hasText:/^DEMO renamed retired equipment .*Retired$/})}).last();
   await save('Save add-on','configure',oldItem,retiredItem);
   await expect(retiredItem.locator(':scope > summary')).toContainText('LKR 999.00');
   await expect(retiredItem.getByLabel('Offer add-on')).not.toBeChecked();
   const retired=(await f.admin.query('select name,unit_minor,enabled from public.venue_addons where venue_id=$1 and id=$2',[ownerVenue,extra])).rows;
   assert.deepEqual(retired,[{name:'DEMO renamed retired equipment',unit_minor:99900,enabled:false}]);
   await collapse('Optional add-ons');
   const current=(await f.admin.query('select id,venue_minor,fee_minor,party_size,addon_lines,slot_minutes_snapshot,buffer_minutes_snapshot,extract(epoch from(upper(span)-lower(span)))/60 as duration from bookey_private.reservations where id=any($1::uuid[]) order by id',[[ownerBooking,guestBooking]])).rows;
   assert.deepEqual(current,snapshots);
   await guest.reload();await applyTheme(guest);await expect(guest.getByRole('heading',{name:'Your ten-minute hold'})).toBeVisible();
   await expect(guest.locator('.hold-receipt')).toContainText('LKR 2,854.00');
   await button('Confirm pay-at-venue booking',guest).click();await expect(guest.getByRole('heading',{name:'Your booking ticket'})).toBeVisible();
   await guest.reload();await applyTheme(guest);await expect(guest.getByRole('heading',{name:'Your booking ticket'})).toBeVisible();
   assert.equal((await guest.locator('.booking-ticket .booking-reference').textContent()).trim(),guestBooking);
   await expect(guest.getByText('90 minutes, 4 players',{exact:true})).toBeVisible();
   await expect(guest.getByRole('list',{name:'Saved add-ons'})).toContainText('DEMO equipment rental × 2 × 4 players');
   await expect(guest.locator('.booking-ticket')).toContainText('LKR 2,854.00');
   await expect(guest.locator('.booking-ticket')).not.toContainText('saved slot policy');
   await capture('guest-ticket',guest.locator('.booking-ticket'),guest,'same configured ticket after reload and changed venue policy; no capability printed');

   await collapse('Venue settings');await page.locator('button[data-booking="'+ownerBooking+'"]').first().click();
   drawer=page.getByRole('dialog',{name:'Booking details',exact:true});await expect(drawer).toBeVisible();
   await drawer.getByText('Move booking',{exact:true}).click();
   await drawer.getByLabel('Start (Colombo)',{exact:true}).fill('2030-01-07T17:00');
   await button('Review move quote',drawer).click();
   const move=drawer.getByRole('region',{name:'Move quote'});
   await expect(move).toContainText('LKR 900.00');await expect(move).toContainText('LKR 1,004.00');await expect(move).toContainText('LKR 1,954.00');
   await button('Move booking',drawer).click();await expect(drawer.getByRole('status')).toHaveText('Calendar updated.');
   const moved=(await f.admin.query('select venue_minor,fee_minor,party_size,addon_lines,slot_minutes_snapshot,buffer_minutes_snapshot,extract(epoch from(upper(span)-lower(span)))/60 as duration from bookey_private.reservations where id=$1',[ownerBooking])).rows[0];
   assert.equal(Number(moved.duration),90);assert.equal(moved.party_size,4);assert.equal(moved.venue_minor,'190400');
   assert.equal(moved.addon_lines[0].name,'DEMO equipment rental');assert.equal(moved.slot_minutes_snapshot,30);assert.equal(moved.buffer_minutes_snapshot,5);
   const entries=(await f.admin.query('select kind,amount_minor from bookey_private.payment_entries where booking_id=$1',[ownerBooking])).rows;
   assert.deepEqual(entries,[{kind:'collection',amount_minor:'285400'}]);
   await expect(drawer).toContainText('refund pending');await expect(drawer).toContainText('LKR 900.00');
   const paymentSection=drawer.locator('section').filter({has:page.getByRole('heading',{name:'Payment records',exact:true})});
   await expect(paymentSection).toHaveCount(1);
   await expect(paymentSection).toBeVisible();
   await expect(paymentSection).toContainText('LKR 900.00');
   await capture('move-refund',paymentSection,page,'preserved offline collection and explicit bounded refund obligation after destination reprice');
   await page.keyboard.press('Escape');
   stage('restricted staff boundary');const restricted=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'}),staff=await restricted.newPage();staff.setDefaultTimeout(12000);
   await staff.goto(url+'/business/login');await staff.getByLabel('Email',{exact:true}).fill('staff@example.invalid');await staff.getByLabel('Password',{exact:true}).fill(auth.password);await button('Sign in',staff).click();
   await expect(staff.getByRole('heading',{name:'My venues'})).toBeVisible();await staff.getByLabel('Selected venue').selectOption(ownerVenue);
   await staff.getByText('Venue settings',{exact:true}).click();
   await expect(staff.getByText('Address, facilities and cancellation information',{exact:true})).toHaveCount(0);
   await expect(button('Publish price',staff)).toHaveCount(0);await expect(button('Upload venue photo',staff)).toHaveCount(0);
   const denied=await restricted.request.post(url+'/api/portal',{headers:{origin:url},data:{action:'configure',kind:'deposit',venue:ownerVenue,fields:{kind:'none'}}});
   assert.equal(denied.status(),403);
   await restricted.close();await guest.close();assert.deepEqual(errors,[]);await context.close();
  }finally{clearTimeout(watchdog);await browser.close();}
 },{...auth.bindings,BOOKEY_MOCK_MAILBOX:mailbox}));
}));
