// Only disposable containers on a private network. No inherited service bindings or published ports.
import {spawn,execFileSync} from 'node:child_process';
import {randomBytes,createHmac} from 'node:crypto';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import pg from 'pg';
import {createClient} from '@supabase/supabase-js';
import {migrateAndSeed} from '../db/fixture.mjs';
import {invoicePortal} from './subscription-portal.mjs';
import {productionServer} from './production-server.mjs';

const image='supabase/gotrue@sha256:142266ae24accd46cc211d17dae89efa763c0e954f10cb43ca5a31f3c91d30cc';
const postgres='supabase/postgres@sha256:0b64586fb84124b9070525a6528616594a1aa84a75d84cd4c3d43acc8de3ba92';
const random=()=>randomBytes(32).toString('hex');
const name='bookey-mfa-'+random().slice(0,12),auth=name+'-auth',db=name+'-db';
const secret=random(),password=random(),runtime=random();
const docker=(args,env={})=>execFileSync('docker',args,{env:{...process.env,...env},stdio:['ignore','pipe','pipe'],timeout:60000}).toString().trim();
const start=(container,image,env)=>docker(['run','--detach','--log-driver=none','--network',name,'--name',container,
 ...Object.keys(env).flatMap(k=>['-e',k]),image],env);
const clients=[];
async function bridge(host,port,http=false){
 const server=createServer(socket=>{
  const child=spawn('docker',['exec','-i',auth,'nc',host,String(port)],{stdio:['pipe','pipe','ignore']});
  child.stdout.pipe(socket);
  child.stdin.on('error',()=>socket.destroy());
  socket.on('error',()=>socket.destroy());
  socket.on('close',()=>child.kill());
  if(http)socket.once('data',chunk=>{
   // Strip the Supabase gateway prefix. Keep request bodies out of diagnostics.
   child.stdin.write(chunk.toString().replace(' /auth/v1/',' /').replace(/connection: keep-alive/i,'connection: close'));
   socket.pipe(child.stdin);
  });
  else socket.pipe(child.stdin);
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 clients.push(server);return server.address().port;
}
function serviceKey(){
 const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
 const content=encode({alg:'HS256',typ:'JWT'})+'.'+encode({role:'service_role',exp:Math.floor(Date.now()/1000)+900});
 return content+'.'+createHmac('sha256',secret).update(content).digest('base64url');
}
async function ready(check){
 for(let i=0;i<60;i++){try{if(await check())return;}catch{}await delay(500);}
 throw Error('Readiness failed');
}
// RFC 6238 simulation for this process's disposable authenticator only.
function at(key,offset=0){
 const bits=Array.from(key.replace(/=+$/,''),c=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0')).join('');
 const buffer=Buffer.from(bits.match(/.{8}/g).map(b=>parseInt(b,2)));
 const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)+offset));
 const mac=createHmac('sha1',buffer).update(counter).digest();
 return String((mac.readUInt32BE(mac[19]&15)&0x7fffffff)%1000000).padStart(6,'0');
}
let stage='network',admin;
try{
 docker(['network','create','--internal',name]);
 stage='database';
 start(db,postgres,{POSTGRES_PASSWORD:password,POSTGRES_DB:'postgres',JWT_SECRET:secret,JWT_EXP:'3600'});
 const sql=text=>docker(['exec',db,'psql','-U','supabase_admin','-d','postgres','-XAtq','-v','ON_ERROR_STOP=1','-c',text]);
 await ready(()=>sql("select count(*) from pg_roles where rolname='supabase_auth_admin'")==='1'&&docker(['exec',db,'pg_isready','-h','127.0.0.1']).includes('accepting'));
 docker(['exec','-i',db,'sh','-c',`printf "alter role supabase_auth_admin password '%s'; alter role supabase_admin password '%s';" "$POSTGRES_PASSWORD" "$POSTGRES_PASSWORD" | psql -Xq -v ON_ERROR_STOP=1 -U supabase_admin postgres`]);
 stage='auth';
 start(auth,image,{GOTRUE_API_HOST:'0.0.0.0',GOTRUE_API_PORT:'9999',API_EXTERNAL_URL:'http://localhost:9999',
  GOTRUE_DB_DRIVER:'postgres',GOTRUE_DB_DATABASE_URL:'postgres://supabase_auth_admin:'+password+'@'+db+':5432/postgres?sslmode=disable',
  GOTRUE_SITE_URL:'http://localhost',GOTRUE_JWT_SECRET:secret,GOTRUE_JWT_EXP:'3600',GOTRUE_JWT_AUD:'authenticated',
  GOTRUE_JWT_ADMIN_ROLES:'service_role',GOTRUE_JWT_DEFAULT_GROUP_NAME:'authenticated',GOTRUE_DISABLE_SIGNUP:'true',
  GOTRUE_EXTERNAL_EMAIL_ENABLED:'true',GOTRUE_MFA_TOTP_ENROLL_ENABLED:'true',GOTRUE_MFA_TOTP_VERIFY_ENABLED:'true'});
 await ready(()=>docker(['exec',auth,'wget','-Y','off','-qO-','http://127.0.0.1:9999/health']).includes('2.199.0'));
 console.log('PASS internal network, Auth v2.199.0',image.split('@')[1]);
 stage='schema';
 const config={host:'127.0.0.1',port:await bridge(db,5432),database:'postgres',user:'supabase_admin',password,connectionTimeoutMillis:5000};
 admin=new pg.Client(config);await admin.connect();
 await migrateAndSeed(admin,{seedDemo:false});
 await admin.query("create role portal_test login noinherit password '"+runtime+"';grant bookey_portal to portal_test");
 stage='provision';
 const endpoint='http://127.0.0.1:'+await bridge('127.0.0.1',9999,true);
 const key=serviceKey();
 const sdk=createClient(endpoint,key,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
 const email='operator@example.invalid',pass=random();
 const result=await sdk.auth.admin.createUser({email,password:pass,email_confirm:true});
 if(result.error||!result.data.user)throw Error();
 admin.on('error',()=>{});
 await admin.query('insert into public.platform_admins(user_id,is_demo) values($1,true)',[result.data.user.id]);
 stage='portal';
 await productionServer({...config,user:'portal_test',password:runtime},'',async url=>{
  const api=invoicePortal(url);
  let cookie;
  const call=async(action,fields={},expected=200)=>{
   const result=await api.call({action,...fields},cookie);
   if(result.status!==expected){
    console.error('Unexpected portal status',action,result.status);
    throw Error();
   }
   cookie=result.headers.get('set-cookie')?.split(';')[0]??cookie;
   return result.data;
  };
  const factor=(step,code,status)=>call('authenticator',{step,code},status);
  const login=async expected=>{
   const signed=await call('login',{email,password:pass});
   if(signed.state!==expected){console.error('Unexpected account state');throw Error();}
  };
  stage='password login';
  await login('admin');stage='read';await call('businesses');
  stage='cancel';
  await factor('start');await factor('cancel');
  if((await call('session')).security!=='off')throw Error();
  console.log('PASS password workspace and cancelled setup');
  stage='enroll';
  const setup=await factor('start');
  if(!setup.uri.startsWith('otpauth:')||!setup.secret)throw Error();
  stage='expired code';
  await factor('verify',at(setup.secret,-10),403);
  stage='activation';
  if((await factor('verify',at(setup.secret))).security!=='on')throw Error();
  await call('businesses');
  console.log('PASS expired code denied, verified enrollment, administrator workspace');
  stage='challenge';
  await call('logout');await login('challenge');
  if((await call('session')).state!=='challenge')throw Error();
  await call('businesses',{},403);await factor('remove',undefined,403);
  console.log('PASS renewed sign-in requires challenge and denies password-only access and removal');
  await delay(31000-Date.now()%30000);
  stage='verification';
  if((await factor('verify',at(setup.secret))).state!=='admin')throw Error();
  await call('businesses');
  stage='removal';
  await factor('remove');await login('admin');await call('businesses');
  console.log('PASS new verification, intended workspace, deliberate removal and password sign-in');
  stage='issued account';
  const owner=await api.register(cookie,'First Courts','owner@example.invalid');
  cookie=owner.cookie;
  stage='business enrollment';
  const second=await factor('start');
  if((await factor('verify',at(second.secret))).state!=='business')throw Error();
  await call('logout');
  if((await call('login',{email:owner.email,password:owner.password})).state!=='challenge')throw Error();
  await call('workspace',{},403);
  await delay(31000-Date.now()%30000);
  stage='business challenge';
  if((await factor('verify',at(second.secret))).state!=='business')throw Error();
  const rows=await call('workspace');
  if(rows.length!==1||rows[0].id!==owner.business)throw Error();
  await factor('remove');
  console.log('PASS issued owner, forced change, enrollment, challenge, own workspace only and removal');
 },{NEXT_PUBLIC_SUPABASE_URL:endpoint,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:random(),SUPABASE_SECRET_KEY:key});
} catch(e){
 console.error('FAIL',stage,e.stack?.match(/subscription-portal.mjs:\d+/)?.[0]??'',Number.isInteger(e.actual)?e.actual:'',/^[A-Z0-9]{5}$/.test(e.code)?e.code:'',e.stack?.match(/authenticator-service.mjs:\d+/g)?.at(-1)??'');
 process.exitCode=1;
}finally{
 await admin?.end().catch(()=>{});
 for(const server of clients)server.close();
 for(const container of [auth,db])try{docker(['rm','-fv',container]);}catch{}
 try{docker(['network','rm',name]);}catch{}
}
