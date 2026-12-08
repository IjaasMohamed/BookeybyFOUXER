import "server-only";
import { createClient } from "@supabase/supabase-js";
import { Pool, type PoolClient } from "pg";
import { z } from "zod";

export const signInInput = z.object({email:z.email().max(254), password:z.string().min(1).max(256)});
export function authClient(admin = false) {
  const binding = (name:string) => process.env[name];
  const url = binding("NEXT_PUBLIC_SUPABASE_URL");
  const key = admin ? process.env.SUPABASE_SECRET_KEY : binding("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  if (!url || !key) throw new PortalError(503, "Account service unavailable");
  return createClient(url,key,{auth:{persistSession:false,detectSessionInUrl:false,autoRefreshToken:false}});
}
export class PortalError extends Error {
  constructor(readonly status:number, message:string) { super(message); }
}
export type Actor = {id:string; epoch:string|null};
export async function identify(token?:string):Promise<Actor> {
  if (!token) throw new PortalError(401,"Sign in to continue");
  const {data,error} = await authClient().auth.getUser(token);
  if (error || !data.user) throw new PortalError(401,"Sign in again");
  // getUser has verified this token. Use its signed epoch, not the latest Auth user metadata.
  const claims = JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString());
  return {id:data.user.id, epoch:claims.app_metadata?.bookey_epoch ?? null};
}
let pool: Pool | undefined;
export async function transaction<T>(actor:Actor, work:(db:PoolClient)=>Promise<T>):Promise<T> {
  const url = process.env.BOOKEY_PORTAL_DATABASE_URL;
  if (!url) throw new PortalError(503,"Portal database unavailable");
  pool ??= new Pool({connectionString:url,max:8,connectionTimeoutMillis:4000,idleTimeoutMillis:10000,statement_timeout:10000});
  const db = await pool.connect();
  let discard = false;
  try {
    await db.query("begin");
    await db.query("set local role bookey_portal");
    await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
      [actor.id,JSON.stringify({sub:actor.id,app_metadata:{bookey_epoch:actor.epoch}})]);
    const result = await work(db);
    await db.query("commit");
    return result;
  } catch (error) {
    try {await db.query("rollback");} catch { discard=true; }
    throw error;
  } finally {db.release(discard);}
}
export async function state(actor:Actor):Promise<string> {
  return transaction(actor, async db=>(await db.query("select bookey_ops.session_state() as state")).rows[0].state);
}
