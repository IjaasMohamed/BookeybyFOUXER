import "server-only";
import {z} from "zod";
import {authClient,identify,PortalError,transaction,type Actor} from "@/lib/portal/server";
import {bookingQuery} from "@/lib/booking/gateway";
import {identity,clientIp} from "@/lib/booking/security";

const email=z.email().max(254).toLowerCase(),password=z.string().min(12).max(128),code=z.string().regex(/^\d{6}$/);
export const credentials=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("signup"),email,password}),
 z.strictObject({action:z.literal("login"),email,password:z.string().min(1).max(128)}),
 z.strictObject({action:z.literal("verify"),email,code}),
 z.strictObject({action:z.literal("forgot"),email}),
 z.strictObject({action:z.literal("reset"),email,code,password})
]);

// Code-only email templates. Never accept browser return URLs or build callbacks from forwarded headers.
export function configuration(request:Request){
 const mode=process.env.BOOKEY_CUSTOMER_AUTH;
 const binding=(key:string)=>process.env[key];
 const url=binding("NEXT_PUBLIC_SUPABASE_URL")??"";
 const host=request.headers.get("host")??"";
 const local=/^127\.0\.0\.1:\d+$/.test(host);
 const origin=local?"http://"+host:process.env.BOOKEY_PORTAL_ORIGIN;
 if(!origin||request.headers.get("origin")!==origin||new URL(origin).host!==host)
  throw new PortalError(403,"Use this site to access your account.");
 const mock=mode==="mock"&&local&&!process.env.VERCEL&&/^http:\/\/127\.0\.0\.1:\d+$/.test(url)
  &&new URL(process.env.BOOKEY_PORTAL_DATABASE_URL??"").hostname==="127.0.0.1";
 if(!mock&&!(mode==="supabase-otp"&&origin.startsWith("https://")&&url.startsWith("https://")))
  throw new PortalError(503,"Customer access is not configured. You can still book as a guest.");
 return {mock,callback:origin+"/account"};
}
export function scope(actor:Actor){return identity("account",actor.id+":"+actor.sid);}
export async function customer(actor:Actor,command:object){
 if(!actor.emailVerified)throw new PortalError(401,"Verify your email before signing in.");
 return transaction(actor,async db=>(await db.query("select bookey_customer.request($1) as data",[command])).rows[0].data);
}

export async function authenticate(input:z.infer<typeof credentials>,request:Request){
 const {mock,callback}=configuration(request);
 const {action,email}=input;
 if(mock&&!email.endsWith(".invalid"))throw new PortalError(400,"Use a fictional address in Demo.");
 for(const [bucket,value] of [["ip",clientIp(request.headers)],["phone",email]]){
  if(await bookingQuery<number>("limit",[bucket,identity("account-"+action+"-"+bucket,value)]))
   throw new PortalError(429,"Too many attempts. Try again later.");
 }
 const auth=authClient().auth;
 const outage=new PortalError(503,"Account service unavailable. Try again later.");
 if(action==="signup"||action==="forgot"){
  const result=action==="signup"
   ?await auth.signUp({email,password:input.password,options:{emailRedirectTo:callback}})
   :await auth.resetPasswordForEmail(email,{redirectTo:callback});
  if(result.error&&(!result.error.status||result.error.status>=500))throw outage;
  if(result.data&&"session" in result.data&&result.data.session)throw outage;
  return {pending:true};
 }
 const result=action==="login"?await auth.signInWithPassword({email,password:input.password}):
  await auth.verifyOtp({email,token:input.code,type:action==="verify"?"signup":"recovery"});
 if(result.error&&(!result.error.status||result.error.status>=500||result.error.status===429)){
  if(action==="login")throw outage;
  throw new PortalError(503,"Verification unconfirmed. Try signing in or request a fresh recovery code.");
 }
 if(!result.error&&!result.data.session)throw outage;
 if(result.error||!result.data.session)throw new PortalError(401,action==="login"?"Sign-in unsuccessful.":"Code invalid or expired. Request a new code.");
 const token=result.data.session.access_token;
 const actor=await identify(token);
 if(action==="reset"){
  // Only the recovery session returned above may update the password. The
  // SDK keeps it in this request's memory. Revoke old Bookey access first.
  await customer(actor,{action:"recover"});
  if((await auth.updateUser({password:input.password})).error)
   throw new PortalError(400,"Password change unconfirmed. Try signing in or request a new code.");
  const logout=await auth.admin.signOut(token,"global").catch(()=>null);
  return {reset:true,providerPending:!logout||!!logout.error};
 }
 const data=await customer(actor,{action:"enter"});
 return {data:{...data,scope:scope(actor)},actor,token};
}
