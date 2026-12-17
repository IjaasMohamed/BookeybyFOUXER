"use client";
import {Feedback,Copy,useWords,Required} from "@/i18n/provider";
import {useDrawerFeedback} from "@/hooks/use-bookey-motion";
import {useEffect,useRef,useState} from "react";
import {portal} from "./forms";
import {cash,clock,timestamp} from "./calendar-types";
import type {OwnerResult} from "./owner-requests";
type Group={id:string;start:string;end:string;reason:string;reopenedAt:string|null};
type Preview={revision:string;start:string;end:string;day:string;serverTime:string;resourceCount:number;closures:Group[];
 affected:{id:string;name:string;starts:string;ends:string;state:string;desk_status:string|null;payment:{balanceMinor:number;collectedMinor:number;refundDueMinor:number}}[]};
export function OwnerClosure({venue,close,write,saved,reviewBooking,pending,recover,abandon,resolving,recoveryMessage}:{venue:string;close:()=>void;
 write:(action:string,fields:Record<string,unknown>)=>Promise<OwnerResult>;saved:(result:OwnerResult)=>void;reviewBooking:(booking:string)=>void;pending:boolean;resolving:boolean;recoveryMessage:string;recover:()=>Promise<void>;abandon:()=>Promise<void>}){
 const tr=useWords();
 const dialog=useRef<HTMLDialogElement>(null);
 const [preview,setPreview]=useState<Preview|null>(null),[groups,setGroups]=useState<Group[]>([]);
 const [mode,setMode]=useState("full"),[today,setToday]=useState(""),[time,setTime]=useState(""),[reason,setReason]=useState("");
 const [busy,setBusy]=useState(false),[previewLoading,setPreviewLoading]=useState(true),[message,setMessage]=useState(""),[retry,setRetry]=useState(0);
 const selectedStart=mode==="from_time"&&today&&/^\d{2}:\d{2}$/.test(time)?today+"T"+time+":00+05:30":null;
 useDrawerFeedback(dialog,busy||resolving);
 useEffect(()=>{const d=dialog.current;d?.showModal();return ()=>d?.close();},[]);
 useEffect(()=>{
  let active=true;
  const timer=setTimeout(()=>{
   if(mode==="from_time"&&!selectedStart){setPreview(null);setMessage("Choose a valid Colombo time.");setPreviewLoading(false);return;}
   void portal<Preview>("closurePreview",{venue,start:selectedStart,fromNow:mode==="from_now"}).then(value=>{
    if(active){setPreview(value);setGroups(value.closures);setToday(value.day);setTime(current=>current||clock.format(new Date(value.serverTime)));setMessage("");setPreviewLoading(false);}
   }).catch(e=>{if(active){setPreview(null);setMessage(e.message);setPreviewLoading(false);}});
  },mode==="from_time"?300:0);
  return ()=>{active=false;clearTimeout(timer);};
 },[venue,mode,selectedStart,retry]);
 function finish(){dialog.current?.close();close();}
 function retryPreview(){setPreviewLoading(true);setMessage("");setRetry(n=>n+1);}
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
 return <dialog ref={dialog} className="booking-drawer portal owner-closure" aria-labelledby="owner-closure-title" onCancel={e=>{e.preventDefault();if(!busy&&!resolving)finish();}}>
  <header><h2 tabIndex={-1} id="owner-closure-title"><Required en={"Closed Today"}/></h2><button disabled={busy||resolving} onClick={finish} aria-label={tr("Close venue closure dialog")}><Required en={"Close"}/></button></header>
  <p role="status"><Feedback text={previewLoading?"Updating closure preview…":message||recoveryMessage}/></p>{pending&&<div className="owner-recovery"><p><Copy en={"If no completed result can be recovered, stop the pending request before starting again. A completed result will be shown instead."}/></p>
   <button disabled={busy||resolving} onClick={()=>{setMessage("");void recover();}}><Required en={"Check previous request"}/></button>
   <button disabled={busy||resolving} onClick={()=>{setMessage("");void abandon().then(()=>dialog.current?.querySelector<HTMLHeadingElement>("h2")?.focus());}}><Required en={"Stop pending request"}/></button></div>}
  <p>Colombo date: {today||"Loading…"}<Copy en={". Confirmed bookings and recorded money stay intact. Overlapping unconfirmed holds will be cancelled and cannot be restored by reopening."}/></p>
  {groups.some(g=>!g.reopenedAt)&&<section aria-labelledby="active-owner-closures"><h3 id="active-owner-closures">Active owner closures</h3>
   <ul className="closure-groups">{groups.filter(g=>!g.reopenedAt).map(g=><li key={g.id}><p>{timestamp(g.start)}–{timestamp(g.end)}</p>
    {g.reason&&<p>{g.reason}</p>}<button disabled={busy||resolving} onClick={()=>void reopen(g)}>Reopen this closure</button></li>)}</ul>
   <p><Copy en={"Reopening removes only the selected owner closure. Other closures, maintenance and opening hours remain in effect. Cancelled holds stay cancelled."}/></p>
  </section>}
  <fieldset disabled={busy||resolving}><legend><Copy en={"Close the venue today"}/></legend>
   <label>Closing interval<select value={mode} onChange={e=>{setMode(e.target.value);setPreview(null);setPreviewLoading(true);setMessage("");}}>
    <option value="full">Full day</option><option value="from_now">From now</option><option value="from_time">From chosen time</option></select></label>
   {mode==="from_time"&&<label>Close from (Colombo)<input type="time" value={time} required onChange={e=>{setTime(e.target.value);setPreview(null);setPreviewLoading(true);setMessage("");}}/></label>}
   <label>Closure reason (optional)<textarea data-sensitive maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   {!previewLoading&&!preview&&<button onClick={retryPreview} disabled={mode==="from_time"&&!time}><Required en={"Retry closure preview"}/></button>}
   {preview&&<section aria-labelledby="closure-preview"><h3 id="closure-preview">Closure preview</h3>
    <p>{timestamp(preview.start)}–{timestamp(preview.end)} <Copy en={"(Colombo). All current and future resources in this venue are covered;"}/> {preview.resourceCount} currently configured.</p>
    <p>{preview.affected.filter(r=>r.state!=="held").length} <Copy en={"confirmed/manual bookings kept ·"}/> {preview.affected.filter(r=>r.state==="held").length} unconfirmed holds cancelled.</p>
    <ul className="closure-affected">{preview.affected.map(r=><li key={r.id}><strong>{r.name}</strong> · {timestamp(r.starts)} · {r.state==="held"?"Hold will end":"Booking kept"}
     <p>Recorded {cash(String(r.payment.collectedMinor))} · Balance {cash(String(r.payment.balanceMinor))}{r.payment.refundDueMinor>0&&<> · Offline refund review {cash(String(r.payment.refundDueMinor))}</>}</p>
     <button onClick={()=>{dialog.current?.close();reviewBooking(r.id);}}>Review booking</button></li>)}</ul>
    <p><Copy en={"Use Review booking for an explicit cancellation or reschedule. No customer message or refund is sent. Contact guests separately; record money only after it is actually returned."}/></p>
    <button onClick={()=>void apply()}><Copy en={"Close venue; keep bookings"}/></button>
   </section>}
  </fieldset>
 </dialog>;
}
