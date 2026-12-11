"use client";
import {useEffect,useRef,useState} from "react";
import {portal} from "./forms";
import {cash,clock,timestamp} from "./calendar-types";
import type {OwnerResult} from "./owner-requests";
type Group={id:string;start:string;end:string;reason:string;reopenedAt:string|null};
type Preview={revision:string;start:string;end:string;day:string;serverTime:string;resourceCount:number;closures:Group[];
 affected:{id:string;name:string;starts:string;ends:string;state:string;desk_status:string|null;payment:{balanceMinor:number;collectedMinor:number;refundDueMinor:number}}[]};
export function OwnerClosure({venue,close,write,saved,reviewBooking,pending,recover}:{venue:string;close:()=>void;
 write:(action:string,fields:Record<string,unknown>)=>Promise<OwnerResult>;saved:(result:OwnerResult)=>void;reviewBooking:(booking:string)=>void;pending:boolean;recover:()=>Promise<void>}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [preview,setPreview]=useState<Preview|null>(null),[groups,setGroups]=useState<Group[]>([]);
 const [mode,setMode]=useState("full"),[today,setToday]=useState(""),[time,setTime]=useState(""),[reason,setReason]=useState("");
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 useEffect(()=>{const d=dialog.current;d?.showModal();return ()=>d?.close();},[]);
 useEffect(()=>{
  let active=true;
  portal<Preview>("closurePreview",{venue,start:null}).then(value=>{if(active){setPreview(value);setGroups(value.closures);setToday(value.day);setTime(clock.format(new Date(value.serverTime)));}})
   .catch(e=>{if(active)setMessage(e.message);});
  return ()=>{active=false;};
 },[venue]);
 function finish(){dialog.current?.close();close();}
 async function loadPreview(){
  setBusy(true);setMessage("");
  try{
   const value=await portal<Preview>("closurePreview",{venue,start:mode==="from_time"?today+"T"+time+":00+05:30":null,fromNow:mode==="from_now"});
   setPreview(value);setGroups(value.closures);setToday(value.day);
  }catch(e){setPreview(null);setMessage((e as Error).message);}finally{setBusy(false);}
 }
 async function apply(){
  if(!preview)return;setBusy(true);setMessage("");
  try{const result=await write("closeToday",{start:preview.start,revision:preview.revision,reason});dialog.current?.close();saved(result);}
  catch(e){const text=(e as Error).message;setMessage(text);if(text.includes("Preview the closure again"))setPreview(null);}
  finally{setBusy(false);}
 }
 async function reopen(group:Group){
  setBusy(true);setMessage("");
  try{const result=await write("reopenClosure",{closure:group.id});dialog.current?.close();saved(result);}
  catch(e){setMessage((e as Error).message);}finally{setBusy(false);}
 }
 return <dialog ref={dialog} className="booking-drawer portal owner-closure" aria-labelledby="owner-closure-title" onCancel={e=>{e.preventDefault();if(!busy)finish();}}>
  <header><h2 id="owner-closure-title">Closed Today</h2><button disabled={busy} onClick={finish} aria-label="Close venue closure dialog">Close</button></header>
  <p role="status">{message}</p>{pending&&<button disabled={busy} onClick={()=>void recover()}>Check previous request</button>}
  <p>Colombo date: {today||"Loading…"}. Confirmed bookings and recorded money stay intact. Overlapping unconfirmed holds will be cancelled and cannot be restored by reopening.</p>
  {groups.some(g=>!g.reopenedAt)&&<section aria-labelledby="active-owner-closures"><h3 id="active-owner-closures">Active owner closures</h3>
   <ul className="closure-groups">{groups.filter(g=>!g.reopenedAt).map(g=><li key={g.id}><p>{timestamp(g.start)}–{timestamp(g.end)}</p>
    {g.reason&&<p>{g.reason}</p>}<button disabled={busy} onClick={()=>void reopen(g)}>Reopen this closure</button></li>)}</ul>
   <p>Reopening removes only the selected owner closure. Other closures, maintenance and opening hours remain in effect. Cancelled holds stay cancelled.</p>
  </section>}
  <fieldset disabled={busy||!today}><legend>Close the venue today</legend>
   <label>Closing interval<select value={mode} onChange={e=>{setMode(e.target.value);setPreview(null);}}>
    <option value="full">Full day</option><option value="from_now">From now</option><option value="from_time">From chosen time</option></select></label>
   {mode==="from_time"&&<label>Close from (Colombo)<input type="time" value={time} required onChange={e=>{setTime(e.target.value);setPreview(null);}}/></label>}
   <label>Closure reason (optional)<textarea data-sensitive maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   {!preview&&<button onClick={()=>void loadPreview()} disabled={mode==="from_time"&&!time}>Preview closure</button>}
   {preview&&<section aria-labelledby="closure-preview"><h3 id="closure-preview">Closure preview</h3>
    <p>{timestamp(preview.start)}–{timestamp(preview.end)} (Colombo). All current and future resources in this venue are covered; {preview.resourceCount} currently configured.</p>
    <p>{preview.affected.filter(r=>r.state!=="held").length} confirmed/manual bookings kept · {preview.affected.filter(r=>r.state==="held").length} unconfirmed holds cancelled.</p>
    <ul className="closure-affected">{preview.affected.map(r=><li key={r.id}><strong>{r.name}</strong> · {timestamp(r.starts)} · {r.state==="held"?"Hold will end":"Booking kept"}
     <p>Recorded {cash(String(r.payment.collectedMinor))} · Balance {cash(String(r.payment.balanceMinor))}{r.payment.refundDueMinor>0&&<> · Offline refund review {cash(String(r.payment.refundDueMinor))}</>}</p>
     <button onClick={()=>{dialog.current?.close();reviewBooking(r.id);}}>Review booking</button></li>)}</ul>
    <p>Use Review booking for an explicit cancellation or reschedule. No customer message or refund is sent. Contact guests separately; record money only after it is actually returned.</p>
    <button onClick={()=>void apply()}>Close venue; keep bookings</button>
   </section>}
  </fieldset>
 </dialog>;
}
