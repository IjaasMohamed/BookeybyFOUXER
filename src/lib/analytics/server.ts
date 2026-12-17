import "server-only";
import {z} from "zod";
import {type Actor,transaction,PortalError} from "@/lib/portal/server";
import {present,type Projection} from "./report";
import {ownerInsight} from "./insights";

const query=z.strictObject({action:z.literal("analytics"),from:z.iso.date(),to:z.iso.date(),
 venue:z.uuid().optional(),resource:z.uuid().optional(),sport:z.string().min(1).max(50).optional(),
 business:z.uuid().optional(),page:z.int().min(0).max(10000).default(0),format:z.enum(["csv","pdf"]).optional()});

export async function analytics(actor:Actor,input:unknown){
 const {format,action,...filters}=query.parse(input);
 const p=await transaction(actor,async(db,role)=>{
  if(!["admin","business","finance"].includes(role))throw new PortalError(403,"Access denied");
  return (await db.query<{data:Projection}>("select bookey_ops.analytics($1) as data",[filters])).rows[0].data;
 });
 const report=present(p,filters.page);
 if(p.role==="business")Object.assign(report,await ownerInsight(p.current,report.period,JSON.stringify([action,actor.id,p.role,filters,p.current])));
 const headers=new Headers({"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"});
 if(!format)return Response.json(report,{headers});
 const {csv,pdf}=await import("./download");
 headers.set("Content-Type",format==="csv"?"text/csv; charset=utf-8":"application/pdf");
 headers.set("Content-Disposition",'attachment; filename="bookey-'+filters.from+'-'+filters.to+'.'+format+'"');
 return new Response(format==="csv"?csv(report):await pdf(report),{headers});
}
