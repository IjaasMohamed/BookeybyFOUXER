import {createServer} from 'node:http';
import {once} from 'node:events';
import {randomBytes,randomUUID,randomInt} from 'node:crypto';
import {actors} from '../db/policy-matrix.mjs';

// Loopback-only mock transport for the installed Supabase Auth client. Never write request bodies or tokens.
export async function withMockAuth(db,run) {
  const users=new Map(),sessions=new Map(),objects=new Map(),challenges=new Map();
  const secret=randomBytes(32).toString('hex'),publishable=randomBytes(24).toString('hex');
  const password=randomBytes(18).toString('hex'),email='platform@example.invalid';
  // Separate from the guest mailbox. No message leaves this process.
  const customerMail=new Map();
  const deliver=(user,type)=>{
    customerMail.set(user.email,{type,code:String(randomInt(100000,1000000)),expires:Date.now()+300000});
  };
  const records=[{id:actors.staff,email:'staff@example.invalid',password,app_metadata:{}},{id:actors.foreignOwner,email:'foreign@example.invalid',password,app_metadata:{}},{id:actors.admin,email,password,app_metadata:{}},{id:actors.owner,email:'tenant@example.invalid',password,app_metadata:{}}];
  for(const user of records) users.set(user.id,user);
  const visible=({id,email,app_metadata,factors,email_confirmed_at})=>({id,email,email_confirmed_at,app_metadata,factors,aud:'authenticated',role:'authenticated'});
  const server=createServer(async(req,res)=>{
    const send=(status,data)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data));};
    try {
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const path=new URL(req.url,'http://localhost').pathname;
      if(path.startsWith('/storage/v1/object/')){
        if(req.headers.apikey!==secret)return send(403,{message:'Denied'});
        const parts=path.slice('/storage/v1/object/'.length).split('/');
        if(parts[0]==='list'){
          const {prefix}=JSON.parse(Buffer.concat(chunks).toString());
          const base=parts[1]+'/'+prefix+'/';
          return send(200,[...objects.keys()].filter(k=>k.startsWith(base)).map(k=>({id:randomUUID(),name:k.slice(base.length)})));
        }
        if(parts[0]==='sign'){
          const {paths,expiresIn}=JSON.parse(Buffer.concat(chunks).toString());
          if(expiresIn!==60)return send(400,{message:'Invalid lifetime'});
          return send(200,paths.filter(p=>objects.has(parts[1]+'/'+p)).map(p=>({path:p,signedURL:'/object/mock/'+p,error:null})));
        }
        if(parts.length===3&&['bookey-venue-media','bookey-registration','bookey-transfers'].includes(parts[0])&&req.method==='GET'){
          server.storageReads=(server.storageReads??0)+1;
          if(server.failDownloadOnce){server.failDownloadOnce=false;return send(503,{message:'Synthetic read failure'});}
          const item=objects.get(parts.join('/'));
          if(!item)return send(404,{message:'Missing synthetic object'});
          res.writeHead(200,{'content-type':item.mime,'content-length':item.bytes.length});res.end(item.bytes);return;
        }
        if(parts.length===1&&req.method==='DELETE'){
          const {prefixes}=JSON.parse(Buffer.concat(chunks).toString());
          for(const key of prefixes)objects.delete(parts[0]+'/'+key);
          return send(200,[]);
        }
        if(parts.length===3&&req.method==='POST'){
          server.storageWrites=(server.storageWrites??0)+1;
          if(server.failUploadOnce){server.failUploadOnce=false;return send(503,{message:'Synthetic upload failure'});}
          if(!server.missingUploadOnce)objects.set(parts.join('/'),{bytes:Buffer.concat(chunks),mime:req.headers['content-type']??'application/octet-stream'});
          server.missingUploadOnce=false;
          return send(200,{Key:parts.join('/'),Id:randomUUID()});
        }
        return send(404,{message:'Unknown Storage operation'});
      }
      const body=JSON.parse(Buffer.concat(chunks).toString()||'{}');
      async function issue(user,factor){
        const sid=randomUUID(),aal=factor?'aal2':'aal1';
        await db.query('insert into auth.sessions(id,user_id,aal,factor_id) values($1,$2,$3,$4)',[sid,user.id,aal,factor]);
        const payload=Buffer.from(JSON.stringify({sub:user.id,app_metadata:user.app_metadata,exp:Math.floor(Date.now()/1000)+3600,session_id:sid,aal})).toString('base64url');
        const token='eyJhbGciOiJIUzI1NiJ9.'+payload+'.'+randomBytes(24).toString('base64url');
        sessions.set(token,{id:user.id,sid,aal});
        if(user.customer&&server.dropConfirmationOnce&&path==='/auth/v1/verify'){
          server.dropConfirmationOnce=false;res.destroy();return;
        }
        return send(200,{access_token:token,refresh_token:randomUUID(),expires_in:3600,token_type:'bearer',user:visible(user)});
      }
      if(['/auth/v1/signup','/auth/v1/recover','/auth/v1/verify'].includes(path)){
        if(!body.email?.endsWith('.invalid'))return send(400,{msg:'Fictional identities only'});
        let user=[...users.values()].find(u=>u.email===body.email);
        if(path==='/auth/v1/signup'){
          if(!user){
            user={id:randomUUID(),email:body.email,password:body.password,app_metadata:{},customer:true};
            users.set(user.id,user);
            await db.query('insert into auth.users(id,email) values($1,$2)',[user.id,user.email]);
          }
          if(user.customer&&!user.email_confirmed_at)deliver(user,'signup');
          return send(200,visible(user));
        }
        if(path==='/auth/v1/recover'){
          if(user?.customer&&user.email_confirmed_at)deliver(user,'recovery');
          return send(200,{});
        }
        const mail=customerMail.get(body.email);
        if(!user||!mail||mail.type!==body.type||mail.code!==body.token||mail.expires<=Date.now())
          return send(400,{msg:'Code unavailable'});
        customerMail.delete(body.email);user.email_confirmed_at=new Date().toISOString();
        await db.query('update auth.users set email_confirmed_at=now() where id=$1',[user.id]);
        return await issue(user);
      }
      if(path==='/auth/v1/token'){
        if(server.loginOutageOnce){server.loginOutageOnce=false;return send(503,{msg:'Unavailable'});}
        const user=[...users.values()].find(u=>u.email===body.email&&u.password===body.password&&!u.banned);
        if(!user||(user.customer&&!user.email_confirmed_at))return send(400,{msg:'Invalid credentials'});
        return await issue(user);
      }
      const bearer=req.headers.authorization?.slice(7),session=sessions.get(bearer),current=users.get(session?.id);
      if(path==='/auth/v1/user'&&req.method==='PUT'&&current?.customer&&body.password)current.password=body.password;
      if(path==='/auth/v1/user')return current?send(200,visible(current)):send(401,{msg:'Invalid token'});
      if(path==='/auth/v1/logout'&&current){
        if(server.failLogoutOnce){server.failLogoutOnce=false;return send(503,{msg:'Synthetic outage'});}
        if(current.customer&&server.retainJwt)return send(200,{});
        sessions.delete(bearer);
        await db.query('delete from auth.sessions where id=$1',[session.sid]);
        return send(200,{});
      }
      if(path.startsWith('/auth/v1/factors')&&current){
        const [, , , ,id,step]=path.split('/');
        if(!id){
          if(current.factors?.length||body.factor_type!=='totp')return send(409,{msg:'Already enrolled'});
          const factor={id:randomUUID(),status:'unverified',factor_type:'totp'};
          current.factors=[factor];
          await db.query('insert into auth.mfa_factors(id,user_id,status) values($1,$2,$3)',[factor.id,current.id,factor.status]);
          const secret=randomBytes(16).toString('hex');
          return send(200,{id:factor.id,type:'totp',totp:{secret,uri:'otpauth://totp/DEMO?secret='+secret}});
        }
        const factor=current.factors?.find(f=>f.id===id);
        if(!factor)return send(403,{msg:'Unavailable'});
        if(req.method==='DELETE'){
          if(factor.status==='verified'&&session.aal!=='aal2')return send(403,{msg:'Denied'});
          await db.query('delete from auth.mfa_factors where id=$1',[id]);
          current.factors=[];return send(200,{id});
        }
        if(step==='challenge'){
          const challenge=randomUUID();
          challenges.set(challenge,{id,bearer});return send(200,{id:challenge,type:'totp',expires_at:Math.floor(Date.now()/1000)+60});
        }
        if(step==='verify'){
          const challenge=challenges.get(body.challenge_id);challenges.delete(body.challenge_id);
          if(challenge?.id!==id||challenge.bearer!==bearer||body.code!==server.nextCode)return send(400,{msg:'Incorrect code'});
          server.nextCode=undefined;
          if(server.beforeVerified)await server.beforeVerified();
          factor.status='verified';
          await db.query("update auth.mfa_factors set status='verified' where id=$1",[id]);
          return await issue(current,id);
        }
      }
      if(!path.startsWith('/auth/v1/admin/users')||req.headers.apikey!==secret)return send(403,{msg:'Denied'});
      if(req.method==='POST'){
        if([...users.values()].some(u=>u.email===body.email))return send(422,{error_code:'email_exists',msg:'Synthetic identity conflict'});
        if(users.has(body.id)||!body.email_confirm)return send(422,{msg:'Invalid account'});
        users.set(body.id,body);await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[body.id,body.email]);
        if(server.failCreateOnce){server.failCreateOnce=false;return send(503,{msg:'Synthetic interrupted response'});}
        return send(200,visible(body));
      }
      const user=users.get(path.split('/').pop());if(!user)return send(404,{msg:'Missing'});
      if(req.method==='GET'&&server.failReadOnce){server.failReadOnce=false;return send(503,{msg:'Synthetic outage'});}
      if(server.failUpdateOnce){server.failUpdateOnce=false;return send(503,{msg:'Synthetic interruption'});}
      if(body.password)user.password=body.password;
      Object.assign(user.app_metadata,body.app_metadata);
      if(body.app_metadata)await db.query('update auth.users set raw_app_meta_data=$2 where id=$1',[user.id,user.app_metadata]);
      if(body.password&&server.loseUpdateOnce){server.loseUpdateOnce=false;return send(503,{msg:'Synthetic confirmation lost'});}
      if(body.ban_duration)user.banned=body.ban_duration!=='none';
      return send(200,visible(user));
    } catch {return send(500,{msg:'Mock transport error'});}
  });
  server.mockCustomerMail=customerMail;
  server.code=()=>server.nextCode=String(randomInt(100000,1000000));
  server.listen(0,'127.0.0.1');await once(server,'listening');
  try {return await run({email,password,server,bindings:{NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:'+server.address().port,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:publishable,SUPABASE_SECRET_KEY:secret}});}
  finally {server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
}
