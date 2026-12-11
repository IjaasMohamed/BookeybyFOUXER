"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {portal} from "./forms";
import {settleOwnerWrite,type OwnerIntent} from "@/lib/portal/owner-intent";
export type OwnerResult={abandoned?:boolean;booking?:string;resource?:string;closure?:string;day:string;reopened?:boolean;invalidatedHolds?:number;keptBookings?:number};
type Intent=OwnerIntent;
type Lookup={recorded:boolean;result:OwnerResult|null};
const unknown="The previous result is still unknown. Retry the unchanged request or check again.";
async function fingerprint(payload:string){
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(payload));
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
}
export function useOwnerRequests(venue:string,actor:string,recovered:(result:OwnerResult)=>void){
 const storage="bookey-owner-operation-"+actor+"-"+venue;
 const intent=useRef<Intent|null>(null),resolution=useRef(false);
 const [resolving,setResolving]=useState(false);
 const [pending,setPending]=useState(false),[message,setMessage]=useState("");
 const read=useCallback(()=>{
  const value=sessionStorage.getItem(storage);
  if(!value)return null;
  const parsed=JSON.parse(value) as Intent;
  if(!/^[0-9a-f-]{36}$/.test(parsed.key)||!/^[0-9a-f]{64}$/.test(parsed.fingerprint))throw Error("Invalid request record");
  return parsed;
 },[storage]);
 const lookup=useCallback(async(previous:Intent|null)=>{
  if(!previous)return null;
  return {previous,response:await portal<Lookup>("ownerOperation",{venue,operation:previous.key})};
 },[venue]);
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
 const failed=useCallback((key?:string)=>{
  if(!key)return;
  try{if(read()?.key!==key)return;}catch{return;}
  setPending(true);setMessage(unknown);
 },[read]);
 const recover=useCallback(async()=>{
  if(resolution.current)return;resolution.current=true;setResolving(true);
  let key:string|undefined;
  try{const previous=read();key=previous?.key;apply(await lookup(previous));}catch{failed(key);}finally{resolution.current=false;setResolving(false);}
 },[apply,lookup,failed,read]);
 const abandon=useCallback(async()=>{
  if(resolution.current)return;resolution.current=true;setResolving(true);
  let key:string|undefined;
  try{const previous=read();if(!previous)return;key=previous.key;apply({previous,response:await portal<Lookup>("ownerAbandon",{venue,operation:previous.key})});}
  catch{failed(key);}finally{resolution.current=false;setResolving(false);}
 },[read,apply,venue,failed]);
 useEffect(()=>{
  let active=true,previous:Intent|null=null;
  try{previous=read();}catch{return;}
  void lookup(previous).then(value=>{if(active)apply(value);}).catch(()=>{if(active)failed(previous?.key);});
  return ()=>{active=false;};
 },[lookup,apply,failed,read]);
 async function write(action:string,fields:Record<string,unknown>):Promise<OwnerResult>{
  if(resolution.current)throw Error("Wait for the previous request to be resolved.");
  const hash=await fingerprint(JSON.stringify({action,venue,...fields}));
  if(resolution.current)throw Error("Wait for the previous request to be resolved.");
  const previous=read();
  if(previous&&!previous.retryable&&previous.fingerprint!==hash)
   throw Error("The previous result is unknown. Restore its unchanged details or check its result.");
  const current={key:previous?.key??crypto.randomUUID(),fingerprint:hash,retryable:false};
  intent.current=current;sessionStorage.setItem(storage,JSON.stringify(current));setPending(true);setMessage("");
  const response=await fetch("/api/portal",{method:"POST",headers:{"Content-Type":"application/json"},
   body:JSON.stringify({action,venue,...fields,operation:current.key}),cache:"no-store"});
  const data=await response.json();
  const settled=settleOwnerWrite(sessionStorage,storage,current,{ok:response.ok,status:response.status,error:data.error});
  if(settled==="superseded")throw Error("This earlier request was resolved. Check the latest request.");
  if(settled==="completed"){intent.current=null;setPending(false);return data;}
  intent.current=read();
  throw Error(data.error??unknown);
 }
 return {write,recover,abandon,resolving,pending,message};
}
