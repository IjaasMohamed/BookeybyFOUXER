import "server-only";
import type {Metadata} from "next";
import {bookingQuery} from "./booking/gateway";
import {company} from "@/config/company";

// Deployment input only. Never derive a public sharing URL from Host or forwarded headers.
export function publicOrigin(){
 const value=process.env.BOOKEY_PUBLIC_ORIGIN;
 if(!value)return;
 try{
  const url=new URL(value);
  if(value!==url.origin&&value!==url.origin+"/")return;
  if(url.protocol==="https:"||url.protocol==="http:"&&url.hostname==="127.0.0.1")return url.origin;
 }catch{}
}
export async function canonicalUnits(resource:string|null){
 if(!publicOrigin())return [];
 try{return await bookingQuery<string[]>("indexUnits",[resource]);}
 catch{return [];}
}
export const unlisted:Metadata={robots:{index:false,follow:false}};
export function social(path:string,title:string,description?:string):Metadata{
 const origin=publicOrigin();
 if(!origin)return unlisted;
 const url=origin+path;
 return {title,description,robots:{index:true,follow:true},alternates:{canonical:url},
  openGraph:{type:"website",title,description,url,siteName:company.brandName,
   images:[{url:origin+"/brand/bookey-logo.png",alt:company.brandName}]}};
}
