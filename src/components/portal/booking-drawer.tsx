"use client";
import {TransferDesk} from "@/components/transfers";
import {Copy,Feedback,useWords,Required,PaymentStatus} from "@/i18n/provider";
import {useDrawerFeedback} from "@/hooks/use-bookey-motion";
import {useEffect,useRef,useState} from "react";
import {Requests} from "../messages";
import type {BookingQuote} from "@/lib/booking/client";
import type {Venue} from "./venues";
import {Field,Form,portal,PortalRequestError} from "./forms";
import {PaymentRecord} from "./payment-record";
import {cash,timestamp,type Detail} from "./calendar-types";

function bookingLabel(value:string){
 return value==="walk_in"?"Walk-in":value==="phone"?"Phone reservation":value?.replaceAll("_"," ")||"Unknown";
}

export function BookingDrawer({actor,booking,venue,revision,close,write,refresh,fail,onAccess}:{actor:string;onAccess:()=>void;
 booking:string;venue:Venue;revision:number;close:(restore?:boolean)=>void;write:(kind:string,fields:Record<string,unknown>)=>Promise<void>;refresh:()=>void;fail:(s:string)=>void}){
 const tr=useWords();
 const dialog=useRef<HTMLDialogElement>(null);
 const [moveQuote,setMoveQuote]=useState<BookingQuote|null>(null);
 const [message,setMessage]=useState("");
 const [detail,setDetail]=useState<Detail|null>(null),[error,setError]=useState("");
 useDrawerFeedback(dialog);
 useEffect(()=>{const d=dialog.current;d?.showModal();return ()=>{d?.close();};},[]);
 useEffect(()=>{
  let active=true,timer:ReturnType<typeof setTimeout>;
  async function read(){
   try{const value=await portal<Detail>("bookingDetail",{venue:venue.id,booking,observe:true,revision:venue.revision??0});if(active){setDetail(value);setError("");}}
   catch(e){if(active){if(e instanceof PortalRequestError&&[401,403].includes(e.status)){onAccess();return;}setDetail(null);setError((e as Error).message);}}
   if(active)timer=setTimeout(read,4000);
  }
  void read();return ()=>{active=false;clearTimeout(timer);};
 },[booking,venue.id,venue.revision,revision,onAccess]);
 function finish(){dialog.current?.close();close(!detail||["held","confirmed","walk_in","closure"].includes(detail.state));}
 const notify=(value:string)=>{setMessage(value);fail(value);};
 const act=async(kind:string,fields:Record<string,unknown>={})=>{await write(kind,{...fields,booking});notify("Calendar updated.");};
 return <dialog className="booking-drawer portal" ref={dialog} aria-labelledby="booking-drawer-title" onCancel={e=>{e.preventDefault();finish();}}>
  <header><h2 id="booking-drawer-title"><Required en={"Booking details"}/></h2><button onClick={finish} aria-label={tr("Close booking details")}><Required en={"Close"}/></button></header>
  <p role="status" aria-live="polite"><Feedback text={message}/></p>
  {error?<p role="alert"><Feedback text={error}/></p>:!detail?<p role="status">Loading booking details…</p>:<>
   <p className="calendar-state" data-state={detail.display}>{detail.display}</p>
   <p><strong>{detail.name}</strong> · {timestamp(detail.start)}–{timestamp(detail.end)} (Colombo)</p>
   <p className="booking-reference"><Required en={"Booking code"}/> <code>{detail.id}</code></p>
   {venue.canSchedule&&["cancelled","confirmed","walk_in"].includes(detail.state)&&<Requests key={booking} booking={booking}/>}
   <dl className="drawer-facts">
    <div><dt>Reserved inventory</dt><dd>{tr(bookingLabel(detail.state))}</dd></div>
    <div><dt>Attendance</dt><dd>{detail.desk?.replaceAll("_"," ")??"Not recorded"}</dd></div>
    <div><dt>Booked at</dt><dd>{detail.createdAt?timestamp(detail.createdAt):"Unavailable for this earlier booking"}</dd></div>
    <div><dt><Required en={"Channel"}/></dt><dd>{tr(bookingLabel(detail.channel))}</dd></div>
    <div><dt><Required en={"Customer"}/></dt><dd>{detail.customer?.kind??"Restricted to scheduling staff, managers and owners"}</dd></div>
    <div><dt>Name and contact</dt><dd data-sensitive={detail.customer?.name?true:undefined}>{detail.customer?.name?<>{detail.customer.name}<br/>{detail.customer.contact}</>:detail.customer?"Not recorded; unavailable":"Restricted"}</dd></div>
    {detail.players!==null&&detail.players!==undefined&&<div><dt><Required en={"Players"}/></dt><dd>{detail.players}</dd></div>}
    <div><dt>Created by</dt><dd>Unknown{detail.createdBy&&<small className="audit-actor">Account ID · {detail.createdBy}</small>}</dd></div>
    <div><dt>League tier</dt><dd>Not recorded; unavailable</dd></div>
    <div><dt><Required en={"Duration"}/></dt><dd>{detail.durationMinutes} minutes · {detail.slotMinutes?detail.slotMinutes+"-minute saved slots":"Historical slot size not recorded"}</dd></div>
    <div><dt><Required en={"Base price"}/></dt><dd>{cash(detail.baseMinor)}</dd></div>
    <div><dt><Required en={"Saved add-ons"}/></dt><dd>{detail.addons===null?"Restricted":detail.addons.length?detail.addons.map(a=><p key={a.id}>{a.name} × {a.quantity}{a.basis==="player"?" × "+a.players+" players":""} · {cash(a.totalMinor)}</p>):"None selected"}</dd></div>
    <div><dt><Copy en={"Venue amount including add-ons"}/></dt><dd>{cash(detail.venueMinor??"0")}</dd></div><div><dt><Required en={"Saved service fee"}/></dt><dd>{cash(detail.feeMinor??"0")}</dd></div>
    {detail.completedAt&&<div><dt>Completed at</dt><dd>{timestamp(detail.completedAt)}{detail.completedBy&&<span className="audit-actor"> · Actor {detail.completedBy}</span>}</dd></div>}
   </dl>
   {detail.teams&&<p>{detail.teams} teams</p>}
   {detail.requests&&<p data-sensitive>Customer requests · {detail.requests}</p>}
   {detail.note&&<p>Note · {detail.note}</p>}{detail.reason&&<p>Reason · {detail.reason}</p>}
   <div className="drawer-actions">
    {Object.entries({approve:"Approve booking",check_in:"Check in booking",complete:"Complete visit",no_show:"Mark no-show"}).map(([kind,label])=>detail.actions[kind]&&<button key={kind} onClick={()=>act(kind).catch(e=>notify(e.message))}>{label}</button>)}
   </div>
   {detail.actions.move&&<details><summary>Move booking</summary><div onChange={()=>setMoveQuote(null)}>
    <Form button={moveQuote?"Move booking":"Review move quote"} fail={notify} submit={async fields=>{
     if(!moveQuote)setMoveQuote(await portal<BookingQuote>("deskMoveQuote",{venue:venue.id,booking,resource:fields.resource,start:fields.start}));
     else {await act("move",{...fields,quoteRevision:moveQuote.revision});setMoveQuote(null);}
    }}>
    <label><Required en={"Booking resource"}/><select name="resource" defaultValue={detail.resource}>{venue.resources.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
    <Field name="start" label="Start (Colombo)" type="datetime-local"/>
    <p>The saved {detail.durationMinutes}<Copy en={"-minute duration, party, add-ons, service fee and recorded cash are preserved."}/></p>
    {moveQuote&&<section aria-label={tr("Move quote")}><h3><Required en={"Move quote"}/></h3><dl className="drawer-facts">
     <div><dt>New base</dt><dd>{cash(moveQuote.baseMinor)}</dd></div><div><dt><Required en={"Saved add-ons"}/></dt><dd>{cash(moveQuote.addonsMinor)}</dd></div>
     <div><dt><Required en={"New total"}/></dt><dd>{cash(moveQuote.totalMinor)}</dd></div><div><dt><Required en={"Offline refund review"}/></dt><dd>{cash(moveQuote.refundDueMinor??"0")}</dd></div></dl></section>}
    </Form></div></details>}
   {detail.actions.note&&<Form button="Save note" fail={notify} submit={f=>act("note",f)}>
    <Field key={detail.note} name="note" label="Staff note" defaultValue={detail.note??""} required={false}/></Form>}
   {(detail.actions.cancel||detail.actions.unblock)&&<details><summary>{tr(detail.actions.unblock?"Unblock interval":"Cancel or decline booking")}</summary>
    <Form button={detail.actions.unblock?"Unblock interval":detail.desk==="pending"?"Decline booking":"Cancel booking"} fail={notify}
     submit={f=>act(detail.actions.unblock?"unblock":detail.desk==="pending"?"decline":"cancel",f)}><Field name="reason" label="Reason for change"/></Form></details>}
   {!detail.planItem&&detail.canRecordPayment&&["confirmed","walk_in","cancelled"].includes(detail.state)?
    <PaymentRecord venue={venue.id} booking={detail.id} payment={detail.payment} demo={detail.demo}
     canCollect={detail.canRecordCollection} canRefund={detail.canRecordRefund} refresh={refresh} fail={notify}/>:
    <section><h3><Required en="Payment balance"/></h3><p>{cash(String(detail.payment.balanceMinor))} outstanding · <PaymentStatus status={detail.payment.status}/></p></section>}
   {(venue.canSchedule||detail.canRecordPayment)&&<TransferDesk refund={detail.payment.refundDueMinor>0} collect={detail.canRecordCollection&&detail.payment.balanceMinor>0} actor={actor} booking={detail.id} venue={venue.id} owner={detail.canRecordPayment} refresh={refresh}/>}
   <details><summary>Recorded payment history</summary>{detail.payments===null?<p><Copy en={"Transaction references are restricted to the owner."}/></p>:
    detail.payments.length===0?<p>No payment records.</p>:<ol>{detail.payments.map(p=><li key={p.id}>{timestamp(p.recordedAt)} · {p.kind} · {cash(p.amountMinor)} · {p.method.replaceAll("_"," ")}<br/>Reference: {p.reference}</li>)}</ol>}</details>
   <details open><summary>Booking history</summary><p><Copy en={"Recorded changes only. Earlier events may be unavailable."}/></p>
    {detail.history.length===0?<p>No recorded history.</p>:<ol>{detail.history.map((h,i)=><li key={i}>{timestamp(h.at)} · {h.event.replaceAll("_"," ")}
     <small>{bookingLabel(h.changes.inventory)} · {h.changes.attendance?.replaceAll("_"," ")??"attendance not recorded"}</small></li>)}</ol>}</details>
   <section><h3><Copy en={"Customer messages and receipt delivery"}/></h3><p><Copy en={"Not configured. No customer message or receipt has been sent by this screen."}/></p></section>
   {venue.canSchedule&&<details><summary>Open a dispute</summary><Form button="Submit dispute" fail={notify} submit={async f=>{await portal("dispute",{booking,...f});notify("Dispute opened.");}}>
    <Field name="reason" label="Dispute reason"/></Form></details>}
  </>}
 </dialog>;
}
