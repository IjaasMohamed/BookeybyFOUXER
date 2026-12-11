import {z} from "zod";
import {parseLkrMinor} from "@/lib/pricing";
import {transaction,type Actor} from "./server";
const integer=(min:number,max:number)=>z.coerce.number().int().min(min).max(max);
const money=(allowZero=false,maxMinor?:number)=>z.string().transform((value,ctx)=>{
 try{return parseLkrMinor(value,{allowZero,maxMinor});}catch(error){ctx.addIssue({code:"custom",message:(error as Error).message});return z.NEVER;}
});
const coordinate=(min:number,max:number)=>z.string().trim().refine(value=>value===""||(/^-?\d{1,3}(?:\.\d{1,6})?$/.test(value)&&Number(value)>=min&&Number(value)<=max),"Use a valid coordinate with at most six decimal places.");
const toggle=z.boolean();
const clock=z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const configurationFields={
 profile:z.strictObject({description:z.string().max(3000),address:z.string().max(400),area:z.string().max(160),latitude:coordinate(-90,90),longitude:coordinate(-180,180),
  facilities:z.array(z.string().trim().min(1).max(80)).max(30),cancellationDisclosure:z.string().max(3000)}).refine(v=>(v.latitude==="")===(v.longitude===""),"Supply both coordinates or leave both empty."),
 addon:z.strictObject({id:z.uuid().optional(),name:z.string().trim().min(1).max(120),description:z.string().max(1000),price:money(true),basis:z.enum(["booking","player"]),maxQuantity:integer(1,99),enabled:toggle}),
 gallery:z.strictObject({id:z.uuid(),alt:z.string().trim().max(240),position:integer(0,100),cover:toggle,enabled:toggle}),
 hours:z.strictObject({day:integer(1,7),ranges:z.array(z.strictObject({opens:clock,closes:z.union([clock,z.literal("24:00")])})).max(8)}),
 deposit:z.discriminatedUnion("kind",[
  z.strictObject({kind:z.literal("none")}),
  z.strictObject({kind:z.literal("fixed"),amount:money(true)}),
  z.strictObject({kind:z.literal("percent"),amount:money(true,10000)}),
 ]),
};
export async function configuration(actor:Actor,input:unknown){
 const v=z.strictObject({action:z.literal("configuration"),venue:z.uuid()}).parse(input);
 return transaction(actor,async db=>(await db.query("select bookey_ops.configuration($1) data",[v.venue])).rows[0].data);
}
export async function configure(actor:Actor,input:unknown){
 const v=z.strictObject({action:z.literal("configure"),kind:z.enum(["profile","addon","gallery","hours","deposit"]),venue:z.uuid(),resource:z.uuid().nullable().optional(),fields:z.record(z.string(),z.unknown())}).parse(input);
 const parsed=configurationFields[v.kind].parse(v.fields);
 let data:object=parsed;
 if(v.kind==="addon"){const {price,...item}=configurationFields.addon.parse(v.fields);data={...item,unitMinor:price};}
 if(v.kind==="deposit"){const d=configurationFields.deposit.parse(v.fields);data={kind:d.kind,value:d.kind==="none"?0:d.amount};}
 return transaction(actor,async db=>(await db.query("select bookey_ops.configure($1,$2,$3,$4) id",[v.kind,v.venue,v.resource??null,data])).rows[0]);
}

const serviceFeeInput=z.strictObject({
 action:z.literal("setVenueFee"),business:z.uuid(),venue:z.uuid(),operation:z.uuid(),
 amount:money(true),expectedFeeMinor:z.number().int().min(0).max(2147483647).nullable()
});
export async function setVenueFee(actor:Actor,input:unknown){
 const fee=serviceFeeInput.parse(input);
 return transaction(actor,async db=>(await db.query(
  "select bookey_ops.set_venue_fee($1,$2,$3,$4,$5) as result",
  [fee.business,fee.venue,fee.amount,fee.expectedFeeMinor,fee.operation]
 )).rows[0].result);
}
