import {z} from "zod";
import {transaction,type Actor} from "./server";
const time=z.iso.datetime({local:true});
const reference=z.object({booking:z.uuid()});
const interval=z.object({resource:z.uuid(),start:time,slots:z.coerce.number().int().min(1).max(48)});
const reason=z.string().trim().min(1).max(500);
const actions={
  walk_in:interval,block:interval,move:interval.extend({booking:z.uuid()}),
  bulk_close:z.object({resources:z.array(z.uuid()).min(1).max(100),start:time,end:time,reason}),
  cancel:reference.extend({reason}),decline:reference.extend({reason}),unblock:reference.extend({reason}),
  check_in:reference,no_show:reference,approve:reference,note:reference.extend({note:z.string().max(1000)}),
};
export async function calendar(actor:Actor,input:unknown) {
  const v=z.object({venue:z.uuid(),day:z.iso.date(),days:z.union([z.literal(1),z.literal(7)]),
    after:z.string().regex(/^\d{1,18}$/).nullable()}).parse(input);
  return transaction(actor,async db=>(await db.query("select bookey_ops.calendar($1,$2,$3,$4) as data",[v.venue,v.day,v.days,v.after])).rows[0].data);
}
export async function desk(actor:Actor,input:unknown){
  const v=z.object({venue:z.uuid(),operation:z.uuid(),kind:z.enum(["walk_in","block","move","bulk_close","cancel","decline","unblock","check_in","no_show","approve","note"]),fields:z.record(z.string(),z.unknown())}).parse(input);
  const data=actions[v.kind].parse(v.fields);
  return transaction(actor,async db=>(await db.query("select bookey_ops.desk($1,$2,$3,$4) as data",[v.venue,v.operation,v.kind,data])).rows[0].data);
}
