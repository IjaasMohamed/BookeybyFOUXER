import "server-only";
import {z} from "zod";
import {bookingQuery} from "@/lib/booking/gateway";
import {authClient,transaction,type Actor,PortalError} from "@/lib/portal/server";
import {mediaLimit,mediaType} from "@/lib/portal/upload";
type FileLocation={mime:"image/jpeg"|"image/png"|"image/webp";path:string};
export async function galleryImage(asset:string,actor?:Actor):Promise<Response>{
 const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"};
 if(!z.uuid().safeParse(asset).success)return new Response(null,{status:404,headers});
 try{
  const location=actor?await transaction(actor,async db=>(await db.query("select bookey_ops.gallery_file($1,true) data",[asset])).rows[0].data as FileLocation|null):
   await bookingQuery<FileLocation|null>("galleryFile",[asset,false]);
  if(!location)return new Response(null,{status:404,headers});
  // Database metadata resolves the only permitted private photo bucket and opaque generated path.
  const {data,error}=await authClient(true).storage.from("bookey-venue-media").download(location.path);
  if(error||!data)return new Response(null,{status:503,headers});
  if(data.size===0||data.size>mediaLimit)return new Response(null,{status:503,headers});
  const bytes=await data.arrayBuffer();
  if(mediaType(new Uint8Array(bytes),false)!==location.mime)return new Response(null,{status:503,headers});
  return new Response(bytes,{status:200,headers:{...headers,"Content-Type":location.mime,"Content-Length":String(bytes.byteLength),"Content-Disposition":"inline"}});
 }catch(error){
  return new Response(null,{status:error instanceof PortalError?error.status:503,headers});
 }
}
