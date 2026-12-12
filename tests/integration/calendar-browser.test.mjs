import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {withTestDatabase,migrateAndSeed} from '../db/fixture.mjs';
import {installClock} from '../db/booking-helpers.mjs';
import {calendarFixture} from '../db/calendar-fixture.mjs';
import {withMockAuth} from './mock-auth.mjs';
import {productionServer} from './production-server.mjs';

for(const [layout,width,height] of [['mobile',360,800],['desktop',1440,1000]])test('WO04 '+layout+' month to timetable to authorized drawer',async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);await installClock(f.admin);const s=await calendarFixture(f);
 await f.admin.query('grant bookey_portal to '+f.login);
 await withMockAuth(f.admin,auth=>productionServer(f.apiConfig,'',async url=>{
  const browser=await chromium.launch({executablePath:chromiumPath()});
  try{
   const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'}),page=await context.newPage();page.setDefaultTimeout(12000);
   const errors=[];page.on('pageerror',error=>errors.push(error.name));
   const button=name=>page.getByRole('button',{name,exact:true});
   async function audit(name,subject=page.locator('.calendar')){
    const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(result.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[]);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.BOOKEY_CALENDAR_CAPTURE){
     const dir=process.env.BOOKEY_CALENDAR_CAPTURE;await mkdir(dir,{recursive:true});
     await subject.screenshot({path:join(dir,layout+'-'+name+'.jpg'),quality:50,
      mask:[page.locator('input[type=email],input[type=password],input[type=tel],[data-sensitive],.audit-actor,a[href^="tel:"],a[href^="mailto:"],a[href^="https://wa.me/"]')]});
     await writeFile(join(dir,layout+'-'+name+'.json'),JSON.stringify({viewport:{width,height},region:name.startsWith('drawer')?'visible booking dialog '+(name==='drawer'?'top':'history after recorded completion'):'full '+name+' calendar content',fixture:'DEMO two-tenant calendar; owner and restricted staff; synthetic recorded payments'}));
    }
   }
   async function login(email){
    await page.goto(url+'/business/login');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(auth.password);
    await button('Sign in').click();await expect(page.getByRole('heading',{name:'Booking calendar'})).toBeVisible();
   }
   await login('tenant@example.invalid');await page.getByRole('combobox',{name:'Selected venue'}).selectOption(s.venue);
   assert.ok(await page.locator('.calendar').evaluate(el=>!!(el.compareDocumentPosition(document.querySelector('.venue-configuration'))&Node.DOCUMENT_POSITION_FOLLOWING)));
   await page.getByLabel('Calendar date').fill('2030-01-07');await button('Month').focus();await page.keyboard.press('Enter');
   await expect(page.getByRole('heading',{name:'January 2030'})).toBeVisible();
   await expect(page.locator('.month-day')).toHaveCount(31);
   await expect(page.locator('[data-day="2030-01-07"]')).toContainText('10.71% occupied');
   await expect(page.locator('[data-day="2030-01-08"]')).toContainText('12.5% occupied');
   await expect(page.locator('[data-day="2030-01-08"]')).toContainText('Partial closure recorded');
   await expect(page.locator('[data-day="2030-01-08"]')).toHaveAccessibleDescription(/12.5% occupancy.*Partial closure recorded/);
   await button('Next month').click();await expect(page.getByRole('heading',{name:'February 2030'})).toBeVisible();
   await button('Previous month').click();await expect(page.getByRole('heading',{name:'January 2030'})).toBeVisible();await audit('month');
   await page.locator('[data-day="2030-01-07"]').focus();await page.keyboard.press('Enter');
   await expect(page.getByRole('heading',{name:'2030-01-07 · Resource timetable'})).toBeVisible();
   await expect(page.getByRole('heading',{name:'DEMO Closed court',exact:true})).toBeVisible();
   await expect(page.getByText(/Schedule mismatch: 60 booked minutes/)).toBeVisible();
   const free=page.getByRole('button',{name:'DEMO Court B · Available · 13:00–24:00',exact:true});
   // Opening hours end at 22:00; availability never extends through closed hours.
   await expect(free).toHaveCount(0);
   const available=page.getByRole('button',{name:'DEMO Court B · Available · 13:00–22:00',exact:true});
   await available.focus();await page.keyboard.press('Enter');
   await expect(page.getByRole('dialog',{name:'Add booking',exact:true})).toBeVisible();
   await expect(page.getByRole('dialog').getByLabel('Booking resource',{exact:true})).toHaveValue(s.empty);
   await page.keyboard.press('Escape');await expect(available).toBeFocused();
   await page.getByRole('region',{name:'Resource timetable, scroll horizontally'}).evaluate(el=>el.scrollLeft=8*90);
   await audit('day');
   await page.getByRole('button',{name:'DEMO Court A · Booked · 23:00–24:00',exact:true}).focus();await page.keyboard.press('Enter');
   await expect(page.getByRole('dialog').locator('.booking-reference')).toContainText(s.bookings.midnight);
   await page.keyboard.press('Escape');
   await page.getByLabel('Calendar date').fill('2030-01-08');
   await page.getByRole('button',{name:'DEMO Court A · Booked · 00:00–01:00',exact:true}).focus();await page.keyboard.press('Enter');
   await expect(page.getByRole('dialog').locator('.booking-reference')).toContainText(s.bookings.midnight);
   await page.keyboard.press('Escape');
   await page.getByLabel('Calendar date').fill('2030-01-07');
   const visit=page.getByRole('button',{name:'DEMO Court A · In progress · 10:00–11:00',exact:true});
   await visit.focus();await page.keyboard.press('Enter');
   const drawer=page.getByRole('dialog',{name:'Booking details'});
   await expect(drawer).toBeVisible();await expect(drawer.getByText('Guest; verification not recorded',{exact:true})).toBeVisible();
   await expect(drawer.locator('.drawer-facts > div').filter({has:page.getByText('Name and contact',{exact:true})})).toContainText('Not recorded; unavailable');
   await expect(drawer.locator('.drawer-facts > div').filter({has:page.getByText('League tier',{exact:true})})).toContainText('Not recorded; unavailable');
   await expect(drawer.locator('.drawer-facts > div').filter({has:page.getByText('Saved add-ons',{exact:true})})).toContainText('None selected');
   await expect(drawer.getByRole('button',{name:'Complete visit',exact:true})).toBeVisible();
   let failNote=true;
   await page.route('**/api/portal',async route=>{
    const body=route.request().postDataJSON();
    if(failNote&&body.action==='desk'&&body.kind==='note'){failNote=false;await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Synthetic temporary failure'})});}
    else await route.continue();
   });
   await drawer.getByLabel('Staff note').fill('DEMO calendar note');await drawer.getByRole('button',{name:'Save note',exact:true}).click();
   await expect(drawer.getByRole('status')).toHaveText('Synthetic temporary failure');
   await drawer.getByRole('button',{name:'Save note',exact:true}).click();await expect(drawer.getByText('Note · DEMO calendar note',{exact:true})).toBeVisible();
   await drawer.evaluate(el=>el.scrollTop=0);await audit('drawer',drawer);
   await drawer.getByRole('button',{name:'Complete visit',exact:true}).focus();await page.keyboard.press('Enter');
   await expect(drawer.locator('.calendar-state')).toHaveText('Completed');
   await expect(drawer.getByRole('button',{name:'Complete visit',exact:true})).toHaveCount(0);
   await expect(drawer.getByText('Reserved inventory',{exact:true}).locator('..')).toContainText('confirmed');
   await expect(drawer.getByText('Completed at',{exact:true})).toBeVisible();
   const stored=(await f.admin.query('select state,desk_status,completed_by from bookey_private.reservations where id=$1',[s.bookings.partial])).rows[0];
   assert.equal(stored.state,'confirmed');assert.equal(stored.desk_status,'completed');assert.ok(stored.completed_by);
   assert.equal((await f.admin.query("select count(*)::int n from bookey_private.reservation_history where booking_id=$1 and event='completed'",[s.bookings.partial])).rows[0].n,1);
   await drawer.getByText('Recorded payment history',{exact:true}).click();
   await drawer.evaluate(el=>el.scrollTop=el.scrollHeight);
   await audit('drawer-history',drawer);
   await page.keyboard.press('Escape');await expect(drawer).toHaveCount(0);
   await expect(page.getByRole('button',{name:'DEMO Court A · Completed · 10:00–11:00',exact:true})).toBeFocused();
   await page.getByRole('button',{name:'DEMO Court A · Booked · 11:00–12:00',exact:true}).click();
   await page.getByRole('dialog').getByText('Cancel or decline booking',{exact:true}).click();
   await page.getByRole('dialog').getByLabel('Reason for change').fill('DEMO cancellation');
   await page.getByRole('dialog').getByRole('button',{name:'Cancel booking',exact:true}).click();
   await expect(page.getByRole('dialog').locator('.calendar-state')).toHaveText('Cancelled');
   await page.keyboard.press('Escape');await expect(button('Today')).toBeFocused();
   await button('Week').click();await expect(page.locator('.desk-week')).toBeVisible();
   await button('List').click();await expect(page.getByRole('heading',{name:'Seven-day booking list'})).toBeVisible();
   await button('Sign out').click();await login('staff@example.invalid');
   await page.getByRole('combobox',{name:'Selected venue'}).selectOption(s.venue);
   await page.getByLabel('Calendar date').fill('2030-01-07');
   await page.getByRole('button',{name:'DEMO Court B · Available · 13:00–22:00',exact:true}).click();
   await expect(page.getByRole('status').filter({hasText:'read-only calendar access'})).toBeVisible();
   await page.getByRole('button',{name:'DEMO Court A · Completed · 10:00–11:00',exact:true}).click();
   await expect(page.getByRole('dialog').getByText('Restricted to scheduling staff, managers and owners',{exact:true})).toBeVisible();
   await expect(page.getByRole('dialog').getByRole('button',{name:'Save note',exact:true})).toHaveCount(0);
   await expect(page.getByRole('dialog').getByRole('button',{name:'Record payment received',exact:true})).toHaveCount(0);
   assert.deepEqual(errors,[]);t.diagnostic('Keyboard month/day/drawer, completion refresh, focus return, reduced motion, axe and restricted staff passed at '+width+'px.');
  }finally{await browser.close();}
 },auth.bindings));
}));
