"use client";
import {useState,useEffect} from "react";
import {account,type AccountState} from "@/lib/customer/client";

export function Favourite({venue}:{venue:string}){
 const [status,setStatus]=useState("");
 async function save(){
  try{
   const {scope}=await account<AccountState>("session");
   if(!scope){setStatus("Sign in to save venues.");return;}
   await account("save",scope,{venue});setStatus("Saved to favourites.");
  }catch(e){setStatus((e as Error).message);}
 }
 return <div><button className="button button-quiet" onClick={()=>void save()}>Save to favourites</button>
  {status&&<p role="status">{status} <a href="/account">My account</a></p>}</div>;
}

export function SaveOnConfirm({onChange}:{onChange:(scope:string)=>void}){
 const [scope,setScope]=useState("");
 useEffect(()=>{
  let active=true;
  account<AccountState>("session").then(s=>{if(active)setScope(s.scope??"");}).catch(()=>{});
  return ()=>{active=false;};
 },[]);
 return scope?<label><input type="checkbox" onChange={e=>onChange(e.target.checked?scope:"")}/> Save this booking to my account on confirmation</label>:null;
}
