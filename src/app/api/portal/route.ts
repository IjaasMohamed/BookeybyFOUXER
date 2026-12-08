import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ZodError } from "zod";
import { changePassword, issue } from "@/lib/portal/accounts";
import { authClient, identify, PortalError, signInInput, state, transaction } from "@/lib/portal/server";
const cookie = "bookey_portal";
function reply(data:unknown,status=200) {return NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});}
export async function POST(request:Request) {
  try {
    const host=request.headers.get("host")??"";
    const loopback=/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
    const origin=process.env.BOOKEY_PORTAL_ORIGIN??((loopback?"http://":"https://")+host);
    if (request.headers.get("origin")!==origin || !request.headers.get("content-type")?.startsWith("application/json"))
      throw new PortalError(403,"Same-origin request required");
    const input=await request.json();
    if (input.action==="logout") {
      const res=reply({state:"login"});res.cookies.delete(cookie);return res;
    }
    if (input.action==="login") {
      const {data,error}=await authClient().auth.signInWithPassword(signInInput.parse(input));
      if (error || !data.session) throw new PortalError(401,"Sign-in unsuccessful. Contact account support if access has changed.");
      const token=data.session.access_token;
      const access=await state(await identify(token));
      const res=reply({state:access});
      if (["business","admin","change"].includes(access)) res.cookies.set(cookie,token,{httpOnly:true,sameSite:"strict",
        secure:origin.startsWith("https://"),path:"/",maxAge:data.session.expires_in});
      return res;
    }
    const actor=await identify((await cookies()).get(cookie)?.value);
    const access=await state(actor);
    if (input.action==="session") return reply({state:access});
    if (input.action==="change" && access==="change") {
      await changePassword(actor,input);const res=reply({state:"login"});res.cookies.delete(cookie);return res;
    }
    if (access==="admin") {
      if (input.action==="register" || input.action==="issue") return reply(await issue(actor,input));
      if (input.action==="businesses") return reply(await transaction(actor,async db=>(await db.query("select bookey_ops.admin_businesses() as list")).rows[0].list));
    }
    throw new PortalError(403,"Access denied");
  } catch (error) {
    if (error instanceof PortalError) return reply({error:error.message},error.status);
    if (error instanceof ZodError || error instanceof SyntaxError) return reply({error:"Check the form fields"},400);
    const code=(error as {code?:string}).code;
    if (code==="BK403" || code==="42501") return reply({error:"Access denied"},403);
    if (["P0002","23505","BK409","23P01"].includes(code??"")) return reply({error:"The record changed or already exists. Refresh and retry."},409);
    if (code?.startsWith("22") || code==="23514" || code==="BK422" || code==="BK400") return reply({error:"Check the submitted values"},422);
    return reply({error:"Service unavailable. Retry or contact support."},503);
  }
}
