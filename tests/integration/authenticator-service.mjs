// Only disposable containers on a private network. No inherited service bindings or published ports.
import {spawn,execFileSync} from 'node:child_process';
import {randomBytes,randomUUID,createHmac} from 'node:crypto';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import pg from 'pg';
import {createInterface} from 'node:readline';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {migrateAndSeed} from '../db/fixture.mjs';
import {invoicePortal} from './subscription-portal.mjs';
import {productionServer} from './production-server.mjs';

const image='supabase/gotrue@sha256:142266ae24accd46cc211d17dae89efa763c0e954f10cb43ca5a31f3c91d30cc';
const postgres='supabase/postgres@sha256:0b64586fb84124b9070525a6528616594a1aa84a75d84cd4c3d43acc8de3ba92';
const realtime='supabase/realtime@sha256:2474004957321cafbb5fb879590fec7f31b11047c9d509466f790dbf55884cdc';
const random=()=>randomBytes(32).toString('hex');
const name='bookey-mfa-'+random().slice(0,12),auth=name+'-auth',db=name+'-db';
const rt=name+'-rt';
const secret=random(),password=random(),runtime=random();
const docker=(args,env={})=>execFileSync('docker',args,{env:{...process.env,...env},stdio:['ignore','pipe','pipe'],timeout:60000}).toString().trim();
const start=(container,image,env)=>docker(['run','--detach','--log-driver=none','--network',name,'--name',container,
 ...(container===rt?['--network-alias','realtime-dev']:[]),...Object.keys(env).flatMap(k=>['-e',k]),image],env);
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
function serviceKey(role='service_role'){
 const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
 const content=encode({alg:'HS256',typ:'JWT'})+'.'+encode({role,exp:Math.floor(Date.now()/1000)+900});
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
 stage='realtime';
 sql('create schema if not exists _realtime authorization supabase_admin');
 start(rt,realtime,{PORT:'4000',DB_HOST:db,DB_PORT:'5432',DB_USER:'supabase_admin',DB_PASSWORD:password,DB_NAME:'postgres',
  DB_AFTER_CONNECT_QUERY:'SET search_path TO _realtime',DB_ENC_KEY:random().slice(0,16),API_JWT_SECRET:secret,
  SECRET_KEY_BASE:random()+random(),METRICS_JWT_SECRET:secret,ERL_AFLAGS:'-proto_dist inet_tcp +S 2:2',
  GEN_RPC_SOCKET_IP:'127.0.0.1',CLUSTER_STRATEGIES:'',RLIMIT_NOFILE:'10000',APP_NAME:'realtime',SEED_SELF_HOST:'true',
  RUN_JANITOR:'true',DISABLE_HEALTHCHECK_LOGGING:'true',RELEASE_COOKIE:random(),http_proxy:'',https_proxy:'',HTTP_PROXY:'',HTTPS_PROXY:''});
 await ready(()=>docker(['exec','-e','HEALTH',rt,'sh','-c',
  'curl --noproxy "*" -sSf -H "Authorization: Bearer $HEALTH" http://localhost:4000/api/tenants/realtime-dev/health'],
  {HEALTH:serviceKey('anon')}).includes('healthy')&&sql("select to_regclass('realtime.messages') is not null")==='t');
 console.log('PASS disposable Realtime',realtime.split('@')[1]);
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
  let cookie,version;
  const call=async(action,fields={},expected=200)=>{
   const result=await api.call({action,...fields},cookie);
   if(result.status!==expected){
    console.error('Unexpected portal status',action,result.status);
    throw Error();
   }
   cookie=result.headers.get('set-cookie')?.split(';')[0]??cookie;
   if(result.data?.version)version=result.data.version;
   return result.data;
  };
  const factor=(step,code,status)=>call('authenticator',{step,code,version},status);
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
  stage='delivery';
  await delivery(owner,call,factor,()=>cookie);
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
 console.error('FAIL',stage,e.stack?.match(/subscription-portal.mjs:\d+/)?.[0]??'',Number.isInteger(e.actual)?e.actual:'',/^[A-Z0-9]{5}$/.test(e.code)?e.code:'',e.stack?.match(/authenticator-service.mjs:\d+/g)?.at(0)??'');
 process.exitCode=1;
}finally{
 await admin?.end().catch(()=>{});
 for(const server of clients)server.close();
 for(const container of [rt,auth,db])try{docker(['rm','-fv',container]);}catch{}
 try{docker(['network','rm',name]);}catch{}
}

async function delivery(owner,call,factor,cookie){
 const {business}=owner;
 const setup=async(kind,venue,fields)=>(await call('setup',{business,kind,venue,resource:null,fields})).id;
 const venue=await setup('venue',null,{name:'DEMO Courts',slug:'demo-courts',city:'Kandy',kind:'sports',
  rules:'Synthetic fixture',published:'on',approval:'off',slot:'30',min:'1',max:'4',buffer:'0'});
 const resource=await setup('resource',venue,{name:'DEMO Court',kind:'court',sportId:'indoor-tennis',capacity:'4',listed:'on'});
 const ownerId=(await call('session')).actor;
 const email='scheduler@example.invalid',next=random();
 stage='staff invitation';
 const invitation=await call('staffChange',{business,operation:randomUUID(),command:{kind:'invite',email,
  assignments:[{venue,role:'scheduling'}],reason:'DEMO coverage'}});
 await call('login',invitation.credentials);
 await call('change',{...invitation.credentials,next});
 const login=()=>call('login',{email,password:next});
 const staff=(await login()).actor;
 const destination=async actor=>(await admin.query(
  'select topic from bookey_private.inventory_topics($1) where recipient=$2',[venue,actor])).rows[0].topic;
 stage='listener';
 docker(['cp',process.execPath,rt+':/tmp/node']);
 const listener=readFileSync(new URL('./occupancy-listener.mjs',import.meta.url),'utf8');
 docker(['exec',rt,'/tmp/node','--version']);
 const child=spawn('docker',['exec','-i',rt,'/tmp/node','--input-type=module','-e',listener],{stdio:['pipe','pipe','ignore']});
 child.stdin.on('error',()=>{});
 const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
 async function ask(message={}){
  child.stdin.write(JSON.stringify(message)+'\n');
  const timeout=AbortSignal.timeout(9000);
  const line=await Promise.race([lines.next(),once(timeout,'abort').then(()=>{throw Error();})]);
  const data=JSON.parse(line.value);
  if(data.error)throw Error();
  return data;
 }
 const expected={};
 async function join(label,topic,session=cookie()){
  stage='join '+label;
  const jwt=session.split('=')[1];
  const claims=JSON.parse(Buffer.from(jwt.split('.')[1],'base64url'));
  await admin.query('begin; set local role authenticated');
  await admin.query("select set_config('request.jwt.claims',$1,true),set_config('request.jwt.claim.sub',$2,true)",[claims,claims.sub]);
  const allowed=await admin.query('select bookey_private.can_receive($1) ok',[topic]);
  await admin.query('rollback');
  assert.ok(allowed.rows[0].ok);
  stage='socket '+label;
  const joined=await ask({who:label,label,topic,jwt,key:serviceKey('anon')});
  assert.equal(joined.join,'ok');
  expected[label]=0;
 }
 const sibling=await destination(ownerId);
 async function event(phase,recipient){
  stage='delivery '+phase;
  assert.ok(await destination(ownerId)===sibling);
  await admin.query('select bookey_private.publish_inventory($1,$2)',[venue,resource]);
  expected[recipient]++;expected.sibling++;
  for(let i=0;i<30;i++){
   await delay(150);
   if((await ask()).counts[recipient]===expected[recipient])break;
  }
  await delay(800);
  const receipt=await ask();
  assert.ok(receipt.connected);
  assert.deepEqual(receipt.counts,expected);
  console.log('PASS',phase,'all sockets open, cumulative occupancy counts',JSON.stringify(receipt.counts));
 }
 try{
  const original=await destination(staff);
  await join('sibling',sibling,owner.cookie);
  await join('initial',original);
  await event('password','initial');
  const pending=await factor('start');
  assert.ok(await destination(staff)===original);
  await event('pending','initial');
  await factor('verify',at(pending.secret));
  const current=await destination(staff);
  assert.ok(current!==original);
  await join('verified',current);
  await event('enrolled','verified');
  await factor('remove');
  assert.equal((await login()).state,'business');
  const after=await destination(staff);
  assert.ok(after!==original&&after!==current);
  await join('fresh',after);
  await event('removed','fresh');
 }finally{child.stdin.end();child.kill();}
 await call('logout');
 await call('login',{email:owner.email,password:owner.password});
}
