import {z} from "zod";
import {identity} from "@/lib/booking/security";
import {parseLkrMinor} from "@/lib/pricing";
import {type Actor,PortalError,transaction} from "./server";
const id=z.uuid(),op=z.uuidv4(),booking={booking:id,venue:id},reference=z.string().trim().min(1).max(120);
const value=z.string().trim().regex(/^\d{1,7}(?:\.\d{1,2})?$/);
const collection={...booking,op,reference,amount:value,seat:z.coerce.number().int().min(1).max(32)};
const request=z.discriminatedUnion("cmd",[
 z.strictObject({cmd:z.literal("configure"),venue:id,op,code:z.string().trim().min(6).max(64),
  enabled:z.boolean(),from:z.iso.datetime({local:true}),until:z.iso.datetime({local:true}),basis:z.enum(["fixed","percent"]),
  amount:value,cap:value,minimum:value,uses:z.coerce.number().int().min(1).max(100000)}),
 z.strictObject({cmd:z.literal("desk"),...booking}),
 z.strictObject({cmd:z.enum(["pay","refund"]),...collection,method:z.enum(["cash","bank_transfer","other"])}),
 z.strictObject({cmd:z.literal("reverse"),...booking,op,entry:id,reference}),
 z.strictObject({cmd:z.literal("accept"),...collection,file:id}),
 z.strictObject({cmd:z.enum(["reject","review"]),...booking,op,file:id})
]);
export async function extras(actor:Actor,input:unknown){
 const {request:raw,expected}=z.object({request,expected:id}).parse(input);
 if(expected!==actor.id)throw new PortalError(403,"Session changed");
 let command:object=raw;
 if("amount" in raw){
  const amount=parseLkrMinor(raw.amount,{allowZero:true});
  if(!amount)throw new PortalError(422,"Enter a positive value");
  command=raw.cmd==="configure"?{...raw,amount,code:identity("voucher",raw.code),
   minimum:parseLkrMinor(raw.minimum,{allowZero:true}),cap:parseLkrMinor(raw.cap,{allowZero:true})}:{...raw,amount};
 }
 return transaction(actor,async(db,access)=>{
  if(access!=="business"&&access!=="admin")throw new PortalError(403,"Access denied");
  return (await db.query("select bookey_ops.extras($1) value",[command])).rows[0].value;
 });
}
