"use client";
import {useEffect,useRef,useState} from "react";
import {account,AccountError,localDate} from "@/lib/customer/client";
import {bookingAction,type Credential} from "@/lib/booking/client";
import {Required,useWords} from "@/i18n/provider";
import {Form} from "./portal/forms";

function download(value:unknown){
 const link=document.createElement("a");
 link.href=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:"application/json"}));
 link.download="bookey-data.json";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
type Item={id:string;purpose:"export"|"deletion";state:string;expires:string;completed?:string;reason?:string};
export function PrivacyRequests({scope}:{scope:string}){
 const [rows,set]=useState<Item[]>([]),[busy,wait]=useState(false),[message,notify]=useState("");
 const tr=useWords(),alive=useRef(false);
 useEffect(()=>{
  alive.current=true;
  let current=true;
  account<Item[]>("privacy",scope,{request:{cmd:"status"}}).then(data=>{
   if(current)set(previous=>previous.length?previous:data);
  }).catch(()=>{if(current)notify("Refresh status");});
  return ()=>{current=false;alive.current=false;};
 },[scope]);
 useEffect(()=>{
  const next=rows.filter(r=>r.state==="confirm"||r.state==="ready").map(r=>Date.parse(r.expires)).sort()[0];
  if(!next)return;
  const timer=setTimeout(()=>set(items=>items.map(r=>
   (r.state==="confirm"||r.state==="ready")&&Date.parse(r.expires)<=Date.now()?{...r,state:"expired"}:r)),Math.max(0,next-Date.now()+100));
  return ()=>clearTimeout(timer);
 },[rows]);
 async function send(cmd:string,item?:Partial<Item>){
  wait(true);notify("");
  const request={cmd,id:item?.id,purpose:cmd==="download"?undefined:item?.purpose};
  try{
   if(cmd!=="status"){
    const value=await account("privacy",scope,{request});
    if(cmd==="download"&&alive.current){
     const current=await account<{scope:string}>("session");
     if(alive.current&&scope===current.scope)download(value);
    }
   }
   set(await account("privacy",scope,{request:{cmd:"status"}}));
  }catch(e){notify(e instanceof AccountError&&e.status===428?"Sign in again to verify this request.":
   e instanceof AccountError&&e.status===429?"Too many requests. Retry in ten minutes.":"Check your session and retry.");}
  finally{wait(false);}
 }
 return <section className="privacy"><h3><Required en="Privacy requests"/></h3>
  <p><Required en="Sign in within five minutes of requesting a file or deletion."/></p>
  <p lang="en">JSON includes your profile and up to 100 recent bookings, reviews, inbox notices and choices per category. Staff notes and accounting records stay separate. Correct your name and phone in Profile.</p>
  <div className="account-actions">
   <button disabled={busy} onClick={()=>void send("start",{purpose:"export"})}><Required en="Export my data"/></button>
   <button disabled={busy} onClick={()=>void send("start",{purpose:"deletion"})}><Required en="Delete my account"/></button>
   <button disabled={busy} onClick={()=>void send("status")}><Required en="Refresh status"/></button>
  </div>
  <p role="status">{tr(message)}</p>
  {rows.map(r=><article key={r.id}>
   <h4>{tr(r.purpose==="export"?"Export my data":"Delete my account")} · {r.state==="blocked"?tr("blocked"):tr(r.state)}</h4>
   {r.reason&&<p lang="en">{r.reason}</p>}
   {["ready","confirm"].includes(r.state)&&<p>{tr("Expires")} · {localDate(r.expires)} (Colombo)</p>}
   {r.completed&&<p>{localDate(r.completed)} (Colombo)</p>}
   {r.state==="confirm"&&<>
    {r.purpose==="deletion"&&<p><Required en="Review first. Bookings and refunds remain. Completion removes your profile, ends sessions and disables links. Accounting and audit history remain."/></p>}
    <button disabled={busy} onClick={()=>void send("confirm",r)}>{tr(r.purpose==="export"?"Prepare file":"Request deletion review")}</button>
   </>}
   {r.state==="ready"&&<button disabled={busy} onClick={()=>void send("download",r)}><Required en="Download once"/></button>}
  </article>)}
 </section>;
}
export function GuestFile({credential}:{credential:Credential}){
 const [proof,set]=useState(""),[message,notify]=useState("");
 const tr=useWords(),alive=useRef(false);
 useEffect(()=>{
  alive.current=true;
  const clear=()=>{alive.current=false;};
  window.addEventListener("bookey-customer-changed",clear);
  return ()=>{clear();window.removeEventListener("bookey-customer-changed",clear);};
 },[]);
 return <details className="privacy"><summary><Required en="Guest booking export"/></summary>
  <p lang="en">Unclaimed tickets only. Use your original booking contacts and a fresh code within five minutes. The file contains this booking and its payment totals.</p>
  <Form key={proof} button={proof?"Download once":"Send verification code"} fail={notify} submit={async f=>{
   if(!proof){
    const response=await fetch("/api/guest-code",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(f)});
    if(!response.ok){notify("Check your session and retry.");return;}
    set((await response.json()).proof);
   }else{
    try{
     const data=await bookingAction(credential,"guestFile",crypto.randomUUID(),{proof,code:f.code});
     if(alive.current){download(data);set("");notify("issued");}
    }catch{notify("Check your session and retry.");}
   }
  }}>
   {proof?<label><Required en="Verification code"/><input required name="code" inputMode="numeric" pattern="[0-9]{6}"/></label>:<>
    <label><Required en="Email"/><input required name="email" type="email"/></label>
    <label><Required en="Phone"/><input required name="phone" type="tel" pattern="[+]94[0-9]{9}"/></label>
   </>}
  </Form>
  {proof&&<button onClick={()=>set("")}><Required en="Start again"/></button>}
  <p role="status">{tr(message)}</p>
 </details>;
}
