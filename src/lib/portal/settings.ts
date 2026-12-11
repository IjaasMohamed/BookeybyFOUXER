import {z} from "zod";
import {parseLkrMinor} from "@/lib/pricing";
import {transaction,type Actor} from "./server";
const text=z.string().trim().min(1).max(160);
const int=(min:number,max:number)=>z.coerce.number().int().min(min).max(max);
const clock=z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const until=z.union([clock,z.literal("24:00")]);
const optionalDate=z.union([z.iso.date(),z.literal("")]);
const toggle=z.enum(["on","off"]).default("off").transform(s=>s==="on");
const choices={
  venue:z.strictObject({name:text,slug:z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(120),kind:z.enum(["gaming","futsal","sports","mixed"]),
    city:text,rules:z.string().max(2000),published:toggle,approval:toggle,slot:int(5,240),min:int(1,48),max:int(1,48),buffer:int(0,180)}),
  resource:z.strictObject({name:text,kind:z.enum(["court","table","pool","lane","pc","console","room","area"]),capacity:int(1,10000),listed:toggle,sportId:z.string().max(64).optional()}),
  staff:z.strictObject({user:z.uuid(),schedule:toggle}),
  hours:z.strictObject({day:int(1,7),opens:clock,closes:until,closed:toggle}),
  price:z.strictObject({hourly:z.string().transform((value,ctx)=>{try{return parseLkrMinor(value);}catch(error){ctx.addIssue({code:"custom",message:(error as Error).message});return z.NEVER;}}),
    basis:z.enum(["unit_hour","player_hour"]).default("unit_hour"),category:z.enum(["base","peak","off_peak","weekend","holiday"]),from:clock,until,
    start:z.iso.date(),end:optionalDate,holiday:optionalDate}),
  blackout:z.strictObject({start:z.iso.datetime({local:true}),end:z.iso.datetime({local:true})}),
};
export async function setup(actor:Actor,input:unknown){
  const v=z.object({kind:z.enum(["venue","resource","staff","hours","price","blackout"]),business:z.uuid(),
    venue:z.uuid().nullable(),resource:z.uuid().nullable(),fields:z.record(z.string(),z.unknown())}).parse(input);
  const data=choices[v.kind].parse(v.fields);
  if(v.kind==="price")return transaction(actor,async db=>(await db.query("select bookey_ops.configure('price',$1,$2,$3) id",[v.venue,v.resource,data])).rows[0]);
  return transaction(actor,async db=>(await db.query("select bookey_ops.setup($1,$2,$3,$4,$5) as id",[v.kind,v.business,v.venue,v.resource,data])).rows[0]);
}
