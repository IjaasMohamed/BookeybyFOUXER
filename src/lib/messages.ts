import "server-only";
import {z} from "zod";
import {type Actor,PortalError,transaction} from "@/lib/portal/server";

const id=z.uuid(),revision=z.int().nonnegative();
const body=z.string().trim().min(1).max(500);
const plain=(size:number)=>z.string().trim().min(1).max(size).refine(s=>!/[<>@]|https?:|javascript:|data:|www\.|\/\/|\p{Cc}/iu.test(s));
const target={surface:z.enum(["home","destination"]),venue:id};
const recipient=[
 z.strictObject({cmd:z.literal("requests"),booking:id}),
 z.strictObject({cmd:z.literal("request"),booking:id,body}),
 z.strictObject({cmd:z.literal("comment"),booking:id,id,body})
];
function inbox(scope:{venue?:typeof id;business?:typeof id}){
 return [
  z.strictObject({cmd:z.literal("inbox"),page:z.int().min(0).max(10000),filter:z.enum(["all","unread","booking","invoice","announcement"]),...scope}),
  z.strictObject({cmd:z.literal("read"),id,...scope}),z.strictObject({cmd:z.literal("readAll"),...scope})
 ];
}
const schemas={
 customer:z.union([...recipient,...inbox({})]),
 business:z.union([...recipient,...inbox({venue:id}),...inbox({business:id})]),
 support:z.strictObject({cmd:z.literal("comment"),id,kind:z.enum(["reply","note"]),revision,body}),
 admin:z.union([
  z.strictObject({cmd:z.literal("health")}),z.strictObject({cmd:z.literal("retry"),id}),
  z.strictObject({cmd:z.literal("editions"),...target}),
  z.strictObject({cmd:z.enum(["publish","archive"]),...target,revision}),
  z.strictObject({cmd:z.literal("draft"),...target,revision,body:plain(350),alt:plain(120),image:z.literal("/images/floodlight-five.webp")})
 ])
};
export async function messages(actor:Actor,input:unknown,area:string){
 if(!Object.hasOwn(schemas,area)||(area==="customer"&&!actor.emailVerified))throw new PortalError(403,"Access unavailable.");
 const {request}=z.strictObject({action:z.literal("messages"),request:schemas[area as keyof typeof schemas]}).parse(input);
 try{
  return await transaction(actor,async db=>(await db.query("select bookey_ops.messages($1,$2) as data",[request,area==="customer"])).rows[0].data);
 }catch(error){
  const code=(error as {code?:string}).code;
  if(code==="BK409")throw new PortalError(409,"Refresh to check the current version or message limit.");
  if(code==="BK403")throw new PortalError(403,"Access unavailable. Check your current permissions.");
  if(code==="BK422"||code==="23514")throw new PortalError(422,"Check the submitted text.");
  throw error;
 }
}
