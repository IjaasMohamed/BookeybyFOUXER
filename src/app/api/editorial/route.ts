import {bookingQuery} from "@/lib/booking/gateway";
import {z} from "zod";

export async function GET(request:Request){
 const params=new URL(request.url).searchParams;
 const resource=params.get("resource");
 const headers={"Cache-Control":"private, no-store"};
 if((resource!==null&&!z.uuid().safeParse(resource).success)||params.size>Number(resource!==null))
  return Response.json(null,{headers,status:400});
 try{
  return Response.json(await bookingQuery("editorial",[resource]),{headers});
 }catch{
  return Response.json(null,{headers});
 }
}
