import "server-only";
import {z} from "zod";
import {provision} from "./accounts";
import {transaction,type Actor} from "./server";

const assignments=z.array(z.strictObject({venue:z.uuid(),role:z.enum(["manager","scheduling","restricted"])})).min(1);
const reason=z.string().trim().min(1).max(500);
const member={user:z.uuid(),revision:z.number().int().nonnegative(),reason};
const command=z.discriminatedUnion("kind",[
 z.strictObject({kind:z.literal("invite"),email:z.email().max(254).toLowerCase(),assignments,reason}),
 z.strictObject({kind:z.literal("edit"),assignments,...member}),
 z.strictObject({kind:z.enum(["disable","enable","reissue"]),...member})
]);
const request=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("staffList"),business:z.uuid()}),
 z.strictObject({action:z.literal("staffChange"),business:z.uuid(),operation:z.uuid(),command}),
 z.strictObject({action:z.literal("staffRetry"),business:z.uuid(),operation:z.uuid()})
]);
export async function staffAction(actor:Actor,input:unknown){
 const data=request.parse(input),{business}=data;
 if(data.action==="staffList")return transaction(actor,async db=>
   (await db.query("select bookey_ops.staff_list($1) as roster",[business])).rows[0].roster);
 const args=[business,data.operation];
 if(data.action==="staffChange"){
  const pending=await transaction(actor,async db=>
   (await db.query("select bookey_ops.staff_command($1,$2,$3) as pending",[...args,data.command])).rows[0].pending);
  if(!pending)return {saved:true};
 }
 return transaction(actor,async db=>{
  const target=(await db.query("select bookey_ops.staff_target($1,$2) as account",args)).rows[0].account;
  if(!target)return {saved:true};
  const credentials=await provision(target,business,"business_staff");
  await db.query("select bookey_ops.finish_staff($1,$2)",args);
  return {saved:true,credentials};
 });
}
