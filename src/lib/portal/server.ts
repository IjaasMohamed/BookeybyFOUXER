import "server-only";
import { createClient } from "@supabase/supabase-js";
import { Pool, type PoolClient } from "pg";
import { z } from "zod";

export const signInInput = z.object({email:z.email().max(254), password:z.string().min(1).max(256)});
export function authClient(admin = false, token?:string) {
  const binding = (name:string) => process.env[name];
  const url = binding("NEXT_PUBLIC_SUPABASE_URL");
  const key = admin ? process.env.SUPABASE_SECRET_KEY : binding("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  if (!url || !key) throw new PortalError(503, "Account service unavailable");
  return createClient(url,key,{global:token?{headers:{Authorization:"Bearer "+token}}:undefined,auth:{persistSession:false,detectSessionInUrl:false,autoRefreshToken:false}});
}
export class PortalError extends Error {
  constructor(readonly status:number, message:string) { super(message); }
}
export type Actor = {id:string; epoch:string|null; sid:string; exp:number; aal:"aal1"|"aal2";
  emailVerified:boolean;required:boolean; verified?:string; pending?:string};
export async function identify(token?:string):Promise<Actor> {
  if (!token) throw new PortalError(401,"Sign in to continue");
  const {data,error} = await authClient().auth.getUser(token);
  if (error && (!error.status || error.status >= 500 || error.status === 429))
    throw new PortalError(503,"Account verification unavailable. Retry the session check.");
  if (error || !data.user) throw new PortalError(401,"Sign in again");
  // Only consume claims from the exact token authenticated by getUser.
  const claims = JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString());
  if(claims.sub!==data.user.id||!z.uuid().safeParse(claims.session_id).success||
    !Number.isInteger(claims.exp)||claims.exp*1000<=Date.now()||!["aal1","aal2"].includes(claims.aal))
    throw new PortalError(401,"Sign in again");
  const factors=data.user.factors??[];
  const totp=factors.filter(f=>f.factor_type==="totp");
  return {id:data.user.id, epoch:claims.app_metadata?.bookey_epoch ?? null, sid:claims.session_id,
    emailVerified:!!data.user.email_confirmed_at,exp:claims.exp,aal:claims.aal,required:factors.some(f=>f.status==="verified"),
    verified:totp.find(f=>f.status==="verified")?.id,pending:totp.find(f=>f.status==="unverified")?.id};
}
let pool: Pool | undefined;
export async function transaction<T>(actor:Actor, work:(db:PoolClient,access:string)=>Promise<T>):Promise<T> {
  const url = process.env.BOOKEY_PORTAL_DATABASE_URL;
  if (!url) throw new PortalError(503,"Portal database unavailable");
  pool ??= new Pool({connectionString:url,max:8,connectionTimeoutMillis:4000,idleTimeoutMillis:10000,statement_timeout:10000});
  const db = await pool.connect();
  let discard = false;
  try {
    await db.query("begin");
    await db.query("set local role bookey_portal");
    await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
      [actor.id,JSON.stringify({sub:actor.id,session_id:actor.sid,exp:actor.exp,aal:actor.aal,app_metadata:{bookey_epoch:actor.epoch}})]);
    if(actor.exp*1000<=Date.now()||(actor.required&&actor.aal!=="aal2"))throw new PortalError(403,"Authenticator verification required");
    const access=(await db.query("select bookey_ops.session_state() as state")).rows[0].state;
    if(access==="challenge")throw new PortalError(401,"Session changed. Sign in again.");
    const result = await work(db,access);
    await db.query("commit");
    return result;
  } catch (error) {
    try {await db.query("rollback");} catch { discard=true; }
    throw error;
  } finally {db.release(discard);}
}
export async function state(actor:Actor):Promise<string> {
  if(actor.required&&actor.aal!=="aal2")return "challenge";
  return transaction(actor, async (db,access)=>access==="denied"&&actor.epoch
    ? (await db.query("select bookey_ops.recover_change() as state")).rows[0].state : access);
}
