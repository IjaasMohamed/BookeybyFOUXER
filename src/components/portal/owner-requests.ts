"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {portal} from "./forms";
export type OwnerResult={abandoned?:boolean;booking?:string;resource?:string;closure?:string;day:string;reopened?:boolean;invalidatedHolds?:number;keptBookings?:number};
type Intent={key:string;fingerprint:string;retryable:boolean};
type Lookup={recorded:boolean;result:OwnerResult|null};
const unknown="The previous result is still unknown. Retry the unchanged request or check again.";
async function fingerprint(payload:string){
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(payload));
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
}
export function useOwnerRequests(venue:string,actor:string,recovered:(result:OwnerResult)=>void){
 const storage="bookey-owner-operation-"+actor+"-"+venue;
 const intent=useRef<Intent|null>(null);
 const [pending,setPending]=useState(false),[message,setMessage]=useState("");
 const read=useCallback(()=>{
  const value=sessionStorage.getItem(storage);
  if(!value)return null;
  const parsed=JSON.parse(value) as Intent;
  if(!/^[0-9a-f-]{36}$/.test(parsed.key)||!/^[0-9a-f]{64}$/.test(parsed.fingerprint))throw Error("Invalid request record");
  return parsed;
 },[storage]);
 const lookup=useCallback(async()=>{
  const previous=read();if(!previous)return null;
  return {previous,response:await portal<Lookup>("ownerOperation",{venue,operation:previous.key})};
 },[read,venue]);
 const apply=useCallback((value:{previous:Intent;response:Lookup}|null)=>{
  if(!value)return;
  const latest=read();if(!latest||latest.key!==value.previous.key)return;
  if(value.response.recorded&&value.response.result){
   sessionStorage.removeItem(storage);intent.current=null;setPending(false);
   if(value.response.result.abandoned)setMessage("The pending request was stopped. You can review fresh details and try again.");
   else{setMessage("Recovered the completed operation.");recovered(value.response.result);}
  }else{
   intent.current=latest;setPending(true);setMessage(unknown);
  }
 },[storage,recovered,read]);
 const failed=useCallback(()=>{setPending(true);setMessage(unknown);},[]);
 const recover=useCallback(async()=>{try{apply(await lookup());}catch{failed();}},[apply,lookup,failed]);
 const abandon=useCallback(async()=>{
  try{const previous=read();if(!previous)return;apply({previous,response:await portal<Lookup>("ownerAbandon",{venue,operation:previous.key})});}
  catch{failed();}
 },[read,apply,venue,failed]);
 useEffect(()=>{
  let active=true;
  void lookup().then(value=>{if(active)apply(value);}).catch(()=>{if(active)failed();});
  return ()=>{active=false;};
 },[lookup,apply,failed]);
 async function write(action:string,fields:Record<string,unknown>):Promise<OwnerResult>{
  const hash=await fingerprint(JSON.stringify({action,venue,...fields}));
  const previous=intent.current??read();
  if(previous&&!previous.retryable&&previous.fingerprint!==hash)
   throw Error("The previous result is unknown. Restore its unchanged details or check its result.");
  const current={key:previous?.key??crypto.randomUUID(),fingerprint:hash,retryable:false};
  intent.current=current;sessionStorage.setItem(storage,JSON.stringify(current));setPending(true);setMessage("");
  const response=await fetch("/api/portal",{method:"POST",headers:{"Content-Type":"application/json"},
   body:JSON.stringify({action,venue,...fields,operation:current.key}),cache:"no-store"});
  const data=await response.json();
  if(response.ok){
   sessionStorage.removeItem(storage);intent.current=null;setPending(false);return data;
  }
  // An error can make the form editable; it never replaces the operation UUID.
  // A key-reuse conflict must recover the winning request, not start another one.
  if(response.status>=400&&response.status<500&&!String(data.error).includes("operation key")){
   current.retryable=true;intent.current=current;sessionStorage.setItem(storage,JSON.stringify(current));
  }
  throw Error(data.error??unknown);
 }
 return {write,recover,abandon,pending,message};
}
