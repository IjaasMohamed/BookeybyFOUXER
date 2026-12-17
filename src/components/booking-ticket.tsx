"use client";
import {dateLocale} from "@/i18n/messages";
import {useLanguage,Copy,Feedback,useWords} from "@/i18n/provider";
import {account,localDate,openClaim} from "@/lib/customer/client";
import {useState} from "react";
import {Requests} from "./messages";
import {TicketQr} from "./ticket-qr";
import {BrandLogo} from "./brand";
import {company} from "@/config/company";
import {money,privateManageLink,type Booking,type Access} from "@/lib/booking/client";
const dateTime=(value:string,locale="en-GB")=>new Intl.DateTimeFormat(locale,{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Colombo"}).format(new Date(value));
export function BookingTicket({booking:b,credential}:{booking:Booking;credential:Access}){
 const tr=useWords();
  const format=dateLocale(useLanguage().locale);
 const [error,setError]=useState("");
 async function download(){
  if(!("scope" in credential))return;
  try{
   const data=await account("receipt",credential.scope,{id:b.id});
   const link=document.createElement("a");
   link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
   link.download="bookey-receipt.json";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  }catch{setError("Receipt unavailable. Check your session and try again.");}
 }
 return <section className="booking-ticket"><BrandLogo/><h2><Copy en={"Your booking ticket"}/></h2>
  {b.demo&&<p className="status"><Copy en={"DEMO · Synthetic reservation"}/></p>}
  <p role="status"><Copy en={"Booking"}/> {tr(b.state.replaceAll("_"," "))}{b.desk?" · "+b.desk.replaceAll("_"," "):""}</p>
  <p><Copy en={"Reference"}/> <code className="booking-reference">{b.id}</code></p>
  <h3>{b.venueName}</h3><p>{b.resourceName}</p><p>{dateTime(b.start,format)} – {dateTime(b.end,format)} (Colombo)</p>
  {b.qrPayload&&<TicketQr label={tr("Booking check-in QR code")} payload={b.qrPayload}/>}
  <p>{b.durationMinutes} minutes{b.players?", "+b.players+" players":""}</p>
  {b.addons?.length>0&&<ul aria-label={tr("Saved add-ons")}>{b.addons.map(a=><li key={a.id}>{a.name} × {a.quantity}{a.basis==="player"?" × "+a.players+" players":""} · {money(Number(a.totalMinor))}</li>)}</ul>}
  <dl><div><dt><Copy en={"Base price"}/></dt><dd>{money(b.baseMinor??b.venueMinor)}</dd></div><div><dt><Copy en={"Add-ons"}/></dt><dd>{money(b.addonsMinor??0)}</dd></div><div><dt><Copy en={"Venue price"}/></dt><dd>{money(b.venueMinor)}</dd></div><div><dt><Copy en={"Service fee"}/></dt><dd>{money(b.feeMinor)}</dd></div>
   <div><dt><Copy en={"Recorded collection"}/></dt><dd>{money(b.payment.collectedMinor)}</dd></div>
   <div><dt><Copy en={"Balance at venue"}/></dt><dd>{money(b.payment.balanceMinor)}</dd></div></dl>
  <p><Copy en={"Payment status:"}/> {tr(b.payment.status.replaceAll("_"," "))}</p>
  {b.payment.refundDueMinor>0&&<p role="status">{money(b.payment.refundDueMinor)} <Copy en={"requires an offline refund review. No refund has been sent by Bookey."}/></p>}
  {b.payment.refundedMinor>0&&<p>Offline refund recorded: {money(b.payment.refundedMinor)}.</p>}
  {"token" in credential?<><p><a className="button button-primary" href={privateManageLink(credential)}><Copy en={"Manage booking"}/></a></p>
  <p><Copy en={"Keep your private manage link safe. The check-in QR contains only the booking reference."}/></p>
  {["confirmed","cancelled"].includes(b.state)&&<a href="/account" className="button button-quiet" onClick={()=>openClaim(b.id)}><Copy en={"Add this booking to my account"}/></a>}</>
  :<section className="receipt"><h3><Copy en={"Booking receipt"}/></h3>
   {b.original?<p><Copy en={"Original quote · Base"}/> {money(b.original.base)}, add-ons {money(b.original.addons)}, service fee {money(b.original.serviceFee)}. Total {money(b.original.total)}.</p>
    :<p><Copy en={"Original quote snapshot unavailable for this earlier booking."}/></p>}
   <p>Current booking total {money(b.payment.totalMinor)}</p>
   {b.entries?.map((e,i)=><p key={i}>{localDate(e.at)} · {e.kind} · {money(e.amount)}</p>)}
   <div className="account-actions"><button onClick={()=>window.print()}><Copy en={"Print receipt"}/></button>
   <button onClick={()=>void download()}><Copy en={"Download receipt"}/></button></div>{error&&<p role="alert"><Feedback text={error}/></p>}
  </section>}
  {["confirmed","cancelled"].includes(b.state)&&<p>
   <a target="_blank" rel="noreferrer" href={new URL("/?text="+encodeURIComponent(
    company.brandName+" · "+b.venueName+" · "+dateTime(b.start)+" (Colombo) · "+b.state),company.whatsapp).href}>
    <Copy en={"Open WhatsApp composer"}/></a> <Copy en={"· Review the venue, time and status before sharing."}/></p>}
  {"scope" in credential&&<Requests key={b.id} booking={b.id} scope={credential.scope}/>}
  <p><Copy en={"Need help?"}/> <a href={company.tel}>{company.phone}</a> · <a href={company.mailto}>Email FOUXER</a></p>
 </section>;
}
