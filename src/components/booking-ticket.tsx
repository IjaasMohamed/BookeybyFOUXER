"use client";
import {TicketQr} from "./ticket-qr";
import {BrandLogo} from "./brand";
import {company} from "@/config/company";
import {money,privateManageLink,type Booking,type Credential} from "@/lib/booking/client";
const dateTime=(value:string)=>new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Colombo"}).format(new Date(value));
export function BookingTicket({booking:b,credential}:{booking:Booking;credential:Credential}){
 return <section className="booking-ticket"><BrandLogo/><h2>Your booking ticket</h2>
  {b.demo&&<p className="status">DEMO · Synthetic reservation</p>}
  <p role="status">Booking {b.state.replaceAll("_"," ")}{b.desk?" · "+b.desk.replaceAll("_"," "):""}</p>
  <p>Reference <code className="booking-reference">{b.id}</code></p>
  <h3>{b.venueName}</h3><p>{b.resourceName}</p><p>{dateTime(b.start)} – {dateTime(b.end)} (Colombo)</p>
  {b.qrPayload&&<TicketQr payload={b.qrPayload}/>}
  <p>{b.durationMinutes} minutes{b.players?", "+b.players+" players":""} · {b.slotMinutes?b.slotMinutes+"-minute saved slot policy":"Historical slot size not recorded"}</p>
  {b.addons?.length>0&&<ul aria-label="Saved add-ons">{b.addons.map(a=><li key={a.id}>{a.name} × {a.quantity}{a.basis==="player"?" × "+a.players+" players":""} · {money(Number(a.totalMinor))}</li>)}</ul>}
  <dl><div><dt>Base price</dt><dd>{money(b.baseMinor??b.venueMinor)}</dd></div><div><dt>Add-ons</dt><dd>{money(b.addonsMinor??0)}</dd></div><div><dt>Venue price</dt><dd>{money(b.venueMinor)}</dd></div><div><dt>Service fee</dt><dd>{money(b.feeMinor)}</dd></div>
   <div><dt>Recorded collection</dt><dd>{money(b.payment.collectedMinor)}</dd></div>
   <div><dt>Balance at venue</dt><dd>{money(b.payment.balanceMinor)}</dd></div></dl>
  <p>Payment status: {b.payment.status.replaceAll("_"," ")}</p>
  {b.payment.refundDueMinor>0&&<p role="status">{money(b.payment.refundDueMinor)} requires an offline refund review. No refund has been sent by Bookey.</p>}
  {b.payment.refundedMinor>0&&<p>Offline refund recorded: {money(b.payment.refundedMinor)}.</p>}
  <p><a className="button button-primary" href={privateManageLink(credential)}>Manage booking</a></p>
  <p>Keep your private manage link safe. The check-in QR contains only the booking reference.</p>
  <p>Need help? <a href={company.tel}>{company.phone}</a> · <a href={company.mailto}>Email FOUXER</a></p>
 </section>;
}
