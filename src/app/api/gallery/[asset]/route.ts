import {galleryImage} from "@/lib/gallery";
export async function GET(request:Request,{params}:{params:Promise<{asset:string}>}){
 if(new URL(request.url).searchParams.size)return new Response(null,{status:404,headers:{"Cache-Control":"private, no-store"}});
 return galleryImage((await params).asset);
}
