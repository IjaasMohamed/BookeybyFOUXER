import {createHash,randomUUID} from "node:crypto";
import {crc32,inflateSync} from "node:zlib";
import {cookies} from "next/headers";
import {z} from "zod";
import {bookingQuery} from "@/lib/booking/gateway";
import {tokenHash} from "@/lib/booking/security";
import {scope} from "@/lib/customer/server";
import {authClient,identify,transaction,PortalError} from "@/lib/portal/server";
import {sameOrigin} from "@/lib/portal/origin";
import {mediaType} from "@/lib/portal/upload";
const maximum=2097152;
const hash=(b:Buffer)=>createHash("sha256").update(b).digest("hex");
// Accept only static 8-bit RGB/RGBA PNG with no ancillary chunks, metadata or trailing payload.
function png(b:Buffer){
 try{
  if(b.length>maximum||mediaType(b,false)!=="image/png")return false;
  let offset=8,stride=0,height=0;
  const blocks:Buffer[]=[];
  while(offset+12<=b.length){
   const n=b.readUInt32BE(offset),end=offset+8+n;
   if(end+4>b.length||crc32(b.subarray(offset+4,end))!==b.readUInt32BE(end))return false;
   const kind=b.toString("latin1",offset+4,offset+8);
   if(offset===8){
    if(kind!=="IHDR"||n!==13||b[24]!==8||![2,6].includes(b[25])||b[26]||b[27]||b[28])return false;
    const width=b.readUInt32BE(16);height=b.readUInt32BE(20);
    if(!width||!height||width>4096||height>4096||width*height>4000000)return false;
    stride=1+width*(b[25]===6?4:3);
   }else if(kind==="IDAT"&&blocks.length<512)blocks.push(b.subarray(offset+8,end));
   else if(kind==="IEND"&&!n&&end+4===b.length){
    const pixels=inflateSync(Buffer.concat(blocks),{maxOutputLength:stride*height});
    if(pixels.length!==stride*height)return false;
    for(let row=0;row<height;row++)if(pixels[row*stride]>4)return false;
    return true;
   }else return false;
   offset=end+4;
  }
 }catch{return false;}
 return false;
}
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'"};
const error=(status=403)=>Response.json({error:"Transfer document unavailable"},{status,headers});
type Meta={status?:string;path:string;fingerprint:string;id?:string};
export async function POST(req:Request){
 try{
  if(!sameOrigin(req))return error();
  const h=req.headers,booking=z.uuid().parse(h.get("x-booking")),cmd=z.enum(["submit","files","file"]).parse(h.get("x-command"));
  const token=h.get("authorization")?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  const venue=h.get("x-venue");
  const actor=token?null:await identify((await cookies()).get(venue?"bookey_portal":"bookey_customer")?.value);
  if(venue&&(cmd!=="file"||!actor||actor.id!==h.get("x-actor")||!z.uuid().safeParse(venue).success))return error();
  if(actor&&!venue&&(!actor.emailVerified||scope(actor)!==h.get("x-account-scope")))return error();
  const check=(fields:object):Promise<Meta>=>{
   const input={booking,venue,...fields};
   if(actor)return transaction(actor,async(db,access)=>{
    if(venue&&access!=="business")throw new PortalError(403,"Access denied");
    const sql=venue?"select bookey_ops.extras($1) data":"select bookey_ops.customer_receipt($1) data";
    return (await db.query(sql,[input])).rows[0].data;
   });
   return bookingQuery("extra",[{...input,secret:tokenHash(token!)}]);
  };
  if(cmd==="files")return Response.json(await check({cmd}),{headers});
  const store=authClient(true).storage.from("bookey-transfers");
  async function download(meta:Meta){
   const {data, error:failed}=await store.download(meta.path,{}, {cache:"no-store"});
   if(failed||!data||data.size>maximum)throw new PortalError(503,"Storage unavailable");
   const bytes=Buffer.from(await data.arrayBuffer());
   if(!png(bytes)||hash(bytes)!==meta.fingerprint)throw new PortalError(503,"Invalid upload");
   return bytes;
  }
  if(cmd==="file"){
   const file=z.uuid().parse(h.get("x-file"));
   const meta=await check({cmd,file}),bytes=await download(meta);
   if((await check({cmd,file})).path!==meta.path)return error();
   return new Response(new Uint8Array(bytes),{headers:{...headers,"Content-Type":"image/png",
    "Content-Disposition":'attachment; filename="bookey-transfer.png"'}});
  }
  const op=z.uuidv4().parse(h.get("idempotency-key"));
  const size=Number(h.get("content-length"));
  if(!size||size>maximum||h.get("content-type")!=="image/png")return error(415);
  const bytes=Buffer.from(await req.arrayBuffer());
  if(bytes.length!==size||!png(bytes))return error(422);
  const fingerprint=hash(bytes),prior=await check({cmd:"check",op,fingerprint});
  if(prior.id)return Response.json({id:prior.id,status:prior.status},{headers});
  const path=booking+"/"+randomUUID()+".png";
  const upload=await store.upload(path,bytes,{contentType:"image/png",upsert:false});
  if(upload.error)return error(503);
  try{
   await download({path,fingerprint});
   const saved=await check({cmd,op,path,fingerprint});
   if(saved.path!==path)await store.remove([path]);
   return Response.json({id:saved.id,status:"status" in saved?saved.status:"submitted"},{headers});
   }catch(e){
   // An interrupted commit may have succeeded. Only remove a known orphan.
   const retry=await check({cmd:"check",op,fingerprint});
   if(retry.path!==path)await store.remove([path]);
   if(retry.id)return Response.json({id:retry.id,status:retry.status},{headers});
   throw e;
  }
 }catch(e){
  const code=(e as {code?:string}).code;
  if(e instanceof z.ZodError)return error(400);
  if(e instanceof PortalError)return error(e.status);
  if(code==="BK409"||code==="23505")return error(409);
  return error(code==="BK403"||code==="BK400"?403:503);
 }
}
