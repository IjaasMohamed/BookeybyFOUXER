import {messages} from "@/lib/messages";
import {community} from "@/lib/community/server";
import {cookies} from "next/headers";
import {NextResponse} from "next/server";
import {z} from "zod";
import {readJson} from "@/lib/booking/body";
import {tokenHash,BookingError} from "@/lib/booking/security";
import {transaction,identify,authClient,PortalError} from "@/lib/portal/server";
import {credentials,configuration,authenticate,customer,scope} from "@/lib/customer/server";

const id=z.uuid(),operation=z.uuidv4(),start=z.iso.datetime({offset:true});
const purpose=z.enum(["export","deletion"]);
const privacy=z.discriminatedUnion("cmd",[
 z.strictObject({cmd:z.literal("start"),purpose}),
 z.strictObject({cmd:z.literal("confirm"),purpose,id}),
 z.strictObject({cmd:z.literal("download"),id}),
 z.strictObject({cmd:z.literal("status")})
]);
const commands=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("participate"),invite:z.string().regex(/^[A-Za-z0-9_-]{43}$/)}),
 z.strictObject({action:z.literal("privacy"),request:privacy}),
 z.strictObject({action:z.enum(["community","messages"]),request:z.unknown()}),
 z.strictObject({action:z.enum(["session","logout","logoutAll","favourites"])}),
 z.strictObject({action:z.literal("profile"),revision:z.int().nonnegative(),policy:z.int().nonnegative(),name:z.string().trim().max(70),phone:z.string().regex(/^([+]94\d{9})?$/),
   language:z.enum(["en","si","ta"]),updates:z.boolean()}),
 z.strictObject({action:z.literal("preferences"),revision:z.int().nonnegative(),policy:z.int().nonnegative(),updates:z.boolean(),analytics:z.boolean()}),
 z.strictObject({action:z.enum(["save","remove"]),venue:id}),
 z.strictObject({action:z.literal("history"),filter:z.enum(["upcoming","past","cancelled"]),page:z.int().min(0).max(10000)}),
 z.strictObject({action:z.enum(["ticket","receipt"]),id}),
 z.strictObject({action:z.enum(["claim","confirmSave","cancel"]),id,operation,termsVersion:z.int().positive().optional()}),
 z.strictObject({action:z.literal("moveOptions"),id,date:z.iso.date()}),
 z.strictObject({action:z.literal("moveQuote"),id,resource:id,start}),
 z.strictObject({action:z.literal("move"),id,operation,resource:id,start,quoteRevision:z.string().regex(/^[0-9a-f]{32}$/)})
]);
const cookie="bookey_customer";
const headers={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
export async function POST(request:Request){
 try{
  const {mock,callback}=configuration(request);
  if(new URL(request.url).search)throw new PortalError(400,"Unexpected parameters.");
  const body=await readJson(request);
  const login=credentials.safeParse(body);
  if(login.success){
   const result=await authenticate(login.data,request);
   if(result.pending)return reply({pending:true,mock});
   if(result.reset){
    const response=reply({reset:true,providerPending:result.providerPending});
    response.cookies.delete(cookie);return response;
   }
   if(!result.actor||!result.token)throw new PortalError(503,"Sign-in unavailable.");
   const response=reply({...result.data,mock});
   response.cookies.set(cookie,result.token,{httpOnly:true,sameSite:"strict",secure:callback.startsWith("https://"),
    path:"/",maxAge:result.actor.exp-Math.floor(Date.now()/1000)});
   return response;
  }
  const data=commands.parse(body),{action}=data;
  const token=(await cookies()).get(cookie)?.value;
  if(action==="session"&&!token)return reply({signedOut:true,mock});
  const actor=await identify(token);
  const key=scope(actor);
  if(action!=="session"&&request.headers.get("x-account-scope")!==key)
   throw new PortalError(401,"Session changed. Sign in again.");
  if(action==="participate")return reply(await transaction(actor,async db=>
   (await db.query("select bookey_ops.participate($1) result",[tokenHash(data.invite)])).rows[0].result));
  if(action==="privacy"){
   if(!actor.emailVerified)throw new PortalError(403,"Verify your email.");
   const value=await transaction(actor,async db=>(await db.query("select bookey_ops.customer_privacy($1) result",[data.request])).rows[0].result);
   if(data.request.cmd==="download")return Response.json(value,{headers:{...headers,"X-Content-Type-Options":"nosniff",
    "Content-Disposition":'attachment; filename="bookey-data.json"'}});
   return reply(value);
  }
  if(action==="messages")return reply(await messages(actor,data,"customer"));
  if(action==="community")return reply(await community(actor,data,"customer"));
  if(action==="claim"||action==="confirmSave"){
   const proof=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get("authorization")??"")?.[1];
   if(!proof)throw new PortalError(403,"Open the private booking ticket first.");
   return reply(await customer(actor,{...data,digest:tokenHash(proof)}));
  }
  const result=await customer(actor,action==="receipt"?{...data,action:"ticket"}:data);
  if(action==="logout"||action==="logoutAll"){
   const upstream=await authClient().auth.admin.signOut(token!,action==="logout"?"local":"global").catch(()=>null);
   const response=reply({signedOut:true,providerPending:!upstream||!!upstream.error});
   response.cookies.delete(cookie);return response;
  }
  if(action==="session"||action==="profile"||action==="preferences")return reply({...result,scope:key,mock});
  if(action==="receipt"){
   const {id,venueName,resourceName,start,end,state,desk,original,quote,payment,entries}=result;
   return new Response(JSON.stringify({id,venueName,resourceName,start,end,state,desk,original,quote,payment,entries},null,2),
    {headers:{...headers,"Content-Disposition":'attachment; filename="bookey-receipt.json"',"Content-Type":"application/json"}});
  }
  return reply(result);
 }catch(error){
  if(error instanceof PortalError)return reply({error:error.message},error.status);
  if(error instanceof z.ZodError||error instanceof BookingError)return reply({error:"Check the submitted fields."},error instanceof BookingError?error.status:400);
  const code=(error as {code?:string}).code;
  if(code==="BK401")return reply({error:"Sign in again to verify this request."},428);
  if(code==="BK429")return reply({error:"Too many requests. Retry in ten minutes."},429);
  if(code==="BK403")return reply({error:"Access unavailable for this account."},403);
  if(code==="BK404")return reply({error:"Booking or venue unavailable."},404);
  if(code==="BK409"&&error instanceof Error&&error.message==="terms_changed")
   return reply({error:"terms_changed"},409);
  if(code==="BK409"||code==="BK422"||code==="23P01")return reply({error:"Check the current booking policy, price and availability."},409);
  return reply({error:"Request unconfirmed. Retry the same action."},503);
 }
}
