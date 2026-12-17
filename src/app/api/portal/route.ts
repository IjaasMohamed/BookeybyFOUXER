import {extras} from "@/lib/portal/extras";
import {privacyDesk} from "@/lib/privacy";
import {analytics} from "@/lib/analytics/server";
import {messages} from "@/lib/messages";
import {community} from "@/lib/community/server";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { portalOrigin,sameOrigin } from "@/lib/portal/origin";
import {calendar,calendarMonth,bookingDetail,desk,recordPayment,deskMoveQuote} from "@/lib/portal/calendar";
import {ownerActions,ownerOperation} from "@/lib/portal/owner-operations";
import {billingAction,billingActions,billingErrors} from "@/lib/portal/billing";
import {configure,configuration,setVenueFee} from "@/lib/portal/configuration";
import {platformAction,platformActions} from "@/lib/portal/platform";
import {staffAction} from "@/lib/portal/staff";
import { setup } from "@/lib/portal/settings";
import { mediaList } from "@/lib/portal/media";
import { lifecycle } from "@/lib/portal/lifecycle";
import { z,ZodError } from "zod";
import { changePassword, issue } from "@/lib/portal/accounts";
import { type Actor, authClient, identify, PortalError, signInInput, state, transaction } from "@/lib/portal/server";
import {factorAction,factorVersion} from "@/lib/portal/authenticator";
const cookie = "bookey_portal";
function reply(data:unknown,status=200) {return NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});}
async function session(actor:Actor,access:string){
  const version=factorVersion(actor);
  if(access==="challenge")return {state:"challenge",version};
  if(access!=="view")return {state:access,version,actor:actor.id,security:actor.verified?"on":actor.pending?"pending":"off"};
  // A concurrent exit may have committed. Read state and scope in one snapshot.
  const current=await transaction(actor,async db=>(await db.query(
    "select bookey_ops.session_state() as state, bookey_ops.view_scope() as view"
  )).rows[0]);
  return {actor:actor.id,...current};
}
async function logout(token?:string,removed=false){
  if(token){
    const result=await authClient().auth.admin.signOut(token,"local").catch(()=>null);
    if(!result||(result.error&&result.error.status!==401))
      return reply({removed,error:(removed?"Authenticator removed. ":"")+"Sign-out incomplete. Retry Sign out before leaving."},503);
  }
  const res=reply({state:"login"});res.cookies.delete(cookie);return res;
}
async function enter(request:Request,token:string,expected?:string){
  const actor=await identify(token);
  if(expected&&(actor.id!==expected||actor.aal!=="aal2"||!actor.verified))throw new PortalError(403,"Verification incomplete");
  const access=await state(actor);
  const res=reply(await session(actor,access));
  if(["business","admin","change","finance","support","view","challenge"].includes(access))
    res.cookies.set(cookie,token,{httpOnly:true,sameSite:"strict",secure:portalOrigin(request).startsWith("https://"),
      path:"/",maxAge:actor.exp-Math.floor(Date.now()/1000)});
  else res.cookies.delete(cookie);
  return res;
}
export async function POST(request:Request) {
  try {
    if (!sameOrigin(request) || !request.headers.get("content-type")?.startsWith("application/json"))
      throw new PortalError(403,"Same-origin request required");
    const input=await request.json();
    const token=(await cookies()).get(cookie)?.value;
    if (input.action==="logout") return await logout(token);
    if (input.action==="login") {
      const {data,error}=await authClient().auth.signInWithPassword(signInInput.parse(input));
      if (error?.code==="user_banned" || error?.message==="Account inactive") return reply({state:"inactive"});
      if (error?.message==="Issued credentials expired") return reply({state:"expired"});
      if (error || !data.session) throw new PortalError(401,"Sign-in unsuccessful. Contact account support if access has changed.");
      return await enter(request,data.session.access_token);
    }
    if(input.action==="session"&&!token)return reply({state:"login"});
    const actor=await identify(token);
    const access=await state(actor);
    if (input.action==="session") return reply(await session(actor,access));
    if(input.action==="authenticator"&&token){
      const result=await factorAction(actor,access,token,input);
      if(result.session)return await enter(request,result.session,actor.id);
      if("removed" in result)return await logout(token,true);
      return reply(result);
    }
    if(input.action==="extras"&&["business","admin"].includes(access))return reply(await extras(actor,input));
    if(input.action==="privacy"&&["admin","support"].includes(access))return reply(await privacyDesk(actor,input.request));
    if(input.action==="analytics")return await analytics(actor,input);
    if(input.action==="messages")return reply(await messages(actor,input,access));
    if(input.action==="community"&&["business","admin"].includes(access))return reply(await community(actor,input,"portal"));
    if(input.action==="businessUpdates"&&input.observe===true){
      if(access!=="business")return reply({accessChanged:true});
      try{return reply(await platformAction(actor,access,input));}
      catch(error){
        // A different membership can keep the session active after this one is lost.
        if((error as {code?:string}).code==="BK403")return reply({accessChanged:true});
        throw error;
      }
    }
    if(input.observe===true && ["calendar","calendarMonth","bookingDetail"].includes(input.action)){
      if(access!=="business")return reply({accessChanged:true});
      const venue=z.uuid().parse(input.venue);
      const current=await transaction(actor,async db=>(await db.query("select bookey_ops.venue_revision($1) as revision",[venue])).rows[0].revision);
      if(current===null||current!==input.revision)return reply({accessChanged:true});
    }
    if (input.action==="change" && access==="change") {
      await changePassword(actor,input);const res=reply({state:"login"});res.cookies.delete(cookie);return res;
    }
    if(platformActions.includes(input.action))return reply(await platformAction(actor,access,input));
    if (billingActions.includes(input.action) && ["business","admin","finance"].includes(access)) return reply(await billingAction(actor,access,input));
    if (input.action==="dispute" && ["admin","business"].includes(access)) {
      const v=z.object({booking:z.uuid(),reason:z.string().trim().min(1).max(500),caseId:z.uuid().optional()}).parse(input);
      await transaction(actor,db=>db.query("select bookey_ops.dispute($1,$2,$3)",[v.booking,v.reason,v.caseId??null]));return reply({saved:true});
    }
    if (input.action==="media" && ["admin","business"].includes(access)) return reply(await mediaList(actor,input));
    if (access==="business") {
      if(["staffList","staffChange","staffRetry"].includes(input.action))return reply(await staffAction(actor,input));
      if(input.action==="configuration")return reply(await configuration(actor,input));
      if(input.action==="configure")return reply(await configure(actor,input));
      if(ownerActions.includes(input.action))return reply(await ownerOperation(actor,input));
      if(input.action==="recordPayment")return reply(await recordPayment(actor,input));
      if(input.action==="calendarMonth")return reply(await calendarMonth(actor,input));
      if(input.action==="bookingDetail")return reply(await bookingDetail(actor,input));
      if(input.action==="calendar")return reply(await calendar(actor,input));
      if(input.action==="deskMoveQuote")return reply(await deskMoveQuote(actor,input));
      if(input.action==="desk")return reply(await desk(actor,input));
      if (input.action==="setup") return reply(await setup(actor,input));
      if (input.action==="workspace") return reply(await transaction(actor,async db=>(await db.query("select bookey_ops.workspace() as data")).rows[0].data));
    }
    if (access==="admin") {
      if (input.action==="lifecycle" || input.action==="sync") return reply(await lifecycle(actor,input));
      if (input.action==="setVenueFee") return reply(await setVenueFee(actor,input));
      if (input.action==="reviewVenues") return reply(await transaction(actor,async db=>(await db.query("select bookey_ops.review_venues() as data")).rows[0].data));
      if (input.action==="oversight") return reply(await transaction(actor,async db=>(await db.query("select bookey_ops.oversight() as data")).rows[0].data));
      if (input.action==="register" || input.action==="issue") return reply(await issue(actor,input));
      if (input.action==="businesses") return reply(await transaction(actor,async db=>(await db.query("select bookey_ops.admin_businesses() as list")).rows[0].list));
    }
    throw new PortalError(403,"Access denied");
  } catch (error) {
    if (error instanceof PortalError) return reply({error:error.message},error.status);
    if (error instanceof ZodError || error instanceof SyntaxError) return reply({error:"Check the form fields"},400);
    const code=(error as {code?:string}).code;
    const message=(error as {message?:string}).message;
    const ownerMessages:Record<string,string>={...billingErrors,venue_fee_changed:"The current service fee changed. Review the new amount and save again.",ambiguous_price_window:"This overlaps an existing rate with the same category and effective date. Select that rate under Rate to edit, or use a different effective date.",overlapping_hours:"Opening ranges overlap. Separate the ranges, including any hours continuing from the previous day.",operation_abandoned:"This request was stopped. Start a new request.",venue_closed:"Closed by owner for this interval. Choose another time.",
      quote_changed:"The booking quote changed. Review the updated quote before creating the booking.",
      preview_changed:"The affected bookings or configuration changed. Preview the closure again.",
      capacity_exceeded:"Player count exceeds the saved resource capacity.",slot_conflict:"That interval is no longer available.",
      invalid_closure_day:"Choose an interval within today in Colombo time.",key_reused:"This operation key belongs to different details."};
    if(message&&ownerMessages[message]&&code?.startsWith("BK"))return reply({error:ownerMessages[message]},Number(code.slice(2)));
    if (code==="BK403" || code==="42501") return reply({error:"Access denied"},403);
    if (["P0002","23505","BK409","23P01"].includes(code??"")) return reply({error:"The record changed or already exists. Refresh and retry."},409);
    if (code?.startsWith("22") || (code==="23514" || code==="23503") || code==="BK422" || code==="BK400") return reply({error:"Check the submitted values"},422);
    return reply({error:"Service unavailable. Retry or contact support."},503);
  }
}
