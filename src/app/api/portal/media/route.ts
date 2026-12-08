import {randomUUID} from "node:crypto";
import {cookies} from "next/headers";
import {z} from "zod";
import {authClient,identify,PortalError,transaction} from "@/lib/portal/server";
import {mediaLimit,mediaType} from "@/lib/portal/upload";
import {sameOrigin} from "@/lib/portal/origin";

export async function POST(req:Request){
  const respond=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
  try{
    if(!sameOrigin(req))return respond({error:"Same-origin request required"},403);
    const actor=await identify((await cookies()).get("bookey_portal")?.value);
    const size=Number(req.headers.get("content-length"));
    if(!size||size>mediaLimit+16384)return respond({error:"Maximum upload size is 5 MiB"},413);
    const form=await req.formData();
    const venue=z.uuid().parse(form.get("venue")),kind=z.enum(["registration","photo"]).parse(form.get("kind"));
    const doc=kind==="registration",bucket=doc?"bookey-registration":"bookey-venue-media";
    const file=form.get("file");
    if(!(file instanceof File)||file.size>mediaLimit)return respond({error:"Select a file up to 5 MiB"},422);
    const bytes=new Uint8Array(await file.arrayBuffer());const mime=mediaType(bytes,doc);
    if(!mime||file.type!==mime)return respond({error:"Unsupported file format"},422);
    await transaction(actor,async db=>{
      await db.query("select bookey_ops.media_scope($1,$2,true)",[venue,doc]);
      const ext=mime.split("/")[1],path=venue+"/"+randomUUID()+"."+ext;
      const {error}=await authClient(true).storage.from(bucket).upload(path,bytes,{contentType:mime,upsert:false});
      if(error)throw new PortalError(503,"Storage unavailable");
    });
    return respond({saved:true},201);
  }catch(e){
    if(e instanceof PortalError)return respond({error:e.message},e.status);
    if(e instanceof z.ZodError)return respond({error:"Invalid venue or file category"},422);
    if(["BK403","P0002"].includes((e as {code:string}).code))return respond({error:"Access denied"},403);
    return respond({error:"Upload unavailable"},503);
  }
}
