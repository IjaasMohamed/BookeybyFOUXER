import "server-only";
import {z} from "zod";
import {type Actor,PortalError,transaction} from "@/lib/portal/server";

const page=z.int().min(0).max(10000),venue=z.uuid(),booking=z.uuid(),review=z.uuid();
const write={revision:z.int().nonnegative(),operation:z.uuidv4()};
const reason=z.string().trim().min(3).max(240);
const text=(limit:number)=>z.string().trim().min(1).max(limit)
 .refine(v=>!/@|https?:|www\.|\d{4}|[a-z0-9_-]{24}|(?:\d[ .()+-]*){7}/i.test(v));
const qa={id:z.uuid(),revision:z.int().positive()};
const customer=z.discriminatedUnion("cmd",[
 z.strictObject({cmd:z.literal("ask"),venue,body:text(240)}),
 z.strictObject({cmd:z.literal("league")}),
 z.strictObject({cmd:z.literal("mine"),page}),
 z.strictObject({cmd:z.literal("review"),booking,...write,body:text(600),scores:z.array(z.int().min(1).max(5)).length(5)}),
 z.strictObject({cmd:z.literal("withdraw"),booking,...write})
]);
const portal=z.discriminatedUnion("cmd",[
 z.strictObject({cmd:z.literal("inbox"),venue,page}),
 z.strictObject({cmd:z.literal("queue"),page}),
 z.strictObject({cmd:z.literal("answer"),venue,...qa,body:text(400)}),
 z.strictObject({cmd:z.literal("decide"),...qa,decision:z.enum(["approved","hidden"]),reason}),
 z.strictObject({cmd:z.literal("moderation"),page}),
 z.strictObject({cmd:z.enum(["customers","deskReviews"]),venue,page}),
 z.strictObject({cmd:z.literal("reply"),review,venue,...write,body:text(400)}),
 z.strictObject({cmd:z.literal("moderate"),review,...write,reason,status:z.enum(["approved","rejected","hidden"])}),
 z.strictObject({cmd:z.literal("correct"),review:review.optional(),booking:booking.optional(),...write,reason,
  cause:z.enum(["cancelled","no_show","invalid_completion"])}).refine(d=>!!d.review!==!!d.booking),
 z.strictObject({cmd:z.literal("settings")}),
 z.strictObject({cmd:z.literal("configure"),...write,reason,enabled:z.boolean(),award:z.int().min(1).max(10000),
  levels:z.array(z.int().min(0).max(100000000)).length(5).refine(v=>v[0]===0&&v.every((n,i)=>!i||v[i-1]<n)),
  perks:z.array(z.strictObject({label:z.string().trim().min(1).max(80),enabled:z.boolean()})).length(5)})
]);
export async function community(actor:Actor,input:unknown,area:"portal"|"customer"){
 if(area==="customer"&&!actor.emailVerified)throw new PortalError(403,"Verified customer required.");
 const schema=area==="portal"?portal:customer;
 const {request}=z.strictObject({action:z.literal("community"),request:schema}).parse(input);
 try{
  return await transaction(actor,async db=>(await db.query(["ask","answer","inbox","queue","decide"].includes(request.cmd)?"select bookey_ops.questions($1) as data":"select bookey_ops.community($1) as data",[request])).rows[0].data);
 }catch(error){
  const code=(error as {code?:string}).code;
  if(code==="BK409"||code==="23505")throw new PortalError(409,"This version changed. Refresh before trying again.");
  if(code==="BK422"||code==="23514")throw new PortalError(422,"Check the ratings, text or tier settings.");
  throw error;
 }
}
