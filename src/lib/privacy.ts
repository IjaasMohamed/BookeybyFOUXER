import {z} from "zod";
import {transaction,type Actor} from "@/lib/portal/server";

const kind=z.enum(["privacy","merchant","cookies","booking","retention"]),version=z.int().positive();
const review=z.discriminatedUnion("cmd",[
 z.strictObject({cmd:z.enum(["policies","queue"])}),
 z.strictObject({cmd:z.literal("process"),id:z.uuid()}),
 z.strictObject({cmd:z.literal("assign"),id:z.uuid(),officer:z.uuid()}),
 z.strictObject({cmd:z.enum(["approved","published"]),kind,version}),
 z.strictObject({cmd:z.literal("draft"),kind,version,body:z.string().trim().min(10).max(4000),
  material:z.boolean(),days:z.int().min(0).max(36500).optional()})
]);
export function privacyDesk(actor:Actor,input:unknown){
 const command=review.parse(input);
 return transaction(actor,async db=>(await db.query("select bookey_ops.privacy($1) result",[command])).rows[0].result);
}
