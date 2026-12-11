"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {portal} from "./forms";
export type OwnerResult={booking?:string;resource?:string;closure?:string;day:string;reopened?:boolean;invalidatedHolds?:number;keptBookings?:number};
export function useOwnerRequests(venue:string,recovered:(result:OwnerResult)=>void){
 const storage="bookey-owner-operation-"+venue;
 const intent=useRef<{payload:string;key:string}|null>(null);
 const [pending,setPending]=useState(false),[message,setMessage]=useState("");
 const recover=useCallback(async()=>{
  const key=sessionStorage.getItem(storage);if(!key)return;
  try{
   const response=await portal<{recorded:boolean;result:OwnerResult|null}>("ownerOperation",{venue,operation:key});
   sessionStorage.removeItem(storage);intent.current=null;setPending(false);
   if(response.recorded&&response.result){setMessage("Recovered the completed operation.");recovered(response.result);}
   else setMessage("No completed operation was recorded. You can submit the form again.");
  }catch{setPending(true);setMessage("The previous result is still unknown. Check it again before starting another request.");}
 },[storage,venue,recovered]);
 useEffect(()=>{void recover();},[recover]);
 async function write(action:string,fields:Record<string,unknown>):Promise<OwnerResult>{
  const payload=JSON.stringify({action,venue,...fields});
  if(intent.current&&intent.current.payload!==payload)throw Error("Check the previous request before changing its details.");
  if(!intent.current&&sessionStorage.getItem(storage))throw Error("Check the previous request before continuing.");
  intent.current??={payload,key:crypto.randomUUID()};
  sessionStorage.setItem(storage,intent.current.key);setPending(true);setMessage("");
  const response=await fetch("/api/portal",{method:"POST",headers:{"Content-Type":"application/json"},
   body:JSON.stringify({action,venue,...fields,operation:intent.current.key}),cache:"no-store"});
  const data=await response.json();
  if(response.ok||(response.status>=400&&response.status<500)){
   sessionStorage.removeItem(storage);intent.current=null;setPending(false);
  }
  if(!response.ok)throw Error(data.error??"Request could not be completed. Retry or check its result.");
  return data;
 }
 return {write,recover,pending,message};
}
