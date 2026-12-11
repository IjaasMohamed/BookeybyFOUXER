import {cookies} from "next/headers";
import {galleryImage} from "@/lib/gallery";
import {identify,state,PortalError} from "@/lib/portal/server";
export async function GET(request:Request,{params}:{params:Promise<{asset:string}>}){
 const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"};
 try{
  if(new URL(request.url).searchParams.size)return new Response(null,{status:404,headers});
  const actor=await identify((await cookies()).get("bookey_portal")?.value);
  if(await state(actor)!=="business")return new Response(null,{status:403,headers});
  return galleryImage((await params).asset,actor);
 }catch(error){return new Response(null,{status:error instanceof PortalError?error.status:503,headers});}
}
