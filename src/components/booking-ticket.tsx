"use client";
import {Transfer} from "@/components/transfers";
import {dateLocale} from "@/i18n/messages";
import {useLanguage,Copy,Feedback,useWords,Required,PaymentStatus} from "@/i18n/provider";
import {account,localDate,openClaim} from "@/lib/customer/client";
import {useState} from "react";
import {GuestFile} from "./private-file";
import {Requests} from "./messages";
import {TicketQr} from "./ticket-qr";
import {BrandLogo} from "./brand";
import {company} from "@/config/company";
import {bookingAction,money,privateManageLink,type Booking,type Access} from "@/lib/booking/client";
const dateTime=(value:string,locale="en-GB")=>new Intl.DateTimeFormat(locale,{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Colombo"}).format(new Date(value));
function calendar(b:Booking){
 const stamp=(date:string)=>new Date(date).toISOString().replace(/[-:]/g,"").replace(/\.000Z$/,"Z");
 // UID is the check-in reference. Never include a manage URL, credentials or notes.
 return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//"+company.brandName+"//Reservation//EN","BEGIN:VEVENT",
  "UID:"+b.id+"@bookey","DTSTAMP:"+stamp(new Date().toISOString().slice(0,19)+"Z"),
  "DTSTART:"+stamp(b.start),"DTEND:"+stamp(b.end),"SUMMARY:"+company.brandName+" reservation",
  "END:VEVENT","END:VCALENDAR",""].join("\r\n");
}
export function BookingTicket({booking:b,credential}:{booking:Booking;credential:Access}){
 const tr=useWords();
  const format=dateLocale(useLanguage().locale);
 const [error,setError]=useState("");
 async function download(event=false){
  try{
   let data:unknown;
   if(!event&&"scope" in credential)data=await account("receipt",credential.scope,{id:b.id});
   else{
    const latest=await bookingAction(credential,"ticket",crypto.randomUUID());
    if(latest.state!==b.state||latest.id!==b.id||Date.parse(latest.start)!==Date.parse(b.start))throw Error();
    const {id,resource,state,venueName,resourceName,start,end,players,baseMinor,addonsMinor,feeMinor,payment,termsVersion}=latest;
    data=event?calendar(latest):{id,resource,state,venueName,resourceName,start,end,players,baseMinor,addonsMinor,feeMinor,payment,termsVersion};
   }
   const link=document.createElement("a");
   link.href=URL.createObjectURL(new Blob([event?String(data):JSON.stringify(data,null,2)],{type:event?"text/calendar":"application/json"}));
   link.download=event?"bookey.ics":"bookey-receipt.json";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  }catch{setError("Receipt unavailable. Check your session and try again.");}
 }
 return <section className="booking-ticket"><BrandLogo/><h2><Required en={"Your booking ticket"}/></h2>
  {b.termsVersion&&<details><summary><Required en="Booking terms"/> · v{b.termsVersion}</summary><p lang="en">{b.termsText}</p></details>}
  {b.demo&&<p className="status"><Copy en={"DEMO · Synthetic reservation"}/></p>}
  <p role="status"><Required en={"Booking"}/> {tr(b.state.replaceAll("_"," "))}{b.desk?" · "+b.desk.replaceAll("_"," "):""}</p>
  <p><Required en={"Reference"}/> <code className="booking-reference">{b.id}</code></p>
  <h3>{b.venueName}</h3><p>{b.resourceName}</p><p>{dateTime(b.start,format)} – {dateTime(b.end,format)} (Colombo)</p>
  {b.qrPayload&&<TicketQr label={tr("Booking check-in QR code")} payload={b.qrPayload}/>}
  <p>{b.durationMinutes} <Required en="minutes"/>{b.players?", "+b.players+" "+tr("players"):""}</p>
  {b.addons?.length>0&&<ul aria-label={tr("Saved add-ons")}>{b.addons.map(a=><li key={a.id}>{a.name} × {a.quantity}{a.basis==="player"?" × "+a.players+" players":""} · {money(Number(a.totalMinor))}</li>)}</ul>}
  <dl><div><dt><Required en={"Base price"}/></dt><dd>{money(b.baseMinor??b.venueMinor)}</dd></div><div><dt><Required en={"Add-ons"}/></dt><dd>{money(b.addonsMinor??0)}</dd></div><div><dt><Required en={"Venue price"}/></dt><dd>{money(b.venueMinor)}</dd></div><div><dt><Required en={"Service fee"}/></dt><dd>{money(b.feeMinor)}</dd></div>
   <div><dt><Required en={"Recorded collection"}/></dt><dd>{money(b.payment.collectedMinor)}</dd></div>
   <div><dt><Required en={"Balance at venue"}/></dt><dd>{money(b.payment.balanceMinor)}</dd></div></dl>
  <p><Required en={"Payment status:"}/> <PaymentStatus status={b.payment.status}/></p>
  {b.payment.refundDueMinor>0&&<p role="status">{money(b.payment.refundDueMinor)} <Required en={"requires an offline refund review. No refund has been sent by Bookey."}/></p>}
  {b.payment.refundedMinor>0&&<p><Required en={"Offline refund recorded:"}/> {money(b.payment.refundedMinor)}.</p>}
  {b.state==="confirmed"&&<Transfer access={credential}/>}
  {b.state==="confirmed"&&<div className="account-actions">
   <p>{tr("Check-in PIN")} · {tr("Use the full reference as your check-in code.")}</p>
   <button onClick={()=>void download(true)}>{tr("Download calendar")}</button>
   <a href={"/venue/"+b.resource+"#location"}>{tr("Directions")}</a>
  </div>}
  {"token" in credential&&<><p>{tr("Current booking total")} {money(b.payment.totalMinor)}</p>
   <button onClick={()=>void download()}>{tr("Download receipt")}</button>
   {error&&<p role="alert">{tr(error)}</p>}</>}
  {"token" in credential&&<GuestFile credential={credential}/>}
  {"token" in credential?<><p><a className="button button-primary" href={privateManageLink(credential)}><Required en={"Manage booking"}/></a></p>
  <p><Required en={"Keep your private manage link safe. The check-in QR contains only the booking reference."}/></p>
  {["confirmed","cancelled"].includes(b.state)&&<a href="/account" className="button button-quiet" onClick={()=>openClaim(b.id)}><Required en={"Add this booking to my account"}/></a>}</>
  :<section className="receipt"><h3><Required en={"Booking receipt"}/></h3>
   {b.original?<p><Copy en={"Original quote · Base"}/> {money(b.original.base)}, add-ons {money(b.original.addons)}, service fee {money(b.original.serviceFee)}. Total {money(b.original.total)}.</p>
    :<p><Copy en={"Original quote snapshot unavailable for this earlier booking."}/></p>}
   <p><Required en="Current booking total"/> {money(b.payment.totalMinor)}</p>
   {b.entries?.map((e,i)=><p key={i}>{localDate(e.at)} · {e.kind} · {money(e.amount)}</p>)}
   <div className="account-actions"><button onClick={()=>window.print()}><Required en={"Print receipt"}/></button>
   <button onClick={()=>void download()}><Required en={"Download receipt"}/></button></div>{error&&<p role="alert"><Feedback text={error}/></p>}
  </section>}
  {["confirmed","cancelled"].includes(b.state)&&<p>
   <a target="_blank" rel="noreferrer" href={new URL("/?text="+encodeURIComponent(
    company.brandName+" · "+b.venueName+" · "+dateTime(b.start)+" (Colombo) · "+b.state),company.whatsapp).href}>
    <Required en={"Open WhatsApp composer"}/></a> <Copy en={"· Review the venue, time and status before sharing."}/></p>}
  {"scope" in credential&&<Requests key={b.id} booking={b.id} scope={credential.scope}/>}
  <p><Required en={"Need help?"}/> <a href={company.tel}>{company.phone}</a> · <a href={company.mailto}>Email FOUXER</a></p>
 </section>;
}
