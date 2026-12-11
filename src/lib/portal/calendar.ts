import {z} from "zod";
import {transaction,type Actor} from "./server";
const time=z.iso.datetime({local:true});
const reference=z.object({booking:z.uuid()});
const interval=z.object({resource:z.uuid(),start:time,slots:z.coerce.number().int().min(1).max(48)});
const reason=z.string().trim().min(1).max(500);
const actions={
  walk_in:interval,block:interval,move:z.object({resource:z.uuid(),start:time,slots:z.coerce.number().int().min(1).max(48).optional(),booking:z.uuid(),quoteRevision:z.string().regex(/^[0-9a-f]{32}$/).optional()}),
  bulk_close:z.object({resources:z.array(z.uuid()).min(1).max(100),start:time,end:time,reason}),
  cancel:reference.extend({reason}),decline:reference.extend({reason}),unblock:reference.extend({reason}),
  complete:reference,check_in:reference,no_show:reference,approve:reference,note:reference.extend({note:z.string().max(1000)}),
};
export async function calendar(actor:Actor,input:unknown) {
  const v=z.object({venue:z.uuid(),day:z.iso.date(),days:z.union([z.literal(1),z.literal(7)]),
    after:z.string().regex(/^\d{1,18}$/).nullable()}).parse(input);
  return transaction(actor,async db=>(await db.query("select bookey_ops.calendar($1,$2,$3,$4) as data",[v.venue,v.day,v.days,v.after])).rows[0].data);
}
export async function desk(actor:Actor,input:unknown){
  const v=z.object({venue:z.uuid(),operation:z.uuid(),kind:z.enum(["walk_in","block","move","bulk_close","cancel","decline","unblock","complete","check_in","no_show","approve","note"]),fields:z.record(z.string(),z.unknown())}).parse(input);
  const data=actions[v.kind].parse(v.fields);
  return transaction(actor,async db=>(await db.query("select bookey_ops.desk($1,$2,$3,$4) as data",[v.venue,v.operation,v.kind,data])).rows[0].data);
}

const recordedAmount=z.string().regex(/^\d{1,9}(?:\.\d{1,2})?$/).transform(value=>{
 const [whole,fraction=""]=value.split(".");return Number(whole)*100+Number(fraction.padEnd(2,"0"));
}).refine(value=>Number.isSafeInteger(value)&&value>0&&value<=100000000000);
export async function recordPayment(actor:Actor,input:unknown){
 const v=z.strictObject({action:z.literal("recordPayment"),venue:z.uuid(),booking:z.uuid(),operation:z.uuid(),
  kind:z.enum(["collection","refund"]),amount:recordedAmount,method:z.enum(["cash","bank_transfer","other"]),
  reference:z.string().trim().min(1).max(120)}).parse(input);
 return transaction(actor,async db=>(await db.query("select bookey_ops.record_payment($1,$2,$3,$4,$5,$6,$7) as data",
  [v.venue,v.booking,v.operation,v.kind,v.amount,v.method,v.reference])).rows[0].data);
}

export async function calendarMonth(actor:Actor,input:unknown){
 const v=z.object({venue:z.uuid(),month:z.iso.date()}).parse(input);
 return transaction(actor,async db=>(await db.query("select bookey_ops.calendar_month($1,$2) as data",[v.venue,v.month])).rows[0].data);
}
export async function bookingDetail(actor:Actor,input:unknown){
 const v=z.object({venue:z.uuid(),booking:z.uuid()}).parse(input);
 return transaction(actor,async db=>(await db.query("select bookey_ops.booking_detail($1,$2) as data",[v.venue,v.booking])).rows[0].data);
}

export async function deskMoveQuote(actor:Actor,input:unknown){
 const v=z.strictObject({action:z.literal("deskMoveQuote"),venue:z.uuid(),booking:z.uuid(),resource:z.uuid(),start:time}).parse(input);
 return transaction(actor,async db=>(await db.query("select bookey_ops.desk_move_quote($1,$2,$3,$4::timestamp at time zone 'Asia/Colombo') data",[v.venue,v.booking,v.resource,v.start])).rows[0].data);
}
