import {z} from "zod";
import {bookingQuery} from "@/lib/booking/gateway";
import {readJson} from "@/lib/booking/body";
import {rate,failure} from "@/lib/booking/http";
import {BookingError,clientIp,identity,manageToken,tokenHash,verifyChallenge} from "@/lib/booking/security";
import {session,provider} from "@/lib/guest/verification";
import {sameOrigin} from "@/lib/portal/origin";

const id=z.uuid(),op=z.uuidv4(),stamp=z.iso.datetime({local:true,offset:true}),revision=z.string().regex(/^[a-f0-9]{64}$/);
const seat=z.int().min(2).max(32),password=z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const selection=z.strictObject({units:z.array(id).min(1).max(2),start:stamp,minutes:z.int().positive().max(1440),
 slots:z.int().min(1).max(48),players:z.int().min(1).max(10000),weeks:z.int().min(1).max(4),people:z.int().min(1).max(32),
 addons:z.array(z.strictObject({id,quantity:z.int().min(1).max(99)})).max(16),
 voucher:z.string().trim().min(6).max(64).transform(v=>identity("voucher",v)).optional()});
const proof={op,proof:id,code:z.string().regex(/^\d{6}$/),phone:z.string().regex(/^\+94\d{9}$/),selection};
const commands=z.discriminatedUnion("cmd",[
 z.strictObject({cmd:z.literal("preview"),selection}),
 z.strictObject({cmd:z.literal("hold"),...proof,revision,name:z.string().trim().min(1).max(120),requests:z.string().max(1000),
  teams:z.int().positive().optional(),alert:password.optional()}),
 z.strictObject({cmd:z.literal("recover"),op,proof:id}),
 z.strictObject({cmd:z.literal("wait"),...proof,consent:z.literal(true)}),
 z.strictObject({cmd:z.enum(["poll","cancelWait","pause","read"]),id}),
 z.strictObject({cmd:z.literal("follow")}),
 z.strictObject({cmd:z.literal("confirm"),id,op,terms:z.int().positive().optional()}),
 z.strictObject({cmd:z.enum(["previewChange","change"]),id,op,week:z.int().min(1).max(4),
  range:z.enum(["one","remaining","all"]),start:stamp.optional(),revision:revision.optional()}),
 z.strictObject({cmd:z.literal("invite"),id,op,seat,email:z.email().max(254)}),
 z.strictObject({cmd:z.literal("revoke"),id,op,seat})
]);
type Result={id:string;state:string;event?:string};
export async function POST(request:Request){
 try{
  if(!sameOrigin(request))throw new BookingError(403,"access_denied");
  const parsed=commands.safeParse(await readJson(request));
  if(!parsed.success)throw new BookingError(400,"invalid_request");
  const d=parsed.data;
  const ip=await rate("ip",clientIp(request.headers));
  const send=async(input:object,token?:string,invite?:string)=>{
   const result=await bookingQuery<Result|null>("extra",[input]);
   if(!result)throw new BookingError(403,"invalid_or_expired_code");
   const link=d.cmd==="poll"&&result.event?manageToken(result.event,request.headers.get("Authorization")!.slice(7)):undefined;
   return Response.json({result,token,invite,link},{headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
  };
  if(d.cmd==="preview")return await send(d);
  const sid=session(request);
  if(d.cmd==="hold"||d.cmd==="wait"||d.cmd==="recover"){
   if(!sid)throw new BookingError(403,"verification_required");
   provider();
   const token=manageToken(d.op,identity("plan",sid+d.proof)),secret=tokenHash(token);
   if(d.cmd==="recover")return await send({cmd:d.cmd,op:d.op,secret},token);
   await verifyChallenge(undefined,d.op);
   const common={cmd:d.cmd,selection:d.selection,op:d.op,proof:d.proof,code:identity(d.proof,d.code),
    session:identity("session",sid),phone:await rate("phone",d.phone),ip,secret};
   if(d.cmd==="wait")return await send({...common,link:tokenHash(manageToken(d.op,token))},token);
   if((d.teams??0)>d.selection.players)throw new BookingError(400,"invalid_request");
   return await send({...common,alert:d.alert?tokenHash(d.alert):undefined,revision:d.revision,
    details:{phone:d.phone,name:d.name,requests:d.requests,teams:d.teams}},token);
  }
  const token=password.safeParse(request.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1]);
  if(!token.success)throw new BookingError(401,"manage_credential_required");
  const secret=tokenHash(token.data);
  if(d.cmd==="invite"){
   const invite=manageToken(d.op,identity("seat",token.data+d.seat));
   return await send({cmd:d.cmd,op:d.op,id:d.id,seat:d.seat,recipient:tokenHash(d.email.toLowerCase()),digest:tokenHash(invite),secret},undefined,invite);
  }
  if(d.cmd==="poll"||d.cmd==="follow"){
   if(!sid)throw new BookingError(403,"verification_required");
   return await send({...d,secret,session:identity("session",sid)});
  }
  return await send({...d,secret});
 }catch(e){return failure(e);}
}
