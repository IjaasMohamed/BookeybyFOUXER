import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {customerFixture} from './customer-fixture.mjs';
import {seed} from './discovery-fixture.mjs';
import {secondResource} from '../db/owner-fixture.mjs';

const field=(p,name)=>p.getByLabel(name,{exact:true});
const enter=(p,name)=>p.getByRole('button',{name,exact:true}).press('Enter');
const capture=process.env.BOOKEY_DISCOVERY_CAPTURE;
async function audit(p,stage){
 const {width}=p.viewportSize();
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),stage+' fit');
 const axe=await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
 assert.deepEqual(axe.violations.map(v=>v.id),[],stage);
 if(capture){
  await mkdir(capture,{recursive:true});
  await p.screenshot({path:join(capture,'home-'+stage+'-'+width+'.jpg'),quality:62,fullPage:stage!=='first',
   maskColor:'#718297',mask:[p.locator('footer,address,a[href^="tel:"],a[href^="mailto:"],input[type=email],input[type=tel],textarea,[data-sensitive],.booking-reference,[data-testid=ticket-qr]'),
    p.locator('main p,main code').filter({hasText:/[a-f0-9]{8}-[a-f0-9]{4}-/i})]});
 }
}
const labels=['Destination','Sport','Play date','Start in Colombo'];
async function correctDate(p,stage){
 const date=field(p,'Play date');
 const prompt='Choose a date in Sri Lanka time.';
 await expect(date).toBeVisible();
 await expect(date).toBeFocused();
 await expect(date).toBeInViewport();
 await expect(p.locator("main").getByRole("alert")).toBeInViewport();
 await expect(date).toHaveValue('');
 await expect(date).toHaveAttribute('aria-invalid','true');
 await expect(date).toHaveAccessibleDescription(prompt);
 await expect(p.locator('main').getByRole('alert')).toHaveText(prompt);
 await expect(field(p,'Destination')).toHaveValue('Colombo');
 await expect(p.getByRole('combobox',{name:'Sport',exact:true})).toHaveValue('futsal');
 await expect(field(p,'Start in Colombo')).toHaveValue('10:00');
 await audit(p,stage);
 await p.keyboard.type('01072030');
 await expect(date).toHaveValue('2030-01-07');
 await expect(date).not.toHaveAttribute('aria-invalid','true');
 await expect(p.getByText(prompt)).toHaveCount(0);
 await enter(p,'Search units');
 await p.waitForURL(u=>u.searchParams.get('day')==='2030-01-07');
 const q=new URL(p.url()).searchParams;
 for(const k of q.keys())assert.equal(q.getAll(k).length,1);
 for(const [k,v] of Object.entries({destination:'Colombo',sport:'futsal',day:'2030-01-07',at:'10:00'}))
  assert.equal(q.get(k),v);
 await expect(p.locator('.found li[data-resource]')).toHaveCount(2);
 await expect(date).not.toBeFocused();
 await expect(p.getByText(prompt)).toHaveCount(0);
}
async function search(p,url,city,first=true,omitDate=false){
 await p.goto(url);
 await p.evaluate(()=>document.fonts.ready);
 const form=p.getByRole('search');
 await expect(form).toHaveCount(1);
 const bottom=await form.evaluate(el=>Math.max(...Array.from(el.querySelectorAll('label,button'),x=>x.getBoundingClientRect().bottom)));
 assert.ok(bottom<=p.viewportSize().height&&await p.evaluate(()=>scrollY===0),'fold '+bottom);
 console.log('Search bottom px',bottom);
 if(first)await audit(p,'first');
 await p.keyboard.press('Tab');await p.keyboard.press('Enter');await p.keyboard.press('Tab');
 await expect(field(p,labels[0])).toBeFocused();
 await p.keyboard.type(city);
 await p.keyboard.press('Tab');await p.keyboard.press('ArrowDown');
 await p.keyboard.press('Tab');if(!omitDate)await p.keyboard.type('01072030');
 async function leave(name){
  for(let i=0;i<5&&await field(p,name).evaluate(el=>document.activeElement===el);i++)await p.keyboard.press('Tab');
 }
 await leave('Play date');
 await expect(field(p,'Start in Colombo')).toBeFocused();
 await p.keyboard.type('1000a');
 await leave('Start in Colombo');
 const btn=p.getByRole('button',{name:'Search units'});
 await expect(btn).toBeFocused();
 await p.keyboard.press('Enter');
 if(omitDate)await correctDate(p,'missing-home');
 await p.waitForURL(u=>u.pathname==='/search');
 const q=new URL(p.url()).searchParams;
 for(const [k,v] of Object.entries({destination:city,sport:'futsal',day:'2030-01-07',at:'10:00'}))
  assert.deepEqual(q.getAll(k),[v],k);
}

for(const viewport of [{width:360,height:800},{width:1440,height:900}]){
 test('Home to one reloaded court ticket '+viewport.width,{timeout:120000},()=>customerFixture(async f=>{
  await seed(f);
  const browser=await chromium.launch({executablePath:chromiumPath()});
  try{
   const p=await (await browser.newContext({viewport,reducedMotion:'reduce',locale:'en-US'})).newPage();
   p.setDefaultTimeout(12000);
   await search(p,f.url,'Colombo',true,true);
   const cards=p.locator('.found li[data-resource]');
   await expect(cards).toHaveCount(2);
   for(const [court,price] of [['A','2,300.00'],['B','1,550.00']]){
    const card=cards.filter({hasText:'DEMO Court '+court});
    await expect(card.locator('strong').filter({hasText:'10:00'})).toHaveText('10:00 · 30 min · LKR '+price);
   }
   await audit(p,'comparison');
   const results=p.url();
   await p.goBack();
   await expect(field(p,'Destination')).toHaveValue('Colombo');
   await field(p,'Destination').press('Control+a');await p.keyboard.type('DEMO missing');
   await enter(p,'Search units');
   await p.getByText(/No matching units/).waitFor();
   await expect(cards).toHaveCount(0);
   await audit(p,'empty');
   await field(p,'Destination').press('Control+a');await p.keyboard.type('Colombo');
   await enter(p,'Search units');
   await expect(cards).toHaveCount(2);
   const base=f.url+'/search?destination=Colombo&sport=futsal';
   await p.goto(base+'&day=2030-01-07');
   await expect(cards).toHaveCount(2);
   await expect(field(p,'Play date')).not.toBeFocused();
   await p.goto(base+'&at=25%3A00');
   await expect(p.locator('main').getByRole('alert')).toContainText('Check the date');
   await p.goto(base+'&source=demo');
   await expect(p.locator('.demo-note')).toBeVisible();
   await expect(p.locator('a[href^="/reserve"]')).toHaveCount(0);
   await p.goto(base+'&at=10%3A00');
   await expect(cards).toHaveCount(0);
   await correctDate(p,'missing-direct');
   await p.goto(base);
   const summary=p.locator('.find-options summary');
   await summary.press('Enter');
   const startTime=field(p,'Start in Colombo');
   await startTime.focus();
   await p.keyboard.type('1000a');
   await summary.press('Enter');
   await expect(startTime).toBeHidden();
   await enter(p,'Search units');
   await correctDate(p,'missing-results');
   await cards.filter({hasText:'DEMO Court B'}).getByRole('link',{name:'Choose a slot'}).press('Enter');
   await p.waitForURL(u=>u.pathname==='/reserve');
   const choice=p.url();
   assert.equal(new URL(choice).searchParams.get('resource'),secondResource);
   await expect(field(p,'Start time (Colombo)').locator('option:checked')).toHaveText('10:00');
   await expect(p.locator('.estimate')).toContainText('1,550.00');
   await field(p,'Guest name').fill('DEMO Player');
   await field(p,'Email').fill('home@example.invalid');
   await field(p,'Phone (+94)').fill('+94700000007');
   const sent=p.waitForResponse(r=>r.url().endsWith('/api/guest-code'));
   await enter(p,'Send verification code');
   const {proof}=await (await sent).json();
   await field(p,'Email code').fill(await readFile(join(f.mailbox,proof),'utf8'));
   await enter(p,'Verify and hold slot');
   const hold=p.locator('.hold-receipt');
   for(const text of ['DEMO Court B','30 min','10:00','Service fee','1,550.00','pay the total at the venue','Cancellation deadline','including the service fee'])
    await expect(hold).toContainText(text);
   for(const [term,amount] of [['Base','1,500.00'],['Service fee','50.00'],['Total','1,550.00'],['Due now','0.00'],['Due at venue','1,550.00']])
    await expect(hold.getByText(term,{exact:true}).locator('..').locator('dd')).toHaveText('LKR '+amount);
   await audit(p,'checkout');
   await enter(p,'Confirm pay-at-venue booking');
   const ticket=p.locator('.booking-ticket');
   await expect(ticket).toContainText('DEMO Court B');
   const rows=(await f.db.query("select id,resource_id,lower(span) start,upper(span) finish,venue_minor,fee_minor,state from bookey_private.reservations")).rows;
   assert.equal(rows.length,1);
   const [row]=rows;
   assert.equal(row.state,'confirmed');assert.equal(row.resource_id,secondResource);
   assert.equal(row.start.toISOString(),'2030-01-07T04:30:00.000Z');
   assert.equal(row.finish-row.start,1800000);
   assert.equal(+row.venue_minor+ +row.fee_minor,155000);assert.equal(+row.fee_minor,5000);
   for(const stage of ['confirmed','reloaded']){
    if(stage==='reloaded')await p.reload();
    await expect(ticket).toContainText('1,550.00');
    assert.ok((await ticket.locator('.booking-reference').textContent())===row.id);
    const file=join(f.mailbox,'home-ticket.png');
    await p.getByTestId('ticket-qr').screenshot({path:file});
    const decoded=execFileSync('zbarimg',['--quiet','--raw',file],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
    assert.ok(decoded.trim()==='bookey:booking:'+row.id);
   }
   await audit(p,'ticket');
   await p.goto(results);
   await expect(cards).toHaveCount(1);
   await expect(cards).toContainText('DEMO Court A');
   const later=await (await browser.newContext({viewport,reducedMotion:'reduce'})).newPage();
   await later.goto(choice);
   await expect(later.locator('main')).toContainText('This selection is no longer available');
   const start=field(later,'Start time (Colombo)');
   await expect(start).toHaveValue('');
   await expect(later.getByRole('button',{name:'Send verification code'})).toHaveCount(0);
   await start.press('ArrowDown');
   await expect(later.locator('.estimate')).toBeVisible();
   assert.equal((await f.db.query('select from bookey_private.reservations')).rowCount,1);
  }finally{await browser.close();}
 }));
}

// No inventory binding. A dated request must never degrade into an undated or demo listing.
test('Home search keeps unavailable inventory editable', {timeout:90000},()=>customerFixture(async f=>{
 const browser=await chromium.launch({executablePath:chromiumPath()});
 try{
  for(const width of [360,1440]){
   const p=await (await browser.newContext({viewport:{width,height:width===360?800:900},reducedMotion:'reduce',locale:'en-US'})).newPage();
   await search(p,f.url,'Colombo',false);
   await p.getByText(/Live inventory is unavailable/).waitFor();
   await expect(p.locator('main')).not.toContainText(/No matching units|Choose a slot|DEMO/);
   await p.locator('.find-options summary').press('Enter');
   await expect(field(p,'Play date')).toHaveValue('2030-01-07');
   await expect(field(p,'Start in Colombo')).toHaveValue('10:00');
   await expect(field(p,'Destination')).toBeEditable();
   await audit(p,'unavailable');
   await enter(p,'Search units');
   await p.waitForURL(u=>u.searchParams.has('units'));
   await expect(p.locator('main')).toContainText('Live inventory is unavailable');
   await p.close();
  }
 }finally{await browser.close();}
},{BOOKEY_BOOKING_DATABASE_URL:''}));
