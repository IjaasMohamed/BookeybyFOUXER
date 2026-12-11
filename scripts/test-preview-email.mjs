import test from 'node:test';
import assert from 'node:assert/strict';
import {previewEmailProvider} from '../src/lib/guest/preview-email.ts';

const env={
  BOOKEY_EMAIL_PROVIDER:'resend-preview', VERCEL:'1', VERCEL_ENV:'preview',
  BOOKEY_EMAIL_RESEND_API_KEY:'re_fixture_key_not_real',
  BOOKEY_EMAIL_FROM:'sender@example.test', BOOKEY_EMAIL_PREVIEW_RECIPIENT:'Controlled@Example.test',
};
const recipient='controlled@example.test';
const id='04c57aca-4770-4c81-8cd3-1ca8304f00f5';

test('preview adapter is fail-closed without explicit mode, one recipient, a sender and secret',()=>{
  for(const overrides of [
    {BOOKEY_EMAIL_PROVIDER:undefined}, {BOOKEY_EMAIL_PROVIDER:'mock'}, {VERCEL:undefined},
    {VERCEL_ENV:'production'}, {VERCEL_ENV:'development'}, {BOOKEY_MOCK_MAILBOX:'/tmp/never'},
    {BOOKEY_EMAIL_RESEND_API_KEY:undefined}, {BOOKEY_EMAIL_FROM:undefined},
    {BOOKEY_EMAIL_FROM:'bad\r\nBcc: other@example.test'}, {BOOKEY_EMAIL_PREVIEW_RECIPIENT:undefined},
    {BOOKEY_EMAIL_PREVIEW_RECIPIENT:'a@example.test,b@example.test'},
    {BOOKEY_EMAIL_PREVIEW_RECIPIENT:'a@example.invalid'},
  ]) assert.equal(previewEmailProvider({...env,...overrides}),null);
});

test('only configured recipient receives exact outbound request and challenge idempotency key',async()=>{
  let calls=0;
  const provider=previewEmailProvider(env,async(input,init)=>{
    calls++;
    assert.equal(input,'https://api.resend.com/emails');
    assert.equal(init.method,'POST');
    assert.equal(init.redirect,'error');
    assert.ok(init.signal instanceof AbortSignal);
    const headers=new Headers(init.headers);
    assert.equal(headers.get('Authorization'),'Bearer re_fixture_key_not_real');
    assert.equal(headers.get('Idempotency-Key'),'bookey-guest-code/'+id);
    const body=JSON.parse(init.body);
    assert.deepEqual(body.to,[recipient]);
    assert.equal(body.from,'Bookey <sender@example.test>');
    assert.match(body.text,/004009/);
    assert.match(body.text,/five minutes/);
    return Response.json({id:'fixture-provider-response'});
  });
  assert.ok(provider);
  assert.equal(provider.accepts(recipient),true);
  assert.equal(provider.accepts('other@example.test'),false);
  assert.equal(provider.accepts('controlled+other@example.test'),false);
  await provider.deliver(id,recipient,'004009');
  await assert.rejects(provider.deliver(id,'other@example.test','004009'),/^Error: verification_unavailable$/);
  await assert.rejects(provider.deliver('invalid',recipient,'004009'),/^Error: verification_unavailable$/);
  await assert.rejects(provider.deliver(id,recipient,'not-an-otp'),/^Error: verification_unavailable$/);
  assert.equal(calls,1);
});

test('provider errors and uncertain delivery are sanitized and never retried automatically',async()=>{
  const failures=[
    async()=>new Response('fixture could include private provider details',{status:429}),
    async()=>new Response('fixture private failure',{status:500}),
    async()=>new Response('broken provider response',{status:200}),
    async()=>Response.json({unexpected:true}),
    async()=>{throw new Error('fixture aborted request; do not disclose');},
  ];
  for(const fail of failures){
    let calls=0;
    const provider=previewEmailProvider(env,(...args)=>{calls++;return fail(...args);});
    assert.ok(provider);
    await assert.rejects(provider.deliver(id,recipient,'004009'),/^Error: verification_unavailable$/);
    assert.equal(calls,1);
  }
});
