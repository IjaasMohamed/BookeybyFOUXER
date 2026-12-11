import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import {randomBytes} from 'node:crypto';

export async function productionServer(config, ingress, run, bindings={}) {
  const socket=createServer(); socket.listen(0,'127.0.0.1'); await once(socket,'listening');
  const {port}=socket.address(); await new Promise(resolve=>socket.close(resolve));
  const uri=new URL('postgresql://127.0.0.1');
  uri.hostname=config.host; uri.port=String(config.port); uri.pathname='/'+config.database;
  uri.username=config.user; uri.password=config.password;
  const bin=fileURLToPath(new URL('../../node_modules/next/dist/bin/next',import.meta.url));
  const child=spawn(process.execPath,[bin,'start','--hostname','127.0.0.1','--port',String(port)],{
    env:{...process.env,NEXT_PUBLIC_SUPABASE_URL:'',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'',SUPABASE_SECRET_KEY:'',BOOKEY_MOCK_MAILBOX:'',BOOKEY_BOOKING_DATABASE_URL:uri.href,BOOKEY_INGRESS_SECRET:ingress,
      BOOKEY_BOOKING_SECRET:randomBytes(32).toString('hex'),TURNSTILE_SECRET_KEY:'',NEXT_PUBLIC_TURNSTILE_SITE_KEY:'',...bindings,BOOKEY_PORTAL_DATABASE_URL:uri.href},
    stdio:'ignore',
  });
  const ended=once(child,'exit'); const url='http://127.0.0.1:'+port;
  try {
    let ready=false;
    for(let i=0;i<100;i++){
      if(child.exitCode!==null) throw Error('Production server exited before readiness');
      try {ready=(await fetch(url,{signal:AbortSignal.timeout(2000)})).ok;} catch {}
      if(ready) break; await delay(150);
    }
    assert.ok(ready,'Build the application with pnpm build before running HTTP tests');
    return await run(url);
  } finally {
    child.kill('SIGTERM');
    const forceStop=setTimeout(()=>child.kill('SIGKILL'),5000);
    try{await ended;}finally{clearTimeout(forceStop);}
  }
}
