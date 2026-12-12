import {assertSubscriptionOutcome} from './hosted-channel-check.ts';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {createClient} from '@supabase/supabase-js';
import {inspect,versions,stagingClient} from './hosted-preflight.mjs';

// Explicit hosted transport check. It emits two private synthetic messages and writes no application rows.
const required=['STAGING_DATABASE_URL','NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'BOOKEY_DEMO_A_EMAIL','BOOKEY_DEMO_A_PASSWORD','BOOKEY_DEMO_B_EMAIL','BOOKEY_DEMO_B_PASSWORD'];
async function main(){
  const missing=required.filter(k=>!process.env[k]);
  if(missing.length){console.log('Hosted transport checks NOT RUN · missing '+missing.join(', '));return 2;}
  const expected=await versions(),clients=[];
  let db;
  let step='migration history';
  try{
    db=stagingClient(process.env.STAGING_DATABASE_URL,'bookey-hosted-verification');await db.connect();const preflight=await inspect(db,expected);
    if(!preflight.aligned||preflight.recordedVersions.length!==expected.length||preflight.expiryJobs!==1||!preflight.auth||!preflight.broadcast)
      throw Error();
    step='expiry worker execution';
    const runs=await db.query(`select 1 from cron.job j join cron.job_run_details d using(jobid)
      where j.jobname='bookey-expire-holds' and d.status='succeeded' and d.end_time>now()-interval '10 minutes' limit 1`);
    if(!runs.rowCount)throw Error();
    console.log('Hosted migration history and recent successful expiry job verified');
    step='synthetic Auth and tenant identity';
    const sessions=[];
    for(const alias of ['A','B']){
      const email=process.env['BOOKEY_DEMO_'+alias+'_EMAIL'];
      // Verify demo provenance before submitting any password.
      const found=await db.query(`select a.user_id,a.business_id,v.id as venue,r.id as resource from bookey_ops.accounts a
        join public.businesses b on b.id=a.business_id join public.business_members m on m.business_id=b.id and m.user_id=a.user_id
        join public.venues v on v.business_id=b.id join public.resources r on r.venue_id=v.id
        where a.email=lower($1) and a.phase='ready' and b.status='active' and b.approval='approved'
        and m.enabled and not m.lifecycle_blocked and b.is_demo and m.is_demo and v.is_demo and r.is_demo order by v.id,r.id limit 1`,[email]);
      if(!found.rowCount)throw Error();
      const client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
        {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
      clients.push(client);
      const login=await client.auth.signInWithPassword({email,password:process.env['BOOKEY_DEMO_'+alias+'_PASSWORD']});
      if(login.error||login.data.user?.id!==found.rows[0].user_id||!login.data.session)throw Error();
      const verified=await client.auth.getUser(login.data.session.access_token);
      if(verified.error||verified.data.user?.id!==found.rows[0].user_id)throw Error();
      await client.realtime.setAuth(login.data.session.access_token);
      const row=found.rows[0];
      const versioned=(await db.query("select to_regprocedure('bookey_private.inventory_topics(uuid)') is not null as enabled")).rows[0].enabled;
      const topic=versioned?(await db.query('select topic from bookey_private.inventory_topics($1) where recipient=$2',[row.venue,row.user_id])).rows[0]?.topic:'bookey:venue:'+row.venue;
      if(!topic)throw Error();
      sessions.push({...row,client,topic});
    }
    const [a,b]=sessions;
    if(a.user_id===b.user_id||a.venue===b.venue||a.business_id===b.business_id)throw Error();
    console.log('Hosted Auth verified for two distinct synthetic owners');
    step='private Broadcast';
    const event='bookey-smoke-'+randomUUID(),received=[];
    function listen(client,topic,label,expectDenial=false){
      return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error()),12000);
        const done=(fn,value)=>{clearTimeout(timer);fn(value);};
        client.channel(topic,{config:{private:true}})
          .on('broadcast',{event},m=>received.push([label,m.payload?.resource]))
          .subscribe((status,error)=>{
            try {
              assertSubscriptionOutcome(status,error?.message,expectDenial);
              done(resolve);
            } catch (cause) {
              done(reject,cause);
            }
          });
      });
    }
    await Promise.all([listen(a.client,a.topic,'A'),listen(b.client,b.topic,'B')]);
    await listen(b.client,a.topic,'foreign',true);
    for(const s of sessions)await db.query("select realtime.send(jsonb_build_object('resource',$1::uuid),$2,$3,true)",[s.resource,event,s.topic]);
    for(let n=0;n<30&&received.length<2;n++)await delay(200);
    await delay(800);
    if(received.some(([name])=>name==='foreign')||!received.some(([name,id])=>name==='A'&&id===a.resource)||
        !received.some(([name,id])=>name==='B'&&id===b.resource))throw Error();
    console.log('Private Broadcast delivered both own-venue events; zero foreign events');return 0;
  }catch{console.log('Hosted check incomplete · '+step+' failed or unavailable');return 1;}
  finally{
    for(const client of clients){await client.removeAllChannels().catch(()=>{});await client.auth.signOut({scope:'local'}).catch(()=>{});}
    await db?.end().catch(()=>{});
  }
}
process.exitCode=await main();
