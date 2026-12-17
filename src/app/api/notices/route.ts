import {bookingQuery} from "@/lib/booking/gateway";
export async function GET(){
 const headers={"Cache-Control":"no-store"};
 try{return Response.json(await bookingQuery("notices",[]),{headers});}
 catch{return Response.json({},{status:503,headers});}
}
