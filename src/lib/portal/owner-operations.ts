import {z} from "zod";
import {transaction,type Actor} from "./server";
const venue={venue:z.uuid()},time=z.iso.datetime({offset:true});
const addonSelections=z.array(z.strictObject({id:z.uuid(),quantity:z.int().min(1).max(99)})).max(16).default([]);
const interval={addons:addonSelections,...venue,resource:z.uuid(),start:time,slots:z.int().min(1).max(48),players:z.int().min(1).max(10000)};
const phone=z.string().trim().max(32).transform(s=>s.replace(/[\s()-]/g,"")).transform(s=>s.startsWith("0")?"+94"+s.slice(1):s).pipe(z.string().regex(/^\+94[0-9]{9}$/));
const commands=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("ownerOptions"),...venue,resource:z.uuid(),day:z.iso.date(),from:time.nullable(),until:time.nullable(),slots:z.int().min(1).max(48).optional(),players:z.int().min(1).max(10000).optional(),addons:addonSelections}),
 z.strictObject({action:z.literal("ownerQuote"),...interval}),
 z.strictObject({action:z.literal("ownerBooking"),...interval,operation:z.uuidv4(),name:z.string().trim().min(1).max(120),phone,
  requests:z.string().max(1000),channel:z.enum(["walk_in","phone"]),quoteRevision:z.string().regex(/^[0-9a-f]{32}$/)}),
 z.strictObject({action:z.literal("ownerOperation"),...venue,operation:z.uuidv4()}),
 z.strictObject({action:z.literal("ownerAbandon"),...venue,operation:z.uuidv4()}),
 z.strictObject({action:z.literal("closurePreview"),...venue,start:time.nullable(),fromNow:z.boolean().optional()}),
 z.strictObject({action:z.literal("closeToday"),...venue,operation:z.uuidv4(),start:time,revision:z.string().regex(/^[0-9a-f]{32}$/),reason:z.string().max(500)}),
 z.strictObject({action:z.literal("reopenClosure"),...venue,operation:z.uuidv4(),closure:z.uuid()}),
]);
export const ownerActions=["ownerOptions","ownerQuote","ownerBooking","ownerOperation","ownerAbandon","closurePreview","closeToday","reopenClosure"];
export async function ownerOperation(actor:Actor,input:unknown){
 const v=commands.parse(input);
 return transaction(actor,async db=>{
  switch(v.action){
   case "ownerOptions":return (await db.query("select bookey_ops.owner_options($1,$2,$3,$4,$5,$6,$7,$8::jsonb) data",[v.venue,v.resource,v.day,v.from,v.until,v.slots??null,v.players??1,JSON.stringify(v.addons)])).rows[0].data;
   case "ownerQuote":return (await db.query("select bookey_ops.owner_quote($1,$2,$3,$4,$5,$6::jsonb) data",[v.venue,v.resource,v.start,v.slots,v.players,JSON.stringify(v.addons)])).rows[0].data;
   case "ownerBooking":return (await db.query("select bookey_ops.owner_booking($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb) data",
    [v.venue,v.operation,v.resource,v.start,v.slots,v.name,v.phone,v.players,v.requests,v.channel,v.quoteRevision,JSON.stringify(v.addons)])).rows[0].data;
   case "ownerOperation":return (await db.query("select bookey_ops.owner_operation($1,$2) data",[v.venue,v.operation])).rows[0].data;
   case "ownerAbandon":return (await db.query("select bookey_ops.abandon_owner_operation($1,$2) data",[v.venue,v.operation])).rows[0].data;
   case "closurePreview":return (await db.query("select bookey_ops.closure_preview($1,$2,$3) data",[v.venue,v.start,v.fromNow??false])).rows[0].data;
   case "closeToday":return (await db.query("select bookey_ops.close_today($1,$2,$3,$4,$5) data",[v.venue,v.operation,v.start,v.revision,v.reason])).rows[0].data;
   case "reopenClosure":return (await db.query("select bookey_ops.reopen_closure($1,$2,$3) data",[v.venue,v.operation,v.closure])).rows[0].data;
  }
 });
}
