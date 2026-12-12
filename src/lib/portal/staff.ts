import "server-only";
import {z} from "zod";
import {provision,InvitationConflict} from "./accounts";
import {transaction,PortalError,type Actor} from "./server";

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
 const withdrawn=()=>new PortalError(409,"Invitation withdrawn. Check the email and invite again with a different address.");
 const replay=async()=>{
  const conflict=await transaction(actor,async db=>
   (await db.query("select bookey_ops.invitation_conflict($1,$2) as withdrawn",args)).rows[0].withdrawn);
  if(conflict)throw withdrawn();
  return {saved:true};
 };
 if(data.action==="staffChange"){
  try{
   const pending=await transaction(actor,async db=>
    (await db.query("select bookey_ops.staff_command($1,$2,$3) as pending",[...args,data.command])).rows[0].pending);
   if(!pending)return replay();
  }catch(error){
   if(data.command.kind==="invite"&&(error as {code?:string}).code==="23505")throw withdrawn();
   throw error;
  }
 }
 const result=await transaction(actor,async db=>{
  const target=(await db.query("select bookey_ops.staff_target($1,$2) as account",args)).rows[0].account;
  if(!target)return null;
  try{
   const credentials=await provision(target,business,"business_staff");
   await db.query("select bookey_ops.finish_staff($1,$2)",args);
   return {saved:true,credentials};
  }catch(error){
   if(!(error instanceof InvitationConflict))throw error;
   await db.query("select bookey_ops.reject_invitation($1,$2)",args);
   return null;
  }
 });
 // Return a conflict only after the withdrawal and audit have committed.
 return result??replay();
}
