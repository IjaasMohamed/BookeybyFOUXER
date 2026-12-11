import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {migrateAndSeed,withTestDatabase} from '../db/fixture.mjs';
import {installClock} from '../db/booking-helpers.mjs';
import {productionServer} from './production-server.mjs';

test('controlled preview guest-code route with real PostgreSQL and no external network',async t=>withTestDatabase(async({admin,login,apiConfig})=>{
 await migrateAndSeed(admin);await installClock(admin);await admin.query('grant bookey_gateway to '+login);
 const directory=await mkdtemp(join(tmpdir(),'bookey-preview-'));
 t.after(()=>rm(directory,{recursive:true,force:true}));
 const control=mode=>writeFile(join(directory,'control.json'),JSON.stringify({mode}));
 const events=async()=>{try{return (await readFile(join(directory,'events.jsonl'),'utf8')).trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));}catch(error){if(error.code==='ENOENT')return [];throw error;}};
 async function reset(mode='success'){
  await admin.query('truncate bookey_private.guest_challenges,bookey_private.request_limits');
  await writeFile(join(directory,'events.jsonl'),'');await control(mode);
 }
 const bindings={
  BOOKEY_EMAIL_PROVIDER:'resend-preview',VERCEL:'1',VERCEL_ENV:'preview',
  BOOKEY_EMAIL_RESEND_API_KEY:'re_fixture_key_not_real',BOOKEY_EMAIL_FROM:'sender@example.test',
  BOOKEY_EMAIL_PREVIEW_RECIPIENT:'Controlled@Example.test',BOOKEY_MOCK_MAILBOX:'',
  BOOKEY_TEST_PREVIEW_IO:directory,
  NODE_OPTIONS:[process.env.NODE_OPTIONS??'','--import='+new URL('./preview-fetch-fixture.mjs',import.meta.url).href].filter(Boolean).join(' '),
 };
 async function post(url,email='CONTROLLED@example.test'){
  const response=await fetch(url+'/api/guest-code',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({email,phone:'+94700000000'})});
  return {response,body:await response.json()};
 }
 async function count(){return Number((await admin.query('select count(*) from bookey_private.guest_challenges')).rows[0].count);}
 await reset();
 await productionServer(apiConfig,'',async url=>{
  await t.test('disallowed recipient creates no challenge and makes no provider attempt',async()=>{
   await reset();const result=await post(url,'other@example.test');
   assert.equal(result.response.status,503);assert.deepEqual(result.body,{error:'verification_unavailable'});
   assert.equal(result.response.headers.get('set-cookie'),null);
   assert.equal(await count(),0);assert.deepEqual(await events(),[]);
  });
  await t.test('allowed recipient gets proof and cookie, with no OTP or provider receipt in HTTP',async()=>{
   await reset();const result=await post(url);
   assert.equal(result.response.status,200);assert.deepEqual(Object.keys(result.body),['proof']);
   assert.equal(/^[a-f0-9-]{36}$/.test(result.body.proof),true);
   assert.equal(result.response.headers.get('cache-control'),'no-store');
   const cookie=result.response.headers.get('set-cookie')??'';
   assert.equal(/^bookey_guest=[a-f0-9]{64}; Path=\/api; HttpOnly; SameSite=Strict; Max-Age=86400$/.test(cookie),true);
   assert.equal(await count(),1);assert.deepEqual(await events(),[{event:'attempt',validRequest:true}]);
   const stored=(await admin.query('select code_hash,session_hash,email_hash,phone_hash,attempts,hold_key from bookey_private.guest_challenges')).rows[0];
   assert.equal(['code_hash','session_hash','email_hash','phone_hash'].every(name=>/^[a-f0-9]{64}$/.test(stored[name])),true);
   assert.equal(stored.attempts,0);assert.equal(stored.hold_key,null);
  });
  for(const mode of ['network_failure','http_failure','invalid_receipt'])await t.test(mode+' keeps the real resend cooldown after503',async()=>{
   await reset(mode);const failed=await post(url);
   assert.equal(failed.response.status,503);assert.deepEqual(failed.body,{error:'verification_unavailable'});
   assert.equal(failed.response.headers.get('retry-after'),'60');assert.equal(failed.response.headers.get('set-cookie'),null);
   assert.equal(await count(),1);assert.deepEqual(await events(),[{event:'attempt',validRequest:true}]);
   const retry=await post(url);
   assert.equal(retry.response.status,429);assert.deepEqual(retry.body,{error:'resend_later'});
   assert.equal(retry.response.headers.get('retry-after'),'60');assert.equal(retry.response.headers.get('set-cookie'),null);
   assert.equal(await count(),1);assert.deepEqual(await events(),[{event:'attempt',validRequest:true}]);
   await admin.query("update bookey_test_meta.clock set at=at+interval '1 minute'");await control('success');
   const renewed=await post(url);
   assert.equal(renewed.response.status,200);assert.deepEqual(Object.keys(renewed.body),['proof']);
   assert.deepEqual(await events(),[{event:'attempt',validRequest:true},{event:'attempt',validRequest:true}]);
  });
 },bindings);
 const disabled=[
  ['Production',{VERCEL_ENV:'production'}],
  ['mixed mailbox',{BOOKEY_MOCK_MAILBOX:join(tmpdir(),'bookey-mail-fixture')}],
  ['missing key',{BOOKEY_EMAIL_RESEND_API_KEY:''}],
  ['missing sender',{BOOKEY_EMAIL_FROM:''}],
  ['missing recipient',{BOOKEY_EMAIL_PREVIEW_RECIPIENT:''}],
  ['unselected mode with preview bindings',{BOOKEY_EMAIL_PROVIDER:''}],
 ];
 for(const [name,overrides] of disabled)await t.test(name+' fails closed before PostgreSQL issue/send',async()=>{
  await reset();
  await productionServer(apiConfig,'',async url=>{
   const result=await post(url);
   assert.equal(result.response.status,503);assert.deepEqual(result.body,{error:'verification_unavailable'});
   assert.equal(result.response.headers.get('set-cookie'),null);
   assert.equal(await count(),0);assert.deepEqual(await events(),[]);
  },{...bindings,...overrides});
 });
}));
