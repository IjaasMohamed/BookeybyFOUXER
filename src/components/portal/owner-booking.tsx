"use client";
import {Feedback,Copy,useWords,Required} from "@/i18n/provider";
import {useDrawerFeedback} from "@/hooks/use-bookey-motion";
import {useEffect,useRef,useState,type FormEvent} from "react";
import type {Venue} from "./venues";
import {portal} from "./forms";
import {cash,clock} from "./calendar-types";
import type {OwnerResult} from "./owner-requests";
export type BookingSeed={resource:string;day:string;from:string|null;until:string|null};
type Options={starts:{start:string;end:string}[];minSlots:number;maxSlots:number;slotMinutes:number;capacity:number;addons:Addon[]};
type Addon={id:string;name:string;unitMinor:number;basis:"booking"|"player";maxQuantity:number};
type Quote={revision:string;resource:string;start:string;end:string;baseMinor:string;addonsMinor:string;venueMinor:string;feeMinor:string;totalMinor:string;players:number;addons:{id:string;name:string;quantity:number;players:number;basis:string;totalMinor:string}[]};
export function OwnerBooking({venue,seed,close,write,saved,pending,recover,abandon,resolving,recoveryMessage}:{venue:Venue;seed:BookingSeed;close:()=>void;
 write:(action:string,fields:Record<string,unknown>)=>Promise<OwnerResult>;saved:(result:OwnerResult)=>void;pending:boolean;resolving:boolean;recoveryMessage:string;recover:()=>Promise<void>;abandon:()=>Promise<void>}){
 const tr=useWords();
 const dialog=useRef<HTMLDialogElement>(null);
 const [resource,setResource]=useState(seed.resource),[day,setDay]=useState(seed.day),[start,setStart]=useState("");
 const [slots,setSlots]=useState(venue.min),[players,setPlayers]=useState(1),[options,setOptions]=useState<Options|null>(null),[quote,setQuote]=useState<Quote|null>(null);
 const [extras,setExtras]=useState<{id:string;quantity:number}[]>([]);
 const [name,setName]=useState(""),[phone,setPhone]=useState(""),[channel,setChannel]=useState("phone"),[requests,setRequests]=useState("");
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 useDrawerFeedback(dialog,busy||resolving);
 useEffect(()=>{const d=dialog.current;d?.showModal();return ()=>d?.close();},[]);
 useEffect(()=>{
  let active=true;const bounded=resource===seed.resource&&day===seed.day;
  portal<Options>("ownerOptions",{venue:venue.id,resource,day,from:bounded?seed.from:null,until:bounded?seed.until:null,slots,players,addons:extras})
   .then(value=>{if(active){setOptions(value);setStart(previous=>value.starts.some(s=>s.start===previous)?previous:(previous?"":value.starts[0]?.start??""));
    setMessage(value.starts.length?"":"No valid starts fit this interval. Choose another resource or date.");}})
   .catch(e=>{if(active){setOptions(null);setStart("");setMessage(e.message);}});
  return ()=>{active=false;};
 },[venue.id,resource,day,seed.resource,seed.day,seed.from,seed.until,slots,players,extras]);
 function finish(){dialog.current?.close();close();}
 const clearQuote=()=>setQuote(null);
 async function submit(event:FormEvent){
  event.preventDefault();if(busy||resolving||!start)return;setBusy(true);setMessage("");
  try{
   const fields={resource,start,slots,players,addons:extras};
   if(!quote)setQuote(await portal<Quote>("ownerQuote",{venue:venue.id,...fields}));
   else{
    const result=await write("ownerBooking",{...fields,name,phone,channel,requests,quoteRevision:quote.revision});
    dialog.current?.close();saved(result);
   }
  }catch(e){const text=(e as Error).message;setMessage(text);if(text.includes("quote changed"))setQuote(null);}finally{setBusy(false);}
 }
 return <dialog ref={dialog} className="booking-drawer portal owner-booking" aria-labelledby="owner-booking-title"
  onCancel={e=>{e.preventDefault();if(!busy&&!resolving)finish();}}>
  <header><h2 tabIndex={-1} id="owner-booking-title"><Required en={"Add booking"}/></h2><button disabled={busy||resolving} onClick={finish} aria-label={tr("Close add booking")}><Required en={"Close"}/></button></header>
  <p><Copy en={"Choose a valid start in Colombo time. No money is collected by this form."}/></p>
  <p role="status"><Feedback text={message||recoveryMessage}/></p>{pending&&<div className="owner-recovery"><p><Copy en={"If no completed result can be recovered, stop the pending request before starting again. A completed result will be shown instead."}/></p>
   <button disabled={busy||resolving} onClick={()=>{setMessage("");void recover();}}><Required en={"Check previous request"}/></button>
   <button disabled={busy||resolving} onClick={()=>{setMessage("");void abandon().then(()=>dialog.current?.querySelector<HTMLHeadingElement>("h2")?.focus());}}><Required en={"Stop pending request"}/></button></div>}
  <form onSubmit={submit}><fieldset disabled={busy||resolving}>
   <label><Required en={"Booking resource"}/><select aria-label={tr("Booking resource")} value={resource} onChange={e=>{setResource(e.target.value);setStart("");setOptions(null);setExtras([]);clearQuote();}}>
    {venue.resources.filter(r=>r.listed).map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
   <label><Required en={"Booking date"}/><input type="date" required value={day} onChange={e=>{setDay(e.target.value);setStart("");setOptions(null);clearQuote();}}/></label>
   <label><Required en={"Booking start (Colombo)"}/><select required value={start} onChange={e=>{setStart(e.target.value);clearQuote();}}>
    {!options?.starts.length&&<option value="">No available start</option>}
    {options?.starts.map(s=><option key={s.start} value={s.start}>{clock.format(new Date(s.start))}</option>)}</select></label>
   <label><Required en={"Number of slots"}/><input type="number" min={options?.minSlots??venue.min} max={options?.maxSlots??venue.max} required value={slots}
    onChange={e=>{setSlots(Number(e.target.value));setStart("");setOptions(null);clearQuote();}}/></label>
   <p>{options?.slotMinutes??venue.slot} <Copy en={"minutes per slot. Saved resource capacity:"}/> {options?.capacity??"loading"} players.</p>
   <label><Required en={"Players"}/><input type="number" min="1" max={options?.capacity??10000} required value={players} onChange={e=>{setPlayers(Number(e.target.value));setStart("");setOptions(null);clearQuote();}}/></label>
   <label><Required en={"Customer name"}/><input data-sensitive required maxLength={120} autoComplete="off" value={name} onChange={e=>setName(e.target.value)}/></label>
   <label><Required en={"Customer phone (+94)"}/><input data-sensitive type="tel" required maxLength={32} autoComplete="off" value={phone} onChange={e=>setPhone(e.target.value)}/></label>
   <p><Copy en={"Contact is supplied by the venue and has not been verified."}/></p>
   <label><Required en={"Booking channel"}/><select value={channel} onChange={e=>setChannel(e.target.value)}><option value="phone">Phone reservation</option><option value="walk_in">Walk-in</option></select></label>
   <label><Copy en={"Customer requests / notes"}/><textarea data-sensitive maxLength={1000} value={requests} onChange={e=>setRequests(e.target.value)}/></label>
   <p><Copy en={"The server applies the configured unit or player rate per hour for the complete duration. This is an exclusive reservation."}/></p>
   {!!options?.addons?.length&&<fieldset><legend><Required en={"Optional add-ons"}/></legend>{options.addons.map(item=><label key={item.id}>{item.name} · {cash(String(item.unitMinor))} {item.basis==="player"?"per player":"per booking"}
    <input aria-label={item.name+" quantity"} type="number" min="0" max={item.maxQuantity} value={extras.find(x=>x.id===item.id)?.quantity??0}
     onChange={e=>{const quantity=Number(e.target.value);setExtras(values=>[...values.filter(x=>x.id!==item.id),...(quantity>0?[{id:item.id,quantity}]:[])]);clearQuote();}}/></label>)}</fieldset>}
   {quote&&<section className="owner-quote" aria-label={tr("Owner booking quote")}><h3><Required en={"Booking quote"}/></h3>
    <p>{clock.format(new Date(quote.start))}–{clock.format(new Date(quote.end))} · {players} players</p>
    <dl className="drawer-facts"><div><dt><Required en={"Base price"}/></dt><dd>{cash(quote.baseMinor)}</dd></div><div><dt><Required en={"Add-ons"}/></dt><dd>{cash(quote.addonsMinor)}</dd></div><div><dt>Venue amount</dt><dd>{cash(quote.venueMinor)}</dd></div>
     <div><dt><Required en={"Service fee"}/></dt><dd>{cash(quote.feeMinor)}</dd></div><div><dt><Required en={"Due at venue"}/></dt><dd>{cash(quote.totalMinor)}</dd></div></dl>
    {quote.addons.length>0&&<ul>{quote.addons.map(a=><li key={a.id}>{a.name} × {a.quantity}{a.basis==="player"?" × "+a.players+" players":""} · {cash(a.totalMinor)}</li>)}</ul>}
    <p><Copy en={"No online payment or customer message will be sent."}/></p></section>}
   <button type="submit" disabled={!start}>{busy?(quote?"Saving…":"Checking quote…"):tr(quote?"Create booking":"Review booking quote")}</button>
  </fieldset></form>
 </dialog>;
}
