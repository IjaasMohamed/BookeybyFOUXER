// Test-process preloader only. It never forwards an external HTTP request.
import {appendFileSync,readFileSync} from 'node:fs';
import {basename,dirname,join} from 'node:path';
import {tmpdir} from 'node:os';

const directory=process.env.BOOKEY_TEST_PREVIEW_IO;
if(!directory||dirname(directory)!==tmpdir()||!/^bookey-preview-[a-zA-Z0-9]+$/.test(basename(directory)))
 throw Error('Disposable preview fixture directory required');
const nativeFetch=globalThis.fetch;
globalThis.fetch=async(input,init)=>{
 const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
 if(url.href==='https://api.resend.com/emails'){
  const request=new Request(input,init),body=await request.json();
  const validRequest=request.method==='POST'
   &&request.headers.get('Authorization')==='Bearer re_fixture_key_not_real'
   &&/^bookey-guest-code\/[a-f0-9-]{36}$/.test(request.headers.get('Idempotency-Key')??'')
   &&body.from==='Bookey <sender@example.test>'
   &&Array.isArray(body.to)&&body.to.length===1&&body.to[0]==='controlled@example.test'
   &&typeof body.text==='string'&&/ is \d{6}\./.test(body.text);
  // No recipient, OTP, cookie, provider receipt or credential is written to fixture diagnostics.
  appendFileSync(join(directory,'events.jsonl'),JSON.stringify({event:'attempt',validRequest})+'\n');
  if(!validRequest)throw Error('Synthetic outbound contract failed');
  const {mode}=JSON.parse(readFileSync(join(directory,'control.json'),'utf8'));
  if(mode==='network_failure')throw Error('Synthetic uncertain delivery');
  if(mode==='http_failure')return new Response('Synthetic private provider response',{status:500});
  if(mode==='invalid_receipt')return Response.json({unexpected:'synthetic-private-receipt'});
  if(mode!=='success')throw Error('Unknown synthetic mode');
  return Response.json({id:'synthetic-provider-receipt'});
 }
 if(['127.0.0.1','localhost','[::1]'].includes(url.hostname))return nativeFetch(input,init);
 throw Error('Synthetic preview fixture blocks external HTTP');
};
