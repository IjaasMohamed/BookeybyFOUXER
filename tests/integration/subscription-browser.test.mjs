import assert from 'node:assert/strict';
import test from 'node:test';
import {evaluateSubscriptions} from '../../scripts/evaluate-subscriptions.mjs';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {company} from '../../src/config/company.ts';
import {migrateAndSeed,withTestDatabase} from '../db/fixture.mjs';
import {installClock,hold,holdArgs} from '../db/booking-helpers.mjs';
import {withMockAuth} from './mock-auth.mjs';
import {productionServer} from './production-server.mjs';
import {createInvoiceBookingFixture,invoicePortal} from './subscription-portal.mjs';

const cases=['dark','light'].flatMap(theme=>[['mobile',360,800],['desktop',1440,1000]].map(([layout,width,height])=>({theme,layout,width,height})));
const requested=process.env.BOOKEY_INVOICE_CASE;
if(requested&&!cases.some(item=>item.layout+'-'+item.theme===requested)) throw Error('Unknown invoice browser case');
const normalize=value=>value.replace(/\s+/g,' ').trim();
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const pdfText=bytes=>execFileSync('pdftotext',['-layout','-','-'],{input:bytes,maxBuffer:1024*1024,timeout:15000}).toString('utf8');

for(const {theme,layout,width,height} of cases.filter(item=>!requested||requested===item.layout+'-'+item.theme)) {
  test('subscription admin, owner and printed statement at '+layout+' in '+theme, {timeout:150000},async t=>withTestDatabase(async f=>{
    await migrateAndSeed(f.admin); await installClock(f.admin); await f.admin.query('grant bookey_portal to '+f.login);
    await withMockAuth(f.admin,auth=>productionServer(f.apiConfig,'',async url=>{
      const jobLogin='billing_'+randomUUID().replaceAll('-','');
      const jobPassword=randomUUID();
      const uri=new URL('postgresql://127.0.0.1');
      uri.hostname=f.apiConfig.host;uri.port=String(f.apiConfig.port);uri.pathname='/'+f.apiConfig.database;
      uri.username=jobLogin;uri.password=jobPassword;
      const job={...auth.bindings,BOOKEY_BILLING_SCHEDULE:'enabled',BOOKEY_BILLING_JOB_URL:uri.href};
      const api=invoicePortal(url), adminSession=await api.signIn(auth.email,auth.password);
      const owner=await api.register(adminSession.cookie,'Invoice Club','paper@example.invalid');
      const prior=await createInvoiceBookingFixture(api.call,owner,adminSession.cookie);
      const history=async()=>(await f.admin.query('select to_jsonb(r) as booking,to_jsonb(e) as payment from bookey_private.reservations r join bookey_private.payment_entries e on e.booking_id=r.id where r.id=$1',[prior.booking])).rows;
      const original=await history(); assert.equal(original.length,1);assert.equal(Number(original[0].payment.amount_minor),10000);
      const browser=await chromium.launch({executablePath:chromiumPath(),timeout:15000});
      let phase='launch';
      const deadline=setTimeout(()=>{console.error('Invoice worker deadline during '+phase);void browser.close().catch(()=>{});},130000);
      const planName='DEMO Monthly Indoor Sports and Recreation Membership';
      const errors=[];
      const directory=process.env.BOOKEY_INVOICE_CAPTURE;
      const settlementDir=process.env.BOOKEY_SETTLEMENT_CAPTURE;
      const prefix=layout+'-'+theme+'-';
      const button=(screen,name)=>screen.getByRole('button',{name,exact:true});
      function stage(value){phase=value;t.diagnostic(prefix+value);}
      async function themePage(page) {
        await page.getByRole('checkbox',{name:'Light theme',exact:true}).setChecked(theme==='light');
        await expect(page.locator('html')).toHaveCSS('color-scheme',theme);
      }
      async function session() {
        const context=await browser.newContext({viewport:{width,height},isMobile:layout==='mobile',hasTouch:layout==='mobile',
          reducedMotion:'reduce',colorScheme:theme});
        context.on('page',page=>{
          page.setDefaultTimeout(10000);page.setDefaultNavigationTimeout(15000);
          page.on('pageerror',error=>errors.push(error.name));
          page.on('console',message=>{if(message.type()==='error')errors.push('console error');});
        });
        const page=await context.newPage();
        return {context,page};
      }
      async function login(page,path,email,password) {
        await page.goto(url+path); await page.getByLabel('Email',{exact:true}).fill(email);
        await page.getByLabel('Password',{exact:true}).fill(password);
        await button(page,'Sign in').click(); await themePage(page);
      }
      async function disclosure(page,selector) {
        const panel=page.locator(selector); const summary=panel.locator(':scope > summary');
        await summary.focus(); await summary.press('Enter');
        await expect(panel).toHaveAttribute('open','');
        return panel;
      }
      async function checkLayout(subject,key) {
        const problems=await subject.evaluate(root=>{
          const issues=[];
          const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
          while(walker.nextNode()) {
            const node=walker.currentNode;
            if(!node.textContent.trim() || node.parentElement.closest('select,option,script,style'))continue;
            const range=document.createRange();
            range.selectNodeContents(node);
            const bounds=root.getBoundingClientRect();
            for(const rect of range.getClientRects()){
              if(!rect.width || !rect.height)continue;
              let parent=node.parentElement;
              while(parent && parent!==root && !parent.matches('td,th,dd,dt,button,a,p,summary'))parent=parent.parentElement;
              const cell=(parent??root).getBoundingClientRect();
              if(rect.left<Math.max(0,bounds.left,cell.left)-1 || rect.right>Math.min(innerWidth,bounds.right,cell.right)+1 ||
                 rect.top<bounds.top-1 || rect.bottom>bounds.bottom+1)issues.push('text outside '+(parent??root).tagName.toLowerCase()+' in '+node.parentElement.tagName.toLowerCase());
            }
            for(const match of node.textContent.matchAll(/LKR[\s\u00a0]*[0-9,]+\.[0-9]{2}/g)){
              range.setStart(node,match.index);range.setEnd(node,match.index+match[0].length);
              const lines=[...range.getClientRects()].filter(r=>r.width);
              if(new Set(lines.map(r=>Math.round(r.top))).size>1)issues.push('split currency in '+node.parentElement.tagName.toLowerCase());
            }
          }
          return [...new Set(issues)];
        });
        assert.deepEqual(problems,[],key+' financial layout');
      }
      async function redactContacts(subject) {
        await subject.locator('[data-contact]').evaluateAll(nodes=>nodes.forEach(node=>{node.textContent='Contact omitted';}));
        const rendered=normalize(await subject.innerText());
        for(const value of [company.phone,company.email,company.website,owner.email,'Fixture billing contact']) {
          assert.ok(!rendered.includes(normalize(value)),'Review surface contains no contact details');
        }
      }
      async function capture(key,subject,page,region,destination=directory) {
        stage('capture '+key);
        await expect(subject).toBeVisible(); await subject.scrollIntoViewIfNeeded();
        await expect(page.locator('html')).toHaveCSS('color-scheme',theme);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'page fits viewport');
        if(key!=='plan')await checkLayout(subject,key);
        if(key==='print'){
          const qty=subject.getByRole('columnheader',{name:'Qty',exact:true});
          assert.equal(await qty.evaluate(header=>{
            const range=document.createRange();
            range.selectNodeContents(header);
            return new Set([...range.getClientRects()].map(rect=>Math.round(rect.top))).size;
          }),1,'Printed quantity heading stays on one line');
        }
        if(['draft','issued','owner-invoice'].includes(key)){
          const charges=subject.locator(layout==='mobile'?'.invoice-mobile-lines':'.invoice-lines');
          await expect(charges).toBeVisible();
          const cells=charges.locator(layout==='mobile'?'dd':'tbody td');
          assert.equal(await cells.count(),4);
          assert.ok((await cells.nth(0).innerText()).includes(planName));
          assert.deepEqual((await cells.allInnerTexts()).slice(1).map(normalize),['1','LKR 3,500.00','LKR 3,500.00']);
          if(key!=='draft')await expect(subject.getByRole('link',{name:'Open printable invoice'})).toBeVisible();
        }
        const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
        assert.deepEqual(axe.violations.map(item=>({id:item.id,targets:item.nodes.map(n=>n.target)})),[]);
        if(!destination)return;
        await redactContacts(subject);
        await mkdir(destination,{recursive:true});
        await subject.screenshot({path:join(destination,prefix+key+'.jpg'),type:'jpeg',quality:53,animations:'disabled',
          mask:[page.locator('input[type=email],input[type=password]')],maskColor:'#647182',timeout:10000});
        await writeFile(join(destination,prefix+key+'.json'),JSON.stringify({viewport:{width,height},theme,region}));
      }
      try {
        await f.admin.query("create role "+jobLogin+" login password '"+jobPassword+"' in role bookey_billing_job");
        stage('admin sign-in');
        const {page:admin}=await session();
        await login(admin,'/admin',auth.email,auth.password);
        const adminPanel=await disclosure(admin,'.subscription-admin');
        const plan=adminPanel.getByRole('region',{name:'Monthly plan editor'});
        await expect(plan.getByText('No monthly plans have been configured.')).toBeVisible();
        await plan.getByLabel('Plan name',{exact:true}).fill(planName);
        await plan.getByLabel('Effective month',{exact:true}).fill('2030-01');
        await plan.getByLabel('Monthly price (LKR)',{exact:true}).fill('3500.00');
        await plan.getByLabel('Days from issue to due date').fill('7'); await plan.getByLabel('Grace days after due date').fill('3');
        await capture('plan',plan,admin,'Monthly LKR plan, due and grace terms');
        await button(plan,'Create monthly plan').click();
        await expect(plan.getByText('Plan version 1 saved.')).toBeVisible();
        await adminPanel.getByLabel('Billing business',{exact:true}).selectOption(owner.business);
        const assign=adminPanel.getByRole('region',{name:'Subscription assignment'});
        await assign.getByLabel('Subscription plan',{exact:true}).selectOption({label:planName});
        await assign.getByLabel('Assignment effective date').fill('2030-12-15');
        await assign.getByLabel('First-month charge').selectOption('next_month');
        await button(assign,'Review assignment').click();
        const proposal=assign.getByRole('article',{name:'Assignment review'});
        await expect(proposal).toContainText('January 2031');
        await expect(proposal).toContainText(/LKR\s*0\.00/);
        await capture('partial-month',proposal,admin,'Deferred assignment with zero new-plan charge in the starting month');
        await assign.getByLabel('First-month charge').selectOption('full_month');
        await expect(proposal).toHaveCount(0); await button(assign,'Review assignment').click();
        await expect(proposal).toContainText('December 2030'); await expect(proposal).toContainText(/LKR\s*3,500\.00/);
        await expect(proposal.getByText('Total subscription charge in the starting month')).toBeVisible();
        await capture('assignment',proposal,admin,'Full starting-month review before confirmation');
        await button(proposal,'Confirm assignment').click(); await expect(assign.getByText('Subscription assignment saved.')).toBeVisible();
        const issue=adminPanel.getByRole('region',{name:'Monthly invoice issue'});
        await issue.getByLabel('Invoice month (Colombo)').fill('2030-12');
        await button(issue,'Review invoice draft').click();
        const draft=issue.getByRole('article',{name:'Subscription invoice draft'});
        await expect(draft).toContainText('1 Dec 2030 – 31 Dec 2030'); await expect(draft).toContainText('DEMO Monthly');
        for(const [label,amount] of [['Invoice total','3,500.00'],['Recorded payments','0.00'],['Balance due','3,500.00']]) {
          assert.equal(normalize(await draft.locator('dt').filter({hasText:label}).locator('..').locator('dd').textContent()),'LKR '+amount);
        }
        await capture('draft',draft,admin,'Subscription draft and separate zero recorded amount');
        await button(issue,'Issue subscription invoice').click();
        const issued=issue.getByRole('article',{name:'Issued subscription invoice'}); await expect(issued).toBeVisible();
        const row=(await f.admin.query("select id,'BK-INV-'||number::text as number,total_minor,customer,issuer from bookey_ops.subscription_invoices where business_id=$1 and period_start='2030-12-01'",[owner.business])).rows;
        assert.equal(row.length,1); const invoice=row[0]; assert.equal(invoice.total_minor,350000);
        await expect(issued.getByRole('heading',{name:invoice.number})).toBeVisible();
        await capture('issued',issued,admin,'Issued invoice number, dates, charges and balance');
        await plan.getByLabel('Monthly price (LKR)',{exact:true}).fill('4000.00');
        await button(plan,'Save plan version').click(); await expect(plan.getByText('Plan version 2 saved.')).toBeVisible();
        await admin.reload(); await themePage(admin); const reloaded=await disclosure(admin,'.subscription-admin');
        await reloaded.getByLabel('Billing business',{exact:true}).selectOption(owner.business);
        const existing=reloaded.getByRole('region',{name:'Monthly invoice issue'});
        await existing.getByLabel('Invoice month (Colombo)').fill('2030-12');await button(existing,'Review invoice draft').click();
        await expect(existing.getByRole('heading',{name:invoice.number})).toBeVisible();await expect(button(existing,'Issue subscription invoice')).toHaveCount(0);
        stage('owner statement after reload');
        const {page:business,context:ownerContext}=await session();await login(business,'/business/login',owner.email,owner.password);
        await expect(business.locator('.business-subscription')).toBeVisible();await business.reload();await themePage(business);
        const panel=await disclosure(business,'.business-subscription');
        const statement=panel.getByRole('region',{name:'Business subscription statement'});
        await expect(statement.getByText('DEMO Invoice Club',{exact:false}).first()).toBeVisible();
        await expect(button(statement,'Open invoice '+invoice.number)).toBeVisible();
        assert.equal(normalize(await statement.locator('dt').filter({hasText:'Subscription balance'}).locator('..').locator('dd').textContent()),'LKR 3,500.00');
        await capture('statement',statement,business,'Owner subscription statement showing the one issued obligation');
        await button(statement,'Open invoice '+invoice.number).click();
        const details=statement.getByRole('article',{name:'Issued subscription invoice'}); await expect(details).toContainText('DEMO Monthly');
        await expect(details).toContainText(/LKR\s*3,500\.00/); await expect(details).not.toContainText(/LKR\s*4,000\.00/);
        const parties=details.locator('.invoice-parties'); await parties.locator('summary').focus(); await parties.locator('summary').press('Enter');
        await expect(parties).toContainText(company.name); await expect(parties).toContainText(owner.email);
        await capture('owner-invoice',details,business,'Owner readback of the immutable amount and masked billing identities after a price edit');
        stage('authenticated print and PDF');
        const opened=ownerContext.waitForEvent('page',{timeout:12000});await details.getByRole('link',{name:'Open printable invoice'}).click();
        const paper=await opened;await paper.waitForLoadState('domcontentloaded');
        assert.equal(new URL(paper.url()).pathname,'/business/invoices/'+invoice.id+'/print');
        await themePage(paper);await expect(paper.getByRole('heading',{name:invoice.number})).toBeVisible();
        await paper.reload();await themePage(paper);
        await capture('print',paper.getByRole('main'),paper,'Printable invoice with private contact fields masked for the archive');
        if(directory){await paper.reload();await themePage(paper);}
        await paper.evaluate(() => {
          const originalPrint = window.print;
          window.print = () => {
            document.documentElement.dataset.printRequested = 'yes';
            window.print = originalPrint;
          };
        });
        const printButton = button(paper,'Print invoice');
        await printButton.focus(); await printButton.press('Enter');
        await expect(paper.locator('html')).toHaveAttribute('data-print-requested','yes');
        await paper.emulateMedia({media:'print'});await expect(printButton).toBeHidden();
        const pdf=await paper.pdf({format:'A4',printBackground:true});
        assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
        const extracted=pdfText(pdf);
        assert.ok(extracted.split(/\r?\n/).some(line=>/\b1\s+LKR[^\S\r\n]+3,500\.00\s+LKR[^\S\r\n]+3,500\.00\s*$/.test(line)),
          'The A4 charge row keeps the quantity and both complete LKR amounts on one line');
        const content=normalize(extracted);
        for(const value of [invoice.number,'DEMO Invoice Club','DEMO Monthly','1 Dec 2030','31 Dec 2030','LKR 3,500.00','LKR 0.00',
          company.name,company.email,company.phone,owner.email,'Recorded payments','Balance due']) {
          assert.ok(content.includes(normalize(value)),'PDF contains the expected invoice field');
        }
        for (const [label, amount] of [['Invoice total','3,500.00'],['Recorded payments','0.00'],['Balance due','3,500.00']]) {
          assert.ok(content.includes(label + ' LKR ' + amount), 'Extracted PDF reconciles ' + label);
        }
        assert.ok(!content.includes('LKR 4,000.00'));assert.ok(!content.includes('LKR 100.00'));
        if(directory) {
          await redactContacts(paper.getByRole('main'));
          const redacted=await paper.pdf({format:'A4',printBackground:true});
          const reviewed=normalize(pdfText(redacted));assert.ok(reviewed.includes(invoice.number));assert.ok(reviewed.includes('LKR 3,500.00'));
          assert.ok(!reviewed.includes(owner.email)&&!reviewed.includes(company.email)&&!reviewed.includes(company.phone)&&!reviewed.includes(company.website)&&!reviewed.includes('Fixture billing contact'));
          await writeFile(join(directory,prefix+'print-review.pdf'),redacted);
          await writeFile(join(directory,prefix+'pdf.json'),JSON.stringify({viewport:{width,height},theme,region:'Redacted A4 invoice review copy',
            originalBytes:pdf.length,originalSha256:digest(pdf),redactedBytes:redacted.length,redactedSha256:digest(redacted)}));
        }
        stage('record external payments and reverse');
        const settlement=existing.getByRole('region',{name:'Offline settlement'});
        const readback=existing.getByRole('article',{name:'Issued subscription invoice'});
        const saveEntry=async (amount,reference,status,recorded,balance,key)=>{
          if(key==='reversed'){
            await settlement.getByLabel('Entry type').selectOption('reverseSubscription');
            await settlement.getByLabel('Original payment').selectOption({label:'DEMO balance · LKR 2,500.00 available'});
          }
          await settlement.getByLabel('Amount (LKR)').fill(amount);
          await settlement.getByLabel('Payment reference').fill(reference);
          if(key==='partial')await capture('entry',settlement,admin,'External payment entry',settlementDir);
          const submit=button(settlement,key==='reversed'?'Record reversal':'Record payment');
          await submit.focus();await submit.press('Enter');
          await expect(readback.getByText(status,{exact:true})).toBeVisible();
          await expect(readback).toContainText(reference);
          for(const [label,value] of [['Recorded payments',recorded],['Balance due',balance]]){
            await expect(readback.locator('dt').filter({hasText:label}).locator('..').locator('dd')).toHaveText('LKR '+value);
          }
          await capture(key,readback,admin,status+' · recorded LKR '+recorded+' · balance LKR '+balance,settlementDir);
        };
        await saveEntry('1000.00','DEMO deposit','Partially paid','1,000.00','2,500.00','partial');
        await saveEntry('2500.00','DEMO balance','Paid','3,500.00','0.00','paid');
        const entries=async()=> (await f.admin.query(
          'select id,kind,reference,amount_minor,original from bookey_ops.subscription_entries where invoice_id=$1 order by sequence',
          [invoice.id])).rows;
        const paid=await entries();
        assert.deepEqual(paid.map(row=>[row.reference,row.amount_minor]),[['DEMO deposit',100000],['DEMO balance',250000]]);
        await saveEntry('500.00','DEMO correction','Partially paid','3,000.00','500.00','reversed');
        const corrected=await entries();
        assert.deepEqual(corrected.slice(0,2),paid);
        assert.equal(corrected[2].kind,'reversal');
        assert.equal(corrected[2].amount_minor,50000);
        assert.equal(corrected[2].original,paid[1].id);
        await business.reload();await themePage(business);
        await disclosure(business,'.business-subscription');
        await expect(statement.locator('dt').filter({hasText:'Subscription balance'}).locator('..').locator('dd')).toHaveText('LKR 500.00');
        await button(statement,'Open invoice '+invoice.number).click();
        const historyRows=details.getByRole('region',{name:'Payment history'}).locator('li');
        await expect(historyRows).toHaveCount(3);
        await expect(historyRows.filter({hasText:'DEMO correction'})).toContainText('reverses DEMO balance');
        await capture('statement',statement,business,'Reloaded owner statement and payment history',settlementDir);
        await paper.emulateMedia({media:'screen'});await paper.reload();await themePage(paper);
        await capture('print',paper.getByRole('main'),paper,'Reopened invoice with redacted identities',settlementDir);
        await paper.reload();
        await paper.emulateMedia({media:'print'});
        await expect(printButton).toBeHidden();
        const settledPdf=await paper.pdf({format:'A4',printBackground:true});
        const summary=normalize(pdfText(settledPdf));
        assert.doesNotMatch(summary,/Print invoice|Light theme/);
        for (const field of [invoice.number,company.phone,owner.email,'DEMO deposit','DEMO balance','DEMO correction','reverses DEMO balance',
          'Invoice total LKR 3,500.00','Recorded payments LKR 3,000.00','Balance due LKR 500.00'])
          assert.ok(summary.includes(normalize(field)),'Paper reconciles the reopened invoice');
        if(settlementDir){
          await redactContacts(paper.getByRole('main'));
          const copy=await paper.pdf({format:'A4',printBackground:true});
          const safe=normalize(pdfText(copy));
          for(const value of [company.email,company.phone,company.website,owner.email,'Fixture billing contact'])
            assert.ok(!safe.includes(normalize(value)),'Contact removed from settlement PDF');
          assert.ok(safe.includes('Balance due LKR 500.00'));
          assert.ok(safe.includes('reverses DEMO balance'));
          assert.doesNotMatch(safe,/Print invoice|Light theme/);
          assert.equal(pdfText(copy).split('\f').filter(page=>page.trim()).length,1,'DEMO settlement fits one A4 page');
          await writeFile(join(settlementDir,prefix+'print-review.pdf'),copy);
          await writeFile(join(settlementDir,prefix+'pdf.json'),JSON.stringify({viewport:{width,height},theme,region:'A4 settlement review',
            originalBytes:settledPdf.length,originalSha256:digest(settledPdf),redactedBytes:copy.length,redactedSha256:digest(copy)}));
        }
        // Leave the polling calendar while retaining the owner's actual browser session.
        // Reopen the workspace with that cookie at both lifecycle boundaries.
        await business.close();
        stage('synthetic due and grace boundaries');
        const policy=reloaded.getByRole('region',{name:'Overdue policy'});
        await expect(policy.getByText('Scheduling off')).toBeVisible();
        const policyActions=[];
        const auditCount=async()=> (await f.admin.query(
          "select from bookey_ops.audit where business_id=$1 and event='automatic suspension enabled'",[owner.business])).rowCount;
        assert.equal(await auditCount(),0);
        const failRead=Promise.withResolvers();
        const interceptPolicy=async route=>{
          const {action}=route.request().postDataJSON();
          if(action==='saveBillingPolicy'||action==='billingPolicy')policyActions.push(action);
          if(action==='billingPolicy' && policyActions.length===2){
            // Hold the first read until the write receipt is visible, then truncate the JSON response.
            await failRead.promise;
            return route.fulfill({contentType:'application/json',body:'{'});
          }
          return route.continue();
        };
        await admin.route('**/api/portal',interceptPolicy);
        await policy.getByLabel('After grace').selectOption('suspend');
        await policy.getByLabel('Policy reason').fill('DEMO grace policy');
        await button(policy,'Save overdue policy').click();
        const armed=policy.getByText('Automatic suspension enabled');
        try {
          await expect(armed).toBeVisible({timeout:5000});
          await expect(policy.getByLabel('After grace')).toHaveValue('suspend');
        } finally { failRead.resolve(); }
        await expect(policy.getByRole('status')).toHaveText('Policy saved. Refresh policy to check for later changes.');
        await expect(armed).toBeVisible();
        assert.equal(await auditCount(),1);
        await button(policy,'Refresh policy').click();
        await expect(policy.getByRole('status',{includeHidden:true})).toBeEmpty();
        await expect(armed).toBeVisible();
        await expect(policy.getByLabel('After grace')).toHaveValue('suspend');
        assert.deepEqual(policyActions,['saveBillingPolicy','billingPolicy','billingPolicy']);
        assert.equal(await auditCount(),1);
        await admin.unroute('**/api/portal',interceptPolicy);
        const tick=async days=>{
          await f.admin.query('update bookey_test_meta.billing_clock set day=(select due_on+$1::integer from bookey_ops.subscription_invoices)',[days]);
          return evaluateSubscriptions(job);
        };
        await f.admin.query(`create table bookey_test_meta.billing_clock(day date);
          insert into bookey_test_meta.billing_clock values (null);
          create or replace function bookey_private.billing_today() returns date language sql stable set search_path=''
            as $$ select day from bookey_test_meta.billing_clock $$`);
        assert.deepEqual(await evaluateSubscriptions({}),{disabled:true});
        await tick(-1);
        const state=async()=> (await api.call({action:'billingPolicy',business:owner.business},adminSession.cookie)).data;
        assert.deepEqual((await state()).reminders,[]);
        await tick(0);await tick(0);
        assert.equal((await state()).reminders.length,1);
        const readInvoice=async()=> (await api.call({action:'billingInvoice',invoice:invoice.id},adminSession.cookie)).data;
        assert.equal((await readInvoice()).status,'partial');
        await tick(1);assert.equal((await readInvoice()).status,'overdue');
        await tick(3);
        await button(policy,'Refresh policy').click();await expect(policy).toContainText('grace · pending');
        await expect(policy).toContainText('Business active');
        await capture('grace',policy,admin,'Last grace day with pending reminders',settlementDir);
        const visible=()=>f.as('guest',async db=>(await db.query('select id from public.venues where id=$1',[prior.venue])).rowCount);
        assert.equal(await visible(),1);
        stage('suspend, fail provider, retry and reinstate');
        auth.server.failUpdateOnce=true;
        assert.equal((await tick(4)).failed,1);
        await button(policy,'Refresh policy').click();await expect(policy).toContainText('Business suspended · Auth failed');
        await capture('suspended',policy,admin,'Suspended after grace with retryable provider error',settlementDir);
        assert.equal(await visible(),0);
        const priorSession=await ownerContext.newPage();
        await priorSession.goto(url+'/business');
        await expect(priorSession.getByRole('heading',{name:'Account access unavailable'})).toBeVisible();
        await expect(priorSession.locator('.business-subscription')).toHaveCount(0);
        assert.equal((await api.call({action:'recordPayment',venue:prior.venue,booking:prior.booking,operation:randomUUID(),
          kind:'collection',amount:'1.00',method:'cash',reference:'DEMO denied'},owner.cookie)).status,403);
        assert.equal((await api.call({action:'billingInvoice',invoice:invoice.id},owner.cookie)).status,403);
        await assert.rejects(hold(f.admin,holdArgs({resource:prior.resource,start:'2030-01-07T06:30Z'})),{code:'BK404'});
        assert.equal((await tick(4)).synced,1);
        assert.equal((await tick(4)).synced,0);
        assert.equal((await state()).sync,'synced');
        assert.equal((await api.call({action:'login',email:owner.email,password:owner.password})).status,401);
        const manual=admin.locator('form').filter({has:button(admin,'Update status')});
        await manual.getByLabel('Business',{exact:true}).selectOption(owner.business);
        await manual.getByLabel('Status',{exact:true}).selectOption('active');
        await manual.getByLabel('Reason',{exact:true}).fill('DEMO reviewed exception');
        await button(manual,'Update status').click();
        await expect(admin.getByText('Status saved.',{exact:true})).toBeVisible();
        await tick(5);
        await button(policy,'Refresh policy').click();await expect(policy).toContainText('Business active · Auth synced');
        await expect(policy).toContainText('Reminders only');
        assert.equal((await state()).reminders.length,3);assert.equal(await visible(),1);
        await capture('reinstated',policy,admin,'Manual reinstatement survives the next evaluation',settlementDir);
        await priorSession.reload();
        await expect(priorSession.locator('.business-subscription')).toBeVisible();
        assert.equal((await api.signIn(owner.email,owner.password)).state,'business');
        assert.equal((await readInvoice()).balanceMinor,50000);
        assert.equal((await readInvoice()).history.length,3);
        assert.deepEqual(await history(),original);
        assert.equal((await f.admin.query('select from bookey_ops.subscription_invoices where business_id=$1',[owner.business])).rowCount,1);
        assert.deepEqual(errors,[]);t.diagnostic('Issued and reopened A4s reconciled. LKR 3,000 recorded, 500 outstanding. Auth retry and manual reinstatement verified. Prior venue receipt unchanged.');
      } catch(error) {
        if(process.env.GITHUB_ACTIONS==='true'){
          const location=error.stack?.match(/subscription-browser\.test\.mjs:(\d+):/);
          const reasons=Array.isArray(error.actual)?error.actual.filter(issue=>typeof issue==='string' && /^(split currency in |text outside )[a-z ]+$/.test(issue)):[];
          console.log('::error file=tests/integration/subscription-browser.test.mjs,line='+(location?.[1]??1)+
            ',title=Invoice '+layout+' '+theme+'::'+phase+(reasons.length?' — '+reasons.join(', '):''));
        }
        throw error;
      } finally { clearTimeout(deadline); await browser.close(); await f.admin.query('drop role if exists '+jobLogin); }
    },auth.bindings));
  }));
}

if (!requested || requested === 'mobile-dark') {
  test('successful plan creation survives a failed catalogue refresh without duplicating its revision', {timeout:60000}, async () => withTestDatabase(async f => {
    await migrateAndSeed(f.admin);
    await f.admin.query('grant bookey_portal to ' + f.login);
    await withMockAuth(f.admin, auth => productionServer(f.apiConfig, '', async url => {
      const browser = await chromium.launch({executablePath:chromiumPath(), timeout:15000});
      try {
        const page = await browser.newPage({viewport:{width:360,height:800}, reducedMotion:'reduce'});
        page.setDefaultTimeout(10000);
        page.setDefaultNavigationTimeout(15000);
        const pageErrors = [];
        page.on('pageerror', error => pageErrors.push(error.name));
        await page.goto(url + '/admin');
        await page.getByLabel('Email',{exact:true}).fill(auth.email);
        await page.getByLabel('Password',{exact:true}).fill(auth.password);
        await page.getByRole('button',{name:'Sign in',exact:true}).click();

        const workspace = page.locator('.subscription-admin');
        await workspace.locator(':scope > summary').click();
        const editor = workspace.getByRole('region',{name:'Monthly plan editor'});
        await expect(editor.getByText('No monthly plans have been configured.')).toBeVisible();
        const selector = editor.getByLabel('Plan to edit',{exact:true});
        const price = editor.getByLabel('Monthly price (LKR)',{exact:true});
        const create = editor.getByRole('button',{name:'Create monthly plan',exact:true});
        const refresh = workspace.getByRole('button',{name:'Refresh plans',exact:true});
        const saved = editor.getByText('Plan version 1 saved.',{exact:true});
        const errorText = 'The plan list is temporarily unavailable.';
        const readFailure = workspace.getByRole('alert').filter({hasText:errorText});
        const actions = [];
        let failNextRead = true;
        await page.route('**/api/portal', async route => {
          const {action} = route.request().postDataJSON();
          if (action === 'saveBillingPlan' || action === 'billingPlans') actions.push(action);
          if (action === 'billingPlans' && failNextRead) {
            failNextRead = false;
            return route.fulfill({status:503, json:{error:errorText}});
          }
          return route.continue();
        });

        async function submitNew(name, amount) {
          await editor.getByLabel('Plan name',{exact:true}).fill(name);
          await editor.getByLabel('Effective month',{exact:true}).fill('2030-01');
          await price.fill(amount);
          await editor.getByLabel('Days from issue to due date').fill('7');
          await editor.getByLabel('Grace days after due date').fill('3');
          await create.click();
          await expect(saved).toBeVisible();
        }
        const rows = async () => (await f.admin.query(
          'select p.id, v.name, v.revision, v.monthly_minor from bookey_ops.subscription_plans p ' +
          'left join bookey_ops.subscription_plan_versions v on v.plan_id=p.id order by v.name, v.revision'
        )).rows;

        await submitNew('DEMO First monthly plan','3500.00');
        assert.deepEqual(actions,['saveBillingPlan']);
        const first = await rows();
        assert.equal(first.length,1);
        const planId = first[0].id;
        assert.deepEqual(first[0],{id:planId,name:'DEMO First monthly plan',revision:1,monthly_minor:350000});
        await expect(selector).toHaveValue(planId);
        await expect(create).toHaveCount(0);
        await expect(price).toHaveValue('3500.00');

        await refresh.click();
        await expect(readFailure).toBeVisible();
        await expect(saved).toBeVisible();
        await expect(selector).toHaveValue(planId);
        await expect(editor.getByRole('button',{name:'Save plan version',exact:true})).toBeVisible();
        await expect(price).toHaveValue('3500.00');
        await refresh.click();
        await expect(readFailure).toHaveCount(0);
        await expect(selector).toHaveValue(planId);
        await expect(price).toHaveValue('3500.00');
        assert.deepEqual(actions,['saveBillingPlan','billingPlans','billingPlans']);
        assert.deepEqual(await rows(),first);

        await selector.selectOption('');
        await expect(create).toBeVisible();
        await expect(price).toHaveValue('');
        await submitNew('DEMO Second monthly plan','4200.00');
        const second = await rows();
        assert.equal(second.length,2);
        assert.deepEqual(second[0],first[0]);
        assert.notEqual(second[1].id,planId);
        assert.deepEqual(second[1],{id:second[1].id,name:'DEMO Second monthly plan',revision:1,monthly_minor:420000});
        await expect(selector).toHaveValue(second[1].id);
        assert.deepEqual(actions,['saveBillingPlan','billingPlans','billingPlans','saveBillingPlan']);
        assert.deepEqual(pageErrors,[]);
      } finally {
        await browser.close();
      }
    },auth.bindings));
  }));
}
