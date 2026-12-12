import "server-only";
import {z} from "zod";
import {type Actor,PortalError,transaction} from "./server";

const gates:Record<string,string[]>={
  platformRoster:["admin"], assignPlatform:["admin"], financeBusinesses:["finance"],
  caseQueue:["admin","support"], caseDetail:["support"], assignCase:["admin"],
  closeCase:["admin","support"], openView:["admin"], businessView:["view"], exitView:["view"]
};
export const platformActions=Object.keys(gates);
const revision=z.number().int().nonnegative();
const change={operation:z.uuid(),reason:z.string().trim().min(1).max(500)};
const scoped={...change,caseId:z.uuid(),revision};
const schema=z.discriminatedUnion("action",[
  z.strictObject({action:z.literal("platformRoster")}),
  z.strictObject({action:z.literal("assignPlatform"),...change,user:z.uuid(),email:z.email(),revision,
    role:z.enum(["finance","support","revoked"])}),
  z.strictObject({action:z.literal("financeBusinesses")}),
  z.strictObject({action:z.literal("caseQueue")}),
  z.strictObject({action:z.literal("caseDetail"),caseId:z.uuid()}),
  z.strictObject({action:z.literal("assignCase"),...scoped,user:z.uuid()}),
  z.strictObject({action:z.literal("closeCase"),...scoped}),
  z.strictObject({action:z.literal("openView"),business:z.uuid(),...change}),
  z.strictObject({action:z.literal("businessView"),day:z.iso.date()}),
  z.strictObject({action:z.literal("exitView"),entry:z.uuid(),operation:z.uuid()})
]);

export async function platformAction(actor:Actor,access:string,input:{action:string}){
  if(!gates[input.action]?.includes(access))throw new PortalError(403,"Access denied");
  const data=schema.parse(input);
  return transaction(actor,async db=>{
    const read=async(sql:string,args:unknown[]=[]) => (await db.query(sql,args)).rows[0].result;
    switch(data.action){
      case "platformRoster":return read("select bookey_ops.platform_roster() result");
      case "financeBusinesses":return read("select bookey_ops.finance_businesses() result");
      case "caseQueue":return read("select bookey_ops.case_queue() result");
      case "caseDetail":return read("select bookey_ops.case_detail($1) result",[data.caseId]);
      case "businessView":return read("select bookey_ops.business_view($1) result",[data.day]);
      case "assignPlatform":
        await db.query("select bookey_ops.assign_platform($1,$2,$3,$4,$5,$6)",
          [data.user,data.email,data.revision,data.role,data.reason,data.operation]);break;
      case "assignCase":case "closeCase":
        await db.query("select bookey_ops.case_change($1,$2,$3,$4,$5)",
          [data.caseId,data.revision,data.action==="assignCase"?data.user:null,data.reason,data.operation]);break;
      case "openView":
        await db.query("select bookey_ops.open_view($1,$2,$3)",[data.business,data.reason,data.operation]);break;
      case "exitView":
        await db.query("select bookey_ops.exit_view($1,$2)",[data.entry,data.operation]);break;
    }
    return {saved:true};
  });
}
