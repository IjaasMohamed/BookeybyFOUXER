import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {chromium,expect} from '@playwright/test';
import {createClient} from '@supabase/supabase-js';
import {chromiumPath} from '../../scripts/chromium.mjs';
import {fields} from '../db/portal-helpers.mjs';
import {actors,id} from '../db/policy-matrix.mjs';
import {withTestDatabase,migrateAndSeed} from '../db/fixture.mjs';
import {withMockAuth} from './mock-auth.mjs';
import {productionServer} from './production-server.mjs';
import {invoicePortal} from './subscription-portal.mjs';
import {capture} from './platform-capture.mjs';

const business=id(1,1);
const press=(page,name)=>page.getByRole('button',{name,exact:true}).press('Enter');
const snap=(page,name)=>capture(page,'.authenticator',name,process.env.BOOKEY_AUTH_CAPTURE);
test('WO06B-4 production portal with disposable PostgreSQL and MockAuth',{timeout:150000},async t=>withTestDatabase(async f=>{
 await migrateAndSeed(f.admin);
 await f.admin.query('grant bookey_portal to '+f.login);
 await withMockAuth(f.admin,auth=>productionServer(f.apiConfig,'',async url=>{
  const api=invoicePortal(url);
  const signIn=async email=>(await api.signIn(email,auth.password)).cookie;
  const call=async(cookie,body,status=200)=>{
   const r=await api.call(body,cookie);assert.equal(r.status,status,body.action+' returned '+r.status);
   return r;
  };
  const admin=await signIn(auth.email);
  const browser=await chromium.launch({executablePath:chromiumPath()});
  const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce'});
  const page=await context.newPage();page.setDefaultTimeout(8000);
  const code=page.getByLabel('Authenticator code',{exact:true});
  const security=page.locator('summary').filter({hasText:'Account security'});
  const login=async email=>{
   await page.getByLabel('Email',{exact:true}).fill(email);
   await page.getByLabel('Password',{exact:true}).fill(auth.password);
   await press(page,'Sign in');
  };
  const verify=async(button,valid=true)=>{
   // No Playwright traces or code-bearing assertion arguments.
   const value=auth.server.code();
   await code.fill(valid?value:String(Number(value)-1).padStart(6,'0')).catch(()=>{throw Error('Code field unavailable');});
   await press(page,button);
  };
  try{
   await t.test('a failed password rotation leaves the issued account and audit retryable',async()=>{
    const email='issued@example.invalid',business=randomUUID();
    const issued=await call(admin,{action:'register',business,fields:{...fields,email},operation:randomUUID()});
    const password=issued.data.password;
    const temp=await api.signIn(email,password);
    assert.equal(temp.state,'change');
    const change={action:'change',email,password,next:randomUUID()};
    const count=async()=>(await f.admin.query("select id from bookey_ops.audit where business_id=$1 and event='password changed'",[business])).rowCount;
    auth.server.failUpdateOnce=true;
    await call(temp.cookie,change,503);assert.equal(await count(),0);
    assert.equal((await call(temp.cookie,{action:'session'})).data.state,'change');
    await call(temp.cookie,change);assert.equal(await count(),1);
   });
   await t.test('optional business setup, current assurance, reload and deliberate removal',async()=>{
    const email='tenant@example.invalid',old=await signIn(email);
    await page.goto(url+'/business');await login(email);
    const venue=page.getByLabel('Selected venue');
    await expect(venue).toBeVisible();
    await security.press('Enter');await press(page,'Set up authenticator');
    await expect(code).toBeFocused();
    await snap(page,'setup');
    await press(page,'Cancel setup');
    await expect(page.locator('.authenticator')).toContainText('Off ·');
    await call(old,{action:'workspace'});
    await press(page,'Set up authenticator');await expect(code).toBeFocused();
    await verify('Verify and turn on',false);
    await expect(page.locator('.authenticator [role=alert]')).toContainText('incorrect or expired');
    await expect(code).toBeFocused();await expect(code).toHaveValue('');
    await verify('Verify and turn on');
    await expect(page.locator('.authenticator')).toContainText('On ·');
    await expect(page.locator('[data-sensitive]')).toHaveCount(0);
    await snap(page,'enabled');
    assert.deepEqual((await call(old,{action:'session'})).data,{state:'challenge'});
    for(const action of ['workspace','setup','media','businessUpdates','billingInvoice'])
      await call(old,{action,business,aal:'aal2'},403);
    await call(old,{action:'authenticator',step:'remove'},403);
    const headers={cookie:old,origin:url};
    for(const path of ['/business/invoices/'+randomUUID()+'/print','/api/portal/gallery/'+randomUUID()])
     assert.equal((await fetch(url+path,{headers})).status,403);
    assert.equal((await fetch(url+'/api/portal/media',{method:'POST',headers,body:new FormData()})).status,403);
    assert.equal(auth.server.storageWrites??0,0);
    await press(page,'Sign out');await login(email);
    await expect(code).toBeFocused();await page.reload();await expect(code).toBeFocused();
    await expect(venue).toHaveCount(0);await snap(page,'challenge');
    await verify('Verify and continue',false);
    await expect(page.locator('.authenticator [role=alert]')).toBeVisible();
    await verify('Verify and continue');await expect(venue).toBeVisible();
    await security.press('Enter');await press(page,'Remove authenticator');
    await snap(page,'removal');await press(page,'Keep authenticator');
    await press(page,'Remove authenticator');await press(page,'Confirm removal');
    await login(email);await expect(venue).toBeVisible();
    await security.press('Enter');await expect(page.locator('.authenticator')).toContainText('Off ·');
    await press(page,'Sign out');
   });
   await t.test('signed-in challenge preserves the real administrator and read-only target',async()=>{
    await page.goto(url+'/admin');await login(auth.email);
    await security.press('Enter');await press(page,'Set up authenticator');
    await verify('Verify and turn on');
    await expect(page.locator('.authenticator')).toContainText('On ·');
    await call(admin,{action:'businesses'},403);
    await page.locator('.platform-access').getByText('Read-only business view',{exact:true}).press('Enter');
    await page.getByLabel('Business to view').selectOption(business);
    await page.getByLabel('Reason for viewing').fill('DEMO support');
    await press(page,'Start read-only view');
    const banner=page.locator('.view-banner');
    await expect(banner).toContainText('Lantern Courts');
    await press(page,'Sign out');await login(auth.email);
    await expect(code).toBeFocused();await page.reload();await expect(code).toBeFocused();
    await expect(banner).toHaveCount(0);await call(admin,{action:'businessView',day:'2030-01-07'},403);
    await verify('Verify and continue');await expect(banner).toContainText('Lantern Courts');
    await expect(security).toHaveCount(0);
    const current=await page.context().cookies();
    const cookie='bookey_portal='+current.find(c=>c.name==='bookey_portal').value;
    await call(cookie,{action:'authenticator',step:'remove'},403);
    await call(cookie,{action:'assignPlatform'},403);
    await press(page,'Exit view');await expect(security).toBeVisible();
    const audit=(await f.admin.query("select actor,action from bookey_ops.platform_events where business_id=$1 order by recorded_at",[business])).rows;
    assert.ok(audit.length===2&&audit.every(row=>row.actor===actors.admin));
   });
   await t.test('an entitlement withdrawn during verification cannot be restored by the new token',async()=>{
    const current=await page.context().cookies();
    const root='bookey_portal='+current.find(c=>c.name==='bookey_portal').value;
    const key=auth.bindings;
    assert.equal(new URL(key.NEXT_PUBLIC_SUPABASE_URL).hostname,'127.0.0.1');
    const sdk=createClient(key.NEXT_PUBLIC_SUPABASE_URL,key.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
    const email='finance@example.invalid',user=randomUUID();
    const r=await sdk.auth.admin.createUser({id:user,email,password:auth.password,email_confirm:true});
    assert.ok(!r.error);
    const grant=(role,revision)=>call(root,{action:'assignPlatform',role,user,email,revision,operation:randomUUID(),reason:'DEMO rotation'});
    await grant('finance',0);
    const login=await signIn(email);
    await call(login,{action:'authenticator',step:'start'});
    const verify=c=>call(c,{action:'authenticator',step:'verify',code:auth.server.code()});
    const elevated=(await verify(login)).headers.get('set-cookie').split(';')[0];
    await call(elevated,{action:'financeBusinesses'});
    const pending=await signIn(email);
    auth.server.beforeVerified=()=>grant('revoked',1);
    const result=await verify(pending);
    assert.equal(result.data.state,'denied');
    await call(elevated,{action:'financeBusinesses'},403);
    await f.admin.query("update auth.sessions set not_after=now()-interval '1 minute' where user_id=$1",[user]);
    await call(elevated,{action:'session'},401);
    assert.ok((await f.admin.query("select actor from bookey_ops.platform_events where action='role revoked'")).rows[0].actor===actors.admin);
   });
  }finally{await browser.close();}
 },auth.bindings));
}));
